/* =========================================================================
   نظام إدارة الطلاب — المحرك التفاعلي الموحد (CSP-Safe / Zero inline JS)
   ========================================================================= */
(function () {
    'use strict';

    const csrfMeta = document.querySelector('meta[name="csrf-token"]');
    const CSRF_TOKEN = csrfMeta ? csrfMeta.getAttribute('content') : '';

    // إشعار عائم احترافي
    function showToast(type, message) {
        let stack = document.getElementById('toastStack');
        if (!stack) {
            stack = document.createElement('div');
            stack.id = 'toastStack';
            stack.className = 'toast-stack';
            document.body.appendChild(stack);
        }
        const colors = {
            success: 'background:#16a34a;color:#fff;',
            danger: 'background:#dc2626;color:#fff;',
            warning: 'background:#d97706;color:#fff;',
            info: 'background:#1b365d;color:#fff;',
        };
        const icons = {
            success: 'fa-circle-check',
            danger: 'fa-circle-xmark',
            warning: 'fa-triangle-exclamation',
            info: 'fa-circle-info',
        };
        const toast = document.createElement('div');
        toast.className = 'app-toast';
        toast.setAttribute('style', colors[type] || colors.info);
        const icon = document.createElement('i');
        icon.className = 'fas ' + (icons[type] || icons.info);
        const text = document.createElement('span');
        text.textContent = message;
        toast.appendChild(icon);
        toast.appendChild(text);
        stack.appendChild(toast);

        setTimeout(() => {
            toast.style.opacity = '0';
            toast.style.transition = 'opacity 0.3s ease';
            setTimeout(() => toast.remove(), 320);
        }, 3400);
    }

    async function postAjax(endpoint, formData) {
        if (!formData.has('_csrf')) {
            formData.append('_csrf', CSRF_TOKEN);
        }
        const response = await fetch(endpoint, {
            method: 'POST',
            headers: {
                'X-Requested-With': 'XMLHttpRequest',
                'X-CSRF-Token': CSRF_TOKEN,
                'Accept': 'application/json',
            },
            body: formData,
            credentials: 'same-origin',
        });
        const data = await response.json().catch(() => ({ success: false, error: 'استجابة غير صالحة من الخادم' }));
        if (!response.ok && data.success !== false) {
            data.success = false;
        }
        return data;
    }

    // 1. التحكم بالقائمة الجانبية على الجوال والتابلت
    function initSidebar() {
        const sidebar = document.getElementById('appSidebar');
        const backdrop = document.getElementById('sidebarBackdrop');
        const toggleBtn = document.getElementById('toggleSidebarBtn');
        if (!sidebar || !toggleBtn) return;

        const closeDrawer = () => {
            sidebar.classList.remove('open');
            if (backdrop) backdrop.classList.remove('show');
            document.body.style.overflow = '';
        };

        toggleBtn.addEventListener('click', () => {
            const isOpen = sidebar.classList.toggle('open');
            if (backdrop) backdrop.classList.toggle('show', isOpen);
            document.body.style.overflow = isOpen ? 'hidden' : '';
        });

        if (backdrop) backdrop.addEventListener('click', closeDrawer);
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && sidebar.classList.contains('open')) closeDrawer();
        });
    }

    // 2. إخفاء رسائل التنبيه التلقائي + أزرار الطباعة والتأكيد
    function initCommonControls() {
        document.querySelectorAll('.auto-dismiss-alert').forEach((el) => {
            setTimeout(() => {
                el.style.transition = 'opacity 0.4s ease';
                el.style.opacity = '0';
                setTimeout(() => el.remove(), 420);
            }, 4500);
        });

        // نافذة تأكيد احترافية في منتصف الشاشة (بدلاً من window.confirm المتصفح)
        let pendingConfirmForm = null;
        const confirmModalEl = document.getElementById('appConfirmModal');
        const confirmTitleEl = document.getElementById('appConfirmTitle');
        const confirmMsgEl = document.getElementById('appConfirmMessage');
        const confirmRingEl = document.getElementById('appConfirmIconRing');
        const confirmIconEl = document.getElementById('appConfirmIcon');
        const confirmOkBtn = document.getElementById('appConfirmSubmitBtn');

        if (confirmOkBtn && confirmModalEl) {
            confirmOkBtn.addEventListener('click', () => {
                if (!pendingConfirmForm) return;
                const targetForm = pendingConfirmForm;
                pendingConfirmForm = null;
                targetForm.dataset.confirmed = 'true';
                const inst = window.bootstrap ? window.bootstrap.Modal.getInstance(confirmModalEl) : null;
                if (inst) inst.hide();
                targetForm.submit();
            });
            confirmModalEl.addEventListener('hidden.bs.modal', () => {
                pendingConfirmForm = null;
            });
        }

        document.addEventListener('submit', (e) => {
            const form = e.target;
            if (!(form instanceof HTMLFormElement) || !form.dataset.confirm) return;
            if (form.dataset.confirmed === 'true') {
                delete form.dataset.confirmed;
                return;
            }
            e.preventDefault();

            if (!confirmModalEl || !window.bootstrap) return;
            pendingConfirmForm = form;

            const type = form.dataset.confirmType || 'danger';
            const title = form.dataset.confirmTitle || (type === 'warning' ? 'تأكيد الإجراء' : 'تأكيد الحذف');
            const btnLabel = form.dataset.confirmBtn || (type === 'warning' ? 'نعم، تأكيد' : 'نعم، حذف');

            if (confirmTitleEl) confirmTitleEl.textContent = title;
            if (confirmMsgEl) confirmMsgEl.textContent = form.dataset.confirm;
            if (confirmRingEl) {
                confirmRingEl.className = 'confirm-icon-ring mx-auto mb-3 ' + (type === 'warning' ? 'is-warning' : 'is-danger');
            }
            if (confirmIconEl) {
                confirmIconEl.className = 'fas ' + (type === 'warning' ? 'fa-triangle-exclamation' : 'fa-trash-can');
            }
            if (confirmOkBtn) {
                confirmOkBtn.textContent = btnLabel;
                confirmOkBtn.className = 'btn flex-fill ' + (type === 'warning' ? 'btn-accent' : 'btn-danger');
            }

            window.bootstrap.Modal.getOrCreateInstance(confirmModalEl).show();
        });

        // أزرار التعبئة التلقائية لبيانات الدخول التجريبي
        document.querySelectorAll('[data-fill-demo-email]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const idInp = document.getElementById('identifier');
                const passInp = document.getElementById('password');
                if (idInp) idInp.value = btn.dataset.fillDemoEmail || '';
                if (passInp) passInp.value = btn.dataset.fillDemoPass || '';
                if (passInp) passInp.focus();
            });
        });

        // أزرار الطباعة
        document.querySelectorAll('[data-action="print-page"]').forEach((btn) => {
            btn.addEventListener('click', () => window.print());
        });

        document.querySelectorAll('[data-action="print-barcode"]').forEach((btn) => {
            btn.addEventListener('click', () => {
                document.body.classList.add('printing-barcode');
                window.print();
                setTimeout(() => document.body.classList.remove('printing-barcode'), 300);
            });
        });

        // إرسال تلقائي لقوائم الفلترة
        document.querySelectorAll('select[data-auto-submit="true"]').forEach((sel) => {
            sel.addEventListener('change', () => {
                if (sel.form) sel.form.submit();
            });
        });

        // فتح مودال تلقائي عبر بارامتر الرابط (?modal=add)
        const params = new URLSearchParams(window.location.search);
        const modalParam = params.get('modal');
        if (modalParam === 'add') {
            const addModal = document.querySelector('[data-auto-modal="add"]');
            if (addModal && window.bootstrap) {
                new window.bootstrap.Modal(addModal).show();
            }
        }

        // عرض مودال اقتراح المصادقة الثنائية عند تسجيل الدخول
        const twoFaPrompt = document.getElementById('twoFaSuggestModal');
        if (twoFaPrompt && window.bootstrap) {
            const modal = new window.bootstrap.Modal(twoFaPrompt);
            setTimeout(() => modal.show(), 380);
            const dismissUrl = twoFaPrompt.dataset.dismissUrl;
            twoFaPrompt.addEventListener('hidden.bs.modal', () => {
                if (dismissUrl) {
                    const fd = new FormData();
                    postAjax(dismissUrl, fd).catch(() => {});
                }
            });
        }
    }

    // 3. تهيئة جداول DataTables بالعربية
    function initDataTables() {
        if (!window.jQuery || !window.jQuery.fn.DataTable) return;
        window.jQuery('.dt-table').each(function () {
            const $table = window.jQuery(this);
            const allowExport = $table.data('export') !== false && $table.data('export') !== 'false';
            const buttons = allowExport
                ? [
                      { extend: 'excel', text: '<i class="fas fa-file-excel me-1"></i> Excel', className: 'btn btn-success btn-sm' },
                      { extend: 'print', text: '<i class="fas fa-print me-1"></i> طباعة', className: 'btn btn-secondary btn-sm' },
                  ]
                : [];

            const dt = $table.DataTable({
                language: {
                    sEmptyTable: 'لا توجد بيانات',
                    sInfo: 'عرض _START_ إلى _END_ من أصل _TOTAL_ سجل',
                    sInfoEmpty: 'عرض 0 سجل',
                    sInfoFiltered: '(مصفّى من _MAX_ سجل)',
                    sLengthMenu: 'عرض _MENU_',
                    sSearch: 'بحث:',
                    sZeroRecords: 'لا توجد نتائج مطابقة',
                    oPaginate: { sFirst: 'الأول', sLast: 'الأخير', sNext: 'التالي', sPrevious: 'السابق' },
                },
                dom: allowExport ? 'Bfrtip' : 'frtip',
                buttons: buttons,
                pageLength: 20,
                ordering: true,
                order: [],
                autoWidth: false,
            });
            $table.on('draw.dt', () => decorateTableForMobile(this));
            decorateTableForMobile(this);
        });
    }

    // تحويل كافة الجداول تلقائياً إلى بطاقات أنيقة على الشاشات الصغيرة (صفر سكرول أفقي)
    const ACTION_HEADERS = ['الإجراءات', 'إجراءات', 'إجراء', 'تعديل', 'حذف', 'تحصيل'];
    function decorateTableForMobile(tableEl) {
        if (!tableEl || tableEl.classList.contains('perm-matrix-table')) return;
        const ths = Array.from(tableEl.querySelectorAll('thead th')).map((th) => th.textContent.trim());
        if (!ths.length) return;

        tableEl.classList.add('table-cards-mobile');
        const wrapper = tableEl.closest('.table-responsive');
        if (wrapper) wrapper.classList.add('table-responsive-cards');

        tableEl.querySelectorAll('tbody tr').forEach((tr) => {
            const tds = Array.from(tr.children).filter((el) => el.tagName === 'TD');
            if (tds.length === 1 && (tds[0].hasAttribute('colspan') || tds[0].classList.contains('dataTables_empty'))) {
                tds[0].classList.add('cell-empty');
                tds[0].removeAttribute('data-label');
                return;
            }
            tds.forEach((td, idx) => {
                const label = ths[idx] || '';
                td.setAttribute('data-label', label);
                td.classList.toggle('cell-index', label === '#');
                td.classList.toggle('cell-actions', ACTION_HEADERS.includes(label));
                if (!td.querySelector(':scope > .td-val')) {
                    const wrap = document.createElement('div');
                    wrap.className = 'td-val';
                    while (td.firstChild) {
                        wrap.appendChild(td.firstChild);
                    }
                    td.appendChild(wrap);
                }
            });
        });
    }

    function initResponsiveTables() {
        document.querySelectorAll('table.table').forEach((tbl) => decorateTableForMobile(tbl));
    }

    // 4. مودالات المجموعات والطلاب والامتحانات والباركود
    function initEntityModals() {
        // تعديل مجموعة
        document.addEventListener('click', (e) => {
            const btn = e.target.closest('[data-edit-group]');
            if (!btn) return;
            const data = JSON.parse(btn.dataset.editGroup || '{}');
            const idEl = document.getElementById('edit_group_id');
            const nameEl = document.getElementById('edit_group_name');
            const descEl = document.getElementById('edit_group_desc');
            if (idEl) idEl.value = data.id || '';
            if (nameEl) nameEl.value = data.name || '';
            if (descEl) descEl.value = data.description || '';
            const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v ?? ''; };
            setVal('edit_group_prefix', data.code_prefix || '');
            setVal('edit_group_branch', data.branch_id || 1);
            setVal('edit_group_teacher', data.teacher_id || '');
            setVal('edit_group_room', data.room_id || '');
            setVal('edit_group_btype', data.billing_type || 'monthly');
            setVal('edit_group_fee', data.default_fee ?? 0);
            new window.bootstrap.Modal(document.getElementById('editGroupModal')).show();
        });

        // تعديل فرع
        document.addEventListener('click', (e) => {
            const btn = e.target.closest('[data-edit-branch]');
            if (!btn) return;
            const b = JSON.parse(btn.dataset.editBranch || '{}');
            document.getElementById('edit_branch_id').value = b.id || '';
            document.getElementById('edit_branch_name').value = b.name || '';
            document.getElementById('edit_branch_address').value = b.address || '';
            document.getElementById('edit_branch_phone').value = b.phone || '';
            document.getElementById('edit_branch_manager').value = b.manager_name || '';
            const act = document.getElementById('edit_branch_active');
            if (act) act.checked = Number(b.is_active) === 1;
            new window.bootstrap.Modal(document.getElementById('editBranchModal')).show();
        });

        // تعديل مدرس
        document.addEventListener('click', (e) => {
            const btn = e.target.closest('[data-edit-teacher]');
            if (!btn) return;
            const t = JSON.parse(btn.dataset.editTeacher || '{}');
            document.getElementById('edit_tid').value = t.id || '';
            document.getElementById('edit_tname').value = t.name || '';
            document.getElementById('edit_tsubject').value = t.subject || '';
            document.getElementById('edit_tphone').value = t.phone || '';
            document.getElementById('edit_temail').value = t.email || '';
            document.getElementById('edit_tbranch').value = t.branch_id || 1;
            document.getElementById('edit_tptype').value = t.payout_type || 'percentage';
            document.getElementById('edit_tprate').value = t.payout_rate ?? 0;
            document.getElementById('edit_tnotes').value = t.notes || '';
            const act = document.getElementById('edit_tactive');
            if (act) act.checked = Number(t.is_active) === 1;
            new window.bootstrap.Modal(document.getElementById('editTeacherModal')).show();
        });

        // تعديل قاعة
        document.addEventListener('click', (e) => {
            const btn = e.target.closest('[data-edit-room]');
            if (!btn) return;
            const r = JSON.parse(btn.dataset.editRoom || '{}');
            document.getElementById('edit_room_id').value = r.id || '';
            document.getElementById('edit_room_branch').value = r.branch_id || 1;
            document.getElementById('edit_room_name').value = r.name || '';
            document.getElementById('edit_room_cap').value = r.capacity || 30;
            document.getElementById('edit_room_equip').value = r.equipment || '';
            document.getElementById('edit_room_status').value = r.status || 'available';
            new window.bootstrap.Modal(document.getElementById('editRoomModal')).show();
        });

        // تعديل موعد في الجدول الأسبوعي
        document.addEventListener('click', (e) => {
            const btn = e.target.closest('[data-edit-schedule]');
            if (!btn) return;
            const sc = JSON.parse(btn.dataset.editSchedule || '{}');
            document.getElementById('edit_sc_id').value = sc.id || '';
            document.getElementById('edit_sc_branch').value = sc.branch_id || 1;
            document.getElementById('edit_sc_group').value = sc.group_id || '';
            document.getElementById('edit_sc_teacher').value = sc.teacher_id || '';
            document.getElementById('edit_sc_room').value = sc.room_id || '';
            document.getElementById('edit_sc_day').value = sc.day_of_week ?? 0;
            document.getElementById('edit_sc_start').value = sc.start_time || '';
            document.getElementById('edit_sc_end').value = sc.end_time || '';
            document.getElementById('edit_sc_notes').value = sc.notes || '';
            new window.bootstrap.Modal(document.getElementById('editScheduleModal')).show();
        });

        // سداد فاتورة (دفع كامل أو جزئي / قسط)
        document.addEventListener('click', (e) => {
            const btn = e.target.closest('[data-pay-invoice]');
            if (!btn) return;
            const inv = JSON.parse(btn.dataset.payInvoice || '{}');
            document.getElementById('pay_invoice_id').value = inv.id || '';
            document.getElementById('pay_inv_num').textContent = inv.invoice_number || '';
            document.getElementById('pay_student_name').textContent = inv.student_name || '';
            const amtEl = document.getElementById('pay_amount');
            if (amtEl) {
                amtEl.value = inv.remaining ?? '';
                amtEl.max = inv.remaining ?? '';
            }
            new window.bootstrap.Modal(document.getElementById('payInvoiceModal')).show();
        });

        // إلغاء إيصال دفع بكود التجاوز
        document.addEventListener('click', (e) => {
            const btn = e.target.closest('[data-void-payment]');
            if (!btn) return;
            const p = JSON.parse(btn.dataset.voidPayment || '{}');
            document.getElementById('void_payment_id').value = p.id || '';
            document.getElementById('void_receipt_no').textContent = p.receipt || '';
            new window.bootstrap.Modal(document.getElementById('voidPaymentModal')).show();
        });

        // تعديل طالب
        document.addEventListener('click', (e) => {
            const btn = e.target.closest('[data-edit-student]');
            if (!btn) return;
            const s = JSON.parse(btn.dataset.editStudent || '{}');
            document.getElementById('edit_sid').value = s.id || '';
            document.getElementById('edit_sname').value = s.name || '';
            document.getElementById('edit_sphone').value = s.phone || '';
            document.getElementById('edit_sparent').value = s.parent_phone || '';
            document.getElementById('edit_sgroup').value = s.group_id || '';
            const setSt = (id, v) => { const el = document.getElementById(id); if (el) el.value = v ?? ''; };
            setSt('edit_sbranch', s.branch_id || 1);
            setSt('edit_sbtype', s.billing_type || 'monthly');
            setSt('edit_sfee', s.custom_fee ?? '');
            setSt('edit_sdisctype', s.discount_type || 'none');
            setSt('edit_sdiscval', s.discount_value ?? 0);
            const photo = document.getElementById('current_student_photo');
            if (photo) {
                if (s.photo_url) {
                    photo.src = s.photo_url;
                    photo.classList.remove('d-none');
                } else {
                    photo.classList.add('d-none');
                }
            }
            new window.bootstrap.Modal(document.getElementById('editStudentModal')).show();
        });

        // عرض ملف الطالب السريع (حضور + درجات)
        document.addEventListener('click', async (e) => {
            const btn = e.target.closest('[data-view-student-url]');
            if (!btn) return;
            const modalEl = document.getElementById('studentProfileModal');
            const bodyEl = document.getElementById('studentProfileBody');
            if (!modalEl || !bodyEl) return;
            bodyEl.innerHTML = '<div class="text-center py-4 text-muted"><i class="fas fa-spinner fa-spin fa-2x"></i></div>';
            new window.bootstrap.Modal(modalEl).show();

            try {
                const res = await fetch(btn.dataset.viewStudentUrl, {
                    headers: { 'X-Requested-With': 'XMLHttpRequest', Accept: 'application/json' },
                    credentials: 'same-origin',
                });
                const data = await res.json();
                if (!data.success) {
                    bodyEl.innerHTML = '<div class="alert alert-danger mb-0">تعذر تحميل بيانات الطالب</div>';
                    return;
                }
                const st = data.student;
                const att = data.attendance;
                const grades = data.grades || [];
                const outstanding = Number(data.outstanding || 0);
                const invoices = data.invoices || [];
                const invHtml = invoices.length
                    ? invoices
                          .slice(0, 5)
                          .map(
                              (inv) =>
                                  `<tr><td><code>${escapeHtml(inv.invoice_number)}</code></td><td>${escapeHtml(inv.billing_period || inv.due_date || '-')}</td><td>${Number(inv.paid_amount || 0).toFixed(2)} / ${Number(inv.net_amount || 0).toFixed(2)}</td><td><span class="badge ${
                                      inv.status === 'paid' ? 'badge-soft-success' : inv.status === 'partial' ? 'badge-soft-warning' : 'badge-soft-danger'
                                  }">${inv.status === 'paid' ? 'مسددة' : inv.status === 'partial' ? 'جزئية' : 'غير مسددة'}</span></td></tr>`
                          )
                          .join('')
                    : '<tr><td colspan="4" class="text-center text-muted">لا توجد فواتير مسجلة</td></tr>';
                const gradesHtml = grades.length
                    ? grades
                          .map(
                              (g) =>
                                  `<tr><td>${escapeHtml(g.exam_name)}</td><td><strong>${g.grade ?? '-'}</strong> / ${g.max_grade}</td><td>${
                                      g.grade !== null
                                          ? g.grade >= g.pass_grade
                                              ? '<span class="badge badge-soft-success">ناجح</span>'
                                              : '<span class="badge badge-soft-danger">راسب</span>'
                                          : '<span class="badge bg-secondary">-</span>'
                                  }</td></tr>`
                          )
                          .join('')
                    : '<tr><td colspan="3" class="text-center text-muted">لا توجد درجات مسجلة</td></tr>';

                bodyEl.innerHTML = `
                    <div class="d-flex align-items-center justify-content-between flex-wrap gap-3 mb-3 pb-3 border-bottom">
                        <div class="d-flex align-items-center gap-3">
                            ${
                                st.photo_url
                                    ? `<img src="${escapeHtml(st.photo_url)}" class="student-photo-lg" style="width:68px;height:68px;animation:none">`
                                    : `<div class="avatar-placeholder" style="width:68px;height:68px;font-size:1.5rem">${escapeHtml((st.name || '?').charAt(0))}</div>`
                            }
                            <div>
                                <h6 class="fw-bold mb-1">${escapeHtml(st.name)}</h6>
                                <span class="badge badge-soft-navy">${escapeHtml(st.serial_number)}</span>
                                <span class="badge badge-soft-primary ms-1">${escapeHtml(st.group_name || 'بدون مجموعة')}</span>
                            </div>
                        </div>
                        <div>
                            ${
                                outstanding > 0
                                    ? `<span class="badge badge-soft-danger px-3 py-2"><i class="fas fa-wallet me-1"></i> متأخرات: ${escapeHtml(data.outstanding_formatted || outstanding)}</span>`
                                    : `<span class="badge badge-soft-success px-3 py-2"><i class="fas fa-circle-check me-1"></i> خالص السداد</span>`
                            }
                        </div>
                    </div>
                    <div class="row g-2 text-center mb-3">
                        <div class="col-3"><div class="p-2 rounded bg-light"><div class="fw-bold text-success">${att.present}</div><small class="text-muted">حاضر</small></div></div>
                        <div class="col-3"><div class="p-2 rounded bg-light"><div class="fw-bold text-danger">${att.absent}</div><small class="text-muted">غائب</small></div></div>
                        <div class="col-3"><div class="p-2 rounded bg-light"><div class="fw-bold text-warning">${att.excused}</div><small class="text-muted">معذور</small></div></div>
                        <div class="col-3"><div class="p-2 rounded bg-light"><div class="fw-bold text-info">${att.compensatory}</div><small class="text-muted">تعويضي</small></div></div>
                    </div>
                    <h6 class="fw-bold small mb-2">آخر الفواتير والمدفوعات</h6>
                    <div class="table-responsive mb-3"><table class="table table-sm"><thead><tr><th>الفاتورة</th><th>الفترة</th><th>المدفوع / الصافي</th><th>الحالة</th></tr></thead><tbody>${invHtml}</tbody></table></div>
                    <h6 class="fw-bold small mb-2">سجل الامتحانات</h6>
                    <div class="table-responsive"><table class="table table-sm"><thead><tr><th>الامتحان</th><th>الدرجة</th><th>النتيجة</th></tr></thead><tbody>${gradesHtml}</tbody></table></div>
                `;
                bodyEl.querySelectorAll('table.table').forEach((t) => decorateTableForMobile(t));
            } catch {
                bodyEl.innerHTML = '<div class="alert alert-danger mb-0">خطأ في الاتصال</div>';
            }
        });

        // تعديل امتحان
        document.addEventListener('click', (e) => {
            const btn = e.target.closest('[data-edit-exam]');
            if (!btn) return;
            const ex = JSON.parse(btn.dataset.editExam || '{}');
            document.getElementById('edit_exam_id').value = ex.id || '';
            document.getElementById('edit_exam_name').value = ex.name || '';
            document.getElementById('edit_exam_max').value = ex.max_grade || 100;
            document.getElementById('edit_exam_pass').value = ex.pass_grade || 50;
            document.getElementById('edit_exam_date').value = ex.exam_date || '';
            const selectedGroups = (ex.group_ids || []).map(Number);
            document.querySelectorAll('#editExamModal input[name="group_ids[]"]').forEach((cb) => {
                cb.checked = selectedGroups.includes(Number(cb.value));
            });
            new window.bootstrap.Modal(document.getElementById('editExamModal')).show();
        });

        // عرض باركود (للامتحان أو الطالب)
        document.addEventListener('click', (e) => {
            const btn = e.target.closest('[data-barcode-code]');
            if (!btn) return;
            const code = btn.dataset.barcodeCode || '';
            const label = btn.dataset.barcodeLabel || '';
            const sub = btn.dataset.barcodeSub || '';
            const display = document.getElementById('barcodeDisplay');
            if (!display || typeof window.JsBarcode === 'undefined') return;
            document.getElementById('barcodeText').textContent = code;
            document.getElementById('barcodeLabel').textContent = label;
            const subEl = document.getElementById('barcodeSub');
            if (subEl) subEl.textContent = sub;
            display.innerHTML = '<svg id="generatedBarcodeSvg"></svg>';
            window.JsBarcode('#generatedBarcodeSvg', code, {
                format: 'CODE128',
                width: 2,
                height: 64,
                displayValue: true,
                fontSize: 14,
            });
            new window.bootstrap.Modal(document.getElementById('barcodeModal')).show();
        });
    }

    // 5. وحدة تسجيل الحضور (السكانر + التجاوز + التعويضي + التحديث الدقيق للعدادات)
    function initAttendanceModule() {
        const cfgEl = document.getElementById('attendancePageConfig');
        if (!cfgEl) return;

        const cfg = JSON.parse(cfgEl.textContent || '{}');
        const studentsBySerial = cfg.groupStudents || {};
        const allStudentsBySerial = cfg.allStudents || {};
        const lectureId = cfg.lectureId;
        const recordUrl = cfg.recordUrl;
        const maxAbsences = cfg.maxAbsences || 3;

        let pendingStudent = null;
        let scanTimer = null;

        const serialInput = document.getElementById('serialInput');
        const previewBox = document.getElementById('studentPreview');
        const photoEl = document.getElementById('studentPhoto');
        const nameEl = document.getElementById('studentName');
        const serialEl = document.getElementById('studentSerial');
        const exceedBox = document.getElementById('exceedAlert');
        const exceedMsg = document.getElementById('exceedMsg');
        const exceedCodeInput = document.getElementById('exceedCode');
        const compPrompt = document.getElementById('compAlert');
        const compMsg = document.getElementById('compMsg');

        function showPreview(st) {
            if (!previewBox) return;
            nameEl.textContent = st.name;
            serialEl.textContent = st.serial;
            if (st.photo) {
                photoEl.src = st.photo;
                photoEl.classList.remove('d-none');
            } else {
                photoEl.classList.add('d-none');
            }
            const balBadge = document.getElementById('studentBalanceBadge');
            if (balBadge) {
                if (st.balance && Number(st.balance) > 0) {
                    balBadge.textContent = 'متأخرات: ' + (st.balance_text || st.balance);
                    balBadge.classList.remove('d-none');
                } else {
                    balBadge.classList.add('d-none');
                }
            }
            previewBox.classList.add('show');
        }

        function hidePreview() {
            if (previewBox) previewBox.classList.remove('show');
        }

        function updateCounters() {
            const tbody = document.getElementById('studentsBody');
            if (!tbody) return;
            const rows = tbody.querySelectorAll('tr[data-student-row]');
            let present = 0;
            let absent = 0;
            let excused = 0;
            let comp = 0;

            rows.forEach((tr) => {
                const st = tr.dataset.status || 'absent';
                if (st === 'present') present++;
                else if (st === 'excused') excused++;
                else if (st === 'compensatory') comp++;
                else absent++;
            });

            const setTxt = (id, v) => {
                const el = document.getElementById(id);
                if (el) el.textContent = String(v);
            };
            const extraComp = parseInt(tbody.dataset.compCount || '0', 10) || 0;
            setTxt('presentCount', present);
            setTxt('absentCount', absent);
            setTxt('excusedCount', excused);
            setTxt('scannerPresentCount', present + comp + extraComp);
        }

        function applyRowUi(studentId, status) {
            const tr = document.getElementById('row_' + studentId);
            const badge = document.getElementById('sbadge_' + studentId);
            const classes = {
                present: 'badge-soft-success',
                absent: 'badge-soft-danger',
                excused: 'badge-soft-warning',
                compensatory: 'badge-soft-primary',
            };
            const labels = {
                present: 'حاضر',
                absent: 'غائب',
                excused: 'معذور',
                compensatory: 'تعويضي',
            };
            if (tr) tr.dataset.status = status;
            if (badge) {
                badge.className = 'badge ' + (classes[status] || 'bg-secondary');
                badge.textContent = labels[status] || status;
            }
            updateCounters();
        }

        async function recordAttendance(studentId, status, overrideCode = '', notes = '') {
            const fd = new FormData();
            fd.append('lecture_id', String(lectureId));
            fd.append('student_id', String(studentId));
            fd.append('status', status);
            if (overrideCode) fd.append('override_code', overrideCode);
            if (notes) fd.append('notes', notes);

            const res = await postAjax(recordUrl, fd);
            if (res.success) {
                applyRowUi(studentId, res.status || status);
                showToast('success', res.message || 'تم تسجيل الحضور');
                if (res.reload) {
                    setTimeout(() => window.location.reload(), 600);
                }
                return true;
            }
            if (res.requires_override) {
                pendingStudent = { id: studentId, status: status };
                if (exceedMsg) exceedMsg.textContent = res.error || 'تجاوز الطالب الحد المسموح للغياب (' + maxAbsences + ')';
                if (exceedBox) exceedBox.classList.remove('d-none');
                if (exceedCodeInput) {
                    exceedCodeInput.value = '';
                    exceedCodeInput.focus();
                }
                return false;
            }
            showToast('danger', res.error || 'تعذر تسجيل الحضور');
            return false;
        }

        if (serialInput) {
            serialInput.addEventListener('input', () => {
                const code = serialInput.value.trim().toUpperCase();
                const st = studentsBySerial[code] || allStudentsBySerial[code];
                if (st) showPreview(st);
                else hidePreview();
            });

            serialInput.addEventListener('keydown', (e) => {
                if (e.key !== 'Enter') return;
                e.preventDefault();
                clearTimeout(scanTimer);
                const code = serialInput.value.trim().toUpperCase();
                if (!code) return;

                const groupSt = studentsBySerial[code];
                if (groupSt) {
                    showPreview(groupSt);
                    if (compPrompt) compPrompt.classList.add('d-none');
                    scanTimer = setTimeout(async () => {
                        await recordAttendance(groupSt.id, 'present');
                        serialInput.value = '';
                        serialInput.focus();
                        setTimeout(hidePreview, 900);
                    }, 350);
                    return;
                }

                // الطالب من مجموعة أخرى -> اقتراح تسجيل حضور تعويضي
                const otherSt = allStudentsBySerial[code];
                if (otherSt) {
                    showPreview(otherSt);
                    pendingStudent = { id: otherSt.id, status: 'compensatory', name: otherSt.name };
                    if (compMsg) {
                        compMsg.textContent = `الطالب "${otherSt.name}" ينتمي لمجموعة أخرى (${otherSt.group_name || 'بدون مجموعة'}). هل تريد تسجيله حضور تعويضي؟`;
                    }
                    if (compPrompt) compPrompt.classList.remove('d-none');
                    serialInput.value = '';
                    return;
                }

                showToast('danger', 'لم يتم العثور على طالب بالرقم: ' + code);
                serialInput.value = '';
                serialInput.focus();
                hidePreview();
            });
        }

        // أزرار الحالة اليدوية
        document.addEventListener('click', (e) => {
            const btn = e.target.closest('[data-mark-att]');
            if (!btn) return;
            recordAttendance(Number(btn.dataset.studentId), btn.dataset.markAtt);
        });

        // تأكيد التجاوز بكود .env
        const allowExceedBtn = document.getElementById('btnAllowExceed');
        if (allowExceedBtn) {
            allowExceedBtn.addEventListener('click', async () => {
                if (!pendingStudent) return;
                const code = (exceedCodeInput ? exceedCodeInput.value : '').trim();
                if (!code) {
                    showToast('warning', 'أدخل كود التجاوز');
                    return;
                }
                const ok = await recordAttendance(pendingStudent.id, pendingStudent.status || 'present', code);
                if (ok) {
                    if (exceedBox) exceedBox.classList.add('d-none');
                    pendingStudent = null;
                    if (serialInput) serialInput.focus();
                }
            });
        }

        const cancelExceedBtn = document.getElementById('btnCancelExceed');
        if (cancelExceedBtn) {
            cancelExceedBtn.addEventListener('click', () => {
                if (exceedBox) exceedBox.classList.add('d-none');
                pendingStudent = null;
            });
        }

        // تأكيد الحضور التعويضي من السكانر
        const confirmCompBtn = document.getElementById('btnConfirmComp');
        if (confirmCompBtn) {
            confirmCompBtn.addEventListener('click', async () => {
                if (!pendingStudent) return;
                const ok = await recordAttendance(pendingStudent.id, 'compensatory', '', 'حضور تعويضي');
                if (ok && compPrompt) {
                    compPrompt.classList.add('d-none');
                    pendingStudent = null;
                }
            });
        }

        const cancelCompBtn = document.getElementById('btnCancelComp');
        if (cancelCompBtn) {
            cancelCompBtn.addEventListener('click', () => {
                if (compPrompt) compPrompt.classList.add('d-none');
                pendingStudent = null;
            });
        }
    }

    // 6. وحدة الدرجات (باركود الامتحان والطالب + التحديث الحي + كود التجاوز للتعديل)
    function initGradesModule() {
        const cfgEl = document.getElementById('gradesPageConfig');
        if (!cfgEl) return;

        const cfg = JSON.parse(cfgEl.textContent || '{}');
        const studentsMap = cfg.students || {};
        const examsBySerial = cfg.examsBySerial || {};
        const examId = cfg.examId;
        const maxGrade = Number(cfg.maxGrade || 100);
        const passGrade = Number(cfg.passGrade || 50);
        const saveSingleUrl = cfg.saveSingleUrl;
        const overrideUrl = cfg.overrideUrl;
        const baseGradesUrl = cfg.baseGradesUrl;

        let currentStudent = null;

        // حساب فوري للنسبة والنتيجة
        document.querySelectorAll('.grade-input').forEach((inp) => {
            inp.addEventListener('input', () => {
                const sid = inp.dataset.studentId;
                const val = parseFloat(inp.value);
                const pct = document.querySelector('.percent-' + sid);
                const res = document.querySelector('.result-' + sid);
                if (!pct || !res) return;
                const pctTarget = pct.querySelector('.td-val') || pct;
                const resTarget = res.querySelector('.td-val') || res;
                if (!Number.isNaN(val)) {
                    pctTarget.textContent = maxGrade > 0 ? ((val / maxGrade) * 100).toFixed(1) + '%' : '0%';
                    resTarget.innerHTML =
                        val >= passGrade
                            ? '<span class="badge badge-soft-success">ناجح</span>'
                            : '<span class="badge badge-soft-danger">راسب</span>';
                } else {
                    pctTarget.textContent = '-';
                    resTarget.innerHTML = '<span class="badge bg-secondary">لم يسجل</span>';
                }
            });
        });

        // مسح باركود الامتحان أو الطالب
        const barcodeInp = document.getElementById('gradeBarcodeInput');
        const quickBox = document.getElementById('quickEntryBox');
        const qeName = document.getElementById('qeName');
        const qeSerial = document.getElementById('qeSerial');
        const qePhoto = document.getElementById('qePhoto');
        const qeGrade = document.getElementById('qeGrade');
        const qeSaveBtn = document.getElementById('btnSaveQuickGrade');

        if (barcodeInp) {
            barcodeInp.addEventListener('keydown', (e) => {
                if (e.key !== 'Enter') return;
                e.preventDefault();
                const val = barcodeInp.value.trim().toUpperCase();
                barcodeInp.value = '';
                if (!val) return;

                // إذا كان باركود امتحان -> الانتقال للامتحان تلقائياً
                if (examsBySerial[val]) {
                    window.location.href = baseGradesUrl + '?exam_id=' + examsBySerial[val];
                    return;
                }

                // إذا كان باركود طالب
                const st = studentsMap[val];
                if (!st) {
                    showToast('danger', 'لم يتم العثور على امتحان أو طالب بالكود: ' + val);
                    return;
                }

                if (st.already_recorded) {
                    openGradeOverrideModal(st.grade_id, st.name, st.current_grade);
                    return;
                }

                currentStudent = st;
                qeName.textContent = st.name;
                qeSerial.textContent = st.serial;
                if (st.photo) {
                    qePhoto.src = st.photo;
                    qePhoto.classList.remove('d-none');
                } else {
                    qePhoto.classList.add('d-none');
                }
                qeGrade.value = '';
                quickBox.classList.remove('d-none');
                qeGrade.focus();
            });
        }

        async function submitQuickGrade() {
            if (!currentStudent) return;
            const gradeVal = qeGrade.value.trim();
            if (gradeVal === '') return;

            const fd = new FormData();
            fd.append('student_id', String(currentStudent.id));
            fd.append('exam_id', String(examId));
            fd.append('grade', gradeVal);
            fd.append('status', 'recorded');

            const res = await postAjax(saveSingleUrl, fd);
            if (res.success) {
                showToast('success', 'تم حفظ درجة ' + currentStudent.name);
                setTimeout(() => window.location.reload(), 450);
            } else {
                showToast('danger', res.error || 'تعذر حفظ الدرجة');
            }
        }

        if (qeSaveBtn) qeSaveBtn.addEventListener('click', submitQuickGrade);
        if (qeGrade) {
            qeGrade.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    submitQuickGrade();
                }
            });
        }

        // مودال تعديل الدرجة المسجّلة بكود التجاوز
        function openGradeOverrideModal(gradeId, studentName, currentVal) {
            const modalEl = document.getElementById('gradeOverrideModal');
            if (!modalEl) {
                showToast('warning', 'لا تملك صلاحية تعديل الدرجات المسجّلة');
                return;
            }
            document.getElementById('ov_grade_id').value = gradeId;
            document.getElementById('ov_student_name').textContent = studentName;
            document.getElementById('ov_new_grade').value = currentVal !== null && currentVal !== undefined ? currentVal : '';
            document.getElementById('ov_code').value = '';
            document.getElementById('ov_reason').value = '';
            new window.bootstrap.Modal(modalEl).show();
        }

        document.addEventListener('click', (e) => {
            const btn = e.target.closest('[data-override-grade]');
            if (!btn) return;
            const d = JSON.parse(btn.dataset.overrideGrade || '{}');
            openGradeOverrideModal(d.grade_id, d.name, d.grade);
        });

        const ovForm = document.getElementById('gradeOverrideForm');
        if (ovForm) {
            ovForm.addEventListener('submit', async (e) => {
                e.preventDefault();
                const fd = new FormData(ovForm);
                const res = await postAjax(overrideUrl, fd);
                if (res.success) {
                    showToast('success', res.message || 'تم تعديل الدرجة بنجاح');
                    setTimeout(() => window.location.reload(), 450);
                } else {
                    showToast('danger', res.error || 'كود التجاوز غير صحيح');
                }
            });
        }
    }

    // 7. وحدة إدارة المستخدمين والصلاحيات (قوالب جاهزة + checkboxes ذكية)
    function initUsersPermissionsModule() {
        const presetsEl = document.getElementById('permissionPresetsJson');
        if (!presetsEl) return;
        const presets = JSON.parse(presetsEl.textContent || '{}');

        function applyPreset(container, presetKey) {
            const list = presets[presetKey] ? presets[presetKey].permissions : [];
            container.querySelectorAll('input[name="permissions[]"]').forEach((cb) => {
                cb.checked = list.includes(cb.value);
            });
        }

        // ربط قوالب الصلاحيات الجاهزة
        document.querySelectorAll('[data-preset-select]').forEach((sel) => {
            sel.addEventListener('change', () => {
                const targetId = sel.dataset.presetSelect;
                const container = document.getElementById(targetId);
                if (container && sel.value && presets[sel.value]) {
                    applyPreset(container, sel.value);
                }
            });
        });

        // تحديد الكل / إلغاء الكل
        document.querySelectorAll('[data-perm-toggle-all]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const container = document.getElementById(btn.dataset.permToggleAll);
                const check = btn.dataset.state === 'all';
                if (!container) return;
                container.querySelectorAll('input[name="permissions[]"]').forEach((cb) => {
                    cb.checked = check;
                });
            });
        });

        // عند تحديد أي إجراء (إضافة/تعديل/حذف) يتم تحديد صلاحية القراءة للوحدة تلقائياً
        document.addEventListener('change', (e) => {
            const cb = e.target;
            if (!(cb instanceof HTMLInputElement) || cb.name !== 'permissions[]') return;
            const modal = cb.closest('.modal');
            if (!modal) return;
            const [mod, act] = cb.value.split('.');
            if (cb.checked && act && act !== 'view') {
                const viewCb = modal.querySelector(`input[name="permissions[]"][value="${mod}.view"]`);
                if (viewCb) viewCb.checked = true;
            }
            if (!cb.checked && act === 'view') {
                modal.querySelectorAll(`input[name="permissions[]"][value^="${mod}."]`).forEach((other) => {
                    other.checked = false;
                });
            }
        });

        // فتح مودال تعديل مستخدم وصلاحياته
        document.addEventListener('click', (e) => {
            const btn = e.target.closest('[data-edit-user]');
            if (!btn) return;
            const u = JSON.parse(btn.dataset.editUser || '{}');
            const modal = document.getElementById('editUserModal');
            if (!modal) return;

            document.getElementById('edit_uid').value = u.id || '';
            document.getElementById('edit_ufullname').value = u.full_name || '';
            document.getElementById('edit_uusername').value = u.username || '';
            document.getElementById('edit_uemail').value = u.email || '';
            document.getElementById('edit_urole').value = u.role || 'custom';
            const ub = document.getElementById('edit_ubranch');
            if (ub) ub.value = u.branch_id || '';
            document.getElementById('edit_uactive').checked = Number(u.is_active) === 1;
            document.getElementById('edit_upassword').value = '';

            const perms = u.permissions || [];
            modal.querySelectorAll('input[name="permissions[]"]').forEach((cb) => {
                cb.checked = perms.includes(cb.value);
            });
            new window.bootstrap.Modal(modal).show();
        });
    }

    function initPayoutCalculator() {
        const form = document.getElementById('payoutCreateForm');
        if (!form) return;
        const base = parseFloat(form.dataset.baseRemaining || '0') || 0;
        const bonusInp = document.getElementById('po_bonus');
        const dedInp = document.getElementById('po_deduction');
        const paidInp = document.getElementById('po_paid');
        if (!bonusInp || !dedInp || !paidInp) return;

        const recalc = () => {
            const b = parseFloat(bonusInp.value || '0') || 0;
            const d = parseFloat(dedInp.value || '0') || 0;
            const net = Math.max(0, Math.round((base + b - d) * 100) / 100);
            paidInp.value = String(net);
        };
        bonusInp.addEventListener('input', recalc);
        dedInp.addEventListener('input', recalc);
    }

    function escapeHtml(str) {
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    document.addEventListener('DOMContentLoaded', () => {
        // نقل كافة المودالات إلى body مباشرة لضمان عدم تأثرها بأي stacking context
        document.querySelectorAll('main .modal').forEach((modalEl) => {
            document.body.appendChild(modalEl);
        });

        initSidebar();
        initCommonControls();
        initDataTables();
        initResponsiveTables();
        initEntityModals();
        initAttendanceModule();
        initGradesModule();
        initUsersPermissionsModule();
        initPayoutCalculator();
    });
})();
