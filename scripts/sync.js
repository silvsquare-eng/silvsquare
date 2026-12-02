import fs from 'fs/promises';
import https from 'https';
import { parse } from 'csv-parse/sync';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ==========================================
// الإعدادات: ضع روابط CSV الخاصة بجوجل شيت هنا
// ==========================================
const CATALOG_CSV_URL = "https://docs.google.com/spreadsheets/d/e/2PACX-1vQ3nOxONI26mhYcT5JYn4kLPK1ALccqO-eJDYet9DiQ-8n8Ya6uvh_WDXtevzAI3MozD1nv6rH_7LYo/pub?gid=1624564332&single=true&output=csv";
// الكتالوج الأساسي صار موحّد ويحتوي على الأعمدة الإنجليزية (name_en, category_en, description_en) في نفس التبويب
const CATALOG_EN_CSV_URL = "";
const CATALOG_2_CSV_URL = "https://docs.google.com/spreadsheets/d/e/2PACX-1vQ3nOxONI26mhYcT5JYn4kLPK1ALccqO-eJDYet9DiQ-8n8Ya6uvh_WDXtevzAI3MozD1nv6rH_7LYo/pub?gid=2036559212&single=true&output=csv";
// اختياري: ورقة الكتالوج الثاني تحتوي أصلاً على الأعمدة الإنجليزية (name_en, category_en, description_en) في نفس التبويب
const CATALOG_2_EN_CSV_URL = "";
const SETTINGS_CSV_URL = "https://docs.google.com/spreadsheets/d/e/2PACX-1vQ3nOxONI26mhYcT5JYn4kLPK1ALccqO-eJDYet9DiQ-8n8Ya6uvh_WDXtevzAI3MozD1nv6rH_7LYo/pub?gid=2037700393&single=true&output=csv";

async function fetchCSV(url) {
  if (!url || url.includes("رابط_CSV")) return null; // تخطي إذا لم يتم وضع الرابط
  
  return new Promise((resolve, reject) => {
    const req = https.get(url, { agent: false }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        // Drain redirect response body before following redirect
        res.resume();
        return resolve(fetchCSV(res.headers.location));
      }

      if (res.statusCode && res.statusCode >= 400) {
        res.resume();
        return reject(new Error(`HTTP ${res.statusCode} while fetching ${url}`));
      }

      const chunks = [];
      res.on('data', chunk => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        const trimmed = text.trimStart().toLowerCase();
        if (trimmed.startsWith('<!doctype html') || trimmed.startsWith('<html')) {
          return reject(new Error(`Received HTML instead of CSV from ${url}`));
        }
        resolve(text);
      });
    });
    req.setTimeout(30000, () => {
      req.destroy(new Error(`Request timeout for ${url}`));
    });
    req.on('error', err => reject(err));
  });
}

function setNested(obj, pathStr, value) {
  const keys = pathStr.split('.').map(k => k.trim()).filter(Boolean);
  let current = obj;
  for (let i = 0; i < keys.length - 1; i++) {
    if (!current[keys[i]]) current[keys[i]] = {};
    current = current[keys[i]];
  }
  const cleanValue = typeof value === 'string' ? value.trim() : value;
  // Try parsing value as JSON if it looks like an array or object
  let parsedValue = cleanValue;
  try {
    if (typeof cleanValue === 'string' && (cleanValue.startsWith('[') || cleanValue.startsWith('{'))) {
      parsedValue = JSON.parse(cleanValue);
    }
  } catch (e) {}
  
  current[keys[keys.length - 1]] = parsedValue;
}

async function readJsonArray(filePath) {
  try {
    const content = await fs.readFile(filePath, 'utf8');
    const parsed = JSON.parse(content);
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
}

function isCatalog2Row(row) {
  const val = (row['الكتالوج'] ?? row['catalog'] ?? '').toString().trim().toLowerCase();
  return val === '2' || val === 'private' || val === 'خاص';
}

function normalizeShadda(val) {
  if (typeof val !== 'string') return val;
  return val.replace(/شد\s*الكرتون|كرتون\s*شد/g, 'الشدّة');
}

function sanitizeBasePrice(raw, productId) {
  if (raw === null || raw === undefined) return "";
  const str = String(raw).trim();
  if (!str) return "";
  const normalized = str
    .replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[,،٬]/g, '')
    .replace(/٫/g, '.')
    .replace(/(?:ر\.?\s*س\.?|ريال(?:\s*سعودي)?|sar|sr)/gi, '')
    .trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) {
    console.warn(`⚠️ قيمة base_price غير رقمية للمنتج ${productId}: "${str}" — تم تجاهلها`);
    return "";
  }
  const num = Number(normalized);
  if (!Number.isFinite(num) || num <= 0) return "";
  return String(Math.round(num * 100) / 100);
}

const DEFAULT_NO_PRINT_SKUS = new Set([
  'SS-V60-01-001',
  'SS-V60-02-001',
  'SS2-006',
  'SS2-030',
  'SS2-031',
  'SS2-1113',
  'SS2-1114',
]);

function isTruthySheetFlag(raw) {
  if (raw === null || raw === undefined) return false;
  const v = String(raw).trim().toLowerCase();
  return ['true', '1', 'yes', 'on', 'نعم', 'صح', 'مفعل', 'مفعّل', 'بدون طباعة', 'مستثنى'].includes(v);
}

function isFalsySheetFlag(raw) {
  if (raw === null || raw === undefined) return false;
  const v = String(raw).trim().toLowerCase();
  return ['false', '0', 'no', 'off', 'لا', 'بدون طباعة', 'بدون_طباعة', 'سادة', 'موقف', 'معطل'].includes(v);
}

function parseCodeList(raw) {
  if (!raw) return [];
  return String(raw)
    .split(/[,،|\n]+/)
    .map(s => s.trim().toUpperCase())
    .filter(Boolean);
}

function mapRecordsToProducts(records, recordsEn, existingById, standardFields, catalogPrintConfig = {}) {
  const noPrintSkus = catalogPrintConfig.noPrintSkus || new Set();
  const noPrintCategories = catalogPrintConfig.noPrintCategories || new Set();
  const sheetHasPrintColumn = records.some(r =>
    Object.prototype.hasOwnProperty.call(r, 'بدون_طباعة') ||
    Object.prototype.hasOwnProperty.call(r, 'بدون طباعة') ||
    Object.prototype.hasOwnProperty.call(r, 'no_print') ||
    Object.prototype.hasOwnProperty.call(r, 'الطباعة') ||
    Object.prototype.hasOwnProperty.call(r, 'printable')
  );

  return records.map(row => {
    const existing = existingById.get(row.id) || {};
    const enRow = recordsEn.find(p => p.id_en === row.id || p.id === row.id) || {};
    
    const options = {};
    const options_en = {};
    const extraImages = [];
    const optionImages = {};
    const linkedOptions = {};
    
    // Parse unified option_images column (format: "Option Name=https://... | Option 2=https://..." or newline-separated)
    const rawOptionImages = row['option_images'] || row['صور_الخيارات'] || '';
    if (rawOptionImages) {
      const entries = rawOptionImages.split(/[\n|]/);
      for (const entry of entries) {
        const eqIdx = entry.indexOf('=');
        if (eqIdx > 0) {
          const optKey = entry.slice(0, eqIdx).trim();
          const optUrl = entry.slice(eqIdx + 1).trim();
          if (optKey && (optUrl.startsWith('http://') || optUrl.startsWith('https://') || optUrl.startsWith('/'))) {
            optionImages[optKey] = optUrl;
            if (!extraImages.includes(optUrl)) extraImages.push(optUrl);
          }
        }
      }
    }

    // Process Arabic / Default Row (supports both unified schema and legacy صورة_* / image_* columns)
    for (const key of Object.keys(row)) {
      if (key.startsWith('image_') || key.startsWith('صورة_')) {
        const val = row[key] ? row[key].trim() : '';
        if (val !== '' && (val.startsWith('http://') || val.startsWith('https://') || val.startsWith('/'))) {
          if (!extraImages.includes(val)) extraImages.push(val);
          const suffix = key.replace(/^(image_|صورة_)/, '').trim();
          if (isNaN(Number(suffix)) && suffix !== '') {
            optionImages[suffix] = val;
          }
        }
      } else if (!standardFields.includes(key) && key.trim() !== '') {
        const val = row[key];
        const parsedVals = val ? val.split(/[,،]/).map(s => normalizeShadda(s.trim())).filter(Boolean) : [];
        if (key.endsWith('_en')) {
          options_en[key.replace('_en', '')] = parsedVals;
        } else {
          options[key] = parsedVals;
        }
      }
    }

    for (const key of Object.keys(enRow)) {
      const cleanKey = key.replace(/_en$/i, ''); // Strip _en suffix for easier matching
      const lowerKey = cleanKey.toLowerCase();
      if (lowerKey.match(/_image-?$/) || lowerKey.match(/ image-?$/) || lowerKey.startsWith('image_') || lowerKey.startsWith('صورة_')) {
        const val = enRow[key] ? enRow[key].trim() : '';
        if (val !== '') {
          // avoid duplicating images in extraImages if they already exist
          if (!extraImages.includes(val)) extraImages.push(val);
          
          let suffix = cleanKey.replace(/^(image_|صورة_)/i, '').replace(/(_image| image)-?$/i, '').trim();
          if (isNaN(Number(suffix)) && suffix !== '') {
            optionImages[suffix] = val;
          }
        }
      } else if (!standardFields.includes(cleanKey) && cleanKey !== 'id' && key.trim() !== '') {
        const val = enRow[key];
        options_en[cleanKey] = val ? val.split(/[,،]/).map(s => s.trim()).filter(Boolean) : [];
      }
    }
    
    let allAdditionalImages = row.additional_images ? row.additional_images.split(',').map(s => s.trim()).filter(Boolean) : [];
    allAdditionalImages = [...allAdditionalImages, ...extraImages];
    
    // Parse Linked Options
    const rawLink = row['ربط'] || row['link'] || enRow['link'] || enRow['ربط'];
    if (rawLink) {
      const lines = rawLink.split(/[\n|]/);
      for (const line of lines) {
        // Split by comma (English or Arabic), colon, or equals sign
        const parts = line.split(/[,،=:]/);
        if (parts.length >= 2) {
          const condition = parts[0].trim();
          const result = parts[1].trim();
          if (condition && result) {
            linkedOptions[condition] = result;
          }
        }
      }
    }
    
    const rawMainImage = (row.main_image || '').trim();
    const validMainImage =
      rawMainImage.startsWith('http://') || rawMainImage.startsWith('https://') || rawMainImage.startsWith('/')
        ? rawMainImage
        : '';
    if (rawMainImage && !validMainImage) {
      console.warn(`⚠️ رابط صورة غير صالح للمنتج ${row.id}: تم تجاهله`);
    }

    const idUpper = String(row.id || '').trim().toUpperCase();
    const catLower = String(row.category || '').trim().toLowerCase();

    const rawNoPrint = row['بدون_طباعة'] ?? row['بدون طباعة'] ?? row['no_print'];
    const rawPrintable = row['الطباعة'] ?? row['printable'];

    let printable = true;
    if (isTruthySheetFlag(rawNoPrint)) {
      printable = false;
    } else if (rawPrintable !== undefined && String(rawPrintable).trim() !== '') {
      if (isFalsySheetFlag(rawPrintable)) printable = false;
    } else if (noPrintSkus.has(idUpper) || (catLower && noPrintCategories.has(catLower))) {
      printable = false;
    } else if (!sheetHasPrintColumn && DEFAULT_NO_PRINT_SKUS.has(idUpper)) {
      printable = false;
    }

    const rawCouponExcluded =
      row['مستثنى_من_الخصم'] ??
      row['مستثنى من الخصم'] ??
      row['مستثنى_من_الكوبون'] ??
      row['مستثنى من الكوبون'] ??
      row['coupon_excluded'] ??
      row['exclude_coupon'];
    const couponExcluded = isTruthySheetFlag(rawCouponExcluded);

    const rawCouponCodes =
      row['كوبون_المنتج'] ??
      row['كوبون المنتج'] ??
      row['الكوبونات'] ??
      row['coupon_codes'] ??
      row['product_coupons'];
    const couponCodes = parseCodeList(rawCouponCodes);

    return {
      id: row.id,
      name: row.name,
      name_en: enRow.name_en || enRow.name || row.name_en || row.name,
      category: row.category,
      category_en: enRow.category_en || enRow.category || row.category_en || row.category,
      description: normalizeShadda(row.description),
      description_en: normalizeShadda(enRow.description_en || enRow.description || row.description_en || row.description),
      base_price: sanitizeBasePrice(row.base_price, row.id),
      ...(printable === false ? { printable: false } : {}),
      ...(couponExcluded ? { coupon_excluded: true } : {}),
      ...(couponCodes.length > 0 ? { coupon_codes: couponCodes } : {}),
      main_image: validMainImage,
      model_3d: row.model_3d || undefined,
      additional_images: allAdditionalImages,
      options: options,
      options_en: Object.keys(options_en).length > 0 ? options_en : options,
      option_images: optionImages,
      linked_options: linkedOptions,
      skus: row.skus ? row.skus.split(',').map(s => s.trim()).filter(Boolean) : (row.id ? [row.id] : []),
      rating: existing.rating || 5.0,
      reviews: existing.reviews || []
    };
  });
}

async function syncCatalog(csvData, csvDataEn, csvData2, csvData2En) {
  if (!csvData && !csvData2) return;

  const catalog1Path = path.join(__dirname, '../src/data/catalog.json');
  const catalog2Path = path.join(__dirname, '../src/data/catalog2.json');

  // نقوم بتحميل الملفات الحالية للحفاظ على التقييمات (Reviews)
  const existingCatalog1 = await readJsonArray(catalog1Path);
  const existingCatalog2 = await readJsonArray(catalog2Path);
  const existingById = new Map();
  for (const item of [...existingCatalog1, ...existingCatalog2]) {
    if (item?.id) existingById.set(item.id, item);
  }

  // قراءة الإعدادات لمعرفة الأعمدة المستبعدة (ignored_columns) وقوائم عدم الطباعة
  const settingsPath = path.join(__dirname, '../src/data/settings.json');
  let ignoredColumns = [];
  const noPrintSkus = new Set();
  const noPrintCategories = new Set();
  try {
    const settingsContent = await fs.readFile(settingsPath, 'utf8');
    const settings = JSON.parse(settingsContent);
    if (settings.catalog && settings.catalog.ignored_columns) {
      ignoredColumns = settings.catalog.ignored_columns.split(/[,،]/).map(s => s.trim()).filter(Boolean);
    }
    if (settings.catalog && settings.catalog.no_print_skus) {
      for (const s of String(settings.catalog.no_print_skus).split(/[,،\n]+/)) {
        if (s.trim()) noPrintSkus.add(s.trim().toUpperCase());
      }
    }
    if (settings.catalog && settings.catalog.no_print_categories) {
      for (const c of String(settings.catalog.no_print_categories).split(/[,،\n]+/)) {
        if (c.trim()) noPrintCategories.add(c.trim().toLowerCase());
      }
    }
  } catch (e) {}

  const catalogPrintConfig = { noPrintSkus, noPrintCategories };

  const standardFields = [
    'id', 'factory_sku', 'supplier_sku', 'كود_المصنع',
    'name', 'name_en', 'category', 'category_en',
    'description', 'description_en', 'base_price', 'main_image',
    'model_3d', 'additional_images', 'option_images', 'صور_الخيارات',
    'skus', 'ربط', 'link', 'الكتالوج', 'catalog',
    'بدون_طباعة', 'بدون طباعة', 'no_print', 'الطباعة', 'printable',
    'مستثنى_من_الخصم', 'مستثنى من الخصم', 'مستثنى_من_الكوبون', 'مستثنى من الكوبون', 'coupon_excluded', 'exclude_coupon',
    'كوبون_المنتج', 'كوبون المنتج', 'الكوبونات', 'coupon_codes', 'product_coupons',
    ...ignoredColumns
  ];

  let mainIds = new Set();
  let routedTo2Items = [];

  if (csvData) {
    const records = parse(csvData, { columns: true, skip_empty_lines: true });
    const recordsEn = csvDataEn ? parse(csvDataEn, { columns: true, skip_empty_lines: true }) : [];

    const mainRecords = [];
    const routedTo2Records = [];

    for (const row of records) {
      if (isCatalog2Row(row)) {
        routedTo2Records.push(row);
      } else {
        mainRecords.push(row);
        if (row.id) mainIds.add(row.id);
      }
    }

    const catalog1 = mapRecordsToProducts(mainRecords, recordsEn, existingById, standardFields, catalogPrintConfig);
    await fs.writeFile(catalog1Path, JSON.stringify(catalog1, null, 2));
    console.log('✅ تم تحديث catalog.json بنجاح!');

    routedTo2Items = mapRecordsToProducts(routedTo2Records, recordsEn, existingById, standardFields, catalogPrintConfig);
  }

  // مزامنة الكتالوج الثاني (إما من تبويب Google Sheets الثاني أو من عمود الكتالوج)
  if (csvData2) {
    const records2 = parse(csvData2, { columns: true, skip_empty_lines: true });
    const records2En = csvData2En ? parse(csvData2En, { columns: true, skip_empty_lines: true }) : [];
    const tab2Items = mapRecordsToProducts(records2, records2En, existingById, standardFields, catalogPrintConfig);

    const combinedMap = new Map();
    for (const item of [...tab2Items, ...routedTo2Items]) {
      if (item?.id) combinedMap.set(item.id, item);
    }
    const catalog2 = Array.from(combinedMap.values());
    await fs.writeFile(catalog2Path, JSON.stringify(catalog2, null, 2));
    console.log('✅ تم تحديث catalog2.json بنجاح!');
  } else if (routedTo2Items.length > 0) {
    const routedIds = new Set(routedTo2Items.map(p => p.id).filter(Boolean));
    const preservedExisting2 = existingCatalog2.filter(
      p => p?.id && !mainIds.has(p.id) && !routedIds.has(p.id)
    );
    const catalog2 = [...preservedExisting2, ...routedTo2Items];
    await fs.writeFile(catalog2Path, JSON.stringify(catalog2, null, 2));
    console.log('✅ تم تحديث catalog2.json بنجاح (توجيه من عمود الكتالوج مع الحفاظ على المنتجات الحالية)!');
  } else {
    console.log('⚠️ تم تخطي سحب الكتالوج الثاني (لم يتم وضع رابط CATALOG_2_CSV_URL)، وتم الحفاظ على catalog2.json الحالي.');
  }
}

const ARABIC_SETTINGS_KEY_ALIASES = {
  'رابط_الكوبونات': 'coupons.csv_url',
  'رابط الكوبونات': 'coupons.csv_url',
  'إظهار_الكتالوج_الثاني': 'catalog.show_catalog2_nav',
  'اظهار_الكتالوج_الثاني': 'catalog.show_catalog2_nav',
  'اسم_الكتالوج_الثاني': 'catalog.catalog2_label_ar',
  'اسم_الكتالوج_الثاني_انجليزي': 'catalog.catalog2_label_en',
  'الأعمدة_المخفية': 'catalog.ignored_columns',
  'الاعمدة_المخفية': 'catalog.ignored_columns',
  'منتجات_بدون_طباعة': 'catalog.no_print_skus',
  'منتجات بدون طباعة': 'catalog.no_print_skus',
  'أقسام_بدون_طباعة': 'catalog.no_print_categories',
  'اقسام_بدون_طباعة': 'catalog.no_print_categories',
};

async function syncSettings(csvData) {
  if (!csvData) return;
  const records = parse(csvData, { columns: true, skip_empty_lines: true });
  
  const settings = {};
  records.forEach(row => {
    const rawKey = (row.key ?? row['المفتاح'] ?? row['الإعداد'] ?? row['الاعداد'] ?? '').toString().trim();
    const rawVal = row.value ?? row['القيمة'] ?? row['القيمه'];
    const cleanKey = ARABIC_SETTINGS_KEY_ALIASES[rawKey] || rawKey;
    if (cleanKey && !cleanKey.startsWith('#') && !cleanKey.startsWith('---') && rawVal !== undefined) {
      setNested(settings, cleanKey, rawVal);
    }
  });

  const settingsPath = path.join(__dirname, '../src/data/settings.json');
  
  // لو فيه إعدادات مفقودة في الشيت، ندمجها مع الموجود عشان ما يخرب الموقع
  let existingSettings = {};
  try {
    existingSettings = JSON.parse(await fs.readFile(settingsPath, 'utf8'));
  } catch (e) {}

  const merged = { ...existingSettings, ...settings };
  
  await fs.writeFile(settingsPath, JSON.stringify(merged, null, 2));
  console.log('✅ تم تحديث settings.json بنجاح!');
}

async function main() {
  console.log('🔄 جاري سحب البيانات من Google Sheets...');
  
  try {
    const dataDir = path.join(__dirname, '../src/data');
    await fs.mkdir(dataDir, { recursive: true });

    const settingsCsv = await fetchCSV(SETTINGS_CSV_URL);
    if (settingsCsv) {
      await syncSettings(settingsCsv);
    } else {
      console.log('⚠️ تم تخطي الإعدادات، يرجى وضع رابط SETTINGS_CSV_URL في السكريبت.');
    }

    const catalogCsv = await fetchCSV(CATALOG_CSV_URL);
    const catalogEnCsv = await fetchCSV(CATALOG_EN_CSV_URL);
    const catalog2Csv = await fetchCSV(CATALOG_2_CSV_URL);
    const catalog2EnCsv = await fetchCSV(CATALOG_2_EN_CSV_URL);

    if (catalogCsv || catalog2Csv) {
      await syncCatalog(catalogCsv, catalogEnCsv, catalog2Csv, catalog2EnCsv);
    } else {
      console.log('⚠️ تم تخطي الكتالوج، يرجى وضع رابط CATALOG_CSV_URL في السكريبت.');
    }
    
    console.log('🎉 اكتمل التحديث!');
  } catch (error) {
    console.error('❌ حدث خطأ أثناء السحب:', error.message);
    process.exitCode = 1;
  } finally {
    https.globalAgent.destroy();
  }
}

main();
