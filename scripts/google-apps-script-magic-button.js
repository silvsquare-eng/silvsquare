/**
 * الزر السحري المحدّث لـ Google Sheets — المربع الفضي
 * يحدّث قاعدة البيانات Cloudflare D1 فوراً (خلال ثوانٍ)
 * واختيارياً يطلق إعادة بناء الصفحات الثابتة (Cloudflare Pages Deploy Hook) عند إضافة منتجات جديدة.
 *
 * طريقة الإعداد في Google Sheets:
 * 1) الإضافات (Extensions) > Apps Script > الصق هذا الكود واحفظ.
 * 2) من إعدادات المشروع (Project Settings) > Script Properties أضف:
 *    - SYNC_WEBHOOK_SECRET : نفس المفتاح السري اللي أضفته في Cloudflare Pages (Variables and secrets)
 *    - CF_DEPLOY_HOOK_URL  : (اختياري) رابط Deploy Hook لبناء صفحات الـ SEO للمنتجات الجديدة
 * 3) اربط الزر المرسوم في الشيت بالدالة: triggerSilvSquareSync
 */

var D1_SYNC_WEBHOOK_URL = "https://catalog.silvsquare.com/api/sync-webhook";

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu("المربع الفضي")
    .addItem("تحديث النظام (D1 + الموقع) الآن", "triggerSilvSquareSync")
    .addToUi();
}

function triggerSilvSquareSync() {
  var ui = SpreadsheetApp.getUi();
  var confirm = ui.alert(
    "تأكيد تحديث النظام",
    "تبي تسحب كل المنتجات من الشيت وتحدّث نظام المربع الفضي (D1) الحين؟",
    ui.ButtonSet.YES_NO
  );
  if (confirm !== ui.Button.YES) return;

  var props = PropertiesService.getScriptProperties();
  var secret = (props.getProperty("SYNC_WEBHOOK_SECRET") || "").trim();
  var deployHookUrl = (props.getProperty("CF_DEPLOY_HOOK_URL") || "").trim();

  if (!secret) {
    ui.alert(
      "ناقص المفتاح السري",
      "افتح Project Settings > Script Properties وأضف المفتاح SYNC_WEBHOOK_SECRET (نفس القيمة في Cloudflare Pages).",
      ui.ButtonSet.OK
    );
    return;
  }

  try {
    // 1) تحديث فوري لكل المنتجات في Cloudflare D1
    var d1Res = UrlFetchApp.fetch(D1_SYNC_WEBHOOK_URL, {
      method: "post",
      headers: { "X-Sync-Secret": secret },
      muteHttpExceptions: true,
    });

    var code = d1Res.getResponseCode();
    var bodyText = d1Res.getContentText();
    var data = {};
    try {
      data = JSON.parse(bodyText);
    } catch (e) {}

    if (code < 200 || code >= 300 || !data.ok) {
      ui.alert(
        "تعذّر التحديث (" + code + ")",
        data.message || bodyText || "حدث خطأ غير متوقع أثناء الاتصال بالنظام.",
        ui.ButtonSet.OK
      );
      return;
    }

    // 2) (اختياري) تشغيل Deploy Hook لبناء صفحات المنتجات الجديدة
    var buildNote = "";
    if (deployHookUrl) {
      UrlFetchApp.fetch(deployHookUrl, { method: "post", muteHttpExceptions: true });
      buildNote = "\n• وتم إرسال أمر بناء صفحات المنتجات الجديدة (يجهز خلال دقيقتين).";
    }

    ui.alert(
      "تم التحديث بنجاح",
      "• تم تحديث " + data.totalSynced + " منتج في النظام (D1) فوراً (" +
        data.catalog1Count + " أساسي + " + data.catalog2Count + " جملة)." +
        buildNote,
      ui.ButtonSet.OK
    );
  } catch (err) {
    ui.alert("خطأ اتصال", String(err), ui.ButtonSet.OK);
  }
}
