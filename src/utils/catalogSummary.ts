import { getCanonicalCategory } from '@/data/categories';
import type { CatalogProductSummary } from '@/components/ProductCard';
import { parsePrice } from '@/utils/pricing';

export interface RawCatalogProduct {
  id: string;
  name: string;
  name_en?: string;
  category: string;
  category_en?: string;
  description: string;
  description_en?: string;
  base_price?: string;
  printable?: boolean;
  coupon_excluded?: boolean;
  coupon_codes?: string[];
  main_image: string;
  additional_images?: string[];
  model_3d?: string;
  options?: Record<string, string[]>;
  options_en?: Record<string, string[]>;
  option_images?: Record<string, string>;
  linked_options?: Record<string, string>;
  skus?: string[];
}

function normalizePackingText(raw: string): string {
  return raw
    .replace(/(?:كرتون\s*شد|شد\s*الكرتون)/g, 'الشدّة')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractPacking(product: RawCatalogProduct): string {
  const fromOpt = product.options?.['اللون والكمية']?.find((v) => /كرتون|شد|الشدّة|الشدة|درزن|حبة|كيس|طقم/.test(v));
  if (fromOpt) {
    const match = fromOpt.match(/((?:كرتون\s*شد|شد\s*الكرتون|الشدّة|الشدة)[^،|.\n)]+)/);
    if (match) return normalizePackingText(match[1]);
  }
  const fromDesc = (product.description || '').match(/التعبئة:\s*([^.\n]+)/);
  if (fromDesc) return normalizePackingText(fromDesc[1]);
  return '';
}

export function extractDimensions(product: RawCatalogProduct): string {
  const cap = product.options?.['السعة']?.filter(Boolean).join('، ');
  if (cap) return cap;
  const fromDesc = (product.description || '').match(/المقاس:\s*([^.\n]+)/);
  if (fromDesc) return fromDesc[1].trim();
  const inlineDims = (product.name || '').match(/(\d+(?:\.\d+)?\s*[×x*]\s*\d+(?:\.\d+)?(?:\s*[×x*]\s*\d+(?:\.\d+)?)?\s*(?:سم|cm)?)/i);
  if (inlineDims) return inlineDims[1].trim();
  return '';
}

export function toCatalogSummary(p: RawCatalogProduct, lang: 'ar' | 'en' = 'ar'): CatalogProductSummary {
  const canon = getCanonicalCategory(p.category);
  const model3d = typeof p.model_3d === 'string' && p.model_3d ? p.model_3d : undefined;
  const price = parsePrice(p.base_price);
  return {
    id: p.id,
    name: lang === 'en' ? (p.name_en || p.name) : p.name,
    category: lang === 'en' ? canon.en : canon.ar,
    categorySlug: canon.slug,
    description: lang === 'en' ? (p.description_en || p.description) : p.description,
    main_image: p.main_image,
    additional_images: (p.additional_images || []).slice(0, 3),
    dims: extractDimensions(p) || undefined,
    packing: extractPacking(p) || undefined,
    ...(price !== null ? { price } : {}),
    ...(p.printable === false ? { printable: false } : {}),
    ...(p.coupon_excluded ? { coupon_excluded: true } : {}),
    ...(Array.isArray(p.coupon_codes) && p.coupon_codes.length > 0 ? { coupon_codes: p.coupon_codes } : {}),
    ...(model3d ? { model_3d: model3d } : {}),
  };
}

export function buildCategoryCounts(products: RawCatalogProduct[], lang: 'ar' | 'en' = 'ar') {
  const counts = new Map<string, { slug: string; label: string; count: number }>();
  for (const p of products) {
    const canon = getCanonicalCategory(p.category);
    const label = lang === 'en' ? canon.en : canon.ar;
    const existing = counts.get(canon.slug);
    if (existing) {
      existing.count++;
    } else {
      counts.set(canon.slug, { slug: canon.slug, label, count: 1 });
    }
  }
  return Array.from(counts.values()).sort((a, b) => b.count - a.count);
}
