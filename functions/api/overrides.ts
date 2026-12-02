import { ensureD1Schema, getDb, safeJsonParse, type PagesContext } from '../_lib/d1';

interface OverrideRow {
  id: string;
  base_price: number | null;
  printable: number;
  coupon_excluded: number;
  active: number;
  main_image: string;
  additional_images: string;
}

/**
 * Public lightweight live-overlay endpoint backed by D1.
 * Returns ONLY products that have a price, disabled printing, coupon exclusion, or hidden status
 * so edits in /admin/ go live on the storefront within seconds without rebuilding 2,763 static pages.
 */
export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { env } = context;
  const db = getDb(env);

  if (!db) {
    return new Response(
      JSON.stringify({ ok: true, source: 'static', products: {}, settings: {} }),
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
        `SELECT id, base_price, printable, coupon_excluded, active, main_image, additional_images
         FROM products
         WHERE base_price IS NOT NULL
            OR printable = 0
            OR coupon_excluded = 1
            OR active = 0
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
      { p?: number | null; pr?: boolean; ex?: boolean; h?: boolean; img?: string; imgs?: string[] }
    > = {};
    for (const row of prodRes.results || []) {
      const entry: {
        p?: number | null;
        pr?: boolean;
        ex?: boolean;
        h?: boolean;
        img?: string;
        imgs?: string[];
      } = {};
      if (row.base_price !== null && row.base_price !== undefined && Number(row.base_price) > 0) {
        entry.p = Number(row.base_price);
      }
      if (row.printable === 0) entry.pr = false;
      if (row.coupon_excluded === 1) entry.ex = true;
      if (row.active === 0) entry.h = true;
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
      JSON.stringify({ ok: true, source: 'd1', products, settings }),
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
      JSON.stringify({ ok: true, source: 'fallback', products: {}, settings: {} }),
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
