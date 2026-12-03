import { ensureD1Schema, getDb, jsonResponse, type PagesContext } from '../../_lib/d1';

const DEFAULT_SETTINGS: Record<string, string> = {
  'brand.name': 'المربع الفضي | Silver Square',
  'catalog.show_catalog2_nav': 'false',
  'catalog.catalog2_label_ar': 'كتالوج الجملة',
  'catalog.catalog2_label_en': 'Wholesale Catalog',
  'links.whatsapp': '966542966582',
  'links.phone': '546602454',
  // Saudi VAT / Tax defaults (15% VAT inclusive by default)
  'tax.enabled': 'true',
  'tax.rate': '15',
  'tax.prices_include_tax': 'true',
  'tax.show_badge': 'true',
  // QR barcode landing page (/qr/) live controls
  'qr.title': 'المربع الفضي للتعبئة والتغليف',
  'qr.subtitle': 'حلول طباعة وتغليف ترفع حضور علامتك التجارية. تواصل مباشر وسريع عبر الباركود.',
  'qr.show_catalog_btn': 'true',
  'qr.catalog_btn_text': 'تصفح كتالوج المنتجات',
  'qr.show_sales_section': 'true',
  'qr.sales_title': 'فريق المبيعات',
  'qr.show_management_section': 'true',
  'qr.management_title': 'الإدارة',
  'qr.management_name': 'فريق الإدارة',
  'qr.management_role': 'الإدارة العامة',
  'qr.management_phone': '966546602454',
  'qr.show_social_section': 'true',
  'qr.social_website': '/',
  'qr.social_email': 'silvsquare@gmail.com',
  'qr.social_maps': 'https://maps.app.goo.gl/nsAAD38NCq2RN9oKA',
  'qr.social_instagram': 'https://www.instagram.com/silvsquare?igsh=MWt0MGdkOGJvd2R5',
  'qr.social_facebook': 'https://www.facebook.com/silvsquare/',
  'qr.social_tiktok': 'https://www.tiktok.com/@silvsquare?_r=1&_t=ZS-97r6PMgDyxM',
  'qr.show_sticky_footer': 'true',
};

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { env } = context;
  const db = getDb(env);
  const merged: Record<string, string> = { ...DEFAULT_SETTINGS };

  if (!db) {
    return jsonResponse({ ok: true, dbBound: false, settings: merged });
  }

  try {
    await ensureD1Schema(db);
    const rows = await db.prepare(`SELECT key, value FROM settings`).all<{ key: string; value: string }>();
    for (const row of rows.results || []) {
      if (row.key) merged[row.key] = row.value;
    }
    return jsonResponse({ ok: true, dbBound: true, settings: merged });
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
    return jsonResponse({ ok: false, error: 'DB_NOT_BOUND', message: 'قاعدة البيانات غير مربوطة.' }, 503);
  }

  try {
    await ensureD1Schema(db);
    const body = (await request.json()) as { settings?: Record<string, string | boolean | number> };
    const entries = Object.entries(body.settings || {}).filter(([k]) => k.trim().length > 0 && k.trim().length <= 120);

    if (entries.length === 0) {
      return jsonResponse({ ok: false, error: 'NO_SETTINGS', message: 'لا توجد إعدادات للحفظ.' }, 400);
    }

    const sql = `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, datetime('now'))
                 ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`;

    await db.batch(entries.map(([k, v]) => db.prepare(sql).bind(k.trim(), String(v ?? ''))));

    return jsonResponse({ ok: true, savedCount: entries.length });
  } catch (err) {
    return jsonResponse(
      { ok: false, error: 'DB_ERROR', message: err instanceof Error ? err.message : 'Database error' },
      500
    );
  }
}
