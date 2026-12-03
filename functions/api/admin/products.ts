import { ensureD1Schema, getDb, jsonResponse, safeJsonParse, type PagesContext } from '../../_lib/d1';

interface ProductRow {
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
  additional_images: string;
  options_json?: string;
  option_prices_json?: string;
  model_3d: string;
  active: number;
  sort_order: number;
  updated_at: string;
}

function serializeProduct(row: ProductRow) {
  return {
    id: row.id,
    catalog_group: row.catalog_group,
    name: row.name,
    name_en: row.name_en,
    category: row.category,
    category_en: row.category_en,
    description: row.description,
    description_en: row.description_en,
    base_price: row.base_price !== null && row.base_price !== undefined ? Number(row.base_price) : null,
    printable: row.printable !== 0,
    coupon_excluded: row.coupon_excluded === 1,
    main_image: row.main_image,
    additional_images: safeJsonParse<string[]>(row.additional_images, []),
    options: safeJsonParse<Record<string, string[]>>(row.options_json, {}),
    option_prices: safeJsonParse<Record<string, number>>(row.option_prices_json, {}),
    model_3d: row.model_3d || '',
    active: row.active !== 0,
    sort_order: Number(row.sort_order ?? 1),
    updated_at: row.updated_at,
  };
}

function normalizePriceInput(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const num = Number(val);
  if (!Number.isFinite(num) || num <= 0) return null;
  return Math.round(num * 100) / 100;
}

function normalizeOptionPrices(val: unknown): Record<string, number> {
  if (!val || typeof val !== 'object' || Array.isArray(val)) return {};
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
    const key = String(k || '').trim();
    if (!key) continue;
    const price = normalizePriceInput(v);
    if (price !== null) out[key] = price;
  }
  return out;
}

function normalizeSortOrder(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const num = Math.round(Number(val));
  if (!Number.isFinite(num) || num < 1) return null;
  return num;
}

/**
 * One-time idempotent normalization: converts legacy 0-based sort_order (0,1,2...)
 * to 1-based (1,2,3...) so item #1 is always 1 (e.g. فلتر القهوة = 1).
 */
async function ensureOneBasedSortOrder(db: NonNullable<ReturnType<typeof getDb>>) {
  const zeroRow = await db.prepare(`SELECT 1 as has_zero FROM products WHERE sort_order <= 0 LIMIT 1`).first<{ has_zero: number }>();
  if (zeroRow?.has_zero) {
    await db.prepare(`UPDATE products SET sort_order = sort_order + 1 WHERE sort_order >= 0`).run();
  }
}

async function getNextSortOrder(db: NonNullable<ReturnType<typeof getDb>>, catalogGroup: number): Promise<number> {
  const row = await db
    .prepare(`SELECT COALESCE(MAX(sort_order), 0) as max_order FROM products WHERE catalog_group = ?`)
    .bind(catalogGroup)
    .first<{ max_order: number }>();
  return Number(row?.max_order || 0) + 1;
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { env, request } = context;
  const db = getDb(env);
  if (!db) {
    return jsonResponse({ ok: false, error: 'DB_NOT_BOUND', message: 'قاعدة البيانات D1 غير مربوطة.' }, 503);
  }

  try {
    await ensureD1Schema(db);
    await ensureOneBasedSortOrder(db);

    const url = new URL(request.url);
    const q = (url.searchParams.get('q') || '').trim();
    const catalog = url.searchParams.get('catalog') || 'all';
    const category = (url.searchParams.get('category') || '').trim();
    const priceFilter = url.searchParams.get('priceFilter') || 'all';
    const printFilter = url.searchParams.get('printFilter') || 'all';
    const publishFilter = url.searchParams.get('publishFilter') || 'all';
    const page = Math.max(1, Number(url.searchParams.get('page') || 1) || 1);
    const limit = Math.min(200, Math.max(10, Number(url.searchParams.get('limit') || 40) || 40));
    const offset = (page - 1) * limit;

    const where: string[] = [];
    const bindings: unknown[] = [];

    if (publishFilter === 'published') {
      where.push('active = 1');
    } else if (publishFilter === 'unpublished') {
      where.push('active = 0');
    }

    if (catalog === '1' || catalog === '2') {
      where.push('catalog_group = ?');
      bindings.push(Number(catalog));
    }
    if (category && category !== 'all') {
      where.push('category = ?');
      bindings.push(category);
    }
    if (priceFilter === 'priced') {
      where.push('(base_price IS NOT NULL AND base_price > 0) OR (option_prices_json IS NOT NULL AND option_prices_json != "{}" AND option_prices_json != "")');
    } else if (priceFilter === 'unpriced') {
      where.push('(base_price IS NULL OR base_price <= 0) AND (option_prices_json IS NULL OR option_prices_json = "{}" OR option_prices_json = "")');
    }
    if (printFilter === 'printable') {
      where.push('printable = 1');
    } else if (printFilter === 'no_print') {
      where.push('printable = 0');
    } else if (printFilter === 'coupon_excluded') {
      where.push('coupon_excluded = 1');
    }
    if (q) {
      const like = `%${q}%`;
      where.push('(id LIKE ? OR name LIKE ? OR name_en LIKE ? OR category LIKE ?)');
      bindings.push(like, like, like, like);
    }

    const whereClause = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';

    const [countRow, rowsRes, catsRes] = await Promise.all([
      db.prepare(`SELECT COUNT(*) as total FROM products ${whereClause}`).bind(...bindings).first<{ total: number }>(),
      db.prepare(
        `SELECT id, catalog_group, name, name_en, category, category_en, description, description_en,
                base_price, printable, coupon_excluded, main_image, additional_images,
                options_json, option_prices_json, model_3d, active, sort_order, updated_at
         FROM products ${whereClause}
         ORDER BY catalog_group ASC, sort_order ASC, id ASC
         LIMIT ? OFFSET ?`
      )
        .bind(...bindings, limit, offset)
        .all<ProductRow>(),
      db.prepare(
        `SELECT category, COUNT(*) as count FROM products WHERE category != '' GROUP BY category ORDER BY count DESC`
      ).all<{ category: string; count: number }>(),
    ]);

    return jsonResponse({
      ok: true,
      total: Number(countRow?.total || 0),
      page,
      limit,
      items: (rowsRes.results || []).map(serializeProduct),
      categories: catsRes.results || [],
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
    await ensureOneBasedSortOrder(db);

    const body = (await request.json()) as Record<string, unknown>;
    const id = String(body.id || '').trim();
    const name = String(body.name || '').trim();

    if (!id || !name) {
      return jsonResponse({ ok: false, error: 'INVALID_INPUT', message: 'كود المنتج واسمه مطلوبان.' }, 400);
    }

    const catalogGroup = Number(body.catalog_group) === 2 ? 2 : 1;
    const basePrice = normalizePriceInput(body.base_price);
    const printable = body.printable === false ? 0 : 1;
    const couponExcluded = body.coupon_excluded === true ? 1 : 0;
    const active = body.active === false ? 0 : 1;
    const additionalImages = Array.isArray(body.additional_images)
      ? body.additional_images.filter((u): u is string => typeof u === 'string' && u.trim().length > 0)
      : [];
    const optionPrices = normalizeOptionPrices(body.option_prices);
    const explicitSortOrder = normalizeSortOrder(body.sort_order);

    const existing = await db
      .prepare(`SELECT catalog_group, sort_order, sort_order_override FROM products WHERE id = ?`)
      .bind(id)
      .first<{ catalog_group: number; sort_order: number; sort_order_override: number }>();

    const movingCatalog = Boolean(existing && existing.catalog_group !== catalogGroup);
    let finalSortOrder: number;
    let finalSortOverride: number;

    if (explicitSortOrder !== null) {
      finalSortOrder = explicitSortOrder;
      finalSortOverride = 1;
    } else if (!existing || movingCatalog) {
      // New product OR moved from Wholesale -> Main: always append at the END of target catalog!
      finalSortOrder = await getNextSortOrder(db, catalogGroup);
      finalSortOverride = 1;
    } else {
      finalSortOrder = Number(existing.sort_order || 1);
      finalSortOverride = Number(existing.sort_order_override || 0);
    }

    await db.prepare(
      `INSERT INTO products (
        id, catalog_group, catalog_override, name, name_en, category, category_en, description, description_en,
        base_price, printable, coupon_excluded, main_image, additional_images, image_override, option_prices_json,
        model_3d, active, sort_order, sort_order_override, updated_at
      ) VALUES (?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, datetime('now'))
      ON CONFLICT(id) DO UPDATE SET
        catalog_override = CASE WHEN excluded.catalog_group != products.catalog_group THEN 1 ELSE products.catalog_override END,
        catalog_group = excluded.catalog_group,
        name = excluded.name,
        name_en = excluded.name_en,
        category = excluded.category,
        category_en = excluded.category_en,
        description = excluded.description,
        description_en = excluded.description_en,
        base_price = excluded.base_price,
        printable = excluded.printable,
        coupon_excluded = excluded.coupon_excluded,
        image_override = CASE
          WHEN excluded.main_image != products.main_image OR excluded.additional_images != products.additional_images
          THEN 1 ELSE products.image_override
        END,
        main_image = excluded.main_image,
        additional_images = excluded.additional_images,
        option_prices_json = excluded.option_prices_json,
        model_3d = excluded.model_3d,
        active = excluded.active,
        sort_order = excluded.sort_order,
        sort_order_override = excluded.sort_order_override,
        updated_at = datetime('now')`
    )
      .bind(
        id,
        catalogGroup,
        name,
        String(body.name_en || '').trim(),
        String(body.category || '').trim(),
        String(body.category_en || '').trim(),
        String(body.description || '').trim(),
        String(body.description_en || '').trim(),
        basePrice,
        printable,
        couponExcluded,
        String(body.main_image || '').trim(),
        JSON.stringify(additionalImages),
        JSON.stringify(optionPrices),
        String(body.model_3d || '').trim(),
        active,
        finalSortOrder,
        finalSortOverride
      )
      .run();

    const updated = await db.prepare(
      `SELECT id, catalog_group, name, name_en, category, category_en, description, description_en,
              base_price, printable, coupon_excluded, main_image, additional_images,
              options_json, option_prices_json, model_3d, active, sort_order, updated_at
       FROM products WHERE id = ?`
    )
      .bind(id)
      .first<ProductRow>();

    return jsonResponse({
      ok: true,
      item: updated ? serializeProduct(updated) : null,
    });
  } catch (err) {
    return jsonResponse(
      { ok: false, error: 'DB_ERROR', message: err instanceof Error ? err.message : 'Database error' },
      500
    );
  }
}

export async function onRequestPatch(context: PagesContext): Promise<Response> {
  const { env, request } = context;
  const db = getDb(env);
  if (!db) {
    return jsonResponse({ ok: false, error: 'DB_NOT_BOUND', message: 'قاعدة البيانات D1 غير مربوطة.' }, 503);
  }

  try {
    await ensureD1Schema(db);
    await ensureOneBasedSortOrder(db);

    const body = (await request.json()) as {
      id?: string;
      ids?: string[];
      patch?: Record<string, unknown>;
      orders?: { id: string; sort_order: number }[];
    };

    // Fast batch sort-order update (for ↑/↓ swap or multi-row numbering)
    if (Array.isArray(body.orders) && body.orders.length > 0) {
      const validOrders = body.orders
        .map((o) => ({
          id: String(o?.id || '').trim(),
          sort_order: normalizeSortOrder(o?.sort_order),
        }))
        .filter((o): o is { id: string; sort_order: number } => Boolean(o.id) && o.sort_order !== null);

      if (validOrders.length === 0) {
        return jsonResponse({ ok: false, error: 'INVALID_INPUT', message: 'أرقام الترتيب غير صالحة.' }, 400);
      }

      const stmt = `UPDATE products SET sort_order = ?, sort_order_override = 1, updated_at = datetime('now') WHERE id = ?`;
      await db.batch(validOrders.map((o) => db.prepare(stmt).bind(o.sort_order, o.id)));
      return jsonResponse({ ok: true, updatedCount: validOrders.length });
    }

    const targetIds = Array.isArray(body.ids)
      ? body.ids.map((s) => String(s).trim()).filter(Boolean)
      : body.id
        ? [String(body.id).trim()]
        : [];

    if (targetIds.length === 0 || !body.patch || typeof body.patch !== 'object') {
      return jsonResponse({ ok: false, error: 'INVALID_INPUT', message: 'حدد منتجاً واحداً على الأقل للتحديث.' }, 400);
    }

    const sets: string[] = [];
    const values: unknown[] = [];
    const patch = body.patch;

    if ('base_price' in patch) {
      sets.push('base_price = ?');
      values.push(normalizePriceInput(patch.base_price));
    }
    if ('option_prices' in patch) {
      sets.push('option_prices_json = ?');
      values.push(JSON.stringify(normalizeOptionPrices(patch.option_prices)));
    }
    if ('printable' in patch) {
      sets.push('printable = ?');
      values.push(patch.printable ? 1 : 0);
    }
    if ('coupon_excluded' in patch) {
      sets.push('coupon_excluded = ?');
      values.push(patch.coupon_excluded ? 1 : 0);
    }
    if ('category' in patch && typeof patch.category === 'string') {
      sets.push('category = ?');
      values.push(patch.category.trim());
    }
    if ('name' in patch && typeof patch.name === 'string' && patch.name.trim()) {
      sets.push('name = ?');
      values.push(patch.name.trim());
    }
    if ('name_en' in patch && typeof patch.name_en === 'string') {
      sets.push('name_en = ?');
      values.push(patch.name_en.trim());
    }
    if ('description' in patch && typeof patch.description === 'string') {
      sets.push('description = ?');
      values.push(patch.description.trim());
    }
    if ('main_image' in patch && typeof patch.main_image === 'string') {
      sets.push('main_image = ?');
      values.push(patch.main_image.trim());
      sets.push('image_override = 1');
    }
    if ('additional_images' in patch && Array.isArray(patch.additional_images)) {
      const cleanExtras = patch.additional_images.filter(
        (u): u is string => typeof u === 'string' && u.trim().length > 0
      );
      sets.push('additional_images = ?');
      values.push(JSON.stringify(cleanExtras));
      sets.push('image_override = 1');
    }
    if ('active' in patch) {
      sets.push('active = ?');
      values.push(patch.active ? 1 : 0);
    }
    if ('sort_order' in patch) {
      const nextSort = normalizeSortOrder(patch.sort_order);
      if (nextSort !== null) {
        sets.push('sort_order = ?');
        values.push(nextSort);
        sets.push('sort_order_override = 1');
      }
    }

    // When moving catalog_group without an explicit sort_order, append each moved item to the END of destination catalog!
    if ('catalog_group' in patch) {
      const nextGroup = Number(patch.catalog_group) === 2 ? 2 : 1;
      sets.push('catalog_group = ?');
      values.push(nextGroup);
      sets.push('catalog_override = 1');

      if (!('sort_order' in patch)) {
        let nextOrder = await getNextSortOrder(db, nextGroup);
        sets.push(`updated_at = datetime('now')`);
        const sqlWithOrder = `UPDATE products SET ${sets.join(', ')}, sort_order = ?, sort_order_override = 1 WHERE id = ?`;
        const BATCH_SIZE = 50;
        for (let i = 0; i < targetIds.length; i += BATCH_SIZE) {
          const chunk = targetIds.slice(i, i + BATCH_SIZE);
          await db.batch(
            chunk.map((id) => {
              const assigned = nextOrder++;
              return db.prepare(sqlWithOrder).bind(...values, assigned, id);
            })
          );
        }
        return jsonResponse({ ok: true, updatedCount: targetIds.length });
      }
    }

    if (sets.length === 0) {
      return jsonResponse({ ok: false, error: 'NO_CHANGES', message: 'لا توجد حقول للتحديث.' }, 400);
    }

    sets.push(`updated_at = datetime('now')`);
    const sql = `UPDATE products SET ${sets.join(', ')} WHERE id = ?`;

    const BATCH_SIZE = 50;
    for (let i = 0; i < targetIds.length; i += BATCH_SIZE) {
      const chunk = targetIds.slice(i, i + BATCH_SIZE);
      await db.batch(chunk.map((id) => db.prepare(sql).bind(...values, id)));
    }

    return jsonResponse({
      ok: true,
      updatedCount: targetIds.length,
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
      return jsonResponse({ ok: false, error: 'INVALID_INPUT', message: 'كود المنتج مطلوب.' }, 400);
    }

    await db.prepare(`UPDATE products SET active = 0, updated_at = datetime('now') WHERE id = ?`).bind(id).run();
    return jsonResponse({ ok: true, id });
  } catch (err) {
    return jsonResponse(
      { ok: false, error: 'DB_ERROR', message: err instanceof Error ? err.message : 'Database error' },
      500
    );
  }
}
