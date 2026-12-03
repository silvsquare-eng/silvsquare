import { ensureD1Schema, getDb, jsonResponse, safeJsonParse, type PagesContext } from '../../_lib/d1';

interface PromotionRow {
  id: string;
  name: string;
  badge_text: string;
  type: 'percent' | 'fixed';
  value: number;
  max_discount: number | null;
  scope: 'all' | 'selected';
  included_products: string;
  included_categories: string;
  excluded_products: string;
  starts_at: string | null;
  ends_at: string | null;
  active: number;
  priority: number;
  stackable_with_coupon: number;
  created_at: string;
  updated_at: string;
}

function serializePromotion(row: PromotionRow) {
  return {
    id: row.id,
    name: row.name,
    badgeText: row.badge_text || '',
    type: row.type === 'fixed' ? 'fixed' : 'percent',
    value: Number(row.value),
    maxDiscount: row.max_discount !== null && row.max_discount !== undefined ? Number(row.max_discount) : null,
    scope: row.scope === 'selected' ? 'selected' : 'all',
    includedProducts: safeJsonParse<string[]>(row.included_products, []),
    includedCategories: safeJsonParse<string[]>(row.included_categories, []),
    excludedProducts: safeJsonParse<string[]>(row.excluded_products, []),
    startsAt: row.starts_at || '',
    endsAt: row.ends_at || '',
    active: row.active === 1,
    priority: Number(row.priority || 10),
    stackableWithCoupon: row.stackable_with_coupon !== 0,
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
    const res = await db
      .prepare(
        `SELECT id, name, badge_text, type, value, max_discount, scope,
                included_products, included_categories, excluded_products,
                starts_at, ends_at, active, priority, stackable_with_coupon,
                created_at, updated_at
         FROM promotions
         ORDER BY active DESC, priority ASC, updated_at DESC`
      )
      .all<PromotionRow>();

    return jsonResponse({
      ok: true,
      items: (res.results || []).map(serializePromotion),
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
    const id = String(body.id || '').trim() || `promo-${crypto.randomUUID().slice(0, 8)}`;
    const name = String(body.name || '').trim();
    const type = body.type === 'fixed' ? 'fixed' : 'percent';
    const value = Number(body.value);

    if (!name) {
      return jsonResponse({ ok: false, error: 'INVALID_NAME', message: 'أدخل اسم العرض.' }, 400);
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

    const maxDiscount = optionalPositive(body.maxDiscount);
    const badgeText = String(body.badgeText || '').trim();
    const startsAt = String(body.startsAt || '').trim() || null;
    const endsAt = String(body.endsAt || '').trim() || null;
    const active = body.active === false ? 0 : 1;
    const priority = Math.max(1, Math.min(999, Math.floor(Number(body.priority) || 10)));
    const stackable = body.stackableWithCoupon === false ? 0 : 1;

    await db
      .prepare(
        `INSERT INTO promotions (
          id, name, badge_text, type, value, max_discount, scope,
          included_products, included_categories, excluded_products,
          starts_at, ends_at, active, priority, stackable_with_coupon, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
        ON CONFLICT(id) DO UPDATE SET
          name = excluded.name,
          badge_text = excluded.badge_text,
          type = excluded.type,
          value = excluded.value,
          max_discount = excluded.max_discount,
          scope = excluded.scope,
          included_products = excluded.included_products,
          included_categories = excluded.included_categories,
          excluded_products = excluded.excluded_products,
          starts_at = excluded.starts_at,
          ends_at = excluded.ends_at,
          active = excluded.active,
          priority = excluded.priority,
          stackable_with_coupon = excluded.stackable_with_coupon,
          updated_at = datetime('now')`
      )
      .bind(
        id,
        name,
        badgeText,
        type,
        Math.round(value * 100) / 100,
        maxDiscount,
        scope,
        JSON.stringify(includedProducts),
        JSON.stringify(includedCategories),
        JSON.stringify(excludedProducts),
        startsAt,
        endsAt,
        active,
        priority,
        stackable
      )
      .run();

    const saved = await db
      .prepare(
        `SELECT id, name, badge_text, type, value, max_discount, scope,
                included_products, included_categories, excluded_products,
                starts_at, ends_at, active, priority, stackable_with_coupon,
                created_at, updated_at
         FROM promotions WHERE id = ?`
      )
      .bind(id)
      .first<PromotionRow>();

    return jsonResponse({
      ok: true,
      item: saved ? serializePromotion(saved) : null,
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
    const id = (url.searchParams.get('id') || '').trim();
    if (!id) {
      return jsonResponse({ ok: false, error: 'INVALID_ID', message: 'معرّف العرض مطلوب.' }, 400);
    }

    await db.prepare(`DELETE FROM promotions WHERE id = ?`).bind(id).run();
    return jsonResponse({ ok: true, id });
  } catch (err) {
    return jsonResponse(
      { ok: false, error: 'DB_ERROR', message: err instanceof Error ? err.message : 'Database error' },
      500
    );
  }
}
