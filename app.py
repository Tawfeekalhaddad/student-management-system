#!/usr/bin/env python3
"""
نظام إدارة الطلاب — خادم ويب محلي متكامل (Python 3 + Jinja2 + SQLite)
يطابق 100% التصميم والمنطق التفاعلي في app.css و app.js.
"""
import email.parser
import email.policy
import html
import json
import mimetypes
import os
import re
import secrets
import time
import urllib.parse
from datetime import date, datetime
from http import cookies
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from jinja2 import Environment, FileSystemLoader, select_autoescape

from db import (
    DAYS_AR,
    LOGIN_BG_STYLES,
    THEME_PRESETS,
    create_notification,
    generate_group_student_code,
    get_db,
    get_site_settings,
    init_db,
    log_security_event,
    save_site_settings,
)
from security import (
    ALL_PERMISSIONS,
    PERMISSION_MODULES,
    PERMISSION_PRESETS,
    generate_recovery_codes,
    generate_totp_secret,
    hash_password,
    load_env,
    totp_uri,
    user_has_perm,
    verify_password,
    verify_totp,
)

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
ENV = load_env(os.path.join(BASE_DIR, ".env"))
OVERRIDE_CODE = ENV.get("OVERRIDE_CODE", "1234")
MAX_ABSENCES = int(ENV.get("MAX_ABSENCES", "3"))

jinja_env = Environment(
    loader=FileSystemLoader(os.path.join(BASE_DIR, "templates")),
    autoescape=select_autoescape(["html", "xml"]),
)


def fmt_money(val) -> str:
    try:
        return f"{float(val or 0):,.2f} ج.م"
    except Exception:
        return "0.00 ج.م"


def to_json_attr(obj) -> str:
    return json.dumps(obj, ensure_ascii=False)


jinja_env.filters["money"] = fmt_money
jinja_env.filters["tojson_ar"] = to_json_attr

FLASH_STORE: dict[str, list[tuple[str, str]]] = {}
SITE_ADMIN_UNLOCKED: set[str] = set()


def parse_multipart(body: bytes, content_type: str) -> tuple[dict[str, list[str]], dict[str, tuple[str, bytes]]]:
    fields: dict[str, list[str]] = {}
    files: dict[str, tuple[str, bytes]] = {}
    raw = f"Content-Type: {content_type}\r\nMIME-Version: 1.0\r\n\r\n".encode("utf-8") + body
    msg = email.parser.BytesParser(policy=email.policy.default).parsebytes(raw)
    if msg.is_multipart():
        for part in msg.iter_parts():
            cd = part.get("Content-Disposition", "")
            if "form-data" not in cd:
                continue
            name = part.get_param("name", header="content-disposition")
            filename = part.get_param("filename", header="content-disposition")
            payload = part.get_payload(decode=True) or b""
            if not name:
                continue
            if filename:
                files[name] = (os.path.basename(filename), payload)
            else:
                fields.setdefault(name, []).append(payload.decode("utf-8", errors="replace"))
    return fields, files


def compute_branch_summaries(con, date_from: str, date_to: str):
    branches = [dict(r) for r in con.execute("SELECT * FROM branches ORDER BY id ASC")]
    totals = {"revenue": 0.0, "expenses": 0.0, "payouts": 0.0, "arrears": 0.0, "net": 0.0}
    for b in branches:
        bid = b["id"]
        b["students_count"] = con.execute("SELECT COUNT(*) FROM students WHERE branch_id=?", (bid,)).fetchone()[0]
        b["groups_count"] = con.execute("SELECT COUNT(*) FROM groups WHERE branch_id=?", (bid,)).fetchone()[0]
        b["rooms_count"] = con.execute("SELECT COUNT(*) FROM rooms WHERE branch_id=?", (bid,)).fetchone()[0]
        rev = con.execute(
            "SELECT COALESCE(SUM(amount), 0) FROM payments WHERE branch_id=? AND is_void=0 AND paid_at BETWEEN ? AND ?",
            (bid, date_from, date_to),
        ).fetchone()[0]
        exp = con.execute(
            "SELECT COALESCE(SUM(amount), 0) FROM expenses WHERE branch_id=? AND expense_date BETWEEN ? AND ?",
            (bid, date_from, date_to),
        ).fetchone()[0]
        pay = con.execute(
            "SELECT COALESCE(SUM(paid_amount), 0) FROM teacher_payouts WHERE branch_id=? AND paid_at BETWEEN ? AND ?",
            (bid, date_from, date_to),
        ).fetchone()[0]
        arr = con.execute(
            "SELECT COALESCE(SUM(MAX(0, net_amount - paid_amount)), 0) FROM invoices WHERE branch_id=? AND status != 'paid'",
            (bid,),
        ).fetchone()[0]
        b["revenue"] = round(float(rev), 2)
        b["expenses"] = round(float(exp), 2)
        b["payouts"] = round(float(pay), 2)
        b["arrears"] = round(float(arr), 2)
        b["net_profit"] = round(b["revenue"] - b["expenses"] - b["payouts"], 2)
        totals["revenue"] += b["revenue"]
        totals["expenses"] += b["expenses"]
        totals["payouts"] += b["payouts"]
        totals["arrears"] += b["arrears"]
    totals["total_out"] = round(totals["expenses"] + totals["payouts"], 2)
    totals["net"] = round(totals["revenue"] - totals["total_out"], 2)
    return branches, totals


class StudentSystemHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, format, *args):
        pass

    # --- Helpers ---
    def _client_ip(self) -> str:
        return self.client_address[0] if self.client_address else "127.0.0.1"

    def _get_cookie(self, name: str) -> str:
        raw = self.headers.get("Cookie", "")
        if not raw:
            return ""
        c = cookies.SimpleCookie()
        c.load(raw)
        return c[name].value if name in c else ""

    def _parse_url(self):
        parsed = urllib.parse.urlparse(self.path)
        qs = urllib.parse.parse_qs(parsed.query, keep_blank_values=True)
        return parsed.path, {k: v[0] for k, v in qs.items()}, qs

    def _read_post(self):
        length = int(self.headers.get("Content-Length", "0") or 0)
        body = self.rfile.read(length) if length > 0 else b""
        ct = self.headers.get("Content-Type", "")
        if ct.startswith("multipart/form-data"):
            fields, files = parse_multipart(body, ct)
            return fields, files
        if ct.startswith("application/json"):
            try:
                data = json.loads(body.decode("utf-8"))
                return {k: [str(v)] for k, v in data.items()}, {}
            except Exception:
                return {}, {}
        qs = urllib.parse.parse_qs(body.decode("utf-8", errors="replace"), keep_blank_values=True)
        return qs, {}

    def _get_field(self, fields: dict, name: str, default: str = "") -> str:
        vals = fields.get(name)
        return vals[0].strip() if vals else default

    def _send_bytes(self, data: bytes, status: int = 200, content_type: str = "text/html; charset=utf-8", extra_headers=None):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        if extra_headers:
            for k, v in extra_headers:
                self.send_header(k, v)
        self.end_headers()
        self.wfile.write(data)

    def _send_json(self, obj: dict, status: int = 200):
        self._send_bytes(json.dumps(obj, ensure_ascii=False).encode("utf-8"), status=status, content_type="application/json; charset=utf-8")

    def _redirect(self, location: str, extra_headers=None):
        self.send_response(302)
        self.send_header("Location", location)
        self.send_header("Content-Length", "0")
        if extra_headers:
            for k, v in extra_headers:
                self.send_header(k, v)
        self.end_headers()

    def _flash(self, session_token: str, kind: str, msg: str):
        FLASH_STORE.setdefault(session_token or "anon", []).append((kind, msg))

    def _pop_flashes(self, session_token: str) -> list[tuple[str, str]]:
        return FLASH_STORE.pop(session_token or "anon", [])

    def _get_session_and_user(self, con):
        tok = self._get_cookie("ss_session")
        if not tok:
            return None, None
        row = con.execute("SELECT * FROM sessions WHERE token=? AND expires_at > ?", (tok, int(time.time()))).fetchone()
        if not row:
            return None, None
        u = con.execute("SELECT * FROM users WHERE id=? AND is_active=1", (row["user_id"],)).fetchone()
        if not u:
            return None, None
        user = dict(u)
        try:
            user["permissions"] = json.loads(user.get("permissions_json") or "[]")
        except Exception:
            user["permissions"] = []
        return dict(row), user

    def _create_session(self, con, user_id: int, pending_2fa: int = 0) -> tuple[str, str]:
        tok = secrets.token_hex(32)
        csrf = secrets.token_hex(32)
        exp = int(time.time()) + 86400 * 7
        con.execute(
            "INSERT INTO sessions (token, user_id, csrf_token, pending_2fa, expires_at) VALUES (?, ?, ?, ?, ?)",
            (tok, user_id, csrf, pending_2fa, exp),
        )
        return tok, csrf

    def _check_csrf(self, sess: dict | None, fields: dict) -> bool:
        if not sess:
            return True
        expected = sess["csrf_token"]
        provided = self._get_field(fields, "_csrf") or self.headers.get("X-CSRF-Token", "")
        return bool(provided) and secrets.compare_digest(provided, expected)

    def _render(self, template_name: str, sess: dict | None, user: dict | None, active_page: str = "", page_title: str = "", **ctx):
        tpl = jinja_env.get_template(template_name)
        flashes = self._pop_flashes(sess["token"] if sess else "anon")
        con_s = get_db()
        try:
            site = get_site_settings(con_s)
        finally:
            con_s.close()
        preset = THEME_PRESETS.get(site.get("theme_preset", "biology"), THEME_PRESETS["biology"])
        bg_cfg = LOGIN_BG_STYLES.get(site.get("login_bg_style", "gradient"), LOGIN_BG_STYLES["gradient"])
        ctx.update(
            {
                "user": user,
                "csrf_token": sess["csrf_token"] if sess else "",
                "active_page": active_page,
                "page_title": page_title,
                "today_str": datetime.now().strftime("%d/%m/%Y"),
                "today_iso": date.today().isoformat(),
                "flashes": flashes,
                "has_perm": lambda p: user_has_perm(user, p),
                "days_ar": DAYS_AR,
                "site": site,
                "theme_vars": preset["vars"],
                "login_bg_css": bg_cfg["css"],
            }
        )
        html_out = tpl.render(**ctx).encode("utf-8")
        self._send_bytes(html_out)

    # --- Static files ---
    def _serve_static(self, rel_path: str):
        safe = os.path.normpath(rel_path).lstrip("/")
        if safe.startswith("..") or "/../" in safe:
            self._send_bytes(b"Forbidden", 403, "text/plain")
            return
        full = os.path.join(BASE_DIR, "static", safe)
        if not os.path.isfile(full):
            self._send_bytes(b"Not Found", 404, "text/plain")
            return
        ctype, _ = mimetypes.guess_type(full)
        with open(full, "rb") as f:
            data = f.read()
        self.send_response(200)
        self.send_header("Content-Type", ctype or "application/octet-stream")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "public, max-age=3600")
        self.end_headers()
        self.wfile.write(data)

    # --- GET Router ---
    def do_GET(self):
        path, qs, _ = self._parse_url()
        if path == "/health":
            return self._send_json({"status": "ok"})
        if path.startswith("/static/"):
            return self._serve_static(path[len("/static/"):])

        con = get_db()
        try:
            sess, user = self._get_session_and_user(con)

            if path == "/login":
                if sess and user and not sess["pending_2fa"]:
                    return self._redirect("/branches")
                reg_groups = [
                    dict(r)
                    for r in con.execute(
                        "SELECT g.id, g.name, g.code_prefix, b.name AS branch_name FROM groups g LEFT JOIN branches b ON b.id=g.branch_id ORDER BY g.id ASC"
                    )
                ]
                return self._render("login.html", sess, user, page_title="تسجيل الدخول", pending_2fa=bool(sess and sess["pending_2fa"]), groups=reg_groups)

            if not sess or not user or sess["pending_2fa"]:
                return self._redirect("/login")

            if path in ("/", ""):
                return self._redirect(self._home_route_for(user))

            if path == "/portal/student":
                return self._page_portal(con, sess, user, "student")
            if path == "/portal/parent":
                return self._page_portal(con, sess, user, "parent")

            perm_map = {
                "/dashboard": "dashboard.view",
                "/branches": "branches.view",
                "/groups": "groups.view",
                "/students": "students.view",
                "/student-codes": "student_codes.view",
                "/teachers": "teachers.view",
                "/rooms": "rooms.view",
                "/schedule": "schedule.view",
                "/attendance": "attendance.view",
                "/exams": "exams.view",
                "/grades": "grades.view",
                "/finance": "finance.view",
                "/payouts": "payouts.view",
                "/reports": "reports.view",
                "/users": "users.view",
                "/security/logs": "security.view",
            }
            req_perm = perm_map.get(path)
            if req_perm and not user_has_perm(user, req_perm):
                self._flash(sess["token"], "warning", "ليس لديك صلاحية للوصول إلى هذه الصفحة.")
                return self._redirect(self._home_route_for(user))

            if path == "/dashboard":
                return self._page_dashboard(con, sess, user)
            if path == "/branches":
                return self._page_branches(con, sess, user, qs)
            if path == "/groups":
                return self._page_groups(con, sess, user, qs)
            if path == "/students":
                return self._page_students(con, sess, user, qs)
            if path == "/student-codes":
                return self._page_student_codes(con, sess, user, qs)
            m = re.match(r"^/students/(\d+)/profile$", path)
            if m:
                return self._api_student_profile(con, int(m.group(1)))
            if path == "/teachers":
                return self._page_teachers(con, sess, user, qs)
            if path == "/rooms":
                return self._page_rooms(con, sess, user, qs)
            if path == "/schedule":
                return self._page_schedule(con, sess, user, qs)
            if path == "/attendance":
                return self._page_attendance(con, sess, user, qs)
            if path == "/exams":
                return self._page_exams(con, sess, user)
            if path == "/grades":
                return self._page_grades(con, sess, user, qs)
            if path == "/finance":
                return self._page_finance(con, sess, user, qs)
            if path == "/payouts":
                return self._page_payouts(con, sess, user, qs)
            if path == "/reports":
                return self._page_reports(con, sess, user, qs)
            if path == "/users":
                return self._page_users(con, sess, user)
            if path == "/security/logs":
                return self._page_security_logs(con, sess, user)
            if path == "/security/2fa":
                return self._page_security_2fa(con, sess, user)
            if path == "/site-admin":
                return self._page_site_admin(con, sess, user)
            if path == "/site-admin/backup":
                return self._get_site_admin_backup(con, sess, user)

            self._send_bytes("<h1>404 - الصفحة غير موجودة</h1>".encode("utf-8"), 404)
        finally:
            con.close()

    # --- POST Router ---
    def do_POST(self):
        path, _, _ = self._parse_url()
        fields, files = self._read_post()
        con = get_db()
        try:
            sess, user = self._get_session_and_user(con)

            if path == "/login":
                return self._post_login(con, fields)
            if path == "/register":
                return self._post_register(con, fields)
            if path == "/login/2fa":
                return self._post_login_2fa(con, sess, user, fields)

            if not sess or not user or sess["pending_2fa"]:
                if self.headers.get("X-Requested-With") == "XMLHttpRequest":
                    return self._send_json({"success": False, "error": "انتهت الجلسة"}, 401)
                return self._redirect("/login")

            if not self._check_csrf(sess, fields):
                if self.headers.get("X-Requested-With") == "XMLHttpRequest":
                    return self._send_json({"success": False, "error": "رمز الحماية CSRF غير صالح"}, 403)
                self._flash(sess["token"], "danger", "رمز الحماية CSRF غير صالح، أعد المحاولة.")
                return self._redirect(self.headers.get("Referer", "/branches"))

            if path == "/logout":
                SITE_ADMIN_UNLOCKED.discard(sess["token"])
                log_security_event(con, user, "logout", "تسجيل خروج من النظام", self._client_ip())
                con.execute("DELETE FROM sessions WHERE token=?", (sess["token"],))
                con.commit()
                return self._redirect("/login", [("Set-Cookie", "ss_session=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax")])

            routes = {
                "/branches/create": self._post_branch_create,
                "/branches/update": self._post_branch_update,
                "/branches/delete": self._post_branch_delete,
                "/groups/create": self._post_group_create,
                "/groups/update": self._post_group_update,
                "/groups/delete": self._post_group_delete,
                "/students/create": lambda c, s, u, f: self._post_student_create(c, s, u, f, files),
                "/students/update": lambda c, s, u, f: self._post_student_update(c, s, u, f, files),
                "/students/delete": self._post_student_delete,
                "/student-codes/generate": self._post_student_code_generate,
                "/teachers/create": self._post_teacher_create,
                "/teachers/update": self._post_teacher_update,
                "/teachers/delete": self._post_teacher_delete,
                "/rooms/create": self._post_room_create,
                "/rooms/update": self._post_room_update,
                "/rooms/delete": self._post_room_delete,
                "/schedule/create": self._post_schedule_create,
                "/schedule/update": self._post_schedule_update,
                "/schedule/delete": self._post_schedule_delete,
                "/attendance/lecture/create": self._post_lecture_create,
                "/attendance/record": self._post_attendance_record,
                "/exams/create": self._post_exam_create,
                "/exams/update": self._post_exam_update,
                "/exams/delete": self._post_exam_delete,
                "/grades/save-bulk": self._post_grades_bulk,
                "/grades/save-single": self._post_grades_single,
                "/grades/override": self._post_grades_override,
                "/finance/invoice/create": self._post_invoice_create,
                "/finance/invoice/pay": self._post_invoice_pay,
                "/finance/payment/void": self._post_payment_void,
                "/finance/expense/create": self._post_expense_create,
                "/finance/expense/delete": self._post_expense_delete,
                "/payouts/create": self._post_payout_create,
                "/users/create": self._post_user_create,
                "/users/update": self._post_user_update,
                "/users/delete": self._post_user_delete,
                "/security/2fa/enable": self._post_2fa_enable,
                "/security/2fa/disable": self._post_2fa_disable,
                "/security/2fa/dismiss": self._post_2fa_dismiss,
                "/system/wipe-data": self._post_wipe_data,
                "/portal/parent/link": self._post_parent_link,
                "/portal/notifications/prefs": self._post_portal_notif_prefs,
                "/portal/notifications/read": self._post_portal_notif_read,
                "/notifications/send": self._post_notifications_send,
                "/site-admin/unlock": self._post_site_admin_unlock,
                "/site-admin/lock": self._post_site_admin_lock,
                "/site-admin/settings": self._post_site_admin_settings,
                "/site-admin/user-password": self._post_site_admin_user_password,
                "/site-admin/user-toggle": self._post_site_admin_user_toggle,
                "/site-admin/restore": lambda c, s, u, f: self._post_site_admin_restore(c, s, u, f, files),
            }
            handler = routes.get(path)
            if handler:
                return handler(con, sess, user, fields)

            self._send_bytes(b"Not Found", 404, "text/plain")
        finally:
            con.close()

    # =========================================================================
    # Auth & 2FA
    # =========================================================================
    def _home_route_for(self, user: dict) -> str:
        role = user.get("role")
        if role == "student" or user_has_perm(user, "student_portal.view"):
            return "/portal/student"
        if role == "parent" or user_has_perm(user, "parent_portal.view"):
            return "/portal/parent"
        if user_has_perm(user, "branches.view"):
            return "/branches"
        if user_has_perm(user, "dashboard.view"):
            return "/dashboard"
        return "/security/2fa"

    def _post_login(self, con, fields):
        ident = self._get_field(fields, "identifier")
        pwd = self._get_field(fields, "password")
        row = con.execute(
            "SELECT * FROM users WHERE (lower(email)=lower(?) OR lower(username)=lower(?)) AND is_active=1",
            (ident, ident),
        ).fetchone()
        if not row or not verify_password(pwd, row["password_hash"]):
            log_security_event(con, None, "login_failed", f"محاولة دخول فاشلة للحساب: {ident}", self._client_ip(), "warning")
            con.commit()
            self._flash("anon", "danger", "بيانات الدخول غير صحيحة أو الحساب معطل.")
            return self._redirect("/login")

        user = dict(row)
        site_cfg = get_site_settings(con)
        if site_cfg.get("maintenance_mode") == "1" and user.get("role") != "owner":
            self._flash("anon", "warning", "المنصة في وضع الصيانة المؤقت حالياً — يرجى المحاولة لاحقاً.")
            return self._redirect("/login")
        try:
            user["permissions"] = json.loads(user.get("permissions_json") or "[]")
        except Exception:
            user["permissions"] = []
        pending_2fa = 1 if user["totp_enabled"] else 0
        tok, _ = self._create_session(con, user["id"], pending_2fa=pending_2fa)
        if not pending_2fa:
            log_security_event(con, user, "login_success", f"تسجيل دخول ناجح ({user['role']})", self._client_ip())
        con.commit()
        cookie_hdr = f"ss_session={tok}; Path=/; Max-Age={86400*7}; HttpOnly; SameSite=Lax"
        return self._redirect("/login" if pending_2fa else self._home_route_for(user), [("Set-Cookie", cookie_hdr)])

    def _post_register(self, con, fields):
        site_cfg = get_site_settings(con)
        if site_cfg.get("maintenance_mode") == "1":
            self._flash("anon", "warning", "المنصة في وضع الصيانة المؤقت حالياً — التسجيل متوقف مؤقتاً.")
            return self._redirect("/login")
        role = self._get_field(fields, "role")
        if role not in ("student", "parent"):
            self._flash("anon", "danger", "إنشاء الحساب متاح للطلاب وأولياء الأمور فقط.")
            return self._redirect("/login")
        if role == "student" and site_cfg.get("allow_student_reg") != "1":
            self._flash("anon", "warning", "التسجيل الذاتي للطلاب متوقف حالياً من إدارة المنصة.")
            return self._redirect("/login")
        if role == "parent" and site_cfg.get("allow_parent_reg") != "1":
            self._flash("anon", "warning", "التسجيل الذاتي لأولياء الأمور متوقف حالياً من إدارة المنصة.")
            return self._redirect("/login")
        full_name = self._get_field(fields, "full_name")
        email_val = self._get_field(fields, "email").lower()
        pwd = self._get_field(fields, "password")
        phone = self._get_field(fields, "phone")
        if not full_name or not email_val or len(pwd) < 4:
            self._flash("anon", "danger", "أكمل جميع الحقول المطلوبة (كلمة المرور 4 أحرف على الأقل).")
            return self._redirect("/login")
        if con.execute("SELECT 1 FROM users WHERE lower(email)=lower(?)", (email_val,)).fetchone():
            self._flash("anon", "danger", "هذا البريد الإلكتروني مسجل بالفعل.")
            return self._redirect("/login")

        if role == "student":
            gid_raw = self._get_field(fields, "group_id")
            if not gid_raw or not gid_raw.isdigit():
                self._flash("anon", "danger", "اختيار المجموعة إجباري لإنشاء حساب الطالب.")
                return self._redirect("/login")
            gid = int(gid_raw)
            g_row = con.execute("SELECT * FROM groups WHERE id=?", (gid,)).fetchone()
            if not g_row:
                self._flash("anon", "danger", "المجموعة المختارة غير موجودة، اختر مجموعة صحيحة.")
                return self._redirect("/login")
            p_phone = self._get_field(fields, "parent_phone")
            if site_cfg.get("require_parent_phone", "1") == "1" and not p_phone:
                self._flash("anon", "danger", "رقم هاتف ولي الأمر إجباري لإتمام تسجيل الطالب.")
                return self._redirect("/login")
            serial = generate_group_student_code(con, gid)
            cur_s = con.execute(
                """INSERT INTO students (serial_number, name, phone, parent_phone, group_id, branch_id, billing_type)
                VALUES (?, ?, ?, ?, ?, ?, ?)""",
                (serial, full_name, phone, p_phone, gid, g_row["branch_id"], g_row["billing_type"] or "monthly"),
            )
            stu_id = cur_s.lastrowid
            username = serial
            cur = con.execute(
                """INSERT INTO users (full_name, username, email, password_hash, role, phone, student_id, permissions_json, is_active, twofa_dismissed)
                VALUES (?, ?, ?, ?, 'student', ?, ?, ?, 1, 1)""",
                (full_name, username, email_val, hash_password(pwd), phone, stu_id, json.dumps(PERMISSION_PRESETS["student"]["permissions"])),
            )
            uid = cur.lastrowid
            tok, _ = self._create_session(con, uid, pending_2fa=0)
            log_security_event(con, {"id": uid, "username": username}, "student_registered", f"تسجيل طالب جديد في مجموعة {g_row['name']} وتوليد الكود التلقائي {serial}: {full_name}", self._client_ip())
            con.commit()
            self._flash(tok, "success", f"تم إنشاء حسابك بنجاح! كود الطالب التلقائي الخاص بك هو: {serial} (احتفظ به لتسجيل دخول ولي الأمر).")
            return self._redirect("/portal/student", [("Set-Cookie", f"ss_session={tok}; Path=/; Max-Age={86400*7}; HttpOnly; SameSite=Lax")])

        code_inp = self._get_field(fields, "student_code").upper()
        if not code_inp:
            self._flash("anon", "danger", "إدخال كود الطالب إجباري لإنشاء حساب ولي الأمر.")
            return self._redirect("/login")
        stu = con.execute("SELECT id, name, serial_number FROM students WHERE upper(serial_number)=?", (code_inp,)).fetchone()
        if not stu:
            self._flash("anon", "danger", "لم نجد طالباً بهذا الكود! تأكد من كود الطالب الصادر من إدارة المجموعة.")
            return self._redirect("/login")
        base_u = email_val.split("@")[0]
        uname = base_u if not con.execute("SELECT 1 FROM users WHERE username=?", (base_u,)).fetchone() else f"{base_u}_{secrets.token_hex(2)}"
        cur = con.execute(
            """INSERT INTO users (full_name, username, email, password_hash, role, phone, linked_student_ids_json, permissions_json, is_active, twofa_dismissed)
            VALUES (?, ?, ?, ?, 'parent', ?, ?, ?, 1, 1)""",
            (full_name, uname, email_val, hash_password(pwd), phone, json.dumps([stu["id"]]), json.dumps(PERMISSION_PRESETS["parent"]["permissions"])),
        )
        uid = cur.lastrowid
        tok, _ = self._create_session(con, uid, pending_2fa=0)
        log_security_event(con, {"id": uid, "username": uname}, "parent_registered", f"إنشاء حساب ولي أمر: {full_name} (طالب: {stu['serial_number']})", self._client_ip())
        con.commit()
        return self._redirect("/portal/parent", [("Set-Cookie", f"ss_session={tok}; Path=/; Max-Age={86400*7}; HttpOnly; SameSite=Lax")])

    def _build_portal_card(self, con, stu_row) -> dict:
        s = dict(stu_row)
        att_rows = [
            dict(r) for r in con.execute(
                "SELECT a.status, l.title, l.lecture_date FROM attendance a JOIN lectures l ON l.id=a.lecture_id WHERE a.student_id=? ORDER BY l.lecture_date DESC, a.id DESC",
                (s["id"],),
            )
        ]
        counts = {"present": 0, "absent": 0, "excused": 0}
        for a in att_rows:
            if a["status"] in ("present", "compensatory"):
                counts["present"] += 1
            elif a["status"] == "excused":
                counts["excused"] += 1
            else:
                counts["absent"] += 1
        grades = [
            dict(r) for r in con.execute(
                "SELECT g.grade, e.name AS exam_name, e.max_grade, e.pass_grade, e.exam_date FROM grades g JOIN exams e ON e.id=g.exam_id WHERE g.student_id=? ORDER BY e.exam_date DESC",
                (s["id"],),
            )
        ]
        invoices = [dict(r) for r in con.execute("SELECT * FROM invoices WHERE student_id=? ORDER BY id DESC", (s["id"],))]
        outstanding = sum(max(0.0, float(i["net_amount"]) - float(i["paid_amount"])) for i in invoices if i["status"] != "paid")
        schedules = [dict(r) for r in con.execute("SELECT * FROM schedules WHERE group_id=? ORDER BY day_of_week, start_time", (s["group_id"],))] if s.get("group_id") else []
        return {"student": s, "attendance": att_rows, "att_counts": counts, "grades": grades, "invoices": invoices, "outstanding": round(outstanding, 2), "schedules": schedules}

    def _load_portal_notifications(self, con, user: dict, mode: str, student_ids: list[int], group_ids: list[int]):
        notif_enabled = bool(user.get("notifications_enabled"))
        default_prefs = {"attendance": 1, "grades": 1, "finance": 1, "announcements": 1}
        try:
            prefs = {**default_prefs, **(json.loads(user.get("notification_prefs_json") or "{}"))}
        except Exception:
            prefs = default_prefs
        enabled_kinds = [k for k, v in prefs.items() if v]
        if not notif_enabled or not enabled_kinds:
            return notif_enabled, prefs, [], 0
        rows = [
            dict(r)
            for r in con.execute(
                "SELECT * FROM notifications WHERE target_role IN ('all', ?) ORDER BY id DESC LIMIT 40",
                (mode,),
            )
        ]
        filtered = []
        for n in rows:
            if n.get("kind") not in enabled_kinds:
                continue
            sid = n.get("student_id")
            gid = n.get("group_id")
            if sid is not None and int(sid) not in student_ids:
                continue
            if sid is None and gid is not None and int(gid) not in group_ids:
                continue
            filtered.append(n)
        unread = sum(1 for n in filtered if not n.get("is_read"))
        return notif_enabled, prefs, filtered, unread

    def _page_portal(self, con, sess, user, mode: str):
        cards = []
        student_ids = []
        group_ids = []
        if mode == "student":
            row = con.execute(
                "SELECT s.*, g.name AS group_name, b.name AS branch_name FROM students s LEFT JOIN groups g ON g.id=s.group_id LEFT JOIN branches b ON b.id=s.branch_id WHERE s.id=? OR upper(s.serial_number)=upper(?)",
                (user.get("student_id") or -1, user.get("username") or ""),
            ).fetchone()
            if row:
                student_ids.append(row["id"])
                if row["group_id"]:
                    group_ids.append(row["group_id"])
                cards.append(self._build_portal_card(con, row))
            notif_enabled, notif_prefs, notifications, unread_count = self._load_portal_notifications(con, user, "student", student_ids, group_ids)
            return self._render(
                "portal.html", sess, user, active_page="student_portal", page_title="بوابة الطالب", mode="student",
                cards=cards, notif_enabled=notif_enabled, notif_prefs=notif_prefs, notifications=notifications, unread_count=unread_count,
            )

        linked = set()
        try:
            for sid in json.loads(user.get("linked_student_ids_json") or "[]"):
                linked.add(int(sid))
        except Exception:
            pass
        if user.get("phone"):
            for r in con.execute("SELECT id FROM students WHERE parent_phone=?", (user["phone"],)):
                linked.add(r["id"])
        for sid in sorted(linked):
            row = con.execute(
                "SELECT s.*, g.name AS group_name, b.name AS branch_name FROM students s LEFT JOIN groups g ON g.id=s.group_id LEFT JOIN branches b ON b.id=s.branch_id WHERE s.id=?",
                (sid,),
            ).fetchone()
            if row:
                student_ids.append(row["id"])
                if row["group_id"]:
                    group_ids.append(row["group_id"])
                cards.append(self._build_portal_card(con, row))
        notif_enabled, notif_prefs, notifications, unread_count = self._load_portal_notifications(con, user, "parent", student_ids, group_ids)
        return self._render(
            "portal.html", sess, user, active_page="parent_portal", page_title="بوابة ولي الأمر", mode="parent",
            cards=cards, notif_enabled=notif_enabled, notif_prefs=notif_prefs, notifications=notifications, unread_count=unread_count,
        )

    def _post_portal_notif_prefs(self, con, sess, user, fields):
        enabled = 1 if self._get_field(fields, "notifications_enabled") == "1" else 0
        prefs = {
            "attendance": 1 if self._get_field(fields, "pref_attendance") == "1" else 0,
            "grades": 1 if self._get_field(fields, "pref_grades") == "1" else 0,
            "finance": 1 if self._get_field(fields, "pref_finance") == "1" else 0,
            "announcements": 1 if self._get_field(fields, "pref_announcements") == "1" else 0,
        }
        con.execute(
            "UPDATE users SET notifications_enabled=?, notification_prefs_json=? WHERE id=?",
            (enabled, json.dumps(prefs), user["id"]),
        )
        con.commit()
        self._flash(sess["token"], "success", "تم تفعيل الإشعارات الفورية وحفظ تفضيلاتك بنجاح 🔔" if enabled else "تم إيقاف الإشعارات.")
        nxt = self._get_field(fields, "next") or self._home_route_for(user)
        return self._redirect(nxt)

    def _post_portal_notif_read(self, con, sess, user, fields):
        con.execute("UPDATE notifications SET is_read=1 WHERE is_read=0")
        con.commit()
        self._flash(sess["token"], "info", "تم تحديد جميع الإشعارات كمقروءة.")
        nxt = self._get_field(fields, "next") or self._home_route_for(user)
        return self._redirect(nxt)

    def _post_notifications_send(self, con, sess, user, fields):
        if not (user_has_perm(user, "student_codes.view") or user_has_perm(user, "students.view")):
            self._flash(sess["token"], "danger", "ليس لديك صلاحية إرسال إشعارات.")
            return self._redirect(self._home_route_for(user))
        title = self._get_field(fields, "title")
        body = self._get_field(fields, "body")
        target_role = self._get_field(fields, "target_role", "all")
        if target_role not in ("all", "student", "parent"):
            target_role = "all"
        gid_raw = self._get_field(fields, "group_id")
        gid = int(gid_raw) if gid_raw and gid_raw.isdigit() else None
        if title and body:
            create_notification(con, title, body, kind="announcements", student_id=None, group_id=gid, target_role=target_role)
            log_security_event(con, user, "notification_sent", f"إرسال إشعار ({target_role}): {title}", self._client_ip())
            con.commit()
            self._flash(sess["token"], "success", f"تم إرسال الإشعار «{title}» لجميع الطلاب وأولياء الأمور المفعّلين للإشعارات 🔔")
        return self._redirect("/student-codes")

    def _post_parent_link(self, con, sess, user, fields):
        code = self._get_field(fields, "student_code").upper()
        st = con.execute("SELECT id, name FROM students WHERE upper(serial_number)=?", (code,)).fetchone()
        if not st:
            self._flash(sess["token"], "danger", "لم يتم العثور على طالب بهذا الكود.")
            return self._redirect("/portal/parent")
        linked = set(json.loads(user.get("linked_student_ids_json") or "[]"))
        linked.add(st["id"])
        con.execute("UPDATE users SET linked_student_ids_json=? WHERE id=?", (json.dumps(sorted(linked)), user["id"]))
        con.commit()
        self._flash(sess["token"], "success", f"تم ربط الطالب «{st['name']}» بحسابك بنجاح.")
        return self._redirect("/portal/parent")

    def _post_login_2fa(self, con, sess, user, fields):
        if not sess or not user:
            return self._redirect("/login")
        code = self._get_field(fields, "code").upper()
        ok = verify_totp(user["totp_secret"], code)
        if not ok:
            rec_codes = json.loads(user.get("recovery_codes_json") or "[]")
            if code in rec_codes:
                rec_codes.remove(code)
                con.execute("UPDATE users SET recovery_codes_json=? WHERE id=?", (json.dumps(rec_codes), user["id"]))
                ok = True
        if not ok:
            self._flash(sess["token"], "danger", "رمز المصادقة الثنائية غير صحيح.")
            return self._redirect("/login")
        con.execute("UPDATE sessions SET pending_2fa=0 WHERE token=?", (sess["token"],))
        log_security_event(con, user, "login_2fa_success", "تم التحقق عبر المصادقة الثنائية بنجاح", self._client_ip())
        con.commit()
        return self._redirect("/branches")

    # =========================================================================
    # Pages
    # =========================================================================
    def _page_dashboard(self, con, sess, user):
        date_from = date.today().replace(day=1).isoformat()
        date_to = date.today().isoformat()
        branches, totals = compute_branch_summaries(con, date_from, date_to)
        stats = {
            "students": con.execute("SELECT COUNT(*) FROM students").fetchone()[0],
            "groups": con.execute("SELECT COUNT(*) FROM groups").fetchone()[0],
            "teachers": con.execute("SELECT COUNT(*) FROM teachers WHERE is_active=1").fetchone()[0],
            "branches": len(branches),
            "revenue": totals["revenue"],
            "arrears": totals["arrears"],
            "net": totals["net"],
            "exams": con.execute("SELECT COUNT(*) FROM exams").fetchone()[0],
        }
        recent_payments = [
            dict(r)
            for r in con.execute(
                """SELECT p.*, s.name AS student_name, b.name AS branch_name
                FROM payments p
                JOIN students s ON s.id=p.student_id
                LEFT JOIN branches b ON b.id=p.branch_id
                WHERE p.is_void=0 ORDER BY p.id DESC LIMIT 6"""
            )
        ]
        recent_lectures = [
            dict(r)
            for r in con.execute(
                """SELECT l.*, g.name AS group_name,
                (SELECT COUNT(*) FROM attendance a WHERE a.lecture_id=l.id AND a.status IN ('present','compensatory')) AS present_cnt
                FROM lectures l JOIN groups g ON g.id=l.group_id
                ORDER BY l.lecture_date DESC, l.id DESC LIMIT 5"""
            )
        ]
        self._render(
            "dashboard.html",
            sess,
            user,
            active_page="dashboard",
            page_title="لوحة التحكم الرئيسية",
            stats=stats,
            branches=branches,
            recent_payments=recent_payments,
            recent_lectures=recent_lectures,
        )

    def _page_branches(self, con, sess, user, qs):
        date_from = qs.get("from") or date.today().replace(day=1).isoformat()
        date_to = qs.get("to") or date.today().isoformat()
        branches, totals = compute_branch_summaries(con, date_from, date_to)
        self._render(
            "branches.html",
            sess,
            user,
            active_page="branches",
            page_title="إدارة الفروع والملخص المالي",
            branches=branches,
            totals=totals,
            date_from=date_from,
            date_to=date_to,
        )

    def _page_groups(self, con, sess, user, qs):
        branch_filter = qs.get("branch_id", "")
        sql = """
            SELECT g.*, b.name AS branch_name, t.name AS teacher_name, r.name AS room_name,
            (SELECT COUNT(*) FROM students s WHERE s.group_id=g.id) AS students_count
            FROM groups g
            LEFT JOIN branches b ON b.id=g.branch_id
            LEFT JOIN teachers t ON t.id=g.teacher_id
            LEFT JOIN rooms r ON r.id=g.room_id
        """
        params = []
        if branch_filter:
            sql += " WHERE g.branch_id=?"
            params.append(int(branch_filter))
        sql += " ORDER BY g.id DESC"
        groups = [dict(r) for r in con.execute(sql, params)]
        branches = [dict(r) for r in con.execute("SELECT * FROM branches ORDER BY id")]
        teachers = [dict(r) for r in con.execute("SELECT * FROM teachers WHERE is_active=1 ORDER BY name")]
        rooms = [dict(r) for r in con.execute("SELECT * FROM rooms ORDER BY name")]
        self._render(
            "groups.html",
            sess,
            user,
            active_page="groups",
            page_title="إدارة المجموعات",
            groups=groups,
            branches=branches,
            teachers=teachers,
            rooms=rooms,
            branch_filter=branch_filter,
        )

    def _page_students(self, con, sess, user, qs):
        group_filter = qs.get("group_id", "")
        branch_filter = qs.get("branch_id", "")
        sql = """
            SELECT s.*, g.name AS group_name, b.name AS branch_name,
            COALESCE((SELECT SUM(MAX(0, i.net_amount - i.paid_amount)) FROM invoices i WHERE i.student_id=s.id AND i.status != 'paid'), 0) AS outstanding
            FROM students s
            LEFT JOIN groups g ON g.id=s.group_id
            LEFT JOIN branches b ON b.id=s.branch_id
            WHERE 1=1
        """
        params = []
        if group_filter:
            sql += " AND s.group_id=?"
            params.append(int(group_filter))
        if branch_filter:
            sql += " AND s.branch_id=?"
            params.append(int(branch_filter))
        sql += " ORDER BY s.id DESC"
        students = [dict(r) for r in con.execute(sql, params)]
        groups = [dict(r) for r in con.execute("SELECT * FROM groups ORDER BY name")]
        branches = [dict(r) for r in con.execute("SELECT * FROM branches ORDER BY id")]
        self._render(
            "students.html",
            sess,
            user,
            active_page="students",
            page_title="إدارة الطلاب",
            students=students,
            groups=groups,
            branches=branches,
            group_filter=group_filter,
            branch_filter=branch_filter,
        )

    def _page_student_codes(self, con, sess, user, qs):
        group_filter = qs.get("group_id", "")
        groups = [dict(r) for r in con.execute("SELECT * FROM groups ORDER BY id ASC")]
        sql = """
            SELECT s.*, g.name AS group_name, COALESCE(NULLIF(g.code_prefix, ''), 'G' || g.id) AS group_prefix
            FROM students s
            LEFT JOIN groups g ON g.id=s.group_id
            WHERE 1=1
        """
        params = []
        if group_filter:
            sql += " AND s.group_id=?"
            params.append(int(group_filter))
        sql += " ORDER BY s.id DESC"
        students = [dict(r) for r in con.execute(sql, params)]
        active_stu_ids = set()
        active_stu_usernames = set()
        stu_notif_ids = set()
        for r in con.execute("SELECT student_id, username, notifications_enabled FROM users WHERE role='student'"):
            if r["student_id"]:
                active_stu_ids.add(r["student_id"])
                if r["notifications_enabled"]:
                    stu_notif_ids.add(r["student_id"])
            if r["username"]:
                active_stu_usernames.add(r["username"].upper())
        linked_parent_ids = set()
        parent_notif_ids = set()
        for r in con.execute("SELECT linked_student_ids_json, notifications_enabled FROM users WHERE role='parent'"):
            try:
                for sid in json.loads(r["linked_student_ids_json"] or "[]"):
                    linked_parent_ids.add(int(sid))
                    if r["notifications_enabled"]:
                        parent_notif_ids.add(int(sid))
            except Exception:
                pass
        for s in students:
            s["student_account_active"] = (s["id"] in active_stu_ids) or ((s["serial_number"] or "").upper() in active_stu_usernames)
            s["parent_account_linked"] = s["id"] in linked_parent_ids
            s["student_notif_on"] = s["id"] in stu_notif_ids
            s["parent_notif_on"] = s["id"] in parent_notif_ids

        self._render(
            "student_codes.html",
            sess,
            user,
            active_page="student_codes",
            page_title="أكواد الطلاب حسب المجموعة",
            groups=groups,
            students=students,
            group_filter=group_filter,
            new_code=qs.get("new_code", ""),
            new_name=qs.get("new_name", ""),
            new_group=qs.get("new_group", ""),
            new_phone=qs.get("new_phone", ""),
            new_parent_phone=qs.get("new_parent_phone", ""),
        )

    def _post_student_code_generate(self, con, sess, user, fields):
        if not user_has_perm(user, "student_codes.create"):
            self._flash(sess["token"], "warning", "ليس لديك صلاحية إصدار أكواد طلاب.")
            return self._redirect("/student-codes")
        name = self._get_field(fields, "name")
        gid_raw = self._get_field(fields, "group_id")
        if not name or not gid_raw:
            self._flash(sess["token"], "danger", "اختر المجموعة وأدخل اسم الطالب لإصدار الكود التلقائي.")
            return self._redirect("/student-codes")
        gid = int(gid_raw)
        g_row = con.execute("SELECT * FROM groups WHERE id=?", (gid,)).fetchone()
        if not g_row:
            self._flash(sess["token"], "danger", "المجموعة المختارة غير موجودة.")
            return self._redirect("/student-codes")
        phone = self._get_field(fields, "phone")
        parent_phone = self._get_field(fields, "parent_phone")
        serial = generate_group_student_code(con, gid)
        con.execute(
            """INSERT INTO students (serial_number, name, phone, parent_phone, group_id, branch_id, billing_type)
            VALUES (?, ?, ?, ?, ?, ?, ?)""",
            (
                serial,
                name,
                phone,
                parent_phone,
                gid,
                g_row["branch_id"],
                g_row["billing_type"] or "monthly",
            ),
        )
        log_security_event(con, user, "student_code_generated", f"إصدار كود تلقائي {serial} للطالب {name} في مجموعة {g_row['name']}", self._client_ip())
        con.commit()
        q = urllib.parse.urlencode({
            "group_id": gid,
            "new_code": serial,
            "new_name": name,
            "new_group": g_row["name"],
            "new_phone": phone,
            "new_parent_phone": parent_phone,
        })
        return self._redirect(f"/student-codes?{q}")

    def _api_student_profile(self, con, student_id: int):
        row = con.execute(
            "SELECT s.*, g.name AS group_name FROM students s LEFT JOIN groups g ON g.id=s.group_id WHERE s.id=?",
            (student_id,),
        ).fetchone()
        if not row:
            return self._send_json({"success": False, "error": "الطالب غير موجود"}, 404)
        att_counts = {"present": 0, "absent": 0, "excused": 0, "compensatory": 0}
        for r in con.execute("SELECT status, COUNT(*) AS cnt FROM attendance WHERE student_id=? GROUP BY status", (student_id,)):
            if r["status"] in att_counts:
                att_counts[r["status"]] = r["cnt"]
        grades = [
            dict(r)
            for r in con.execute(
                """SELECT g.grade, e.name AS exam_name, e.max_grade, e.pass_grade
                FROM grades g JOIN exams e ON e.id=g.exam_id
                WHERE g.student_id=? ORDER BY e.exam_date DESC""",
                (student_id,),
            )
        ]
        invoices = [
            dict(r)
            for r in con.execute(
                "SELECT invoice_number, billing_period, due_date, net_amount, paid_amount, status FROM invoices WHERE student_id=? ORDER BY id DESC",
                (student_id,),
            )
        ]
        outstanding = sum(max(0.0, float(i["net_amount"]) - float(i["paid_amount"])) for i in invoices if i["status"] != "paid")
        return self._send_json(
            {
                "success": True,
                "student": dict(row),
                "attendance": att_counts,
                "grades": grades,
                "invoices": invoices,
                "outstanding": round(outstanding, 2),
                "outstanding_formatted": fmt_money(outstanding),
            }
        )

    def _page_teachers(self, con, sess, user, qs):
        teachers = [
            dict(r)
            for r in con.execute(
                """SELECT t.*, b.name AS branch_name,
                (SELECT COUNT(*) FROM groups g WHERE g.teacher_id=t.id) AS groups_count
                FROM teachers t LEFT JOIN branches b ON b.id=t.branch_id ORDER BY t.id DESC"""
            )
        ]
        branches = [dict(r) for r in con.execute("SELECT * FROM branches ORDER BY id")]
        self._render("teachers.html", sess, user, active_page="teachers", page_title="إدارة المدرسين", teachers=teachers, branches=branches)

    def _page_rooms(self, con, sess, user, qs):
        rooms = [
            dict(r)
            for r in con.execute(
                "SELECT r.*, b.name AS branch_name FROM rooms r LEFT JOIN branches b ON b.id=r.branch_id ORDER BY r.id DESC"
            )
        ]
        branches = [dict(r) for r in con.execute("SELECT * FROM branches ORDER BY id")]
        self._render("rooms.html", sess, user, active_page="rooms", page_title="إدارة القاعات", rooms=rooms, branches=branches)

    def _page_schedule(self, con, sess, user, qs):
        branch_filter = qs.get("branch_id", "")
        sql = """
            SELECT sc.*, b.name AS branch_name, g.name AS group_name, t.name AS teacher_name, r.name AS room_name
            FROM schedules sc
            LEFT JOIN branches b ON b.id=sc.branch_id
            LEFT JOIN groups g ON g.id=sc.group_id
            LEFT JOIN teachers t ON t.id=sc.teacher_id
            LEFT JOIN rooms r ON r.id=sc.room_id
        """
        params = []
        if branch_filter:
            sql += " WHERE sc.branch_id=?"
            params.append(int(branch_filter))
        sql += " ORDER BY sc.day_of_week ASC, sc.start_time ASC"
        items = [dict(r) for r in con.execute(sql, params)]
        by_day = {d: [] for d in range(7)}
        for it in items:
            by_day.setdefault(it["day_of_week"], []).append(it)
        branches = [dict(r) for r in con.execute("SELECT * FROM branches ORDER BY id")]
        groups = [dict(r) for r in con.execute("SELECT * FROM groups ORDER BY name")]
        teachers = [dict(r) for r in con.execute("SELECT * FROM teachers WHERE is_active=1 ORDER BY name")]
        rooms = [dict(r) for r in con.execute("SELECT * FROM rooms ORDER BY name")]
        self._render(
            "schedule.html",
            sess,
            user,
            active_page="schedule",
            page_title="الجدول الأسبوعي",
            by_day=by_day,
            total_slots=len(items),
            branches=branches,
            groups=groups,
            teachers=teachers,
            rooms=rooms,
            branch_filter=branch_filter,
        )

    def _page_attendance(self, con, sess, user, qs):
        groups = [dict(r) for r in con.execute("SELECT * FROM groups ORDER BY id")]
        group_id = int(qs.get("group_id") or (groups[0]["id"] if groups else 0))
        lectures = [dict(r) for r in con.execute("SELECT * FROM lectures WHERE group_id=? ORDER BY lecture_date DESC, id DESC", (group_id,))]
        lecture_id = int(qs.get("lecture_id") or (lectures[0]["id"] if lectures else 0))

        group_students = []
        comp_records = []
        cfg = {
            "groupStudents": {},
            "allStudents": {},
            "lectureId": lecture_id,
            "recordUrl": "/attendance/record",
            "maxAbsences": MAX_ABSENCES,
        }
        counters = {"present": 0, "absent": 0, "excused": 0, "comp": 0}

        if lecture_id:
            att_map = {
                r["student_id"]: dict(r)
                for r in con.execute("SELECT * FROM attendance WHERE lecture_id=?", (lecture_id,))
            }
            for s in con.execute("SELECT * FROM students WHERE group_id=? ORDER BY name", (group_id,)):
                sd = dict(s)
                rec = att_map.get(sd["id"])
                sd["att_status"] = rec["status"] if rec else "absent"
                sd["absences_total"] = con.execute(
                    "SELECT COUNT(*) FROM attendance WHERE student_id=? AND status='absent'", (sd["id"],)
                ).fetchone()[0]
                bal = con.execute(
                    "SELECT COALESCE(SUM(MAX(0, net_amount - paid_amount)), 0) FROM invoices WHERE student_id=? AND status != 'paid'",
                    (sd["id"],),
                ).fetchone()[0]
                sd["balance"] = round(float(bal), 2)
                if sd["att_status"] == "present":
                    counters["present"] += 1
                elif sd["att_status"] == "excused":
                    counters["excused"] += 1
                elif sd["att_status"] == "compensatory":
                    counters["comp"] += 1
                else:
                    counters["absent"] += 1
                group_students.append(sd)
                cfg["groupStudents"][sd["serial_number"].upper()] = {
                    "id": sd["id"],
                    "name": sd["name"],
                    "serial": sd["serial_number"],
                    "photo": sd["photo_url"],
                    "balance": sd["balance"],
                    "balance_text": fmt_money(sd["balance"]),
                }

            comp_records = [
                dict(r)
                for r in con.execute(
                    """SELECT a.*, s.name AS student_name, s.serial_number, g.name AS orig_group
                    FROM attendance a
                    JOIN students s ON s.id=a.student_id
                    LEFT JOIN groups g ON g.id=s.group_id
                    WHERE a.lecture_id=? AND a.status='compensatory' AND (s.group_id IS NULL OR s.group_id != ?)""",
                    (lecture_id, group_id),
                )
            ]
            counters["comp"] += len(comp_records)

            for s in con.execute("SELECT s.*, g.name AS group_name FROM students s LEFT JOIN groups g ON g.id=s.group_id"):
                bal = con.execute(
                    "SELECT COALESCE(SUM(MAX(0, net_amount - paid_amount)), 0) FROM invoices WHERE student_id=? AND status != 'paid'",
                    (s["id"],),
                ).fetchone()[0]
                cfg["allStudents"][s["serial_number"].upper()] = {
                    "id": s["id"],
                    "name": s["name"],
                    "serial": s["serial_number"],
                    "photo": s["photo_url"],
                    "group_name": s["group_name"] or "",
                    "balance": round(float(bal), 2),
                    "balance_text": fmt_money(bal),
                }

        self._render(
            "attendance.html",
            sess,
            user,
            active_page="attendance",
            page_title="تسجيل الحضور والباركود",
            groups=groups,
            group_id=group_id,
            lectures=lectures,
            lecture_id=lecture_id,
            group_students=group_students,
            comp_records=comp_records,
            counters=counters,
            att_cfg_json=json.dumps(cfg, ensure_ascii=False),
            override_hint=OVERRIDE_CODE,
        )

    def _page_exams(self, con, sess, user):
        exams = []
        for r in con.execute("SELECT * FROM exams ORDER BY exam_date DESC, id DESC"):
            ex = dict(r)
            grows = con.execute(
                "SELECT g.id, g.name FROM exam_groups eg JOIN groups g ON g.id=eg.group_id WHERE eg.exam_id=?",
                (ex["id"],),
            ).fetchall()
            ex["group_ids"] = [g["id"] for g in grows]
            ex["group_names"] = [g["name"] for g in grows]
            ex["graded_count"] = con.execute("SELECT COUNT(*) FROM grades WHERE exam_id=? AND grade IS NOT NULL", (ex["id"],)).fetchone()[0]
            exams.append(ex)
        groups = [dict(r) for r in con.execute("SELECT * FROM groups ORDER BY name")]
        self._render("exams.html", sess, user, active_page="exams", page_title="إدارة الامتحانات", exams=exams, groups=groups)

    def _page_grades(self, con, sess, user, qs):
        exams = [dict(r) for r in con.execute("SELECT * FROM exams ORDER BY exam_date DESC, id DESC")]
        exam_id = int(qs.get("exam_id") or (exams[0]["id"] if exams else 0))
        exam = next((e for e in exams if e["id"] == exam_id), None)
        students = []
        cfg = {
            "students": {},
            "examsBySerial": {e["serial_number"].upper(): e["id"] for e in exams},
            "examId": exam_id,
            "maxGrade": exam["max_grade"] if exam else 100,
            "passGrade": exam["pass_grade"] if exam else 50,
            "saveSingleUrl": "/grades/save-single",
            "overrideUrl": "/grades/override",
            "baseGradesUrl": "/grades",
        }
        if exam:
            gids = [r["group_id"] for r in con.execute("SELECT group_id FROM exam_groups WHERE exam_id=?", (exam_id,))]
            if gids:
                placeholders = ",".join("?" for _ in gids)
                srows = con.execute(
                    f"SELECT s.*, g.name AS group_name FROM students s LEFT JOIN groups g ON g.id=s.group_id WHERE s.group_id IN ({placeholders}) ORDER BY s.name",
                    gids,
                ).fetchall()
            else:
                srows = con.execute("SELECT s.*, g.name AS group_name FROM students s LEFT JOIN groups g ON g.id=s.group_id ORDER BY s.name").fetchall()
            gmap = {r["student_id"]: dict(r) for r in con.execute("SELECT * FROM grades WHERE exam_id=?", (exam_id,))}
            for s in srows:
                sd = dict(s)
                gr = gmap.get(sd["id"])
                sd["grade_id"] = gr["id"] if gr else None
                sd["grade_val"] = gr["grade"] if gr else None
                sd["override_reason"] = gr["override_reason"] if gr else ""
                students.append(sd)
                cfg["students"][sd["serial_number"].upper()] = {
                    "id": sd["id"],
                    "name": sd["name"],
                    "serial": sd["serial_number"],
                    "photo": sd["photo_url"],
                    "already_recorded": sd["grade_val"] is not None,
                    "grade_id": sd["grade_id"],
                    "current_grade": sd["grade_val"],
                }

        self._render(
            "grades.html",
            sess,
            user,
            active_page="grades",
            page_title="رصد الدرجات والباركود",
            exams=exams,
            exam=exam,
            students=students,
            grades_cfg_json=json.dumps(cfg, ensure_ascii=False),
            override_hint=OVERRIDE_CODE,
        )

    def _page_finance(self, con, sess, user, qs):
        branch_filter = qs.get("branch_id", "")
        tab = qs.get("tab") or "invoices"
        branches = [dict(r) for r in con.execute("SELECT * FROM branches ORDER BY id")]
        students = [dict(r) for r in con.execute("SELECT s.*, g.default_fee FROM students s LEFT JOIN groups g ON g.id=s.group_id ORDER BY s.name")]

        inv_sql = """
            SELECT i.*, s.name AS student_name, s.serial_number, b.name AS branch_name
            FROM invoices i JOIN students s ON s.id=i.student_id LEFT JOIN branches b ON b.id=i.branch_id
        """
        pay_sql = """
            SELECT p.*, s.name AS student_name, i.invoice_number, b.name AS branch_name
            FROM payments p JOIN students s ON s.id=p.student_id JOIN invoices i ON i.id=p.invoice_id LEFT JOIN branches b ON b.id=p.branch_id
        """
        exp_sql = "SELECT e.*, b.name AS branch_name FROM expenses e LEFT JOIN branches b ON b.id=e.branch_id"
        params = []
        if branch_filter:
            inv_sql += " WHERE i.branch_id=?"
            pay_sql += " WHERE p.branch_id=?"
            exp_sql += " WHERE e.branch_id=?"
            params = [int(branch_filter)]

        invoices = [dict(r) for r in con.execute(inv_sql + " ORDER BY i.id DESC", params)]
        for inv in invoices:
            inv["remaining"] = round(max(0.0, float(inv["net_amount"]) - float(inv["paid_amount"])), 2)
        payments = [dict(r) for r in con.execute(pay_sql + " ORDER BY p.id DESC", params)]
        expenses = [dict(r) for r in con.execute(exp_sql + " ORDER BY e.expense_date DESC, e.id DESC", params)]

        summary = {
            "collected": sum(float(p["amount"]) for p in payments if not p["is_void"]),
            "arrears": sum(inv["remaining"] for inv in invoices if inv["status"] != "paid"),
            "expenses": sum(float(e["amount"]) for e in expenses),
        }
        summary["net"] = round(summary["collected"] - summary["expenses"], 2)

        self._render(
            "finance.html",
            sess,
            user,
            active_page="finance",
            page_title="المالية والتحصيل والمصروفات",
            branches=branches,
            students=students,
            invoices=invoices,
            payments=payments,
            expenses=expenses,
            summary=summary,
            branch_filter=branch_filter,
            tab=tab,
            override_hint=OVERRIDE_CODE,
        )

    def _page_payouts(self, con, sess, user, qs):
        teachers = [dict(r) for r in con.execute("SELECT t.*, b.name AS branch_name FROM teachers t LEFT JOIN branches b ON b.id=t.branch_id ORDER BY t.name")]
        selected_tid = int(qs.get("teacher_id") or (teachers[0]["id"] if teachers else 0))
        selected_teacher = next((t for t in teachers if t["id"] == selected_tid), None)
        calc = {"collected": 0.0, "gross_due": 0.0, "already_paid": 0.0, "remaining": 0.0}
        if selected_teacher:
            collected = con.execute(
                """SELECT COALESCE(SUM(p.amount), 0) FROM payments p
                JOIN students s ON s.id=p.student_id
                JOIN groups g ON g.id=s.group_id
                WHERE g.teacher_id=? AND p.is_void=0""",
                (selected_tid,),
            ).fetchone()[0]
            already_paid = con.execute(
                "SELECT COALESCE(SUM(paid_amount), 0) FROM teacher_payouts WHERE teacher_id=?",
                (selected_tid,),
            ).fetchone()[0]
            if selected_teacher["payout_type"] == "percentage":
                gross_due = float(collected) * (float(selected_teacher["payout_rate"]) / 100.0)
            else:
                gross_due = float(selected_teacher["payout_rate"])
            calc = {
                "collected": round(float(collected), 2),
                "gross_due": round(gross_due, 2),
                "already_paid": round(float(already_paid), 2),
                "remaining": round(max(0.0, gross_due - float(already_paid)), 2),
            }
        payouts = [
            dict(r)
            for r in con.execute(
                """SELECT tp.*, t.name AS teacher_name, b.name AS branch_name
                FROM teacher_payouts tp JOIN teachers t ON t.id=tp.teacher_id LEFT JOIN branches b ON b.id=tp.branch_id
                ORDER BY tp.paid_at DESC, tp.id DESC"""
            )
        ]
        self._render(
            "payouts.html",
            sess,
            user,
            active_page="payouts",
            page_title="مستحقات المدرسين",
            teachers=teachers,
            selected_teacher=selected_teacher,
            calc=calc,
            payouts=payouts,
        )

    def _page_reports(self, con, sess, user, qs):
        date_from = qs.get("from") or date.today().replace(day=1).isoformat()
        date_to = qs.get("to") or date.today().isoformat()
        branches, totals = compute_branch_summaries(con, date_from, date_to)
        arrears_rows = [
            dict(r)
            for r in con.execute(
                """SELECT s.serial_number, s.name, s.phone, s.parent_phone, g.name AS group_name, b.name AS branch_name,
                SUM(MAX(0, i.net_amount - i.paid_amount)) AS remaining
                FROM invoices i
                JOIN students s ON s.id=i.student_id
                LEFT JOIN groups g ON g.id=s.group_id
                LEFT JOIN branches b ON b.id=s.branch_id
                WHERE i.status != 'paid'
                GROUP BY s.id HAVING remaining > 0 ORDER BY remaining DESC"""
            )
        ]
        exam_stats = [
            dict(r)
            for r in con.execute(
                """SELECT e.name, e.exam_date, e.max_grade, e.pass_grade,
                COUNT(g.id) AS total_graded,
                SUM(CASE WHEN g.grade >= e.pass_grade THEN 1 ELSE 0 END) AS passed,
                ROUND(AVG(g.grade), 1) AS avg_grade
                FROM exams e LEFT JOIN grades g ON g.exam_id=e.id AND g.grade IS NOT NULL
                GROUP BY e.id ORDER BY e.exam_date DESC"""
            )
        ]
        self._render(
            "reports.html",
            sess,
            user,
            active_page="reports",
            page_title="التقارير والإحصائيات",
            branches=branches,
            totals=totals,
            arrears_rows=arrears_rows,
            exam_stats=exam_stats,
            date_from=date_from,
            date_to=date_to,
        )

    def _page_users(self, con, sess, user):
        users = []
        for r in con.execute("SELECT u.*, b.name AS branch_name FROM users u LEFT JOIN branches b ON b.id=u.branch_id ORDER BY u.id"):
            ud = dict(r)
            try:
                ud["permissions"] = json.loads(ud.get("permissions_json") or "[]")
            except Exception:
                ud["permissions"] = []
            users.append(ud)
        branches = [dict(r) for r in con.execute("SELECT * FROM branches ORDER BY id")]
        self._render(
            "users.html",
            sess,
            user,
            active_page="users",
            page_title="المستخدمون والصلاحيات",
            users=users,
            branches=branches,
            perm_modules=PERMISSION_MODULES,
            presets=PERMISSION_PRESETS,
            presets_json=json.dumps(PERMISSION_PRESETS, ensure_ascii=False),
        )

    def _page_security_logs(self, con, sess, user):
        logs = [dict(r) for r in con.execute("SELECT * FROM security_logs ORDER BY id DESC LIMIT 200")]
        self._render("security_logs.html", sess, user, active_page="security_logs", page_title="سجل الحماية والتدقيق", logs=logs)

    def _page_security_2fa(self, con, sess, user):
        secret = user.get("totp_secret") or ""
        if not secret:
            secret = generate_totp_secret()
            con.execute("UPDATE users SET totp_secret=? WHERE id=?", (secret, user["id"]))
            con.commit()
            user["totp_secret"] = secret
        uri = totp_uri(secret, user["email"])
        recovery = json.loads(user.get("recovery_codes_json") or "[]")
        self._render(
            "security_2fa.html",
            sess,
            user,
            active_page="security_2fa",
            page_title="المصادقة الثنائية (2FA)",
            totp_secret=secret,
            totp_uri=uri,
            recovery_codes=recovery,
        )

    # =========================================================================
    # CRUD & AJAX POST Handlers
    # =========================================================================
    def _post_branch_create(self, con, sess, user, fields):
        name = self._get_field(fields, "name")
        if name:
            con.execute(
                "INSERT INTO branches (name, address, phone, manager_name, is_active) VALUES (?, ?, ?, ?, 1)",
                (name, self._get_field(fields, "address"), self._get_field(fields, "phone"), self._get_field(fields, "manager_name")),
            )
            log_security_event(con, user, "branch_created", f"إضافة فرع جديد: {name}", self._client_ip())
            con.commit()
            self._flash(sess["token"], "success", f"تم إضافة الفرع «{name}» بنجاح.")
        return self._redirect("/branches")

    def _post_branch_update(self, con, sess, user, fields):
        bid = int(self._get_field(fields, "id") or 0)
        name = self._get_field(fields, "name")
        is_active = 1 if self._get_field(fields, "is_active") == "1" else 0
        if bid and name:
            con.execute(
                "UPDATE branches SET name=?, address=?, phone=?, manager_name=?, is_active=? WHERE id=?",
                (name, self._get_field(fields, "address"), self._get_field(fields, "phone"), self._get_field(fields, "manager_name"), is_active, bid),
            )
            log_security_event(con, user, "branch_updated", f"تعديل بيانات الفرع #{bid}: {name}", self._client_ip())
            con.commit()
            self._flash(sess["token"], "success", "تم حفظ تعديلات الفرع بنجاح.")
        return self._redirect("/branches")

    def _post_branch_delete(self, con, sess, user, fields):
        bid = int(self._get_field(fields, "id") or 0)
        if bid == 1:
            self._flash(sess["token"], "warning", "لا يمكن حذف الفرع الرئيسي.")
        elif bid:
            con.execute("DELETE FROM branches WHERE id=?", (bid,))
            log_security_event(con, user, "branch_deleted", f"حذف الفرع #{bid}", self._client_ip(), "warning")
            con.commit()
            self._flash(sess["token"], "success", "تم حذف الفرع بنجاح.")
        return self._redirect("/branches")

    def _post_group_create(self, con, sess, user, fields):
        name = self._get_field(fields, "name")
        if name:
            raw_prefix = self._get_field(fields, "code_prefix").upper()
            raw_prefix = "".join(ch for ch in raw_prefix if ch.isalnum() or ch in ("-", "_"))
            cur = con.execute(
                "INSERT INTO groups (name, code_prefix, description, branch_id, teacher_id, room_id, billing_type, default_fee) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                (
                    name,
                    raw_prefix,
                    self._get_field(fields, "description"),
                    int(self._get_field(fields, "branch_id") or 1),
                    int(self._get_field(fields, "teacher_id")) if self._get_field(fields, "teacher_id") else None,
                    int(self._get_field(fields, "room_id")) if self._get_field(fields, "room_id") else None,
                    self._get_field(fields, "billing_type", "monthly"),
                    float(self._get_field(fields, "default_fee") or 0),
                ),
            )
            if not raw_prefix:
                con.execute("UPDATE groups SET code_prefix=? WHERE id=?", (f"G{cur.lastrowid}", cur.lastrowid))
            con.commit()
            self._flash(sess["token"], "success", f"تم إنشاء المجموعة «{name}».")
        return self._redirect("/groups")

    def _post_group_update(self, con, sess, user, fields):
        gid = int(self._get_field(fields, "id") or 0)
        if gid:
            raw_prefix = self._get_field(fields, "code_prefix").upper()
            raw_prefix = "".join(ch for ch in raw_prefix if ch.isalnum() or ch in ("-", "_"))
            if not raw_prefix:
                raw_prefix = f"G{gid}"
            con.execute(
                "UPDATE groups SET name=?, code_prefix=?, description=?, branch_id=?, teacher_id=?, room_id=?, billing_type=?, default_fee=? WHERE id=?",
                (
                    self._get_field(fields, "name"),
                    raw_prefix,
                    self._get_field(fields, "description"),
                    int(self._get_field(fields, "branch_id") or 1),
                    int(self._get_field(fields, "teacher_id")) if self._get_field(fields, "teacher_id") else None,
                    int(self._get_field(fields, "room_id")) if self._get_field(fields, "room_id") else None,
                    self._get_field(fields, "billing_type", "monthly"),
                    float(self._get_field(fields, "default_fee") or 0),
                    gid,
                ),
            )
            con.commit()
            self._flash(sess["token"], "success", "تم تحديث بيانات المجموعة.")
        return self._redirect("/groups")

    def _post_group_delete(self, con, sess, user, fields):
        gid = int(self._get_field(fields, "id") or 0)
        if gid:
            con.execute("DELETE FROM groups WHERE id=?", (gid,))
            con.commit()
            self._flash(sess["token"], "success", "تم حذف المجموعة.")
        return self._redirect("/groups")

    def _save_photo(self, files: dict) -> str:
        if "photo" not in files:
            return ""
        fname, data = files["photo"]
        if not fname or not data:
            return ""
        ext = os.path.splitext(fname)[1].lower()
        if ext not in (".png", ".jpg", ".jpeg", ".webp"):
            return ""
        out_name = f"stu_{secrets.token_hex(8)}{ext}"
        out_path = os.path.join(BASE_DIR, "static", "uploads", out_name)
        os.makedirs(os.path.dirname(out_path), exist_ok=True)
        with open(out_path, "wb") as f:
            f.write(data)
        return f"/static/uploads/{out_name}"

    def _post_student_create(self, con, sess, user, fields, files):
        name = self._get_field(fields, "name")
        if name:
            group_id = int(self._get_field(fields, "group_id")) if self._get_field(fields, "group_id") else None
            serial = generate_group_student_code(con, group_id)
            photo_url = self._save_photo(files)
            custom_fee = self._get_field(fields, "custom_fee")
            con.execute(
                """INSERT INTO students
                (serial_number, name, phone, parent_phone, group_id, branch_id, billing_type, custom_fee, discount_type, discount_value, photo_url)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (
                    serial,
                    name,
                    self._get_field(fields, "phone"),
                    self._get_field(fields, "parent_phone"),
                    group_id,
                    int(self._get_field(fields, "branch_id") or 1),
                    self._get_field(fields, "billing_type", "monthly"),
                    float(custom_fee) if custom_fee else None,
                    self._get_field(fields, "discount_type", "none"),
                    float(self._get_field(fields, "discount_value") or 0),
                    photo_url,
                ),
            )
            con.commit()
            self._flash(sess["token"], "success", f"تم تسجيل الطالب «{name}» بالكود التلقائي {serial}.")
        return self._redirect("/students")

    def _post_student_update(self, con, sess, user, fields, files):
        sid = int(self._get_field(fields, "id") or 0)
        if sid:
            photo_url = self._save_photo(files)
            custom_fee = self._get_field(fields, "custom_fee")
            if photo_url:
                con.execute("UPDATE students SET photo_url=? WHERE id=?", (photo_url, sid))
            con.execute(
                """UPDATE students SET name=?, phone=?, parent_phone=?, group_id=?, branch_id=?,
                billing_type=?, custom_fee=?, discount_type=?, discount_value=? WHERE id=?""",
                (
                    self._get_field(fields, "name"),
                    self._get_field(fields, "phone"),
                    self._get_field(fields, "parent_phone"),
                    int(self._get_field(fields, "group_id")) if self._get_field(fields, "group_id") else None,
                    int(self._get_field(fields, "branch_id") or 1),
                    self._get_field(fields, "billing_type", "monthly"),
                    float(custom_fee) if custom_fee else None,
                    self._get_field(fields, "discount_type", "none"),
                    float(self._get_field(fields, "discount_value") or 0),
                    sid,
                ),
            )
            con.commit()
            self._flash(sess["token"], "success", "تم تحديث بيانات الطالب.")
        return self._redirect("/students")

    def _post_student_delete(self, con, sess, user, fields):
        sid = int(self._get_field(fields, "id") or 0)
        if sid:
            con.execute("DELETE FROM students WHERE id=?", (sid,))
            con.commit()
            self._flash(sess["token"], "success", "تم حذف الطالب.")
        return self._redirect("/students")

    def _post_teacher_create(self, con, sess, user, fields):
        name = self._get_field(fields, "name")
        if name:
            con.execute(
                "INSERT INTO teachers (name, subject, phone, email, branch_id, payout_type, payout_rate, notes, is_active) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)",
                (
                    name,
                    self._get_field(fields, "subject"),
                    self._get_field(fields, "phone"),
                    self._get_field(fields, "email"),
                    int(self._get_field(fields, "branch_id") or 1),
                    self._get_field(fields, "payout_type", "percentage"),
                    float(self._get_field(fields, "payout_rate") or 0),
                    self._get_field(fields, "notes"),
                ),
            )
            con.commit()
            self._flash(sess["token"], "success", f"تم إضافة المدرس «{name}».")
        return self._redirect("/teachers")

    def _post_teacher_update(self, con, sess, user, fields):
        tid = int(self._get_field(fields, "id") or 0)
        if tid:
            is_active = 1 if self._get_field(fields, "is_active") == "1" else 0
            con.execute(
                "UPDATE teachers SET name=?, subject=?, phone=?, email=?, branch_id=?, payout_type=?, payout_rate=?, notes=?, is_active=? WHERE id=?",
                (
                    self._get_field(fields, "name"),
                    self._get_field(fields, "subject"),
                    self._get_field(fields, "phone"),
                    self._get_field(fields, "email"),
                    int(self._get_field(fields, "branch_id") or 1),
                    self._get_field(fields, "payout_type", "percentage"),
                    float(self._get_field(fields, "payout_rate") or 0),
                    self._get_field(fields, "notes"),
                    is_active,
                    tid,
                ),
            )
            con.commit()
            self._flash(sess["token"], "success", "تم تحديث بيانات المدرس.")
        return self._redirect("/teachers")

    def _post_teacher_delete(self, con, sess, user, fields):
        tid = int(self._get_field(fields, "id") or 0)
        if tid:
            con.execute("DELETE FROM teachers WHERE id=?", (tid,))
            con.commit()
            self._flash(sess["token"], "success", "تم حذف المدرس.")
        return self._redirect("/teachers")

    def _post_room_create(self, con, sess, user, fields):
        name = self._get_field(fields, "name")
        if name:
            con.execute(
                "INSERT INTO rooms (branch_id, name, capacity, equipment, status) VALUES (?, ?, ?, ?, ?)",
                (
                    int(self._get_field(fields, "branch_id") or 1),
                    name,
                    int(self._get_field(fields, "capacity") or 30),
                    self._get_field(fields, "equipment"),
                    self._get_field(fields, "status", "available"),
                ),
            )
            con.commit()
            self._flash(sess["token"], "success", f"تم إضافة القاعة «{name}».")
        return self._redirect("/rooms")

    def _post_room_update(self, con, sess, user, fields):
        rid = int(self._get_field(fields, "id") or 0)
        if rid:
            con.execute(
                "UPDATE rooms SET branch_id=?, name=?, capacity=?, equipment=?, status=? WHERE id=?",
                (
                    int(self._get_field(fields, "branch_id") or 1),
                    self._get_field(fields, "name"),
                    int(self._get_field(fields, "capacity") or 30),
                    self._get_field(fields, "equipment"),
                    self._get_field(fields, "status", "available"),
                    rid,
                ),
            )
            con.commit()
            self._flash(sess["token"], "success", "تم تحديث بيانات القاعة.")
        return self._redirect("/rooms")

    def _post_room_delete(self, con, sess, user, fields):
        rid = int(self._get_field(fields, "id") or 0)
        if rid:
            con.execute("DELETE FROM rooms WHERE id=?", (rid,))
            con.commit()
            self._flash(sess["token"], "success", "تم حذف القاعة.")
        return self._redirect("/rooms")

    def _post_schedule_create(self, con, sess, user, fields):
        con.execute(
            "INSERT INTO schedules (branch_id, group_id, teacher_id, room_id, day_of_week, start_time, end_time, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            (
                int(self._get_field(fields, "branch_id") or 1),
                int(self._get_field(fields, "group_id") or 1),
                int(self._get_field(fields, "teacher_id")) if self._get_field(fields, "teacher_id") else None,
                int(self._get_field(fields, "room_id")) if self._get_field(fields, "room_id") else None,
                int(self._get_field(fields, "day_of_week") or 0),
                self._get_field(fields, "start_time", "16:00"),
                self._get_field(fields, "end_time", "18:00"),
                self._get_field(fields, "notes"),
            ),
        )
        con.commit()
        self._flash(sess["token"], "success", "تم إضافة الموعد إلى الجدول الأسبوعي.")
        return self._redirect("/schedule")

    def _post_schedule_update(self, con, sess, user, fields):
        scid = int(self._get_field(fields, "id") or 0)
        if scid:
            con.execute(
                "UPDATE schedules SET branch_id=?, group_id=?, teacher_id=?, room_id=?, day_of_week=?, start_time=?, end_time=?, notes=? WHERE id=?",
                (
                    int(self._get_field(fields, "branch_id") or 1),
                    int(self._get_field(fields, "group_id") or 1),
                    int(self._get_field(fields, "teacher_id")) if self._get_field(fields, "teacher_id") else None,
                    int(self._get_field(fields, "room_id")) if self._get_field(fields, "room_id") else None,
                    int(self._get_field(fields, "day_of_week") or 0),
                    self._get_field(fields, "start_time", "16:00"),
                    self._get_field(fields, "end_time", "18:00"),
                    self._get_field(fields, "notes"),
                    scid,
                ),
            )
            con.commit()
            self._flash(sess["token"], "success", "تم تحديث الموعد بنجاح.")
        return self._redirect("/schedule")

    def _post_schedule_delete(self, con, sess, user, fields):
        scid = int(self._get_field(fields, "id") or 0)
        if scid:
            con.execute("DELETE FROM schedules WHERE id=?", (scid,))
            con.commit()
            self._flash(sess["token"], "success", "تم حذف الموعد.")
        return self._redirect("/schedule")

    def _post_lecture_create(self, con, sess, user, fields):
        gid = int(self._get_field(fields, "group_id") or 1)
        title = self._get_field(fields, "title") or f"محاضرة {date.today().isoformat()}"
        ldate = self._get_field(fields, "lecture_date") or date.today().isoformat()
        cur = con.execute("INSERT INTO lectures (group_id, title, lecture_date, notes) VALUES (?, ?, ?, ?)", (gid, title, ldate, self._get_field(fields, "notes")))
        lid = cur.lastrowid
        con.commit()
        self._flash(sess["token"], "success", f"تم فتح جلسة الحضور «{title}».")
        return self._redirect(f"/attendance?group_id={gid}&lecture_id={lid}")

    def _post_attendance_record(self, con, sess, user, fields):
        lecture_id = int(self._get_field(fields, "lecture_id") or 0)
        student_id = int(self._get_field(fields, "student_id") or 0)
        status = self._get_field(fields, "status", "present")
        override_code = self._get_field(fields, "override_code")
        notes = self._get_field(fields, "notes")

        if not lecture_id or not student_id:
            return self._send_json({"success": False, "error": "بيانات غير مكتملة"}, 400)

        absences = con.execute(
            "SELECT COUNT(*) FROM attendance WHERE student_id=? AND status='absent' AND lecture_id != ?",
            (student_id, lecture_id),
        ).fetchone()[0]
        override_used = 0
        if status in ("present", "compensatory") and absences >= MAX_ABSENCES:
            if not override_code:
                return self._send_json(
                    {
                        "success": False,
                        "requires_override": True,
                        "error": f"تجاوز الطالب الحد المسموح للغياب ({absences} غيابات / الحد {MAX_ABSENCES}). أدخل كود التجاوز للسماح بالدخول.",
                    }
                )
            if override_code != OVERRIDE_CODE:
                log_security_event(con, user, "override_failed", f"كود تجاوز خاطئ لحضور الطالب #{student_id}", self._client_ip(), "warning")
                con.commit()
                return self._send_json({"success": False, "error": "كود التجاوز غير صحيح"})
            override_used = 1
            log_security_event(con, user, "attendance_override", f"سماح بالحضور بكود التجاوز للطالب #{student_id}", self._client_ip(), "warning")

        con.execute(
            """INSERT INTO attendance (lecture_id, student_id, status, notes, override_used, recorded_by)
            VALUES (?, ?, ?, ?, ?, ?)
            ON CONFLICT(lecture_id, student_id) DO UPDATE SET status=excluded.status, notes=excluded.notes, override_used=excluded.override_used""",
            (lecture_id, student_id, status, notes, override_used, user["username"]),
        )
        lec_row = con.execute("SELECT title, group_id FROM lectures WHERE id=?", (lecture_id,)).fetchone()
        stu_row = con.execute("SELECT name FROM students WHERE id=?", (student_id,)).fetchone()
        status_ar = {"present": "حاضر ✓", "absent": "غائب ✗", "excused": "غياب بعذر", "compensatory": "حضور تعويضي"}.get(status, status)
        if lec_row and stu_row:
            create_notification(
                con,
                title=f"تحديث الحضور: {status_ar}",
                body=f"الطالب/ة {stu_row['name']} — {lec_row['title']}",
                kind="attendance",
                student_id=student_id,
                group_id=lec_row["group_id"],
                target_role="all",
            )
        con.commit()
        return self._send_json({"success": True, "status": status, "message": "تم تحديث حالة الحضور بنجاح", "reload": status == "compensatory"})

    def _post_exam_create(self, con, sess, user, fields):
        name = self._get_field(fields, "name")
        if name:
            cnt = con.execute("SELECT COALESCE(MAX(id), 0) + 1 FROM exams").fetchone()[0]
            serial = f"EXM-2026-{cnt:02d}"
            cur = con.execute(
                "INSERT INTO exams (serial_number, name, max_grade, pass_grade, exam_date) VALUES (?, ?, ?, ?, ?)",
                (serial, name, float(self._get_field(fields, "max_grade") or 100), float(self._get_field(fields, "pass_grade") or 50), self._get_field(fields, "exam_date") or date.today().isoformat()),
            )
            eid = cur.lastrowid
            for gid in fields.get("group_ids[]", []):
                con.execute("INSERT OR IGNORE INTO exam_groups (exam_id, group_id) VALUES (?, ?)", (eid, int(gid)))
            con.commit()
            self._flash(sess["token"], "success", f"تم إنشاء الامتحان «{name}» بكود {serial}.")
        return self._redirect("/exams")

    def _post_exam_update(self, con, sess, user, fields):
        eid = int(self._get_field(fields, "id") or 0)
        if eid:
            con.execute(
                "UPDATE exams SET name=?, max_grade=?, pass_grade=?, exam_date=? WHERE id=?",
                (self._get_field(fields, "name"), float(self._get_field(fields, "max_grade") or 100), float(self._get_field(fields, "pass_grade") or 50), self._get_field(fields, "exam_date"), eid),
            )
            con.execute("DELETE FROM exam_groups WHERE exam_id=?", (eid,))
            for gid in fields.get("group_ids[]", []):
                con.execute("INSERT OR IGNORE INTO exam_groups (exam_id, group_id) VALUES (?, ?)", (eid, int(gid)))
            con.commit()
            self._flash(sess["token"], "success", "تم تعديل الامتحان.")
        return self._redirect("/exams")

    def _post_exam_delete(self, con, sess, user, fields):
        eid = int(self._get_field(fields, "id") or 0)
        if eid:
            con.execute("DELETE FROM exams WHERE id=?", (eid,))
            con.commit()
            self._flash(sess["token"], "success", "تم حذف الامتحان.")
        return self._redirect("/exams")

    def _post_grades_bulk(self, con, sess, user, fields):
        exam_id = int(self._get_field(fields, "exam_id") or 0)
        if exam_id:
            ex_row = con.execute("SELECT name, max_grade FROM exams WHERE id=?", (exam_id,)).fetchone()
            for k, vals in fields.items():
                m = re.match(r"^grade_(\d+)$", k)
                if not m:
                    continue
                sid = int(m.group(1))
                raw = vals[0].strip()
                if raw == "":
                    continue
                val = float(raw)
                con.execute(
                    """INSERT INTO grades (exam_id, student_id, grade, status) VALUES (?, ?, ?, 'recorded')
                    ON CONFLICT(exam_id, student_id) DO UPDATE SET grade=excluded.grade, updated_at=CURRENT_TIMESTAMP""",
                    (exam_id, sid, val),
                )
                if ex_row:
                    create_notification(
                        con,
                        title=f"تم رصد درجة: {ex_row['name']}",
                        body=f"الدرجة المسجّلة: {val:g} / {ex_row['max_grade']:g}",
                        kind="grades",
                        student_id=sid,
                        target_role="all",
                    )
            con.commit()
            self._flash(sess["token"], "success", "تم حفظ درجات الطلاب بنجاح.")
        return self._redirect(f"/grades?exam_id={exam_id}")

    def _post_grades_single(self, con, sess, user, fields):
        exam_id = int(self._get_field(fields, "exam_id") or 0)
        student_id = int(self._get_field(fields, "student_id") or 0)
        raw = self._get_field(fields, "grade")
        if not exam_id or not student_id or raw == "":
            return self._send_json({"success": False, "error": "بيانات الدرجة غير مكتملة"}, 400)
        con.execute(
            """INSERT INTO grades (exam_id, student_id, grade, status) VALUES (?, ?, ?, 'recorded')
            ON CONFLICT(exam_id, student_id) DO UPDATE SET grade=excluded.grade, updated_at=CURRENT_TIMESTAMP""",
            (exam_id, student_id, float(raw)),
        )
        con.commit()
        return self._send_json({"success": True, "message": "تم حفظ الدرجة"})

    def _post_grades_override(self, con, sess, user, fields):
        gid = int(self._get_field(fields, "grade_id") or 0)
        new_grade = self._get_field(fields, "new_grade")
        code = self._get_field(fields, "override_code")
        reason = self._get_field(fields, "reason")
        if code != OVERRIDE_CODE:
            log_security_event(con, user, "grade_override_failed", f"كود تجاوز خاطئ لتعديل الدرجة #{gid}", self._client_ip(), "warning")
            con.commit()
            return self._send_json({"success": False, "error": "كود التجاوز غير صحيح"})
        con.execute("UPDATE grades SET grade=?, override_reason=?, updated_at=CURRENT_TIMESTAMP WHERE id=?", (float(new_grade), reason, gid))
        log_security_event(con, user, "grade_override", f"تعديل الدرجة #{gid} إلى {new_grade} — السبب: {reason}", self._client_ip(), "warning")
        con.commit()
        return self._send_json({"success": True, "message": "تم تعديل الدرجة بكود التجاوز بنجاح"})

    def _post_invoice_create(self, con, sess, user, fields):
        sid = int(self._get_field(fields, "student_id") or 0)
        stu = con.execute("SELECT * FROM students WHERE id=?", (sid,)).fetchone()
        if stu:
            gross = float(self._get_field(fields, "gross_amount") or 0)
            disc = float(self._get_field(fields, "discount_amount") or 0)
            net = max(0.0, gross - disc)
            cnt = con.execute("SELECT COALESCE(MAX(id), 0) + 1 FROM invoices").fetchone()[0]
            inv_no = f"INV-2026-{cnt:03d}"
            con.execute(
                """INSERT INTO invoices (invoice_number, student_id, branch_id, billing_period, gross_amount, discount_amount, net_amount, paid_amount, status, due_date, notes)
                VALUES (?, ?, ?, ?, ?, ?, ?, 0, 'unpaid', ?, ?)""",
                (inv_no, sid, stu["branch_id"] or 1, self._get_field(fields, "billing_period", "ديسمبر 2026"), gross, disc, net, self._get_field(fields, "due_date") or date.today().isoformat(), self._get_field(fields, "notes")),
            )
            con.commit()
            self._flash(sess["token"], "success", f"تم إصدار الفاتورة {inv_no}.")
        return self._redirect("/finance")

    def _post_invoice_pay(self, con, sess, user, fields):
        iid = int(self._get_field(fields, "invoice_id") or 0)
        amount = float(self._get_field(fields, "amount") or 0)
        method = self._get_field(fields, "method", "cash")
        inv = con.execute("SELECT * FROM invoices WHERE id=?", (iid,)).fetchone()
        if inv and amount > 0:
            new_paid = min(float(inv["net_amount"]), float(inv["paid_amount"]) + amount)
            status = "paid" if new_paid >= float(inv["net_amount"]) - 0.01 else "partial"
            cnt = con.execute("SELECT COALESCE(MAX(id), 0) + 1 FROM payments").fetchone()[0]
            rec_no = f"REC-2026-{cnt:03d}"
            con.execute(
                "INSERT INTO payments (receipt_number, invoice_id, student_id, branch_id, amount, method, paid_at, recorded_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                (rec_no, iid, inv["student_id"], inv["branch_id"], amount, method, date.today().isoformat(), user["username"]),
            )
            con.execute("UPDATE invoices SET paid_amount=?, status=? WHERE id=?", (new_paid, status, iid))
            log_security_event(con, user, "payment_recorded", f"تحصيل {fmt_money(amount)} — إيصال {rec_no}", self._client_ip())
            con.commit()
            self._flash(sess["token"], "success", f"تم تسجيل الدفع وإصدار إيصال {rec_no}.")
        return self._redirect("/finance")

    def _post_payment_void(self, con, sess, user, fields):
        pid = int(self._get_field(fields, "payment_id") or 0)
        code = self._get_field(fields, "override_code")
        reason = self._get_field(fields, "reason", "إلغاء يدوي")
        if code != OVERRIDE_CODE:
            log_security_event(con, user, "void_payment_failed", f"كود تجاوز خاطئ لإلغاء الإيصال #{pid}", self._client_ip(), "warning")
            con.commit()
            self._flash(sess["token"], "danger", "كود التجاوز غير صحيح — لم يتم إلغاء الإيصال.")
            return self._redirect("/finance?tab=payments")
        pay = con.execute("SELECT * FROM payments WHERE id=? AND is_void=0", (pid,)).fetchone()
        if pay:
            con.execute("UPDATE payments SET is_void=1, void_reason=? WHERE id=?", (reason, pid))
            inv = con.execute("SELECT * FROM invoices WHERE id=?", (pay["invoice_id"],)).fetchone()
            if inv:
                new_paid = max(0.0, float(inv["paid_amount"]) - float(pay["amount"]))
                st = "unpaid" if new_paid <= 0.01 else ("paid" if new_paid >= float(inv["net_amount"]) - 0.01 else "partial")
                con.execute("UPDATE invoices SET paid_amount=?, status=? WHERE id=?", (new_paid, st, inv["id"]))
            log_security_event(con, user, "payment_voided", f"إلغاء الإيصال {pay['receipt_number']} — السبب: {reason}", self._client_ip(), "danger")
            con.commit()
            self._flash(sess["token"], "warning", f"تم إلغاء الإيصال {pay['receipt_number']} وإعادة رصيد الفاتورة.")
        return self._redirect("/finance?tab=payments")

    def _post_expense_create(self, con, sess, user, fields):
        title = self._get_field(fields, "title")
        amount = float(self._get_field(fields, "amount") or 0)
        if title and amount > 0:
            con.execute(
                "INSERT INTO expenses (branch_id, category, title, amount, expense_date, notes, recorded_by) VALUES (?, ?, ?, ?, ?, ?, ?)",
                (int(self._get_field(fields, "branch_id") or 1), self._get_field(fields, "category", "تشغيل"), title, amount, self._get_field(fields, "expense_date") or date.today().isoformat(), self._get_field(fields, "notes"), user["username"]),
            )
            con.commit()
            self._flash(sess["token"], "success", f"تم تسجيل المصروف «{title}».")
        return self._redirect("/finance?tab=expenses")

    def _post_expense_delete(self, con, sess, user, fields):
        eid = int(self._get_field(fields, "id") or 0)
        if eid:
            con.execute("DELETE FROM expenses WHERE id=?", (eid,))
            con.commit()
            self._flash(sess["token"], "success", "تم حذف المصروف.")
        return self._redirect("/finance?tab=expenses")

    def _post_payout_create(self, con, sess, user, fields):
        tid = int(self._get_field(fields, "teacher_id") or 0)
        t = con.execute("SELECT * FROM teachers WHERE id=?", (tid,)).fetchone()
        paid = float(self._get_field(fields, "paid_amount") or 0)
        if t and paid > 0:
            con.execute(
                "INSERT INTO teacher_payouts (teacher_id, branch_id, period_label, base_amount, bonus, deduction, paid_amount, paid_at, notes, recorded_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (
                    tid,
                    t["branch_id"] or 1,
                    self._get_field(fields, "period_label", "ديسمبر 2026"),
                    float(self._get_field(fields, "base_amount") or 0),
                    float(self._get_field(fields, "bonus") or 0),
                    float(self._get_field(fields, "deduction") or 0),
                    paid,
                    self._get_field(fields, "paid_at") or date.today().isoformat(),
                    self._get_field(fields, "notes"),
                    user["username"],
                ),
            )
            log_security_event(con, user, "teacher_payout", f"صرف مستحقات {fmt_money(paid)} للمدرس {t['name']}", self._client_ip())
            con.commit()
            self._flash(sess["token"], "success", f"تم صرف {fmt_money(paid)} للمدرس {t['name']}.")
        return self._redirect(f"/payouts?teacher_id={tid}")

    def _post_user_create(self, con, sess, user, fields):
        username = self._get_field(fields, "username")
        email_val = self._get_field(fields, "email")
        pwd = self._get_field(fields, "password")
        perms = fields.get("permissions[]", [])
        if username and email_val and pwd:
            try:
                con.execute(
                    "INSERT INTO users (full_name, username, email, password_hash, role, branch_id, permissions_json, is_active) VALUES (?, ?, ?, ?, ?, ?, ?, 1)",
                    (
                        self._get_field(fields, "full_name") or username,
                        username,
                        email_val,
                        hash_password(pwd),
                        self._get_field(fields, "role", "custom"),
                        int(self._get_field(fields, "branch_id")) if self._get_field(fields, "branch_id") else None,
                        json.dumps(perms),
                    ),
                )
                log_security_event(con, user, "user_created", f"إنشاء حساب مستخدم: {username}", self._client_ip())
                con.commit()
                self._flash(sess["token"], "success", f"تم إنشاء المستخدم «{username}».")
            except Exception:
                self._flash(sess["token"], "danger", "اسم المستخدم أو البريد الإلكتروني مستخدم بالفعل.")
        return self._redirect("/users")

    def _post_user_update(self, con, sess, user, fields):
        uid = int(self._get_field(fields, "id") or 0)
        if uid:
            is_active = 1 if self._get_field(fields, "is_active") == "1" else 0
            perms = fields.get("permissions[]", [])
            pwd = self._get_field(fields, "password")
            con.execute(
                "UPDATE users SET full_name=?, username=?, email=?, role=?, branch_id=?, permissions_json=?, is_active=? WHERE id=?",
                (
                    self._get_field(fields, "full_name"),
                    self._get_field(fields, "username"),
                    self._get_field(fields, "email"),
                    self._get_field(fields, "role", "custom"),
                    int(self._get_field(fields, "branch_id")) if self._get_field(fields, "branch_id") else None,
                    json.dumps(perms),
                    is_active,
                    uid,
                ),
            )
            if pwd:
                con.execute("UPDATE users SET password_hash=? WHERE id=?", (hash_password(pwd), uid))
            log_security_event(con, user, "user_updated", f"تعديل صلاحيات المستخدم #{uid}", self._client_ip())
            con.commit()
            self._flash(sess["token"], "success", "تم تحديث بيانات وصلاحيات المستخدم.")
        return self._redirect("/users")

    def _post_user_delete(self, con, sess, user, fields):
        uid = int(self._get_field(fields, "id") or 0)
        if uid == user["id"] or uid == 1:
            self._flash(sess["token"], "warning", "لا يمكن حذف الحساب الأساسي أو حسابك الحالي.")
        elif uid:
            con.execute("DELETE FROM users WHERE id=?", (uid,))
            con.commit()
            self._flash(sess["token"], "success", "تم حذف المستخدم.")
        return self._redirect("/users")

    def _post_2fa_enable(self, con, sess, user, fields):
        code = self._get_field(fields, "code")
        if not verify_totp(user["totp_secret"], code):
            self._flash(sess["token"], "danger", "الرمز المكون من 6 أرقام غير صحيح، تأكد من تطبيق المصادقة.")
            return self._redirect("/security/2fa")
        rec = generate_recovery_codes(8)
        con.execute("UPDATE users SET totp_enabled=1, recovery_codes_json=? WHERE id=?", (json.dumps(rec), user["id"]))
        log_security_event(con, user, "2fa_enabled", "تم تفعيل المصادقة الثنائية 2FA بنجاح", self._client_ip())
        con.commit()
        self._flash(sess["token"], "success", "تم تفعيل المصادقة الثنائية 2FA بنجاح! احتفظ برموز الاسترداد.")
        return self._redirect("/security/2fa")

    def _post_2fa_disable(self, con, sess, user, fields):
        con.execute("UPDATE users SET totp_enabled=0, recovery_codes_json='[]' WHERE id=?", (user["id"],))
        log_security_event(con, user, "2fa_disabled", "تم تعطيل المصادقة الثنائية 2FA", self._client_ip(), "warning")
        con.commit()
        self._flash(sess["token"], "warning", "تم تعطيل المصادقة الثنائية.")
        return self._redirect("/security/2fa")

    def _post_2fa_dismiss(self, con, sess, user, fields):
        con.execute("UPDATE users SET twofa_dismissed=1 WHERE id=?", (user["id"],))
        con.commit()
        return self._send_json({"success": True})

    def _post_wipe_data(self, con, sess, user, fields):
        if user.get("role") != "owner":
            self._flash(sess["token"], "danger", "مسح البيانات متاح للمسؤول فقط.")
            return self._redirect(self._home_route_for(user))
        pwd = self._get_field(fields, "wipe_password")
        if not pwd or not secrets.compare_digest(pwd, OVERRIDE_CODE):
            log_security_event(con, user, "wipe_data_failed", "محاولة فاشلة لمسح كافة البيانات (كلمة سر خاطئة)", self._client_ip(), "danger")
            con.commit()
            self._flash(sess["token"], "danger", "كلمة السر السرية غير صحيحة — لم يتم مسح أي بيانات.")
            return self._redirect(self.headers.get("Referer", "/branches"))
        for tbl in [
            "attendance", "lectures", "grades", "exam_groups", "exams",
            "payments", "invoices", "expenses", "teacher_payouts",
            "schedules", "students", "groups", "rooms", "teachers", "branches",
            "security_logs",
        ]:
            con.execute(f"DELETE FROM {tbl}")
            con.execute("DELETE FROM sqlite_sequence WHERE name=?", (tbl,))
        con.execute("DELETE FROM users WHERE id != ?", (user["id"],))
        log_security_event(con, user, "system_wipe", "تم مسح وتصفير كافة البيانات التجريبية للبدء ببيانات حقيقية 100%", self._client_ip(), "warning")
        con.commit()
        self._flash(sess["token"], "success", "تم مسح كافة البيانات التجريبية بنجاح! يمكنك الآن البدء بإضافة بياناتك الحقيقية.")
        return self._redirect("/branches")

    # =========================================================================
    # Site Admin Control Center (Password-Protected)
    # =========================================================================
    def _is_site_admin_unlocked(self, sess, user) -> bool:
        return bool(sess and user and user.get("role") == "owner" and sess["token"] in SITE_ADMIN_UNLOCKED)

    def _page_site_admin(self, con, sess, user):
        if user.get("role") != "owner":
            self._flash(sess["token"], "danger", "لوحة إدارة الموقع متاحة للمسؤول فقط.")
            return self._redirect(self._home_route_for(user))
        unlocked = self._is_site_admin_unlocked(sess, user)
        stats = {}
        all_users = []
        if unlocked:
            stats = {
                "branches": con.execute("SELECT COUNT(*) FROM branches").fetchone()[0],
                "groups": con.execute("SELECT COUNT(*) FROM groups").fetchone()[0],
                "students": con.execute("SELECT COUNT(*) FROM students").fetchone()[0],
                "teachers": con.execute("SELECT COUNT(*) FROM teachers").fetchone()[0],
                "rooms": con.execute("SELECT COUNT(*) FROM rooms").fetchone()[0],
                "schedules": con.execute("SELECT COUNT(*) FROM schedules").fetchone()[0],
                "lectures": con.execute("SELECT COUNT(*) FROM lectures").fetchone()[0],
                "exams": con.execute("SELECT COUNT(*) FROM exams").fetchone()[0],
                "invoices": con.execute("SELECT COUNT(*) FROM invoices").fetchone()[0],
                "users": con.execute("SELECT COUNT(*) FROM users").fetchone()[0],
                "logs": con.execute("SELECT COUNT(*) FROM security_logs").fetchone()[0],
            }
            all_users = [dict(r) for r in con.execute("SELECT * FROM users ORDER BY id ASC")]
        self._render(
            "site_admin.html",
            sess,
            user,
            active_page="site_admin",
            page_title="إدارة الموقع بالكامل",
            unlocked=unlocked,
            stats=stats,
            all_users=all_users,
            theme_presets=THEME_PRESETS,
            login_bg_styles=LOGIN_BG_STYLES,
        )

    def _post_site_admin_unlock(self, con, sess, user, fields):
        if user.get("role") != "owner":
            return self._redirect(self._home_route_for(user))
        pwd = self._get_field(fields, "secret_password")
        if pwd and secrets.compare_digest(pwd, OVERRIDE_CODE):
            SITE_ADMIN_UNLOCKED.add(sess["token"])
            log_security_event(con, user, "site_admin_unlocked", "فتح لوحة إدارة الموقع بالكامل", self._client_ip())
            con.commit()
            self._flash(sess["token"], "success", "تم فتح لوحة إدارة الموقع بنجاح.")
        else:
            log_security_event(con, user, "site_admin_unlock_failed", "محاولة فتح لوحة إدارة الموقع بكلمة سر خاطئة", self._client_ip(), "warning")
            con.commit()
            self._flash(sess["token"], "danger", "كلمة السر السرية غير صحيحة.")
        return self._redirect("/site-admin")

    def _post_site_admin_lock(self, con, sess, user, fields):
        SITE_ADMIN_UNLOCKED.discard(sess["token"])
        self._flash(sess["token"], "info", "تم قفل لوحة إدارة الموقع.")
        return self._redirect("/site-admin")

    def _post_site_admin_settings(self, con, sess, user, fields):
        if not self._is_site_admin_unlocked(sess, user):
            self._flash(sess["token"], "danger", "يرجى فتح لوحة إدارة الموقع بكلمة السر السرية أولاً.")
            return self._redirect("/site-admin")
        section = self._get_field(fields, "section")
        updates = {}
        if section == "identity":
            updates = {
                "site_name": self._get_field(fields, "site_name") or "الأحياء والعلوم المتكاملة",
                "teacher_name": self._get_field(fields, "teacher_name") or "الأستاذة نجوان",
                "login_subtitle": self._get_field(fields, "login_subtitle"),
                "contact_phone": self._get_field(fields, "contact_phone"),
                "contact_address": self._get_field(fields, "contact_address"),
                "theme_preset": self._get_field(fields, "theme_preset") if self._get_field(fields, "theme_preset") in THEME_PRESETS else "biology",
                "logo_icon": self._get_field(fields, "logo_icon") or "fa-dna",
                "announcement": self._get_field(fields, "announcement"),
            }
        elif section == "login_page":
            updates = {
                "login_title": self._get_field(fields, "login_title") or "الأحياء والعلوم المتكاملة",
                "login_subtitle": self._get_field(fields, "login_subtitle"),
                "login_btn_text": self._get_field(fields, "login_btn_text") or "دخول للمنصة",
                "login_footer_note": self._get_field(fields, "login_footer_note"),
                "reg_notice_text": self._get_field(fields, "reg_notice_text"),
                "login_bg_style": self._get_field(fields, "login_bg_style") if self._get_field(fields, "login_bg_style") in LOGIN_BG_STYLES else "gradient",
                "show_register_tab": "1" if self._get_field(fields, "show_register_tab") == "1" else "0",
                "require_parent_phone": "1" if self._get_field(fields, "require_parent_phone") == "1" else "0",
            }
        elif section == "rules":
            updates = {
                "allow_student_reg": "1" if self._get_field(fields, "allow_student_reg") == "1" else "0",
                "allow_parent_reg": "1" if self._get_field(fields, "allow_parent_reg") == "1" else "0",
                "require_student_code": "1" if self._get_field(fields, "require_student_code") == "1" else "0",
                "maintenance_mode": "1" if self._get_field(fields, "maintenance_mode") == "1" else "0",
                "max_absences": str(max(1, int(self._get_field(fields, "max_absences") or 3))),
                "currency": self._get_field(fields, "currency") or "ج.م",
            }
        if updates:
            save_site_settings(con, updates)
            log_security_event(con, user, "site_settings_updated", f"تحديث إعدادات الموقع ({section})", self._client_ip())
            con.commit()
            self._flash(sess["token"], "success", "تم حفظ وتطبيق إعدادات الموقع بنجاح.")
        return self._redirect("/site-admin")

    def _post_site_admin_user_password(self, con, sess, user, fields):
        if not self._is_site_admin_unlocked(sess, user):
            self._flash(sess["token"], "danger", "يرجى فتح لوحة إدارة الموقع أولاً.")
            return self._redirect("/site-admin")
        uid = int(self._get_field(fields, "user_id") or 0)
        new_pwd = self._get_field(fields, "new_password")
        if uid and len(new_pwd) >= 4:
            con.execute("UPDATE users SET password_hash=? WHERE id=?", (hash_password(new_pwd), uid))
            log_security_event(con, user, "admin_password_reset", f"تغيير كلمة مرور المستخدم #{uid} من لوحة إدارة الموقع", self._client_ip(), "warning")
            con.commit()
            self._flash(sess["token"], "success", "تم تحديث كلمة المرور بنجاح.")
        else:
            self._flash(sess["token"], "danger", "كلمة المرور يجب أن تكون 4 أحرف على الأقل.")
        return self._redirect("/site-admin")

    def _post_site_admin_user_toggle(self, con, sess, user, fields):
        if not self._is_site_admin_unlocked(sess, user):
            return self._redirect("/site-admin")
        uid = int(self._get_field(fields, "user_id") or 0)
        if uid and uid != user["id"]:
            row = con.execute("SELECT is_active FROM users WHERE id=?", (uid,)).fetchone()
            if row:
                new_state = 0 if row["is_active"] else 1
                con.execute("UPDATE users SET is_active=? WHERE id=?", (new_state, uid))
                log_security_event(con, user, "admin_user_toggle", f"تغيير حالة المستخدم #{uid} إلى {'نشط' if new_state else 'موقوف'}", self._client_ip())
                con.commit()
                self._flash(sess["token"], "success", "تم تحديث حالة الحساب بنجاح.")
        return self._redirect("/site-admin")

    def _get_site_admin_backup(self, con, sess, user):
        if not self._is_site_admin_unlocked(sess, user):
            self._flash(sess["token"], "danger", "يرجى فتح لوحة إدارة الموقع أولاً.")
            return self._redirect("/site-admin")
        tables = [
            "site_settings", "branches", "teachers", "rooms", "groups", "students",
            "schedules", "lectures", "attendance", "exams", "exam_groups", "grades",
            "invoices", "payments", "expenses", "teacher_payouts", "security_logs",
        ]
        dump = {"exported_at": datetime.now().isoformat(), "tables": {}}
        for tbl in tables:
            dump["tables"][tbl] = [dict(r) for r in con.execute(f"SELECT * FROM {tbl}").fetchall()]
        payload = json.dumps(dump, ensure_ascii=False, indent=2).encode("utf-8")
        fname = f"nagwan-site-backup-{date.today().isoformat()}.json"
        self._send_bytes(
            payload,
            status=200,
            content_type="application/json; charset=utf-8",
            extra_headers=[("Content-Disposition", f'attachment; filename="{fname}"')],
        )

    def _post_site_admin_restore(self, con, sess, user, fields, files):
        if not self._is_site_admin_unlocked(sess, user):
            return self._redirect("/site-admin")
        if "backup_file" not in files:
            self._flash(sess["token"], "danger", "اختر ملف النسخة الاحتياطية JSON.")
            return self._redirect("/site-admin")
        _, raw_bytes = files["backup_file"]
        try:
            data = json.loads(raw_bytes.decode("utf-8"))
            tables_map = data.get("tables")
            if not isinstance(tables_map, dict):
                raise ValueError("invalid backup")
            con.execute("PRAGMA foreign_keys = OFF")
            ordered = [
                "attendance", "lectures", "grades", "exam_groups", "exams",
                "payments", "invoices", "expenses", "teacher_payouts",
                "schedules", "students", "groups", "rooms", "teachers", "branches",
                "security_logs", "site_settings",
            ]
            for tbl in ordered:
                if tbl in tables_map and isinstance(tables_map[tbl], list):
                    con.execute(f"DELETE FROM {tbl}")
                    for row in tables_map[tbl]:
                        if isinstance(row, dict) and row:
                            cols = list(row.keys())
                            qs_str = ",".join("?" for _ in cols)
                            con.execute(
                                f"INSERT INTO {tbl} ({','.join(cols)}) VALUES ({qs_str})",
                                [row[c] for c in cols],
                            )
            con.execute("PRAGMA foreign_keys = ON")
            log_security_event(con, user, "site_backup_restored", "استعادة نسخة احتياطية كاملة من لوحة إدارة الموقع", self._client_ip(), "warning")
            con.commit()
            self._flash(sess["token"], "success", "تمت استعادة النسخة الاحتياطية بنجاح.")
        except Exception:
            con.rollback()
            self._flash(sess["token"], "danger", "ملف النسخة الاحتياطية غير صالح أو تالف.")
        return self._redirect("/site-admin")


def main():
    init_db()
    default_host = "0.0.0.0" if os.environ.get("RENDER") or os.environ.get("KOYEB_APP_NAME") or os.environ.get("SPACE_ID") else ENV.get("HOST", "127.0.0.1")
    host = os.environ.get("HOST", default_host)
    port = int(os.environ.get("PORT", ENV.get("PORT", "8080")))
    server = ThreadingHTTPServer((host, port), StudentSystemHandler)
    print(f"Student Management System running at http://{host}:{port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
