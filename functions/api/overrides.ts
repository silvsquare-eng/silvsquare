import { ensureD1Schema, getDb, safeJsonParse, type PagesContext } from '../_lib/d1';

interface OverrideRow {
  id: string;
  catalog_group: number;
  catalog_override: number;
  name: string;
  name_en: string;
  category: string;
  category_en: string;
  description: string;
  description_en: string;
  base_price: number | null;
  printable: number;
  coupon_excluded: number;
  active: number;
  main_image: string;
  additional_images: string;
}

/**
 * Public lightweight live-overlay endpoint backed by D1.
 * Surfaces live price, printing, publish/unpublish, R2 images, and catalog transfers
 * within seconds without rebuilding static Astro pages.
 */
export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { env } = context;
  const db = getDb(env);

  if (!db) {
    return new Response(
      JSON.stringify({ ok: true, source: 'static', products: {}, moved: [], settings: {} }),
      {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'public, max-age=30, s-maxage=30',
          'X-Robots-Tag': 'noindex, nofollow',
        },
      }
    );
  }

  try {
    await ensureD1Schema(db);
    const [prodRes, settingsRes] = await Promise.all([
      db.prepare(
        `SELECT id, catalog_group, catalog_override, name, name_en, category, category_en,
                description, description_en, base_price, printable, coupon_excluded, active,
                main_image, additional_images
         FROM products
         WHERE base_price IS NOT NULL
            OR printable = 0
            OR coupon_excluded = 1
            OR active = 0
            OR catalog_override = 1
            OR main_image LIKE 'https://r2.silvsquare.com/%'
            OR main_image LIKE '%/api/media/%'`
      ).all<OverrideRow>(),
      db.prepare(
        `SELECT key, value FROM settings
         WHERE key IN ('catalog.show_catalog2_nav', 'catalog.catalog2_label_ar', 'catalog.catalog2_label_en')`
      ).all<{ key: string; value: string }>(),
    ]);

    const products: Record<
      string,
      { p?: number | null; pr?: boolean; ex?: boolean; h?: boolean; cg?: number; img?: string; imgs?: string[] }
    > = {};
    const moved: {
      id: string;
      cg: number;
      name: string;
      name_en?: string;
      category: string;
      category_en?: string;
      description: string;
      description_en?: string;
      main_image: string;
      additional_images: string[];
      price?: number;
      printable?: boolean;
      coupon_excluded?: boolean;
    }[] = [];

    for (const row of prodRes.results || []) {
      const entry: {
        p?: number | null;
        pr?: boolean;
        ex?: boolean;
        h?: boolean;
        cg?: number;
        img?: string;
        imgs?: string[];
      } = {};
      if (row.base_price !== null && row.base_price !== undefined && Number(row.base_price) > 0) {
        entry.p = Number(row.base_price);
      }
      if (row.printable === 0) entry.pr = false;
      if (row.coupon_excluded === 1) entry.ex = true;
      if (row.active === 0) entry.h = true;
      if (row.catalog_override === 1) {
        entry.cg = row.catalog_group === 2 ? 2 : 1;
        if (row.active !== 0) {
          moved.push({
            id: row.id,
            cg: entry.cg,
            name: row.name,
            ...(row.name_en ? { name_en: row.name_en } : {}),
            category: row.category,
            ...(row.category_en ? { category_en: row.category_en } : {}),
            description: row.description,
            ...(row.description_en ? { description_en: row.description_en } : {}),
            main_image: row.main_image,
            additional_images: safeJsonParse<string[]>(row.additional_images, []).slice(0, 3),
            ...(entry.p ? { price: entry.p } : {}),
            ...(entry.pr === false ? { printable: false } : {}),
            ...(entry.ex ? { coupon_excluded: true } : {}),
          });
        }
      }
      if (
        row.main_image &&
        (row.main_image.startsWith('https://r2.silvsquare.com/') || row.main_image.includes('/api/media/'))
      ) {
        entry.img = row.main_image;
        const extras = safeJsonParse<string[]>(row.additional_images, []).filter(Boolean);
        if (extras.length > 0) entry.imgs = extras;
      }
      if (Object.keys(entry).length > 0) {
        products[row.id] = entry;
      }
    }

    const settings: Record<string, string> = {};
    for (const s of settingsRes.results || []) {
      settings[s.key] = s.value;
    }

    return new Response(
      JSON.stringify({ ok: true, source: 'd1', products, moved, settings }),
      {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'public, max-age=15, s-maxage=30',
          'X-Robots-Tag': 'noindex, nofollow',
        },
      }
    );
  } catch {
    return new Response(
      JSON.stringify({ ok: true, source: 'fallback', products: {}, moved: [], settings: {} }),
      {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
          'X-Robots-Tag': 'noindex, nofollow',
        },
      }
    );
  }
}
