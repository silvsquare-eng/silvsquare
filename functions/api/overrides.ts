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
  option_prices_json?: string;
  printable: number;
  coupon_excluded: number;
  active: number;
  main_image: string;
  additional_images: string;
  image_override?: number;
  sort_order: number;
  sort_order_override?: number;
}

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
  priority: number;
  stackable_with_coupon: number;
}

interface RepRow {
  slug: string;
  name: string;
  phone: string;
  active: number;
  show_in_qr?: number;
  qr_name?: string;
  qr_role?: string;
  qr_order?: number;
}

function isWithinRiyadhWindow(startsAt?: string | null, endsAt?: string | null): boolean {
  const now = Date.now();
  if (startsAt && startsAt.trim()) {
    const s = startsAt.trim();
    const ms = /^\d{4}-\d{2}-\d{2}$/.test(s) ? Date.parse(`${s}T00:00:00+03:00`) : Date.parse(s);
    if (!Number.isNaN(ms) && now < ms) return false;
  }
  if (endsAt && endsAt.trim()) {
    const e = endsAt.trim();
    const ms = /^\d{4}-\d{2}-\d{2}$/.test(e) ? Date.parse(`${e}T23:59:59+03:00`) : Date.parse(e);
    if (!Number.isNaN(ms) && now > ms) return false;
  }
  return true;
}

/**
 * Public lightweight live-overlay endpoint backed by D1.
 * Surfaces live price, printing, publish/unpublish, R2 images, catalog transfers,
 * and active automatic promotions within seconds without rebuilding static Astro pages.
 */
export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { env } = context;
  const db = getDb(env);

  if (!db) {
    return new Response(
      JSON.stringify({ ok: true, source: 'static', products: {}, moved: [], promotions: [], reps: {}, settings: {} }),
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
    const [prodRes, settingsRes, promoRes, repsRes] = await Promise.all([
      db.prepare(
        `SELECT id, catalog_group, catalog_override, name, name_en, category, category_en,
                description, description_en, base_price, option_prices_json, printable, coupon_excluded, active,
                main_image, additional_images, image_override, sort_order, sort_order_override
         FROM products
         WHERE base_price IS NOT NULL
            OR printable = 0
            OR coupon_excluded = 1
            OR active = 0
            OR catalog_override = 1
            OR sort_order_override = 1
            OR image_override = 1
            OR (option_prices_json IS NOT NULL AND option_prices_json != '{}' AND option_prices_json != '')
            OR main_image LIKE 'https://r2.silvsquare.com/%'
            OR main_image LIKE '%/api/media/%'`
      ).all<OverrideRow>(),
      db.prepare(
        `SELECT key, value FROM settings
         WHERE key IN ('catalog.show_catalog2_nav', 'catalog.catalog2_label_ar', 'catalog.catalog2_label_en')
            OR key LIKE 'qr.%'
            OR key LIKE 'tax.%'`
      ).all<{ key: string; value: string }>(),
      db.prepare(
        `SELECT id, name, badge_text, type, value, max_discount, scope,
                included_products, included_categories, excluded_products,
                starts_at, ends_at, priority, stackable_with_coupon
         FROM promotions
         WHERE active = 1
         ORDER BY priority ASC, updated_at DESC`
      ).all<PromotionRow>(),
      db.prepare(`SELECT slug, name, phone, active, show_in_qr, qr_name, qr_role, qr_order FROM reps ORDER BY qr_order ASC, slug ASC`).all<RepRow>(),
    ]);

    const products: Record<
      string,
      {
        p?: number | null;
        op?: Record<string, number>;
        so?: number;
        pr?: boolean;
        ex?: boolean;
        h?: boolean;
        cg?: number;
        img?: string;
        imgs?: string[];
      }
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
      option_prices?: Record<string, number>;
      sort_order?: number;
      printable?: boolean;
      coupon_excluded?: boolean;
    }[] = [];

    for (const row of prodRes.results || []) {
      const entry: {
        p?: number | null;
        op?: Record<string, number>;
        so?: number;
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
      const parsedOp = safeJsonParse<Record<string, number>>(row.option_prices_json, {});
      const cleanOp: Record<string, number> = {};
      for (const [k, v] of Object.entries(parsedOp)) {
        if (typeof v === 'number' && Number.isFinite(v) && v > 0) cleanOp[k] = v;
      }
      if (Object.keys(cleanOp).length > 0) {
        entry.op = cleanOp;
      }
      if ((row.sort_order_override === 1 || row.catalog_override === 1) && Number(row.sort_order) > 0) {
        entry.so = Number(row.sort_order);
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
            ...(entry.op ? { option_prices: entry.op } : {}),
            ...(Number(row.sort_order) > 0 ? { sort_order: Number(row.sort_order) } : {}),
            ...(entry.pr === false ? { printable: false } : {}),
            ...(entry.ex ? { coupon_excluded: true } : {}),
          });
        }
      }
      if (
        row.image_override === 1 ||
        (row.main_image &&
          (row.main_image.startsWith('https://r2.silvsquare.com/') || row.main_image.includes('/api/media/')))
      ) {
        if (row.main_image) entry.img = row.main_image;
        const extras = safeJsonParse<string[]>(row.additional_images, []).filter(Boolean);
        entry.imgs = extras;
      }
      if (Object.keys(entry).length > 0) {
        products[row.id] = entry;
      }
    }

    const settings: Record<string, string> = {};
    for (const s of settingsRes.results || []) {
      settings[s.key] = s.value;
    }

    const promotions = (promoRes.results || [])
      .filter((p) => isWithinRiyadhWindow(p.starts_at, p.ends_at))
      .map((p) => ({
        id: p.id,
        name: p.name,
        badgeText: p.badge_text || '',
        type: p.type === 'fixed' ? 'fixed' : 'percent',
        value: Number(p.value),
        ...(p.max_discount && Number(p.max_discount) > 0 ? { maxDiscount: Number(p.max_discount) } : {}),
        scope: p.scope === 'selected' ? 'selected' : 'all',
        includedProducts: safeJsonParse<string[]>(p.included_products, []),
        includedCategories: safeJsonParse<string[]>(p.included_categories, []),
        excludedProducts: safeJsonParse<string[]>(p.excluded_products, []),
        priority: Number(p.priority || 10),
        stackableWithCoupon: p.stackable_with_coupon !== 0,
      }));

    const reps: Record<
      string,
      {
        phone: string;
        name?: string;
        active: boolean;
        showInQr: boolean;
        qrName?: string;
        qrRole?: string;
        qrOrder?: number;
      }
    > = {};
    for (const r of repsRes.results || []) {
      if (!r.slug) continue;
      reps[r.slug.toLowerCase()] = {
        phone: r.phone,
        ...(r.name ? { name: r.name } : {}),
        active: r.active !== 0,
        showInQr: r.show_in_qr !== 0,
        ...(r.qr_name ? { qrName: r.qr_name } : {}),
        ...(r.qr_role ? { qrRole: r.qr_role } : {}),
        qrOrder: Number.isFinite(Number(r.qr_order)) ? Number(r.qr_order) : 10,
      };
    }

    return new Response(
      JSON.stringify({ ok: true, source: 'd1', products, moved, promotions, reps, settings }),
      {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'public, max-age=5, s-maxage=10',
          'X-Robots-Tag': 'noindex, nofollow',
        },
      }
    );
  } catch {
    return new Response(
      JSON.stringify({ ok: true, source: 'fallback', products: {}, moved: [], promotions: [], reps: {}, settings: {} }),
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
