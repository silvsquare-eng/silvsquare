/**
 * Google Apps Script — المزامنة الفورية لشيت «بيانات المندوبين» مع نظام CRM المربع الفضي
 *
 * طريقة التفعيل (مرة واحدة فقط — دقيقتين):
 * 1. افتح شيت «بيانات المندوبين» في Google Sheets.
 * 2. من القائمة العلوية اختر: الإضافات (Extensions) ← Apps Script.
 * 3. الصق هذا الكود بالكامل واحفظ (Ctrl+S).
 * 4. اضبط SYNC_WEBHOOK_SECRET في Script Properties (أو شغّل الدالة setSyncSecretOnce مرة واحدة).
 * 5. شغّل installFormSubmitTrigger() مرة واحدة ووافق على الصلاحيات.
 *    بعدها أي زيارة يرسلها أي مندوب في نموذج قوقل بتنزل في لوحة التحكم (/admin/) خلال ثانية!
 * 6. لمزامنة كل الـ 245 زيارة القديمة دفعة واحدة: من القائمة العلوية بالشيت اختر
 *    «المربع الفضي CRM» ← «مزامنة جميع الزيارات الآن».
 */

const CRM_WEBHOOK_URL = 'https://silvsquare.com/api/rep-visits-webhook';
const BATCH_SIZE = 40;

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('المربع الفضي CRM')
    .addItem('🔄 مزامنة جميع الزيارات الآن', 'syncAllVisitsToSilvSquare')
    .addItem('⚙️ تفعيل المزامنة التلقائية مع النموذج', 'installFormSubmitTrigger')
    .addToUi();
}

/**
 * شغّل هذه الدالة مرة واحدة فقط بعد وضع قيمة SYNC_WEBHOOK_SECRET
 * المطابقة لمتغير البيئة في Cloudflare Pages (silvsquaresa).
 */
function setSyncSecretOnce() {
  const secret = 'PUT_YOUR_SYNC_WEBHOOK_SECRET_HERE';
  if (!secret || secret === 'PUT_YOUR_SYNC_WEBHOOK_SECRET_HERE') {
    throw new Error('استبدل PUT_YOUR_SYNC_WEBHOOK_SECRET_HERE بالقيمة الحقيقية من Cloudflare Pages أولاً.');
  }
  PropertiesService.getScriptProperties().setProperty('SYNC_WEBHOOK_SECRET', secret);
  Logger.log('تم حفظ SYNC_WEBHOOK_SECRET بنجاح.');
}

function getSyncSecret_() {
  const secret = PropertiesService.getScriptProperties().getProperty('SYNC_WEBHOOK_SECRET');
  if (!secret) {
    throw new Error('لم يتم ضبط SYNC_WEBHOOK_SECRET في Script Properties بعد.');
  }
  return secret;
}

/**
 * تنصيب Trigger تلقائي يعمل فور كل إرسال جديد في نموذج قوقل (onFormSubmit)
 */
function installFormSubmitTrigger() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const triggers = ScriptApp.getProjectTriggers();
  for (let i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === 'onRepFormSubmit') {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }
  ScriptApp.newTrigger('onRepFormSubmit').forSpreadsheet(ss).onFormSubmit().create();
  SpreadsheetApp.getUi().alert('✅ تم تفعيل المزامنة التلقائية الفورية مع نظام متابعة المندوبين (CRM).');
}

function formatCellTimestamp_(val) {
  if (val instanceof Date) {
    return Utilities.formatDate(val, 'Asia/Riyadh', 'yyyy-MM-dd HH:mm:ss');
  }
  return String(val || '').trim();
}

function mapRowToVisitPayload_(headers, row) {
  const rec = {};
  for (let i = 0; i < headers.length; i++) {
    const key = String(headers[i] || '').trim();
    if (!key) continue;
    rec[key] = i === 0 ? formatCellTimestamp_(row[i]) : String(row[i] || '').trim();
  }

  const shopName = rec['اسم الكوفي'] || rec['اسم المحل'] || rec['الكوفي'] || '';
  const rep = rec['المندوب'] || rec['اسم المندوب'] || '';
  if (!shopName && !rep) return null;

  return {
    timestamp: rec['طابع زمني'] || rec['التاريخ'] || rec['Timestamp'] || '',
    rep: rep,
    shopName: shopName || 'زيارة غير مسماة',
    district: rec['الحي'] || rec['المنطقة'] || '',
    phone: rec['رقم الجوال'] || rec['الجوال'] || '',
    notes: rec['ملاحظات'] || '',
    source: 'google_form',
  };
}

function postVisitsToWebhook_(visits) {
  const secret = getSyncSecret_();
  const res = UrlFetchApp.fetch(CRM_WEBHOOK_URL, {
    method: 'post',
    contentType: 'application/json',
    headers: { 'X-Sync-Secret': secret },
    payload: JSON.stringify({ visits: visits }),
    muteHttpExceptions: true,
  });

  const code = res.getResponseCode();
  const body = res.getContentText();
  if (code < 200 || code >= 300) {
    throw new Error('فشل الإرسال (HTTP ' + code + '): ' + body);
  }
  return JSON.parse(body);
}

/**
 * تُستدعى تلقائياً فور إرسال أي مندوب لنموذج قوقل
 */
function onRepFormSubmit(e) {
  try {
    const range = e && e.range;
    if (!range) return;
    const sheet = range.getSheet();
    const rowIdx = range.getRow();
    const lastCol = sheet.getLastColumn();
    const headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
    const row = sheet.getRange(rowIdx, 1, 1, lastCol).getValues()[0];
    const visit = mapRowToVisitPayload_(headers, row);
    if (!visit) return;

    const result = postVisitsToWebhook_([visit]);
    Logger.log('Synced new visit: ' + JSON.stringify(result));
  } catch (err) {
    Logger.log('onRepFormSubmit error: ' + err);
  }
}

/**
 * مزامنة جماعية لجميع الصفوف الموجودة في الشيت (بدون تكرار بفضل source_hash)
 */
function syncAllVisitsToSilvSquare() {
  const sheet = SpreadsheetApp.getActiveSheet();
  const values = sheet.getDataRange().getValues();
  if (values.length < 2) {
    SpreadsheetApp.getUi().alert('لا توجد صفوف للمزامنة.');
    return;
  }

  const headers = values[0];
  const allVisits = [];
  for (let i = 1; i < values.length; i++) {
    const item = mapRowToVisitPayload_(headers, values[i]);
    if (item) allVisits.push(item);
  }

  let totalImported = 0;
  for (let i = 0; i < allVisits.length; i += BATCH_SIZE) {
    const chunk = allVisits.slice(i, i + BATCH_SIZE);
    const res = postVisitsToWebhook_(chunk);
    totalImported += Number(res.imported || 0);
  }

  SpreadsheetApp.getUi().alert(
    '✅ تمت مزامنة ' + totalImported + ' زيارة بنجاح إلى لوحة تحكم المربع الفضي (CRM) بدون تكرار!'
  );
}
