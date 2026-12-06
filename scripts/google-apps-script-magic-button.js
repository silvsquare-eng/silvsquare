/**
 * المربع الفضي — Google Apps Script الموحّد (D1 فوري + Cloudflare Pages Deploy Hook + doPost)
 *
 * إعداد لمرة واحدة:
 * من Apps Script > Project Settings > Script Properties أضف:
 * 1) SYNC_WEBHOOK_SECRET : نفس المفتاح السري اللي أضفته في Cloudflare Pages (Settings > Variables and secrets)
 * 2) CF_DEPLOY_HOOK_URL  : رابط Cloudflare Pages Deploy Hook (انسخه من الكود القديم)
 */

var D1_SYNC_WEBHOOK_URL = "https://catalog.silvsquare.com/api/sync-webhook";

function getConfig_() {
  var props = PropertiesService.getScriptProperties();
  return {
    syncSecret: (props.getProperty("SYNC_WEBHOOK_SECRET") || "").trim(),
    deployHook: (props.getProperty("CF_DEPLOY_HOOK_URL") || "").trim(),
  };
}

function syncD1Now_(syncSecret) {
  if (!syncSecret) {
    return { ok: false, code: 0, message: "المفتاح SYNC_WEBHOOK_SECRET غير مضاف في Script Properties." };
  }
  var res = UrlFetchApp.fetch(D1_SYNC_WEBHOOK_URL, {
    method: "post",
    headers: { "X-Sync-Secret": syncSecret },
    muteHttpExceptions: true,
  });
  var code = res.getResponseCode();
  var text = res.getContentText();
  var data = {};
  try {
    data = JSON.parse(text);
  } catch (e) {}
  return {
    ok: code >= 200 && code < 300 && Boolean(data.ok),
    code: code,
    data: data,
    message: data.message || text || ("HTTP " + code),
  };
}

function triggerDeployHook_(deployHook) {
  if (!deployHook || deployHook.indexOf("http") !== 0) return false;
  try {
    UrlFetchApp.fetch(deployHook, { method: "post", muteHttpExceptions: true });
    return true;
  } catch (err) {
    console.error("Deploy hook error: " + err);
    return false;
  }
}

// 1. استقبال المنتج وكتابته في الشيت + تحديث D1 والموقع تلقائياً (محمي بـ SYNC_WEBHOOK_SECRET)
function doPost(e) {
  try {
    var cfg = getConfig_();
    if (!cfg.syncSecret) {
      return ContentService.createTextOutput(JSON.stringify({
        status: "error",
        error: "SECRET_NOT_CONFIGURED",
        message: "أضف SYNC_WEBHOOK_SECRET في Project Settings > Script Properties لتفعيل doPost بأمان.",
      })).setMimeType(ContentService.MimeType.JSON);
    }

    var parsed = JSON.parse((e && e.postData && e.postData.contents) || "null");
    var providedSecret = String(
      (e && e.parameter && e.parameter.secret) ||
      (parsed && !Array.isArray(parsed) && parsed.secret) ||
      ""
    ).trim();

    if (!providedSecret || providedSecret !== cfg.syncSecret) {
      return ContentService.createTextOutput(JSON.stringify({
        status: "error",
        error: "UNAUTHORIZED",
        message: "المفتاح السري غير صحيح.",
      })).setMimeType(ContentService.MimeType.JSON);
    }

    var rowData = Array.isArray(parsed) ? parsed : (parsed && Array.isArray(parsed.row) ? parsed.row : null);
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();

    if (Array.isArray(rowData) && rowData.length > 0) {
      var prodId = rowData[0];
      var data = sheet.getDataRange().getValues();
      var foundRow = -1;

      for (var i = 1; i < data.length; i++) {
        if (data[i][0] == prodId) {
          foundRow = i + 1;
          break;
        }
      }

      if (foundRow > 0) {
        sheet.getRange(foundRow, 1, 1, rowData.length).setValues([rowData]);
      } else {
        sheet.appendRow(rowData);
      }

      var d1Result = syncD1Now_(cfg.syncSecret);
      var deployed = triggerDeployHook_(cfg.deployHook);

      return ContentService.createTextOutput(JSON.stringify({
        status: "success",
        id: prodId,
        d1Synced: Boolean(d1Result.ok),
        deployed: deployed,
      })).setMimeType(ContentService.MimeType.JSON);
    }

    return ContentService.createTextOutput(JSON.stringify({
      status: "error",
      error: "INVALID_PAYLOAD",
      message: "تنسيق البيانات غير صالح.",
    })).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ status: "error", message: err.toString() }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

// 2. فحص حالة الرابط
function doGet(e) {
  return ContentService.createTextOutput(JSON.stringify({
    status: "online",
    message: "D1 sync and Auto-deploy are active!",
  })).setMimeType(ContentService.MimeType.JSON);
}

// 3. قائمة المربع الفضي في الشيت
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu("المربع الفضي 🥈")
    .addItem("تحديث النظام (D1 + المتجر) 🚀", "manualDeploy")
    .addToUi();
}

// نفس اسم الدالة القديمة (manualDeploy) عشان أي زر مرسوم في الشيت يشتغل مباشرة بدون تعديل
function manualDeploy() {
  var ui = SpreadsheetApp.getUi();
  var cfg = getConfig_();

  var d1Result = syncD1Now_(cfg.syncSecret);
  if (!d1Result.ok) {
    ui.alert(
      "تعذّر تحديث قاعدة البيانات D1",
      d1Result.message + "\n\nتأكد من إضافة SYNC_WEBHOOK_SECRET في Project Settings > Script Properties وفي Cloudflare Pages.",
      ui.ButtonSet.OK
    );
    return;
  }

  var deployed = triggerDeployHook_(cfg.deployHook);
  var summary =
    "• تم تحديث " + d1Result.data.totalSynced + " منتج في النظام (D1) فوراً (" +
    d1Result.data.catalog1Count + " أساسي + " + d1Result.data.catalog2Count + " جملة).";

  if (deployed) {
    summary += "\n• وتم إرسال أمر تحديث صفحات الموقع (ينعكس خلال دقيقتين).";
  }

  ui.alert("تم بنجاح! 🎉", summary, ui.ButtonSet.OK);
}

function triggerSilvSquareSync() {
  manualDeploy();
}
