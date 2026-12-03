import { ensureD1Schema, getDb, safeJsonParse, type PagesContext } from '../_lib/d1';

const SITE_URL = 'https://catalog.silvsquare.com';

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
  main_image: string;
  additional_images: string;
  active: number;
}

interface PromotionRow {
  id: string;
  name: string;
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
}

function normalizeText(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ');
}

function cleanField(raw: string, maxLen: number): string {
  return String(raw || '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function isValidHttpImage(url?: string): url is string {
  if (!url) return false;
  const s = url.trim();
  return s.startsWith('https://') || s.startsWith('http://');
}

function resolveAbsoluteImage(url?: string): string {
  if (!url) return '';
  const s = url.trim();
  if (s.startsWith('https://') || s.startsWith('http://')) return s;
  if (s.startsWith('/')) return `${SITE_URL}${s}`;
  return '';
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

function mapGoogleProductCategory(category: string, name: string): string {
  const hay = normalizeText(`${category} ${name}`);
  if (hay.includes('فلتر') || hay.includes('v60') || hay.includes('filter')) {
    return 'Home & Garden > Kitchen & Dining > Kitchen Appliances > Coffee Makers & Espresso Machines > Coffee Filters';
  }
  if (hay.includes('كوب') || hay.includes('اكواب') || hay.includes('cup')) {
    return 'Business & Industrial > Food Service > Disposable Serveware > Disposable Cups';
  }
  if (hay.includes('كيس') || hay.includes('اكياس') || hay.includes('bag')) {
    return 'Business & Industrial > Food Service > Food Packaging > Take-Out Bags';
  }
  if (hay.includes('بوكس') || hay.includes('علب') || hay.includes('كرتون') || hay.includes('box')) {
    return 'Business & Industrial > Food Service > Disposable Serveware > Take-Out Containers';
  }
  if (hay.includes('ستيكر') || hay.includes('ملصق') || hay.includes('sticker') || hay.includes('label')) {
    return 'Business & Industrial > Retail > Price Tags & Labels';
  }
  if (hay.includes('مناديل') || hay.includes('ورق') || hay.includes('napkin') || hay.includes('paper')) {
    return 'Business & Industrial > Food Service > Disposable Serveware > Paper Napkins';
  }
  return 'Business & Industrial > Food Service > Disposable Serveware';
}

function resolveGrossPrice(
  rawPrice: number,
  taxEnabled: boolean,
  taxRate: number,
  pricesIncludeTax: boolean
): number {
  const safe = Math.round(rawPrice * 100) / 100;
  if (!taxEnabled || taxRate <= 0 || pricesIncludeTax) return safe;
  return Math.round(safe * (1 + taxRate / 100) * 100) / 100;
}

function resolveBestSalePrice(
  product: ProductRow,
  unitPrice: number,
  promotions: PromotionRow[]
): number | null {
  const itemId = product.id.trim().toUpperCase();
  const itemCats = [product.category, product.category_en]
    .filter((c) => Boolean(c && c.trim()))
    .map((c) => normalizeText(c));

  let bestSavings = 0;
  for (const p of promotions) {
    if (!(Number(p.value) > 0)) continue;
    const excluded = safeJsonParse<string[]>(p.excluded_products, []).map((s) => s.trim().toUpperCase());
    if (excluded.includes(itemId)) continue;

    const incProducts = safeJsonParse<string[]>(p.included_products, []).map((s) => s.trim().toUpperCase());
    const incCats = safeJsonParse<string[]>(p.included_categories, []).map((s) => normalizeText(s));

    let covered = false;
    if (incProducts.includes(itemId)) {
      covered = true;
    } else if (incCats.length > 0) {
      covered = itemCats.some((ic) => incCats.some((rule) => ic === rule || ic.includes(rule) || rule.includes(ic)));
    } else if (p.scope !== 'selected') {
      covered = true;
    }
    if (!covered) continue;

    let rawSavings =
      p.type === 'percent' ? (unitPrice * Math.min(100, Number(p.value))) / 100 : Number(p.value);
    if (p.type === 'percent' && p.max_discount && Number(p.max_discount) > 0) {
      rawSavings = Math.min(rawSavings, Number(p.max_discount));
    }
    const savings = Math.min(unitPrice, Math.round(rawSavings * 100) / 100);
    if (savings > bestSavings) {
      bestSavings = savings;
    }
  }

  if (bestSavings <= 0) return null;
  const discounted = Math.max(0.01, Math.round((unitPrice - bestSavings) * 100) / 100);
  return discounted < unitPrice ? discounted : null;
}

function escapeCsvCell(val: string): string {
  const safe = String(val ?? '');
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function escapeXml(val: string): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

const GMC_HEADERS = [
  'id',
  'title',
  'description',
  'link',
  'image_link',
  'additional_image_link',
  'availability',
  'price',
  'sale_price',
  'brand',
  'condition',
  'identifier_exists',
  'google_product_category',
  'product_type',
] as const;

interface FeedItem {
  id: string;
  title: string;
  description: string;
  link: string;
  image_link: string;
  additional_image_link: string;
  availability: string;
  price: string;
  sale_price: string;
  brand: string;
  condition: string;
  identifier_exists: string;
  google_product_category: string;
  product_type: string;
}

/**
 * Live Google Merchant Center & Google Business Profile Product Feed backed by D1.
 * Supports:
 * - ?format=tsv (default — Google Merchant Center Scheduled Fetch TSV)
 * - ?format=csv (UTF-8 BOM CSV ready for Google Sheets -> Google Merchant Center)
 * - ?format=xml (RSS 2.0 g: XML feed)
 * - ?lang=ar|en (default ar)
 * - ?include_unpriced=1 (for admin price-entry template export; omitted in live GMC feeds)
 */
export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const db = getDb(env);
  if (!db) {
    return new Response('Database not bound', { status: 503 });
  }

  const url = new URL(request.url);
  const format = (url.searchParams.get('format') || 'tsv').toLowerCase();
  const lang = url.searchParams.get('lang') === 'en' ? 'en' : 'ar';
  const includeUnpriced = url.searchParams.get('include_unpriced') === '1';
  const download = url.searchParams.get('download') === '1';

  try {
    await ensureD1Schema(db);

    const wherePrice = includeUnpriced ? '' : 'AND base_price IS NOT NULL AND base_price > 0';
    const [prodRes, promoRes, settingsRes] = await Promise.all([
      db
        .prepare(
          `SELECT id, catalog_group, name, name_en, category, category_en,
                  description, description_en, base_price, main_image, additional_images, active
           FROM products
           WHERE active = 1 ${wherePrice}
           ORDER BY catalog_group ASC, sort_order ASC, id ASC`
        )
        .all<ProductRow>(),
      db
        .prepare(
          `SELECT id, name, type, value, max_discount, scope,
                  included_products, included_categories, excluded_products,
                  starts_at, ends_at, priority
           FROM promotions
           WHERE active = 1
           ORDER BY priority ASC, updated_at DESC`
        )
        .all<PromotionRow>(),
      db
        .prepare(`SELECT key, value FROM settings WHERE key LIKE 'tax.%'`)
        .all<{ key: string; value: string }>(),
    ]);

    const settingsMap: Record<string, string> = {};
    for (const row of settingsRes.results || []) {
      settingsMap[row.key] = row.value;
    }

    const taxEnabled = (settingsMap['tax.enabled'] ?? 'true').toLowerCase() !== 'false';
    const parsedRate = Number(settingsMap['tax.rate']);
    const taxRate = Number.isFinite(parsedRate) && parsedRate >= 0 ? parsedRate : 15;
    const pricesIncludeTax = (settingsMap['tax.prices_include_tax'] ?? 'true').toLowerCase() !== 'false';

    const activePromos = (promoRes.results || []).filter((p) =>
      isWithinRiyadhWindow(p.starts_at, p.ends_at)
    );

    const items: FeedItem[] = [];
    for (const p of prodRes.results || []) {
      const mainImage = resolveAbsoluteImage(p.main_image);
      const extras = safeJsonParse<string[]>(p.additional_images, [])
        .map((img) => resolveAbsoluteImage(img))
        .filter((img) => isValidHttpImage(img) && img !== mainImage)
        .slice(0, 10);

      const primaryImage = isValidHttpImage(mainImage) ? mainImage : extras[0] || '';
      // Google Merchant Center strictly rejects items with no valid image URL
      if (!includeUnpriced && !primaryImage) continue;

      const rawPrice = typeof p.base_price === 'number' && p.base_price > 0 ? p.base_price : null;
      if (!includeUnpriced && rawPrice === null) continue;

      const title = cleanField(lang === 'en' && p.name_en ? p.name_en : p.name, 150);
      const category = cleanField(lang === 'en' && p.category_en ? p.category_en : p.category, 150);
      const rawDesc = lang === 'en' && p.description_en ? p.description_en : p.description;
      const description = cleanField(
        rawDesc || `${title}${category ? ` - ${category}` : ''} - ${lang === 'en' ? 'Silver Square Packaging Saudi Arabia' : 'المربع الفضي للتعبئة والتغليف - السعودية'}`,
        5000
      );

      if (!title) continue;

      const link = `${SITE_URL}${lang === 'en' ? '/en' : ''}/catalog/${encodeURIComponent(p.id)}/`;
      const grossPrice =
        rawPrice !== null ? resolveGrossPrice(rawPrice, taxEnabled, taxRate, pricesIncludeTax) : null;
      const discountedRaw =
        rawPrice !== null ? resolveBestSalePrice(p, rawPrice, activePromos) : null;
      const grossSalePrice =
        discountedRaw !== null
          ? resolveGrossPrice(discountedRaw, taxEnabled, taxRate, pricesIncludeTax)
          : null;

      items.push({
        id: cleanField(p.id, 50),
        title,
        description,
        link,
        image_link: primaryImage,
        additional_image_link: extras.join(','),
        availability: 'in_stock',
        price: grossPrice !== null ? `${grossPrice.toFixed(2)} SAR` : '',
        sale_price:
          grossSalePrice !== null && grossPrice !== null && grossSalePrice < grossPrice
            ? `${grossSalePrice.toFixed(2)} SAR`
            : '',
        brand: lang === 'en' ? 'Silver Square' : 'المربع الفضي',
        condition: 'new',
        identifier_exists: 'no',
        google_product_category: mapGoogleProductCategory(p.category, p.name),
        product_type: category || (lang === 'en' ? 'Packaging Supplies' : 'مستلزمات التعبئة والتغليف'),
      });
    }

    if (format === 'xml') {
      const xmlItems = items
        .map((it) => {
          const extraImagesXml = it.additional_image_link
            ? it.additional_image_link
                .split(',')
                .filter(Boolean)
                .map((img) => `      <g:additional_image_link>${escapeXml(img)}</g:additional_image_link>`)
                .join('\n')
            : '';
          return `    <item>
      <g:id>${escapeXml(it.id)}</g:id>
      <g:title>${escapeXml(it.title)}</g:title>
      <g:description>${escapeXml(it.description)}</g:description>
      <g:link>${escapeXml(it.link)}</g:link>
      <g:image_link>${escapeXml(it.image_link)}</g:image_link>
${extraImagesXml ? `${extraImagesXml}\n` : ''}      <g:availability>${it.availability}</g:availability>
      ${it.price ? `<g:price>${escapeXml(it.price)}</g:price>` : ''}
      ${it.sale_price ? `<g:sale_price>${escapeXml(it.sale_price)}</g:sale_price>` : ''}
      <g:brand>${escapeXml(it.brand)}</g:brand>
      <g:condition>${it.condition}</g:condition>
      <g:identifier_exists>${it.identifier_exists}</g:identifier_exists>
      <g:google_product_category>${escapeXml(it.google_product_category)}</g:google_product_category>
      <g:product_type>${escapeXml(it.product_type)}</g:product_type>
    </item>`;
        })
        .join('\n');

      const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss xmlns:g="http://base.google.com/ns/1.0" version="2.0">
  <channel>
    <title>Silver Square Packaging - Google Merchant Feed</title>
    <link>${SITE_URL}</link>
    <description>Official product catalog feed for Silver Square Packaging (المربع الفضي للتعبئة والتغليف)</description>
${xmlItems}
  </channel>
</rss>`;

      return new Response(xml, {
        status: 200,
        headers: {
          'Content-Type': 'application/xml; charset=utf-8',
          'Cache-Control': 'public, max-age=300, s-maxage=600',
          ...(download
            ? { 'Content-Disposition': 'attachment; filename="silvsquare-google-merchant-feed.xml"' }
            : {}),
        },
      });
    }

    if (format === 'csv') {
      const lines = [
        GMC_HEADERS.join(','),
        ...items.map((it) => GMC_HEADERS.map((h) => escapeCsvCell(it[h])).join(',')),
      ];
      return new Response('\uFEFF' + lines.join('\r\n'), {
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Cache-Control': 'public, max-age=60, s-maxage=300',
          'Content-Disposition': `attachment; filename="${
            includeUnpriced
              ? 'silvsquare-google-merchant-all-template.csv'
              : 'silvsquare-google-merchant-feed.csv'
          }"`,
        },
      });
    }

    // Default: TSV (official Google Merchant Center Scheduled Fetch format)
    const tsvLines = [
      GMC_HEADERS.join('\t'),
      ...items.map((it) => GMC_HEADERS.map((h) => cleanField(it[h], 5000)).join('\t')),
    ];

    return new Response((download ? '\uFEFF' : '') + tsvLines.join('\n'), {
      status: 200,
      headers: {
        'Content-Type': 'text/tab-separated-values; charset=utf-8',
        'Cache-Control': 'public, max-age=300, s-maxage=600',
        ...(download
          ? { 'Content-Disposition': 'attachment; filename="silvsquare-google-merchant-feed.tsv"' }
          : {}),
      },
    });
  } catch (err) {
    return new Response(
      `Feed error: ${err instanceof Error ? err.message : 'Unknown error'}`,
      { status: 500 }
    );
  }
}
