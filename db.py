import json
import os
import sqlite3
from datetime import datetime
from security import ALL_PERMISSIONS, PERMISSION_PRESETS, hash_password

DB_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data", "student_system.db")

DAYS_AR = {
    0: "السبت",
    1: "الأحد",
    2: "الإثنين",
    3: "الثلاثاء",
    4: "الأربعاء",
    5: "الخميس",
    6: "الجمعة",
}


def get_db() -> sqlite3.Connection:
    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    con = sqlite3.connect(DB_PATH)
    con.row_factory = sqlite3.Row
    con.execute("PRAGMA foreign_keys = ON")
    return con


def init_db():
    con = get_db()
    cur = con.cursor()
    cur.executescript(
        """
        CREATE TABLE IF NOT EXISTS branches (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            address TEXT DEFAULT '',
            phone TEXT DEFAULT '',
            manager_name TEXT DEFAULT '',
            is_active INTEGER DEFAULT 1,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS teachers (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            subject TEXT DEFAULT '',
            phone TEXT DEFAULT '',
            email TEXT DEFAULT '',
            branch_id INTEGER DEFAULT 1 REFERENCES branches(id) ON DELETE SET NULL,
            payout_type TEXT DEFAULT 'percentage',
            payout_rate REAL DEFAULT 50,
            notes TEXT DEFAULT '',
            is_active INTEGER DEFAULT 1,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS rooms (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            branch_id INTEGER DEFAULT 1 REFERENCES branches(id) ON DELETE CASCADE,
            name TEXT NOT NULL,
            capacity INTEGER DEFAULT 30,
            equipment TEXT DEFAULT '',
            status TEXT DEFAULT 'available',
            created_at TEXT DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS groups (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            code_prefix TEXT DEFAULT '',
            description TEXT DEFAULT '',
            branch_id INTEGER DEFAULT 1 REFERENCES branches(id) ON DELETE CASCADE,
            teacher_id INTEGER REFERENCES teachers(id) ON DELETE SET NULL,
            room_id INTEGER REFERENCES rooms(id) ON DELETE SET NULL,
            billing_type TEXT DEFAULT 'monthly',
            default_fee REAL DEFAULT 0,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS students (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            serial_number TEXT UNIQUE NOT NULL,
            name TEXT NOT NULL,
            phone TEXT DEFAULT '',
            parent_phone TEXT DEFAULT '',
            group_id INTEGER REFERENCES groups(id) ON DELETE SET NULL,
            branch_id INTEGER DEFAULT 1 REFERENCES branches(id) ON DELETE SET NULL,
            billing_type TEXT DEFAULT 'monthly',
            custom_fee REAL,
            discount_type TEXT DEFAULT 'none',
            discount_value REAL DEFAULT 0,
            photo_url TEXT DEFAULT '',
            created_at TEXT DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS schedules (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            branch_id INTEGER DEFAULT 1 REFERENCES branches(id) ON DELETE CASCADE,
            group_id INTEGER REFERENCES groups(id) ON DELETE CASCADE,
            teacher_id INTEGER REFERENCES teachers(id) ON DELETE SET NULL,
            room_id INTEGER REFERENCES rooms(id) ON DELETE SET NULL,
            day_of_week INTEGER DEFAULT 0,
            start_time TEXT NOT NULL,
            end_time TEXT NOT NULL,
            notes TEXT DEFAULT ''
        );

        CREATE TABLE IF NOT EXISTS lectures (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            group_id INTEGER NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
            title TEXT NOT NULL,
            lecture_date TEXT NOT NULL,
            notes TEXT DEFAULT '',
            created_at TEXT DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS attendance (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            lecture_id INTEGER NOT NULL REFERENCES lectures(id) ON DELETE CASCADE,
            student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
            status TEXT NOT NULL DEFAULT 'present',
            notes TEXT DEFAULT '',
            override_used INTEGER DEFAULT 0,
            recorded_by TEXT DEFAULT '',
            created_at TEXT DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(lecture_id, student_id)
        );

        CREATE TABLE IF NOT EXISTS exams (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            serial_number TEXT UNIQUE NOT NULL,
            name TEXT NOT NULL,
            max_grade REAL DEFAULT 100,
            pass_grade REAL DEFAULT 50,
            exam_date TEXT NOT NULL,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS exam_groups (
            exam_id INTEGER NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
            group_id INTEGER NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
            PRIMARY KEY (exam_id, group_id)
        );

        CREATE TABLE IF NOT EXISTS grades (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            exam_id INTEGER NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
            student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
            grade REAL,
            status TEXT DEFAULT 'recorded',
            override_reason TEXT DEFAULT '',
            updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(exam_id, student_id)
        );

        CREATE TABLE IF NOT EXISTS invoices (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            invoice_number TEXT UNIQUE NOT NULL,
            student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
            branch_id INTEGER DEFAULT 1 REFERENCES branches(id) ON DELETE CASCADE,
            billing_period TEXT DEFAULT '',
            gross_amount REAL NOT NULL DEFAULT 0,
            discount_amount REAL NOT NULL DEFAULT 0,
            net_amount REAL NOT NULL DEFAULT 0,
            paid_amount REAL NOT NULL DEFAULT 0,
            status TEXT DEFAULT 'unpaid',
            due_date TEXT DEFAULT '',
            notes TEXT DEFAULT '',
            created_at TEXT DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS payments (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            receipt_number TEXT UNIQUE NOT NULL,
            invoice_id INTEGER NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
            student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
            branch_id INTEGER DEFAULT 1 REFERENCES branches(id) ON DELETE CASCADE,
            amount REAL NOT NULL,
            method TEXT DEFAULT 'cash',
            paid_at TEXT NOT NULL,
            is_void INTEGER DEFAULT 0,
            void_reason TEXT DEFAULT '',
            recorded_by TEXT DEFAULT ''
        );

        CREATE TABLE IF NOT EXISTS expenses (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            branch_id INTEGER DEFAULT 1 REFERENCES branches(id) ON DELETE CASCADE,
            category TEXT DEFAULT 'تشغيل',
            title TEXT NOT NULL,
            amount REAL NOT NULL,
            expense_date TEXT NOT NULL,
            notes TEXT DEFAULT '',
            recorded_by TEXT DEFAULT ''
        );

        CREATE TABLE IF NOT EXISTS teacher_payouts (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            teacher_id INTEGER NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
            branch_id INTEGER DEFAULT 1 REFERENCES branches(id) ON DELETE CASCADE,
            period_label TEXT DEFAULT '',
            base_amount REAL DEFAULT 0,
            bonus REAL DEFAULT 0,
            deduction REAL DEFAULT 0,
            paid_amount REAL NOT NULL,
            paid_at TEXT NOT NULL,
            notes TEXT DEFAULT '',
            recorded_by TEXT DEFAULT ''
        );

        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            full_name TEXT NOT NULL,
            username TEXT UNIQUE NOT NULL,
            email TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            role TEXT DEFAULT 'custom',
            branch_id INTEGER REFERENCES branches(id) ON DELETE SET NULL,
            phone TEXT DEFAULT '',
            student_id INTEGER REFERENCES students(id) ON DELETE SET NULL,
            linked_student_ids_json TEXT DEFAULT '[]',
            permissions_json TEXT DEFAULT '[]',
            is_active INTEGER DEFAULT 1,
            totp_secret TEXT DEFAULT '',
            totp_enabled INTEGER DEFAULT 0,
            recovery_codes_json TEXT DEFAULT '[]',
            twofa_dismissed INTEGER DEFAULT 0,
            notifications_enabled INTEGER DEFAULT 0,
            notification_prefs_json TEXT DEFAULT '{"attendance":1,"grades":1,"finance":1,"announcements":1}',
            created_at TEXT DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS sessions (
            token TEXT PRIMARY KEY,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            csrf_token TEXT NOT NULL,
            pending_2fa INTEGER DEFAULT 0,
            expires_at INTEGER NOT NULL,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS security_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER,
            username TEXT DEFAULT '',
            event_type TEXT NOT NULL,
            details TEXT DEFAULT '',
            ip_address TEXT DEFAULT '127.0.0.1',
            severity TEXT DEFAULT 'info',
            created_at TEXT DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS site_settings (
            key TEXT PRIMARY KEY,
            value TEXT DEFAULT ''
        );

        CREATE TABLE IF NOT EXISTS notifications (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            student_id INTEGER REFERENCES students(id) ON DELETE CASCADE,
            group_id INTEGER REFERENCES groups(id) ON DELETE CASCADE,
            target_role TEXT DEFAULT 'all',
            kind TEXT DEFAULT 'announcements',
            title TEXT NOT NULL,
            body TEXT DEFAULT '',
            is_read INTEGER DEFAULT 0,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP
        );
        """
    )

    # Migration guards for existing DBs
    cols = {r[1] for r in cur.execute("PRAGMA table_info(groups)").fetchall()}
    if "code_prefix" not in cols:
        cur.execute("ALTER TABLE groups ADD COLUMN code_prefix TEXT DEFAULT ''")
    ucols = {r[1] for r in cur.execute("PRAGMA table_info(users)").fetchall()}
    if "notifications_enabled" not in ucols:
        cur.execute("ALTER TABLE users ADD COLUMN notifications_enabled INTEGER DEFAULT 0")
    if "notification_prefs_json" not in ucols:
        cur.execute("ALTER TABLE users ADD COLUMN notification_prefs_json TEXT DEFAULT '{\"attendance\":1,\"grades\":1,\"finance\":1,\"announcements\":1}'")

    ensure_default_settings(con)

    if cur.execute("SELECT COUNT(*) FROM branches").fetchone()[0] == 0:
        seed_demo_data(con)

    con.commit()
    con.close()


DEFAULT_SITE_SETTINGS = {
    "site_name": "الأحياء والعلوم المتكاملة",
    "teacher_name": "الأستاذة نجوان",
    "login_title": "الأحياء والعلوم المتكاملة",
    "login_subtitle": "منصة الأستاذة نجوان — بوابة الإدارة والمعلمين والطلاب وأولياء الأمور",
    "login_btn_text": "دخول للمنصة",
    "login_footer_note": "بيانات الدخول الخاصة بالمعلمين والإدارة تُسلّم مباشرة من إدارة المنصة.",
    "reg_notice_text": "التسجيل متاح للطلاب وأولياء الأمور فقط — يختار الطالب مجموعته ليصدر النظام له كوداً تلقائياً بالداخل، ويستخدم ولي الأمر كود الطالب للربط بالحضور والدرجات.",
    "login_bg_style": "gradient",
    "show_register_tab": "1",
    "require_parent_phone": "1",
    "contact_phone": "01012345678",
    "contact_address": "مدينة نصر — المهندسين",
    "logo_icon": "fa-dna",
    "theme_preset": "biology",
    "announcement": "",
    "currency": "ج.م",
    "max_absences": "3",
    "allow_student_reg": "1",
    "allow_parent_reg": "1",
    "require_student_code": "1",
    "maintenance_mode": "0",
}

LOGIN_BG_STYLES = {
    "gradient": {"label": "تدرّج ألوان الثيم (الافتراضي)", "css": "linear-gradient(135deg, var(--navy-950) 0%, var(--navy-800) 55%, var(--navy-600) 100%)"},
    "dark_bio": {"label": "داكن احترافي (ليلي عميق)", "css": "radial-gradient(circle at top right, var(--navy-800), #04110c 72%)"},
    "clean_light": {"label": "فاتح ناعم وبسيط", "css": "linear-gradient(160deg, var(--bg-canvas) 0%, #e4f2eb 100%)"},
    "emerald_mesh": {"label": "تدرّج زمردي مشرق", "css": "linear-gradient(125deg, var(--navy-900) 0%, var(--navy-700) 50%, var(--accent-dark) 100%)"},
}

THEME_PRESETS = {
    "biology": {
        "label": "الأخضر البيئي (الأحياء — الافتراضي)",
        "vars": {"navy-950": "#061d15", "navy-900": "#0c3527", "navy-800": "#14533c", "navy-700": "#1d7052", "navy-600": "#258d67", "accent": "#34d399", "accent-dark": "#059669", "bg-canvas": "#f1f8f4", "bg-subtle": "#f5fbf7"},
    },
    "emerald_teal": {
        "label": "الزمردي الفيروزي",
        "vars": {"navy-950": "#042224", "navy-900": "#083a3e", "navy-800": "#0e5a60", "navy-700": "#147980", "navy-600": "#1b9aa3", "accent": "#2dd4bf", "accent-dark": "#0d9488", "bg-canvas": "#eff9f9", "bg-subtle": "#f4fcfc"},
    },
    "royal_navy": {
        "label": "الأزرق الكحلي الأكاديمي",
        "vars": {"navy-950": "#0b1730", "navy-900": "#13264d", "navy-800": "#1e3a73", "navy-700": "#294f99", "navy-600": "#3665bf", "accent": "#60a5fa", "accent-dark": "#2563eb", "bg-canvas": "#f1f5fb", "bg-subtle": "#f6f9fd"},
    },
    "forest_gold": {
        "label": "أخضر الغابة والذهبي",
        "vars": {"navy-950": "#0a1c12", "navy-900": "#123120", "navy-800": "#1d4b32", "navy-700": "#286644", "navy-600": "#348257", "accent": "#fbbf24", "accent-dark": "#d97706", "bg-canvas": "#f6f8f2", "bg-subtle": "#fafbf7"},
    },
    "purple_science": {
        "label": "البنفسجي العلمي",
        "vars": {"navy-950": "#1a1033", "navy-900": "#2a1a54", "navy-800": "#3f287a", "navy-700": "#5536a3", "navy-600": "#6d48cc", "accent": "#c084fc", "accent-dark": "#9333ea", "bg-canvas": "#f6f3fb", "bg-subtle": "#faf8fd"},
    },
}


def ensure_default_settings(con: sqlite3.Connection):
    for k, v in DEFAULT_SITE_SETTINGS.items():
        con.execute("INSERT OR IGNORE INTO site_settings (key, value) VALUES (?, ?)", (k, v))


def get_site_settings(con: sqlite3.Connection) -> dict:
    ensure_default_settings(con)
    rows = con.execute("SELECT key, value FROM site_settings").fetchall()
    out = dict(DEFAULT_SITE_SETTINGS)
    for r in rows:
        out[r["key"]] = r["value"]
    return out


def save_site_settings(con: sqlite3.Connection, updates: dict):
    for k, v in updates.items():
        if k in DEFAULT_SITE_SETTINGS:
            con.execute(
                "INSERT INTO site_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
                (k, str(v)),
            )


def seed_demo_data(con: sqlite3.Connection):
    cur = con.cursor()
    # 1. الفروع (مطابقة 100% لصفحة الموقع الأصلية)
    cur.executemany(
        "INSERT INTO branches (id, name, address, phone, manager_name, is_active) VALUES (?, ?, ?, ?, ?, ?)",
        [
            (1, "الفرع الرئيسي - مدينة نصر", "شارع مصطفى النحاس، بجوار المنهل", "01001112233", "أ. طارق المنصور", 1),
            (2, "فرع المهندسين", "شارع جامعة الدول العربية، برج النخبة", "01102223344", "أ. سلمى عبد الرحمن", 1),
        ],
    )

    # 2. المدرسون
    cur.executemany(
        "INSERT INTO teachers (id, name, subject, phone, email, branch_id, payout_type, payout_rate, notes, is_active) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        [
            (1, "الأستاذة نجوان", "الأحياء والعلوم المتكاملة", "01012345678", "nagwan@bio-center.edu", 1, "percentage", 65.0, "المدرسة الرئيسية - المرحلة الثانوية", 1),
            (2, "أ. منى السعيد", "مساعد أحياء", "01098765432", "mona@bio-center.edu", 1, "percentage", 60.0, "مراجعات وتصحيح - الصف الثالث الثانوي", 1),
            (3, "أ. كريم حسام", "العلوم المتكاملة", "01123456789", "karim@bio-center.edu", 2, "percentage", 60.0, "الصف الأول الثانوي - فرع المهندسين", 1),
            (4, "أ. نورهان عادل", "أحياء وتطبيقات عملية", "01234567890", "nourhan@bio-center.edu", 2, "fixed", 1500.0, "راتب شهري ثابت", 1),
        ],
    )

    # 3. القاعات (2 لكل فرع)
    cur.executemany(
        "INSERT INTO rooms (id, branch_id, name, capacity, equipment, status) VALUES (?, ?, ?, ?, ?, ?)",
        [
            (1, 1, "قاعة 101 - الخوارزمي", 35, "سبورة ذكية، بروجيكتور، تكييف", "available"),
            (2, 1, "قاعة 102 - ابن الهيثم", 30, "شاشة تفاعلية، صوتيات", "available"),
            (3, 2, "قاعة A1 - النخبة", 28, "بروجيكتور HD، سبورة بيضاء", "available"),
            (4, 2, "قاعة A2 - الإبداع", 25, "شاشة 75 بوصة، تكييف مركزي", "available"),
        ],
    )

    # 4. المجموعات (2 لكل فرع) مع بادئة كود تلقائية لكل مجموعة
    cur.executemany(
        "INSERT INTO groups (id, name, code_prefix, description, branch_id, teacher_id, room_id, billing_type, default_fee) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        [
            (1, "أولى ثانوي - علوم متكاملة (أ)", "G1", "مجموعة السبت والثلاثاء — الأستاذة نجوان", 1, 1, 1, "monthly", 350.0),
            (2, "ثالثة ثانوي - أحياء (ب)", "G2", "مجموعة الأحد والأربعاء — الأستاذة نجوان", 1, 2, 2, "monthly", 350.0),
            (3, "ثانية ثانوي - أحياء (المهندسين)", "G3", "مجموعة الإثنين والخميس", 2, 3, 3, "monthly", 320.0),
            (4, "أولى ثانوي - علوم متكاملة (المهندسين)", "G4", "مجموعة السبت والأربعاء", 2, 4, 4, "monthly", 250.0),
        ],
    )

    # 5. الطلاب (أكواد تلقائية حسب المجموعة)
    students = [
        (1, "G1-001", "يوسف محمد علي", "01020001101", "01010001101", 1, 1, "monthly", None, "none", 0),
        (2, "G1-002", "مريم خالد حسن", "01020001102", "01010001102", 1, 1, "monthly", None, "percent", 10),
        (3, "G1-003", "عمر طارق إبراهيم", "01020001103", "01010001103", 1, 1, "monthly", None, "none", 0),
        (4, "G1-004", "سارة أحمد محمود", "01020001104", "01010001104", 1, 1, "monthly", None, "fixed", 50),
        (5, "G2-001", "أحمد ياسر فؤاد", "01020001105", "01010001105", 2, 1, "monthly", None, "none", 0),
        (6, "G2-002", "نور الدين سامي", "01020001106", "01010001106", 2, 1, "monthly", None, "none", 0),
        (7, "G2-003", "حبيبة مصطفى كامل", "01020001107", "01010001107", 2, 1, "monthly", None, "none", 0),
        (8, "G3-001", "زياد أيمن شريف", "01120002201", "01110002201", 3, 2, "monthly", None, "none", 0),
        (9, "G3-002", "ملك وليد نبيل", "01120002202", "01110002202", 3, 2, "monthly", None, "percent", 15),
        (10, "G3-003", "كريم هاني عادل", "01120002203", "01110002203", 3, 2, "monthly", None, "none", 0),
        (11, "G4-001", "جنى عمرو مجدي", "01120002204", "01110002204", 4, 2, "monthly", None, "none", 0),
        (12, "G4-002", "آدم تامر سليمان", "01120002205", "01110002205", 4, 2, "monthly", None, "none", 0),
    ]
    cur.executemany(
        """INSERT INTO students
        (id, serial_number, name, phone, parent_phone, group_id, branch_id, billing_type, custom_fee, discount_type, discount_value)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        students,
    )

    # 6. الجدول الأسبوعي
    cur.executemany(
        "INSERT INTO schedules (branch_id, group_id, teacher_id, room_id, day_of_week, start_time, end_time, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        [
            (1, 1, 1, 1, 0, "16:00", "18:00", "حصة شرح + حل تدريبات"),
            (1, 1, 1, 1, 3, "16:00", "18:00", "مراجعة أسبوعية"),
            (1, 2, 2, 2, 1, "17:00", "19:00", "معمل فيزياء وتطبيقات"),
            (1, 2, 2, 2, 4, "17:00", "19:00", "حل امتحانات"),
            (2, 3, 3, 3, 2, "15:30", "17:30", "كيمياء عضوية"),
            (2, 3, 3, 3, 5, "15:30", "17:30", "مراجعة وتقييم"),
            (2, 4, 4, 4, 0, "14:00", "16:00", "قواعد ومحادثة"),
            (2, 4, 4, 4, 4, "14:00", "16:00", "اختبار قصير"),
        ],
    )

    # 7. المحاضرات والحضور
    cur.executemany(
        "INSERT INTO lectures (id, group_id, title, lecture_date, notes) VALUES (?, ?, ?, ?, ?)",
        [
            (1, 1, "المحاضرة 1 - النظام البيئي والغلاف المائي", "2026-12-22", "بداية الوحدة الأولى"),
            (2, 1, "المحاضرة 2 - التفاعلات الكيميائية والحيوية", "2026-12-26", "واجب صفحة 42"),
            (3, 1, "المحاضرة 3 - مراجعة شاملة علوم متكاملة", "2026-12-29", "جلسة اليوم"),
            (4, 2, "المحاضرة 1 - الدعامة والحركة في الكائنات الحية", "2026-12-28", ""),
            (5, 3, "المحاضرة 1 - التغذية والنقل في النبات والإنسان", "2026-12-29", ""),
        ],
    )
    cur.executemany(
        "INSERT INTO attendance (lecture_id, student_id, status, notes, recorded_by) VALUES (?, ?, ?, ?, ?)",
        [
            (1, 1, "present", "", "demo"),
            (1, 2, "present", "", "demo"),
            (1, 3, "absent", "", "demo"),
            (1, 4, "excused", "ظرف عائلي", "demo"),
            (2, 1, "present", "", "demo"),
            (2, 2, "present", "", "demo"),
            (2, 3, "absent", "", "demo"),
            (2, 4, "present", "", "demo"),
            (3, 1, "present", "", "demo"),
            (3, 2, "present", "", "demo"),
            (3, 3, "absent", "", "demo"),
            (4, 5, "present", "", "demo"),
            (4, 6, "present", "", "demo"),
            (4, 7, "absent", "", "demo"),
            (5, 8, "present", "", "demo"),
            (5, 9, "present", "", "demo"),
            (5, 10, "present", "", "demo"),
        ],
    )

    # 8. الامتحانات والدرجات
    cur.executemany(
        "INSERT INTO exams (id, serial_number, name, max_grade, pass_grade, exam_date) VALUES (?, ?, ?, ?, ?, ?)",
        [
            (1, "EXM-2026-01", "اختبار شهر ديسمبر - علوم متكاملة", 100, 50, "2026-12-24"),
            (2, "EXM-2026-02", "اختبار الدعامة والحركة - أحياء", 50, 25, "2026-12-27"),
            (3, "EXM-2026-03", "اختبار التغذية والنقل - أحياء", 60, 30, "2026-12-28"),
        ],
    )
    cur.executemany(
        "INSERT INTO exam_groups (exam_id, group_id) VALUES (?, ?)",
        [(1, 1), (2, 2), (3, 3)],
    )
    cur.executemany(
        "INSERT INTO grades (exam_id, student_id, grade, status) VALUES (?, ?, ?, ?)",
        [
            (1, 1, 92, "recorded"),
            (1, 2, 86, "recorded"),
            (1, 3, 44, "recorded"),
            (1, 4, 78, "recorded"),
            (2, 5, 45, "recorded"),
            (2, 6, 39, "recorded"),
            (3, 8, 54, "recorded"),
            (3, 9, 49, "recorded"),
        ],
    )

    # 9. الفواتير والمدفوعات (تُطابق تماماً أرقام صفحة /branches الأصلية!)
    # Branch 1: إيرادات = 1705.00 ، متأخرات = 740.00 (إجمالي الصافي = 2445.00)
    # Branch 2: إيرادات = 870.00  ، متأخرات = 460.00 (إجمالي الصافي = 1330.00)
    invoices = [
        ("INV-2026-001", 1, 1, "ديسمبر 2026", 350.0, 0.0, 350.0, 350.0, "paid", "2026-12-05"),
        ("INV-2026-002", 2, 1, "ديسمبر 2026", 350.0, 35.0, 315.0, 315.0, "paid", "2026-12-06"),
        ("INV-2026-003", 3, 1, "ديسمبر 2026", 350.0, 0.0, 350.0, 150.0, "partial", "2026-12-07"),
        ("INV-2026-004", 4, 1, "ديسمبر 2026", 350.0, 50.0, 300.0, 300.0, "paid", "2026-12-08"),
        ("INV-2026-005", 5, 1, "ديسمبر 2026", 350.0, 0.0, 350.0, 350.0, "paid", "2026-12-10"),
        ("INV-2026-006", 6, 1, "ديسمبر 2026", 430.0, 0.0, 430.0, 240.0, "partial", "2026-12-12"),
        ("INV-2026-007", 7, 1, "ديسمبر 2026", 350.0, 0.0, 350.0, 0.0, "unpaid", "2026-12-15"),
        # Branch 2: paid = 870, remaining = 460
        ("INV-2026-008", 8, 2, "ديسمبر 2026", 320.0, 0.0, 320.0, 320.0, "paid", "2026-12-05"),
        ("INV-2026-009", 9, 2, "ديسمبر 2026", 320.0, 48.0, 272.0, 272.0, "paid", "2026-12-09"),
        ("INV-2026-010", 10, 2, "ديسمبر 2026", 320.0, 0.0, 320.0, 110.0, "partial", "2026-12-14"),
        ("INV-2026-011", 11, 2, "ديسمبر 2026", 250.0, 0.0, 250.0, 168.0, "partial", "2026-12-18"),
        ("INV-2026-012", 12, 2, "ديسمبر 2026", 168.0, 0.0, 168.0, 0.0, "unpaid", "2026-12-20"),
    ]
    cur.executemany(
        """INSERT INTO invoices
        (invoice_number, student_id, branch_id, billing_period, gross_amount, discount_amount, net_amount, paid_amount, status, due_date)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        invoices,
    )

    payments = [
        ("REC-2026-001", 1, 1, 1, 350.0, "cash", "2026-12-05", "demo"),
        ("REC-2026-002", 2, 2, 1, 315.0, "vodafone_cash", "2026-12-06", "demo"),
        ("REC-2026-003", 3, 3, 1, 150.0, "cash", "2026-12-07", "demo"),
        ("REC-2026-004", 4, 4, 1, 300.0, "instapay", "2026-12-08", "demo"),
        ("REC-2026-005", 5, 5, 1, 350.0, "cash", "2026-12-10", "demo"),
        ("REC-2026-006", 6, 6, 1, 240.0, "cash", "2026-12-12", "demo"),
        ("REC-2026-007", 8, 8, 2, 320.0, "cash", "2026-12-05", "demo"),
        ("REC-2026-008", 9, 9, 2, 272.0, "instapay", "2026-12-09", "demo"),
        ("REC-2026-009", 10, 10, 2, 110.0, "cash", "2026-12-14", "demo"),
        ("REC-2026-010", 11, 11, 2, 168.0, "vodafone_cash", "2026-12-18", "demo"),
    ]
    cur.executemany(
        "INSERT INTO payments (receipt_number, invoice_id, student_id, branch_id, amount, method, paid_at, recorded_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        payments,
    )

    # 10. المصروفات (Branch 1 = 1143.00 ، Branch 2 = 550.00)
    cur.executemany(
        "INSERT INTO expenses (branch_id, category, title, amount, expense_date, notes, recorded_by) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [
            (1, "إيجار ومرافق", "كهرباء ومياه وإنترنت ديسمبر", 643.0, "2026-12-10", "فاتورة شهرية", "demo"),
            (1, "أدوات ومطبوعات", "طباعة ملازم وامتحانات", 500.0, "2026-12-16", "", "demo"),
            (2, "إيجار ومرافق", "صيانة تكييف ونظافة", 550.0, "2026-12-14", "فرع المهندسين", "demo"),
        ],
    )

    # 11. مستحقات المدرسين (Branch 1 = 1168.25 ، Branch 2 = 0.00)
    cur.executemany(
        "INSERT INTO teacher_payouts (teacher_id, branch_id, period_label, base_amount, bonus, deduction, paid_amount, paid_at, notes, recorded_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        [
            (1, 1, "ديسمبر 2026", 724.75, 50.0, 0.0, 774.75, "2026-12-20", "نسبة 65% من التحصيل + مكافأة", "demo"),
            (2, 1, "ديسمبر 2026", 393.50, 0.0, 0.0, 393.50, "2026-12-22", "نسبة 60% من تحصيل الفيزياء", "demo"),
        ],
    )

    # 12. المستخدمون (المسؤول + السكرتير + المعلم + الطالب + ولي الأمر)
    cur.executemany(
        """INSERT INTO users
        (full_name, username, email, password_hash, role, branch_id, phone, student_id, linked_student_ids_json, permissions_json, is_active, twofa_dismissed)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        [
            ("الأستاذة نجوان", "admin", "admin@nagwan.edu", hash_password("admin123"), "owner", None, "01012345678", None, "[]", json.dumps(PERMISSION_PRESETS["owner"]["permissions"]), 1, 1),
            ("سارة السكرتيرة", "sec", "sec@nagwan.edu", hash_password("sec123"), "secretary", 1, "01009998877", None, "[]", json.dumps(PERMISSION_PRESETS["secretary"]["permissions"]), 1, 1),
            ("أ. منى السعيد (معلم)", "teacher", "teacher@nagwan.edu", hash_password("teach123"), "teacher", 1, "01098765432", None, "[]", json.dumps(PERMISSION_PRESETS["teacher"]["permissions"]), 1, 1),
            ("يوسف محمد علي", "G1-001", "student@nagwan.edu", hash_password("stu123"), "student", 1, "01020001101", 1, "[]", json.dumps(PERMISSION_PRESETS["student"]["permissions"]), 1, 1),
            ("ولي أمر يوسف وأحمد", "parent1", "parent@nagwan.edu", hash_password("par123"), "parent", None, "01010001101", None, "[1, 5]", json.dumps(PERMISSION_PRESETS["parent"]["permissions"]), 1, 1),
        ],
    )

    # 13. سجل الحماية وإشعارات ترحيبية
    cur.executemany(
        "INSERT INTO notifications (student_id, group_id, target_role, kind, title, body, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [
            (1, 1, "all", "grades", "تم رصد درجة اختبار شهر ديسمبر", "حصل الطالب يوسف محمد علي على 92 / 100 — ممتاز!", "2026-12-28 18:00:00"),
            (None, None, "all", "announcements", "أهلاً بكم في منصة الأحياء والعلوم المتكاملة", "فعّل الإشعارات لمتابعة الحضور والدرجات ومواعيد الامتحانات فور صدورها.", "2026-12-29 10:00:00"),
        ],
    )
    cur.executemany(
        "INSERT INTO security_logs (user_id, username, event_type, details, ip_address, severity, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [
            (1, "demo", "login_success", "تسجيل دخول ناجح إلى لوحة التحكم", "127.0.0.1", "info", "2026-12-29 09:15:00"),
            (1, "demo", "branch_sync", "تهيئة بيانات الفروع والملخص المالي التجريبية", "127.0.0.1", "info", "2026-12-29 09:20:00"),
            (2, "tarek", "attendance_scan", "تسجيل حضور مجموعة ثالثة ثانوي - رياضيات", "127.0.0.1", "info", "2026-12-29 11:00:00"),
            (1, "demo", "payment_recorded", "تحصيل إيصال REC-2026-010 بمبلغ 168.00 ج.م", "127.0.0.1", "info", "2026-12-29 12:10:00"),
        ],
    )


def generate_group_student_code(con: sqlite3.Connection, group_id: int | None) -> str:
    prefix = "STU"
    if group_id:
        row = con.execute("SELECT id, code_prefix FROM groups WHERE id=?", (group_id,)).fetchone()
        if row:
            raw_prefix = (row["code_prefix"] or "").strip().upper()
            raw_prefix = "".join(ch for ch in raw_prefix if ch.isalnum() or ch in ("-", "_"))
            prefix = raw_prefix if raw_prefix else f"G{row['id']}"
    existing = {
        (r["serial_number"] or "").upper()
        for r in con.execute("SELECT serial_number FROM students").fetchall()
    }
    seq = 1
    for code in existing:
        if code.startswith(f"{prefix}-"):
            tail = code[len(prefix) + 1 :]
            if tail.isdigit():
                seq = max(seq, int(tail) + 1)
    candidate = f"{prefix}-{seq:03d}"
    while candidate.upper() in existing:
        seq += 1
        candidate = f"{prefix}-{seq:03d}"
    return candidate


def create_notification(
    con: sqlite3.Connection,
    title: str,
    body: str,
    kind: str = "announcements",
    student_id: int | None = None,
    group_id: int | None = None,
    target_role: str = "all",
):
    con.execute(
        "INSERT INTO notifications (student_id, group_id, target_role, kind, title, body, is_read, created_at) VALUES (?, ?, ?, ?, ?, ?, 0, ?)",
        (student_id, group_id, target_role, kind, title, body, datetime.now().strftime("%Y-%m-%d %H:%M:%S")),
    )


def log_security_event(con: sqlite3.Connection, user: dict | None, event_type: str, details: str, ip: str = "127.0.0.1", severity: str = "info"):
    con.execute(
        "INSERT INTO security_logs (user_id, username, event_type, details, ip_address, severity, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
        (
            user["id"] if user else None,
            user["username"] if user else "guest",
            event_type,
            details,
            ip,
            severity,
            datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        ),
    )
