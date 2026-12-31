/* =========================================================================
   منصة الأحياء والعلوم المتكاملة — الأستاذة نجوان
   نظام صلاحيات متعدد الأدوار (مسؤول / سكرتير / معلم / طالب / ولي أمر)
   + بوابات الطلاب وأولياء الأمور المرتبطة بالحضور والدرجات والمالية
   + تعديل كامل للصلاحيات + مسح سري للبيانات
   ========================================================================= */
(function () {
    'use strict';

    const STORAGE_KEY = 'student_system_db_v4';
    const AUTH_KEY = 'student_system_auth_v4';
    const SITE_ADMIN_UNLOCK_KEY = 'site_admin_unlocked_v1';
    const SECRET_HASH = '03ac674216f3e15c761ee1a5e255f067953623c8b388b4459e13f978d7c846f4';
    const MAX_ABSENCES = 3;
    const DAYS_AR = ['السبت', 'الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'];

    const DEFAULT_SETTINGS = {
        site_name: 'الأحياء والعلوم المتكاملة',
        teacher_name: 'الأستاذة نجوان',
        login_title: 'الأحياء والعلوم المتكاملة',
        login_subtitle: 'منصة الأستاذة نجوان — بوابة الإدارة والمعلمين والطلاب وأولياء الأمور',
        login_btn_text: 'دخول للمنصة',
        login_footer_note: 'بيانات الدخول الخاصة بالمعلمين والإدارة تُسلّم مباشرة من إدارة المنصة.',
        reg_notice_text: 'التسجيل متاح للطلاب وأولياء الأمور فقط — يختار الطالب مجموعته ليصدر له النظام كوداً تلقائياً، ويستخدم ولي الأمر كود الطالب للربط بالحضور والدرجات.',
        login_bg_style: 'gradient',
        show_register_tab: true,
        require_parent_phone: true,
        contact_phone: '01012345678',
        contact_address: 'مدينة نصر — المهندسين',
        logo_icon: 'fa-dna',
        theme_preset: 'biology',
        announcement: '',
        currency: 'ج.م',
        max_absences: 3,
        allow_student_reg: true,
        allow_parent_reg: true,
        require_student_code: true,
        maintenance_mode: false,
    };

    const LOGIN_BG_STYLES = {
        gradient: { label: 'تدرّج ألوان الثيم (الافتراضي)', css: 'linear-gradient(135deg, var(--navy-950) 0%, var(--navy-800) 55%, var(--navy-600) 100%)' },
        dark_bio: { label: 'داكن احترافي (ليلي عميق)', css: 'radial-gradient(circle at top right, var(--navy-800), #04110c 72%)' },
        clean_light: { label: 'فاتح ناعم وبسيط', css: 'linear-gradient(160deg, var(--bg-canvas) 0%, #e4f2eb 100%)' },
        emerald_mesh: { label: 'تدرّج زمردي مشرق', css: 'linear-gradient(125deg, var(--navy-900) 0%, var(--navy-700) 50%, var(--accent-dark) 100%)' },
    };

    const THEME_PRESETS = {
        biology: { label: 'الأخضر البيئي (الأحياء — الافتراضي)', vars: { 'navy-950': '#061d15', 'navy-900': '#0c3527', 'navy-800': '#14533c', 'navy-700': '#1d7052', 'navy-600': '#258d67', accent: '#34d399', 'accent-dark': '#059669', 'bg-canvas': '#f1f8f4', 'bg-subtle': '#f5fbf7' } },
        emerald_teal: { label: 'الزمردي الفيروزي', vars: { 'navy-950': '#042224', 'navy-900': '#083a3e', 'navy-800': '#0e5a60', 'navy-700': '#147980', 'navy-600': '#1b9aa3', accent: '#2dd4bf', 'accent-dark': '#0d9488', 'bg-canvas': '#eff9f9', 'bg-subtle': '#f4fcfc' } },
        royal_navy: { label: 'الأزرق الكحلي الأكاديمي', vars: { 'navy-950': '#0b1730', 'navy-900': '#13264d', 'navy-800': '#1e3a73', 'navy-700': '#294f99', 'navy-600': '#3665bf', accent: '#60a5fa', 'accent-dark': '#2563eb', 'bg-canvas': '#f1f5fb', 'bg-subtle': '#f6f9fd' } },
        forest_gold: { label: 'أخضر الغابة والذهبي', vars: { 'navy-950': '#0a1c12', 'navy-900': '#123120', 'navy-800': '#1d4b32', 'navy-700': '#286644', 'navy-600': '#348257', accent: '#fbbf24', 'accent-dark': '#d97706', 'bg-canvas': '#f6f8f2', 'bg-subtle': '#fafbf7' } },
        purple_science: { label: 'البنفسجي العلمي', vars: { 'navy-950': '#1a1033', 'navy-900': '#2a1a54', 'navy-800': '#3f287a', 'navy-700': '#5536a3', 'navy-600': '#6d48cc', accent: '#c084fc', 'accent-dark': '#9333ea', 'bg-canvas': '#f6f3fb', 'bg-subtle': '#faf8fd' } },
    };

    const PERM_MODULES = [
        { key: 'dashboard', label: 'لوحة التحكم', actions: ['view'] },
        { key: 'branches', label: 'الفروع والملخص المالي', actions: ['view', 'create', 'edit', 'delete'] },
        { key: 'groups', label: 'المجموعات', actions: ['view', 'create', 'edit', 'delete'] },
        { key: 'students', label: 'الطلاب', actions: ['view', 'create', 'edit', 'delete'] },
        { key: 'student_codes', label: 'أكواد الطلاب حسب المجموعة', actions: ['view', 'create'] },
        { key: 'teachers', label: 'المدرسون', actions: ['view', 'create', 'edit', 'delete'] },
        { key: 'rooms', label: 'القاعات', actions: ['view', 'create', 'edit', 'delete'] },
        { key: 'schedule', label: 'الجدول الأسبوعي', actions: ['view', 'create', 'edit', 'delete'] },
        { key: 'attendance', label: 'تسجيل الحضور', actions: ['view', 'create', 'edit'] },
        { key: 'exams', label: 'الامتحانات', actions: ['view', 'create', 'edit', 'delete'] },
        { key: 'grades', label: 'الدرجات', actions: ['view', 'create', 'edit'] },
        { key: 'finance', label: 'المالية والتحصيل', actions: ['view', 'create', 'edit', 'delete'] },
        { key: 'payouts', label: 'مستحقات المدرسين', actions: ['view', 'create'] },
        { key: 'reports', label: 'التقارير والإحصائيات', actions: ['view'] },
        { key: 'users', label: 'المستخدمون والصلاحيات', actions: ['view', 'create', 'edit', 'delete'] },
        { key: 'security_logs', label: 'سجل الحماية', actions: ['view'] },
        { key: 'student_portal', label: 'بوابة الطالب', actions: ['view'] },
        { key: 'parent_portal', label: 'بوابة ولي الأمر', actions: ['view'] },
    ];

    const ALL_PERMS = PERM_MODULES.flatMap((m) => m.actions.map((a) => `${m.key}.${a}`));

    const ROLE_PRESETS = {
        admin: {
            label: 'المسؤول (الأستاذة نجوان)',
            badge: 'مسؤول النظام',
            defaultRoute: 'branches',
            permissions: ALL_PERMS.filter((p) => !p.startsWith('student_portal.') && !p.startsWith('parent_portal.')),
        },
        secretary: {
            label: 'السكرتير (شؤون الطلاب والتحصيل)',
            badge: 'السكرتير',
            defaultRoute: 'dashboard',
            permissions: [
                'dashboard.view',
                'groups.view', 'groups.create', 'groups.edit',
                'students.view', 'students.create', 'students.edit',
                'student_codes.view', 'student_codes.create',
                'rooms.view',
                'schedule.view', 'schedule.create', 'schedule.edit',
                'attendance.view', 'attendance.create', 'attendance.edit',
                'finance.view', 'finance.create', 'finance.edit',
            ],
        },
        teacher: {
            label: 'المعلم / المساعد',
            badge: 'معلم',
            defaultRoute: 'dashboard',
            permissions: [
                'dashboard.view',
                'groups.view',
                'students.view',
                'schedule.view',
                'attendance.view', 'attendance.create', 'attendance.edit',
                'exams.view', 'exams.create', 'exams.edit',
                'grades.view', 'grades.create', 'grades.edit',
                'reports.view',
            ],
        },
        student: {
            label: 'طالب',
            badge: 'بوابة الطالب',
            defaultRoute: 'student_portal',
            permissions: ['student_portal.view'],
        },
        parent: {
            label: 'ولي أمر',
            badge: 'بوابة ولي الأمر',
            defaultRoute: 'parent_portal',
            permissions: ['parent_portal.view'],
        },
    };

    async function verifySecretPassword(raw) {
        const text = String(raw || '').trim();
        if (!text) return false;
        if (window.crypto && window.crypto.subtle) {
            const buf = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
            const hex = Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
            return hex === SECRET_HASH;
        }
        let h = 2166136261;
        for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
        return (h >>> 0) === 4257489661;
    }

    function seedData() {
        return {
            branches: [
                { id: 1, name: 'الفرع الرئيسي - مدينة نصر', address: 'شارع مصطفى النحاس، بجوار المنهل', phone: '01001112233', manager_name: 'أ. طارق المنصور', is_active: 1 },
                { id: 2, name: 'فرع المهندسين', address: 'شارع جامعة الدول العربية، برج النخبة', phone: '01102223344', manager_name: 'أ. سلمى عبد الرحمن', is_active: 1 },
            ],
            teachers: [
                { id: 1, name: 'الأستاذة نجوان', subject: 'الأحياء والعلوم المتكاملة', phone: '01012345678', email: 'admin@nagwan.edu', branch_id: 1, payout_type: 'percentage', payout_rate: 65, notes: 'المدرسة الرئيسية - المرحلة الثانوية', is_active: 1 },
                { id: 2, name: 'أ. منى السعيد', subject: 'مساعد أحياء', phone: '01098765432', email: 'teacher@nagwan.edu', branch_id: 1, payout_type: 'percentage', payout_rate: 60, notes: 'مراجعات وتصحيح - الصف الثالث الثانوي', is_active: 1 },
                { id: 3, name: 'أ. كريم حسام', subject: 'العلوم المتكاملة', phone: '01123456789', email: 'karim@nagwan.edu', branch_id: 2, payout_type: 'percentage', payout_rate: 60, notes: 'الصف الأول الثانوي - فرع المهندسين', is_active: 1 },
                { id: 4, name: 'أ. نورهان عادل', subject: 'أحياء وتطبيقات عملية', phone: '01234567890', email: 'nourhan@nagwan.edu', branch_id: 2, payout_type: 'fixed', payout_rate: 1500, notes: 'راتب شهري ثابت', is_active: 1 },
            ],
            rooms: [
                { id: 1, branch_id: 1, name: 'قاعة 101 - الخوارزمي', capacity: 35, equipment: 'سبورة ذكية، بروجيكتور، تكييف', status: 'available' },
                { id: 2, branch_id: 1, name: 'قاعة 102 - ابن الهيثم', capacity: 30, equipment: 'شاشة تفاعلية، صوتيات', status: 'available' },
                { id: 3, branch_id: 2, name: 'قاعة A1 - النخبة', capacity: 28, equipment: 'بروجيكتور HD، سبورة بيضاء', status: 'available' },
                { id: 4, branch_id: 2, name: 'قاعة A2 - الإبداع', capacity: 25, equipment: 'شاشة 75 بوصة، تكييف مركزي', status: 'available' },
            ],
            groups: [
                { id: 1, code_prefix: 'G1', name: 'أولى ثانوي - علوم متكاملة (أ)', description: 'مجموعة السبت والثلاثاء — الأستاذة نجوان', branch_id: 1, teacher_id: 1, room_id: 1, billing_type: 'monthly', default_fee: 350 },
                { id: 2, code_prefix: 'G2', name: 'ثالثة ثانوي - أحياء (ب)', description: 'مجموعة الأحد والأربعاء — الأستاذة نجوان', branch_id: 1, teacher_id: 2, room_id: 2, billing_type: 'monthly', default_fee: 350 },
                { id: 3, code_prefix: 'G3', name: 'ثانية ثانوي - أحياء (المهندسين)', description: 'مجموعة الإثنين والخميس', branch_id: 2, teacher_id: 3, room_id: 3, billing_type: 'monthly', default_fee: 320 },
                { id: 4, code_prefix: 'G4', name: 'أولى ثانوي - علوم متكاملة (المهندسين)', description: 'مجموعة السبت والأربعاء', branch_id: 2, teacher_id: 4, room_id: 4, billing_type: 'monthly', default_fee: 250 },
            ],
            students: [
                { id: 1, serial_number: 'G1-001', name: 'يوسف محمد علي', phone: '01020001101', parent_phone: '01010001101', group_id: 1, branch_id: 1, billing_type: 'monthly', discount_type: 'none', discount_value: 0 },
                { id: 2, serial_number: 'G1-002', name: 'مريم خالد حسن', phone: '01020001102', parent_phone: '01010001102', group_id: 1, branch_id: 1, billing_type: 'monthly', discount_type: 'percent', discount_value: 10 },
                { id: 3, serial_number: 'G1-003', name: 'عمر طارق إبراهيم', phone: '01020001103', parent_phone: '01010001103', group_id: 1, branch_id: 1, billing_type: 'monthly', discount_type: 'none', discount_value: 0 },
                { id: 4, serial_number: 'G1-004', name: 'سارة أحمد محمود', phone: '01020001104', parent_phone: '01010001104', group_id: 1, branch_id: 1, billing_type: 'monthly', discount_type: 'fixed', discount_value: 50 },
                { id: 5, serial_number: 'G2-001', name: 'أحمد ياسر فؤاد', phone: '01020001105', parent_phone: '01010001101', group_id: 2, branch_id: 1, billing_type: 'monthly', discount_type: 'none', discount_value: 0 },
                { id: 6, serial_number: 'G2-002', name: 'نور الدين سامي', phone: '01020001106', parent_phone: '01010001106', group_id: 2, branch_id: 1, billing_type: 'monthly', discount_type: 'none', discount_value: 0 },
                { id: 7, serial_number: 'G2-003', name: 'حبيبة مصطفى كامل', phone: '01020001107', parent_phone: '01010001107', group_id: 2, branch_id: 1, billing_type: 'monthly', discount_type: 'none', discount_value: 0 },
                { id: 8, serial_number: 'G3-001', name: 'زياد أيمن شريف', phone: '01120002201', parent_phone: '01110002201', group_id: 3, branch_id: 2, billing_type: 'monthly', discount_type: 'none', discount_value: 0 },
                { id: 9, serial_number: 'G3-002', name: 'ملك وليد نبيل', phone: '01120002202', parent_phone: '01110002202', group_id: 3, branch_id: 2, billing_type: 'monthly', discount_type: 'percent', discount_value: 15 },
                { id: 10, serial_number: 'G3-003', name: 'كريم هاني عادل', phone: '01120002203', parent_phone: '01110002203', group_id: 3, branch_id: 2, billing_type: 'monthly', discount_type: 'none', discount_value: 0 },
                { id: 11, serial_number: 'G4-001', name: 'جنى عمرو مجدي', phone: '01120002204', parent_phone: '01110002204', group_id: 4, branch_id: 2, billing_type: 'monthly', discount_type: 'none', discount_value: 0 },
                { id: 12, serial_number: 'G4-002', name: 'آدم تامر سليمان', phone: '01120002205', parent_phone: '01110002205', group_id: 4, branch_id: 2, billing_type: 'monthly', discount_type: 'none', discount_value: 0 },
            ],
            schedules: [
                { id: 1, branch_id: 1, group_id: 1, teacher_id: 1, room_id: 1, day_of_week: 0, start_time: '16:00', end_time: '18:00', notes: 'شرح وحل تدريبات' },
                { id: 2, branch_id: 1, group_id: 1, teacher_id: 1, room_id: 1, day_of_week: 3, start_time: '16:00', end_time: '18:00', notes: 'مراجعة أسبوعية' },
                { id: 3, branch_id: 1, group_id: 2, teacher_id: 2, room_id: 2, day_of_week: 1, start_time: '17:00', end_time: '19:00', notes: 'أحياء عملي ونظري' },
                { id: 4, branch_id: 1, group_id: 2, teacher_id: 2, room_id: 2, day_of_week: 4, start_time: '17:00', end_time: '19:00', notes: 'حل امتحانات' },
                { id: 5, branch_id: 2, group_id: 3, teacher_id: 3, room_id: 3, day_of_week: 2, start_time: '15:30', end_time: '17:30', notes: 'أحياء ثانية ثانوي' },
                { id: 6, branch_id: 2, group_id: 3, teacher_id: 3, room_id: 3, day_of_week: 5, start_time: '15:30', end_time: '17:30', notes: 'مراجعة وتقييم' },
                { id: 7, branch_id: 2, group_id: 4, teacher_id: 4, room_id: 4, day_of_week: 0, start_time: '14:00', end_time: '16:00', notes: 'علوم متكاملة' },
                { id: 8, branch_id: 2, group_id: 4, teacher_id: 4, room_id: 4, day_of_week: 4, start_time: '14:00', end_time: '16:00', notes: 'اختبار قصير' },
            ],
            lectures: [
                { id: 1, group_id: 1, title: 'المحاضرة 1 - النظام البيئي والغلاف المائي', lecture_date: '2026-12-22' },
                { id: 2, group_id: 1, title: 'المحاضرة 2 - التفاعلات الكيميائية والحيوية', lecture_date: '2026-12-26' },
                { id: 3, group_id: 1, title: 'المحاضرة 3 - مراجعة شاملة علوم متكاملة', lecture_date: '2026-12-29' },
                { id: 4, group_id: 2, title: 'المحاضرة 1 - الدعامة والحركة في الكائنات الحية', lecture_date: '2026-12-28' },
                { id: 5, group_id: 3, title: 'المحاضرة 1 - التغذية والنقل في النبات والإنسان', lecture_date: '2026-12-29' },
            ],
            attendance: [
                { lecture_id: 1, student_id: 1, status: 'present' },
                { lecture_id: 1, student_id: 2, status: 'present' },
                { lecture_id: 1, student_id: 3, status: 'absent' },
                { lecture_id: 1, student_id: 4, status: 'excused' },
                { lecture_id: 2, student_id: 1, status: 'present' },
                { lecture_id: 2, student_id: 2, status: 'present' },
                { lecture_id: 2, student_id: 3, status: 'absent' },
                { lecture_id: 2, student_id: 4, status: 'present' },
                { lecture_id: 3, student_id: 1, status: 'present' },
                { lecture_id: 3, student_id: 2, status: 'present' },
                { lecture_id: 3, student_id: 3, status: 'absent' },
                { lecture_id: 4, student_id: 5, status: 'present' },
                { lecture_id: 4, student_id: 6, status: 'present' },
                { lecture_id: 4, student_id: 7, status: 'absent' },
                { lecture_id: 5, student_id: 8, status: 'present' },
                { lecture_id: 5, student_id: 9, status: 'present' },
                { lecture_id: 5, student_id: 10, status: 'present' },
            ],
            exams: [
                { id: 1, serial_number: 'EXM-2026-01', name: 'اختبار شهر ديسمبر - علوم متكاملة', max_grade: 100, pass_grade: 50, exam_date: '2026-12-24', group_ids: [1] },
                { id: 2, serial_number: 'EXM-2026-02', name: 'اختبار الدعامة والحركة - أحياء', max_grade: 50, pass_grade: 25, exam_date: '2026-12-27', group_ids: [2] },
                { id: 3, serial_number: 'EXM-2026-03', name: 'اختبار التغذية والنقل - أحياء', max_grade: 60, pass_grade: 30, exam_date: '2026-12-28', group_ids: [3] },
            ],
            grades: [
                { id: 1, exam_id: 1, student_id: 1, grade: 92 },
                { id: 2, exam_id: 1, student_id: 2, grade: 86 },
                { id: 3, exam_id: 1, student_id: 3, grade: 44 },
                { id: 4, exam_id: 1, student_id: 4, grade: 78 },
                { id: 5, exam_id: 2, student_id: 5, grade: 45 },
                { id: 6, exam_id: 2, student_id: 6, grade: 39 },
                { id: 7, exam_id: 3, student_id: 8, grade: 54 },
                { id: 8, exam_id: 3, student_id: 9, grade: 49 },
            ],
            invoices: [
                { id: 1, invoice_number: 'INV-2026-001', student_id: 1, branch_id: 1, billing_period: 'ديسمبر 2026', net_amount: 350, paid_amount: 350, status: 'paid', due_date: '2026-12-05' },
                { id: 2, invoice_number: 'INV-2026-002', student_id: 2, branch_id: 1, billing_period: 'ديسمبر 2026', net_amount: 315, paid_amount: 315, status: 'paid', due_date: '2026-12-06' },
                { id: 3, invoice_number: 'INV-2026-003', student_id: 3, branch_id: 1, billing_period: 'ديسمبر 2026', net_amount: 350, paid_amount: 150, status: 'partial', due_date: '2026-12-07' },
                { id: 4, invoice_number: 'INV-2026-004', student_id: 4, branch_id: 1, billing_period: 'ديسمبر 2026', net_amount: 300, paid_amount: 300, status: 'paid', due_date: '2026-12-08' },
                { id: 5, invoice_number: 'INV-2026-005', student_id: 5, branch_id: 1, billing_period: 'ديسمبر 2026', net_amount: 350, paid_amount: 350, status: 'paid', due_date: '2026-12-10' },
                { id: 6, invoice_number: 'INV-2026-006', student_id: 6, branch_id: 1, billing_period: 'ديسمبر 2026', net_amount: 430, paid_amount: 240, status: 'partial', due_date: '2026-12-12' },
                { id: 7, invoice_number: 'INV-2026-007', student_id: 7, branch_id: 1, billing_period: 'ديسمبر 2026', net_amount: 350, paid_amount: 0, status: 'unpaid', due_date: '2026-12-15' },
                { id: 8, invoice_number: 'INV-2026-008', student_id: 8, branch_id: 2, billing_period: 'ديسمبر 2026', net_amount: 320, paid_amount: 320, status: 'paid', due_date: '2026-12-05' },
                { id: 9, invoice_number: 'INV-2026-009', student_id: 9, branch_id: 2, billing_period: 'ديسمبر 2026', net_amount: 272, paid_amount: 272, status: 'paid', due_date: '2026-12-09' },
                { id: 10, invoice_number: 'INV-2026-010', student_id: 10, branch_id: 2, billing_period: 'ديسمبر 2026', net_amount: 320, paid_amount: 110, status: 'partial', due_date: '2026-12-14' },
                { id: 11, invoice_number: 'INV-2026-011', student_id: 11, branch_id: 2, billing_period: 'ديسمبر 2026', net_amount: 250, paid_amount: 168, status: 'partial', due_date: '2026-12-18' },
                { id: 12, invoice_number: 'INV-2026-012', student_id: 12, branch_id: 2, billing_period: 'ديسمبر 2026', net_amount: 168, paid_amount: 0, status: 'unpaid', due_date: '2026-12-20' },
            ],
            payments: [
                { id: 1, receipt_number: 'REC-2026-001', invoice_id: 1, student_id: 1, branch_id: 1, amount: 350, method: 'cash', paid_at: '2026-12-05', is_void: 0 },
                { id: 2, receipt_number: 'REC-2026-002', invoice_id: 2, student_id: 2, branch_id: 1, amount: 315, method: 'vodafone_cash', paid_at: '2026-12-06', is_void: 0 },
                { id: 3, receipt_number: 'REC-2026-003', invoice_id: 3, student_id: 3, branch_id: 1, amount: 150, method: 'cash', paid_at: '2026-12-07', is_void: 0 },
                { id: 4, receipt_number: 'REC-2026-004', invoice_id: 4, student_id: 4, branch_id: 1, amount: 300, method: 'instapay', paid_at: '2026-12-08', is_void: 0 },
                { id: 5, receipt_number: 'REC-2026-005', invoice_id: 5, student_id: 5, branch_id: 1, amount: 350, method: 'cash', paid_at: '2026-12-10', is_void: 0 },
                { id: 6, receipt_number: 'REC-2026-006', invoice_id: 6, student_id: 6, branch_id: 1, amount: 240, method: 'cash', paid_at: '2026-12-12', is_void: 0 },
                { id: 7, receipt_number: 'REC-2026-007', invoice_id: 8, student_id: 8, branch_id: 2, amount: 320, method: 'cash', paid_at: '2026-12-05', is_void: 0 },
                { id: 8, receipt_number: 'REC-2026-008', invoice_id: 9, student_id: 9, branch_id: 2, amount: 272, method: 'instapay', paid_at: '2026-12-09', is_void: 0 },
                { id: 9, receipt_number: 'REC-2026-009', invoice_id: 10, student_id: 10, branch_id: 2, amount: 110, method: 'cash', paid_at: '2026-12-14', is_void: 0 },
                { id: 10, receipt_number: 'REC-2026-010', invoice_id: 11, student_id: 11, branch_id: 2, amount: 168, method: 'vodafone_cash', paid_at: '2026-12-18', is_void: 0 },
            ],
            expenses: [
                { id: 1, branch_id: 1, category: 'إيجار ومرافق', title: 'كهرباء ومياه وإنترنت ديسمبر', amount: 643, expense_date: '2026-12-10' },
                { id: 2, branch_id: 1, category: 'أدوات ومطبوعات', title: 'طباعة ملازم وامتحانات', amount: 500, expense_date: '2026-12-16' },
                { id: 3, branch_id: 2, category: 'إيجار ومرافق', title: 'صيانة تكييف ونظافة', amount: 550, expense_date: '2026-12-14' },
            ],
            payouts: [
                { id: 1, teacher_id: 1, branch_id: 1, base_amount: 724.75, bonus: 50, deduction: 0, paid_amount: 774.75, paid_at: '2026-12-20', notes: 'نسبة 65% + مكافأة' },
                { id: 2, teacher_id: 2, branch_id: 1, base_amount: 393.5, bonus: 0, deduction: 0, paid_amount: 393.5, paid_at: '2026-12-22', notes: 'نسبة 60% من التحصيل' },
            ],
            users: [
                { id: 1, full_name: 'الأستاذة نجوان', username: 'admin', email: 'admin@nagwan.edu', password: 'admin123', role: 'admin', branch_id: null, phone: '01012345678', permissions: [...ROLE_PRESETS.admin.permissions], is_active: 1, totp_enabled: 0, totp_secret: 'JBSWY3DPEHPK3PXP' },
                { id: 2, full_name: 'سارة السكرتيرة', username: 'sec', email: 'sec@nagwan.edu', password: 'sec123', role: 'secretary', branch_id: 1, phone: '01009998877', permissions: [...ROLE_PRESETS.secretary.permissions], is_active: 1, totp_enabled: 0 },
                { id: 3, full_name: 'أ. منى السعيد (معلم)', username: 'teacher', email: 'teacher@nagwan.edu', password: 'teach123', role: 'teacher', branch_id: 1, teacher_id: 2, phone: '01098765432', permissions: [...ROLE_PRESETS.teacher.permissions], is_active: 1, totp_enabled: 0 },
                { id: 4, full_name: 'يوسف محمد علي', username: 'G1-001', email: 'student@nagwan.edu', password: 'stu123', role: 'student', student_id: 1, phone: '01020001101', permissions: [...ROLE_PRESETS.student.permissions], is_active: 1, totp_enabled: 0 },
                { id: 5, full_name: 'ولي أمر يوسف وأحمد', username: 'parent1', email: 'parent@nagwan.edu', password: 'par123', role: 'parent', phone: '01010001101', linked_student_ids: [1, 5], permissions: [...ROLE_PRESETS.parent.permissions], is_active: 1, totp_enabled: 0 },
            ],
            security_logs: [
                { id: 1, created_at: '2026-12-29 09:15:00', username: 'admin', event_type: 'login_success', details: 'تسجيل دخول ناجح للمسؤول الأستاذة نجوان', severity: 'info' },
                { id: 2, created_at: '2026-12-29 11:00:00', username: 'sec', event_type: 'attendance_scan', details: 'تسجيل حضور مجموعة أولى ثانوي - علوم متكاملة', severity: 'info' },
                { id: 3, created_at: '2026-12-29 12:10:00', username: 'admin', event_type: 'payment_recorded', details: 'تحصيل إيصال REC-2026-010 بمبلغ 168.00 ج.م', severity: 'info' },
            ],
            notifications: [
                { id: 1, student_id: 1, group_id: 1, target_role: 'all', kind: 'grades', title: 'تم رصد درجة اختبار شهر ديسمبر', body: 'حصل الطالب يوسف محمد علي على 92 / 100 — ممتاز!', is_read: 0, created_at: '2026-12-28 18:00:00' },
                { id: 2, student_id: null, group_id: null, target_role: 'all', kind: 'announcements', title: 'أهلاً بكم في منصة الأحياء والعلوم المتكاملة', body: 'فعّل الإشعارات لمتابعة الحضور والدرجات ومواعيد الامتحانات فور صدورها.', is_read: 0, created_at: '2026-12-29 10:00:00' },
            ],
        };
    }

    function emptyData(keepAdmin) {
        const owner = keepAdmin
            ? { ...keepAdmin, role: 'admin', permissions: [...ROLE_PRESETS.admin.permissions] }
            : { id: 1, full_name: 'الأستاذة نجوان', username: 'admin', email: 'admin@nagwan.edu', password: 'admin123', role: 'admin', branch_id: null, permissions: [...ROLE_PRESETS.admin.permissions], is_active: 1, totp_enabled: 0, totp_secret: 'JBSWY3DPEHPK3PXP' };
        return {
            settings: { ...(DB?.settings || DEFAULT_SETTINGS) },
            branches: [], teachers: [], rooms: [], groups: [], students: [], schedules: [],
            lectures: [], attendance: [], exams: [], grades: [], invoices: [], payments: [],
            expenses: [], payouts: [],
            users: [owner],
            notifications: [],
            security_logs: [
                { id: 1, created_at: new Date().toISOString().replace('T', ' ').slice(0, 19), username: owner.username, event_type: 'system_wipe', details: 'تم مسح وتصفير كافة البيانات التجريبية للبدء ببيانات حقيقية 100%', severity: 'warning' },
            ],
        };
    }

    function loadDB() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (raw) {
                const parsed = JSON.parse(raw);
                parsed.settings = { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) };
                if (!Array.isArray(parsed.notifications)) parsed.notifications = [];
                return parsed;
            }
        } catch {}
        const d = seedData();
        d.settings = { ...DEFAULT_SETTINGS };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(d));
        return d;
    }

    function formatWhatsAppPhone(raw) {
        let d = String(raw || '').replace(/\D+/g, '');
        if (!d) return '';
        if (d.startsWith('00')) d = d.slice(2);
        if (d.length === 11 && d.startsWith('01')) d = '2' + d;
        return d;
    }

    function openWhatsAppCode(target, phone, code, name, groupName) {
        const s = getSettings();
        const num = formatWhatsAppPhone(phone);
        const msg = target === 'parent'
            ? `السلام عليكم ولي أمر الطالب/ة ${name} 🌿\nمنصة ${s.site_name} — ${s.teacher_name}\nالمجموعة: ${groupName}\nكود الطالب الخاص بكم: ${code}\nيمكنكم استخدام هذا الكود لإنشاء حساب ولي الأمر ومتابعة الحضور والدرجات والإشعارات.`
            : `أهلاً بك يا ${name} 🌿\nمنصة ${s.site_name} — ${s.teacher_name}\nالمجموعة: ${groupName}\nكود الطالب الخاص بك: ${code}\nاحتفظ بهذا الكود لتسجيل الدخول ومشاركته مع ولي أمرك لمتابعة الحضور والدرجات.`;
        window.open(`https://wa.me/${num}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
    }

    function pushNotification({ title, body, kind = 'announcements', student_id = null, group_id = null, target_role = 'all' }) {
        if (!Array.isArray(DB.notifications)) DB.notifications = [];
        DB.notifications.unshift({
            id: nextId(DB.notifications),
            student_id, group_id, target_role, kind, title, body,
            is_read: 0,
            created_at: new Date().toISOString().replace('T', ' ').slice(0, 19),
        });
    }

    function getSettings() {
        if (!DB.settings) DB.settings = { ...DEFAULT_SETTINGS };
        return DB.settings;
    }

    function applySiteAppearance() {
        const s = getSettings();
        const preset = THEME_PRESETS[s.theme_preset] || THEME_PRESETS.biology;
        const root = document.documentElement;
        Object.entries(preset.vars).forEach(([k, v]) => root.style.setProperty(`--${k}`, v));

        const iconCls = `fas ${s.logo_icon || 'fa-dna'}`;
        const lIcon = document.getElementById('loginBrandIcon');
        const sIcon = document.getElementById('sidebarBrandIcon');
        if (lIcon) lIcon.className = iconCls;
        if (sIcon) sIcon.className = iconCls;

        const lTitle = document.getElementById('loginBrandTitle');
        const sTitle = document.getElementById('sidebarBrandTitle');
        const lSub = document.getElementById('loginBrandSubtitle');
        if (lTitle) lTitle.textContent = s.login_title || s.site_name;
        if (sTitle) sTitle.textContent = s.site_name;
        if (lSub) lSub.textContent = s.login_subtitle;

        const lv = document.getElementById('loginView');
        const bgStyle = LOGIN_BG_STYLES[s.login_bg_style] || LOGIN_BG_STYLES.gradient;
        if (lv) lv.style.background = bgStyle.css;

        const btnLbl = document.getElementById('loginBtnLabel');
        if (btnLbl) btnLbl.textContent = s.login_btn_text || 'دخول للمنصة';

        const footWrap = document.getElementById('loginFooterNoteWrap');
        const footTxt = document.getElementById('loginFooterNoteText');
        if (footWrap && footTxt) {
            if (s.login_footer_note && s.login_footer_note.trim()) {
                footTxt.textContent = s.login_footer_note;
                footWrap.classList.remove('d-none');
            } else {
                footWrap.classList.add('d-none');
            }
        }

        const regNotice = document.getElementById('regNoticeText');
        if (regNotice) regNotice.textContent = s.reg_notice_text || DEFAULT_SETTINGS.reg_notice_text;

        const tabsBar = document.getElementById('authTabsBar');
        const regPaneEl = document.getElementById('registerPane');
        const loginPaneEl = document.getElementById('loginPane');
        if (tabsBar) {
            const showReg = s.show_register_tab !== false;
            tabsBar.classList.toggle('d-none', !showReg);
            if (!showReg && regPaneEl && loginPaneEl) {
                regPaneEl.classList.add('d-none');
                loginPaneEl.classList.remove('d-none');
            }
        }

        const ppLbl = document.getElementById('regParentPhoneLabel');
        const ppInp = document.getElementById('regParentPhone');
        const isStuChecked = document.querySelector('input[name="reg_role"][value="student"]')?.checked !== false;
        const reqPP = s.require_parent_phone !== false;
        if (ppLbl) ppLbl.textContent = reqPP ? 'هاتف ولي الأمر (إجباري) *' : 'هاتف ولي الأمر (اختياري)';
        if (ppInp) ppInp.required = isStuChecked && reqPP;

        const lAnn = document.getElementById('loginAnnouncement');
        const barAnn = document.getElementById('siteAnnouncementBar');
        const txtAnn = document.getElementById('siteAnnouncementText');
        if (s.announcement && s.announcement.trim()) {
            if (lAnn) { lAnn.innerHTML = `<i class="fas fa-bullhorn me-1"></i> ${esc(s.announcement)}`; lAnn.classList.remove('d-none'); }
            if (barAnn && txtAnn) { txtAnn.textContent = s.announcement; barAnn.classList.remove('d-none'); barAnn.classList.add('d-flex'); }
        } else {
            if (lAnn) lAnn.classList.add('d-none');
            if (barAnn) { barAnn.classList.add('d-none'); barAnn.classList.remove('d-flex'); }
        }
    }

    function isSiteAdminUnlocked() {
        return sessionStorage.getItem(SITE_ADMIN_UNLOCK_KEY) === '1';
    }

    let DB = loadDB();
    let state = {
        dateFrom: '2026-12-01',
        dateTo: '2026-12-29',
        attGroupId: 1,
        attLectureId: 3,
        gradeExamId: 1,
        financeTab: 'invoices',
        financeBranchId: '',
        payoutTeacherId: 1,
        codesGroupFilter: '',
        lastGeneratedCode: null,
    };

    function generateGroupStudentCode(groupId) {
        const grp = byId(DB.groups, groupId);
        const prefix = (grp?.code_prefix || (grp ? `G${grp.id}` : 'STU')).toUpperCase().replace(/[^A-Z0-9]/g, '') || 'STU';
        const used = new Set(DB.students.map((s) => (s.serial_number || '').toUpperCase()));
        let seq = 1;
        while (used.has(`${prefix}-${String(seq).padStart(3, '0')}`)) seq++;
        return `${prefix}-${String(seq).padStart(3, '0')}`;
    }

    function saveDB() { localStorage.setItem(STORAGE_KEY, JSON.stringify(DB)); }
    function nextId(arr) { return arr.reduce((m, x) => Math.max(m, Number(x.id || 0)), 0) + 1; }
    function esc(s) { return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
    function money(v) { return Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ج.م'; }
    function todayISO() { return new Date().toISOString().slice(0, 10); }
    function byId(arr, id) { return arr.find((x) => Number(x.id) === Number(id)); }

    function getAuthSession() {
        try { return JSON.parse(localStorage.getItem(AUTH_KEY) || 'null'); } catch { return null; }
    }
    function getAuthUser() {
        const s = getAuthSession();
        if (!s) return null;
        return byId(DB.users, s.id) || null;
    }
    function setAuthUser(u) {
        if (u) localStorage.setItem(AUTH_KEY, JSON.stringify({ id: u.id }));
        else localStorage.removeItem(AUTH_KEY);
    }

    function hasPerm(perm) {
        const u = getAuthUser();
        if (!u || !u.is_active) return false;
        if (u.role === 'admin' && perm !== 'student_portal.view' && perm !== 'parent_portal.view') return true;
        return Array.isArray(u.permissions) && u.permissions.includes(perm);
    }

    function addLog(event_type, details, severity = 'info') {
        const u = getAuthUser();
        DB.security_logs.unshift({
            id: nextId(DB.security_logs),
            created_at: new Date().toISOString().replace('T', ' ').slice(0, 19),
            username: u ? u.username : 'guest',
            event_type, details, severity,
        });
        saveDB();
    }

    function showToast(type, message) {
        let stack = document.getElementById('toastStack');
        if (!stack) {
            stack = document.createElement('div');
            stack.id = 'toastStack';
            stack.className = 'toast-stack';
            document.body.appendChild(stack);
        }
        const colors = { success: 'background:#15803d;color:#fff;', danger: 'background:#dc2626;color:#fff;', warning: 'background:#d97706;color:#fff;', info: 'background:#14533c;color:#fff;' };
        const icons = { success: 'fa-circle-check', danger: 'fa-circle-xmark', warning: 'fa-triangle-exclamation', info: 'fa-circle-info' };
        const t = document.createElement('div');
        t.className = 'app-toast';
        t.setAttribute('style', colors[type] || colors.info);
        t.innerHTML = `<i class="fas ${icons[type] || icons.info}"></i><span>${esc(message)}</span>`;
        stack.appendChild(t);
        setTimeout(() => { t.style.opacity = '0'; t.style.transition = 'opacity 0.3s'; setTimeout(() => t.remove(), 320); }, 3200);
    }

    function confirmAction(message, onConfirm) {
        const el = document.getElementById('appConfirmModal');
        document.getElementById('appConfirmMessage').textContent = message;
        const okBtn = document.getElementById('appConfirmSubmitBtn');
        const newBtn = okBtn.cloneNode(true);
        okBtn.parentNode.replaceChild(newBtn, okBtn);
        newBtn.addEventListener('click', () => {
            bootstrap.Modal.getOrCreateInstance(el).hide();
            onConfirm();
        });
        bootstrap.Modal.getOrCreateInstance(el).show();
    }

    function openModal(html, size = '') {
        document.getElementById('dynamicModalDialog').className = 'modal-dialog modal-dialog-centered ' + size;
        document.getElementById('dynamicModalContent').innerHTML = html;
        bootstrap.Modal.getOrCreateInstance(document.getElementById('dynamicModal')).show();
    }
    function closeModal() {
        const inst = bootstrap.Modal.getInstance(document.getElementById('dynamicModal'));
        if (inst) inst.hide();
    }

    function openBarcode(code, label, sub) {
        document.getElementById('barcodeLabel').textContent = label || '';
        document.getElementById('barcodeSub').textContent = sub || '';
        document.getElementById('barcodeText').textContent = code || '';
        const box = document.getElementById('barcodeDisplay');
        box.innerHTML = '<svg id="genSvg"></svg>';
        if (window.JsBarcode) JsBarcode('#genSvg', code, { format: 'CODE128', width: 2, height: 64, displayValue: true, fontSize: 14 });
        bootstrap.Modal.getOrCreateInstance(document.getElementById('barcodeModal')).show();
    }

    function studentOutstanding(sid) {
        return DB.invoices
            .filter((i) => Number(i.student_id) === Number(sid) && i.status !== 'paid')
            .reduce((s, i) => s + Math.max(0, Number(i.net_amount) - Number(i.paid_amount)), 0);
    }

    function getParentLinkedStudents(user) {
        const ids = new Set(Array.isArray(user.linked_student_ids) ? user.linked_student_ids.map(Number) : []);
        if (user.phone) {
            DB.students.forEach((s) => {
                if (s.parent_phone && s.parent_phone.trim() === user.phone.trim()) ids.add(Number(s.id));
            });
        }
        return DB.students.filter((s) => ids.has(Number(s.id)));
    }

    function computeBranches(from, to) {
        const totals = { revenue: 0, expenses: 0, payouts: 0, arrears: 0, total_out: 0, net: 0 };
        const rows = DB.branches.map((b) => {
            const bid = b.id;
            const students_count = DB.students.filter((s) => s.branch_id === bid).length;
            const groups_count = DB.groups.filter((g) => g.branch_id === bid).length;
            const rooms_count = DB.rooms.filter((r) => r.branch_id === bid).length;
            const revenue = DB.payments.filter((p) => p.branch_id === bid && !p.is_void && p.paid_at >= from && p.paid_at <= to).reduce((a, p) => a + Number(p.amount), 0);
            const expenses = DB.expenses.filter((e) => e.branch_id === bid && e.expense_date >= from && e.expense_date <= to).reduce((a, e) => a + Number(e.amount), 0);
            const payouts = DB.payouts.filter((p) => p.branch_id === bid && p.paid_at >= from && p.paid_at <= to).reduce((a, p) => a + Number(p.paid_amount), 0);
            const arrears = DB.invoices.filter((i) => i.branch_id === bid && i.status !== 'paid').reduce((a, i) => a + Math.max(0, Number(i.net_amount) - Number(i.paid_amount)), 0);
            const net_profit = revenue - expenses - payouts;
            totals.revenue += revenue; totals.expenses += expenses; totals.payouts += payouts; totals.arrears += arrears;
            return { ...b, students_count, groups_count, rooms_count, revenue, expenses, payouts, arrears, net_profit };
        });
        totals.total_out = totals.expenses + totals.payouts;
        totals.net = totals.revenue - totals.total_out;
        return { rows, totals };
    }

    function initDT() {
        if (!window.jQuery || !window.jQuery.fn.DataTable) return;
        window.jQuery('#pageContainer .dt-table').each(function () {
            const $t = window.jQuery(this);
            if (window.jQuery.fn.DataTable.isDataTable(this)) return;
            $t.DataTable({
                language: {
                    sEmptyTable: 'لا توجد بيانات', sInfo: 'عرض _START_ إلى _END_ من أصل _TOTAL_ سجل',
                    sInfoEmpty: 'عرض 0 سجل', sSearch: 'بحث:', sZeroRecords: 'لا توجد نتائج مطابقة',
                    oPaginate: { sFirst: 'الأول', sLast: 'الأخير', sNext: 'التالي', sPrevious: 'السابق' },
                },
                dom: 'Bfrtip',
                buttons: [
                    { extend: 'excel', text: '<i class="fas fa-file-excel me-1"></i> Excel', className: 'btn btn-success btn-sm' },
                    { extend: 'print', text: '<i class="fas fa-print me-1"></i> طباعة', className: 'btn btn-secondary btn-sm' },
                ],
                pageLength: 15, order: [], autoWidth: false,
            });
        });
    }

    const NAV_SECTIONS = [
        { label: 'بوابتي الخاصة', items: [
            { route: 'student_portal', perm: 'student_portal.view', icon: 'fa-user-graduate', title: 'بوابة الطالب (حضوري ودرجاتي)' },
            { route: 'parent_portal', perm: 'parent_portal.view', icon: 'fa-people-roof', title: 'بوابة ولي الأمر (متابعة الأبناء)' },
        ]},
        { label: 'الرئيسية', items: [
            { route: 'dashboard', perm: 'dashboard.view', icon: 'fa-gauge-high', title: 'لوحة التحكم' },
        ]},
        { label: 'إدارة المركز', items: [
            { route: 'branches', perm: 'branches.view', icon: 'fa-building', title: 'الفروع والملخص' },
            { route: 'groups', perm: 'groups.view', icon: 'fa-users', title: 'المجموعات' },
            { route: 'students', perm: 'students.view', icon: 'fa-user-graduate', title: 'الطلاب' },
            { route: 'student_codes', perm: 'student_codes.view', icon: 'fa-id-badge', title: 'أكواد الطلاب حسب المجموعة' },
            { route: 'teachers', perm: 'teachers.view', icon: 'fa-chalkboard-user', title: 'المدرسون' },
            { route: 'rooms', perm: 'rooms.view', icon: 'fa-door-open', title: 'القاعات' },
            { route: 'schedule', perm: 'schedule.view', icon: 'fa-calendar-week', title: 'الجدول الأسبوعي' },
        ]},
        { label: 'الحضور والامتحانات', items: [
            { route: 'attendance', perm: 'attendance.view', icon: 'fa-clipboard-check', title: 'تسجيل الحضور' },
            { route: 'exams', perm: 'exams.view', icon: 'fa-file-lines', title: 'الامتحانات' },
            { route: 'grades', perm: 'grades.view', icon: 'fa-star', title: 'الدرجات' },
        ]},
        { label: 'المالية والمستحقات', items: [
            { route: 'finance', perm: 'finance.view', icon: 'fa-coins', title: 'المالية والتحصيل' },
            { route: 'payouts', perm: 'payouts.view', icon: 'fa-hand-holding-dollar', title: 'مستحقات المدرسين' },
        ]},
        { label: 'التقارير والإدارة', items: [
            { route: 'reports', perm: 'reports.view', icon: 'fa-chart-column', title: 'التقارير والإحصائيات' },
            { route: 'users', perm: 'users.view', icon: 'fa-user-shield', title: 'المستخدمون والصلاحيات' },
            { route: 'security_logs', perm: 'security_logs.view', icon: 'fa-shield-halved', title: 'سجل الحماية' },
        ]},
        { label: 'الحساب والتحكم', items: [
            { route: 'site_admin', perm: 'admin_only', icon: 'fa-sliders', title: 'إدارة الموقع بالكامل' },
            { route: 'security_2fa', perm: null, icon: 'fa-qrcode', title: 'المصادقة الثنائية' },
        ]},
    ];

    const TITLES = {
        student_portal: 'بوابة الطالب — الحضور والدرجات والجدول',
        parent_portal: 'بوابة ولي الأمر — متابعة الأبناء',
        dashboard: 'لوحة التحكم الرئيسية',
        branches: 'إدارة الفروع والملخص المالي',
        groups: 'إدارة المجموعات',
        students: 'إدارة الطلاب',
        student_codes: 'توليد وإدارة أكواد الطلاب حسب المجموعة',
        teachers: 'إدارة المدرسين',
        rooms: 'إدارة القاعات',
        schedule: 'الجدول الأسبوعي',
        attendance: 'تسجيل الحضور والباركود',
        exams: 'إدارة الامتحانات',
        grades: 'رصد الدرجات والباركود',
        finance: 'المالية والتحصيل والمصروفات',
        payouts: 'مستحقات المدرسين',
        reports: 'التقارير والإحصائيات',
        users: 'المستخدمون ومصفوفة الصلاحيات',
        security_logs: 'سجل الحماية والتدقيق',
        site_admin: 'إدارة الموقع بالكامل',
        security_2fa: 'المصادقة الثنائية (2FA)',
    };

    function buildSidebar(activeRoute) {
        const nav = document.getElementById('sidebarNav');
        const curUser = getAuthUser();
        let html = '';
        NAV_SECTIONS.forEach((sec) => {
            const visible = sec.items.filter((it) => {
                if (it.perm === 'admin_only') return curUser?.role === 'admin';
                return !it.perm || hasPerm(it.perm);
            });
            if (!visible.length) return;
            html += `<div class="nav-section-label">${sec.label}</div>`;
            visible.forEach((it) => {
                html += `<a href="#${it.route}" data-route="${it.route}" class="nav-link ${it.route === activeRoute ? 'active' : ''}"><i class="fas ${it.icon}"></i><span>${it.title}</span></a>`;
            });
        });
        nav.innerHTML = html;
        nav.querySelectorAll('.nav-link').forEach((a) => a.addEventListener('click', () => {
            document.getElementById('appSidebar').classList.remove('open');
            document.getElementById('sidebarBackdrop').classList.remove('show');
            document.body.style.overflow = '';
        }));
    }

    function firstAllowedRoute(user) {
        const pref = ROLE_PRESETS[user.role]?.defaultRoute;
        if (pref && (pref === 'security_2fa' || hasPerm(pref + '.view'))) return pref;
        for (const sec of NAV_SECTIONS) {
            for (const it of sec.items) {
                if (!it.perm || hasPerm(it.perm)) return it.route;
            }
        }
        return 'security_2fa';
    }

    function populateRegisterGroups() {
        const sel = document.getElementById('regGroupSelect');
        if (!sel) return;
        const prev = sel.value;
        sel.innerHTML = `<option value="">-- اختر مجموعتك الدراسية --</option>` + DB.groups.map((g) => {
            const br = byId(DB.branches, g.branch_id);
            return `<option value="${g.id}">${esc(g.name)}${br ? ` (${esc(br.name)})` : ''}</option>`;
        }).join('');
        if (prev && DB.groups.some((g) => String(g.id) === String(prev))) sel.value = prev;
    }

    function render() {
        applySiteAppearance();
        const user = getAuthUser();
        const loginView = document.getElementById('loginView');
        const appShell = document.getElementById('appShell');
        if (!user) {
            populateRegisterGroups();
            loginView.classList.remove('d-none');
            appShell.classList.add('d-none');
            return;
        }
        loginView.classList.add('d-none');
        appShell.classList.remove('d-none');

        let route = (location.hash || '').replace('#', '').split('?')[0];
        const routeAllowed = route === 'security_2fa'
            || (route === 'site_admin' && user.role === 'admin')
            || (TITLES[route] && hasPerm(route + '.view'));
        if (!TITLES[route] || !routeAllowed) {
            route = firstAllowedRoute(user);
            if (location.hash !== '#' + route) history.replaceState(null, '', '#' + route);
        }

        const st = getSettings();
        document.getElementById('topbarTitle').textContent = TITLES[route];
        document.title = `${TITLES[route]} - ${st.site_name} | ${st.teacher_name}`;
        document.getElementById('sidebarUserName').textContent = user.full_name;
        document.getElementById('roleBadgeText').textContent = ROLE_PRESETS[user.role]?.badge || user.role;

        // أدوات المسؤول فقط (النسخ الاحتياطي + مسح كافة البيانات)
        const isAdmin = user.role === 'admin';
        document.getElementById('adminBackupBar').classList.toggle('d-none', !isAdmin);
        document.getElementById('btnOpenWipeModal').classList.toggle('d-none', !isAdmin);

        const d = new Date();
        document.getElementById('topbarDate').textContent = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
        const chip = document.getElementById('chip2fa');
        chip.className = 'topbar-chip ' + (user.totp_enabled ? 'chip-2fa-on' : 'chip-2fa-off');
        document.getElementById('chip2faText').textContent = user.totp_enabled ? '2FA مفعّل' : 'تفعيل 2FA';

        buildSidebar(route);

        const container = document.getElementById('pageContainer');
        const views = {
            student_portal: renderStudentPortal,
            parent_portal: renderParentPortal,
            dashboard: renderDashboard,
            branches: renderBranches,
            groups: renderGroups,
            students: renderStudents,
            student_codes: renderStudentCodes,
            teachers: renderTeachers,
            rooms: renderRooms,
            schedule: renderSchedule,
            attendance: renderAttendance,
            exams: renderExams,
            grades: renderGrades,
            finance: renderFinance,
            payouts: renderPayouts,
            reports: renderReports,
            users: renderUsers,
            security_logs: renderSecurityLogs,
            site_admin: renderSiteAdmin,
            security_2fa: render2FA,
        };
        container.innerHTML = views[route]();
        bindPageEvents(route);
        initDT();
    }

    // ==================== STUDENT & PARENT PORTALS ====================
    function renderStudentCardDetail(s) {
        const grp = byId(DB.groups, s.group_id);
        const br = byId(DB.branches, s.branch_id);
        const attRows = DB.attendance.filter((a) => a.student_id === s.id).map((a) => {
            const lec = byId(DB.lectures, a.lecture_id);
            return { ...a, title: lec?.title || 'محاضرة', date: lec?.lecture_date || '-' };
        }).reverse();
        const present = attRows.filter((a) => a.status === 'present' || a.status === 'compensatory').length;
        const absent = attRows.filter((a) => a.status === 'absent').length;
        const excused = attRows.filter((a) => a.status === 'excused').length;

        const gradeRows = DB.grades.filter((g) => g.student_id === s.id).map((g) => {
            const ex = byId(DB.exams, g.exam_id);
            return { ...g, exam_name: ex?.name || 'امتحان', max: ex?.max_grade || 100, pass: ex?.pass_grade || 50, date: ex?.exam_date || '-' };
        });
        const invRows = DB.invoices.filter((i) => i.student_id === s.id);
        const bal = studentOutstanding(s.id);
        const schedRows = DB.schedules.filter((sc) => sc.group_id === s.group_id);

        return `
        <div class="card mb-4">
            <div class="card-body">
                <div class="d-flex justify-content-between align-items-center flex-wrap gap-3 pb-3 mb-3 border-bottom">
                    <div class="d-flex align-items-center gap-3">
                        <div class="avatar-placeholder" style="width:60px;height:60px;font-size:1.4rem">${esc(s.name[0])}</div>
                        <div>
                            <h5 class="fw-bold mb-1">${esc(s.name)}</h5>
                            <span class="badge badge-soft-navy">${esc(s.serial_number)}</span>
                            <span class="badge badge-soft-primary ms-1">${esc(grp?.name || 'بدون مجموعة')}</span>
                            <span class="badge badge-soft-success ms-1">${esc(br?.name || '')}</span>
                        </div>
                    </div>
                    <div class="d-flex gap-2 align-items-center">
                        <button type="button" class="btn btn-sm btn-outline-primary" data-bc-code="${esc(s.serial_number)}" data-bc-label="${esc(s.name)}" data-bc-sub="${esc(grp?.name || '')}">
                            <i class="fas fa-barcode me-1"></i> عرض الباركود
                        </button>
                        <span class="badge ${bal > 0 ? 'badge-soft-danger' : 'badge-soft-success'} px-3 py-2">
                            ${bal > 0 ? 'متبقي: ' + money(bal) : 'خالص السداد ✓'}
                        </span>
                    </div>
                </div>

                ${absent >= MAX_ABSENCES ? `<div class="alert alert-danger small py-2 mb-3"><i class="fas fa-triangle-exclamation me-1"></i> تنبيه: وصل عدد الغيابات إلى <strong>${absent}</strong> (الحد الأقصى المسموح ${MAX_ABSENCES}). يرجى التواصل مع إدارة المنصة.</div>` : ''}

                <div class="row g-3 mb-4">
                    <div class="col-6 col-md-3"><div class="p-3 rounded-3 text-center" style="background:var(--success-soft)"><div class="fw-bold fs-4 text-success">${present}</div><small class="text-muted">مرات الحضور</small></div></div>
                    <div class="col-6 col-md-3"><div class="p-3 rounded-3 text-center" style="background:var(--danger-soft)"><div class="fw-bold fs-4 text-danger">${absent}</div><small class="text-muted">مرات الغياب</small></div></div>
                    <div class="col-6 col-md-3"><div class="p-3 rounded-3 text-center" style="background:var(--warning-soft)"><div class="fw-bold fs-4 text-warning">${excused}</div><small class="text-muted">غياب بعذر</small></div></div>
                    <div class="col-6 col-md-3"><div class="p-3 rounded-3 text-center" style="background:var(--info-soft)"><div class="fw-bold fs-4" style="color:var(--navy-700)">${gradeRows.length}</div><small class="text-muted">امتحانات مُقيّمة</small></div></div>
                </div>

                <div class="row g-3">
                    <div class="col-lg-6">
                        <h6 class="fw-bold mb-2"><i class="fas fa-star me-1 text-warning"></i> سجل درجات الامتحانات</h6>
                        <div class="table-responsive"><table class="table table-sm">
                            <thead><tr><th>الامتحان</th><th>التاريخ</th><th>الدرجة</th><th>النتيجة</th></tr></thead>
                            <tbody>${gradeRows.map((g) => `<tr><td class="fw-bold">${esc(g.exam_name)}</td><td class="small text-muted">${esc(g.date)}</td><td><strong>${g.grade}</strong> / ${g.max} (${Math.round((g.grade / g.max) * 100)}%)</td><td><span class="badge ${g.grade >= g.pass ? 'badge-soft-success' : 'badge-soft-danger'}">${g.grade >= g.pass ? 'ناجح' : 'راسب'}</span></td></tr>`).join('') || '<tr><td colspan="4" class="text-center text-muted py-3">لا توجد درجات مسجلة بعد</td></tr>'}</tbody>
                        </table></div>
                    </div>
                    <div class="col-lg-6">
                        <h6 class="fw-bold mb-2"><i class="fas fa-clipboard-check me-1 text-success"></i> سجل الحضور والغياب</h6>
                        <div class="table-responsive"><table class="table table-sm">
                            <thead><tr><th>المحاضرة</th><th>التاريخ</th><th>الحالة</th></tr></thead>
                            <tbody>${attRows.map((a) => `<tr><td>${esc(a.title)}</td><td class="small text-muted">${esc(a.date)}</td><td><span class="badge ${a.status === 'present' ? 'badge-soft-success' : a.status === 'excused' ? 'badge-soft-warning' : a.status === 'compensatory' ? 'badge-soft-primary' : 'badge-soft-danger'}">${a.status === 'present' ? 'حاضر' : a.status === 'excused' ? 'معذور' : a.status === 'compensatory' ? 'تعويضي' : 'غائب'}</span></td></tr>`).join('') || '<tr><td colspan="3" class="text-center text-muted py-3">لا توجد سجلات حضور بعد</td></tr>'}</tbody>
                        </table></div>
                    </div>
                    <div class="col-lg-6">
                        <h6 class="fw-bold mb-2"><i class="fas fa-calendar-week me-1 text-primary"></i> مواعيد الحصص الأسبوعية</h6>
                        <div class="d-flex flex-wrap gap-2">${schedRows.map((sc) => `<span class="badge badge-soft-primary py-2 px-3">${DAYS_AR[sc.day_of_week]} · ${sc.start_time} - ${sc.end_time}</span>`).join('') || '<span class="text-muted small">لم تُجدول حصص بعد</span>'}</div>
                    </div>
                    <div class="col-lg-6">
                        <h6 class="fw-bold mb-2"><i class="fas fa-coins me-1 text-success"></i> الفواتير والاشتراكات</h6>
                        <div class="table-responsive"><table class="table table-sm">
                            <thead><tr><th>الفاتورة</th><th>الفترة</th><th>المدفوع / الصافي</th><th>الحالة</th></tr></thead>
                            <tbody>${invRows.map((i) => `<tr><td><code>${esc(i.invoice_number)}</code></td><td>${esc(i.billing_period)}</td><td>${money(i.paid_amount)} / ${money(i.net_amount)}</td><td><span class="badge ${i.status === 'paid' ? 'badge-soft-success' : i.status === 'partial' ? 'badge-soft-warning' : 'badge-soft-danger'}">${i.status === 'paid' ? 'مسددة' : i.status === 'partial' ? 'جزئية' : 'غير مسددة'}</span></td></tr>`).join('') || '<tr><td colspan="4" class="text-center text-muted py-2">لا توجد فواتير</td></tr>'}</tbody>
                        </table></div>
                    </div>
                </div>
            </div>
        </div>`;
    }

    function renderPortalNotifPanel(mode, studentIds, groupIds) {
        const u = getAuthUser();
        const enabled = !!u.notifications_enabled;
        const prefs = { attendance: true, grades: true, finance: true, announcements: true, ...(u.notification_prefs || {}) };
        const list = enabled
            ? (DB.notifications || []).filter((n) => {
                if (n.target_role !== 'all' && n.target_role !== mode) return false;
                if (!prefs[n.kind]) return false;
                if (n.student_id != null && !studentIds.includes(Number(n.student_id))) return false;
                if (n.student_id == null && n.group_id != null && !groupIds.includes(Number(n.group_id))) return false;
                return true;
            }).slice(0, 8)
            : [];
        const unread = list.filter((n) => !n.is_read).length;
        return `
        <div class="card mb-4 border-success-subtle">
            <div class="card-header bg-white d-flex flex-wrap align-items-center justify-content-between gap-2">
                <div class="d-flex align-items-center gap-2">
                    <i class="fas fa-bell ${enabled ? 'text-success' : 'text-muted'} fs-5"></i>
                    <div>
                        <div class="fw-bold">مركز الإشعارات والتنبيهات الفورية ${unread ? `<span class="badge bg-danger ms-1">${unread}</span>` : ''}</div>
                        <small class="text-muted">${enabled ? 'الإشعارات مفعّلة — تصلك تنبيهات الحضور والدرجات والإعلانات تلقائياً.' : 'فعّل الإشعارات الآن لتصلك تنبيهات فورية بكل تحديث.'}</small>
                    </div>
                </div>
                ${unread ? '<button type="button" class="btn btn-sm btn-outline-secondary" id="btnSpaNotifMarkRead"><i class="fas fa-check-double me-1"></i> تحديد الكل كمقروء</button>' : ''}
            </div>
            <div class="card-body">
                <form id="spaPortalNotifForm" class="p-3 rounded-3 mb-3" style="background:var(--bg-subtle)">
                    <div class="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-2">
                        <div class="form-check form-switch m-0">
                            <input class="form-check-input" type="checkbox" id="spaSwNotifOn" name="notifications_enabled" value="1" ${enabled ? 'checked' : ''}>
                            <label class="form-check-label fw-bold" for="spaSwNotifOn">تفعيل إشعارات ${mode === 'student' ? 'الطالب' : 'ولي الأمر'} الفورية</label>
                        </div>
                        <button type="submit" class="btn btn-sm btn-success fw-bold"><i class="fas fa-bell-concierge me-1"></i> حفظ وتفعيل الإشعارات</button>
                    </div>
                    <div class="d-flex flex-wrap gap-3 small">
                        <label class="form-check-label"><input type="checkbox" class="form-check-input me-1" name="pref_attendance" value="1" ${prefs.attendance ? 'checked' : ''}> الحضور والغياب</label>
                        <label class="form-check-label"><input type="checkbox" class="form-check-input me-1" name="pref_grades" value="1" ${prefs.grades ? 'checked' : ''}> درجات الامتحانات</label>
                        <label class="form-check-label"><input type="checkbox" class="form-check-input me-1" name="pref_finance" value="1" ${prefs.finance ? 'checked' : ''}> الفواتير والاشتراكات</label>
                        <label class="form-check-label"><input type="checkbox" class="form-check-input me-1" name="pref_announcements" value="1" ${prefs.announcements ? 'checked' : ''}> الإعلانات والتنبيهات العامة</label>
                    </div>
                </form>
                ${enabled ? (list.length ? `<div class="list-group list-group-flush">${list.map((n) => `
                    <div class="list-group-item px-2 py-2 d-flex justify-content-between align-items-start gap-2 ${!n.is_read ? 'bg-success-subtle bg-opacity-25 rounded-2' : ''}">
                        <div class="d-flex gap-2 align-items-start">
                            <span class="badge ${n.kind === 'grades' ? 'bg-success' : n.kind === 'attendance' ? 'bg-warning text-dark' : n.kind === 'finance' ? 'bg-primary' : 'bg-info text-dark'} mt-1">
                                <i class="fas ${n.kind === 'grades' ? 'fa-star' : n.kind === 'attendance' ? 'fa-clipboard-check' : n.kind === 'finance' ? 'fa-coins' : 'fa-bullhorn'}"></i>
                            </span>
                            <div>
                                <div class="fw-bold small">${esc(n.title)} ${!n.is_read ? '<span class="badge bg-danger ms-1" style="font-size:0.65rem">جديد</span>' : ''}</div>
                                <div class="small text-muted">${esc(n.body)}</div>
                            </div>
                        </div>
                        <small class="text-muted flex-shrink-0" style="font-size:0.72rem">${esc(n.created_at)}</small>
                    </div>`).join('')}</div>` : '<div class="text-center text-muted small py-2">لا توجد إشعارات جديدة حالياً.</div>')
                : `<div class="text-center text-muted small py-2">الإشعارات متوقفة حالياً — فعّل المفتاح بالأعلى واضغط «حفظ وتفعيل الإشعارات».</div>`}
            </div>
        </div>`;
    }

    function renderStudentPortal() {
        const u = getAuthUser();
        const s = byId(DB.students, u.student_id) || DB.students.find((x) => x.serial_number.toUpperCase() === (u.username || '').toUpperCase());
        if (!s) return `<div class="alert alert-warning">حسابك غير مربوط بملف طالب بعد. تواصل مع السكرتارية لربط الكود الخاص بك.</div>`;
        return `
        <div class="page-head"><div><h5>أهلاً بك يا ${esc(s.name)} 🌿</h5><small>بوابة الطالب في منصة ${esc(getSettings().site_name)} — ${esc(getSettings().teacher_name)}</small></div></div>
        ${renderPortalNotifPanel('student', [Number(s.id)], s.group_id ? [Number(s.group_id)] : [])}
        ${renderStudentCardDetail(s)}`;
    }

    function renderParentPortal() {
        const u = getAuthUser();
        const children = getParentLinkedStudents(u);
        const sids = children.map((c) => Number(c.id));
        const gids = Array.from(new Set(children.map((c) => Number(c.group_id)).filter(Boolean)));
        return `
        <div class="page-head">
            <div><h5>أهلاً بك يا ${esc(u.full_name)}</h5><small>بوابة متابعة ولي الأمر — مربوطة تلقائياً بحضور ودرجات وفواتير وإشعارات الأبناء (${children.length} ابن/ابنة)</small></div>
            <button type="button" class="btn btn-primary btn-sm" id="btnParentLinkChild"><i class="fas fa-link me-1"></i> ربط طالب إضافي بكود</button>
        </div>
        ${renderPortalNotifPanel('parent', sids, gids)}
        ${children.length ? children.map((s) => renderStudentCardDetail(s)).join('') : '<div class="alert alert-info">لا يوجد طلاب مربوطون بحسابك بعد — اضغط «ربط طالب إضافي بكود» وأدخل كود الطالب (مثل G1-001).</div>'}`;
    }

    // ==================== CORE MANAGEMENT VIEWS ====================
    function renderDashboard() {
        const { totals } = computeBranches(state.dateFrom, state.dateTo);
        const recentPay = DB.payments.filter((p) => !p.is_void).slice(-6).reverse();
        const recentLec = DB.lectures.slice(-5).reverse();
        return `
        <div class="page-head">
            <div><h5>مرحباً، ${esc(getAuthUser().full_name)}</h5><small>نظرة شاملة فورية على منصة الأحياء والعلوم المتكاملة</small></div>
            <div class="d-flex gap-2">
                ${hasPerm('attendance.view') ? '<a href="#attendance" class="btn btn-primary"><i class="fas fa-barcode me-1"></i> تسجيل الحضور</a>' : ''}
                ${hasPerm('students.view') ? '<a href="#students" class="btn btn-accent"><i class="fas fa-user-graduate me-1"></i> الطلاب</a>' : ''}
            </div>
        </div>
        <div class="row g-3 mb-4 anim-stagger">
            <div class="col-6 col-lg-3"><div class="card stat-card"><div class="card-body d-flex align-items-center gap-3 p-3">
                <div class="stat-icon" style="background:var(--info-soft);color:var(--navy-700)"><i class="fas fa-user-graduate"></i></div>
                <div><div class="stat-value">${DB.students.length}</div><div class="stat-label">إجمالي الطلاب</div></div>
            </div></div></div>
            <div class="col-6 col-lg-3"><div class="card stat-card"><div class="card-body d-flex align-items-center gap-3 p-3">
                <div class="stat-icon" style="background:var(--accent-soft);color:var(--accent-dark)"><i class="fas fa-users"></i></div>
                <div><div class="stat-value">${DB.groups.length}</div><div class="stat-label">المجموعات النشطة</div></div>
            </div></div></div>
            ${hasPerm('finance.view') ? `
            <div class="col-6 col-lg-3"><div class="card stat-card"><div class="card-body d-flex align-items-center gap-3 p-3">
                <div class="stat-icon" style="background:var(--success-soft);color:var(--success)"><i class="fas fa-coins"></i></div>
                <div><div class="stat-value" style="font-size:1.2rem">${money(totals.revenue)}</div><div class="stat-label">تحصيل الفترة</div></div>
            </div></div></div>
            <div class="col-6 col-lg-3"><div class="card stat-card"><div class="card-body d-flex align-items-center gap-3 p-3">
                <div class="stat-icon" style="background:var(--danger-soft);color:var(--danger)"><i class="fas fa-clock"></i></div>
                <div><div class="stat-value" style="font-size:1.2rem">${money(totals.arrears)}</div><div class="stat-label">متأخرات التحصيل</div></div>
            </div></div></div>` : `
            <div class="col-6 col-lg-3"><div class="card stat-card"><div class="card-body d-flex align-items-center gap-3 p-3">
                <div class="stat-icon" style="background:var(--success-soft);color:var(--success)"><i class="fas fa-file-lines"></i></div>
                <div><div class="stat-value">${DB.exams.length}</div><div class="stat-label">الامتحانات</div></div>
            </div></div></div>
            <div class="col-6 col-lg-3"><div class="card stat-card"><div class="card-body d-flex align-items-center gap-3 p-3">
                <div class="stat-icon" style="background:var(--warning-soft);color:var(--warning)"><i class="fas fa-calendar-check"></i></div>
                <div><div class="stat-value">${DB.lectures.length}</div><div class="stat-label">المحاضرات</div></div>
            </div></div></div>`}
        </div>
        <div class="row g-3">
            ${hasPerm('finance.view') ? `<div class="col-lg-7"><div class="card h-100">
                <div class="card-header d-flex justify-content-between align-items-center"><span><i class="fas fa-receipt me-2" style="color:var(--accent-dark)"></i>آخر إيصالات التحصيل</span><a href="#finance" class="btn btn-sm btn-outline-primary">عرض الكل</a></div>
                <div class="card-body p-0"><div class="table-responsive"><table class="table">
                    <thead><tr><th>الإيصال</th><th>الطالب</th><th>الفرع</th><th>المبلغ</th><th>التاريخ</th></tr></thead>
                    <tbody>${recentPay.map((p) => `<tr><td><code>${esc(p.receipt_number)}</code></td><td class="fw-bold">${esc(byId(DB.students, p.student_id)?.name || '-')}</td><td class="small text-muted">${esc(byId(DB.branches, p.branch_id)?.name || '-')}</td><td class="text-success fw-bold">${money(p.amount)}</td><td class="small text-muted">${esc(p.paid_at)}</td></tr>`).join('') || '<tr><td colspan="5" class="text-center text-muted py-3">لا توجد مدفوعات</td></tr>'}</tbody>
                </table></div></div>
            </div></div>` : ''}
            <div class="${hasPerm('finance.view') ? 'col-lg-5' : 'col-12'}"><div class="card h-100">
                <div class="card-header d-flex justify-content-between align-items-center"><span><i class="fas fa-clipboard-check me-2" style="color:var(--accent-dark)"></i>آخر جلسات الحضور</span>${hasPerm('attendance.view') ? '<a href="#attendance" class="btn btn-sm btn-outline-primary">فتح الحضور</a>' : ''}</div>
                <div class="list-group list-group-flush">${recentLec.map((l) => {
                    const cnt = DB.attendance.filter((a) => a.lecture_id === l.id && (a.status === 'present' || a.status === 'compensatory')).length;
                    return `<a href="#attendance" class="list-group-item list-group-item-action d-flex justify-content-between align-items-center py-3"><div><div class="fw-bold small">${esc(l.title)}</div><small class="text-muted">${esc(byId(DB.groups, l.group_id)?.name || '')} · ${esc(l.lecture_date)}</small></div><span class="badge badge-soft-success">${cnt} حاضر</span></a>`;
                }).join('') || '<div class="p-4 text-center text-muted small">لا توجد جلسات حضور بعد</div>'}</div>
            </div></div>
        </div>`;
    }

    function renderBranches() {
        const { rows, totals } = computeBranches(state.dateFrom, state.dateTo);
        return `
        <div class="page-head">
            <div><h5>إدارة الفروع والملخص الشامل</h5><small>${rows.length} فرع مسجل</small></div>
            ${hasPerm('branches.create') ? '<button type="button" class="btn btn-primary" id="btnAddBranch"><i class="fas fa-plus me-1"></i> فرع جديد</button>' : ''}
        </div>
        <div class="card mb-3 no-print"><div class="card-body py-3">
            <form id="branchFilterForm" class="row g-2 align-items-end">
                <div class="col-sm-4 col-md-3"><label class="form-label">من تاريخ</label><input type="date" id="bfFrom" class="form-control" value="${esc(state.dateFrom)}"></div>
                <div class="col-sm-4 col-md-3"><label class="form-label">إلى تاريخ</label><input type="date" id="bfTo" class="form-control" value="${esc(state.dateTo)}"></div>
                <div class="col-sm-4 col-md-3 d-flex gap-2">
                    <button type="submit" class="btn btn-primary flex-fill"><i class="fas fa-filter me-1"></i> تحديث الملخص</button>
                    <button type="button" class="btn btn-outline-secondary" onclick="window.print()"><i class="fas fa-print"></i></button>
                </div>
            </form>
        </div></div>
        <div class="row g-3 mb-4 anim-stagger">
            <div class="col-6 col-lg-3"><div class="card stat-card"><div class="card-body d-flex align-items-center gap-3 p-3">
                <div class="stat-icon" style="background:var(--success-soft);color:var(--success)"><i class="fas fa-arrow-trend-up"></i></div>
                <div><div class="stat-value" style="font-size:1.2rem">${money(totals.revenue)}</div><div class="stat-label">إجمالي التحصيل</div></div>
            </div></div></div>
            <div class="col-6 col-lg-3"><div class="card stat-card"><div class="card-body d-flex align-items-center gap-3 p-3">
                <div class="stat-icon" style="background:var(--danger-soft);color:var(--danger)"><i class="fas fa-arrow-trend-down"></i></div>
                <div><div class="stat-value" style="font-size:1.2rem">${money(totals.total_out)}</div><div class="stat-label">المصروفات والمستحقات</div></div>
            </div></div></div>
            <div class="col-6 col-lg-3"><div class="card stat-card"><div class="card-body d-flex align-items-center gap-3 p-3">
                <div class="stat-icon" style="background:var(--info-soft);color:var(--navy-700)"><i class="fas fa-scale-balanced"></i></div>
                <div><div class="stat-value" style="font-size:1.2rem">${money(totals.net)}</div><div class="stat-label">صافي الربح الكلي</div></div>
            </div></div></div>
            <div class="col-6 col-lg-3"><div class="card stat-card"><div class="card-body d-flex align-items-center gap-3 p-3">
                <div class="stat-icon" style="background:var(--warning-soft);color:var(--warning)"><i class="fas fa-clock"></i></div>
                <div><div class="stat-value" style="font-size:1.2rem">${money(totals.arrears)}</div><div class="stat-label">متأخرات التحصيل</div></div>
            </div></div></div>
        </div>
        <div class="card mb-4">
            <div class="card-header"><i class="fas fa-chart-pie me-2" style="color:var(--accent-dark)"></i>الملخص المالي والتشغيلي لكل فرع</div>
            <div class="card-body p-0"><div class="table-responsive"><table class="table">
                <thead><tr><th>الفرع</th><th>الطلاب</th><th>المجموعات</th><th>القاعات</th><th>الإيرادات</th><th>المصروفات</th><th>مستحقات المدرسين</th><th>المتأخرات</th><th>صافي الربح</th></tr></thead>
                <tbody>${rows.map((b) => `<tr>
                    <td><strong>${esc(b.name)}</strong></td>
                    <td><span class="badge badge-soft-primary">${b.students_count}</span></td>
                    <td>${b.groups_count}</td><td>${b.rooms_count}</td>
                    <td class="text-success fw-bold">${money(b.revenue)}</td>
                    <td class="text-danger">${money(b.expenses)}</td>
                    <td class="text-warning fw-semibold">${money(b.payouts)}</td>
                    <td class="text-muted">${money(b.arrears)}</td>
                    <td><span class="badge ${b.net_profit >= 0 ? 'badge-soft-success' : 'badge-soft-danger'}">${money(b.net_profit)}</span></td>
                </tr>`).join('') || '<tr><td colspan="9" class="text-center text-muted py-4">لا توجد فروع مسجلة بعد — اضغط «فرع جديد» للبدء</td></tr>'}</tbody>
            </table></div></div>
        </div>
        <div class="row g-3 anim-stagger">${rows.map((b) => `
            <div class="col-md-6 col-lg-4"><div class="card group-card h-100"><div class="card-body d-flex flex-column">
                <div class="d-flex justify-content-between align-items-start gap-2 mb-3">
                    <div class="d-flex align-items-center gap-2 flex-1-min0">
                        <div class="stat-icon" style="background:linear-gradient(135deg,var(--navy-900),var(--navy-700));color:var(--accent)"><i class="fas fa-building"></i></div>
                        <div class="flex-1-min0"><h6 class="fw-bold mb-0 text-truncate">${esc(b.name)}</h6><small class="text-muted text-truncate d-block">${esc(b.address || 'بدون عنوان')}</small></div>
                    </div>
                    <span class="badge flex-shrink-0 ${b.is_active ? 'badge-soft-success' : 'badge-soft-danger'}">${b.is_active ? 'نشط' : 'متوقف'}</span>
                </div>
                <div class="small text-muted mb-3">
                    <div><i class="fas fa-user-tie me-1"></i> المدير: ${esc(b.manager_name || '-')}</div>
                    <div><i class="fas fa-phone me-1"></i> الهاتف: ${esc(b.phone || '-')}</div>
                </div>
                <div class="row g-2 text-center p-2 rounded-3 mb-3" style="background:var(--bg-subtle)">
                    <div class="col-4"><div class="fw-bold text-primary">${b.students_count}</div><small class="text-muted" style="font-size:0.72rem">طالب</small></div>
                    <div class="col-4"><div class="fw-bold text-success">${b.groups_count}</div><small class="text-muted" style="font-size:0.72rem">مجموعة</small></div>
                    <div class="col-4"><div class="fw-bold text-warning">${b.rooms_count}</div><small class="text-muted" style="font-size:0.72rem">قاعة</small></div>
                </div>
                <div class="d-flex gap-2 mt-auto no-print">
                    ${hasPerm('finance.view') ? `<button type="button" class="btn btn-sm btn-outline-primary flex-fill" data-open-branch-finance="${b.id}"><i class="fas fa-coins me-1"></i> المالية</button>` : ''}
                    ${hasPerm('branches.edit') ? `<button type="button" class="btn btn-sm btn-outline-warning flex-fill" data-edit-branch="${b.id}"><i class="fas fa-pen me-1"></i> تعديل</button>` : ''}
                    ${hasPerm('branches.delete') ? `<button type="button" class="btn btn-sm btn-outline-danger" data-del-branch="${b.id}"><i class="fas fa-trash"></i></button>` : ''}
                </div>
            </div></div></div>`).join('')}</div>`;
    }

    function renderGroups() {
        return `
        <div class="page-head"><div><h5>إدارة المجموعات الدراسية</h5><small>${DB.groups.length} مجموعة مسجلة</small></div>
            ${hasPerm('groups.create') ? '<button type="button" class="btn btn-primary" id="btnAddGroup"><i class="fas fa-plus me-1"></i> مجموعة جديدة</button>' : ''}
        </div>
        <div class="row g-3 anim-stagger">${DB.groups.map((g) => {
            const cnt = DB.students.filter((s) => s.group_id === g.id).length;
            return `<div class="col-md-6 col-lg-4"><div class="card group-card h-100"><div class="card-body d-flex flex-column">
                <div class="d-flex justify-content-between align-items-start gap-2 mb-2">
                    <div class="flex-1-min0"><h6 class="fw-bold mb-1 text-truncate">${esc(g.name)}</h6><small class="text-muted">${esc(g.description || '')}</small></div>
                    <span class="badge badge-soft-primary">${cnt} طالب</span>
                </div>
                <div class="small text-muted mb-3">
                    <div><i class="fas fa-building me-1"></i> ${esc(byId(DB.branches, g.branch_id)?.name || '-')}</div>
                    <div><i class="fas fa-chalkboard-user me-1"></i> ${esc(byId(DB.teachers, g.teacher_id)?.name || '-')}</div>
                    <div><i class="fas fa-door-open me-1"></i> ${esc(byId(DB.rooms, g.room_id)?.name || '-')}</div>
                    <div><i class="fas fa-tag me-1"></i> ${money(g.default_fee)} (${g.billing_type === 'monthly' ? 'شهري' : 'بالحصة'})</div>
                </div>
                <div class="d-flex gap-2 mt-auto">
                    ${hasPerm('attendance.view') ? `<button type="button" class="btn btn-sm btn-outline-primary flex-fill" data-open-group-att="${g.id}"><i class="fas fa-clipboard-check me-1"></i> الحضور</button>` : ''}
                    ${hasPerm('groups.edit') ? `<button type="button" class="btn btn-sm btn-outline-warning flex-fill" data-edit-group="${g.id}"><i class="fas fa-pen me-1"></i> تعديل</button>` : ''}
                    ${hasPerm('groups.delete') ? `<button type="button" class="btn btn-sm btn-outline-danger" data-del-group="${g.id}"><i class="fas fa-trash"></i></button>` : ''}
                </div>
            </div></div></div>`;
        }).join('') || '<div class="col-12"><div class="alert alert-info">لا توجد مجموعات مسجلة بعد.</div></div>'}</div>`;
    }

    function renderStudents() {
        return `
        <div class="page-head"><div><h5>إدارة الطلاب وربط أولياء الأمور</h5><small>${DB.students.length} طالب مسجل</small></div>
            ${hasPerm('students.create') ? '<button type="button" class="btn btn-primary" id="btnAddStudent"><i class="fas fa-user-plus me-1"></i> تسجيل طالب جديد</button>' : ''}
        </div>
        <div class="card"><div class="card-body p-0"><div class="table-responsive"><table class="table dt-table">
            <thead><tr><th>#</th><th>الكود</th><th>الطالب</th><th>المجموعة</th><th>هاتف الطالب</th><th>هاتف ولي الأمر (للربط)</th><th>المتأخرات</th><th>الإجراءات</th></tr></thead>
            <tbody>${DB.students.map((s, idx) => {
                const bal = studentOutstanding(s.id);
                const grp = byId(DB.groups, s.group_id)?.name || 'بدون مجموعة';
                const linkedParents = DB.users.filter((u) => u.role === 'parent' && getParentLinkedStudents(u).some((c) => c.id === s.id));
                return `<tr>
                    <td>${idx + 1}</td>
                    <td><span class="badge badge-soft-navy">${esc(s.serial_number)}</span></td>
                    <td><div class="d-flex align-items-center gap-2"><span class="avatar-placeholder">${esc(s.name[0])}</span><div><div class="fw-bold">${esc(s.name)}</div><small class="text-muted">${esc(byId(DB.branches, s.branch_id)?.name || '')}</small></div></div></td>
                    <td><span class="badge badge-soft-primary">${esc(grp)}</span></td>
                    <td>${esc(s.phone || '-')}</td>
                    <td><div>${esc(s.parent_phone || '-')}</div>${linkedParents.length ? `<span class="badge badge-soft-success" style="font-size:0.68rem"><i class="fas fa-link me-1"></i>مربوط بـ ${esc(linkedParents[0].full_name)}</span>` : ''}</td>
                    <td>${bal > 0 ? `<span class="badge badge-soft-danger">${money(bal)}</span>` : `<span class="badge badge-soft-success">خالص</span>`}</td>
                    <td><div class="d-flex gap-1">
                        <button type="button" class="btn btn-sm btn-outline-primary" data-view-student="${s.id}" title="ملف الطالب"><i class="fas fa-eye"></i></button>
                        <button type="button" class="btn btn-sm btn-outline-secondary" data-bc-code="${esc(s.serial_number)}" data-bc-label="${esc(s.name)}" data-bc-sub="${esc(grp)}" title="باركود"><i class="fas fa-barcode"></i></button>
                        ${hasPerm('students.edit') ? `<button type="button" class="btn btn-sm btn-outline-warning" data-edit-student="${s.id}"><i class="fas fa-pen"></i></button>` : ''}
                        ${hasPerm('students.delete') ? `<button type="button" class="btn btn-sm btn-outline-danger" data-del-student="${s.id}"><i class="fas fa-trash"></i></button>` : ''}
                    </div></td>
                </tr>`;
            }).join('')}</tbody>
        </table></div></div></div>`;
    }

    function renderStudentCodes() {
        const gf = state.codesGroupFilter ? Number(state.codesGroupFilter) : null;
        const rows = DB.students.filter((s) => !gf || Number(s.group_id) === gf);
        const last = state.lastGeneratedCode;
        return `
        <div class="page-head">
            <div><h5>توليد وإدارة أكواد الطلاب حسب المجموعة</h5><small>اختر المجموعة وسجّل الطالب ليصدر له كود فريد تلقائياً مع إمكانية إرساله فوراً عبر واتساب</small></div>
            <button type="button" class="btn btn-success btn-sm fw-bold" id="btnOpenSendNotif"><i class="fas fa-bell me-1"></i> إرسال إشعار للطلاب وأولياء الأمور</button>
        </div>

        ${!DB.groups.length ? '<div class="alert alert-warning">أضف مجموعة أولاً من قسم «المجموعات» لتتمكن من توليد أكواد الطلاب حسب المجموعة.</div>' : `
        <div class="card mb-4">
            <div class="card-header"><i class="fas fa-wand-magic-sparkles me-2" style="color:var(--accent-dark)"></i>إصدار كود طالب جديد تلقائياً حسب المجموعة</div>
            <div class="card-body">
                <form id="genCodeForm" class="row g-2 align-items-end">
                    <div class="col-md-3">
                        <label class="form-label">اختر المجموعة *</label>
                        <select id="gcGroup" class="form-select" required>
                            ${DB.groups.map((g) => `<option value="${g.id}">${esc(g.code_prefix || 'G' + g.id)} — ${esc(g.name)}</option>`).join('')}
                        </select>
                    </div>
                    <div class="col-md-3">
                        <label class="form-label">اسم الطالب *</label>
                        <input type="text" id="gcName" class="form-control" placeholder="الاسم ثلاثي" required>
                    </div>
                    <div class="col-md-2">
                        <label class="form-label">هاتف الطالب (واتساب)</label>
                        <input type="text" id="gcPhone" class="form-control" placeholder="010...">
                    </div>
                    <div class="col-md-2">
                        <label class="form-label">هاتف ولي الأمر *</label>
                        <input type="text" id="gcParentPhone" class="form-control" placeholder="010..." required>
                    </div>
                    <div class="col-md-2">
                        <button type="submit" class="btn btn-primary w-100"><i class="fas fa-key me-1"></i> توليد الكود</button>
                    </div>
                </form>

                ${last ? `
                <div class="alert alert-success mt-3 mb-0 d-flex justify-content-between align-items-center flex-wrap gap-2">
                    <div>
                        <i class="fas fa-circle-check me-1"></i>
                        تم تسجيل الطالب <strong>${esc(last.name)}</strong> في <strong>${esc(last.group_name)}</strong> — الكود الصادر:
                        <span class="badge badge-soft-navy fs-6 mx-1">${esc(last.serial_number)}</span>
                    </div>
                    <div class="d-flex gap-2 flex-wrap">
                        <button type="button" class="btn btn-sm btn-success fw-bold" data-wa-send="student" data-wa-phone="${esc(last.phone || '')}" data-wa-code="${esc(last.serial_number)}" data-wa-name="${esc(last.name)}" data-wa-group="${esc(last.group_name)}"><i class="fab fa-whatsapp me-1"></i> إرسال للطالب واتساب</button>
                        ${last.parent_phone ? `<button type="button" class="btn btn-sm btn-outline-success fw-bold" data-wa-send="parent" data-wa-phone="${esc(last.parent_phone)}" data-wa-code="${esc(last.serial_number)}" data-wa-name="${esc(last.name)}" data-wa-group="${esc(last.group_name)}"><i class="fab fa-whatsapp me-1"></i> إرسال لولي الأمر</button>` : ''}
                        <button type="button" class="btn btn-sm btn-primary" data-copy-code="${esc(last.serial_number)}"><i class="fas fa-copy me-1"></i> نسخ الكود</button>
                        <button type="button" class="btn btn-sm btn-outline-dark" data-bc-code="${esc(last.serial_number)}" data-bc-label="${esc(last.name)}" data-bc-sub="${esc(last.group_name)}"><i class="fas fa-barcode me-1"></i> باركود</button>
                    </div>
                </div>` : ''}
            </div>
        </div>`}

        <div class="card">
            <div class="card-header d-flex justify-content-between align-items-center flex-wrap gap-2">
                <span><i class="fas fa-id-badge me-2" style="color:var(--accent-dark)"></i>سجل أكواد الطلاب وإرسال الكود عبر واتساب (${rows.length})</span>
                <select id="gcFilterGroup" class="form-select form-select-sm" style="width:auto;min-width:220px">
                    <option value="">كل المجموعات</option>
                    ${DB.groups.map((g) => `<option value="${g.id}" ${String(g.id) === String(state.codesGroupFilter) ? 'selected' : ''}>${esc(g.code_prefix || 'G' + g.id)} — ${esc(g.name)}</option>`).join('')}
                </select>
            </div>
            <div class="card-body p-0"><div class="table-responsive"><table class="table dt-table">
                <thead><tr><th>كود الطالب</th><th>اسم الطالب وإرسال الكود واتساب</th><th>المجموعة</th><th>حساب الطالب</th><th>حساب ولي الأمر</th><th>إجراءات</th></tr></thead>
                <tbody>${rows.map((s) => {
                    const grp = byId(DB.groups, s.group_id)?.name || '-';
                    const stuAcc = DB.users.find((u) => u.role === 'student' && Number(u.student_id) === s.id);
                    const parAcc = DB.users.find((u) => u.role === 'parent' && getParentLinkedStudents(u).some((c) => c.id === s.id));
                    return `<tr>
                        <td><span class="badge badge-soft-navy fs-6">${esc(s.serial_number)}</span></td>
                        <td>
                            <div class="d-flex align-items-center flex-wrap gap-2">
                                <span class="fw-bold">${esc(s.name)}</span>
                                <button type="button" class="btn btn-sm btn-success py-0 px-2" data-wa-send="student" data-wa-phone="${esc(s.phone || '')}" data-wa-code="${esc(s.serial_number)}" data-wa-name="${esc(s.name)}" data-wa-group="${esc(grp)}" title="إرسال كود الطالب عبر واتساب"><i class="fab fa-whatsapp me-1"></i> إرسال الكود</button>
                                ${s.parent_phone ? `<button type="button" class="btn btn-sm btn-outline-success py-0 px-2" data-wa-send="parent" data-wa-phone="${esc(s.parent_phone)}" data-wa-code="${esc(s.serial_number)}" data-wa-name="${esc(s.name)}" data-wa-group="${esc(grp)}" title="إرسال الكود لولي الأمر"><i class="fab fa-whatsapp"></i> ولي الأمر</button>` : ''}
                            </div>
                        </td>
                        <td><span class="badge badge-soft-primary">${esc(grp)}</span></td>
                        <td>${stuAcc ? `<span class="badge badge-soft-success"><i class="fas fa-check me-1"></i>${esc(stuAcc.email)}</span>${stuAcc.notifications_enabled ? ' <i class="fas fa-bell text-success" title="إشعارات مفعّلة"></i>' : ''}` : '<span class="badge badge-soft-warning">بانتظار التسجيل</span>'}</td>
                        <td>${parAcc ? `<span class="badge badge-soft-success"><i class="fas fa-link me-1"></i>${esc(parAcc.full_name)}</span>${parAcc.notifications_enabled ? ' <i class="fas fa-bell text-success" title="إشعارات مفعّلة"></i>' : ''}` : '<span class="badge badge-soft-warning">لم يسجل بعد</span>'}</td>
                        <td><div class="d-flex gap-1">
                            <button type="button" class="btn btn-sm btn-outline-primary" data-copy-code="${esc(s.serial_number)}" title="نسخ الكود"><i class="fas fa-copy me-1"></i> نسخ</button>
                            <button type="button" class="btn btn-sm btn-outline-secondary" data-bc-code="${esc(s.serial_number)}" data-bc-label="${esc(s.name)}" data-bc-sub="${esc(grp)}" title="باركود"><i class="fas fa-barcode"></i></button>
                        </div></td>
                    </tr>`;
                }).join('')}</tbody>
            </table></div></div>
        </div>`;
    }

    function renderTeachers() {
        return `
        <div class="page-head"><div><h5>إدارة المدرسين</h5><small>${DB.teachers.length} مدرس مسجل</small></div>
            ${hasPerm('teachers.create') ? '<button type="button" class="btn btn-primary" id="btnAddTeacher"><i class="fas fa-plus me-1"></i> مدرس جديد</button>' : ''}
        </div>
        <div class="card"><div class="card-body p-0"><div class="table-responsive"><table class="table dt-table">
            <thead><tr><th>#</th><th>المدرس</th><th>المادة</th><th>الفرع</th><th>الهاتف</th><th>نظام الحساب</th><th>الحالة</th><th>الإجراءات</th></tr></thead>
            <tbody>${DB.teachers.map((t, i) => `<tr>
                <td>${i + 1}</td><td class="fw-bold">${esc(t.name)}</td>
                <td><span class="badge badge-soft-primary">${esc(t.subject)}</span></td>
                <td>${esc(byId(DB.branches, t.branch_id)?.name || '-')}</td>
                <td>${esc(t.phone || '-')}</td>
                <td>${t.payout_type === 'percentage' ? `${t.payout_rate}%` : `${money(t.payout_rate)} ثابت`}</td>
                <td><span class="badge ${t.is_active ? 'badge-soft-success' : 'badge-soft-danger'}">${t.is_active ? 'نشط' : 'متوقف'}</span></td>
                <td><div class="d-flex gap-1">
                    ${hasPerm('teachers.edit') ? `<button type="button" class="btn btn-sm btn-outline-warning" data-edit-teacher="${t.id}"><i class="fas fa-pen"></i></button>` : ''}
                    ${hasPerm('teachers.delete') ? `<button type="button" class="btn btn-sm btn-outline-danger" data-del-teacher="${t.id}"><i class="fas fa-trash"></i></button>` : ''}
                </div></td>
            </tr>`).join('')}</tbody>
        </table></div></div></div>`;
    }

    function renderRooms() {
        return `
        <div class="page-head"><div><h5>إدارة القاعات الدراسية</h5><small>${DB.rooms.length} قاعة مسجلة</small></div>
            ${hasPerm('rooms.create') ? '<button type="button" class="btn btn-primary" id="btnAddRoom"><i class="fas fa-plus me-1"></i> قاعة جديدة</button>' : ''}
        </div>
        <div class="row g-3 anim-stagger">${DB.rooms.map((r) => `
            <div class="col-md-6 col-lg-4"><div class="card group-card h-100"><div class="card-body d-flex flex-column">
                <div class="d-flex justify-content-between align-items-start gap-2 mb-2">
                    <div class="d-flex align-items-center gap-2"><div class="stat-icon" style="background:var(--info-soft);color:var(--navy-700)"><i class="fas fa-door-open"></i></div>
                    <div><h6 class="fw-bold mb-0">${esc(r.name)}</h6><small class="text-muted">${esc(byId(DB.branches, r.branch_id)?.name || '-')}</small></div></div>
                    <span class="badge ${r.status === 'available' ? 'badge-soft-success' : 'badge-soft-warning'}">${r.status === 'available' ? 'متاحة' : 'صيانة'}</span>
                </div>
                <div class="small text-muted mb-3"><div><i class="fas fa-chair me-1"></i> السعة: <strong>${r.capacity}</strong> طالب</div><div><i class="fas fa-tv me-1"></i> ${esc(r.equipment || 'قياسية')}</div></div>
                <div class="d-flex gap-2 mt-auto">
                    ${hasPerm('rooms.edit') ? `<button type="button" class="btn btn-sm btn-outline-warning flex-fill" data-edit-room="${r.id}"><i class="fas fa-pen me-1"></i> تعديل</button>` : ''}
                    ${hasPerm('rooms.delete') ? `<button type="button" class="btn btn-sm btn-outline-danger" data-del-room="${r.id}"><i class="fas fa-trash"></i></button>` : ''}
                </div>
            </div></div></div>`).join('') || '<div class="col-12"><div class="alert alert-info">لا توجد قاعات مسجلة بعد.</div></div>'}</div>`;
    }

    function renderSchedule() {
        return `
        <div class="page-head"><div><h5>الجدول الأسبوعي للحصص</h5><small>${DB.schedules.length} موعد أسبوعي</small></div>
            <div class="d-flex gap-2">
                <button type="button" class="btn btn-outline-secondary btn-sm" onclick="window.print()"><i class="fas fa-print"></i></button>
                ${hasPerm('schedule.create') && DB.groups.length ? '<button type="button" class="btn btn-primary" id="btnAddSchedule"><i class="fas fa-plus me-1"></i> موعد جديد</button>' : ''}
            </div>
        </div>
        <div class="row g-3 anim-stagger">${DAYS_AR.map((dayName, dIdx) => {
            const list = DB.schedules.filter((s) => Number(s.day_of_week) === dIdx).sort((a, b) => a.start_time.localeCompare(b.start_time));
            return `<div class="col-md-6 col-lg-4"><div class="card h-100">
                <div class="card-header d-flex justify-content-between align-items-center"><span><i class="fas fa-calendar-day me-2" style="color:var(--accent-dark)"></i>${dayName}</span><span class="badge badge-soft-navy">${list.length}</span></div>
                <div class="card-body p-2">${list.length ? list.map((sc) => `
                    <div class="p-2 mb-2 rounded-3 border" style="background:var(--bg-subtle)">
                        <div class="d-flex justify-content-between align-items-start gap-2">
                            <div class="flex-1-min0">
                                <div class="fw-bold small text-truncate">${esc(byId(DB.groups, sc.group_id)?.name || '-')}</div>
                                <div class="small text-muted"><i class="fas fa-clock me-1"></i>${esc(sc.start_time)} - ${esc(sc.end_time)}</div>
                                <div class="small text-muted"><i class="fas fa-chalkboard-user me-1"></i>${esc(byId(DB.teachers, sc.teacher_id)?.name || '-')} · ${esc(byId(DB.rooms, sc.room_id)?.name || '-')}</div>
                            </div>
                            ${hasPerm('schedule.delete') ? `<button type="button" class="btn btn-sm btn-outline-danger py-0 px-2 no-print" data-del-schedule="${sc.id}"><i class="fas fa-trash"></i></button>` : ''}
                        </div>
                    </div>`).join('') : '<div class="text-center text-muted small py-3">لا توجد حصص</div>'}</div>
            </div></div>`;
        }).join('')}</div>`;
    }

    function renderAttendance() {
        if (!DB.groups.length) return `<div class="page-head"><div><h5>تسجيل الحضور والانصراف</h5></div></div><div class="alert alert-info">أضف مجموعة أولاً لبدء تسجيل الحضور.</div>`;
        if (!byId(DB.groups, state.attGroupId)) state.attGroupId = DB.groups[0].id;
        const gLectures = DB.lectures.filter((l) => l.group_id === state.attGroupId);
        if (!gLectures.find((l) => l.id === state.attLectureId)) state.attLectureId = gLectures[0]?.id || 0;
        const students = DB.students.filter((s) => s.group_id === state.attGroupId);
        const map = {};
        DB.attendance.filter((a) => a.lecture_id === state.attLectureId).forEach((a) => { map[a.student_id] = a.status; });
        let present = 0, absent = 0, excused = 0;
        students.forEach((s) => {
            const st = map[s.id] || 'absent';
            if (st === 'present' || st === 'compensatory') present++;
            else if (st === 'excused') excused++;
            else absent++;
        });
        return `
        <div class="page-head"><div><h5>تسجيل الحضور والانصراف بالباركود</h5><small>يدعم قارئ الباركود السريع، كود التجاوز للغياب، والحضور التعويضي</small></div>
            ${hasPerm('attendance.create') ? '<button type="button" class="btn btn-primary" id="btnAddLecture"><i class="fas fa-plus me-1"></i> محاضرة جديدة</button>' : ''}
        </div>
        <div class="card mb-3"><div class="card-body py-3"><div class="row g-2">
            <div class="col-md-6"><label class="form-label">المجموعة</label><select id="attGroupSel" class="form-select">${DB.groups.map((g) => `<option value="${g.id}" ${g.id === state.attGroupId ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}</select></div>
            <div class="col-md-6"><label class="form-label">المحاضرة</label><select id="attLectureSel" class="form-select">${gLectures.map((l) => `<option value="${l.id}" ${l.id === state.attLectureId ? 'selected' : ''}>${esc(l.lecture_date)} — ${esc(l.title)}</option>`).join('')}</select></div>
        </div></div></div>
        ${state.attLectureId ? `
        <div class="scanner-box mb-4">
            <div class="d-flex justify-content-between align-items-center mb-2">
                <h6 class="fw-bold mb-0"><i class="fas fa-barcode me-2" style="color:var(--accent)"></i>ماسح الباركود المباشر</h6>
                <span class="badge bg-light text-dark">الحضور: <strong>${present}</strong></span>
            </div>
            <input type="text" id="spaScanInput" class="form-control scanner-input" placeholder="امسح كود الطالب مثلاً STU-1001 واضغط Enter...">
        </div>
        <div class="row g-3 mb-3">
            <div class="col-4"><div class="card stat-card"><div class="card-body p-3 text-center"><div class="stat-value text-success">${present}</div><div class="stat-label">حاضر</div></div></div></div>
            <div class="col-4"><div class="card stat-card"><div class="card-body p-3 text-center"><div class="stat-value text-danger">${absent}</div><div class="stat-label">غائب</div></div></div></div>
            <div class="col-4"><div class="card stat-card"><div class="card-body p-3 text-center"><div class="stat-value text-warning">${excused}</div><div class="stat-label">معذور</div></div></div></div>
        </div>
        <div class="card"><div class="card-body p-0"><div class="table-responsive"><table class="table">
            <thead><tr><th>الكود</th><th>الطالب</th><th>المتأخرات</th><th>الحالة</th><th>الإجراءات</th></tr></thead>
            <tbody>${students.map((s) => {
                const st = map[s.id] || 'absent';
                const bal = studentOutstanding(s.id);
                const cls = st === 'present' ? 'badge-soft-success' : st === 'excused' ? 'badge-soft-warning' : st === 'compensatory' ? 'badge-soft-primary' : 'badge-soft-danger';
                const lbl = st === 'present' ? 'حاضر' : st === 'excused' ? 'معذور' : st === 'compensatory' ? 'تعويضي' : 'غائب';
                return `<tr><td><span class="badge badge-soft-navy">${esc(s.serial_number)}</span></td><td class="fw-bold">${esc(s.name)}</td><td>${bal > 0 ? money(bal) : 'خالص'}</td><td><span class="badge ${cls}">${lbl}</span></td>
                <td><div class="d-flex gap-1">
                    <button type="button" class="btn btn-sm btn-outline-success" data-mark-att="${s.id}:present">حاضر</button>
                    <button type="button" class="btn btn-sm btn-outline-warning" data-mark-att="${s.id}:excused">معذور</button>
                    <button type="button" class="btn btn-sm btn-outline-danger" data-mark-att="${s.id}:absent">غائب</button>
                </div></td></tr>`;
            }).join('')}</tbody>
        </table></div></div></div>` : '<div class="alert alert-info">افتح محاضرة جديدة لبدء تسجيل الحضور.</div>'}`;
    }

    function renderExams() {
        return `
        <div class="page-head"><div><h5>إدارة الامتحانات والباركود</h5><small>${DB.exams.length} امتحان مسجل</small></div>
            ${hasPerm('exams.create') ? '<button type="button" class="btn btn-primary" id="btnAddExam"><i class="fas fa-plus me-1"></i> امتحان جديد</button>' : ''}
        </div>
        <div class="card"><div class="card-body p-0"><div class="table-responsive"><table class="table dt-table">
            <thead><tr><th>#</th><th>الكود</th><th>الامتحان</th><th>التاريخ</th><th>العظمى / النجاح</th><th>المرصود</th><th>الإجراءات</th></tr></thead>
            <tbody>${DB.exams.map((ex, i) => {
                const cnt = DB.grades.filter((g) => g.exam_id === ex.id).length;
                return `<tr><td>${i + 1}</td><td><span class="badge badge-soft-navy">${esc(ex.serial_number)}</span></td><td class="fw-bold">${esc(ex.name)}</td><td>${esc(ex.exam_date)}</td><td><strong>${ex.max_grade}</strong> / ${ex.pass_grade}</td><td><span class="badge badge-soft-success">${cnt}</span></td>
                <td><div class="d-flex gap-1">
                    ${hasPerm('grades.view') ? `<button type="button" class="btn btn-sm btn-outline-primary" data-open-exam-grades="${ex.id}" title="رصد الدرجات"><i class="fas fa-star"></i></button>` : ''}
                    <button type="button" class="btn btn-sm btn-outline-secondary" data-bc-code="${esc(ex.serial_number)}" data-bc-label="${esc(ex.name)}" data-bc-sub="${esc(ex.exam_date)}" title="باركود"><i class="fas fa-barcode"></i></button>
                    ${hasPerm('exams.delete') ? `<button type="button" class="btn btn-sm btn-outline-danger" data-del-exam="${ex.id}"><i class="fas fa-trash"></i></button>` : ''}
                </div></td></tr>`;
            }).join('')}</tbody>
        </table></div></div></div>`;
    }

    function renderGrades() {
        const exam = byId(DB.exams, state.gradeExamId) || DB.exams[0];
        if (!exam) return '<div class="alert alert-info">أنشئ امتحاناً أولاً لرصد الدرجات.</div>';
        state.gradeExamId = exam.id;
        const students = exam.group_ids?.length ? DB.students.filter((s) => exam.group_ids.includes(s.group_id)) : DB.students;
        return `
        <div class="page-head"><div><h5>رصد درجات الامتحانات</h5><small>تظهر الدرجات تلقائياً في بوابة الطالب وبوابة ولي الأمر فور الحفظ</small></div></div>
        <div class="card mb-3"><div class="card-body py-3">
            <label class="form-label">اختر الامتحان</label>
            <select id="gradeExamSel" class="form-select">${DB.exams.map((e) => `<option value="${e.id}" ${e.id === exam.id ? 'selected' : ''}>${esc(e.serial_number)} — ${esc(e.name)} (من ${e.max_grade})</option>`).join('')}</select>
        </div></div>
        <div class="card">
            <div class="card-header d-flex justify-content-between align-items-center"><span>${esc(exam.name)} — العظمى: ${exam.max_grade} | النجاح: ${exam.pass_grade}</span>${hasPerm('grades.create') || hasPerm('grades.edit') ? '<button type="button" class="btn btn-primary btn-sm" id="btnSaveAllGrades"><i class="fas fa-save me-1"></i> حفظ الدرجات</button>' : ''}</div>
            <div class="card-body p-0"><div class="table-responsive"><table class="table">
                <thead><tr><th>الكود</th><th>الطالب</th><th>الدرجة</th><th>النسبة</th><th>النتيجة</th></tr></thead>
                <tbody>${students.map((s) => {
                    const gr = DB.grades.find((g) => g.exam_id === exam.id && g.student_id === s.id);
                    const val = gr ? gr.grade : '';
                    const pct = val !== '' ? ((val / exam.max_grade) * 100).toFixed(1) + '%' : '-';
                    const res = val === '' ? '<span class="badge bg-secondary">لم يسجل</span>' : (val >= exam.pass_grade ? '<span class="badge badge-soft-success">ناجح</span>' : '<span class="badge badge-soft-danger">راسب</span>');
                    return `<tr><td><span class="badge badge-soft-navy">${esc(s.serial_number)}</span></td><td class="fw-bold">${esc(s.name)}</td><td style="width:140px"><input type="number" step="0.5" min="0" max="${exam.max_grade}" class="form-control form-control-sm spa-grade-inp" data-sid="${s.id}" value="${val}"></td><td>${pct}</td><td>${res}</td></tr>`;
                }).join('')}</tbody>
            </table></div></div>
        </div>`;
    }

    function renderFinance() {
        const bf = state.financeBranchId ? Number(state.financeBranchId) : null;
        const invs = DB.invoices.filter((i) => !bf || i.branch_id === bf);
        const pays = DB.payments.filter((p) => !bf || p.branch_id === bf);
        const exps = DB.expenses.filter((e) => !bf || e.branch_id === bf);
        const col = pays.filter((p) => !p.is_void).reduce((a, p) => a + Number(p.amount), 0);
        const arr = invs.filter((i) => i.status !== 'paid').reduce((a, i) => a + Math.max(0, i.net_amount - i.paid_amount), 0);
        const expSum = exps.reduce((a, e) => a + Number(e.amount), 0);

        let tableHtml = '';
        if (state.financeTab === 'invoices') {
            tableHtml = `<table class="table dt-table"><thead><tr><th>الفاتورة</th><th>الطالب</th><th>الفترة</th><th>الصافي</th><th>المدفوع</th><th>المتبقي</th><th>الحالة</th><th>تحصيل</th></tr></thead><tbody>${invs.map((i) => {
                const rem = Math.max(0, i.net_amount - i.paid_amount);
                return `<tr><td><code>${esc(i.invoice_number)}</code></td><td class="fw-bold">${esc(byId(DB.students, i.student_id)?.name || '-')}</td><td>${esc(i.billing_period)}</td><td>${money(i.net_amount)}</td><td class="text-success fw-bold">${money(i.paid_amount)}</td><td class="text-danger fw-bold">${money(rem)}</td>
                <td><span class="badge ${i.status === 'paid' ? 'badge-soft-success' : i.status === 'partial' ? 'badge-soft-warning' : 'badge-soft-danger'}">${i.status === 'paid' ? 'مسددة' : i.status === 'partial' ? 'جزئية' : 'غير مسددة'}</span></td>
                <td>${rem > 0 && hasPerm('finance.create') ? `<button type="button" class="btn btn-sm btn-primary" data-pay-inv="${i.id}">سداد</button>` : '<i class="fas fa-check text-success"></i>'}</td></tr>`;
            }).join('')}</tbody></table>`;
        } else if (state.financeTab === 'payments') {
            tableHtml = `<table class="table dt-table"><thead><tr><th>الإيصال</th><th>الطالب</th><th>المبلغ</th><th>الطريقة</th><th>التاريخ</th><th>الحالة</th><th>إلغاء</th></tr></thead><tbody>${pays.map((p) => `
                <tr class="${p.is_void ? 'opacity-50' : ''}"><td><code>${esc(p.receipt_number)}</code></td><td class="fw-bold">${esc(byId(DB.students, p.student_id)?.name || '-')}</td><td class="text-success fw-bold">${money(p.amount)}</td><td>${p.method === 'cash' ? 'نقدي' : p.method === 'vodafone_cash' ? 'فودافون كاش' : 'إنستاباي'}</td><td>${esc(p.paid_at)}</td>
                <td>${p.is_void ? '<span class="badge badge-soft-danger">ملغي</span>' : '<span class="badge badge-soft-success">ساري</span>'}</td>
                <td>${!p.is_void && hasPerm('finance.delete') ? `<button type="button" class="btn btn-sm btn-outline-danger" data-void-pay="${p.id}">إلغاء</button>` : ''}</td></tr>`).join('')}</tbody></table>`;
        } else {
            tableHtml = `<table class="table dt-table"><thead><tr><th>التاريخ</th><th>الفرع</th><th>التصنيف</th><th>البيان</th><th>المبلغ</th><th>حذف</th></tr></thead><tbody>${exps.map((e) => `
                <tr><td>${esc(e.expense_date)}</td><td>${esc(byId(DB.branches, e.branch_id)?.name || '-')}</td><td><span class="badge badge-soft-primary">${esc(e.category)}</span></td><td class="fw-bold">${esc(e.title)}</td><td class="text-danger fw-bold">${money(e.amount)}</td>
                <td>${hasPerm('finance.delete') ? `<button type="button" class="btn btn-sm btn-outline-danger" data-del-exp="${e.id}"><i class="fas fa-trash"></i></button>` : ''}</td></tr>`).join('')}</tbody></table>`;
        }

        return `
        <div class="page-head"><div><h5>المالية والتحصيل والمصروفات</h5><small>الفواتير والأقساط وإلغاء الإيصالات بكود التجاوز السري</small></div>
            <div class="d-flex gap-2">
                <select id="finBranchSel" class="form-select form-select-sm"><option value="">كل الفروع</option>${DB.branches.map((b) => `<option value="${b.id}" ${String(b.id) === String(state.financeBranchId) ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select>
                ${hasPerm('finance.create') && DB.students.length ? '<button type="button" class="btn btn-primary btn-sm" id="btnAddInvoice"><i class="fas fa-plus me-1"></i> فاتورة</button>' : ''}
                ${hasPerm('finance.create') && DB.branches.length ? '<button type="button" class="btn btn-outline-danger btn-sm" id="btnAddExpense"><i class="fas fa-minus-circle me-1"></i> مصروف</button>' : ''}
            </div>
        </div>
        <div class="row g-3 mb-4 anim-stagger">
            <div class="col-6 col-lg-3"><div class="card stat-card"><div class="card-body p-3"><div class="stat-value text-success" style="font-size:1.2rem">${money(col)}</div><div class="stat-label">المحصّل</div></div></div></div>
            <div class="col-6 col-lg-3"><div class="card stat-card"><div class="card-body p-3"><div class="stat-value text-warning" style="font-size:1.2rem">${money(arr)}</div><div class="stat-label">المتأخرات</div></div></div></div>
            <div class="col-6 col-lg-3"><div class="card stat-card"><div class="card-body p-3"><div class="stat-value text-danger" style="font-size:1.2rem">${money(expSum)}</div><div class="stat-label">المصروفات</div></div></div></div>
            <div class="col-6 col-lg-3"><div class="card stat-card"><div class="card-body p-3"><div class="stat-value" style="font-size:1.2rem">${money(col - expSum)}</div><div class="stat-label">الصافي</div></div></div></div>
        </div>
        <ul class="nav nav-pills gap-2 mb-3">
            <li class="nav-item"><button type="button" class="nav-link ${state.financeTab === 'invoices' ? 'active' : 'bg-white border'}" data-fin-tab="invoices">الفواتير (${invs.length})</button></li>
            <li class="nav-item"><button type="button" class="nav-link ${state.financeTab === 'payments' ? 'active' : 'bg-white border'}" data-fin-tab="payments">الإيصالات (${pays.length})</button></li>
            <li class="nav-item"><button type="button" class="nav-link ${state.financeTab === 'expenses' ? 'active' : 'bg-white border'}" data-fin-tab="expenses">المصروفات (${exps.length})</button></li>
        </ul>
        <div class="card"><div class="card-body p-0"><div class="table-responsive">${tableHtml}</div></div></div>`;
    }

    function renderPayouts() {
        const t = byId(DB.teachers, state.payoutTeacherId) || DB.teachers[0];
        if (!t) return `<div class="page-head"><div><h5>مستحقات المدرسين</h5></div></div><div class="alert alert-info">لا يوجد مدرسون مسجلون بعد.</div>`;
        const tGroups = DB.groups.filter((g) => g.teacher_id === t.id).map((g) => g.id);
        const tStudents = DB.students.filter((s) => tGroups.includes(s.group_id)).map((s) => s.id);
        const collected = DB.payments.filter((p) => !p.is_void && tStudents.includes(p.student_id)).reduce((a, p) => a + Number(p.amount), 0);
        const gross = t.payout_type === 'percentage' ? collected * (t.payout_rate / 100) : t.payout_rate;
        const paidPrev = DB.payouts.filter((p) => p.teacher_id === t.id).reduce((a, p) => a + Number(p.paid_amount), 0);
        const rem = Math.max(0, Math.round((gross - paidPrev) * 100) / 100);
        return `
        <div class="page-head"><div><h5>مستحقات وحاسبة صرف المدرسين</h5><small>احتساب آلي لنسبة المدرس مع المكافآت والخصومات</small></div></div>
        <div class="row g-3">
            <div class="col-lg-5"><div class="card h-100"><div class="card-header">صرف مستحق لمدرس</div><div class="card-body">
                <div class="mb-3"><label class="form-label">المدرس</label><select id="poTeacherSel" class="form-select">${DB.teachers.map((x) => `<option value="${x.id}" ${x.id === t.id ? 'selected' : ''}>${esc(x.name)} — ${esc(x.subject)}</option>`).join('')}</select></div>
                <div class="p-3 rounded-3 mb-3 small" style="background:var(--bg-subtle)">
                    <div class="d-flex justify-content-between mb-1"><span>تحصيل مجموعاته:</span><strong>${money(collected)}</strong></div>
                    <div class="d-flex justify-content-between mb-1"><span>المستحق الكلي:</span><strong>${money(gross)}</strong></div>
                    <div class="d-flex justify-content-between mb-1"><span>تم صرفه سابقاً:</span><span>${money(paidPrev)}</span></div>
                    <hr class="my-2"><div class="d-flex justify-content-between fw-bold text-primary"><span>المتبقي:</span><span>${money(rem)}</span></div>
                </div>
                <form id="poForm" data-base="${rem}">
                    <div class="row g-2 mb-3">
                        <div class="col-6"><label class="form-label">مكافأة (+)</label><input type="number" step="0.01" id="poBonus" class="form-control" value="0"></div>
                        <div class="col-6"><label class="form-label">خصم (-)</label><input type="number" step="0.01" id="poDed" class="form-control" value="0"></div>
                    </div>
                    <div class="mb-3"><label class="form-label">الصافي المدفوع</label><input type="number" step="0.01" id="poPaid" class="form-control fw-bold" value="${rem}" required></div>
                    <button type="submit" class="btn btn-primary w-100"><i class="fas fa-hand-holding-dollar me-1"></i> تسجيل الصرف</button>
                </form>
            </div></div></div>
            <div class="col-lg-7"><div class="card h-100"><div class="card-header">سجل صرف المستحقات</div><div class="card-body p-0"><div class="table-responsive"><table class="table dt-table">
                <thead><tr><th>التاريخ</th><th>المدرس</th><th>الأساسي</th><th>مكافأة/خصم</th><th>المدفوع</th></tr></thead>
                <tbody>${DB.payouts.map((p) => `<tr><td>${esc(p.paid_at)}</td><td class="fw-bold">${esc(byId(DB.teachers, p.teacher_id)?.name || '-')}</td><td>${money(p.base_amount)}</td><td>+${p.bonus} / -${p.deduction}</td><td class="text-success fw-bold">${money(p.paid_amount)}</td></tr>`).join('')}</tbody>
            </table></div></div></div></div>
        </div>`;
    }

    function renderReports() {
        const arrStudents = DB.students.map((s) => ({ ...s, rem: studentOutstanding(s.id) })).filter((s) => s.rem > 0);
        return `
        <div class="page-head"><div><h5>التقارير والإحصائيات الشاملة</h5><small>تصدير Excel مباشر وطباعة</small></div>
            <button type="button" class="btn btn-outline-secondary" onclick="window.print()"><i class="fas fa-print me-1"></i> طباعة</button>
        </div>
        <div class="card mb-4"><div class="card-header"><i class="fas fa-exclamation-circle me-2 text-danger"></i>الطلاب المتأخرون في السداد</div><div class="card-body p-0"><div class="table-responsive"><table class="table dt-table">
            <thead><tr><th>الكود</th><th>الطالب</th><th>الهاتف</th><th>المجموعة</th><th>المتأخرات</th></tr></thead>
            <tbody>${arrStudents.map((s) => `<tr><td><code>${esc(s.serial_number)}</code></td><td class="fw-bold">${esc(s.name)}</td><td>${esc(s.phone)}</td><td>${esc(byId(DB.groups, s.group_id)?.name || '-')}</td><td class="text-danger fw-bold">${money(s.rem)}</td></tr>`).join('')}</tbody>
        </table></div></div></div>
        <div class="card"><div class="card-header"><i class="fas fa-chart-bar me-2" style="color:var(--accent-dark)"></i>نسب نجاح الامتحانات</div><div class="card-body p-0"><div class="table-responsive"><table class="table dt-table">
            <thead><tr><th>الامتحان</th><th>التاريخ</th><th>المرصود</th><th>الناجحون</th><th>نسبة النجاح</th></tr></thead>
            <tbody>${DB.exams.map((ex) => {
                const gs = DB.grades.filter((g) => g.exam_id === ex.id);
                const pass = gs.filter((g) => g.grade >= ex.pass_grade).length;
                const pct = gs.length ? Math.round((pass / gs.length) * 100) : 0;
                return `<tr><td class="fw-bold">${esc(ex.name)}</td><td>${esc(ex.exam_date)}</td><td>${gs.length}</td><td class="text-success fw-bold">${pass}</td><td><div class="d-flex align-items-center gap-2"><div class="progress flex-fill" style="height:8px;min-width:70px"><div class="progress-bar bg-success" style="width:${pct}%"></div></div><strong>${pct}%</strong></div></td></tr>`;
            }).join('')}</tbody>
        </table></div></div></div>`;
    }

    function renderUsers() {
        return `
        <div class="page-head"><div><h5>إدارة المستخدمين وتعديل الصلاحيات</h5><small>${DB.users.length} حساب — تحكم كامل بصلاحيات كل مستخدم ودور وربط الطلاب بأولياء الأمور</small></div>
            ${hasPerm('users.create') ? '<button type="button" class="btn btn-primary" id="btnAddUser"><i class="fas fa-user-plus me-1"></i> مستخدم جديد</button>' : ''}
        </div>
        <div class="card"><div class="card-body p-0"><div class="table-responsive"><table class="table dt-table">
            <thead><tr><th>الاسم</th><th>الدخول</th><th>الدور</th><th>الربط</th><th>الصلاحيات</th><th>الحالة</th><th>إجراءات</th></tr></thead>
            <tbody>${DB.users.map((u) => {
                let linkInfo = '-';
                if (u.role === 'student') linkInfo = byId(DB.students, u.student_id)?.serial_number || 'غير مربوط';
                else if (u.role === 'parent') linkInfo = getParentLinkedStudents(u).map((c) => c.name).join('، ') || 'غير مربوط';
                return `<tr>
                    <td class="fw-bold">${esc(u.full_name)}</td>
                    <td><div class="small"><code>${esc(u.email)}</code></div><small class="text-muted">${esc(u.username)}</small></td>
                    <td><span class="badge badge-soft-primary">${esc(ROLE_PRESETS[u.role]?.badge || u.role)}</span></td>
                    <td class="small">${esc(linkInfo)}</td>
                    <td><span class="badge badge-soft-navy">${(u.permissions || []).length} صلاحية</span></td>
                    <td><span class="badge ${u.is_active ? 'badge-soft-success' : 'badge-soft-danger'}">${u.is_active ? 'نشط' : 'موقوف'}</span></td>
                    <td><div class="d-flex gap-1">
                        ${hasPerm('users.edit') ? `<button type="button" class="btn btn-sm btn-outline-warning" data-edit-user="${u.id}" title="تعديل الصلاحيات والبيانات"><i class="fas fa-sliders me-1"></i> صلاحيات</button>` : ''}
                        ${u.id !== 1 && hasPerm('users.delete') ? `<button type="button" class="btn btn-sm btn-outline-danger" data-del-user="${u.id}"><i class="fas fa-trash"></i></button>` : ''}
                    </div></td>
                </tr>`;
            }).join('')}</tbody>
        </table></div></div></div>`;
    }

    function renderSecurityLogs() {
        return `
        <div class="page-head"><div><h5>سجل الحماية والتدقيق الأمني</h5><small>${DB.security_logs.length} حدث مسجل</small></div></div>
        <div class="card"><div class="card-body p-0"><div class="table-responsive"><table class="table dt-table">
            <thead><tr><th>#</th><th>الوقت</th><th>المستخدم</th><th>الحدث</th><th>التفاصيل</th><th>المستوى</th></tr></thead>
            <tbody>${DB.security_logs.map((l) => `<tr><td>${l.id}</td><td class="small text-muted">${esc(l.created_at)}</td><td><code>${esc(l.username)}</code></td><td class="fw-bold">${esc(l.event_type)}</td><td>${esc(l.details)}</td>
            <td><span class="badge ${l.severity === 'danger' ? 'badge-soft-danger' : l.severity === 'warning' ? 'badge-soft-warning' : 'badge-soft-primary'}">${esc(l.severity)}</span></td></tr>`).join('')}</tbody>
        </table></div></div></div>`;
    }

    function render2FA() {
        const u = getAuthUser();
        return `
        <div class="page-head"><div><h5>المصادقة الثنائية (2FA - Google Authenticator)</h5><small>تأمين حسابك برمز QR ورموز استرداد طارئة</small></div></div>
        <div class="row g-3">
            <div class="col-lg-6"><div class="card h-100"><div class="card-header">إعداد الحماية</div><div class="card-body text-center">
                ${u.totp_enabled
                    ? `<div class="alert alert-success text-start mb-3"><i class="fas fa-shield-check me-2"></i>المصادقة الثنائية مفعّلة حالياً!</div><button type="button" class="btn btn-outline-danger" id="btnDisable2FA">تعطيل 2FA</button>`
                    : `<p class="small text-muted mb-3">امسح رمز QR التالي عبر Google Authenticator ثم فعّل الحماية:</p><div class="qr-frame mb-3" id="spaQrBox"></div><div class="small text-muted mb-3">المفتاح: <code>${esc(u.totp_secret || 'JBSWY3DPEHPK3PXP')}</code></div><button type="button" class="btn btn-primary" id="btnEnable2FA">تفعيل المصادقة الثنائية</button>`}
            </div></div></div>
            <div class="col-lg-6"><div class="card h-100"><div class="card-header">رموز الاسترداد الطارئة</div><div class="card-body">
                ${u.totp_enabled ? `<div class="recovery-grid">${['A4F1-9B2C', '7D3E-11A0', 'C8B2-4F55', '90E1-6A3D', '2F8C-77B1', '55A9-3C4E', 'E1D4-88F2', '3B7A-99C0'].map((c) => `<div class="recovery-code">${c}</div>`).join('')}</div>` : '<div class="text-center text-muted py-5 small">تظهر رموز الاسترداد فور تفعيل 2FA.</div>'}
            </div></div></div>
        </div>`;
    }

    // ==================== EVENTS ====================
    function bindPageEvents(route) {
        const c = document.getElementById('pageContainer');
        c.querySelectorAll('[data-bc-code]').forEach((b) => b.addEventListener('click', () => openBarcode(b.dataset.bcCode, b.dataset.bcLabel, b.dataset.bcSub)));

        if (route === 'student_portal' || route === 'parent_portal') {
            document.getElementById('spaPortalNotifForm')?.addEventListener('submit', (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                const u = getAuthUser();
                const enabled = fd.get('notifications_enabled') === '1';
                u.notifications_enabled = enabled ? 1 : 0;
                u.notification_prefs = {
                    attendance: fd.get('pref_attendance') === '1',
                    grades: fd.get('pref_grades') === '1',
                    finance: fd.get('pref_finance') === '1',
                    announcements: fd.get('pref_announcements') === '1',
                };
                if (enabled && 'Notification' in window && Notification.permission === 'default') {
                    Notification.requestPermission().then((perm) => {
                        if (perm === 'granted') {
                            try { new Notification(getSettings().site_name, { body: 'تم تفعيل الإشعارات الفورية بنجاح 🔔' }); } catch {}
                        }
                    }).catch(() => {});
                }
                saveDB();
                showToast('success', enabled ? 'تم تفعيل الإشعارات الفورية بنجاح 🔔' : 'تم إيقاف الإشعارات');
                render();
            });
            document.getElementById('btnSpaNotifMarkRead')?.addEventListener('click', () => {
                (DB.notifications || []).forEach((n) => { n.is_read = 1; });
                saveDB(); showToast('info', 'تم تحديد جميع الإشعارات كمقروءة'); render();
            });
        }

        if (route === 'parent_portal') {
            document.getElementById('btnParentLinkChild')?.addEventListener('click', () => {
                const code = prompt('أدخل كود الطالب المراد ربطه (مثال: STU-1001):');
                if (!code) return;
                const st = DB.students.find((s) => s.serial_number.toUpperCase() === code.trim().toUpperCase());
                if (!st) return showToast('danger', 'لم يتم العثور على طالب بهذا الكود');
                const u = getAuthUser();
                u.linked_student_ids = Array.from(new Set([...(u.linked_student_ids || []), st.id]));
                saveDB(); showToast('success', `تم ربط الطالب «${st.name}» بحسابك بنجاح`); render();
            });
        }

        if (route === 'branches') {
            document.getElementById('branchFilterForm')?.addEventListener('submit', (e) => {
                e.preventDefault(); state.dateFrom = document.getElementById('bfFrom').value; state.dateTo = document.getElementById('bfTo').value; render();
            });
            document.getElementById('btnAddBranch')?.addEventListener('click', () => openBranchModal(null));
            c.querySelectorAll('[data-edit-branch]').forEach((b) => b.addEventListener('click', () => openBranchModal(byId(DB.branches, b.dataset.editBranch))));
            c.querySelectorAll('[data-del-branch]').forEach((b) => b.addEventListener('click', () => confirmAction('هل تريد حذف هذا الفرع؟', () => { DB.branches = DB.branches.filter((x) => x.id !== Number(b.dataset.delBranch)); saveDB(); showToast('success', 'تم حذف الفرع'); render(); })));
            c.querySelectorAll('[data-open-branch-finance]').forEach((b) => b.addEventListener('click', () => { state.financeBranchId = b.dataset.openBranchFinance; location.hash = '#finance'; }));
        }

        if (route === 'groups') {
            document.getElementById('btnAddGroup')?.addEventListener('click', () => openGroupModal(null));
            c.querySelectorAll('[data-edit-group]').forEach((b) => b.addEventListener('click', () => openGroupModal(byId(DB.groups, b.dataset.editGroup))));
            c.querySelectorAll('[data-del-group]').forEach((b) => b.addEventListener('click', () => confirmAction('هل تريد حذف هذه المجموعة؟', () => { DB.groups = DB.groups.filter((x) => x.id !== Number(b.dataset.delGroup)); saveDB(); render(); })));
            c.querySelectorAll('[data-open-group-att]').forEach((b) => b.addEventListener('click', () => { state.attGroupId = Number(b.dataset.openGroupAtt); location.hash = '#attendance'; }));
        }

        if (route === 'students') {
            document.getElementById('btnAddStudent')?.addEventListener('click', () => openStudentModal(null));
            c.querySelectorAll('[data-edit-student]').forEach((b) => b.addEventListener('click', () => openStudentModal(byId(DB.students, b.dataset.editStudent))));
            c.querySelectorAll('[data-del-student]').forEach((b) => b.addEventListener('click', () => confirmAction('هل تريد حذف هذا الطالب؟', () => { DB.students = DB.students.filter((x) => x.id !== Number(b.dataset.delStudent)); saveDB(); render(); })));
            c.querySelectorAll('[data-view-student]').forEach((b) => b.addEventListener('click', () => openStudentProfile(Number(b.dataset.viewStudent))));
        }

        if (route === 'student_codes') {
            document.getElementById('gcFilterGroup')?.addEventListener('change', (e) => { state.codesGroupFilter = e.target.value; render(); });
            c.querySelectorAll('[data-wa-send]').forEach((b) => b.addEventListener('click', () => {
                openWhatsAppCode(b.dataset.waSend, b.dataset.waPhone, b.dataset.waCode, b.dataset.waName, b.dataset.waGroup);
            }));
            c.querySelectorAll('[data-copy-code]').forEach((b) => b.addEventListener('click', () => {
                navigator.clipboard?.writeText(b.dataset.copyCode).catch(() => {});
                showToast('success', 'تم نسخ الكود: ' + b.dataset.copyCode);
            }));
            document.getElementById('btnOpenSendNotif')?.addEventListener('click', () => {
                openModal(`
                    <div class="modal-header"><h5 class="modal-title fw-bold"><i class="fas fa-bell text-success me-1"></i> إرسال إشعار للطلاب وأولياء الأمور</h5><button type="button" class="btn-close" data-bs-dismiss="modal"></button></div>
                    <form id="mSendNotifForm"><div class="modal-body">
                        <div class="row g-2 mb-3">
                            <div class="col-6"><label class="form-label fw-bold">الفئة المستهدفة</label><select name="target_role" class="form-select"><option value="all">الطلاب وأولياء الأمور معاً</option><option value="student">الطلاب فقط</option><option value="parent">أولياء الأمور فقط</option></select></div>
                            <div class="col-6"><label class="form-label fw-bold">المجموعة</label><select name="group_id" class="form-select"><option value="">كل المجموعات</option>${DB.groups.map((g) => `<option value="${g.id}">${esc(g.name)}</option>`).join('')}</select></div>
                        </div>
                        <div class="mb-3"><label class="form-label fw-bold">عنوان الإشعار *</label><input name="title" class="form-control" placeholder="مثال: موعد الامتحان الأسبوعي" required></div>
                        <div><label class="form-label fw-bold">نص الإشعار *</label><textarea name="body" class="form-control" rows="3" placeholder="اكتب تفاصيل التنبيه هنا..." required></textarea></div>
                    </div><div class="modal-footer"><button type="button" class="btn btn-light" data-bs-dismiss="modal">إلغاء</button><button type="submit" class="btn btn-success fw-bold"><i class="fas fa-paper-plane me-1"></i> إرسال الإشعار الآن</button></div></form>`);
                document.getElementById('mSendNotifForm').addEventListener('submit', (ev) => {
                    ev.preventDefault();
                    const fd = new FormData(ev.target);
                    const gid = fd.get('group_id') ? Number(fd.get('group_id')) : null;
                    pushNotification({ title: String(fd.get('title')).trim(), body: String(fd.get('body')).trim(), kind: 'announcements', group_id: gid, target_role: String(fd.get('target_role') || 'all') });
                    addLog('notification_sent', `إرسال إشعار: ${fd.get('title')}`);
                    saveDB(); closeModal(); showToast('success', 'تم إرسال الإشعار للطلاب وأولياء الأمور المفعّلين 🔔');
                });
            });
            document.getElementById('genCodeForm')?.addEventListener('submit', (e) => {
                e.preventDefault();
                const gid = Number(document.getElementById('gcGroup').value);
                const grp = byId(DB.groups, gid);
                const name = document.getElementById('gcName').value.trim();
                const phone = document.getElementById('gcPhone').value.trim();
                const parent_phone = document.getElementById('gcParentPhone').value.trim();
                if (!gid || !name) return;
                const serial = generateGroupStudentCode(gid);
                const stu = {
                    id: nextId(DB.students),
                    serial_number: serial,
                    name, phone, parent_phone,
                    group_id: gid,
                    branch_id: grp?.branch_id || DB.branches[0]?.id || 1,
                    billing_type: grp?.billing_type || 'monthly',
                    discount_type: 'none', discount_value: 0,
                };
                DB.students.unshift(stu);
                state.lastGeneratedCode = { serial_number: serial, name, phone, parent_phone, group_name: grp?.name || '' };
                addLog('student_code_generated', `توليد كود طالب جديد ${serial} للطالب «${name}» في مجموعة ${grp?.name || ''}`);
                saveDB();
                showToast('success', `تم إصدار الكود التلقائي: ${serial}`);
                render();
            });
        }

        if (route === 'teachers') {
            document.getElementById('btnAddTeacher')?.addEventListener('click', () => openTeacherModal(null));
            c.querySelectorAll('[data-edit-teacher]').forEach((b) => b.addEventListener('click', () => openTeacherModal(byId(DB.teachers, b.dataset.editTeacher))));
            c.querySelectorAll('[data-del-teacher]').forEach((b) => b.addEventListener('click', () => confirmAction('هل تريد حذف هذا المدرس؟', () => { DB.teachers = DB.teachers.filter((x) => x.id !== Number(b.dataset.delTeacher)); saveDB(); render(); })));
        }

        if (route === 'rooms') {
            document.getElementById('btnAddRoom')?.addEventListener('click', () => openRoomModal(null));
            c.querySelectorAll('[data-edit-room]').forEach((b) => b.addEventListener('click', () => openRoomModal(byId(DB.rooms, b.dataset.editRoom))));
            c.querySelectorAll('[data-del-room]').forEach((b) => b.addEventListener('click', () => confirmAction('هل تريد حذف هذه القاعة؟', () => { DB.rooms = DB.rooms.filter((x) => x.id !== Number(b.dataset.delRoom)); saveDB(); render(); })));
        }

        if (route === 'schedule') {
            document.getElementById('btnAddSchedule')?.addEventListener('click', () => openScheduleModal());
            c.querySelectorAll('[data-del-schedule]').forEach((b) => b.addEventListener('click', () => confirmAction('هل تريد حذف هذا الموعد؟', () => { DB.schedules = DB.schedules.filter((x) => x.id !== Number(b.dataset.delSchedule)); saveDB(); render(); })));
        }

        if (route === 'attendance') {
            document.getElementById('attGroupSel')?.addEventListener('change', (e) => { state.attGroupId = Number(e.target.value); render(); });
            document.getElementById('attLectureSel')?.addEventListener('change', (e) => { state.attLectureId = Number(e.target.value); render(); });
            document.getElementById('btnAddLecture')?.addEventListener('click', () => {
                const title = prompt('عنوان المحاضرة الجديدة:', 'محاضرة ' + todayISO());
                if (!title) return;
                const lid = nextId(DB.lectures);
                DB.lectures.push({ id: lid, group_id: state.attGroupId, title, lecture_date: todayISO() });
                state.attLectureId = lid;
                saveDB(); showToast('success', 'تم فتح المحاضرة'); render();
            });
            document.getElementById('spaScanInput')?.addEventListener('keydown', (e) => {
                if (e.key !== 'Enter') return;
                e.preventDefault();
                const code = e.target.value.trim().toUpperCase();
                e.target.value = '';
                const st = DB.students.find((s) => s.serial_number.toUpperCase() === code);
                if (!st) return showToast('danger', 'لم يتم العثور على طالب بالكود: ' + code);
                markAtt(st.id, st.group_id === state.attGroupId ? 'present' : 'compensatory');
            });
            c.querySelectorAll('[data-mark-att]').forEach((b) => b.addEventListener('click', () => {
                const [sid, st] = b.dataset.markAtt.split(':');
                markAtt(Number(sid), st);
            }));
        }

        if (route === 'exams') {
            document.getElementById('btnAddExam')?.addEventListener('click', () => openExamModal());
            c.querySelectorAll('[data-open-exam-grades]').forEach((b) => b.addEventListener('click', () => { state.gradeExamId = Number(b.dataset.openExamGrades); location.hash = '#grades'; }));
            c.querySelectorAll('[data-del-exam]').forEach((b) => b.addEventListener('click', () => confirmAction('هل تريد حذف هذا الامتحان؟', () => { DB.exams = DB.exams.filter((x) => x.id !== Number(b.dataset.delExam)); saveDB(); render(); })));
        }

        if (route === 'grades') {
            document.getElementById('gradeExamSel')?.addEventListener('change', (e) => { state.gradeExamId = Number(e.target.value); render(); });
            document.getElementById('btnSaveAllGrades')?.addEventListener('click', () => {
                const examObj = byId(DB.exams, state.gradeExamId);
                c.querySelectorAll('.spa-grade-inp').forEach((inp) => {
                    if (inp.value === '') return;
                    const sid = Number(inp.dataset.sid), val = Number(inp.value);
                    const ex = DB.grades.find((g) => g.exam_id === state.gradeExamId && g.student_id === sid);
                    if (ex) ex.grade = val;
                    else DB.grades.push({ id: nextId(DB.grades), exam_id: state.gradeExamId, student_id: sid, grade: val });
                    if (examObj) {
                        pushNotification({ title: `تم رصد درجة: ${examObj.name}`, body: `الدرجة المسجّلة: ${val} / ${examObj.max_grade}`, kind: 'grades', student_id: sid, target_role: 'all' });
                    }
                });
                saveDB(); showToast('success', 'تم حفظ الدرجات وإرسال الإشعارات لبوابة الطالب وولي الأمر 🔔'); render();
            });
        }

        if (route === 'finance') {
            document.getElementById('finBranchSel')?.addEventListener('change', (e) => { state.financeBranchId = e.target.value; render(); });
            c.querySelectorAll('[data-fin-tab]').forEach((b) => b.addEventListener('click', () => { state.financeTab = b.dataset.finTab; render(); }));
            document.getElementById('btnAddInvoice')?.addEventListener('click', () => openInvoiceModal());
            document.getElementById('btnAddExpense')?.addEventListener('click', () => openExpenseModal());
            c.querySelectorAll('[data-pay-inv]').forEach((b) => b.addEventListener('click', () => openPayModal(Number(b.dataset.payInv))));
            c.querySelectorAll('[data-void-pay]').forEach((b) => b.addEventListener('click', async () => {
                const code = prompt('أدخل كلمة السر السرية لإلغاء الإيصال:');
                if (!(await verifySecretPassword(code))) return showToast('danger', 'كلمة السر غير صحيحة');
                const p = byId(DB.payments, b.dataset.voidPay);
                if (p) {
                    p.is_void = 1;
                    const inv = byId(DB.invoices, p.invoice_id);
                    if (inv) { inv.paid_amount = Math.max(0, inv.paid_amount - p.amount); inv.status = inv.paid_amount <= 0 ? 'unpaid' : 'partial'; }
                    addLog('payment_voided', `إلغاء الإيصال ${p.receipt_number}`, 'danger');
                    saveDB(); showToast('warning', 'تم إلغاء الإيصال'); render();
                }
            }));
            c.querySelectorAll('[data-del-exp]').forEach((b) => b.addEventListener('click', () => confirmAction('حذف المصروف؟', () => { DB.expenses = DB.expenses.filter((x) => x.id !== Number(b.dataset.delExp)); saveDB(); render(); })));
        }

        if (route === 'payouts') {
            document.getElementById('poTeacherSel')?.addEventListener('change', (e) => { state.payoutTeacherId = Number(e.target.value); render(); });
            const f = document.getElementById('poForm');
            if (f) {
                const base = Number(f.dataset.base || 0);
                const recalc = () => {
                    const b = Number(document.getElementById('poBonus').value || 0);
                    const d = Number(document.getElementById('poDed').value || 0);
                    document.getElementById('poPaid').value = Math.max(0, Math.round((base + b - d) * 100) / 100);
                };
                document.getElementById('poBonus').addEventListener('input', recalc);
                document.getElementById('poDed').addEventListener('input', recalc);
                f.addEventListener('submit', (e) => {
                    e.preventDefault();
                    const t = byId(DB.teachers, state.payoutTeacherId);
                    const paid = Number(document.getElementById('poPaid').value || 0);
                    if (paid <= 0) return;
                    DB.payouts.unshift({ id: nextId(DB.payouts), teacher_id: t.id, branch_id: t.branch_id, base_amount: base, bonus: Number(document.getElementById('poBonus').value || 0), deduction: Number(document.getElementById('poDed').value || 0), paid_amount: paid, paid_at: todayISO() });
                    addLog('teacher_payout', `صرف ${money(paid)} للمدرس ${t.name}`);
                    saveDB(); showToast('success', 'تم تسجيل الصرف بنجاح'); render();
                });
            }
        }

        if (route === 'users') {
            document.getElementById('btnAddUser')?.addEventListener('click', () => openUserPermModal(null));
            c.querySelectorAll('[data-edit-user]').forEach((b) => b.addEventListener('click', () => openUserPermModal(byId(DB.users, b.dataset.editUser))));
            c.querySelectorAll('[data-del-user]').forEach((b) => b.addEventListener('click', () => confirmAction('حذف المستخدم؟', () => { DB.users = DB.users.filter((x) => x.id !== Number(b.dataset.delUser)); saveDB(); render(); })));
        }

        if (route === 'site_admin') {
            document.getElementById('spaSiteUnlockForm')?.addEventListener('submit', async (e) => {
                e.preventDefault();
                const pwd = document.getElementById('spaSiteSecretPass').value;
                if (await verifySecretPassword(pwd)) {
                    sessionStorage.setItem(SITE_ADMIN_UNLOCK_KEY, '1');
                    addLog('site_admin_unlocked', 'فتح لوحة إدارة الموقع بالكامل');
                    showToast('success', 'تم فتح لوحة إدارة الموقع بنجاح');
                    render();
                } else {
                    addLog('site_admin_unlock_failed', 'محاولة فتح لوحة إدارة الموقع بكلمة سر خاطئة', 'warning');
                    showToast('danger', 'كلمة السر السرية غير صحيحة');
                }
            });
            document.getElementById('btnLockSiteAdmin')?.addEventListener('click', () => {
                sessionStorage.removeItem(SITE_ADMIN_UNLOCK_KEY);
                showToast('info', 'تم قفل لوحة إدارة الموقع');
                render();
            });
            document.getElementById('spaSiteIdentityForm')?.addEventListener('submit', (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                const s = getSettings();
                s.site_name = String(fd.get('site_name') || DEFAULT_SETTINGS.site_name).trim();
                s.teacher_name = String(fd.get('teacher_name') || DEFAULT_SETTINGS.teacher_name).trim();
                s.login_subtitle = String(fd.get('login_subtitle') || '').trim();
                s.contact_phone = String(fd.get('contact_phone') || '').trim();
                s.contact_address = String(fd.get('contact_address') || '').trim();
                s.theme_preset = String(fd.get('theme_preset') || 'biology');
                s.logo_icon = String(fd.get('logo_icon') || 'fa-dna');
                s.announcement = String(fd.get('announcement') || '').trim();
                addLog('site_settings_updated', 'تحديث هوية وألوان المنصة من لوحة إدارة الموقع');
                saveDB();
                showToast('success', 'تم حفظ وتطبيق الهوية والألوان فوراً');
                render();
            });
            document.getElementById('spaSiteLoginForm')?.addEventListener('submit', (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                const s = getSettings();
                s.login_title = String(fd.get('login_title') || s.site_name).trim();
                s.login_subtitle = String(fd.get('login_subtitle') || '').trim();
                s.login_btn_text = String(fd.get('login_btn_text') || 'دخول للمنصة').trim();
                s.login_footer_note = String(fd.get('login_footer_note') || '').trim();
                s.reg_notice_text = String(fd.get('reg_notice_text') || '').trim();
                s.login_bg_style = String(fd.get('login_bg_style') || 'gradient');
                s.show_register_tab = fd.get('show_register_tab') === '1';
                s.require_parent_phone = fd.get('require_parent_phone') === '1';
                addLog('site_login_updated', 'تحديث إعدادات وتصميم صفحة تسجيل الدخول من لوحة إدارة الموقع');
                saveDB();
                showToast('success', 'تم حفظ وتطبيق تعديلات صفحة تسجيل الدخول');
                render();
            });
            document.getElementById('spaSiteRulesForm')?.addEventListener('submit', (e) => {
                e.preventDefault();
                const fd = new FormData(e.target);
                const s = getSettings();
                s.allow_student_reg = fd.get('allow_student_reg') === '1';
                s.allow_parent_reg = fd.get('allow_parent_reg') === '1';
                s.require_student_code = fd.get('require_student_code') === '1';
                s.maintenance_mode = fd.get('maintenance_mode') === '1';
                s.max_absences = Math.max(1, Number(fd.get('max_absences') || 3));
                s.currency = String(fd.get('currency') || 'ج.م').trim();
                addLog('site_rules_updated', 'تحديث قواعد التسجيل والنظام من لوحة إدارة الموقع');
                saveDB();
                showToast('success', 'تم حفظ قواعد النظام بنجاح');
                render();
            });
            c.querySelectorAll('.spa-quick-pwd-form').forEach((f) => f.addEventListener('submit', (e) => {
                e.preventDefault();
                const uid = Number(f.dataset.uid);
                const newPw = f.querySelector('input[name="new_password"]').value.trim();
                const u = byId(DB.users, uid);
                if (u && newPw.length >= 4) {
                    u.password = newPw;
                    addLog('admin_password_reset', `تغيير كلمة مرور المستخدم ${u.username} من لوحة إدارة الموقع`, 'warning');
                    saveDB();
                    f.reset();
                    showToast('success', `تم تحديث كلمة مرور ${u.full_name} بنجاح`);
                }
            }));
            c.querySelectorAll('[data-site-toggle-user]').forEach((b) => b.addEventListener('click', () => {
                const u = byId(DB.users, b.dataset.siteToggleUser);
                if (!u || u.id === getAuthUser()?.id) return;
                u.is_active = u.is_active ? 0 : 1;
                addLog('admin_user_toggle', `تغيير حالة الحساب ${u.username} إلى ${u.is_active ? 'نشط' : 'موقوف'}`);
                saveDB();
                showToast('success', 'تم تحديث حالة الحساب');
                render();
            }));
            document.getElementById('btnSiteBackupExport')?.addEventListener('click', () => document.getElementById('btnExportBackup')?.click());
            document.getElementById('siteBackupRestoreInput')?.addEventListener('change', (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = () => {
                    try {
                        const parsed = JSON.parse(reader.result);
                        if (!Array.isArray(parsed.branches) || !Array.isArray(parsed.users)) throw new Error('invalid');
                        DB = parsed;
                        DB.settings = { ...DEFAULT_SETTINGS, ...(DB.settings || {}) };
                        saveDB(); showToast('success', 'تمت استعادة النسخة الاحتياطية بنجاح'); render();
                    } catch { showToast('danger', 'ملف النسخة الاحتياطية غير صالح'); }
                };
                reader.readAsText(file);
            });
            document.getElementById('btnSiteWipeNow')?.addEventListener('click', () => document.getElementById('btnOpenWipeModal')?.click());
        }

        if (route === 'security_2fa') {
            const box = document.getElementById('spaQrBox');
            const u = getAuthUser();
            if (box && window.QRCode) new QRCode(box, { text: `otpauth://totp/BioPlatform:${u.email}?secret=${u.totp_secret || 'JBSWY3DPEHPK3PXP'}&issuer=BioPlatform`, width: 170, height: 170 });
            document.getElementById('btnEnable2FA')?.addEventListener('click', () => { u.totp_enabled = 1; addLog('2fa_enabled', 'تفعيل المصادقة الثنائية 2FA'); saveDB(); showToast('success', 'تم تفعيل 2FA'); render(); });
            document.getElementById('btnDisable2FA')?.addEventListener('click', () => { u.totp_enabled = 0; addLog('2fa_disabled', 'تعطيل المصادقة الثنائية', 'warning'); saveDB(); showToast('warning', 'تم تعطيل 2FA'); render(); });
        }
    }

    async function markAtt(sid, status) {
        const prevAbs = DB.attendance.filter((a) => a.student_id === sid && a.status === 'absent' && a.lecture_id !== state.attLectureId).length;
        if ((status === 'present' || status === 'compensatory') && prevAbs >= MAX_ABSENCES) {
            const code = prompt(`تجاوز الطالب الحد المسموح للغياب (${prevAbs}). أدخل كلمة السر السرية للسماح:`);
            if (!(await verifySecretPassword(code))) return showToast('danger', 'كلمة السر غير صحيحة');
            addLog('attendance_override', `سماح بالحضور بكود التجاوز للطالب #${sid}`, 'warning');
        }
        const ex = DB.attendance.find((a) => a.lecture_id === state.attLectureId && a.student_id === sid);
        if (ex) ex.status = status;
        else DB.attendance.push({ lecture_id: state.attLectureId, student_id: sid, status });
        const lecObj = byId(DB.lectures, state.attLectureId);
        const stuObj = byId(DB.students, sid);
        const stAr = { present: 'حاضر ✓', absent: 'غائب ✗', excused: 'غياب بعذر', compensatory: 'حضور تعويضي' }[status] || status;
        if (lecObj && stuObj) {
            pushNotification({ title: `تحديث الحضور: ${stAr}`, body: `الطالب/ة ${stuObj.name} — ${lecObj.title}`, kind: 'attendance', student_id: sid, group_id: lecObj.group_id, target_role: 'all' });
        }
        saveDB(); showToast('success', 'تم تسجيل الحضور وإرسال الإشعار لبوابة الطالب وولي الأمر 🔔'); render();
    }

    // ==================== MODALS ====================
    function openUserPermModal(u) {
        const curPerms = u ? (u.permissions || []) : [...ROLE_PRESETS.secretary.permissions];
        const curRole = u ? u.role : 'secretary';
        const actLabel = { view: 'عرض', create: 'إضافة', edit: 'تعديل', delete: 'حذف' };
        openModal(`
            <div class="modal-header"><h5 class="modal-title fw-bold">${u ? 'تعديل المستخدم والصلاحيات: ' + esc(u.full_name) : 'إنشاء مستخدم جديد (مسؤول / سكرتير / معلم / طالب / ولي أمر)'}</h5><button type="button" class="btn-close" data-bs-dismiss="modal"></button></div>
            <form id="userPermForm"><div class="modal-body">
                <div class="row g-2 mb-3">
                    <div class="col-md-4"><label class="form-label">الاسم الكامل *</label><input name="full_name" class="form-control" value="${esc(u?.full_name || '')}" required></div>
                    <div class="col-md-4"><label class="form-label">اسم المستخدم *</label><input name="username" class="form-control" value="${esc(u?.username || '')}" required></div>
                    <div class="col-md-4"><label class="form-label">البريد الإلكتروني *</label><input type="email" name="email" class="form-control" value="${esc(u?.email || '')}" required></div>
                </div>
                <div class="row g-2 mb-3">
                    <div class="col-md-3"><label class="form-label">كلمة المرور ${u ? '(اتركها فارغة للإبقاء)' : '*'}</label><input type="password" name="password" class="form-control" ${u ? '' : 'required'}></div>
                    <div class="col-md-3"><label class="form-label">الدور (قالب صلاحيات)</label>
                        <select name="role" id="upRoleSel" class="form-select">${Object.entries(ROLE_PRESETS).map(([k, v]) => `<option value="${k}" ${curRole === k ? 'selected' : ''}>${esc(v.label)}</option>`).join('')}</select>
                    </div>
                    <div class="col-md-3"><label class="form-label">رقم الهاتف</label><input name="phone" class="form-control" value="${esc(u?.phone || '')}"></div>
                    <div class="col-md-3"><label class="form-label">ربط بطالب (للطالب/ولي الأمر)</label>
                        <select name="student_id" class="form-select"><option value="">-- لا يوجد --</option>${DB.students.map((s) => `<option value="${s.id}" ${Number(u?.student_id) === s.id || (u?.linked_student_ids || []).includes(s.id) ? 'selected' : ''}>${esc(s.serial_number)} — ${esc(s.name)}</option>`).join('')}</select>
                    </div>
                </div>
                <div class="d-flex justify-content-between align-items-center mb-2">
                    <div class="form-check form-switch"><input class="form-check-input" type="checkbox" name="is_active" id="upActive" ${!u || u.is_active ? 'checked' : ''}><label class="form-check-label small fw-bold" for="upActive">حساب نشط</label></div>
                    <div class="d-flex gap-1">
                        <button type="button" class="btn btn-sm btn-outline-primary" id="btnPermAll">تحديد الكل</button>
                        <button type="button" class="btn btn-sm btn-outline-secondary" id="btnPermNone">إلغاء الكل</button>
                    </div>
                </div>
                <div class="border rounded-3 p-2" style="max-height:260px;overflow:auto;background:var(--bg-subtle)" id="permMatrixBox">
                    <table class="table table-sm perm-matrix-table mb-0"><tbody>
                        ${PERM_MODULES.map((m) => `<tr><td class="fw-bold" style="width:34%">${m.label}</td><td><div class="d-flex flex-wrap gap-3">${m.actions.map((a) => {
                            const val = `${m.key}.${a}`;
                            return `<label class="form-check-label small"><input type="checkbox" class="form-check-input me-1 perm-cb" value="${val}" ${curPerms.includes(val) ? 'checked' : ''}>${actLabel[a] || a}</label>`;
                        }).join('')}</div></td></tr>`).join('')}
                    </tbody></table>
                </div>
            </div><div class="modal-footer"><button type="button" class="btn btn-light" data-bs-dismiss="modal">إلغاء</button><button type="submit" class="btn btn-primary"><i class="fas fa-save me-1"></i> حفظ الصلاحيات والمستخدم</button></div></form>`, 'modal-lg');

        const box = document.getElementById('permMatrixBox');
        document.getElementById('upRoleSel').addEventListener('change', (e) => {
            const preset = ROLE_PRESETS[e.target.value]?.permissions || [];
            box.querySelectorAll('.perm-cb').forEach((cb) => { cb.checked = preset.includes(cb.value); });
        });
        document.getElementById('btnPermAll').addEventListener('click', () => box.querySelectorAll('.perm-cb').forEach((cb) => { cb.checked = true; }));
        document.getElementById('btnPermNone').addEventListener('click', () => box.querySelectorAll('.perm-cb').forEach((cb) => { cb.checked = false; }));
        box.addEventListener('change', (e) => {
            const cb = e.target;
            if (!cb.classList.contains('perm-cb')) return;
            const [mod, act] = cb.value.split('.');
            if (cb.checked && act !== 'view') {
                const v = box.querySelector(`.perm-cb[value="${mod}.view"]`);
                if (v) v.checked = true;
            }
            if (!cb.checked && act === 'view') {
                box.querySelectorAll(`.perm-cb[value^="${mod}."]`).forEach((o) => { o.checked = false; });
            }
        });

        document.getElementById('userPermForm').addEventListener('submit', (e) => {
            e.preventDefault();
            const fd = new FormData(e.target);
            const perms = Array.from(box.querySelectorAll('.perm-cb:checked')).map((cb) => cb.value);
            const role = fd.get('role');
            const sid = fd.get('student_id') ? Number(fd.get('student_id')) : null;
            const obj = {
                id: u ? u.id : nextId(DB.users),
                full_name: fd.get('full_name'),
                username: fd.get('username'),
                email: fd.get('email'),
                password: fd.get('password') ? fd.get('password') : (u ? u.password : '123456'),
                role,
                phone: fd.get('phone'),
                student_id: role === 'student' ? sid : null,
                linked_student_ids: role === 'parent' && sid ? Array.from(new Set([...(u?.linked_student_ids || []), sid])) : (u?.linked_student_ids || []),
                permissions: perms,
                is_active: fd.get('is_active') ? 1 : 0,
                totp_enabled: u ? u.totp_enabled : 0,
            };
            if (u) Object.assign(u, obj); else DB.users.push(obj);
            addLog('permissions_updated', `تحديث حساب وصلاحيات «${obj.full_name}» (${perms.length} صلاحية)`);
            saveDB(); closeModal(); showToast('success', 'تم حفظ المستخدم والصلاحيات فوراً'); render();
        });
    }

    function openBranchModal(b) {
        openModal(`
            <div class="modal-header"><h5 class="modal-title fw-bold">${b ? 'تعديل بيانات الفرع' : 'إضافة فرع جديد'}</h5><button type="button" class="btn-close" data-bs-dismiss="modal"></button></div>
            <form id="mForm"><div class="modal-body">
                <div class="mb-3"><label class="form-label">اسم الفرع *</label><input name="name" class="form-control" value="${esc(b?.name || '')}" required></div>
                <div class="mb-3"><label class="form-label">العنوان</label><input name="address" class="form-control" value="${esc(b?.address || '')}"></div>
                <div class="row g-2 mb-3"><div class="col-6"><label class="form-label">الهاتف</label><input name="phone" class="form-control" value="${esc(b?.phone || '')}"></div><div class="col-6"><label class="form-label">مسؤول الفرع</label><input name="manager_name" class="form-control" value="${esc(b?.manager_name || '')}"></div></div>
                <div class="form-check form-switch"><input class="form-check-input" type="checkbox" name="is_active" ${!b || b.is_active ? 'checked' : ''}><label class="form-check-label small fw-bold">فرع نشط</label></div>
            </div><div class="modal-footer"><button type="button" class="btn btn-light" data-bs-dismiss="modal">إلغاء</button><button type="submit" class="btn btn-primary">حفظ</button></div></form>`);
        document.getElementById('mForm').addEventListener('submit', (e) => {
            e.preventDefault();
            const fd = new FormData(e.target);
            const obj = { id: b ? b.id : nextId(DB.branches), name: fd.get('name'), address: fd.get('address'), phone: fd.get('phone'), manager_name: fd.get('manager_name'), is_active: fd.get('is_active') ? 1 : 0 };
            if (b) Object.assign(b, obj); else DB.branches.push(obj);
            saveDB(); closeModal(); showToast('success', 'تم حفظ الفرع'); render();
        });
    }

    function openGroupModal(g) {
        openModal(`
            <div class="modal-header"><h5 class="modal-title fw-bold">${g ? 'تعديل المجموعة' : 'إضافة مجموعة جديدة'}</h5><button type="button" class="btn-close" data-bs-dismiss="modal"></button></div>
            <form id="mForm"><div class="modal-body">
                <div class="row g-2 mb-3">
                    <div class="col-8"><label class="form-label">اسم المجموعة *</label><input name="name" class="form-control" value="${esc(g?.name || '')}" required></div>
                    <div class="col-4"><label class="form-label">رمز الكود (Prefix)</label><input name="code_prefix" class="form-control text-uppercase" value="${esc(g?.code_prefix || 'G' + nextId(DB.groups))}" placeholder="G1"></div>
                </div>
                <div class="mb-3"><label class="form-label">الوصف</label><input name="description" class="form-control" value="${esc(g?.description || '')}"></div>
                <div class="row g-2 mb-3">
                    <div class="col-6"><label class="form-label">الفرع</label><select name="branch_id" class="form-select">${DB.branches.map((x) => `<option value="${x.id}" ${g?.branch_id === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('') || '<option value="0">افتراضي</option>'}</select></div>
                    <div class="col-6"><label class="form-label">المدرس</label><select name="teacher_id" class="form-select">${DB.teachers.map((x) => `<option value="${x.id}" ${g?.teacher_id === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('') || '<option value="0">افتراضي</option>'}</select></div>
                </div>
                <div class="row g-2">
                    <div class="col-6"><label class="form-label">القاعة</label><select name="room_id" class="form-select">${DB.rooms.map((x) => `<option value="${x.id}" ${g?.room_id === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('') || '<option value="0">افتراضي</option>'}</select></div>
                    <div class="col-6"><label class="form-label">الرسوم (ج.م)</label><input type="number" name="default_fee" class="form-control" value="${g?.default_fee ?? 300}"></div>
                </div>
            </div><div class="modal-footer"><button type="button" class="btn btn-light" data-bs-dismiss="modal">إلغاء</button><button type="submit" class="btn btn-primary">حفظ</button></div></form>`);
        document.getElementById('mForm').addEventListener('submit', (e) => {
            e.preventDefault();
            const fd = new FormData(e.target);
            const id = g ? g.id : nextId(DB.groups);
            const prefix = (fd.get('code_prefix') || `G${id}`).toString().trim().toUpperCase().replace(/[^A-Z0-9]/g, '') || `G${id}`;
            const obj = { id, code_prefix: prefix, name: fd.get('name'), description: fd.get('description'), branch_id: Number(fd.get('branch_id')), teacher_id: Number(fd.get('teacher_id')), room_id: Number(fd.get('room_id')), billing_type: 'monthly', default_fee: Number(fd.get('default_fee')) };
            if (g) Object.assign(g, obj); else DB.groups.push(obj);
            saveDB(); closeModal(); showToast('success', 'تم حفظ المجموعة'); render();
        });
    }

    function openStudentModal(s) {
        openModal(`
            <div class="modal-header"><h5 class="modal-title fw-bold">${s ? 'تعديل الطالب' : 'تسجيل طالب جديد'}</h5><button type="button" class="btn-close" data-bs-dismiss="modal"></button></div>
            <form id="mForm"><div class="modal-body">
                <div class="mb-3"><label class="form-label">اسم الطالب *</label><input name="name" class="form-control" value="${esc(s?.name || '')}" required></div>
                <div class="row g-2 mb-3">
                    <div class="col-6"><label class="form-label">هاتف الطالب</label><input name="phone" class="form-control" value="${esc(s?.phone || '')}"></div>
                    <div class="col-6"><label class="form-label">هاتف ولي الأمر (للربط التلقائي)</label><input name="parent_phone" class="form-control" value="${esc(s?.parent_phone || '')}"></div>
                </div>
                <div class="row g-2">
                    <div class="col-6"><label class="form-label">الفرع</label><select name="branch_id" class="form-select">${DB.branches.map((x) => `<option value="${x.id}" ${s?.branch_id === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('') || '<option value="0">افتراضي</option>'}</select></div>
                    <div class="col-6"><label class="form-label">المجموعة</label><select name="group_id" class="form-select">${DB.groups.map((x) => `<option value="${x.id}" ${s?.group_id === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('') || '<option value="0">بدون مجموعة</option>'}</select></div>
                </div>
            </div><div class="modal-footer"><button type="button" class="btn btn-light" data-bs-dismiss="modal">إلغاء</button><button type="submit" class="btn btn-primary">حفظ</button></div></form>`);
        document.getElementById('mForm').addEventListener('submit', (e) => {
            e.preventDefault();
            const fd = new FormData(e.target);
            const id = s ? s.id : nextId(DB.students);
            const gid = Number(fd.get('group_id'));
            const serial = s ? s.serial_number : generateGroupStudentCode(gid);
            const obj = { id, serial_number: serial, name: fd.get('name'), phone: fd.get('phone'), parent_phone: fd.get('parent_phone'), branch_id: Number(fd.get('branch_id')), group_id: gid, billing_type: 'monthly', discount_type: 'none', discount_value: 0 };
            if (s) Object.assign(s, obj); else DB.students.push(obj);
            saveDB(); closeModal(); showToast('success', 'تم حفظ بيانات الطالب'); render();
        });
    }

    function renderSiteAdmin() {
        if (!isSiteAdminUnlocked()) {
            return `
            <div class="row justify-content-center my-4">
                <div class="col-md-6 col-lg-5">
                    <div class="card border-0 shadow-sm">
                        <div class="card-body p-4 text-center">
                            <div class="confirm-icon-ring mx-auto mb-3" style="background:var(--accent-soft);color:var(--navy-800)">
                                <i class="fas fa-vault fa-lg"></i>
                            </div>
                            <h4 class="fw-bold mb-1" style="color:var(--navy-900)">لوحة إدارة الموقع بالكامل</h4>
                            <p class="text-muted small mb-4">هذه الصفحة محمية بكلمة سر سرية للتحكم الكامل في هوية المنصة، الألوان، قواعد التسجيل، كلمات المرور، النسخ الاحتياطي، وتصفير البيانات.</p>
                            <form id="spaSiteUnlockForm">
                                <div class="mb-3 text-start">
                                    <label class="form-label fw-bold" for="spaSiteSecretPass">كلمة السر السرية *</label>
                                    <input type="password" id="spaSiteSecretPass" class="form-control text-center fw-bold py-2" placeholder="أدخل كلمة السر لفتح اللوحة" autocomplete="off" autofocus required>
                                </div>
                                <button type="submit" class="btn btn-primary w-100 py-2 fw-bold">
                                    <i class="fas fa-unlock-keyhole me-1"></i> فتح لوحة إدارة الموقع
                                </button>
                            </form>
                        </div>
                    </div>
                </div>
            </div>`;
        }

        const s = getSettings();
        const curUser = getAuthUser();
        const quickCards = [
            ['الفروع', DB.branches.length, 'fa-building', '#branches'],
            ['المجموعات', DB.groups.length, 'fa-users', '#groups'],
            ['الطلاب', DB.students.length, 'fa-user-graduate', '#students'],
            ['أكواد الطلاب', DB.students.length, 'fa-id-badge', '#student_codes'],
            ['المدرسون', DB.teachers.length, 'fa-chalkboard-user', '#teachers'],
            ['القاعات', DB.rooms.length, 'fa-door-open', '#rooms'],
            ['المحاضرات', DB.lectures.length, 'fa-clipboard-check', '#attendance'],
            ['الامتحانات', DB.exams.length, 'fa-file-lines', '#exams'],
            ['الفواتير', DB.invoices.length, 'fa-coins', '#finance'],
            ['المستخدمون', DB.users.length, 'fa-user-shield', '#users'],
            ['سجل الحماية', DB.security_logs.length, 'fa-shield-halved', '#security_logs'],
            ['الجدول', DB.schedules.length, 'fa-calendar-week', '#schedule'],
        ];
        const icons = [
            ['fa-dna', 'حمض نووي DNA — أحياء'],
            ['fa-microscope', 'ميكروسكوب — علوم'],
            ['fa-leaf', 'ورقة شجر — بيئة'],
            ['fa-flask', 'دورق كيمياء وعلوم'],
            ['fa-graduation-cap', 'قبعة تخرج أكاديمية'],
            ['fa-book-open', 'كتاب مفتوح'],
        ];

        return `
        <div class="page-head">
            <div>
                <h5><i class="fas fa-sliders text-success me-1"></i> غرفة التحكم الشاملة — إدارة الموقع بكل تفاصيله</h5>
                <small>تحكم فوري في الهوية والألوان وقواعد التسجيل والحسابات والنسخ الاحتياطي والتصفير الكامل</small>
            </div>
            <div class="d-flex gap-2">
                <button type="button" class="btn btn-outline-success btn-sm fw-bold" id="btnSiteBackupExport"><i class="fas fa-download me-1"></i> تصدير نسخة احتياطية</button>
                <button type="button" class="btn btn-outline-danger btn-sm fw-bold" id="btnLockSiteAdmin"><i class="fas fa-lock me-1"></i> قفل اللوحة</button>
            </div>
        </div>

        <div class="row g-2 mb-4">
            ${quickCards.map(([lbl, cnt, ic, href]) => `
            <div class="col-6 col-sm-4 col-md-3 col-xl-2">
                <a href="${href}" class="card text-decoration-none h-100 border-0 shadow-xs">
                    <div class="card-body py-2 px-3 d-flex align-items-center justify-content-between">
                        <div><div class="small text-muted">${lbl}</div><div class="fs-5 fw-bold" style="color:var(--navy-900)">${cnt}</div></div>
                        <i class="fas ${ic} text-success opacity-75 fs-5"></i>
                    </div>
                </a>
            </div>`).join('')}
        </div>

        <ul class="nav nav-tabs mb-3" role="tablist">
            <li class="nav-item"><button class="nav-link active fw-bold" data-bs-toggle="tab" data-bs-target="#spaTabIdentity" type="button"><i class="fas fa-palette me-1"></i> الهوية والألوان والإعلانات</button></li>
            <li class="nav-item"><button class="nav-link fw-bold" data-bs-toggle="tab" data-bs-target="#spaTabLoginPage" type="button"><i class="fas fa-right-to-bracket me-1"></i> صفحة تسجيل الدخول</button></li>
            <li class="nav-item"><button class="nav-link fw-bold" data-bs-toggle="tab" data-bs-target="#spaTabRules" type="button"><i class="fas fa-gears me-1"></i> قواعد التسجيل والنظام</button></li>
            <li class="nav-item"><button class="nav-link fw-bold" data-bs-toggle="tab" data-bs-target="#spaTabAccounts" type="button"><i class="fas fa-key me-1"></i> الحسابات وكلمات المرور (${DB.users.length})</button></li>
            <li class="nav-item"><button class="nav-link fw-bold text-danger" data-bs-toggle="tab" data-bs-target="#spaTabDanger" type="button"><i class="fas fa-database me-1"></i> النسخ الاحتياطي والتصفير</button></li>
        </ul>

        <div class="tab-content">
            <div class="tab-pane fade show active" id="spaTabIdentity">
                <div class="card"><div class="card-body">
                    <form id="spaSiteIdentityForm">
                        <div class="row g-3">
                            <div class="col-md-6"><label class="form-label fw-bold">اسم المنصة / الموقع *</label><input type="text" name="site_name" class="form-control" value="${esc(s.site_name)}" required></div>
                            <div class="col-md-6"><label class="form-label fw-bold">اسم المعلمة / الإدارة *</label><input type="text" name="teacher_name" class="form-control" value="${esc(s.teacher_name)}" required></div>
                            <div class="col-md-12"><label class="form-label fw-bold">العبارة الترحيبية في صفحة تسجيل الدخول</label><input type="text" name="login_subtitle" class="form-control" value="${esc(s.login_subtitle)}"></div>
                            <div class="col-md-6"><label class="form-label">رقم الهاتف / واتساب التواصل</label><input type="text" name="contact_phone" class="form-control" value="${esc(s.contact_phone)}"></div>
                            <div class="col-md-6"><label class="form-label">العنوان / الفروع</label><input type="text" name="contact_address" class="form-control" value="${esc(s.contact_address)}"></div>
                            <div class="col-md-6"><label class="form-label fw-bold">نظام الألوان (الثيم)</label>
                                <select name="theme_preset" class="form-select">${Object.entries(THEME_PRESETS).map(([k, v]) => `<option value="${k}" ${s.theme_preset === k ? 'selected' : ''}>${esc(v.label)}</option>`).join('')}</select>
                            </div>
                            <div class="col-md-6"><label class="form-label fw-bold">أيقونة شعار المنصة</label>
                                <select name="logo_icon" class="form-select">${icons.map(([ic, lbl]) => `<option value="${ic}" ${s.logo_icon === ic ? 'selected' : ''}>${esc(lbl)}</option>`).join('')}</select>
                            </div>
                            <div class="col-md-12"><label class="form-label fw-bold">شريط إعلان عام أعلى المنصة (اتركه فارغاً لإخفائه)</label><input type="text" name="announcement" class="form-control" value="${esc(s.announcement)}" placeholder="مثال: موعد الامتحان الشهري يوم الخميس الساعة 5 مساءً"></div>
                        </div>
                        <div class="mt-4"><button type="submit" class="btn btn-primary fw-bold px-4"><i class="fas fa-floppy-disk me-1"></i> حفظ وتطبيق التعديلات فوراً</button></div>
                    </form>
                </div></div>
            </div>

            <div class="tab-pane fade" id="spaTabLoginPage">
                <div class="card"><div class="card-body">
                    <form id="spaSiteLoginForm">
                        <div class="row g-3">
                            <div class="col-md-6"><label class="form-label fw-bold">عنوان بطاقة تسجيل الدخول *</label><input type="text" name="login_title" class="form-control" value="${esc(s.login_title || s.site_name)}" required></div>
                            <div class="col-md-6"><label class="form-label fw-bold">نص زر الدخول *</label><input type="text" name="login_btn_text" class="form-control" value="${esc(s.login_btn_text || 'دخول للمنصة')}" required></div>
                            <div class="col-md-12"><label class="form-label fw-bold">الوصف الترحيبي أسفل العنوان</label><input type="text" name="login_subtitle" class="form-control" value="${esc(s.login_subtitle)}"></div>
                            <div class="col-md-6"><label class="form-label fw-bold">خلفية صفحة تسجيل الدخول</label>
                                <select name="login_bg_style" class="form-select">${Object.entries(LOGIN_BG_STYLES).map(([k, v]) => `<option value="${k}" ${s.login_bg_style === k ? 'selected' : ''}>${esc(v.label)}</option>`).join('')}</select>
                            </div>
                            <div class="col-md-6"><label class="form-label fw-bold">الملاحظة السفلية في صفحة الدخول</label><input type="text" name="login_footer_note" class="form-control" value="${esc(s.login_footer_note || '')}" placeholder="اتركه فارغاً لإخفائه"></div>
                            <div class="col-md-12"><label class="form-label fw-bold">رسالة التوجيه في تبويب «حساب جديد»</label><textarea name="reg_notice_text" class="form-control" rows="2">${esc(s.reg_notice_text || '')}</textarea></div>
                            <div class="col-md-6"><div class="form-check form-switch p-3 border rounded-3 bg-light">
                                <input class="form-check-input ms-0 me-2" type="checkbox" id="spaSwShowReg" name="show_register_tab" value="1" ${s.show_register_tab !== false ? 'checked' : ''}>
                                <label class="form-check-label fw-bold" for="spaSwShowReg">إظهار تبويب «حساب جديد» في صفحة تسجيل الدخول</label>
                                <div class="small text-muted">عند الإيقاف يظهر نموذج تسجيل الدخول فقط.</div>
                            </div></div>
                            <div class="col-md-6"><div class="form-check form-switch p-3 border rounded-3 bg-light">
                                <input class="form-check-input ms-0 me-2" type="checkbox" id="spaSwReqPP" name="require_parent_phone" value="1" ${s.require_parent_phone !== false ? 'checked' : ''}>
                                <label class="form-check-label fw-bold" for="spaSwReqPP">جعل «هاتف ولي الأمر» إجبارياً عند تسجيل الطالب</label>
                                <div class="small text-muted">لا يُسمح للطالب بإنشاء الحساب بدون رقم هاتف ولي أمره.</div>
                            </div></div>
                        </div>
                        <div class="mt-4"><button type="submit" class="btn btn-primary fw-bold px-4"><i class="fas fa-floppy-disk me-1"></i> حفظ تعديلات صفحة تسجيل الدخول</button></div>
                    </form>
                </div></div>
            </div>

            <div class="tab-pane fade" id="spaTabRules">
                <div class="card"><div class="card-body">
                    <form id="spaSiteRulesForm">
                        <div class="row g-3">
                            <div class="col-md-6"><div class="form-check form-switch p-3 border rounded-3 bg-light">
                                <input class="form-check-input ms-0 me-2" type="checkbox" id="spaSwStu" name="allow_student_reg" value="1" ${s.allow_student_reg ? 'checked' : ''}>
                                <label class="form-check-label fw-bold" for="spaSwStu">السماح للطلاب بإنشاء حساب جديد</label>
                                <div class="small text-muted">عند الإيقاف يُغلق التسجيل الذاتي للطلاب الجدد.</div>
                            </div></div>
                            <div class="col-md-6"><div class="form-check form-switch p-3 border rounded-3 bg-light">
                                <input class="form-check-input ms-0 me-2" type="checkbox" id="spaSwPar" name="allow_parent_reg" value="1" ${s.allow_parent_reg ? 'checked' : ''}>
                                <label class="form-check-label fw-bold" for="spaSwPar">السماح لأولياء الأمور بإنشاء حساب جديد</label>
                                <div class="small text-muted">عند الإيقاف يُغلق التسجيل الذاتي لأولياء الأمور.</div>
                            </div></div>
                            <div class="col-md-6"><div class="form-check form-switch p-3 border rounded-3 bg-light">
                                <input class="form-check-input ms-0 me-2" type="checkbox" id="spaSwCode" name="require_student_code" value="1" ${s.require_student_code ? 'checked' : ''}>
                                <label class="form-check-label fw-bold" for="spaSwCode">إلزامية كود الطالب الصادر من المجموعة عند التسجيل</label>
                                <div class="small text-muted">يُوصى بإبقائه مفعّلاً لحماية المنصة من الحسابات العشوائية.</div>
                            </div></div>
                            <div class="col-md-6"><div class="form-check form-switch p-3 border rounded-3 bg-light">
                                <input class="form-check-input ms-0 me-2" type="checkbox" id="spaSwMaint" name="maintenance_mode" value="1" ${s.maintenance_mode ? 'checked' : ''}>
                                <label class="form-check-label fw-bold text-danger" for="spaSwMaint">وضع الصيانة (إيقاف دخول غير المسؤول مؤقتاً)</label>
                                <div class="small text-muted">يبقى المسؤول وحده قادراً على الدخول وإدارة المنصة.</div>
                            </div></div>
                            <div class="col-md-4"><label class="form-label fw-bold">حد الغياب للإنذار</label><input type="number" min="1" max="30" name="max_absences" class="form-control" value="${esc(s.max_absences)}"></div>
                            <div class="col-md-4"><label class="form-label fw-bold">رمز العملة</label><input type="text" name="currency" class="form-control" value="${esc(s.currency)}"></div>
                        </div>
                        <div class="mt-4"><button type="submit" class="btn btn-primary fw-bold px-4"><i class="fas fa-check me-1"></i> حفظ قواعد النظام</button></div>
                    </form>
                </div></div>
            </div>

            <div class="tab-pane fade" id="spaTabAccounts">
                <div class="card">
                    <div class="card-header bg-white d-flex justify-content-between align-items-center">
                        <span class="fw-bold"><i class="fas fa-users-gear text-success me-1"></i> التحكم السريع بالحسابات وكلمات المرور</span>
                        <a href="#users" class="btn btn-sm btn-outline-primary"><i class="fas fa-user-shield me-1"></i> مصفوفة الصلاحيات الكاملة</a>
                    </div>
                    <div class="card-body"><div class="table-responsive"><table class="table table-hover align-middle">
                        <thead><tr><th>الاسم</th><th>المستخدم / البريد</th><th>الدور</th><th>الحالة</th><th>تعيين كلمة مرور جديدة</th><th>إجراء</th></tr></thead>
                        <tbody>${DB.users.map((u) => `
                            <tr>
                                <td class="fw-bold">${esc(u.full_name)}</td>
                                <td><code>${esc(u.username)}</code><div class="small text-muted">${esc(u.email)}</div></td>
                                <td><span class="badge badge-soft-primary">${esc(ROLE_PRESETS[u.role]?.badge || u.role)}</span></td>
                                <td>${u.is_active ? '<span class="badge bg-success">نشط</span>' : '<span class="badge bg-danger">موقوف</span>'}</td>
                                <td>
                                    <form class="d-flex gap-1 spa-quick-pwd-form" data-uid="${u.id}">
                                        <input type="text" name="new_password" class="form-control form-control-sm" placeholder="كلمة مرور جديدة" minlength="4" required style="max-width:160px">
                                        <button type="submit" class="btn btn-sm btn-outline-success">تحديث</button>
                                    </form>
                                </td>
                                <td>${u.id !== curUser?.id ? `<button type="button" class="btn btn-sm btn-outline-${u.is_active ? 'warning' : 'success'}" data-site-toggle-user="${u.id}">${u.is_active ? 'إيقاف' : 'تفعيل'}</button>` : '<span class="small text-muted">حسابك الحالي</span>'}</td>
                            </tr>`).join('')}</tbody>
                    </table></div></div>
                </div>
            </div>

            <div class="tab-pane fade" id="spaTabDanger">
                <div class="row g-3">
                    <div class="col-md-6"><div class="card h-100"><div class="card-body">
                        <h6 class="fw-bold mb-2"><i class="fas fa-download text-success me-1"></i> النسخ الاحتياطي واستعادة البيانات</h6>
                        <p class="small text-muted">احفظ نسخة كاملة من بيانات المنصة وإعداداتها في ملف JSON أو استعدها في أي وقت.</p>
                        <label class="btn btn-primary btn-sm fw-bold mb-0" style="cursor:pointer">
                            <i class="fas fa-upload me-1"></i> استعادة من ملف JSON
                            <input type="file" id="siteBackupRestoreInput" accept=".json" class="d-none">
                        </label>
                    </div></div></div>
                    <div class="col-md-6"><div class="card h-100 border-danger"><div class="card-body">
                        <h6 class="fw-bold text-danger mb-2"><i class="fas fa-triangle-exclamation me-1"></i> مسح وتصفير كافة البيانات</h6>
                        <p class="small text-muted">مسح جميع البيانات التجريبية للبدء ببيانات حقيقية 100% مع الاحتفاظ بحسابك وإعدادات المنصة.</p>
                        <button type="button" class="btn btn-danger btn-sm fw-bold" id="btnSiteWipeNow"><i class="fas fa-trash-can me-1"></i> مسح وتصفير كافة البيانات</button>
                    </div></div></div>
                </div>
            </div>
        </div>`;
    }

    function openStudentProfile(sid) {
        const s = byId(DB.students, sid);
        if (!s) return;
        openModal(`<div class="modal-header"><h5 class="modal-title fw-bold">الملف الشامل للطالب</h5><button type="button" class="btn-close" data-bs-dismiss="modal"></button></div><div class="modal-body p-2">${renderStudentCardDetail(s)}</div>`, 'modal-lg');
        document.getElementById('dynamicModalContent').querySelectorAll('[data-bc-code]').forEach((b) => b.addEventListener('click', () => openBarcode(b.dataset.bcCode, b.dataset.bcLabel, b.dataset.bcSub)));
    }

    function openTeacherModal(t) {
        openModal(`
            <div class="modal-header"><h5 class="modal-title fw-bold">${t ? 'تعديل المدرس' : 'إضافة مدرس جديد'}</h5><button type="button" class="btn-close" data-bs-dismiss="modal"></button></div>
            <form id="mForm"><div class="modal-body">
                <div class="row g-2 mb-3"><div class="col-6"><label class="form-label">الاسم *</label><input name="name" class="form-control" value="${esc(t?.name || '')}" required></div><div class="col-6"><label class="form-label">المادة</label><input name="subject" class="form-control" value="${esc(t?.subject || 'الأحياء والعلوم المتكاملة')}"></div></div>
                <div class="row g-2 mb-3"><div class="col-6"><label class="form-label">الهاتف</label><input name="phone" class="form-control" value="${esc(t?.phone || '')}"></div><div class="col-6"><label class="form-label">الفرع</label><select name="branch_id" class="form-select">${DB.branches.map((b) => `<option value="${b.id}" ${t?.branch_id === b.id ? 'selected' : ''}>${esc(b.name)}</option>`).join('') || '<option value="0">افتراضي</option>'}</select></div></div>
                <div class="row g-2"><div class="col-6"><label class="form-label">نوع الحساب</label><select name="payout_type" class="form-select"><option value="percentage" ${t?.payout_type === 'percentage' ? 'selected' : ''}>نسبة %</option><option value="fixed" ${t?.payout_type === 'fixed' ? 'selected' : ''}>ثابت</option></select></div><div class="col-6"><label class="form-label">القيمة</label><input type="number" name="payout_rate" class="form-control" value="${t?.payout_rate ?? 60}"></div></div>
            </div><div class="modal-footer"><button type="button" class="btn btn-light" data-bs-dismiss="modal">إلغاء</button><button type="submit" class="btn btn-primary">حفظ</button></div></form>`);
        document.getElementById('mForm').addEventListener('submit', (e) => {
            e.preventDefault();
            const fd = new FormData(e.target);
            const obj = { id: t ? t.id : nextId(DB.teachers), name: fd.get('name'), subject: fd.get('subject'), phone: fd.get('phone'), branch_id: Number(fd.get('branch_id')), payout_type: fd.get('payout_type'), payout_rate: Number(fd.get('payout_rate')), is_active: 1 };
            if (t) Object.assign(t, obj); else DB.teachers.push(obj);
            saveDB(); closeModal(); showToast('success', 'تم حفظ المدرس'); render();
        });
    }

    function openRoomModal(r) {
        openModal(`
            <div class="modal-header"><h5 class="modal-title fw-bold">${r ? 'تعديل القاعة' : 'إضافة قاعة'}</h5><button type="button" class="btn-close" data-bs-dismiss="modal"></button></div>
            <form id="mForm"><div class="modal-body">
                <div class="mb-3"><label class="form-label">الفرع</label><select name="branch_id" class="form-select">${DB.branches.map((b) => `<option value="${b.id}" ${r?.branch_id === b.id ? 'selected' : ''}>${esc(b.name)}</option>`).join('') || '<option value="0">افتراضي</option>'}</select></div>
                <div class="row g-2 mb-3"><div class="col-8"><label class="form-label">اسم القاعة *</label><input name="name" class="form-control" value="${esc(r?.name || '')}" required></div><div class="col-4"><label class="form-label">السعة</label><input type="number" name="capacity" class="form-control" value="${r?.capacity ?? 30}"></div></div>
                <div><label class="form-label">التجهيزات</label><input name="equipment" class="form-control" value="${esc(r?.equipment || '')}"></div>
            </div><div class="modal-footer"><button type="button" class="btn btn-light" data-bs-dismiss="modal">إلغاء</button><button type="submit" class="btn btn-primary">حفظ</button></div></form>`);
        document.getElementById('mForm').addEventListener('submit', (e) => {
            e.preventDefault();
            const fd = new FormData(e.target);
            const obj = { id: r ? r.id : nextId(DB.rooms), branch_id: Number(fd.get('branch_id')), name: fd.get('name'), capacity: Number(fd.get('capacity')), equipment: fd.get('equipment'), status: 'available' };
            if (r) Object.assign(r, obj); else DB.rooms.push(obj);
            saveDB(); closeModal(); showToast('success', 'تم حفظ القاعة'); render();
        });
    }

    function openScheduleModal() {
        openModal(`
            <div class="modal-header"><h5 class="modal-title fw-bold">إضافة موعد جديد</h5><button type="button" class="btn-close" data-bs-dismiss="modal"></button></div>
            <form id="mForm"><div class="modal-body">
                <div class="row g-2 mb-3"><div class="col-6"><label class="form-label">اليوم</label><select name="day_of_week" class="form-select">${DAYS_AR.map((d, i) => `<option value="${i}">${d}</option>`).join('')}</select></div><div class="col-6"><label class="form-label">المجموعة</label><select name="group_id" class="form-select">${DB.groups.map((g) => `<option value="${g.id}">${esc(g.name)}</option>`).join('')}</select></div></div>
                <div class="row g-2"><div class="col-6"><label class="form-label">من</label><input type="time" name="start_time" class="form-control" value="16:00"></div><div class="col-6"><label class="form-label">إلى</label><input type="time" name="end_time" class="form-control" value="18:00"></div></div>
            </div><div class="modal-footer"><button type="button" class="btn btn-light" data-bs-dismiss="modal">إلغاء</button><button type="submit" class="btn btn-primary">إضافة</button></div></form>`);
        document.getElementById('mForm').addEventListener('submit', (e) => {
            e.preventDefault();
            const fd = new FormData(e.target);
            const g = byId(DB.groups, fd.get('group_id'));
            if (!g) return;
            DB.schedules.push({ id: nextId(DB.schedules), branch_id: g.branch_id, group_id: g.id, teacher_id: g.teacher_id, room_id: g.room_id, day_of_week: Number(fd.get('day_of_week')), start_time: fd.get('start_time'), end_time: fd.get('end_time') });
            saveDB(); closeModal(); showToast('success', 'تم إضافة الموعد'); render();
        });
    }

    function openExamModal() {
        openModal(`
            <div class="modal-header"><h5 class="modal-title fw-bold">إنشاء امتحان جديد</h5><button type="button" class="btn-close" data-bs-dismiss="modal"></button></div>
            <form id="mForm"><div class="modal-body">
                <div class="mb-3"><label class="form-label">اسم الامتحان *</label><input name="name" class="form-control" required></div>
                <div class="row g-2 mb-3"><div class="col-4"><label class="form-label">العظمى</label><input type="number" name="max_grade" class="form-control" value="100"></div><div class="col-4"><label class="form-label">النجاح</label><input type="number" name="pass_grade" class="form-control" value="50"></div><div class="col-4"><label class="form-label">التاريخ</label><input type="date" name="exam_date" class="form-control" value="${todayISO()}"></div></div>
                <label class="form-label">المجموعات</label>${DB.groups.map((g) => `<div class="form-check"><input class="form-check-input" type="checkbox" name="gids" value="${g.id}" checked><label class="form-check-label small">${esc(g.name)}</label></div>`).join('')}
            </div><div class="modal-footer"><button type="button" class="btn btn-light" data-bs-dismiss="modal">إلغاء</button><button type="submit" class="btn btn-primary">إنشاء</button></div></form>`);
        document.getElementById('mForm').addEventListener('submit', (e) => {
            e.preventDefault();
            const fd = new FormData(e.target);
            const id = nextId(DB.exams);
            DB.exams.unshift({ id, serial_number: `EXM-2026-${String(id).padStart(2, '0')}`, name: fd.get('name'), max_grade: Number(fd.get('max_grade')), pass_grade: Number(fd.get('pass_grade')), exam_date: fd.get('exam_date'), group_ids: fd.getAll('gids').map(Number) });
            saveDB(); closeModal(); showToast('success', 'تم إنشاء الامتحان'); render();
        });
    }

    function openInvoiceModal() {
        openModal(`
            <div class="modal-header"><h5 class="modal-title fw-bold">إصدار فاتورة جديدة</h5><button type="button" class="btn-close" data-bs-dismiss="modal"></button></div>
            <form id="mForm"><div class="modal-body">
                <div class="mb-3"><label class="form-label">الطالب</label><select name="student_id" class="form-select">${DB.students.map((s) => `<option value="${s.id}">${esc(s.serial_number)} — ${esc(s.name)}</option>`).join('')}</select></div>
                <div class="row g-2"><div class="col-6"><label class="form-label">الفترة</label><input name="billing_period" class="form-control" value="يناير 2027"></div><div class="col-6"><label class="form-label">المبلغ (ج.م)</label><input type="number" name="net_amount" class="form-control" value="350" required></div></div>
            </div><div class="modal-footer"><button type="button" class="btn btn-light" data-bs-dismiss="modal">إلغاء</button><button type="submit" class="btn btn-primary">إصدار</button></div></form>`);
        document.getElementById('mForm').addEventListener('submit', (e) => {
            e.preventDefault();
            const fd = new FormData(e.target);
            const st = byId(DB.students, fd.get('student_id'));
            if (!st) return;
            const id = nextId(DB.invoices);
            DB.invoices.unshift({ id, invoice_number: `INV-2026-${String(id).padStart(3, '0')}`, student_id: st.id, branch_id: st.branch_id, billing_period: fd.get('billing_period'), net_amount: Number(fd.get('net_amount')), paid_amount: 0, status: 'unpaid', due_date: todayISO() });
            saveDB(); closeModal(); showToast('success', 'تم إصدار الفاتورة'); render();
        });
    }

    function openPayModal(invId) {
        const inv = byId(DB.invoices, invId);
        const rem = Math.max(0, inv.net_amount - inv.paid_amount);
        openModal(`
            <div class="modal-header"><h5 class="modal-title fw-bold">سداد فاتورة ${esc(inv.invoice_number)}</h5><button type="button" class="btn-close" data-bs-dismiss="modal"></button></div>
            <form id="mForm"><div class="modal-body">
                <div class="mb-3"><label class="form-label">المبلغ (ج.م)</label><input type="number" step="0.01" max="${rem}" name="amount" class="form-control" value="${rem}" required></div>
                <div><label class="form-label">طريقة الدفع</label><select name="method" class="form-select"><option value="cash">نقدي</option><option value="vodafone_cash">فودافون كاش</option><option value="instapay">إنستاباي</option></select></div>
            </div><div class="modal-footer"><button type="button" class="btn btn-light" data-bs-dismiss="modal">إلغاء</button><button type="submit" class="btn btn-primary">تحصيل</button></div></form>`);
        document.getElementById('mForm').addEventListener('submit', (e) => {
            e.preventDefault();
            const fd = new FormData(e.target);
            const amt = Number(fd.get('amount'));
            inv.paid_amount = Math.min(inv.net_amount, inv.paid_amount + amt);
            inv.status = inv.paid_amount >= inv.net_amount - 0.01 ? 'paid' : 'partial';
            const pid = nextId(DB.payments);
            const rec = `REC-2026-${String(pid).padStart(3, '0')}`;
            DB.payments.unshift({ id: pid, receipt_number: rec, invoice_id: inv.id, student_id: inv.student_id, branch_id: inv.branch_id, amount: amt, method: fd.get('method'), paid_at: todayISO(), is_void: 0 });
            addLog('payment_recorded', `تحصيل ${money(amt)} — إيصال ${rec}`);
            saveDB(); closeModal(); showToast('success', `تم إصدار الإيصال ${rec}`); render();
        });
    }

    function openExpenseModal() {
        openModal(`
            <div class="modal-header"><h5 class="modal-title fw-bold">تسجيل مصروف جديد</h5><button type="button" class="btn-close" data-bs-dismiss="modal"></button></div>
            <form id="mForm"><div class="modal-body">
                <div class="row g-2 mb-3"><div class="col-6"><label class="form-label">الفرع</label><select name="branch_id" class="form-select">${DB.branches.map((b) => `<option value="${b.id}">${esc(b.name)}</option>`).join('')}</select></div><div class="col-6"><label class="form-label">التصنيف</label><select name="category" class="form-select"><option>إيجار ومرافق</option><option>أدوات ومطبوعات</option><option>صيانة</option><option>أخرى</option></select></div></div>
                <div class="mb-3"><label class="form-label">البيان *</label><input name="title" class="form-control" required></div>
                <div class="row g-2"><div class="col-6"><label class="form-label">المبلغ *</label><input type="number" step="0.01" name="amount" class="form-control" required></div><div class="col-6"><label class="form-label">التاريخ</label><input type="date" name="expense_date" class="form-control" value="${todayISO()}"></div></div>
            </div><div class="modal-footer"><button type="button" class="btn btn-light" data-bs-dismiss="modal">إلغاء</button><button type="submit" class="btn btn-danger">تسجيل</button></div></form>`);
        document.getElementById('mForm').addEventListener('submit', (e) => {
            e.preventDefault();
            const fd = new FormData(e.target);
            DB.expenses.unshift({ id: nextId(DB.expenses), branch_id: Number(fd.get('branch_id')), category: fd.get('category'), title: fd.get('title'), amount: Number(fd.get('amount')), expense_date: fd.get('expense_date') });
            saveDB(); closeModal(); showToast('success', 'تم تسجيل المصروف'); render();
        });
    }

    // ==================== AUTH & BOOTSTRAP ====================
    document.addEventListener('DOMContentLoaded', () => {
        const sidebar = document.getElementById('appSidebar');
        const backdrop = document.getElementById('sidebarBackdrop');
        const closeDrawer = () => { sidebar.classList.remove('open'); backdrop.classList.remove('show'); document.body.style.overflow = ''; };
        document.getElementById('toggleSidebarBtn').addEventListener('click', () => {
            const open = sidebar.classList.toggle('open');
            backdrop.classList.toggle('show', open);
            document.body.style.overflow = open ? 'hidden' : '';
        });
        backdrop.addEventListener('click', closeDrawer);

        const authAlert = document.getElementById('authAlert');
        const showAuthAlert = (kind, msg) => {
            authAlert.className = `alert alert-${kind} small py-2 rounded-3 mb-3`;
            authAlert.textContent = msg;
        };

        // Switch Login / Register Tabs
        const tabLogin = document.getElementById('tabLoginBtn');
        const tabReg = document.getElementById('tabRegisterBtn');
        const loginPane = document.getElementById('loginPane');
        const regPane = document.getElementById('registerPane');
        tabLogin.addEventListener('click', () => {
            tabLogin.classList.add('active'); tabReg.classList.remove('active');
            loginPane.classList.remove('d-none'); regPane.classList.add('d-none');
            authAlert.classList.add('d-none');
        });
        tabReg.addEventListener('click', () => {
            populateRegisterGroups();
            tabReg.classList.add('active'); tabLogin.classList.remove('active');
            regPane.classList.remove('d-none'); loginPane.classList.add('d-none');
            authAlert.classList.add('d-none');
        });

        // Toggle Group dropdown (Student) vs Mandatory Student Code (Parent)
        document.querySelectorAll('input[name="reg_role"]').forEach((r) => {
            r.addEventListener('change', () => {
                const isParent = r.value === 'parent' && r.checked;
                const grpWrap = document.getElementById('regGroupWrap');
                const grpSel = document.getElementById('regGroupSelect');
                const parWrap = document.getElementById('regParentCodeWrap');
                const parCode = document.getElementById('regMandatoryCode');
                const pPhoneWrap = document.getElementById('regParentPhoneWrap');
                const pPhoneInp = document.getElementById('regParentPhone');
                if (grpWrap) grpWrap.classList.toggle('d-none', isParent);
                if (pPhoneWrap) pPhoneWrap.classList.toggle('d-none', isParent);
                if (parWrap) parWrap.classList.toggle('d-none', !isParent);
                if (grpSel) grpSel.required = !isParent;
                if (pPhoneInp) pPhoneInp.required = (!isParent && getSettings().require_parent_phone !== false);
                if (parCode) parCode.required = isParent;
            });
        });

        // Login Submit
        document.getElementById('loginForm').addEventListener('submit', (e) => {
            e.preventDefault();
            const id = document.getElementById('identifier').value.trim().toLowerCase();
            const pw = document.getElementById('password').value;
            const u = DB.users.find((x) => x.is_active && (x.email.toLowerCase() === id || x.username.toLowerCase() === id) && x.password === pw);
            if (!u) return showAuthAlert('danger', 'بيانات الدخول غير صحيحة أو الحساب موقوف.');
            if (getSettings().maintenance_mode && u.role !== 'admin') {
                return showAuthAlert('warning', 'المنصة في وضع الصيانة المؤقت حالياً — يرجى المحاولة لاحقاً.');
            }
            setAuthUser(u);
            addLog('login_success', `تسجيل دخول (${ROLE_PRESETS[u.role]?.badge || u.role}): ${u.full_name}`);
            location.hash = '#' + firstAllowedRoute(u);
            render();
        });

        // Self-Registration: Student selects Group -> System auto-generates Code! Parent enters Student Code!
        document.getElementById('registerForm').addEventListener('submit', (e) => {
            e.preventDefault();
            const cfg = getSettings();
            if (cfg.maintenance_mode) return showAuthAlert('warning', 'المنصة في وضع الصيانة المؤقت حالياً — التسجيل متوقف مؤقتاً.');
            const role = document.querySelector('input[name="reg_role"]:checked').value;
            if (role !== 'student' && role !== 'parent') return showAuthAlert('danger', 'التسجيل الذاتي متاح للطلاب وأولياء الأمور فقط.');
            if (role === 'student' && !cfg.allow_student_reg) return showAuthAlert('warning', 'التسجيل الذاتي للطلاب متوقف حالياً من إدارة المنصة.');
            if (role === 'parent' && !cfg.allow_parent_reg) return showAuthAlert('warning', 'التسجيل الذاتي لأولياء الأمور متوقف حالياً من إدارة المنصة.');

            const name = document.getElementById('regName').value.trim();
            const email = document.getElementById('regEmail').value.trim().toLowerCase();
            const password = document.getElementById('regPass').value;
            const phone = document.getElementById('regPhone').value.trim();

            if (DB.users.some((x) => x.email.toLowerCase() === email)) {
                return showAuthAlert('danger', 'هذا البريد الإلكتروني مسجل بالفعل.');
            }

            if (role === 'student') {
                const gid = Number(document.getElementById('regGroupSelect').value || 0);
                const grp = byId(DB.groups, gid);
                if (!grp) return showAuthAlert('danger', 'اختيار المجموعة إجباري لإنشاء حساب الطالب.');
                const parentPhone = (document.getElementById('regParentPhone')?.value || '').trim();
                if (cfg.require_parent_phone !== false && !parentPhone) {
                    return showAuthAlert('danger', 'رقم هاتف ولي الأمر إجباري لإتمام تسجيل الطالب.');
                }
                const serial = generateGroupStudentCode(grp.id);
                const stuId = nextId(DB.students);
                DB.students.unshift({
                    id: stuId, serial_number: serial, name, phone, parent_phone: parentPhone,
                    group_id: grp.id, branch_id: grp.branch_id || 1,
                    billing_type: grp.billing_type || 'monthly', discount_type: 'none', discount_value: 0,
                });
                const newUser = {
                    id: nextId(DB.users), full_name: name, username: serial, email, password,
                    role: 'student', phone, student_id: stuId,
                    permissions: [...ROLE_PRESETS.student.permissions], is_active: 1, totp_enabled: 0,
                };
                DB.users.push(newUser);
                setAuthUser(newUser);
                addLog('student_registered', `تسجيل طالب جديد في مجموعة ${grp.name} وتوليد كود تلقائي ${serial}: ${name}`);
                saveDB();
                location.hash = '#student_portal';
                render();
                showToast('success', `تم تسجيلك بنجاح! كود الطالب التلقائي الخاص بك هو: ${serial}`);
                return;
            }

            // Parent Registration -> mandatory student code!
            const stuCode = document.getElementById('regMandatoryCode').value.trim().toUpperCase();
            if (!stuCode) return showAuthAlert('danger', 'كود الطالب إجباري لإنشاء حساب ولي الأمر.');
            const stu = DB.students.find((s) => (s.serial_number || '').toUpperCase() === stuCode);
            if (!stu) {
                return showAuthAlert('danger', `كود الطالب «${stuCode}» غير مسجّل في المنصة. اطلب الكود الصادر تلقائياً للطالب.`);
            }
            const newParent = {
                id: nextId(DB.users), full_name: name, username: email.split('@')[0], email, password,
                role: 'parent', phone, linked_student_ids: [stu.id],
                permissions: [...ROLE_PRESETS.parent.permissions], is_active: 1, totp_enabled: 0,
            };
            DB.users.push(newParent);
            setAuthUser(newParent);
            addLog('parent_registered', `إنشاء حساب ولي أمر: ${name} (مربوط بكود الطالب ${stu.serial_number})`);
            saveDB();
            location.hash = '#parent_portal';
            render();
            showToast('success', `تم إنشاء حساب ولي الأمر وربطه بالطالب ${stu.name} (${stu.serial_number}) بنجاح!`);
        });

        // Secret-password Wipe All Data (Admin only!)
        document.getElementById('btnOpenWipeModal')?.addEventListener('click', () => {
            if (getAuthUser()?.role !== 'admin') return;
            openModal(`
                <div class="modal-body text-center p-4">
                    <div class="confirm-icon-ring is-danger mx-auto mb-3"><i class="fas fa-triangle-exclamation"></i></div>
                    <h5 class="fw-800 mb-2" style="color:var(--navy-900)">مسح وتصفير كافة البيانات</h5>
                    <p class="text-muted small mb-3">سيتم حذف جميع الفروع والطلاب والمجموعات والمدرسين والحضور والامتحانات والفواتير وحسابات التجربة للبدء ببيانات حقيقية 100%.</p>
                    <form id="spaWipeForm">
                        <div class="text-start mb-3">
                            <label class="form-label">كلمة السر السرية للتأكيد *</label>
                            <input type="password" id="spaWipePass" class="form-control text-center fw-bold" placeholder="أدخل كلمة السر" autocomplete="off" required autofocus>
                        </div>
                        <div class="d-flex gap-2 justify-content-center">
                            <button type="submit" class="btn btn-danger flex-fill"><i class="fas fa-trash-can me-1"></i> مسح الكل نهائياً</button>
                            <button type="button" class="btn btn-light flex-fill" data-bs-dismiss="modal">إلغاء</button>
                        </div>
                    </form>
                </div>`, 'confirm-modal-dialog');
            document.getElementById('spaWipeForm').addEventListener('submit', async (ev) => {
                ev.preventDefault();
                const pwd = document.getElementById('spaWipePass').value;
                if (!(await verifySecretPassword(pwd))) {
                    addLog('wipe_data_failed', 'محاولة فاشلة لمسح كافة البيانات (كلمة سر خاطئة)', 'danger');
                    showToast('danger', 'كلمة السر السرية غير صحيحة — لم يتم مسح أي بيانات');
                    return;
                }
                const currentUser = getAuthUser();
                DB = emptyData(currentUser);
                state.attGroupId = 0; state.attLectureId = 0; state.gradeExamId = 0; state.financeBranchId = ''; state.payoutTeacherId = 0;
                saveDB(); closeModal();
                showToast('success', 'تم مسح كافة البيانات التجريبية بنجاح! يمكنك البدء الآن ببياناتك الحقيقية.');
                location.hash = '#branches';
                render();
            });
        });

        document.getElementById('btnLogout').addEventListener('click', () => {
            sessionStorage.removeItem(SITE_ADMIN_UNLOCK_KEY);
            setAuthUser(null);
            render();
        });

        document.getElementById('btnPrintBarcode').addEventListener('click', () => {
            document.body.classList.add('printing-barcode');
            window.print();
            setTimeout(() => document.body.classList.remove('printing-barcode'), 300);
        });

        document.getElementById('btnExportBackup').addEventListener('click', () => {
            const blob = new Blob([JSON.stringify(DB, null, 2)], { type: 'application/json' });
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = `nagwan-bio-backup-${todayISO()}.json`;
            a.click();
            showToast('success', 'تم تحميل النسخة الاحتياطية بنجاح');
        });
        document.getElementById('importBackupInput').addEventListener('change', (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = () => {
                try {
                    const parsed = JSON.parse(reader.result);
                    if (!Array.isArray(parsed.branches) || !Array.isArray(parsed.users)) throw new Error('invalid');
                    DB = parsed; saveDB(); showToast('success', 'تمت استعادة النسخة الاحتياطية بنجاح'); render();
                } catch { showToast('danger', 'ملف النسخة الاحتياطية غير صالح'); }
            };
            reader.readAsText(file);
        });

        window.addEventListener('hashchange', render);
        render();
    });
})();
