import settingsData from '../../src/data/settings.json' with { type: 'json' };
import { ensureD1Schema, safeJsonParse, type D1Database } from '../_lib/d1';

interface Env {
  DB?: D1Database;
  COUPONS_CSV_URL?: string;
}

interface PagesContext {
  request: Request;
  env: Env;
}

interface D1CouponRow {
  code: string;
  type: 'percent' | 'fixed';
  value: number;
  scope: 'all' | 'selected';
  min_order: number | null;
  max_discount: number | null;
  included_products: string;
  included_categories: string;
  excluded_products: string;
  expires_at: string | null;
  active: number;
  label: string;
  note: string;
}

type CouponType = 'percent' | 'fixed';
type CouponScope = 'all' | 'selected';

interface ValidatedCoupon {
  code: string;
  type: CouponType;
  value: number;
  scope?: CouponScope;
  minOrder?: number;
  maxDiscount?: number;
  includedProducts?: string[];
  includedCategories?: string[];
  excludedProducts?: string[];
  label?: string;
  note?: string;
  expiresAt?: string;
}

const ARABIC_DIGITS: Record<string, string> = {
  '٠': '0',
  '١': '1',
  '٢': '2',
  '٣': '3',
  '٤': '4',
  '٥': '5',
  '٦': '6',
  '٧': '7',
  '٨': '8',
  '٩': '9',
  '۰': '0',
  '۱': '1',
  '۲': '2',
  '۳': '3',
  '۴': '4',
  '۵': '5',
  '۶': '6',
  '۷': '7',
  '۸': '8',
  '۹': '9',
};

function normalizeDigits(str: string): string {
  return str.replace(/[٠-٩۰-۹]/g, (ch) => ARABIC_DIGITS[ch] ?? ch);
}

function parseNumber(raw?: string): number | null {
  if (!raw) return null;
  const cleaned = normalizeDigits(raw)
    .replace(/[,،٬%\s]/g, '')
    .replace(/٫/g, '.')
    .replace(/(?:ر\.?\s*س\.?|ريال(?:\s*سعودي)?|sar|sr)/gi, '')
    .trim();
  if (!cleaned || !/^\d+(?:\.\d{1,2})?$/.test(cleaned)) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? Math.round(num * 100) / 100 : null;
}

function parseList(raw?: string): string[] {
  if (!raw || !raw.trim()) return [];
  const trimmed = raw.trim();
  if (['الكل', 'جميع المنتجات', 'كل المنتجات', 'all', '*'].includes(trimmed.toLowerCase())) {
    return [];
  }
  return trimmed
    .split(/[,،|\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function parseScope(raw?: string): CouponScope | undefined {
  if (!raw || !raw.trim()) return undefined;
  const v = raw.trim().toLowerCase();
  if (
    [
      'selected', 'specific', 'products_sheet', 'tagged',
      'المنتجات المحددة', 'منتجات محددة', 'حسب شيت المنتجات', 'محدد', 'مخصص',
    ].includes(v)
  ) {
    return 'selected';
  }
  if (['all', 'كل المنتجات', 'الكل', 'عام', 'جميع المنتجات'].includes(v)) {
    return 'all';
  }
  return undefined;
}

function parseBool(raw?: string, defaultVal = true): boolean {
  if (raw === undefined || raw === null || raw.trim() === '') return defaultVal;
  const v = raw.trim().toLowerCase();
  if (['true', '1', 'yes', 'on', 'active', 'enabled', 'نعم', 'فعال', 'فعّال', 'مفعل', 'مفعّل', 'تشغيل', 'شغال'].includes(v)) {
    return true;
  }
  if (['false', '0', 'no', 'off', 'inactive', 'disabled', 'لا', 'موقف', 'معطل', 'ايقاف', 'إيقاف', 'مغلق'].includes(v)) {
    return false;
  }
  return defaultVal;
}

function parseCouponType(raw?: string): CouponType {
  const v = (raw || '').trim().toLowerCase();
  if (['fixed', 'amount', 'sar', 'sr', 'مبلغ', 'ثابت', 'ريال', 'مبلغ ثابت'].includes(v)) {
    return 'fixed';
  }
  return 'percent';
}

function isExpiredInRiyadh(rawDate?: string): boolean {
  if (!rawDate || !rawDate.trim()) return false;
  const cleaned = normalizeDigits(rawDate.trim()).replace(/\//g, '-');
  const ymd = cleaned.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  let expiryMs: number;
  if (ymd) {
    const [, y, m, d] = ymd;
    const iso = `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}T23:59:59+03:00`;
    expiryMs = Date.parse(iso);
  } else {
    expiryMs = Date.parse(cleaned);
  }
  if (Number.isNaN(expiryMs)) return false;
  return Date.now() > expiryMs;
}

/**
 * Minimal RFC-4180 CSV parser supporting quoted fields, embedded newlines, escaped quotes, and UTF-8 BOM.
 */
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

  const headers = rows[0].map((h) => h.trim().toLowerCase());
  const records: Record<string, string>[] = [];

  for (let r = 1; r < rows.length; r++) {
    const cols = rows[r];
    if (cols.every((c) => !c.trim())) continue;
    const obj: Record<string, string> = {};
    for (let c = 0; c < headers.length; c++) {
      if (headers[c]) {
        obj[headers[c]] = (cols[c] ?? '').trim();
      }
    }
    records.push(obj);
  }
  return records;
}

function pick(row: Record<string, string>, keys: string[]): string {
  for (const key of keys) {
    const val = row[key];
    if (val !== undefined && val !== '') return val;
  }
  return '';
}

function isAllowedSheetUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    return (
      parsed.hostname === 'docs.google.com' ||
      parsed.hostname.endsWith('.googleusercontent.com')
    );
  } catch {
    return false;
  }
}

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'private, no-store, max-age=0',
      'X-Robots-Tag': 'noindex, nofollow, noarchive',
    },
  });
}

async function handleCouponValidation(codeRaw: string, env: Env): Promise<Response> {
  const cleanCode = codeRaw.trim().toUpperCase();
  if (!cleanCode) {
    return jsonResponse({
      valid: false,
      reason: 'EMPTY_CODE',
      message_ar: 'أدخل كود الخصم أولاً.',
      message_en: 'Please enter a coupon code.',
    });
  }
  if (cleanCode.length > 64) {
    return jsonResponse({
      valid: false,
      reason: 'INVALID_CODE',
      message_ar: 'كود الخصم غير صحيح.',
      message_en: 'Invalid coupon code.',
    });
  }

  // 1. Primary source: Cloudflare D1 coupons table (instant, zero external fetch)
  if (env.DB) {
    try {
      await ensureD1Schema(env.DB);
      const row = await env.DB.prepare(
        `SELECT code, type, value, scope, min_order, max_discount,
                included_products, included_categories, excluded_products,
                expires_at, active, label, note
         FROM coupons WHERE code = ?`
      )
        .bind(cleanCode)
        .first<D1CouponRow>();

      if (row) {
        if (row.active !== 1) {
          return jsonResponse({
            valid: false,
            reason: 'INACTIVE',
            message_ar: 'هذا الكوبون موقّف حالياً.',
            message_en: 'This coupon is currently inactive.',
          });
        }
        if (row.expires_at && isExpiredInRiyadh(row.expires_at)) {
          return jsonResponse({
            valid: false,
            reason: 'EXPIRED',
            message_ar: 'انتهت صلاحية هذا الكوبون.',
            message_en: 'This coupon has expired.',
          });
        }

        const includedProducts = safeJsonParse<string[]>(row.included_products, []);
        const includedCategories = safeJsonParse<string[]>(row.included_categories, []);
        const excludedProducts = safeJsonParse<string[]>(row.excluded_products, []);

        const coupon: ValidatedCoupon = {
          code: row.code,
          type: row.type === 'fixed' ? 'fixed' : 'percent',
          value: Number(row.value),
          scope: row.scope === 'selected' ? 'selected' : 'all',
          ...(row.min_order && Number(row.min_order) > 0 ? { minOrder: Number(row.min_order) } : {}),
          ...(row.max_discount && Number(row.max_discount) > 0 ? { maxDiscount: Number(row.max_discount) } : {}),
          ...(includedProducts.length > 0 ? { includedProducts } : {}),
          ...(includedCategories.length > 0 ? { includedCategories } : {}),
          ...(excludedProducts.length > 0 ? { excludedProducts } : {}),
          ...(row.label ? { label: row.label } : {}),
          ...(row.note ? { note: row.note } : {}),
          ...(row.expires_at ? { expiresAt: row.expires_at } : {}),
        };

        return jsonResponse({ valid: true, coupon });
      }

      // If D1 is bound and has coupons (or no fallback sheet URL is configured), return not found
      const configuredSheet = (
        env.COUPONS_CSV_URL ||
        ((settingsData as { coupons?: { csv_url?: string } })?.coupons?.csv_url ?? '')
      ).trim();
      if (!configuredSheet) {
        return jsonResponse({
          valid: false,
          reason: 'INVALID_CODE',
          message_ar: 'كود الخصم غير موجود أو غير صحيح.',
          message_en: 'Coupon code not found.',
        });
      }
    } catch {
      // Fall through to sheet fallback if configured
    }
  }

  const configuredUrl = (
    env.COUPONS_CSV_URL ||
    ((settingsData as { coupons?: { csv_url?: string } })?.coupons?.csv_url ?? '')
  ).trim();

  if (!configuredUrl || !isAllowedSheetUrl(configuredUrl)) {
    return jsonResponse({
      valid: false,
      reason: 'NOT_CONFIGURED',
      message_ar: 'نظام الكوبونات لم يُربط بورقة الشيت بعد.',
      message_en: 'Coupons sheet is not configured yet.',
    });
  }

  let csvText: string;
  try {
    const res = await fetch(configuredUrl, {
      redirect: 'follow',
      signal: AbortSignal.timeout(10000),
      cf: { cacheTtl: 60, cacheEverything: true },
    } as RequestInit);

    if (!res.ok) {
      return jsonResponse(
        {
          valid: false,
          reason: 'UPSTREAM_ERROR',
          message_ar: 'تعذّر التحقق من الكوبون حالياً، جرّب مرة ثانية.',
          message_en: 'Could not verify coupon right now. Please try again.',
        },
        502
      );
    }

    csvText = await res.text();
    const head = csvText.trimStart().toLowerCase();
    if (head.startsWith('<!doctype html') || head.startsWith('<html')) {
      return jsonResponse(
        {
          valid: false,
          reason: 'UPSTREAM_ERROR',
          message_ar: 'رابط ورقة الكوبونات غير منشور بصيغة CSV.',
          message_en: 'Coupons sheet URL is not published as CSV.',
        },
        502
      );
    }
  } catch {
    return jsonResponse(
      {
        valid: false,
        reason: 'UPSTREAM_ERROR',
        message_ar: 'تعذّر الاتصال بخدمة الكوبونات، جرّب لاحقاً.',
        message_en: 'Coupon service temporarily unavailable.',
      },
      502
    );
  }

  const rows = parseCSV(csvText);

  // Collect ALL rows matching this coupon code (supports repeating the same code on multiple rows instead of comma lists)
  const matchedRows: Record<string, string>[] = [];
  for (const row of rows) {
    const rowCode = pick(row, [
      'الكود', 'كود', 'كود الخصم', 'كود_الخصم', 'الكوبون',
      'code', 'coupon', 'coupon_code',
    ])
      .trim()
      .toUpperCase();
    if (!rowCode || rowCode.startsWith('#') || rowCode.startsWith('---')) continue;
    if (rowCode === cleanCode) {
      matchedRows.push(row);
    }
  }

  if (matchedRows.length === 0) {
    return jsonResponse({
      valid: false,
      reason: 'INVALID_CODE',
      message_ar: 'كود الخصم غير موجود أو غير صحيح.',
      message_en: 'Coupon code not found.',
    });
  }

  // Primary row holds main config (first row with a value, or first matched row)
  const primary = matchedRows[0];

  const active = parseBool(
    pick(primary, ['الحالة', 'مفعل', 'مفعّل', 'فعال', 'فعّال', 'active', 'enabled', 'status']),
    true
  );
  if (!active) {
    return jsonResponse({
      valid: false,
      reason: 'INACTIVE',
      message_ar: 'هذا الكوبون موقّف حالياً.',
      message_en: 'This coupon is currently inactive.',
    });
  }

  const expiresAt = pick(primary, [
    'تاريخ الانتهاء', 'تاريخ_الانتهاء', 'الانتهاء', 'ينتهي',
    'expires_at', 'expiry', 'expires',
  ]);
  if (isExpiredInRiyadh(expiresAt)) {
    return jsonResponse({
      valid: false,
      reason: 'EXPIRED',
      message_ar: 'انتهت صلاحية هذا الكوبون.',
      message_en: 'This coupon has expired.',
    });
  }

  const type = parseCouponType(
    pick(primary, ['نوع الخصم', 'نوع_الخصم', 'النوع', 'type', 'discount_type'])
  );
  const value = parseNumber(
    pick(primary, ['قيمة الخصم', 'قيمة_الخصم', 'القيمة', 'الخصم', 'value', 'discount', 'amount'])
  );
  if (value === null || value <= 0 || (type === 'percent' && value > 100)) {
    return jsonResponse({
      valid: false,
      reason: 'INVALID_CODE',
      message_ar: 'إعدادات هذا الكوبون غير مكتملة في الشيت.',
      message_en: 'This coupon is misconfigured.',
    });
  }

  const scope = parseScope(
    pick(primary, ['النطاق', 'نطاق الكوبون', 'نطاق_الكوبون', 'التطبيق على', 'scope'])
  );

  const minOrder =
    parseNumber(pick(primary, ['الحد الأدنى', 'الحد_الأدنى', 'الحد الادنى', 'min_order', 'min', 'minimum'])) ??
    undefined;
  const maxDiscount =
    parseNumber(pick(primary, ['سقف الخصم', 'سقف_الخصم', 'الحد الأقصى', 'الحد_الأقصى', 'الحد الاقصى', 'max_discount', 'max', 'cap'])) ??
    undefined;

  const includedProductsSet = new Set<string>();
  const includedCategoriesSet = new Set<string>();
  const excludedProductsSet = new Set<string>();

  for (const row of matchedRows) {
    for (const p of parseList(
      pick(row, [
        'المنتجات المشمولة', 'المنتجات_المشمولة', 'المنتجات', 'أكواد المنتجات',
        'included_products', 'products', 'skus',
      ])
    )) {
      includedProductsSet.add(p.toUpperCase());
    }
    for (const c of parseList(
      pick(row, [
        'الأقسام المشمولة', 'الأقسام_المشمولة', 'الاقسام المشمولة', 'الأقسام', 'الاقسام',
        'included_categories', 'categories',
      ])
    )) {
      includedCategoriesSet.add(c);
    }
    for (const ex of parseList(
      pick(row, [
        'المنتجات المستثناة', 'المنتجات_المستثناة', 'المستثناة', 'استثناء منتجات',
        'excluded_products', 'exclude_products', 'excluded',
      ])
    )) {
      excludedProductsSet.add(ex.toUpperCase());
    }
  }

  const includedProducts = Array.from(includedProductsSet);
  const includedCategories = Array.from(includedCategoriesSet);
  const excludedProducts = Array.from(excludedProductsSet);

  const label =
    pick(primary, ['اسم الحملة', 'اسم_الحملة', 'العنوان', 'الاسم', 'الوصف', 'label', 'title', 'name']) ||
    undefined;
  const note =
    pick(primary, ['ملاحظات', 'ملاحظة', 'note', 'notes']) || undefined;

  const coupon: ValidatedCoupon = {
    code: cleanCode,
    type,
    value,
    ...(scope ? { scope } : {}),
    ...(minOrder && minOrder > 0 ? { minOrder } : {}),
    ...(maxDiscount && maxDiscount > 0 ? { maxDiscount } : {}),
    ...(includedProducts.length > 0 ? { includedProducts } : {}),
    ...(includedCategories.length > 0 ? { includedCategories } : {}),
    ...(excludedProducts.length > 0 ? { excludedProducts } : {}),
    ...(label ? { label } : {}),
    ...(note ? { note } : {}),
    ...(expiresAt ? { expiresAt } : {}),
  };

  return jsonResponse({
    valid: true,
    coupon,
  });
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  try {
    const body = (await context.request.json()) as { code?: unknown };
    const code = typeof body?.code === 'string' ? body.code : '';
    return handleCouponValidation(code, context.env);
  } catch {
    return jsonResponse(
      {
        valid: false,
        reason: 'BAD_REQUEST',
        message_ar: 'طلب غير صالح.',
        message_en: 'Invalid request payload.',
      },
      400
    );
  }
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const url = new URL(context.request.url);
  const code = url.searchParams.get('code') || '';
  return handleCouponValidation(code, context.env);
}
