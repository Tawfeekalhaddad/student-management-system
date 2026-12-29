import base64
import hashlib
import hmac
import json
import os
import secrets
import struct
import time
import urllib.parse


def load_env(env_path: str) -> dict:
    cfg = {
        "HOST": "127.0.0.1",
        "PORT": "8080",
        "OVERRIDE_CODE": "1234",
        "MAX_ABSENCES": "3",
        "APP_NAME": "نظام إدارة الطلاب",
    }
    if os.path.isfile(env_path):
        with open(env_path, encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                if not line or line.startswith("#") or "=" not in line:
                    continue
                k, v = line.split("=", 1)
                cfg[k.strip()] = v.strip()
    for k in list(cfg.keys()):
        if k in os.environ:
            cfg[k] = os.environ[k]
    return cfg


def hash_password(password: str, salt: str | None = None) -> str:
    salt_bytes = bytes.fromhex(salt) if salt else secrets.token_bytes(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt_bytes, 120_000)
    return f"pbkdf2_sha256${salt_bytes.hex()}${dk.hex()}"


def verify_password(password: str, stored: str) -> bool:
    try:
        _, salt_hex, expected_hex = stored.split("$", 2)
        candidate = hash_password(password, salt_hex).split("$", 2)[2]
        return hmac.compare_digest(candidate, expected_hex)
    except Exception:
        return False


def generate_totp_secret() -> str:
    return base64.b32encode(secrets.token_bytes(20)).decode("ascii").rstrip("=")


def totp_code(secret_b32: str, for_time: int | None = None, step: int = 30) -> str:
    ts = int(time.time()) if for_time is None else int(for_time)
    counter = ts // step
    padded = secret_b32.upper() + "=" * ((8 - len(secret_b32) % 8) % 8)
    key = base64.b32decode(padded, casefold=True)
    msg = struct.pack(">Q", counter)
    digest = hmac.new(key, msg, hashlib.sha1).digest()
    offset = digest[-1] & 0x0F
    code_int = (struct.unpack(">I", digest[offset : offset + 4])[0] & 0x7FFFFFFF) % 1_000_000
    return f"{code_int:06d}"


def verify_totp(secret_b32: str, code: str, window: int = 1) -> bool:
    code = (code or "").strip().replace(" ", "")
    if not code.isdigit() or len(code) != 6:
        return False
    now = int(time.time())
    for delta in range(-window, window + 1):
        if hmac.compare_digest(totp_code(secret_b32, now + delta * 30), code):
            return True
    return False


def totp_uri(secret_b32: str, account: str, issuer: str = "StudentSystem") -> str:
    label = urllib.parse.quote(f"{issuer}:{account}")
    iss = urllib.parse.quote(issuer)
    return f"otpauth://totp/{label}?secret={secret_b32}&issuer={iss}&digits=6&period=30"


def generate_recovery_codes(count: int = 8) -> list[str]:
    codes = []
    for _ in range(count):
        part1 = secrets.token_hex(2).upper()
        part2 = secrets.token_hex(2).upper()
        codes.append(f"{part1}-{part2}")
    return codes


PERMISSION_MODULES = [
    ("dashboard", "لوحة التحكم", ["view"]),
    ("branches", "الفروع", ["view", "create", "edit", "delete"]),
    ("groups", "المجموعات", ["view", "create", "edit", "delete"]),
    ("students", "الطلاب", ["view", "create", "edit", "delete"]),
    ("student_codes", "أكواد الطلاب حسب المجموعة", ["view", "create"]),
    ("teachers", "المدرسون", ["view", "create", "edit", "delete"]),
    ("rooms", "القاعات", ["view", "create", "edit", "delete"]),
    ("schedule", "الجدول الأسبوعي", ["view", "create", "edit", "delete"]),
    ("attendance", "تسجيل الحضور", ["view", "create", "edit"]),
    ("exams", "الامتحانات", ["view", "create", "edit", "delete"]),
    ("grades", "الدرجات", ["view", "create", "edit"]),
    ("finance", "المالية والتحصيل", ["view", "create", "edit", "delete"]),
    ("payouts", "مستحقات المدرسين", ["view", "create"]),
    ("reports", "التقارير", ["view"]),
    ("users", "المستخدمون والصلاحيات", ["view", "create", "edit", "delete"]),
    ("security", "سجل الحماية", ["view"]),
    ("student_portal", "بوابة الطالب", ["view"]),
    ("parent_portal", "بوابة ولي الأمر", ["view"]),
]

ALL_PERMISSIONS = [
    f"{mod}.{act}" for mod, _, actions in PERMISSION_MODULES for act in actions
]

PERMISSION_PRESETS = {
    "owner": {
        "label": "المسؤول (الأستاذة نجوان - كامل الصلاحيات)",
        "permissions": [p for p in ALL_PERMISSIONS if not p.startswith("student_portal.") and not p.startswith("parent_portal.")],
    },
    "secretary": {
        "label": "السكرتير (شؤون الطلاب والتحصيل)",
        "permissions": [
            "dashboard.view",
            "groups.view", "groups.create", "groups.edit",
            "students.view", "students.create", "students.edit",
            "student_codes.view", "student_codes.create",
            "rooms.view",
            "schedule.view", "schedule.create", "schedule.edit",
            "attendance.view", "attendance.create", "attendance.edit",
            "finance.view", "finance.create", "finance.edit",
        ],
    },
    "teacher": {
        "label": "المعلم / المساعد",
        "permissions": [
            "dashboard.view",
            "groups.view",
            "students.view",
            "schedule.view",
            "attendance.view", "attendance.create", "attendance.edit",
            "exams.view", "exams.create", "exams.edit",
            "grades.view", "grades.create", "grades.edit",
            "reports.view",
        ],
    },
    "student": {
        "label": "طالب (بوابة الطالب)",
        "permissions": ["student_portal.view"],
    },
    "parent": {
        "label": "ولي أمر (بوابة ولي الأمر)",
        "permissions": ["parent_portal.view"],
    },
}


def user_has_perm(user: dict | None, perm: str) -> bool:
    if not user:
        return False
    if user.get("role") == "owner" and not perm.startswith("student_portal.") and not perm.startswith("parent_portal."):
        return True
    perms = user.get("permissions")
    if isinstance(perms, str):
        try:
            perms = json.loads(perms)
        except Exception:
            perms = []
    return perm in (perms or [])
