# دليل تشغيل Cloudflare D1 ولوحة الإدارة (`/admin/`)

تم التحويل الكامل إلى **Cloudflare D1** مع لوحة إدارة بأسلوب Stripe على الرابط:
`https://catalog.silvsquare.com/admin/`

---

## 1) إنشاء وربط قاعدة البيانات D1 في Cloudflare (مرة واحدة — دقيقة واحدة)

1. ادخل لوحة Cloudflare: https://dash.cloudflare.com/ واختر حساب **`silvsquare`**.
2. من القائمة الجانبية: **Storage & databases** > **D1 SQL database** > اضغط **Create**.
3. سمّها **`silvsquare-db`** (المنطقة: Middle East / Europe) واضغط **Create**.
4. رح لمشروع Cloudflare Pages (**Workers & Pages** > **`silvsquare`**):
   - افتح **Settings** > **Bindings** > اضغط **Add**.
   - اختر **D1 database**.
   - **Variable name:** `DB` (إجباري بالضبط `DB`).
   - **D1 database:** اختر `silvsquare-db`.
   - احفظ وسوّ **Retry deployment** لآخر نشر (أو ارفع أي تحديث).

---

## 2) قفل `/admin/` و `/api/admin/` بـ Cloudflare Zero Trust Access (مهم جداً)

1. في حساب **`silvsquare`**: **Zero Trust** > **Access controls** > **Applications** > **Create new application**.
2. اختر **Self-hosted and private** ثم أضف الـ Hostnames التالية في نفس التطبيق:
   - Subdomain: `catalog` | Domain: `silvsquare.com` | Path: `admin`
   - Subdomain: `catalog` | Domain: `silvsquare.com` | Path: `api/admin`
3. أضف سياسة **Allow** > Selector: **Emails** > حط إيميلات الإدارة المصرح لها فقط (مع **One-time PIN**).
4. *(حماية إضافية اختيارية)*: تقدر تضيف متغير بيئة سري في Cloudflare Pages اسمه `ADMIN_API_SECRET` لو بغيت مفتاح دخول إضافي خارج Access.

---

## 3) تهيئة الجداول واستيراد 1,356 منتج بضغطة زر (بدون CLI)

1. افتح `https://catalog.silvsquare.com/admin/`.
2. بيطلع لك زر **«تهيئة واستيراد المنتجات الآن»** — اضغطه مرة وحدة.
3. ينشئ الجداول الثلاثة (`products`, `coupons`, `settings`) ويستورد كل المنتجات تلقائياً داخل D1 خلال ثوانٍ.

### التشغيل والاختبار محلياً (للمطورين)
```bash
npm run build:local
npm run db:migrate:local
npm run db:seed:local
npm run dev:cf
```
ثم افتح `http://localhost:8788/admin/`.

---

## 4) وش يتحدّث لايف فوراً بدون إعادة بناء (Zero Rebuild)؟

- تعديل **سعر** أي منتج (داخل الجدول مباشرة أو بالجملة) -> يظهر في الكتالوج وصفحة المنتج والسلة خلال ثوانٍ عبر `/api/overrides`.
- تعطيل/تفعيل **الطباعة** (`بدون طباعة`) -> يخفي خيار «طباعة شعار» وبانر الطباعة فوراً.
- **إنشاء/تعديل/إيقاف كوبون** مع اختيار المنتجات والأقسام بالصور -> يتحقق منه السيرفر فوراً عبر `/api/coupon` بدون أي فواصل أو كشف للأكواد.

---

## 5) ربط «الزر السحري» في Google Sheets لتحديث D1 فوراً

1. في Cloudflare Pages (**Settings** > **Variables and secrets** > **Add**):
   - اختر **Secret**.
   - **Name:** `SYNC_WEBHOOK_SECRET`
   - **Value:** كلمة سر قوية من اختيارك (مثلاً `ss_sync_...`) -> احفظ وسوّ Retry deployment.
2. في ملف Google Sheets: افتح **الإضافات (Extensions)** > **Apps Script**.
3. الصق الكود الجاهز من **`scripts/google-apps-script-magic-button.js`** واحفظ.
4. من **Project Settings** > **Script Properties** أضف:
   - `SYNC_WEBHOOK_SECRET`: نفس الكلمة السرية اللي حطّيتها في Cloudflare Pages.
   - `CF_DEPLOY_HOOK_URL`: *(اختياري)* رابط الـ Deploy Hook القديم لو تبي الزر يبني صفحات SEO للمنتجات الجديدة بنفس الوقت.
5. اربط الزر المرسوم في الشيت بالدالة **`manualDeploy`** (أو من قائمة **المربع الفضي 🥈**).
   - من بعدها أي ضغطة على الزر السحري في الشيت تسحب **كل منتجات الكتالوجين** وتحدّث D1 فوراً خلال ~3 ثوانٍ!

---

## 6) ربط استوديو الصور (Cloudflare R2) داخل لوحة الإدارة

1. في لوحة Cloudflare لمشروع **`silvsquare`**: افتح **Settings** > **Bindings** > **Add** > **R2 bucket**.
2. **Variable name:** `R2` (يقرأ الكود أيضاً أي اسم آخر مثل `MEDIA` أو `silvsquaresa` تلقائياً).
3. **R2 bucket:** اختر نفس الباكت اللي يشتغل عليه `r2-studio` واضغط Save ثم Retry deployment.
4. بتقدر ترفع وتستعرض وتربط صور المنتجات بالصور (بدون روابط نصية) داخل تبويب **«استوديو الصور (R2)»** وداخل درج كل منتج — مع بقاء الاستوديو القديم شغّال على `https://r2.silvsquare.com/`.


