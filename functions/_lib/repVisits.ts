import { timingSafeEqual, type AdminEnv, type D1Database } from './d1';

export type VisitStage =
  | 'assigned'
  | 'first_visit'
  | 'interested'
  | 'samples'
  | 'quoted'
  | 'ordered'
  | 'declined';

export const VALID_STAGES: VisitStage[] = [
  'assigned',
  'first_visit',
  'interested',
  'samples',
  'quoted',
  'ordered',
  'declined',
];

export const DEFAULT_REP_VISITS_CSV_URL =
  'https://docs.google.com/spreadsheets/d/1Y7hAHOZx99jTnke9J9TinmyJ5Pox_59qBxACv70Qgu8/export?format=csv&gid=1207311614';

export interface RepVisitRow {
  id: string;
  source_hash: string | null;
  source: string;
  visited_at: string;
  raw_timestamp: string;
  rep_slug: string;
  rep_name: string;
  shop_name: string;
  contact_name: string;
  district: string;
  raw_district: string;
  phone: string;
  notes: string;
  stage: VisitStage;
  requested_product: string;
  order_value: number | null;
  next_followup_at: string;
  lat: number | null;
  lng: number | null;
  meachat_status: string;
  meachat_label: string;
  meachat_synced_at: string;
  assigned_by: string;
  created_at: string;
  updated_at: string;
}

const ARABIC_DIGITS: Record<string, string> = {
  '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4',
  '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9',
  '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4',
  '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9',
};

export function toEnglishDigits(raw: string): string {
  return String(raw || '').replace(/[٠-٩۰-۹]/g, (ch) => ARABIC_DIGITS[ch] ?? ch);
}

/**
 * Extracts normalized Saudi/Gulf phone (`9665xxxxxxxx`) AND any inline contact name
 * (e.g. "+966 50 995 4088 محمد المصري" -> { phone: "966509954088", contactName: "محمد المصري" }).
 */
export function extractPhoneAndContact(rawPhone?: string, existingContact = ''): {
  phone: string;
  contactName: string;
} {
  const input = toEnglishDigits(String(rawPhone || '')).trim();
  if (!input) return { phone: '', contactName: existingContact.trim() };

  // Extract inline text (Arabic or Latin words) as contact name if not already provided,
  // ignoring non-name status words reps sometimes write in the phone column (e.g. "امتنع", "بدون").
  const rawTextOnly = input
    .replace(/[+\-()[\]/\\.,:;0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const isStatusWord = /^(امتنع|بدون|لا\s*يوجد|لايوجد|ما\s*في|مافي|غير\s*متوفر|رافض|الثقبة|الخبر|الدمام|-)$/i.test(
    rawTextOnly
  );
  const textOnly = isStatusWord ? '' : rawTextOnly;

  const digits = input.replace(/\D/g, '');
  let phone = '';
  if (digits.length >= 9) {
    let cleaned = digits;
    if (cleaned.startsWith('00')) cleaned = cleaned.slice(2);
    if (cleaned.startsWith('05') && cleaned.length === 10) {
      cleaned = '966' + cleaned.slice(1);
    } else if (cleaned.startsWith('5') && cleaned.length === 9) {
      cleaned = '966' + cleaned;
    } else if (cleaned.startsWith('96605') && cleaned.length === 13) {
      cleaned = '966' + cleaned.slice(4);
    }
    if (cleaned.length >= 9 && cleaned.length <= 15) {
      phone = cleaned;
    }
  }

  return {
    phone,
    contactName: existingContact.trim() || textOnly,
  };
}

/**
 * Normalizes known sales rep names/slugs into canonical `{ repSlug, repName, meachatLabel }`.
 */
export function normalizeRepIdentity(rawRep?: string): {
  repSlug: string;
  repName: string;
  meachatLabel: string;
} {
  const trimmed = String(rawRep || '').trim().replace(/\s+/g, ' ');
  const lower = trimmed.toLowerCase();
  const compact = trimmed.replace(/[أإآ]/g, 'ا').replace(/\s+/g, '');

  if (lower === 'busultan' || lower === 'abosultan' || lower === 'abu-sultan' || compact.includes('ابوسلطان')) {
    return { repSlug: 'busultan', repName: 'أبوسلطان', meachatLabel: 'rep-abosultan' };
  }
  if (lower === 'omar' || compact === 'عمر' || compact.startsWith('عمر')) {
    return { repSlug: 'omar', repName: 'عمر', meachatLabel: 'rep-omar' };
  }
  if (lower === 'mohammed' || lower === 'mohammad' || compact === 'محمد') {
    return { repSlug: 'mohammed', repName: 'محمد', meachatLabel: 'rep-mohammed' };
  }
  if (lower === 'buamer' || lower === 'aboamer' || compact.includes('بوعامر') || compact.includes('ابوعامر')) {
    return { repSlug: 'buamer', repName: 'بوعامر', meachatLabel: 'rep-buamer' };
  }
  if (lower === 'aljabri' || compact.includes('الجابري') || compact.includes('جابري')) {
    return { repSlug: 'aljabri', repName: 'الجابري', meachatLabel: 'rep-aljabri' };
  }
  if (lower === 'bumohamed' || compact.includes('بومحمد') || compact.includes('ابومحمد')) {
    return { repSlug: 'bumohamed', repName: 'بومحمد', meachatLabel: 'rep-bumohamed' };
  }

  const fallbackSlug =
    trimmed
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '') ||
    `rep-${Math.abs(hashSimple(trimmed)).toString(36)}`;
  return {
    repSlug: fallbackSlug,
    repName: trimmed || 'غير محدد',
    meachatLabel: `rep-${fallbackSlug}`,
  };
}

function hashSimple(str: string): number {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = (h * 31 + str.charCodeAt(i)) | 0;
  }
  return h;
}

const DISTRICT_ALIASES: Record<string, string> = {
  'الخبر الشماليه': 'الخبر الشمالية',
  'الخبر الشمالية': 'الخبر الشمالية',
  'البندريه': 'البندرية',
  'البندرية': 'البندرية',
  'الشعله': 'الشعلة',
  'الشعلة': 'الشعلة',
  'طيبه': 'طيبة',
  'طيبة': 'طيبة',
  'بدر': 'حي بدر',
  'حي بدر': 'حي بدر',
  'الراكه': 'الراكة',
  'الراكة': 'الراكة',
  'الخبر راكه': 'الراكة',
  'الخبر الراكه': 'الراكة',
  'الخبر الراكة': 'الراكة',
  'الراكه الجنوبيه': 'الراكة الجنوبية',
  'الراكه الجنوبية': 'الراكة الجنوبية',
  'الراكة الجنوبية': 'الراكة الجنوبية',
  'الحزام': 'الحزام الذهبي',
  'الحزام الذهبي': 'الحزام الذهبي',
  'الضاحيه': 'الضاحية',
  'الضاحية': 'الضاحية',
  'الثقبه': 'الثقبة',
  'الثقبة': 'الثقبة',
  'الثقبة جملة': 'الثقبة',
  'الثقبه جمله': 'الثقبة',
  'الفرسان درايف ثرو': 'الفرسان',
  'الفرسان': 'الفرسان',
  'العقربيه': 'العقربية',
  'العقربية': 'العقربية',
  'العزيزيه': 'العزيزية',
  'العزيزية': 'العزيزية',
  'الفيصليه': 'الفيصلية',
  'الفيصلية': 'الفيصلية',
  'النهضه': 'النهضة',
  'النهضة': 'النهضة',
  'العليا': 'العليا',
  'الخبر': 'الخبر',
  'الخبر الامير تركي': 'الخبر (الأمير تركي)',
  'سيهات': 'سيهات',
  'القطيف': 'القطيف',
  'الجسر': 'الجسر',
  'الخزامى': 'الخزامى',
  'شرفات بارك': 'شرفات بارك',
  'عبدالله فؤاد': 'عبدالله فؤاد',
};

export function normalizeDistrict(raw?: string): string {
  const cleaned = String(raw || '').trim().replace(/\s+/g, ' ');
  if (!cleaned) return 'غير محدد';
  const exact = DISTRICT_ALIASES[cleaned];
  if (exact) return exact;
  const normalized = cleaned.replace(/[أإآ]/g, 'ا');
  return DISTRICT_ALIASES[normalized] || cleaned;
}

/**
 * Parses Arabic Google Form timestamps like `"7:41:13 م 2026/09/27"` or ISO strings
 * into sortable Riyadh local datetime `"YYYY-MM-DD HH:MM:SS"`.
 */
export function parseVisitTimestamp(raw?: string): string {
  const str = toEnglishDigits(String(raw || '')).trim();
  if (!str) return getRiyadhNowString();

  // ISO format YYYY-MM-DD...
  const isoMatch = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s](\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (isoMatch) {
    const [, y, m, d, hh = '12', mm = '00', ss = '00'] = isoMatch;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')} ${hh.padStart(2, '0')}:${mm}:${ss}`;
  }

  // Arabic Google Forms format: "7:41:13 م 2026/09/27" or "2026/09/27 7:41:13 م"
  const dateMatch = str.match(/(\d{4})[/-](\d{1,2})[/-](\d{1,2})/) || str.match(/(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
  const timeMatch = str.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(ص|م|AM|PM)?/i);

  if (dateMatch) {
    let year: string;
    let month: string;
    let day: string;
    if (dateMatch[1].length === 4) {
      [, year, month, day] = dateMatch;
    } else {
      // MM/DD/YYYY or DD/MM/YYYY — if first > 12 it's DD/MM/YYYY
      const p1 = Number(dateMatch[1]);
      const p2 = Number(dateMatch[2]);
      year = dateMatch[3];
      if (p1 > 12) {
        day = String(p1);
        month = String(p2);
      } else {
        month = String(p1);
        day = String(p2);
      }
    }

    let hour = 12;
    let min = '00';
    let sec = '00';
    if (timeMatch) {
      hour = Number(timeMatch[1]);
      min = timeMatch[2].padStart(2, '0');
      sec = (timeMatch[3] || '00').padStart(2, '0');
      const meridiem = (timeMatch[4] || '').toUpperCase();
      if ((meridiem === 'م' || meridiem === 'PM') && hour < 12) hour += 12;
      if ((meridiem === 'ص' || meridiem === 'AM') && hour === 12) hour = 0;
    }

    return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')} ${String(hour).padStart(2, '0')}:${min}:${sec}`;
  }

  return getRiyadhNowString();
}

export function getRiyadhNowString(): string {
  const now = new Date(Date.now() + 3 * 60 * 60 * 1000);
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  const hh = String(now.getUTCHours()).padStart(2, '0');
  const mm = String(now.getUTCMinutes()).padStart(2, '0');
  const ss = String(now.getUTCSeconds()).padStart(2, '0');
  return `${y}-${m}-${d} ${hh}:${mm}:${ss}`;
}

export function getRiyadhTodayDate(): string {
  return getRiyadhNowString().slice(0, 10);
}

export function inferStageFromNotes(notes?: string, explicitStage?: string): VisitStage {
  if (explicitStage && VALID_STAGES.includes(explicitStage as VisitStage)) {
    return explicitStage as VisitStage;
  }
  const n = String(notes || '').trim();
  if (!n) return 'first_visit';
  if (/تم\s*(عمل\s*)?(الطلب|الطلبي|تعميد|الشراء|الفاتور)/i.test(n)) return 'ordered';
  if (/تسعير|عرض\s*سعر|اسعار|أسعار|سعر/i.test(n)) return 'quoted';
  if (/عين[ةه]|عينات|نموذج/i.test(n)) return 'samples';
  if (/امتنع|لا\s*يرغب|رافض|مكتفي|عنده\s*مورد|ما\s*يبي/i.test(n)) return 'declined';
  if (/يبي|يبغى|يبون|مهتم|محتاج|مطلوب|بوكس|بكس|اكواب|أكواب|اكياس|أكياس/i.test(n)) return 'interested';
  return 'first_visit';
}

export function inferProductFromNotes(notes?: string): string {
  const n = String(notes || '').trim();
  if (!n) return '';
  const hits: string[] = [];
  if (/بوكس|بكس/i.test(n)) hits.push('بوكسات');
  if (/اكواب|أكواب|كوب|كاسات/i.test(n)) hits.push('أكواب');
  if (/اكياس|أكياس|كيس/i.test(n)) hits.push('أكياس');
  if (/علب|حلى|كيك|فطاير/i.test(n)) hits.push('علب طعام/حلى');
  if (/ورق\s*لف|ساندوتش/i.test(n)) hits.push('ورق لف');
  if (/قهو[ةه]|v60|فلتر/i.test(n)) hits.push('مستلزمات قهوة');
  if (/ستيكر|ملصق|طباع/i.test(n)) hits.push('طباعة شعار');
  return hits.join('، ');
}

export async function buildVisitSourceHash(
  rawTimestamp: string,
  repSlug: string,
  shopName: string,
  district: string
): Promise<string> {
  const key = `${rawTimestamp.trim()}|${repSlug.trim().toLowerCase()}|${shopName.trim().toLowerCase()}|${district.trim().toLowerCase()}`;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key));
  const hex = Array.from(new Uint8Array(digest))
    .slice(0, 12)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `GFORM-${hex}`;
}

export function parseCsvRecords(text: string): Record<string, string>[] {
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
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    if (!r.some((cell) => (cell || '').trim().length > 0)) continue;
    const obj: Record<string, string> = {};
    for (let j = 0; j < headers.length; j++) {
      if (headers[j]) obj[headers[j]] = (r[j] || '').trim();
    }
    records.push(obj);
  }
  return records;
}

export interface IncomingVisitInput {
  timestamp?: string;
  visitedAt?: string;
  rep?: string;
  repSlug?: string;
  shopName?: string;
  contactName?: string;
  district?: string;
  phone?: string;
  notes?: string;
  stage?: string;
  requestedProduct?: string;
  orderValue?: number | string | null;
  nextFollowupAt?: string;
  lat?: number | null;
  lng?: number | null;
  source?: string;
  assignedBy?: string;
}

export function mapCsvRecordToVisitInput(rec: Record<string, string>): IncomingVisitInput | null {
  const shopName = (
    rec['اسم الكوفي'] ||
    rec['اسم المحل'] ||
    rec['الكوفي'] ||
    rec['shop_name'] ||
    rec['name'] ||
    ''
  ).trim();
  const rep = (rec['المندوب'] || rec['اسم المندوب'] || rec['rep'] || rec['rep_name'] || '').trim();
  if (!shopName && !rep) return null;

  return {
    timestamp: rec['طابع زمني'] || rec['التاريخ'] || rec['Timestamp'] || rec['visited_at'] || '',
    rep,
    shopName: shopName || 'زيارة غير مسماة',
    district: rec['الحي'] || rec['المنطقة'] || rec['district'] || '',
    phone: rec['رقم الجوال'] || rec['الجوال'] || rec['phone'] || '',
    notes: rec['ملاحظات'] || rec['notes'] || '',
    stage: rec['المرحلة'] || rec['stage'] || '',
    requestedProduct: rec['المنتج المطلوب'] || rec['requested_product'] || '',
    orderValue: rec['قيمة الطلبية'] || rec['order_value'] || null,
    nextFollowupAt: rec['تاريخ المتابعة'] || rec['next_followup_at'] || '',
    source: 'google_form',
  };
}

export async function upsertVisitsBatch(
  db: D1Database,
  inputs: IncomingVisitInput[]
): Promise<{ imported: number; skipped: number }> {
  let imported = 0;
  let skipped = 0;
  const CHUNK = 40;

  for (let i = 0; i < inputs.length; i += CHUNK) {
    const slice = inputs.slice(i, i + CHUNK);
    const stmts = [];

    for (const item of slice) {
      const shopName = String(item.shopName || '').trim();
      if (!shopName) {
        skipped++;
        continue;
      }

      const repInfo = normalizeRepIdentity(item.repSlug || item.rep || '');
      const rawTs = String(item.timestamp || item.visitedAt || '').trim();
      const visitedAt = parseVisitTimestamp(rawTs);
      const rawDistrict = String(item.district || '').trim();
      const district = normalizeDistrict(rawDistrict);
      const { phone, contactName } = extractPhoneAndContact(item.phone, item.contactName || '');
      const notes = String(item.notes || '').trim();
      const stage = inferStageFromNotes(`${notes} ${String(item.phone || '')}`, item.stage);
      const requestedProduct = String(item.requestedProduct || '').trim() || inferProductFromNotes(notes);
      const numOrder =
        item.orderValue !== null && item.orderValue !== undefined && String(item.orderValue).trim() !== ''
          ? Number(toEnglishDigits(String(item.orderValue)).replace(/[^0-9.]/g, ''))
          : null;
      const orderValue = numOrder !== null && Number.isFinite(numOrder) && numOrder > 0 ? Math.round(numOrder * 100) / 100 : null;
      const sourceHash = await buildVisitSourceHash(rawTs || visitedAt, repInfo.repSlug, shopName, district);
      const id = sourceHash;

      stmts.push(
        db
          .prepare(
            `INSERT INTO rep_visits (
              id, source_hash, source, visited_at, raw_timestamp,
              rep_slug, rep_name, shop_name, contact_name,
              district, raw_district, phone, notes,
              stage, requested_product, order_value, next_followup_at,
              lat, lng, meachat_label, assigned_by, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
            ON CONFLICT(source_hash) DO UPDATE SET
              rep_name = excluded.rep_name,
              district = excluded.district,
              phone = CASE WHEN rep_visits.phone = '' THEN excluded.phone ELSE rep_visits.phone END,
              contact_name = CASE WHEN rep_visits.contact_name = '' THEN excluded.contact_name ELSE rep_visits.contact_name END,
              notes = CASE WHEN rep_visits.notes = '' THEN excluded.notes ELSE rep_visits.notes END,
              requested_product = CASE WHEN rep_visits.requested_product = '' THEN excluded.requested_product ELSE rep_visits.requested_product END,
              updated_at = datetime('now')`
          )
          .bind(
            id,
            sourceHash,
            item.source || 'google_form',
            visitedAt,
            rawTs,
            repInfo.repSlug,
            repInfo.repName,
            shopName,
            contactName,
            district,
            rawDistrict,
            phone,
            notes,
            stage,
            requestedProduct,
            orderValue,
            String(item.nextFollowupAt || '').trim(),
            typeof item.lat === 'number' && Number.isFinite(item.lat) ? item.lat : null,
            typeof item.lng === 'number' && Number.isFinite(item.lng) ? item.lng : null,
            repInfo.meachatLabel,
            String(item.assignedBy || '').trim()
          )
      );
      imported++;
    }

    if (stmts.length > 0) {
      await db.batch(stmts);
    }
  }

  return { imported, skipped };
}

export function computePeriodCutoff(period: string): string | null {
  const nowMs = Date.now() + 3 * 60 * 60 * 1000;
  const now = new Date(nowMs);
  const pad = (n: number) => String(n).padStart(2, '0');
  const fmtDate = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;

  if (period === 'today') {
    return `${fmtDate(now)} 00:00:00`;
  }
  if (period === '7d') {
    const past = new Date(nowMs - 6 * 24 * 60 * 60 * 1000);
    return `${fmtDate(past)} 00:00:00`;
  }
  if (period === 'month' || period === '30d') {
    if (period === 'month') {
      return `${now.getUTCFullYear()}-${pad(now.getUTCMonth() + 1)}-01 00:00:00`;
    }
    const past = new Date(nowMs - 29 * 24 * 60 * 60 * 1000);
    return `${fmtDate(past)} 00:00:00`;
  }
  return null;
}

export interface RepScorecardItem {
  repSlug: string;
  repName: string;
  meachatLabel: string;
  totalVisits: number;
  activeDays: number;
  dailyAvg: number;
  withPhone: number;
  phoneRate: number;
  samplesCount: number;
  quotedCount: number;
  quoteRate: number;
  orderedCount: number;
  closeRate: number;
  declinedCount: number;
  assignedCount: number;
  totalOrderValue: number;
  score: number;
}

export interface DistrictHeatmapItem {
  district: string;
  totalVisits: number;
  withPhone: number;
  phoneRate: number;
  orderedCount: number;
  reps: string[];
}

export interface DuplicateShopAlert {
  shopName: string;
  district: string;
  count: number;
  reps: string[];
  latestVisit: string;
  ids: string[];
}

export function computeCrmAnalytics(rows: RepVisitRow[]) {
  const byRep = new Map<
    string,
    {
      repSlug: string;
      repName: string;
      meachatLabel: string;
      days: Set<string>;
      totalVisits: number;
      withPhone: number;
      samplesCount: number;
      quotedCount: number;
      orderedCount: number;
      declinedCount: number;
      assignedCount: number;
      totalOrderValue: number;
    }
  >();

  const byDistrict = new Map<
    string,
    { district: string; totalVisits: number; withPhone: number; orderedCount: number; reps: Set<string> }
  >();

  const byShopKey = new Map<
    string,
    { shopName: string; district: string; count: number; reps: Set<string>; latestVisit: string; ids: string[] }
  >();

  let totalWithPhone = 0;
  let totalQuotedOrSamples = 0;
  let totalOrdered = 0;
  let totalOrderValue = 0;
  let totalAssigned = 0;
  let dueFollowups = 0;
  const todayStr = getRiyadhTodayDate();

  for (const r of rows) {
    const isCompletedVisit = r.stage !== 'assigned';
    if (r.stage === 'assigned') totalAssigned++;
    if (r.phone) totalWithPhone++;
    if (r.stage === 'quoted' || r.stage === 'samples') totalQuotedOrSamples++;
    if (r.stage === 'ordered') {
      totalOrdered++;
      if (r.order_value && r.order_value > 0) totalOrderValue += Number(r.order_value);
    }
    if (r.next_followup_at && r.next_followup_at <= todayStr && r.stage !== 'ordered' && r.stage !== 'declined') {
      dueFollowups++;
    }

    // Per-rep aggregation
    let repEntry = byRep.get(r.rep_slug);
    if (!repEntry) {
      repEntry = {
        repSlug: r.rep_slug,
        repName: r.rep_name,
        meachatLabel: r.meachat_label || `rep-${r.rep_slug}`,
        days: new Set(),
        totalVisits: 0,
        withPhone: 0,
        samplesCount: 0,
        quotedCount: 0,
        orderedCount: 0,
        declinedCount: 0,
        assignedCount: 0,
        totalOrderValue: 0,
      };
      byRep.set(r.rep_slug, repEntry);
    }
    if (isCompletedVisit) {
      repEntry.totalVisits++;
      if (r.visited_at) repEntry.days.add(r.visited_at.slice(0, 10));
    } else {
      repEntry.assignedCount++;
    }
    if (r.phone) repEntry.withPhone++;
    if (r.stage === 'samples') repEntry.samplesCount++;
    if (r.stage === 'quoted') repEntry.quotedCount++;
    if (r.stage === 'ordered') {
      repEntry.orderedCount++;
      if (r.order_value && r.order_value > 0) repEntry.totalOrderValue += Number(r.order_value);
    }
    if (r.stage === 'declined') repEntry.declinedCount++;

    // District heatmap
    if (isCompletedVisit) {
      const distName = r.district || 'غير محدد';
      let distEntry = byDistrict.get(distName);
      if (!distEntry) {
        distEntry = { district: distName, totalVisits: 0, withPhone: 0, orderedCount: 0, reps: new Set() };
        byDistrict.set(distName, distEntry);
      }
      distEntry.totalVisits++;
      if (r.phone) distEntry.withPhone++;
      if (r.stage === 'ordered') distEntry.orderedCount++;
      distEntry.reps.add(r.rep_name);

      // Duplicate shop detection
      const cleanShop = r.shop_name
        .trim()
        .toLowerCase()
        .replace(/\s*\([^)]*\)\s*/g, '')
        .replace(/كوفي|كافيه|cafe|coffee/gi, '')
        .replace(/\s+/g, ' ')
        .trim();
      if (cleanShop.length >= 2) {
        const shopKey = `${cleanShop}::${distName}`;
        let dup = byShopKey.get(shopKey);
        if (!dup) {
          dup = {
            shopName: r.shop_name,
            district: distName,
            count: 0,
            reps: new Set(),
            latestVisit: r.visited_at,
            ids: [],
          };
          byShopKey.set(shopKey, dup);
        }
        dup.count++;
        dup.reps.add(r.rep_name);
        dup.ids.push(r.id);
        if (r.visited_at > dup.latestVisit) dup.latestVisit = r.visited_at;
      }
    }
  }

  const scorecard: RepScorecardItem[] = Array.from(byRep.values())
    .map((item) => {
      const visits = item.totalVisits;
      const activeDays = Math.max(1, item.days.size);
      const dailyAvg = visits > 0 ? Math.round((visits / activeDays) * 10) / 10 : 0;
      const phoneRate = visits > 0 ? Math.round((item.withPhone / visits) * 100) : 0;
      const quoteRate = visits > 0 ? Math.round(((item.quotedCount + item.samplesCount) / visits) * 100) : 0;
      const closeRate = visits > 0 ? Math.round((item.orderedCount / visits) * 100) : 0;

      // Balanced 0-100 score:
      // 35 pts activity (daily avg vs 8/day benchmark), 30 pts phone capture %,
      // 20 pts pipeline (quotes+samples+interested), 15 pts closed orders
      const activityPts = Math.min(35, Math.round((dailyAvg / 8) * 35));
      const phonePts = Math.min(30, Math.round((phoneRate / 60) * 30));
      const pipelinePts = Math.min(20, Math.round((quoteRate / 25) * 20));
      const closePts = Math.min(15, Math.round((closeRate / 10) * 15));
      const score = visits === 0 ? 0 : Math.min(100, activityPts + phonePts + pipelinePts + closePts);

      return {
        repSlug: item.repSlug,
        repName: item.repName,
        meachatLabel: item.meachatLabel,
        totalVisits: visits,
        activeDays: item.days.size,
        dailyAvg,
        withPhone: item.withPhone,
        phoneRate,
        samplesCount: item.samplesCount,
        quotedCount: item.quotedCount,
        quoteRate,
        orderedCount: item.orderedCount,
        closeRate,
        declinedCount: item.declinedCount,
        assignedCount: item.assignedCount,
        totalOrderValue: Math.round(item.totalOrderValue * 100) / 100,
        score,
      };
    })
    .sort((a, b) => b.score - a.score || b.totalVisits - a.totalVisits);

  const districtHeatmap: DistrictHeatmapItem[] = Array.from(byDistrict.values())
    .map((d) => ({
      district: d.district,
      totalVisits: d.totalVisits,
      withPhone: d.withPhone,
      phoneRate: d.totalVisits > 0 ? Math.round((d.withPhone / d.totalVisits) * 100) : 0,
      orderedCount: d.orderedCount,
      reps: Array.from(d.reps),
    }))
    .sort((a, b) => b.totalVisits - a.totalVisits);

  const duplicates: DuplicateShopAlert[] = Array.from(byShopKey.values())
    .filter((d) => d.count > 1)
    .map((d) => ({
      shopName: d.shopName,
      district: d.district,
      count: d.count,
      reps: Array.from(d.reps),
      latestVisit: d.latestVisit,
      ids: d.ids,
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 30);

  const completedCount = rows.filter((r) => r.stage !== 'assigned').length;

  return {
    summary: {
      totalVisits: completedCount,
      assignedTasks: totalAssigned,
      withPhone: totalWithPhone,
      phoneRate: completedCount > 0 ? Math.round((totalWithPhone / completedCount) * 100) : 0,
      quotedOrSamples: totalQuotedOrSamples,
      orderedCount: totalOrdered,
      closeRate: completedCount > 0 ? Math.round((totalOrdered / completedCount) * 100) : 0,
      totalOrderValue: Math.round(totalOrderValue * 100) / 100,
      dueFollowups,
      duplicateShopsCount: duplicates.length,
    },
    scorecard,
    districtHeatmap,
    duplicates,
  };
}

// ==========================================
// Signed HMAC Session Cookie for Mobile Reps (/rep/)
// ==========================================
const REP_COOKIE_NAME = 'ss_rep_session';
const REP_SESSION_TTL_SEC = 14 * 24 * 60 * 60; // 14 days

function getRepSessionSecret(env: AdminEnv): string {
  return (
    (env.REP_SESSION_SECRET || '').trim() ||
    (env.SYNC_WEBHOOK_SECRET || '').trim() ||
    (env.ADMIN_API_SECRET || '').trim() ||
    'silvsquare-local-rep-dev-key'
  );
}

async function hmacSign(secret: string, data: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(data));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function createRepSessionCookie(
  repSlug: string,
  env: AdminEnv,
  isHttps: boolean
): Promise<string> {
  const exp = Math.floor(Date.now() / 1000) + REP_SESSION_TTL_SEC;
  const payload = `${repSlug}|${exp}`;
  const sig = await hmacSign(getRepSessionSecret(env), payload);
  const token = `${payload}|${sig}`;
  const parts = [
    `${REP_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${REP_SESSION_TTL_SEC}`,
  ];
  if (isHttps) parts.push('Secure');
  return parts.join('; ');
}

export function clearRepSessionCookie(isHttps: boolean): string {
  const parts = [`${REP_COOKIE_NAME}=`, 'Path=/', 'HttpOnly', 'SameSite=Lax', 'Max-Age=0'];
  if (isHttps) parts.push('Secure');
  return parts.join('; ');
}

export async function verifyRepSession(
  request: Request,
  env: AdminEnv
): Promise<{ ok: boolean; repSlug: string | null }> {
  const cookie = request.headers.get('Cookie') || '';
  const match = cookie.match(new RegExp(`(?:^|;\\s*)${REP_COOKIE_NAME}=([^;]+)`));
  if (!match) return { ok: false, repSlug: null };

  let raw = '';
  try {
    raw = decodeURIComponent(match[1].trim());
  } catch {
    return { ok: false, repSlug: null };
  }

  const parts = raw.split('|');
  if (parts.length !== 3) return { ok: false, repSlug: null };
  const [repSlug, expStr, providedSig] = parts;
  const exp = Number(expStr);
  if (!repSlug || !Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) {
    return { ok: false, repSlug: null };
  }

  const expectedSig = await hmacSign(getRepSessionSecret(env), `${repSlug}|${expStr}`);
  if (!(await timingSafeEqual(providedSig, expectedSig))) {
    return { ok: false, repSlug: null };
  }

  return { ok: true, repSlug };
}

/**
 * Resolves a rep's expected mobile PIN: explicit `mobile_pin` from D1 if set,
 * otherwise defaults to the last 4 digits of their phone number.
 */
export function resolveExpectedRepPin(mobilePin?: string, phone?: string): string {
  const explicit = toEnglishDigits(String(mobilePin || '')).replace(/\D/g, '').trim();
  if (explicit.length >= 4) return explicit;
  const digits = toEnglishDigits(String(phone || '')).replace(/\D/g, '');
  if (digits.length >= 4) return digits.slice(-4);
  return '1234';
}
