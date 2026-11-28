# دليل حماية بوابة الميدان (`/field/`)

هذا الملف مرجع سريع لتفعيل الحماية الكاملة لبوابة الميدان على `https://catalog.silvsquare.com/field/`.

---

## 1) الحماية المفعّلة حالياً في الكود (لايف)

- **`public/_headers`** يطبّق الهيدرز التالية على كل مسارات `/field/*`:
  - `X-Robots-Tag: noindex, nofollow, noarchive` (منع الأرشفة والنسخ المخبّأة).
  - `Cache-Control: private, no-store, max-age=0` (منع تخزين ملفات الميدان بالكاش).
  - `X-Frame-Options: DENY`
  - `X-Content-Type-Options: nosniff`
  - `Referrer-Policy: no-referrer`
- **`public/robots.txt`**: يحتوي `Disallow: /field/`.
- **`public/field/index.html`**: يحتوي `<meta name="robots" content="noindex, nofollow">`.

---

## 2) قفل `/field/` عبر Cloudflare Zero Trust Access (المطلوب)

الخطوات التالية تحمي `/field/` و`/field/app.js` وأرشيف العملاء `/field/data/projects.json` بالكامل، مع بقاء الكتالوج العام (`https://catalog.silvsquare.com/catalog/`) مفتوحاً للعملاء.

1. ادخل لوحة Cloudflare: https://dash.cloudflare.com/ واختر حساب **`silvsquare`**.
2. من القائمة الجانبية اختر:
   **Zero Trust** > **Access controls** > **Applications**
3. اضغط **Create new application**.
4. اختر **Self-hosted and private**.
5. اضغط **Add public hostname** وعبّ الحقول كالتالي:
   - **Application name:** `SilvSquare Field Portal`
   - **Subdomain:** `catalog`
   - **Domain:** `silvsquare.com`
   - **Path:** `field`
6. في قسم **Access policies** أنشئ سياسة جديدة (أو اربط سياسة جاهزة):
   - **Action:** `Allow`
   - **Selector:** `Emails`
   - **Value:** أضف إيميلات المناديب والإدارة المصرّح لهم فقط.
7. تأكد أن طريقة التحقق **One-time PIN** مفعّلة (يرسل كود دخول لمرة واحدة على الإيميل بدون الحاجة لبناء نظام حسابات أو SSO).
8. اضغط **Save**.

### التحقق بعد التفعيل (في نافذة تصفح خفي)
- افتح `https://catalog.silvsquare.com/field/` -> لازم يظهر طلب الإيميل وكود الدخول من Cloudflare Access.
- افتح `https://catalog.silvsquare.com/field/data/projects.json` -> لازم ينقفل بنفس الشاشة ولا يظهر ملف JSON.
- افتح `https://catalog.silvsquare.com/catalog/` -> لازم يفتح بشكل طبيعي ومباشر بدون طلب تسجيل دخول.

---

## 3) تقفيل ويب هوك مزامنة الزيارات (Google Apps Script)

الكود في `scripts/google-apps-script-field.js` يدعم التحقق بمفتاح سرّي اختياري (`SYNC_SECRET`):

1. افتح مشروع **Google Apps Script** الخاص بمزامنة زيارات الميدان.
2. رح إلى **Project Settings** > **Script Properties**.
3. أضف خاصية جديدة:
   - **Property:** `SYNC_SECRET`
   - **Value:** سلسلة سرّية طويلة وعشوائية.
4. أي طلب إرسال بدون المفتاح الصحيح بيتم رفضه تلقائياً.

---

## 4) ملاحظة للتشغيل عبر سطر الأوامر مستقبلاً

إذا بغيت إدارة إعدادات Cloudflare Access أو DNS مباشرة من السيرفر عبر CLI:
- ثبّت أداة Cloudflare CLI (`cf`) وسجّل الدخول على حساب **`silvsquare`** فقط (`cf auth login`).
- لا تحفظ أي API Token داخل المستودع ولا تلصقه في المحادثات.
