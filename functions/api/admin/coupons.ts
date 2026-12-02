import { ensureD1Schema, getDb, jsonResponse, safeJsonParse, type PagesContext } from '../../_lib/d1';

interface CouponRow {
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
  created_at: string;
  updated_at: string;
}

function serializeCoupon(row: CouponRow) {
  return {
    code: row.code,
    type: row.type,
    value: Number(row.value),
    scope: row.scope || 'all',
    minOrder: row.min_order !== null && row.min_order !== undefined ? Number(row.min_order) : null,
    maxDiscount: row.max_discount !== null && row.max_discount !== undefined ? Number(row.max_discount) : null,
    includedProducts: safeJsonParse<string[]>(row.included_products, []),
    includedCategories: safeJsonParse<string[]>(row.included_categories, []),
    excludedProducts: safeJsonParse<string[]>(row.excluded_products, []),
    expiresAt: row.expires_at || '',
    active: row.active === 1,
    label: row.label || '',
    note: row.note || '',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function cleanArray(val: unknown, upper = false): string[] {
  if (!Array.isArray(val)) return [];
  const set = new Set<string>();
  for (const item of val) {
    const s = String(item || '').trim();
    if (s) set.add(upper ? s.toUpperCase() : s);
  }
  return Array.from(set);
}

function optionalPositive(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const n = Number(val);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.round(n * 100) / 100;
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { env } = context;
  const db = getDb(env);
  if (!db) {
    return jsonResponse({ ok: false, error: 'DB_NOT_BOUND', message: 'قاعدة البيانات D1 غير مربوطة.' }, 503);
  }

  try {
    await ensureD1Schema(db);
    const res = await db.prepare(
      `SELECT code, type, value, scope, min_order, max_discount,
              included_products, included_categories, excluded_products,
              expires_at, active, label, note, created_at, updated_at
       FROM coupons
       ORDER BY active DESC, updated_at DESC`
    ).all<CouponRow>();

    return jsonResponse({
      ok: true,
      items: (res.results || []).map(serializeCoupon),
    });
  } catch (err) {
    return jsonResponse(
      { ok: false, error: 'DB_ERROR', message: err instanceof Error ? err.message : 'Database error' },
      500
    );
  }
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { env, request } = context;
  const db = getDb(env);
  if (!db) {
    return jsonResponse({ ok: false, error: 'DB_NOT_BOUND', message: 'قاعدة البيانات D1 غير مربوطة.' }, 503);
  }

  try {
    await ensureD1Schema(db);
    const body = (await request.json()) as Record<string, unknown>;
    const code = String(body.code || '').trim().toUpperCase().replace(/\s+/g, '');
    const type = body.type === 'fixed' ? 'fixed' : 'percent';
    const value = Number(body.value);

    if (!code || code.length > 64) {
      return jsonResponse({ ok: false, error: 'INVALID_CODE', message: 'أدخل كود كوبون صحيح.' }, 400);
    }
    if (!Number.isFinite(value) || value <= 0 || (type === 'percent' && value > 100)) {
      return jsonResponse(
        { ok: false, error: 'INVALID_VALUE', message: 'قيمة الخصم غير صحيحة (النسبة بين 1 و100).' },
        400
      );
    }

    const includedProducts = cleanArray(body.includedProducts, true);
    const includedCategories = cleanArray(body.includedCategories, false);
    const excludedProducts = cleanArray(body.excludedProducts, true);
    const scope =
      body.scope === 'selected' || includedProducts.length > 0 || includedCategories.length > 0
        ? 'selected'
        : 'all';

    const minOrder = optionalPositive(body.minOrder);
    const maxDiscount = optionalPositive(body.maxDiscount);
    const expiresAt = String(body.expiresAt || '').trim() || null;
    const active = body.active === false ? 0 : 1;
    const label = String(body.label || '').trim();
    const note = String(body.note || '').trim();

    await db.prepare(
      `INSERT INTO coupons (
        code, type, value, scope, min_order, max_discount,
        included_products, included_categories, excluded_products,
        expires_at, active, label, note, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
      ON CONFLICT(code) DO UPDATE SET
        type = excluded.type,
        value = excluded.value,
        scope = excluded.scope,
        min_order = excluded.min_order,
        max_discount = excluded.max_discount,
        included_products = excluded.included_products,
        included_categories = excluded.included_categories,
        excluded_products = excluded.excluded_products,
        expires_at = excluded.expires_at,
        active = excluded.active,
        label = excluded.label,
        note = excluded.note,
        updated_at = datetime('now')`
    )
      .bind(
        code,
        type,
        Math.round(value * 100) / 100,
        scope,
        minOrder,
        maxDiscount,
        JSON.stringify(includedProducts),
        JSON.stringify(includedCategories),
        JSON.stringify(excludedProducts),
        expiresAt,
        active,
        label,
        note
      )
      .run();

    const saved = await db.prepare(
      `SELECT code, type, value, scope, min_order, max_discount,
              included_products, included_categories, excluded_products,
              expires_at, active, label, note, created_at, updated_at
       FROM coupons WHERE code = ?`
    )
      .bind(code)
      .first<CouponRow>();

    return jsonResponse({
      ok: true,
      item: saved ? serializeCoupon(saved) : null,
    });
  } catch (err) {
    return jsonResponse(
      { ok: false, error: 'DB_ERROR', message: err instanceof Error ? err.message : 'Database error' },
      500
    );
  }
}

export async function onRequestDelete(context: PagesContext): Promise<Response> {
  const { env, request } = context;
  const db = getDb(env);
  if (!db) {
    return jsonResponse({ ok: false, error: 'DB_NOT_BOUND', message: 'قاعدة البيانات D1 غير مربوطة.' }, 503);
  }

  try {
    await ensureD1Schema(db);
    const url = new URL(request.url);
    const code = (url.searchParams.get('code') || '').trim().toUpperCase();
    if (!code) {
      return jsonResponse({ ok: false, error: 'INVALID_CODE', message: 'كود الكوبون مطلوب.' }, 400);
    }

    await db.prepare(`DELETE FROM coupons WHERE code = ?`).bind(code).run();
    return jsonResponse({ ok: true, code });
  } catch (err) {
    return jsonResponse(
      { ok: false, error: 'DB_ERROR', message: err instanceof Error ? err.message : 'Database error' },
      500
    );
  }
}
