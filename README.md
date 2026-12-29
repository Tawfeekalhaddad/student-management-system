# الأحياء والعلوم المتكاملة — منصة الأستاذة نجوان

منصة متكاملة باللغة العربية (RTL) لإدارة سنتر ومجموعات **الأستاذة نجوان** لمادتي **الأحياء والعلوم المتكاملة** (الفروع، الطلاب، المجموعات، الحضور بالباركود، الامتحانات، الدرجات، المالية، الصلاحيات، والمصادقة الثنائية).

🌐 **الرابط المباشر المجاني (GitHub Pages)**: https://tawfeekalhaddad.github.io/student-management-system/

## المميزات الرئيسية
- **تصميم RTL احترافي متجاوب**: Cairo Font + Bootstrap 5 RTL + DataTables (تصدير Excel وطباعة وتحويل الجداول لبطاقات على الموبايل تلقائياً).
- **16 وحدة كاملة**: لوحة التحكم، الفروع والملخص المالي، المجموعات، الطلاب (ملف شامل + صور + باركود)، المدرسون، القاعات، الجدول الأسبوعي، تسجيل الحضور بالباركود والتعويضي، الامتحانات، رصد الدرجات، المالية والأقساط والمصروفات، حاسبة مستحقات المدرسين، التقارير، مصفوفة الصلاحيات، سجل الحماية، والمصادقة الثنائية (TOTP 2FA).
- **حفظ حقيقي في SQLite** مع بيانات تجريبية جاهزة فوراً.

## بيانات الدخول التجريبي
- **البريد الإلكتروني**: `demo@student.local`
- **كلمة المرور**: `demo123`
- **كود التجاوز (للحضور والدرجات وإلغاء الإيصالات)**: `1234`

---

## التشغيل المحلي
```bash
pip install -r requirements.txt
cp .env.example .env
python3 app.py
```
ثم افتح المتصفح على: `http://127.0.0.1:8080`

---

## النشر المجاني المباشر من GitHub

### الطريقة 1: Render (مجاني بضغطة زر عبر `render.yaml`)
[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/Tawfeekalhaddad/student-management-system)

1. اضغط على زر **Deploy to Render** بالأعلى (أو افتح [Render Dashboard](https://dashboard.render.com) → **New +** → **Blueprint**).
2. اختر مستودع `Tawfeekalhaddad/student-management-system` — سيقرأ ملف `render.yaml` و `Dockerfile` تلقائياً وينشر التطبيق على رابط `https://...onrender.com` مجاناً!
3. لتغيير كود التجاوز في الإنتاج، عدّل المتغير `OVERRIDE_CODE` من إعدادات **Environment** في Render.

### الطريقة 2: Koyeb (مجاني + Docker)
1. افتح [Koyeb](https://app.koyeb.com) → **Create Service** → **GitHub**.
2. اختر المستودع واختر Builder: **Dockerfile** → **Deploy**.

### الطريقة 3: Docker محلياً أو على أي VPS مجاني (مثل Oracle Cloud Always Free)
```bash
docker build -t student-system .
docker run -d -p 8080:8080 -v $(pwd)/data:/app/data --name student-system student-system
```
