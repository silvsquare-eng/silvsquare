import { ensureD1Schema, getDb, jsonResponse, type PagesContext } from '../../_lib/d1';

interface SeedProductPayload {
  id: string;
  catalog_group?: number;
  name: string;
  name_en?: string;
  category?: string;
  category_en?: string;
  description?: string;
  description_en?: string;
  base_price?: number | null;
  printable?: boolean;
  coupon_excluded?: boolean;
  main_image?: string;
  additional_images?: string[];
  model_3d?: string;
  sort_order?: number;
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { env, request } = context;
  const db = getDb(env);
  if (!db) {
    return jsonResponse(
      {
        ok: false,
        error: 'DB_NOT_BOUND',
        message: 'قاعدة البيانات D1 غير مربوطة بعد بالمشروع (المتغير DB).',
      },
      503
    );
  }

  try {
    await ensureD1Schema(db);
    const body = (await request.json().catch(() => ({}))) as {
      products?: SeedProductPayload[];
      overwriteExisting?: boolean;
    };

    const list = Array.isArray(body.products) ? body.products : [];
    const overwrite = Boolean(body.overwriteExisting);
    let imported = 0;

    if (list.length > 0) {
      const sql = overwrite
        ? `INSERT INTO products (
            id, catalog_group, name, name_en, category, category_en,
            description, description_en, base_price, printable, coupon_excluded,
            main_image, additional_images, model_3d, active, sort_order, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, datetime('now'))
          ON CONFLICT(id) DO UPDATE SET
            catalog_group = excluded.catalog_group,
            name = excluded.name,
            name_en = excluded.name_en,
            category = excluded.category,
            category_en = excluded.category_en,
            description = excluded.description,
            description_en = excluded.description_en,
            main_image = excluded.main_image,
            additional_images = excluded.additional_images,
            model_3d = excluded.model_3d,
            updated_at = datetime('now')`
        : `INSERT OR IGNORE INTO products (
            id, catalog_group, name, name_en, category, category_en,
            description, description_en, base_price, printable, coupon_excluded,
            main_image, additional_images, model_3d, active, sort_order, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, datetime('now'))`;

      const BATCH_SIZE = 50;
      for (let i = 0; i < list.length; i += BATCH_SIZE) {
        const chunk = list.slice(i, i + BATCH_SIZE).filter((p) => p && typeof p.id === 'string' && p.id.trim());
        if (chunk.length === 0) continue;

        const stmts = chunk.map((p, idx) => {
          const priceVal =
            typeof p.base_price === 'number' && Number.isFinite(p.base_price) && p.base_price > 0
              ? Math.round(p.base_price * 100) / 100
              : null;
          return db.prepare(sql).bind(
            p.id.trim(),
            p.catalog_group === 2 ? 2 : 1,
            (p.name || p.id).trim(),
            (p.name_en || '').trim(),
            (p.category || '').trim(),
            (p.category_en || '').trim(),
            (p.description || '').trim(),
            (p.description_en || '').trim(),
            priceVal,
            p.printable === false ? 0 : 1,
            p.coupon_excluded ? 1 : 0,
            (p.main_image || '').trim(),
            JSON.stringify(Array.isArray(p.additional_images) ? p.additional_images : []),
            (p.model_3d || '').trim(),
            typeof p.sort_order === 'number' ? p.sort_order : i + idx
          );
        });

        await db.batch(stmts);
        imported += chunk.length;
      }
    }

    return jsonResponse({
      ok: true,
      imported,
      message: `تمت تهيئة قاعدة البيانات واستيراد ${imported} منتج بنجاح.`,
    });
  } catch (err) {
    return jsonResponse(
      {
        ok: false,
        error: 'BOOTSTRAP_ERROR',
        message: err instanceof Error ? err.message : 'Bootstrap failed',
      },
      500
    );
  }
}
