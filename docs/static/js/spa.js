/* =========================================================================
   نظام إدارة الطلاب — تطبيق ويب متكامل (16 وحدة + حفظ محلي + نسخ احتياطي)
   ========================================================================= */
(function () {
    'use strict';

    const STORAGE_KEY = 'student_system_db_v2';
    const AUTH_KEY = 'student_system_auth_v2';
    const SECRET_HASH = '03ac674216f3e15c761ee1a5e255f067953623c8b388b4459e13f978d7c846f4';
    const MAX_ABSENCES = 3;
    const DAYS_AR = ['السبت', 'الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'];

    async function verifySecretPassword(raw) {
        const text = String(raw || '').trim();
        if (!text) return false;
        if (window.crypto && window.crypto.subtle) {
            const buf = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
            const hex = Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
            return hex === SECRET_HASH;
        }
        // Fallback deterministic FNV-like check only if non-secure context lacks SubtleCrypto
        let h = 2166136261;
        for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
        return (h >>> 0) === 4257489661;
    }

    function emptyData(keepUser) {
        const owner = keepUser ? { ...keepUser } : { id: 1, full_name: 'الأستاذة نجوان', username: 'demo', email: 'demo@student.local', role: 'owner', branch_id: null, is_active: 1, totp_enabled: 0, totp_secret: 'JBSWY3DPEHPK3PXP' };
        return {
            branches: [],
            teachers: [],
            rooms: [],
            groups: [],
            students: [],
            schedules: [],
            lectures: [],
            attendance: [],
            exams: [],
            grades: [],
            invoices: [],
            payments: [],
            expenses: [],
            payouts: [],
            users: [owner],
            security_logs: [
                { id: 1, created_at: new Date().toISOString().replace('T', ' ').slice(0, 19), username: owner.username, event_type: 'system_wipe', details: 'تم مسح وتصفير كافة البيانات التجريبية للبدء ببيانات حقيقية 100%', severity: 'warning' },
            ],
        };
    }

    const PERMISSION_PRESETS = {
        owner: { label: 'مالك النظام (كامل الصلاحيات)', count: 48 },
        branch_manager: { label: 'مدير فرع', count: 38 },
        reception: { label: 'استقبال وشؤون طلاب', count: 14 },
        accountant: { label: 'محاسب مالي', count: 12 },
        teacher_assistant: { label: 'مساعد مدرس', count: 13 },
    };

    function seedData() {
        return {
            branches: [
                { id: 1, name: 'الفرع الرئيسي - مدينة نصر', address: 'شارع مصطفى النحاس، بجوار المنهل', phone: '01001112233', manager_name: 'أ. طارق المنصور', is_active: 1 },
                { id: 2, name: 'فرع المهندسين', address: 'شارع جامعة الدول العربية، برج النخبة', phone: '01102223344', manager_name: 'أ. سلمى عبد الرحمن', is_active: 1 },
            ],
            teachers: [
                { id: 1, name: 'الأستاذة نجوان', subject: 'الأحياء والعلوم المتكاملة', phone: '01012345678', email: 'nagwan@bio-center.edu', branch_id: 1, payout_type: 'percentage', payout_rate: 65, notes: 'المدرسة الرئيسية - المرحلة الثانوية', is_active: 1 },
                { id: 2, name: 'أ. منى السعيد', subject: 'مساعد أحياء', phone: '01098765432', email: 'mona@bio-center.edu', branch_id: 1, payout_type: 'percentage', payout_rate: 60, notes: 'مراجعات وتصحيح - الصف الثالث الثانوي', is_active: 1 },
                { id: 3, name: 'أ. كريم حسام', subject: 'العلوم المتكاملة', phone: '01123456789', email: 'karim@bio-center.edu', branch_id: 2, payout_type: 'percentage', payout_rate: 60, notes: 'الصف الأول الثانوي - فرع المهندسين', is_active: 1 },
                { id: 4, name: 'أ. نورهان عادل', subject: 'أحياء وتطبيقات عملية', phone: '01234567890', email: 'nourhan@bio-center.edu', branch_id: 2, payout_type: 'fixed', payout_rate: 1500, notes: 'راتب شهري ثابت', is_active: 1 },
            ],
            rooms: [
                { id: 1, branch_id: 1, name: 'قاعة 101 - الخوارزمي', capacity: 35, equipment: 'سبورة ذكية، بروجيكتور، تكييف', status: 'available' },
                { id: 2, branch_id: 1, name: 'قاعة 102 - ابن الهيثم', capacity: 30, equipment: 'شاشة تفاعلية، صوتيات', status: 'available' },
                { id: 3, branch_id: 2, name: 'قاعة A1 - النخبة', capacity: 28, equipment: 'بروجيكتور HD، سبورة بيضاء', status: 'available' },
                { id: 4, branch_id: 2, name: 'قاعة A2 - الإبداع', capacity: 25, equipment: 'شاشة 75 بوصة، تكييف مركزي', status: 'available' },
            ],
            groups: [
                { id: 1, name: 'أولى ثانوي - علوم متكاملة (أ)', description: 'مجموعة السبت والثلاثاء — الأستاذة نجوان', branch_id: 1, teacher_id: 1, room_id: 1, billing_type: 'monthly', default_fee: 350 },
                { id: 2, name: 'ثالثة ثانوي - أحياء (ب)', description: 'مجموعة الأحد والأربعاء — الأستاذة نجوان', branch_id: 1, teacher_id: 2, room_id: 2, billing_type: 'monthly', default_fee: 350 },
                { id: 3, name: 'ثانية ثانوي - أحياء (المهندسين)', description: 'مجموعة الإثنين والخميس', branch_id: 2, teacher_id: 3, room_id: 3, billing_type: 'monthly', default_fee: 320 },
                { id: 4, name: 'أولى ثانوي - علوم متكاملة (المهندسين)', description: 'مجموعة السبت والأربعاء', branch_id: 2, teacher_id: 4, room_id: 4, billing_type: 'monthly', default_fee: 250 },
            ],
            students: [
                { id: 1, serial_number: 'STU-1001', name: 'يوسف محمد علي', phone: '01020001101', parent_phone: '01010001101', group_id: 1, branch_id: 1, billing_type: 'monthly', discount_type: 'none', discount_value: 0 },
                { id: 2, serial_number: 'STU-1002', name: 'مريم خالد حسن', phone: '01020001102', parent_phone: '01010001102', group_id: 1, branch_id: 1, billing_type: 'monthly', discount_type: 'percent', discount_value: 10 },
                { id: 3, serial_number: 'STU-1003', name: 'عمر طارق إبراهيم', phone: '01020001103', parent_phone: '01010001103', group_id: 1, branch_id: 1, billing_type: 'monthly', discount_type: 'none', discount_value: 0 },
                { id: 4, serial_number: 'STU-1004', name: 'سارة أحمد محمود', phone: '01020001104', parent_phone: '01010001104', group_id: 1, branch_id: 1, billing_type: 'monthly', discount_type: 'fixed', discount_value: 50 },
                { id: 5, serial_number: 'STU-1005', name: 'أحمد ياسر فؤاد', phone: '01020001105', parent_phone: '01010001105', group_id: 2, branch_id: 1, billing_type: 'monthly', discount_type: 'none', discount_value: 0 },
                { id: 6, serial_number: 'STU-1006', name: 'نور الدين سامي', phone: '01020001106', parent_phone: '01010001106', group_id: 2, branch_id: 1, billing_type: 'monthly', discount_type: 'none', discount_value: 0 },
                { id: 7, serial_number: 'STU-1007', name: 'حبيبة مصطفى كامل', phone: '01020001107', parent_phone: '01010001107', group_id: 2, branch_id: 1, billing_type: 'monthly', discount_type: 'none', discount_value: 0 },
                { id: 8, serial_number: 'STU-2001', name: 'زياد أيمن شريف', phone: '01120002201', parent_phone: '01110002201', group_id: 3, branch_id: 2, billing_type: 'monthly', discount_type: 'none', discount_value: 0 },
                { id: 9, serial_number: 'STU-2002', name: 'ملك وليد نبيل', phone: '01120002202', parent_phone: '01110002202', group_id: 3, branch_id: 2, billing_type: 'monthly', discount_type: 'percent', discount_value: 15 },
                { id: 10, serial_number: 'STU-2003', name: 'كريم هاني عادل', phone: '01120002203', parent_phone: '01110002203', group_id: 3, branch_id: 2, billing_type: 'monthly', discount_type: 'none', discount_value: 0 },
                { id: 11, serial_number: 'STU-2004', name: 'جنى عمرو مجدي', phone: '01120002204', parent_phone: '01110002204', group_id: 4, branch_id: 2, billing_type: 'monthly', discount_type: 'none', discount_value: 0 },
                { id: 12, serial_number: 'STU-2005', name: 'آدم تامر سليمان', phone: '01120002205', parent_phone: '01110002205', group_id: 4, branch_id: 2, billing_type: 'monthly', discount_type: 'none', discount_value: 0 },
            ],
            schedules: [
                { id: 1, branch_id: 1, group_id: 1, teacher_id: 1, room_id: 1, day_of_week: 0, start_time: '16:00', end_time: '18:00', notes: 'حصة شرح + حل تدريبات' },
                { id: 2, branch_id: 1, group_id: 1, teacher_id: 1, room_id: 1, day_of_week: 3, start_time: '16:00', end_time: '18:00', notes: 'مراجعة أسبوعية' },
                { id: 3, branch_id: 1, group_id: 2, teacher_id: 2, room_id: 2, day_of_week: 1, start_time: '17:00', end_time: '19:00', notes: 'معمل فيزياء وتطبيقات' },
                { id: 4, branch_id: 1, group_id: 2, teacher_id: 2, room_id: 2, day_of_week: 4, start_time: '17:00', end_time: '19:00', notes: 'حل امتحانات' },
                { id: 5, branch_id: 2, group_id: 3, teacher_id: 3, room_id: 3, day_of_week: 2, start_time: '15:30', end_time: '17:30', notes: 'كيمياء عضوية' },
                { id: 6, branch_id: 2, group_id: 3, teacher_id: 3, room_id: 3, day_of_week: 5, start_time: '15:30', end_time: '17:30', notes: 'مراجعة وتقييم' },
                { id: 7, branch_id: 2, group_id: 4, teacher_id: 4, room_id: 4, day_of_week: 0, start_time: '14:00', end_time: '16:00', notes: 'قواعد ومحادثة' },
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
                { id: 2, teacher_id: 2, branch_id: 1, base_amount: 393.5, bonus: 0, deduction: 0, paid_amount: 393.5, paid_at: '2026-12-22', notes: 'نسبة 60% من تحصيل الفيزياء' },
            ],
            users: [
                { id: 1, full_name: 'الأستاذة نجوان', username: 'demo', email: 'demo@student.local', role: 'owner', branch_id: null, is_active: 1, totp_enabled: 0, totp_secret: 'JBSWY3DPEHPK3PXP' },
                { id: 2, full_name: 'أ. طارق المنصور', username: 'tarek', email: 'tarek@student.local', role: 'branch_manager', branch_id: 1, is_active: 1, totp_enabled: 0 },
                { id: 3, full_name: 'محاسب المركز', username: 'acc', email: 'acc@student.local', role: 'accountant', branch_id: null, is_active: 1, totp_enabled: 0 },
            ],
            security_logs: [
                { id: 1, created_at: '2026-12-29 09:15:00', username: 'demo', event_type: 'login_success', details: 'تسجيل دخول ناجح إلى لوحة التحكم', severity: 'info' },
                { id: 2, created_at: '2026-12-29 11:00:00', username: 'tarek', event_type: 'attendance_scan', details: 'تسجيل حضور مجموعة ثالثة ثانوي - رياضيات', severity: 'info' },
                { id: 3, created_at: '2026-12-29 12:10:00', username: 'demo', event_type: 'payment_recorded', details: 'تحصيل إيصال REC-2026-010 بمبلغ 168.00 ج.م', severity: 'info' },
            ],
        };
    }

    function loadDB() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (raw) return JSON.parse(raw);
        } catch {}
        const d = seedData();
        localStorage.setItem(STORAGE_KEY, JSON.stringify(d));
        return d;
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
    };

    function saveDB() {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(DB));
    }

    function nextId(arr) {
        return arr.reduce((m, x) => Math.max(m, Number(x.id || 0)), 0) + 1;
    }

    function esc(s) {
        return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    function money(v) {
        const n = Number(v || 0);
        return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ج.م';
    }

    function todayISO() {
        return new Date().toISOString().slice(0, 10);
    }

    function addLog(event_type, details, severity = 'info') {
        const user = getAuthUser();
        DB.security_logs.unshift({
            id: nextId(DB.security_logs),
            created_at: new Date().toISOString().replace('T', ' ').slice(0, 19),
            username: user ? user.username : 'demo',
            event_type,
            details,
            severity,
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
        const colors = { success: 'background:#16a34a;color:#fff;', danger: 'background:#dc2626;color:#fff;', warning: 'background:#d97706;color:#fff;', info: 'background:#1b365d;color:#fff;' };
        const icons = { success: 'fa-circle-check', danger: 'fa-circle-xmark', warning: 'fa-triangle-exclamation', info: 'fa-circle-info' };
        const t = document.createElement('div');
        t.className = 'app-toast';
        t.setAttribute('style', colors[type] || colors.info);
        t.innerHTML = `<i class="fas ${icons[type] || icons.info}"></i><span>${esc(message)}</span>`;
        stack.appendChild(t);
        setTimeout(() => { t.style.opacity = '0'; t.style.transition = 'opacity 0.3s'; setTimeout(() => t.remove(), 320); }, 3000);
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
        const dlg = document.getElementById('dynamicModalDialog');
        dlg.className = 'modal-dialog modal-dialog-centered ' + size;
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
        if (window.JsBarcode) {
            JsBarcode('#genSvg', code, { format: 'CODE128', width: 2, height: 64, displayValue: true, fontSize: 14 });
        }
        bootstrap.Modal.getOrCreateInstance(document.getElementById('barcodeModal')).show();
    }

    function byId(arr, id) {
        return arr.find((x) => Number(x.id) === Number(id));
    }

    function studentOutstanding(sid) {
        return DB.invoices
            .filter((i) => Number(i.student_id) === Number(sid) && i.status !== 'paid')
            .reduce((s, i) => s + Math.max(0, Number(i.net_amount) - Number(i.paid_amount)), 0);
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
            totals.revenue += revenue;
            totals.expenses += expenses;
            totals.payouts += payouts;
            totals.arrears += arrears;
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
                pageLength: 15,
                order: [],
                autoWidth: false,
            });
        });
    }

    function getAuthUser() {
        try { return JSON.parse(localStorage.getItem(AUTH_KEY) || 'null'); } catch { return null; }
    }

    function setAuthUser(u) {
        if (u) localStorage.setItem(AUTH_KEY, JSON.stringify(u));
        else localStorage.removeItem(AUTH_KEY);
    }

    const TITLES = {
        dashboard: 'لوحة التحكم الرئيسية',
        branches: 'إدارة الفروع والملخص المالي',
        groups: 'إدارة المجموعات',
        students: 'إدارة الطلاب',
        teachers: 'إدارة المدرسين',
        rooms: 'إدارة القاعات',
        schedule: 'الجدول الأسبوعي',
        attendance: 'تسجيل الحضور والباركود',
        exams: 'إدارة الامتحانات',
        grades: 'رصد الدرجات والباركود',
        finance: 'المالية والتحصيل والمصروفات',
        payouts: 'مستحقات المدرسين',
        reports: 'التقارير والإحصائيات',
        users: 'المستخدمون والصلاحيات',
        security_logs: 'سجل الحماية والتدقيق',
        security_2fa: 'المصادقة الثنائية (2FA)',
    };

    function currentRoute() {
        const h = (location.hash || '#branches').replace('#', '').split('?')[0];
        return TITLES[h] ? h : 'branches';
    }

    function render() {
        const user = getAuthUser();
        const loginView = document.getElementById('loginView');
        const appShell = document.getElementById('appShell');
        if (!user) {
            loginView.classList.remove('d-none');
            appShell.classList.add('d-none');
            return;
        }
        loginView.classList.add('d-none');
        appShell.classList.remove('d-none');

        const route = currentRoute();
        document.getElementById('topbarTitle').textContent = TITLES[route];
        document.title = TITLES[route] + ' - الأحياء والعلوم المتكاملة | الأستاذة نجوان';
        document.getElementById('sidebarUserName').textContent = user.full_name;
        const d = new Date();
        document.getElementById('topbarDate').textContent = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
        const uLive = byId(DB.users, user.id) || user;
        const chip = document.getElementById('chip2fa');
        chip.className = 'topbar-chip ' + (uLive.totp_enabled ? 'chip-2fa-on' : 'chip-2fa-off');
        document.getElementById('chip2faText').textContent = uLive.totp_enabled ? '2FA مفعّل' : 'تفعيل 2FA';

        document.querySelectorAll('#sidebarNav .nav-link').forEach((a) => {
            a.classList.toggle('active', a.dataset.route === route);
        });

        const container = document.getElementById('pageContainer');
        const views = {
            dashboard: renderDashboard,
            branches: renderBranches,
            groups: renderGroups,
            students: renderStudents,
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
            security_2fa: render2FA,
        };
        container.innerHTML = views[route]();
        bindPageEvents(route);
        initDT();
    }

    // ==================== VIEWS ====================
    function renderDashboard() {
        const { totals } = computeBranches(state.dateFrom, state.dateTo);
        const recentPay = DB.payments.filter((p) => !p.is_void).slice(-6).reverse();
        const recentLec = DB.lectures.slice(-5).reverse();
        return `
        <div class="page-head">
            <div><h5>مرحباً، ${esc(getAuthUser().full_name)}</h5><small>نظرة شاملة فورية على المركز التعليمي والفروع والمالية</small></div>
            <div class="d-flex gap-2">
                <a href="#attendance" class="btn btn-primary"><i class="fas fa-barcode me-1"></i> تسجيل الحضور</a>
                <a href="#students" class="btn btn-accent"><i class="fas fa-user-plus me-1"></i> الطلاب</a>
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
            <div class="col-6 col-lg-3"><div class="card stat-card"><div class="card-body d-flex align-items-center gap-3 p-3">
                <div class="stat-icon" style="background:var(--success-soft);color:var(--success)"><i class="fas fa-coins"></i></div>
                <div><div class="stat-value" style="font-size:1.2rem">${money(totals.revenue)}</div><div class="stat-label">تحصيل الفترة</div></div>
            </div></div></div>
            <div class="col-6 col-lg-3"><div class="card stat-card"><div class="card-body d-flex align-items-center gap-3 p-3">
                <div class="stat-icon" style="background:var(--danger-soft);color:var(--danger)"><i class="fas fa-clock"></i></div>
                <div><div class="stat-value" style="font-size:1.2rem">${money(totals.arrears)}</div><div class="stat-label">متأخرات التحصيل</div></div>
            </div></div></div>
        </div>
        <div class="row g-3">
            <div class="col-lg-7"><div class="card h-100">
                <div class="card-header d-flex justify-content-between align-items-center"><span><i class="fas fa-receipt me-2" style="color:var(--accent)"></i>آخر إيصالات التحصيل</span><a href="#finance" class="btn btn-sm btn-outline-primary">عرض الكل</a></div>
                <div class="card-body p-0"><div class="table-responsive"><table class="table">
                    <thead><tr><th>الإيصال</th><th>الطالب</th><th>الفرع</th><th>المبلغ</th><th>التاريخ</th></tr></thead>
                    <tbody>${recentPay.map((p) => `<tr><td><code>${esc(p.receipt_number)}</code></td><td class="fw-bold">${esc(byId(DB.students, p.student_id)?.name || '-')}</td><td class="small text-muted">${esc(byId(DB.branches, p.branch_id)?.name || '-')}</td><td class="text-success fw-bold">${money(p.amount)}</td><td class="small text-muted">${esc(p.paid_at)}</td></tr>`).join('')}</tbody>
                </table></div></div>
            </div></div>
            <div class="col-lg-5"><div class="card h-100">
                <div class="card-header d-flex justify-content-between align-items-center"><span><i class="fas fa-clipboard-check me-2" style="color:var(--accent)"></i>آخر جلسات الحضور</span><a href="#attendance" class="btn btn-sm btn-outline-primary">فتح الحضور</a></div>
                <div class="list-group list-group-flush">${recentLec.map((l) => {
                    const cnt = DB.attendance.filter((a) => a.lecture_id === l.id && (a.status === 'present' || a.status === 'compensatory')).length;
                    return `<a href="#attendance" class="list-group-item list-group-item-action d-flex justify-content-between align-items-center py-3"><div><div class="fw-bold small">${esc(l.title)}</div><small class="text-muted">${esc(byId(DB.groups, l.group_id)?.name || '')} · ${esc(l.lecture_date)}</small></div><span class="badge badge-soft-success">${cnt} حاضر</span></a>`;
                }).join('')}</div>
            </div></div>
        </div>`;
    }

    function renderBranches() {
        const { rows, totals } = computeBranches(state.dateFrom, state.dateTo);
        return `
        <div class="page-head">
            <div><h5>إدارة الفروع والملخص الشامل</h5><small>${rows.length} فرع مسجل</small></div>
            <button type="button" class="btn btn-primary" id="btnAddBranch"><i class="fas fa-plus me-1"></i> فرع جديد</button>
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
                <div class="stat-icon" style="background:var(--warning-soft);color:var(--accent-dark)"><i class="fas fa-clock"></i></div>
                <div><div class="stat-value" style="font-size:1.2rem">${money(totals.arrears)}</div><div class="stat-label">متأخرات التحصيل</div></div>
            </div></div></div>
        </div>
        <div class="card mb-4">
            <div class="card-header"><i class="fas fa-chart-pie me-2" style="color:var(--accent)"></i>الملخص المالي والتشغيلي لكل فرع</div>
            <div class="card-body p-0"><div class="table-responsive"><table class="table">
                <thead><tr><th>الفرع</th><th>الطلاب</th><th>المجموعات</th><th>القاعات</th><th>الإيرادات</th><th>المصروفات</th><th>مستحقات المدرسين</th><th>المتأخرات</th><th>صافي الربح</th></tr></thead>
                <tbody>${rows.map((b) => `<tr>
                    <td><strong>${esc(b.name)}</strong></td>
                    <td><span class="badge badge-soft-primary">${b.students_count}</span></td>
                    <td>${b.groups_count}</td>
                    <td>${b.rooms_count}</td>
                    <td class="text-success fw-bold">${money(b.revenue)}</td>
                    <td class="text-danger">${money(b.expenses)}</td>
                    <td class="text-warning fw-semibold">${money(b.payouts)}</td>
                    <td class="text-muted">${money(b.arrears)}</td>
                    <td><span class="badge ${b.net_profit >= 0 ? 'badge-soft-success' : 'badge-soft-danger'}">${money(b.net_profit)}</span></td>
                </tr>`).join('')}</tbody>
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
                    <button type="button" class="btn btn-sm btn-outline-primary flex-fill" data-open-branch-finance="${b.id}"><i class="fas fa-coins me-1"></i> المالية</button>
                    <button type="button" class="btn btn-sm btn-outline-warning flex-fill" data-edit-branch="${b.id}"><i class="fas fa-pen me-1"></i> تعديل</button>
                    ${b.id !== 1 ? `<button type="button" class="btn btn-sm btn-outline-danger" data-del-branch="${b.id}"><i class="fas fa-trash"></i></button>` : ''}
                </div>
            </div></div></div>`).join('')}</div>`;
    }

    function renderGroups() {
        return `
        <div class="page-head"><div><h5>إدارة المجموعات الدراسية</h5><small>${DB.groups.length} مجموعة مسجلة</small></div>
            <button type="button" class="btn btn-primary" id="btnAddGroup"><i class="fas fa-plus me-1"></i> مجموعة جديدة</button>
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
                    <button type="button" class="btn btn-sm btn-outline-primary flex-fill" data-open-group-att="${g.id}"><i class="fas fa-clipboard-check me-1"></i> الحضور</button>
                    <button type="button" class="btn btn-sm btn-outline-warning flex-fill" data-edit-group="${g.id}"><i class="fas fa-pen me-1"></i> تعديل</button>
                    <button type="button" class="btn btn-sm btn-outline-danger" data-del-group="${g.id}"><i class="fas fa-trash"></i></button>
                </div>
            </div></div></div>`;
        }).join('')}</div>`;
    }

    function renderStudents() {
        return `
        <div class="page-head"><div><h5>إدارة الطلاب</h5><small>${DB.students.length} طالب مسجل</small></div>
            <button type="button" class="btn btn-primary" id="btnAddStudent"><i class="fas fa-user-plus me-1"></i> تسجيل طالب جديد</button>
        </div>
        <div class="card"><div class="card-body p-0"><div class="table-responsive"><table class="table dt-table">
            <thead><tr><th>#</th><th>الكود</th><th>الطالب</th><th>المجموعة</th><th>الهاتف</th><th>ولي الأمر</th><th>المتأخرات</th><th>الإجراءات</th></tr></thead>
            <tbody>${DB.students.map((s, idx) => {
                const bal = studentOutstanding(s.id);
                const grp = byId(DB.groups, s.group_id)?.name || 'بدون مجموعة';
                return `<tr>
                    <td>${idx + 1}</td>
                    <td><span class="badge badge-soft-navy">${esc(s.serial_number)}</span></td>
                    <td><div class="d-flex align-items-center gap-2"><span class="avatar-placeholder">${esc(s.name[0])}</span><div><div class="fw-bold">${esc(s.name)}</div><small class="text-muted">${esc(byId(DB.branches, s.branch_id)?.name || '')}</small></div></div></td>
                    <td><span class="badge badge-soft-primary">${esc(grp)}</span></td>
                    <td>${esc(s.phone || '-')}</td>
                    <td>${esc(s.parent_phone || '-')}</td>
                    <td>${bal > 0 ? `<span class="badge badge-soft-danger">${money(bal)}</span>` : `<span class="badge badge-soft-success">خالص</span>`}</td>
                    <td><div class="d-flex gap-1">
                        <button type="button" class="btn btn-sm btn-outline-primary" data-view-student="${s.id}" title="ملف الطالب"><i class="fas fa-eye"></i></button>
                        <button type="button" class="btn btn-sm btn-outline-secondary" data-bc-code="${esc(s.serial_number)}" data-bc-label="${esc(s.name)}" data-bc-sub="${esc(grp)}" title="باركود"><i class="fas fa-barcode"></i></button>
                        <button type="button" class="btn btn-sm btn-outline-warning" data-edit-student="${s.id}"><i class="fas fa-pen"></i></button>
                        <button type="button" class="btn btn-sm btn-outline-danger" data-del-student="${s.id}"><i class="fas fa-trash"></i></button>
                    </div></td>
                </tr>`;
            }).join('')}</tbody>
        </table></div></div></div>`;
    }

    function renderTeachers() {
        return `
        <div class="page-head"><div><h5>إدارة المدرسين</h5><small>${DB.teachers.length} مدرس مسجل</small></div>
            <button type="button" class="btn btn-primary" id="btnAddTeacher"><i class="fas fa-plus me-1"></i> مدرس جديد</button>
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
                    <button type="button" class="btn btn-sm btn-outline-warning" data-edit-teacher="${t.id}"><i class="fas fa-pen"></i></button>
                    <button type="button" class="btn btn-sm btn-outline-danger" data-del-teacher="${t.id}"><i class="fas fa-trash"></i></button>
                </div></td>
            </tr>`).join('')}</tbody>
        </table></div></div></div>`;
    }

    function renderRooms() {
        return `
        <div class="page-head"><div><h5>إدارة القاعات الدراسية</h5><small>${DB.rooms.length} قاعة مسجلة</small></div>
            <button type="button" class="btn btn-primary" id="btnAddRoom"><i class="fas fa-plus me-1"></i> قاعة جديدة</button>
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
                    <button type="button" class="btn btn-sm btn-outline-warning flex-fill" data-edit-room="${r.id}"><i class="fas fa-pen me-1"></i> تعديل</button>
                    <button type="button" class="btn btn-sm btn-outline-danger" data-del-room="${r.id}"><i class="fas fa-trash"></i></button>
                </div>
            </div></div></div>`).join('')}</div>`;
    }

    function renderSchedule() {
        return `
        <div class="page-head"><div><h5>الجدول الأسبوعي للحصص</h5><small>${DB.schedules.length} موعد أسبوعي</small></div>
            <div class="d-flex gap-2">
                <button type="button" class="btn btn-outline-secondary btn-sm" onclick="window.print()"><i class="fas fa-print"></i></button>
                <button type="button" class="btn btn-primary" id="btnAddSchedule"><i class="fas fa-plus me-1"></i> موعد جديد</button>
            </div>
        </div>
        <div class="row g-3 anim-stagger">${DAYS_AR.map((dayName, dIdx) => {
            const list = DB.schedules.filter((s) => Number(s.day_of_week) === dIdx).sort((a, b) => a.start_time.localeCompare(b.start_time));
            return `<div class="col-md-6 col-lg-4"><div class="card h-100">
                <div class="card-header d-flex justify-content-between align-items-center"><span><i class="fas fa-calendar-day me-2" style="color:var(--accent)"></i>${dayName}</span><span class="badge badge-soft-navy">${list.length}</span></div>
                <div class="card-body p-2">${list.length ? list.map((sc) => `
                    <div class="p-2 mb-2 rounded-3 border" style="background:var(--bg-subtle)">
                        <div class="d-flex justify-content-between align-items-start gap-2">
                            <div class="flex-1-min0">
                                <div class="fw-bold small text-truncate">${esc(byId(DB.groups, sc.group_id)?.name || '-')}</div>
                                <div class="small text-muted"><i class="fas fa-clock me-1"></i>${esc(sc.start_time)} - ${esc(sc.end_time)}</div>
                                <div class="small text-muted"><i class="fas fa-chalkboard-user me-1"></i>${esc(byId(DB.teachers, sc.teacher_id)?.name || '-')} · ${esc(byId(DB.rooms, sc.room_id)?.name || '-')}</div>
                            </div>
                            <button type="button" class="btn btn-sm btn-outline-danger py-0 px-2 no-print" data-del-schedule="${sc.id}"><i class="fas fa-trash"></i></button>
                        </div>
                    </div>`).join('') : '<div class="text-center text-muted small py-3">لا توجد حصص</div>'}</div>
            </div></div>`;
        }).join('')}</div>`;
    }

    function renderAttendance() {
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
        <div class="page-head"><div><h5>تسجيل الحضور والانصراف بالباركود</h5><small>يدعم قارئ الباركود، كود التجاوز للغياب، والحضور التعويضي</small></div>
            ${DB.groups.length ? '<button type="button" class="btn btn-primary" id="btnAddLecture"><i class="fas fa-plus me-1"></i> محاضرة جديدة</button>' : ''}
        </div>
        ${!DB.groups.length ? '<div class="alert alert-info">أضف فرعاً ومجموعة أولاً من القائمة الجانبية لبدء تسجيل الحضور.</div>' : `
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
        </table></div></div></div>` : '<div class="alert alert-info">افتح محاضرة جديدة لبدء تسجيل الحضور.</div>'}`}`;
    }

    function renderExams() {
        return `
        <div class="page-head"><div><h5>إدارة الامتحانات والباركود</h5><small>${DB.exams.length} امتحان مسجل</small></div>
            <button type="button" class="btn btn-primary" id="btnAddExam"><i class="fas fa-plus me-1"></i> امتحان جديد</button>
        </div>
        <div class="card"><div class="card-body p-0"><div class="table-responsive"><table class="table dt-table">
            <thead><tr><th>#</th><th>الكود</th><th>الامتحان</th><th>التاريخ</th><th>العظمى / النجاح</th><th>المرصود</th><th>الإجراءات</th></tr></thead>
            <tbody>${DB.exams.map((ex, i) => {
                const cnt = DB.grades.filter((g) => g.exam_id === ex.id).length;
                return `<tr><td>${i + 1}</td><td><span class="badge badge-soft-navy">${esc(ex.serial_number)}</span></td><td class="fw-bold">${esc(ex.name)}</td><td>${esc(ex.exam_date)}</td><td><strong>${ex.max_grade}</strong> / ${ex.pass_grade}</td><td><span class="badge badge-soft-success">${cnt}</span></td>
                <td><div class="d-flex gap-1">
                    <button type="button" class="btn btn-sm btn-outline-primary" data-open-exam-grades="${ex.id}" title="رصد الدرجات"><i class="fas fa-star"></i></button>
                    <button type="button" class="btn btn-sm btn-outline-secondary" data-bc-code="${esc(ex.serial_number)}" data-bc-label="${esc(ex.name)}" data-bc-sub="${esc(ex.exam_date)}" title="باركود"><i class="fas fa-barcode"></i></button>
                    <button type="button" class="btn btn-sm btn-outline-danger" data-del-exam="${ex.id}"><i class="fas fa-trash"></i></button>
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
        <div class="page-head"><div><h5>رصد درجات الامتحانات</h5><small>حفظ فوري وحساب آلي للنسبة المئوية والنجاح</small></div></div>
        <div class="card mb-3"><div class="card-body py-3">
            <label class="form-label">اختر الامتحان</label>
            <select id="gradeExamSel" class="form-select">${DB.exams.map((e) => `<option value="${e.id}" ${e.id === exam.id ? 'selected' : ''}>${esc(e.serial_number)} — ${esc(e.name)} (من ${e.max_grade})</option>`).join('')}</select>
        </div></div>
        <div class="card">
            <div class="card-header d-flex justify-content-between align-items-center"><span>${esc(exam.name)} — العظمى: ${exam.max_grade} | النجاح: ${exam.pass_grade}</span><button type="button" class="btn btn-primary btn-sm" id="btnSaveAllGrades"><i class="fas fa-save me-1"></i> حفظ الدرجات</button></div>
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
                <td>${rem > 0 ? `<button type="button" class="btn btn-sm btn-primary" data-pay-inv="${i.id}">سداد</button>` : '<i class="fas fa-check text-success"></i>'}</td></tr>`;
            }).join('')}</tbody></table>`;
        } else if (state.financeTab === 'payments') {
            tableHtml = `<table class="table dt-table"><thead><tr><th>الإيصال</th><th>الطالب</th><th>المبلغ</th><th>الطريقة</th><th>التاريخ</th><th>الحالة</th><th>إلغاء</th></tr></thead><tbody>${pays.map((p) => `
                <tr class="${p.is_void ? 'opacity-50' : ''}"><td><code>${esc(p.receipt_number)}</code></td><td class="fw-bold">${esc(byId(DB.students, p.student_id)?.name || '-')}</td><td class="text-success fw-bold">${money(p.amount)}</td><td>${p.method === 'cash' ? 'نقدي' : p.method === 'vodafone_cash' ? 'فودافون كاش' : 'إنستاباي'}</td><td>${esc(p.paid_at)}</td>
                <td>${p.is_void ? '<span class="badge badge-soft-danger">ملغي</span>' : '<span class="badge badge-soft-success">ساري</span>'}</td>
                <td>${!p.is_void ? `<button type="button" class="btn btn-sm btn-outline-danger" data-void-pay="${p.id}">إلغاء</button>` : ''}</td></tr>`).join('')}</tbody></table>`;
        } else {
            tableHtml = `<table class="table dt-table"><thead><tr><th>التاريخ</th><th>الفرع</th><th>التصنيف</th><th>البيان</th><th>المبلغ</th><th>حذف</th></tr></thead><tbody>${exps.map((e) => `
                <tr><td>${esc(e.expense_date)}</td><td>${esc(byId(DB.branches, e.branch_id)?.name || '-')}</td><td><span class="badge badge-soft-primary">${esc(e.category)}</span></td><td class="fw-bold">${esc(e.title)}</td><td class="text-danger fw-bold">${money(e.amount)}</td>
                <td><button type="button" class="btn btn-sm btn-outline-danger" data-del-exp="${e.id}"><i class="fas fa-trash"></i></button></td></tr>`).join('')}</tbody></table>`;
        }

        return `
        <div class="page-head"><div><h5>المالية والتحصيل والمصروفات</h5><small>الفواتير والأقساط وإلغاء الإيصالات بكود التجاوز السري</small></div>
            <div class="d-flex gap-2">
                <select id="finBranchSel" class="form-select form-select-sm"><option value="">كل الفروع</option>${DB.branches.map((b) => `<option value="${b.id}" ${String(b.id) === String(state.financeBranchId) ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select>
                <button type="button" class="btn btn-primary btn-sm" id="btnAddInvoice"><i class="fas fa-plus me-1"></i> فاتورة</button>
                <button type="button" class="btn btn-outline-danger btn-sm" id="btnAddExpense"><i class="fas fa-minus-circle me-1"></i> مصروف</button>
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
        if (!t) {
            return `<div class="page-head"><div><h5>مستحقات وحاسبة صرف المدرسين</h5><small>احتساب آلي لنسبة المدرس مع المكافآت والخصومات</small></div></div>
            <div class="alert alert-info">لا يوجد مدرسون مسجلون بعد — أضف مدرساً من قسم «المدرسون» أولاً.</div>`;
        }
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
        <div class="card"><div class="card-header"><i class="fas fa-chart-bar me-2" style="color:var(--accent)"></i>نسب نجاح الامتحانات</div><div class="card-body p-0"><div class="table-responsive"><table class="table dt-table">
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
        <div class="page-head"><div><h5>المستخدمون ومصفوفة الصلاحيات</h5><small>${DB.users.length} حساب مسجل</small></div>
            <button type="button" class="btn btn-primary" id="btnAddUser"><i class="fas fa-user-plus me-1"></i> مستخدم جديد</button>
        </div>
        <div class="card"><div class="card-body p-0"><div class="table-responsive"><table class="table dt-table">
            <thead><tr><th>الاسم</th><th>اسم المستخدم</th><th>البريد</th><th>الدور</th><th>الحالة</th><th>إجراءات</th></tr></thead>
            <tbody>${DB.users.map((u) => `<tr><td class="fw-bold">${esc(u.full_name)}</td><td><code>${esc(u.username)}</code></td><td>${esc(u.email)}</td><td><span class="badge badge-soft-primary">${esc(PERMISSION_PRESETS[u.role]?.label || u.role)}</span></td>
            <td><span class="badge ${u.is_active ? 'badge-soft-success' : 'badge-soft-danger'}">${u.is_active ? 'نشط' : 'موقوف'}</span></td>
            <td>${u.id !== 1 ? `<button type="button" class="btn btn-sm btn-outline-danger" data-del-user="${u.id}"><i class="fas fa-trash"></i></button>` : '<span class="text-muted small">الأساسي</span>'}</td></tr>`).join('')}</tbody>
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
        const u = byId(DB.users, getAuthUser().id) || DB.users[0];
        return `
        <div class="page-head"><div><h5>المصادقة الثنائية (2FA - Google Authenticator)</h5><small>تأمين الحساب برمز QR ورموز استرداد طارئة</small></div></div>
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

        if (route === 'branches') {
            document.getElementById('branchFilterForm')?.addEventListener('submit', (e) => {
                e.preventDefault();
                state.dateFrom = document.getElementById('bfFrom').value;
                state.dateTo = document.getElementById('bfTo').value;
                render();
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
                const status = st.group_id === state.attGroupId ? 'present' : 'compensatory';
                markAtt(st.id, status);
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
                c.querySelectorAll('.spa-grade-inp').forEach((inp) => {
                    if (inp.value === '') return;
                    const sid = Number(inp.dataset.sid), val = Number(inp.value);
                    const ex = DB.grades.find((g) => g.exam_id === state.gradeExamId && g.student_id === sid);
                    if (ex) ex.grade = val;
                    else DB.grades.push({ id: nextId(DB.grades), exam_id: state.gradeExamId, student_id: sid, grade: val });
                });
                saveDB(); showToast('success', 'تم حفظ الدرجات بنجاح'); render();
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
            document.getElementById('btnAddUser')?.addEventListener('click', () => openUserModal());
            c.querySelectorAll('[data-del-user]').forEach((b) => b.addEventListener('click', () => confirmAction('حذف المستخدم؟', () => { DB.users = DB.users.filter((x) => x.id !== Number(b.dataset.delUser)); saveDB(); render(); })));
        }

        if (route === 'security_2fa') {
            const box = document.getElementById('spaQrBox');
            const u = byId(DB.users, getAuthUser().id) || DB.users[0];
            if (box && window.QRCode) new QRCode(box, { text: `otpauth://totp/StudentSystem:${u.email}?secret=${u.totp_secret || 'JBSWY3DPEHPK3PXP'}&issuer=StudentSystem`, width: 170, height: 170 });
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
        saveDB();
        showToast('success', 'تم تسجيل الحضور بنجاح');
        render();
    }

    // ==================== MODALS ====================
    function openBranchModal(b) {
        openModal(`
            <div class="modal-header"><h5 class="modal-title fw-bold">${b ? 'تعديل بيانات الفرع' : 'إضافة فرع جديد'}</h5><button type="button" class="btn-close" data-bs-dismiss="modal"></button></div>
            <form id="mForm"><div class="modal-body">
                <div class="mb-3"><label class="form-label">اسم الفرع *</label><input name="name" class="form-control" value="${esc(b?.name || '')}" required></div>
                <div class="mb-3"><label class="form-label">العنوان</label><input name="address" class="form-control" value="${esc(b?.address || '')}"></div>
                <div class="row g-2 mb-3">
                    <div class="col-6"><label class="form-label">الهاتف</label><input name="phone" class="form-control" value="${esc(b?.phone || '')}"></div>
                    <div class="col-6"><label class="form-label">مسؤول الفرع</label><input name="manager_name" class="form-control" value="${esc(b?.manager_name || '')}"></div>
                </div>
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
                <div class="mb-3"><label class="form-label">اسم المجموعة *</label><input name="name" class="form-control" value="${esc(g?.name || '')}" required></div>
                <div class="mb-3"><label class="form-label">الوصف</label><input name="description" class="form-control" value="${esc(g?.description || '')}"></div>
                <div class="row g-2 mb-3">
                    <div class="col-6"><label class="form-label">الفرع</label><select name="branch_id" class="form-select">${DB.branches.map((x) => `<option value="${x.id}" ${g?.branch_id === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div>
                    <div class="col-6"><label class="form-label">المدرس</label><select name="teacher_id" class="form-select">${DB.teachers.map((x) => `<option value="${x.id}" ${g?.teacher_id === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div>
                </div>
                <div class="row g-2">
                    <div class="col-6"><label class="form-label">القاعة</label><select name="room_id" class="form-select">${DB.rooms.map((x) => `<option value="${x.id}" ${g?.room_id === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div>
                    <div class="col-6"><label class="form-label">الرسوم (ج.م)</label><input type="number" name="default_fee" class="form-control" value="${g?.default_fee ?? 300}"></div>
                </div>
            </div><div class="modal-footer"><button type="button" class="btn btn-light" data-bs-dismiss="modal">إلغاء</button><button type="submit" class="btn btn-primary">حفظ</button></div></form>`);
        document.getElementById('mForm').addEventListener('submit', (e) => {
            e.preventDefault();
            const fd = new FormData(e.target);
            const obj = { id: g ? g.id : nextId(DB.groups), name: fd.get('name'), description: fd.get('description'), branch_id: Number(fd.get('branch_id')), teacher_id: Number(fd.get('teacher_id')), room_id: Number(fd.get('room_id')), billing_type: 'monthly', default_fee: Number(fd.get('default_fee')) };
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
                    <div class="col-6"><label class="form-label">هاتف ولي الأمر</label><input name="parent_phone" class="form-control" value="${esc(s?.parent_phone || '')}"></div>
                </div>
                <div class="row g-2">
                    <div class="col-6"><label class="form-label">الفرع</label><select name="branch_id" class="form-select">${DB.branches.map((x) => `<option value="${x.id}" ${s?.branch_id === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div>
                    <div class="col-6"><label class="form-label">المجموعة</label><select name="group_id" class="form-select">${DB.groups.map((x) => `<option value="${x.id}" ${s?.group_id === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div>
                </div>
            </div><div class="modal-footer"><button type="button" class="btn btn-light" data-bs-dismiss="modal">إلغاء</button><button type="submit" class="btn btn-primary">حفظ</button></div></form>`);
        document.getElementById('mForm').addEventListener('submit', (e) => {
            e.preventDefault();
            const fd = new FormData(e.target);
            const id = s ? s.id : nextId(DB.students);
            const obj = { id, serial_number: s ? s.serial_number : `STU-${1000 + id}`, name: fd.get('name'), phone: fd.get('phone'), parent_phone: fd.get('parent_phone'), branch_id: Number(fd.get('branch_id')), group_id: Number(fd.get('group_id')), billing_type: 'monthly', discount_type: 'none', discount_value: 0 };
            if (s) Object.assign(s, obj); else DB.students.push(obj);
            saveDB(); closeModal(); showToast('success', 'تم حفظ بيانات الطالب'); render();
        });
    }

    function openStudentProfile(sid) {
        const s = byId(DB.students, sid);
        if (!s) return;
        const att = { present: 0, absent: 0, excused: 0, compensatory: 0 };
        DB.attendance.filter((a) => a.student_id === sid).forEach((a) => { if (att[a.status] !== undefined) att[a.status]++; });
        const invs = DB.invoices.filter((i) => i.student_id === sid);
        const grades = DB.grades.filter((g) => g.student_id === sid);
        const bal = studentOutstanding(sid);
        openModal(`
            <div class="modal-header"><h5 class="modal-title fw-bold">الملف الشامل للطالب</h5><button type="button" class="btn-close" data-bs-dismiss="modal"></button></div>
            <div class="modal-body">
                <div class="d-flex justify-content-between align-items-center flex-wrap gap-2 pb-3 mb-3 border-bottom">
                    <div class="d-flex align-items-center gap-3"><div class="avatar-placeholder" style="width:56px;height:56px;font-size:1.3rem">${esc(s.name[0])}</div><div><h6 class="fw-bold mb-1">${esc(s.name)}</h6><span class="badge badge-soft-navy">${esc(s.serial_number)}</span> <span class="badge badge-soft-primary">${esc(byId(DB.groups, s.group_id)?.name || '')}</span></div></div>
                    <span class="badge ${bal > 0 ? 'badge-soft-danger' : 'badge-soft-success'} px-3 py-2">${bal > 0 ? 'متأخرات: ' + money(bal) : 'خالص السداد'}</span>
                </div>
                <div class="row g-2 text-center mb-3">
                    <div class="col-3"><div class="p-2 rounded bg-light"><div class="fw-bold text-success">${att.present}</div><small class="text-muted">حاضر</small></div></div>
                    <div class="col-3"><div class="p-2 rounded bg-light"><div class="fw-bold text-danger">${att.absent}</div><small class="text-muted">غائب</small></div></div>
                    <div class="col-3"><div class="p-2 rounded bg-light"><div class="fw-bold text-warning">${att.excused}</div><small class="text-muted">معذور</small></div></div>
                    <div class="col-3"><div class="p-2 rounded bg-light"><div class="fw-bold text-info">${att.compensatory}</div><small class="text-muted">تعويضي</small></div></div>
                </div>
                <h6 class="fw-bold small mb-2">الفواتير (${invs.length})</h6>
                <table class="table table-sm mb-3"><thead><tr><th>الفاتورة</th><th>الفترة</th><th>المدفوع / الصافي</th></tr></thead><tbody>${invs.map((i) => `<tr><td><code>${esc(i.invoice_number)}</code></td><td>${esc(i.billing_period)}</td><td>${money(i.paid_amount)} / ${money(i.net_amount)}</td></tr>`).join('') || '<tr><td colspan="3" class="text-center text-muted">لا توجد فواتير</td></tr>'}</tbody></table>
                <h6 class="fw-bold small mb-2">الامتحانات (${grades.length})</h6>
                <table class="table table-sm"><thead><tr><th>الامتحان</th><th>الدرجة</th></tr></thead><tbody>${grades.map((g) => { const ex = byId(DB.exams, g.exam_id); return `<tr><td>${esc(ex?.name || '-')}</td><td><strong>${g.grade}</strong> / ${ex?.max_grade || 100}</td></tr>`; }).join('') || '<tr><td colspan="2" class="text-center text-muted">لا توجد درجات</td></tr>'}</tbody></table>
            </div>`, 'modal-lg');
    }

    function openTeacherModal(t) {
        openModal(`
            <div class="modal-header"><h5 class="modal-title fw-bold">${t ? 'تعديل المدرس' : 'إضافة مدرس جديد'}</h5><button type="button" class="btn-close" data-bs-dismiss="modal"></button></div>
            <form id="mForm"><div class="modal-body">
                <div class="row g-2 mb-3"><div class="col-6"><label class="form-label">الاسم *</label><input name="name" class="form-control" value="${esc(t?.name || '')}" required></div><div class="col-6"><label class="form-label">المادة</label><input name="subject" class="form-control" value="${esc(t?.subject || '')}"></div></div>
                <div class="row g-2 mb-3"><div class="col-6"><label class="form-label">الهاتف</label><input name="phone" class="form-control" value="${esc(t?.phone || '')}"></div><div class="col-6"><label class="form-label">الفرع</label><select name="branch_id" class="form-select">${DB.branches.map((b) => `<option value="${b.id}" ${t?.branch_id === b.id ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select></div></div>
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
                <div class="mb-3"><label class="form-label">الفرع</label><select name="branch_id" class="form-select">${DB.branches.map((b) => `<option value="${b.id}" ${r?.branch_id === b.id ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select></div>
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

    function openUserModal() {
        openModal(`
            <div class="modal-header"><h5 class="modal-title fw-bold">إنشاء مستخدم جديد</h5><button type="button" class="btn-close" data-bs-dismiss="modal"></button></div>
            <form id="mForm"><div class="modal-body">
                <div class="mb-3"><label class="form-label">الاسم الكامل *</label><input name="full_name" class="form-control" required></div>
                <div class="row g-2 mb-3"><div class="col-6"><label class="form-label">اسم المستخدم *</label><input name="username" class="form-control" required></div><div class="col-6"><label class="form-label">البريد *</label><input type="email" name="email" class="form-control" required></div></div>
                <div><label class="form-label">الدور</label><select name="role" class="form-select">${Object.entries(PERMISSION_PRESETS).map(([k, v]) => `<option value="${k}">${esc(v.label)}</option>`).join('')}</select></div>
            </div><div class="modal-footer"><button type="button" class="btn btn-light" data-bs-dismiss="modal">إلغاء</button><button type="submit" class="btn btn-primary">إنشاء</button></div></form>`);
        document.getElementById('mForm').addEventListener('submit', (e) => {
            e.preventDefault();
            const fd = new FormData(e.target);
            DB.users.push({ id: nextId(DB.users), full_name: fd.get('full_name'), username: fd.get('username'), email: fd.get('email'), role: fd.get('role'), branch_id: null, is_active: 1, totp_enabled: 0 });
            saveDB(); closeModal(); showToast('success', 'تم إنشاء المستخدم'); render();
        });
    }

    // ==================== BOOTSTRAP ====================
    document.addEventListener('DOMContentLoaded', () => {
        // Mobile sidebar drawer
        const sidebar = document.getElementById('appSidebar');
        const backdrop = document.getElementById('sidebarBackdrop');
        const closeDrawer = () => { sidebar.classList.remove('open'); backdrop.classList.remove('show'); document.body.style.overflow = ''; };
        document.getElementById('toggleSidebarBtn').addEventListener('click', () => {
            const open = sidebar.classList.toggle('open');
            backdrop.classList.toggle('show', open);
            document.body.style.overflow = open ? 'hidden' : '';
        });
        backdrop.addEventListener('click', closeDrawer);
        document.querySelectorAll('#sidebarNav .nav-link').forEach((a) => a.addEventListener('click', closeDrawer));

        // Login
        document.getElementById('btnFillDemo').addEventListener('click', () => {
            document.getElementById('identifier').value = 'demo@student.local';
            document.getElementById('password').value = 'demo123';
        });
        document.getElementById('loginForm').addEventListener('submit', (e) => {
            e.preventDefault();
            const id = document.getElementById('identifier').value.trim().toLowerCase();
            const pw = document.getElementById('password').value;
            const u = DB.users.find((x) => x.email.toLowerCase() === id || x.username.toLowerCase() === id);
            if (!u || (pw !== 'demo123' && pw !== 'admin123' && pw.length < 4)) {
                const err = document.getElementById('loginError');
                err.textContent = 'بيانات الدخول غير صحيحة. استخدم demo@student.local / demo123';
                err.classList.remove('d-none');
                return;
            }
            sessionStorage.removeItem('ss_logged_out');
            setAuthUser(u);
            addLog('login_success', 'تسجيل دخول ناجح إلى النظام');
            location.hash = '#branches';
            render();
        });

        document.getElementById('btnOpenWipeModal')?.addEventListener('click', () => {
            openModal(`
                <div class="modal-body text-center p-4">
                    <div class="confirm-icon-ring is-danger mx-auto mb-3"><i class="fas fa-triangle-exclamation"></i></div>
                    <h5 class="fw-800 mb-2" style="color:var(--navy-900)">مسح وتصفير كافة البيانات</h5>
                    <p class="text-muted small mb-3">سيتم حذف جميع الفروع والطلاب والمجموعات والمدرسين والحضور والامتحانات والفواتير للبدء ببيانات حقيقية 100%. هذا الإجراء لا يمكن التراجع عنه.</p>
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
                state.attGroupId = 0;
                state.attLectureId = 0;
                state.gradeExamId = 0;
                state.financeBranchId = '';
                state.payoutTeacherId = 0;
                saveDB();
                closeModal();
                showToast('success', 'تم مسح كافة البيانات التجريبية بنجاح! يمكنك البدء الآن ببياناتك الحقيقية.');
                location.hash = '#branches';
                render();
            });
        });

        document.getElementById('btnLogout').addEventListener('click', () => {
            sessionStorage.setItem('ss_logged_out', '1');
            setAuthUser(null);
            render();
        });

        document.getElementById('btnPrintBarcode').addEventListener('click', () => {
            document.body.classList.add('printing-barcode');
            window.print();
            setTimeout(() => document.body.classList.remove('printing-barcode'), 300);
        });

        // Backup Export / Import
        document.getElementById('btnExportBackup').addEventListener('click', () => {
            const blob = new Blob([JSON.stringify(DB, null, 2)], { type: 'application/json' });
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = `student-system-backup-${todayISO()}.json`;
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
                    if (!parsed.branches || !parsed.students) throw new Error('invalid');
                    DB = parsed;
                    saveDB();
                    showToast('success', 'تمت استعادة النسخة الاحتياطية بنجاح');
                    render();
                } catch { showToast('danger', 'ملف النسخة الاحتياطية غير صالح'); }
            };
            reader.readAsText(file);
        });

        // Auto-login demo on first visit so live URL opens straight into the exact /branches page!
        if (!getAuthUser() && !sessionStorage.getItem('ss_logged_out')) {
            setAuthUser(DB.users[0]);
        }

        window.addEventListener('hashchange', render);
        render();
    });
})();
