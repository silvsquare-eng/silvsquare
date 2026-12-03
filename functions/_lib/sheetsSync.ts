import { ensureD1Schema, type AdminEnv, type D1Database } from './d1';

const DEFAULT_CATALOG_1_CSV_URL =
  'https://docs.google.com/spreadsheets/d/e/2PACX-1vQ3nOxONI26mhYcT5JYn4kLPK1ALccqO-eJDYet9DiQ-8n8Ya6uvh_WDXtevzAI3MozD1nv6rH_7LYo/pub?gid=1624564332&single=true&output=csv';
const DEFAULT_CATALOG_2_CSV_URL =
  'https://docs.google.com/spreadsheets/d/e/2PACX-1vQ3nOxONI26mhYcT5JYn4kLPK1ALccqO-eJDYet9DiQ-8n8Ya6uvh_WDXtevzAI3MozD1nv6rH_7LYo/pub?gid=2036559212&single=true&output=csv';

const DEFAULT_NO_PRINT_SKUS = new Set([
  'SS-V60-01-001',
  'SS-V60-02-001',
  'SS2-006',
  'SS2-030',
  'SS2-031',
  'SS2-1113',
  'SS2-1114',
]);

const ARABIC_DIGITS: Record<string, string> = {
  '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4',
  '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9',
  '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4',
  '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9',
};

function sanitizePrice(raw?: string): number | null {
  if (!raw) return null;
  const cleaned = raw
    .replace(/[٠-٩۰-۹]/g, (ch) => ARABIC_DIGITS[ch] ?? ch)
    .replace(/[,،٬\s]/g, '')
    .replace(/٫/g, '.')
    .replace(/(?:ر\.?\s*س\.?|ريال(?:\s*سعودي)?|sar|sr)/gi, '')
    .trim();
  if (!cleaned || !/^\d+(?:\.\d{1,2})?$/.test(cleaned)) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) && num > 0 ? Math.round(num * 100) / 100 : null;
}

function normalizeShadda(val: string): string {
  return val.replace(/شد\s*الكرتون|كرتون\s*شد/g, 'الشدّة');
}

function isTruthyFlag(raw?: string): boolean {
  if (!raw) return false;
  const v = raw.trim().toLowerCase();
  return ['true', '1', 'yes', 'on', 'نعم', 'صح', 'مفعل', 'مفعّل', 'بدون طباعة', 'مستثنى'].includes(v);
}

function isFalsyFlag(raw?: string): boolean {
  if (!raw) return false;
  const v = raw.trim().toLowerCase();
  return ['false', '0', 'no', 'off', 'لا', 'بدون طباعة', 'بدون_طباعة', 'سادة', 'موقف', 'معطل'].includes(v);
}

function isValidUrl(raw?: string): boolean {
  if (!raw) return false;
  const s = raw.trim();
  return s.startsWith('http://') || s.startsWith('https://') || s.startsWith('/');
}

function parseCSV(text: string): Record<string, string>[] {
  const input = text.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (input[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  if (rows.length < 2) return [];

  const headers = rows[0].map((h) => h.trim());
  const records: Record<string, string>[] = [];

  for (let r = 1; r < rows.length; r++) {
    const cols = rows[r];
    if (cols.every((c) => !c.trim())) continue;
    const obj: Record<string, string> = {};
    for (let c = 0; c < headers.length; c++) {
      if (headers[c]) obj[headers[c]] = (cols[c] ?? '').trim();
    }
    records.push(obj);
  }
  return records;
}

async function fetchSheetCsv(url: string): Promise<Record<string, string>[]> {
  const res = await fetch(url, {
    redirect: 'follow',
    signal: AbortSignal.timeout(20000),
    cf: { cacheTtl: 0, cacheEverything: false },
  } as RequestInit);

  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching Google Sheet CSV`);
  }
  const text = await res.text();
  const head = text.trimStart().toLowerCase();
  if (head.startsWith('<!doctype html') || head.startsWith('<html')) {
    throw new Error('Google Sheet returned HTML instead of CSV');
  }
  return parseCSV(text);
}

interface ParsedSheetProduct {
  id: string;
  catalog_group: number;
  name: string;
  name_en: string;
  category: string;
  category_en: string;
  description: string;
  description_en: string;
  base_price: number | null;
  printable: number;
  coupon_excluded: number;
  main_image: string;
  additional_images: string[];
  model_3d: string;
  sort_order: number;
}

function mapSheetRows(rows: Record<string, string>[], defaultGroup: 1 | 2): ParsedSheetProduct[] {
  const hasPrintCol = rows.some(
    (r) =>
      Object.prototype.hasOwnProperty.call(r, 'بدون_طباعة') ||
      Object.prototype.hasOwnProperty.call(r, 'بدون طباعة') ||
      Object.prototype.hasOwnProperty.call(r, 'no_print') ||
      Object.prototype.hasOwnProperty.call(r, 'الطباعة') ||
      Object.prototype.hasOwnProperty.call(r, 'printable')
  );

  const out: ParsedSheetProduct[] = [];
  rows.forEach((row, idx) => {
    const id = (row.id || '').trim();
    const name = (row.name || '').trim();
    if (!id || !name) return;

    const catTag = (row['الكتالوج'] || row.catalog || '').trim().toLowerCase();
    const catalogGroup =
      catTag === '2' || catTag === 'private' || catTag === 'خاص' ? 2 : defaultGroup;

    const idUpper = id.toUpperCase();
    const rawNoPrint = row['بدون_طباعة'] ?? row['بدون طباعة'] ?? row['no_print'];
    const rawPrintable = row['الطباعة'] ?? row['printable'];

    let printable = 1;
    if (isTruthyFlag(rawNoPrint)) {
      printable = 0;
    } else if (rawPrintable && isFalsyFlag(rawPrintable)) {
      printable = 0;
    } else if (!hasPrintCol && DEFAULT_NO_PRINT_SKUS.has(idUpper)) {
      printable = 0;
    }

    const rawExcluded =
      row['مستثنى_من_الخصم'] ??
      row['مستثنى من الخصم'] ??
      row['مستثنى_من_الكوبون'] ??
      row['coupon_excluded'] ??
      row['exclude_coupon'];
    const couponExcluded = isTruthyFlag(rawExcluded) ? 1 : 0;

    const mainImage = isValidUrl(row.main_image) ? row.main_image.trim() : '';
    const extraSet = new Set<string>();
    if (row.additional_images) {
      for (const u of row.additional_images.split(',')) {
        if (isValidUrl(u)) extraSet.add(u.trim());
      }
    }
    const rawOptImgs = row['option_images'] || row['صور_الخيارات'] || '';
    if (rawOptImgs) {
      for (const entry of rawOptImgs.split(/[\n|]/)) {
        const eq = entry.indexOf('=');
        if (eq > 0) {
          const url = entry.slice(eq + 1).trim();
          if (isValidUrl(url)) extraSet.add(url);
        }
      }
    }

    out.push({
      id,
      catalog_group: catalogGroup,
      name,
      name_en: (row.name_en || name).trim(),
      category: (row.category || '').trim(),
      category_en: (row.category_en || row.category || '').trim(),
      description: normalizeShadda((row.description || '').trim()),
      description_en: normalizeShadda((row.description_en || row.description || '').trim()),
      base_price: sanitizePrice(row.base_price),
      printable,
      coupon_excluded: couponExcluded,
      main_image: mainImage,
      additional_images: Array.from(extraSet),
      model_3d: (row.model_3d || '').trim(),
      sort_order: idx + 1,
    });
  });

  return out;
}

export async function syncAllSheetsToD1(
  db: D1Database,
  env: AdminEnv
): Promise<{ catalog1Count: number; catalog2Count: number; totalSynced: number }> {
  await ensureD1Schema(db);

  const url1 = (env.CATALOG_CSV_URL || DEFAULT_CATALOG_1_CSV_URL).trim();
  const url2 = (env.CATALOG_2_CSV_URL || DEFAULT_CATALOG_2_CSV_URL).trim();

  const [rows1, rows2] = await Promise.all([fetchSheetCsv(url1), fetchSheetCsv(url2)]);
  const parsed1 = mapSheetRows(rows1, 1);
  const parsed2 = mapSheetRows(rows2, 2);

  // Deduplicate by id (catalog 1 takes priority if duplicate exists)
  const merged = new Map<string, ParsedSheetProduct>();
  for (const p of parsed1) merged.set(p.id, p);
  for (const p of parsed2) {
    if (!merged.has(p.id)) merged.set(p.id, p);
  }

  const allProducts = Array.from(merged.values());

  // Upsert ALL products while preserving D1 prices, print flags, publish status, and manual catalog transfers
  const sql = `INSERT INTO products (
    id, catalog_group, name, name_en, category, category_en,
    description, description_en, base_price, printable, coupon_excluded,
    main_image, additional_images, model_3d, active, sort_order, updated_at
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, datetime('now'))
  ON CONFLICT(id) DO UPDATE SET
    catalog_group = CASE WHEN products.catalog_override = 1 THEN products.catalog_group ELSE excluded.catalog_group END,
    name = excluded.name,
    name_en = excluded.name_en,
    category = excluded.category,
    category_en = excluded.category_en,
    description = excluded.description,
    description_en = excluded.description_en,
    base_price = COALESCE(excluded.base_price, products.base_price),
    printable = CASE WHEN excluded.printable = 0 THEN 0 ELSE products.printable END,
    coupon_excluded = CASE WHEN excluded.coupon_excluded = 1 THEN 1 ELSE products.coupon_excluded END,
    main_image = CASE WHEN excluded.main_image != '' THEN excluded.main_image ELSE products.main_image END,
    additional_images = excluded.additional_images,
    model_3d = excluded.model_3d,
    sort_order = CASE WHEN products.sort_order_override = 1 THEN products.sort_order ELSE excluded.sort_order END,
    updated_at = datetime('now')`;

  const BATCH_SIZE = 50;
  for (let i = 0; i < allProducts.length; i += BATCH_SIZE) {
    const chunk = allProducts.slice(i, i + BATCH_SIZE);
    await db.batch(
      chunk.map((p) =>
        db
          .prepare(sql)
          .bind(
            p.id,
            p.catalog_group,
            p.name,
            p.name_en,
            p.category,
            p.category_en,
            p.description,
            p.description_en,
            p.base_price,
            p.printable,
            p.coupon_excluded,
            p.main_image,
            JSON.stringify(p.additional_images),
            p.model_3d,
            p.sort_order
          )
      )
    );
  }

  let catalog1Count = 0;
  let catalog2Count = 0;
  for (const p of allProducts) {
    if (p.catalog_group === 2) catalog2Count++;
    else catalog1Count++;
  }

  return {
    catalog1Count,
    catalog2Count,
    totalSynced: allProducts.length,
  };
}
