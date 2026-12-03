export type CouponType = 'percent' | 'fixed';
export type CouponScope = 'all' | 'selected';

export interface AppliedCoupon {
  code: string;
  type: CouponType;
  value: number;
  scope?: CouponScope;
  minOrder?: number;
  maxDiscount?: number;
  includedProducts?: string[];
  includedCategories?: string[];
  excludedProducts?: string[];
  label?: string;
  note?: string;
  expiresAt?: string;
}

export interface CouponTargetItem {
  id: string;
  category?: string;
  categoryEn?: string;
  categoryDisplay?: string;
  couponExcluded?: boolean;
  couponCodes?: string[];
}

const ARABIC_INDIC_DIGITS: Record<string, string> = {
  '٠': '0',
  '١': '1',
  '٢': '2',
  '٣': '3',
  '٤': '4',
  '٥': '5',
  '٦': '6',
  '٧': '7',
  '٨': '8',
  '٩': '9',
  '۰': '0',
  '۱': '1',
  '۲': '2',
  '۳': '3',
  '۴': '4',
  '۵': '5',
  '۶': '6',
  '۷': '7',
  '۸': '8',
  '۹': '9',
};

function normalizeDigits(input: string): string {
  return input.replace(/[٠-٩۰-۹]/g, (ch) => ARABIC_INDIC_DIGITS[ch] ?? ch);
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

/**
 * Checks whether a specific product is covered by a coupon's inclusion/exclusion rules.
 * Priority:
 * 1. Product-level `couponExcluded` checkbox (مستثنى_من_الخصم) -> always excluded.
 * 2. Coupon-level `excludedProducts` (المنتجات المستثناة) -> always excluded.
 * 3. Product-level `couponCodes` tag (كوبون_المنتج) matching coupon.code -> eligible.
 * 4. Coupon-level `includedProducts` or `includedCategories` match -> eligible.
 * 5. Otherwise eligible ONLY if coupon is NOT restricted (`scope !== 'selected'` and no explicit include lists).
 */
export function isItemEligibleForCoupon(
  item: CouponTargetItem,
  coupon: AppliedCoupon | null
): boolean {
  if (!coupon) return false;
  if (item.couponExcluded) return false;

  const itemId = (item.id || '').trim().toUpperCase();
  const couponCode = (coupon.code || '').trim().toUpperCase();

  const excluded = (coupon.excludedProducts || []).map((s) => s.trim().toUpperCase()).filter(Boolean);
  if (itemId && excluded.includes(itemId)) {
    return false;
  }

  const itemCouponTags = (item.couponCodes || []).map((s) => s.trim().toUpperCase()).filter(Boolean);
  if (couponCode && itemCouponTags.includes(couponCode)) {
    return true;
  }

  const incProducts = (coupon.includedProducts || []).map((s) => s.trim().toUpperCase()).filter(Boolean);
  const incCategories = (coupon.includedCategories || []).map((s) => normalizeText(s)).filter(Boolean);

  if (itemId && incProducts.includes(itemId)) {
    return true;
  }

  if (incCategories.length > 0) {
    const itemCats = [item.category, item.categoryEn, item.categoryDisplay]
      .filter((c): c is string => Boolean(c && c.trim()))
      .map((c) => normalizeText(c));
    for (const ic of itemCats) {
      if (incCategories.some((rule) => ic === rule || ic.includes(rule) || rule.includes(ic))) {
        return true;
      }
    }
  }

  // If coupon is explicitly restricted to selected items or has inclusion lists, reject non-matching items
  if (coupon.scope === 'selected' || incProducts.length > 0 || incCategories.length > 0) {
    return false;
  }

  return true;
}

export function isCouponTargeted(coupon: AppliedCoupon | null): boolean {
  if (!coupon) return false;
  return Boolean(
    coupon.scope === 'selected' ||
    (coupon.includedProducts && coupon.includedProducts.length > 0) ||
    (coupon.includedCategories && coupon.includedCategories.length > 0) ||
    (coupon.excludedProducts && coupon.excludedProducts.length > 0)
  );
}

/**
 * Parses a price from Google Sheets `base_price` cleanly.
 * Accepts numbers or strings like "145", "145.50", "145 ر.س", "1,250 SAR", "١٤٥ ريال".
 * Rejects non-price text (e.g. category names from shifted columns).
 */
export function parsePrice(raw?: string | number | null): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw <= 0) return null;
    return Math.round(raw * 100) / 100;
  }

  const normalized = normalizeDigits(String(raw))
    .replace(/[,،٬]/g, '')
    .replace(/٫/g, '.')
    .replace(/(?:ر\.?\s*س\.?|ريال(?:\s*سعودي)?|sar|sr)/gi, '')
    .trim();

  if (!normalized || !/^\d+(?:\.\d{1,2})?$/.test(normalized)) {
    return null;
  }

  const num = Number(normalized);
  if (!Number.isFinite(num) || num <= 0) return null;
  return Math.round(num * 100) / 100;
}

export function formatAmount(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.max(0, Math.round(amount * 100) / 100) : 0;
  const hasDecimals = Math.abs(safe - Math.round(safe)) > 0.001;
  return safe.toLocaleString('en-US', {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: 2,
  });
}

export function formatSAR(amount: number, lang: 'ar' | 'en' = 'ar'): string {
  const formatted = formatAmount(amount);
  return lang === 'en' ? `${formatted} SAR` : `${formatted} ر.س`;
}

export interface TaxConfig {
  enabled: boolean;
  rate: number;
  pricesIncludeTax: boolean;
  showBadge: boolean;
}

export const DEFAULT_TAX_CONFIG: TaxConfig = {
  enabled: true,
  rate: 15,
  pricesIncludeTax: true,
  showBadge: true,
};

export function resolveTaxConfig(settings?: Record<string, string>): TaxConfig {
  if (!settings) return DEFAULT_TAX_CONFIG;
  const parseBool = (key: string, fallback: boolean) => {
    const raw = settings[key];
    if (raw === undefined || raw === '') return fallback;
    const lower = String(raw).trim().toLowerCase();
    return !['false', '0', 'no', 'off', 'لا'].includes(lower);
  };
  const parsedRate = Number(settings['tax.rate']);
  const rate = Number.isFinite(parsedRate) && parsedRate >= 0 && parsedRate <= 100 ? parsedRate : DEFAULT_TAX_CONFIG.rate;
  return {
    enabled: parseBool('tax.enabled', DEFAULT_TAX_CONFIG.enabled),
    rate,
    pricesIncludeTax: parseBool('tax.prices_include_tax', DEFAULT_TAX_CONFIG.pricesIncludeTax),
    showBadge: parseBool('tax.show_badge', DEFAULT_TAX_CONFIG.showBadge),
  };
}

export interface TaxBreakdown {
  netAmount: number;
  taxAmount: number;
  grossAmount: number;
  rate: number;
  enabled: boolean;
  pricesIncludeTax: boolean;
}

/**
 * Computes ZATCA-compliant Saudi VAT breakdown.
 * - Default (pricesIncludeTax = true): catalog price already includes VAT (gross = price, net = price / (1 + rate/100)).
 * - Exclusive (pricesIncludeTax = false): VAT is added on top of catalog price (net = price, gross = price * (1 + rate/100)).
 */
export function calculateTaxBreakdown(
  amount: number,
  tax: TaxConfig = DEFAULT_TAX_CONFIG
): TaxBreakdown {
  const safe = Number.isFinite(amount) && amount > 0 ? Math.round(amount * 100) / 100 : 0;
  if (!tax.enabled || tax.rate <= 0 || safe <= 0) {
    return {
      netAmount: safe,
      taxAmount: 0,
      grossAmount: safe,
      rate: tax.enabled ? tax.rate : 0,
      enabled: tax.enabled,
      pricesIncludeTax: tax.pricesIncludeTax,
    };
  }

  if (tax.pricesIncludeTax) {
    const grossAmount = safe;
    const netAmount = Math.round((grossAmount / (1 + tax.rate / 100)) * 100) / 100;
    const taxAmount = Math.max(0, Math.round((grossAmount - netAmount) * 100) / 100);
    return {
      netAmount,
      taxAmount,
      grossAmount,
      rate: tax.rate,
      enabled: true,
      pricesIncludeTax: true,
    };
  }

  const netAmount = safe;
  const taxAmount = Math.round(((netAmount * tax.rate) / 100) * 100) / 100;
  const grossAmount = Math.round((netAmount + taxAmount) * 100) / 100;
  return {
    netAmount,
    taxAmount,
    grossAmount,
    rate: tax.rate,
    enabled: true,
    pricesIncludeTax: false,
  };
}

export function describeCoupon(coupon: AppliedCoupon, lang: 'ar' | 'en' = 'ar'): string {
  if (coupon.type === 'percent') {
    const base = lang === 'en' ? `${coupon.value}% OFF` : `خصم ${coupon.value}%`;
    if (coupon.maxDiscount && coupon.maxDiscount > 0) {
      return lang === 'en'
        ? `${base} (up to ${formatSAR(coupon.maxDiscount, 'en')})`
        : `${base} (بحد أقصى ${formatSAR(coupon.maxDiscount, 'ar')})`;
    }
    return base;
  }
  return lang === 'en'
    ? `${formatSAR(coupon.value, 'en')} OFF`
    : `خصم ${formatSAR(coupon.value, 'ar')}`;
}

export interface ActivePromotion {
  id: string;
  name: string;
  badgeText?: string;
  type: CouponType;
  value: number;
  maxDiscount?: number;
  scope: CouponScope;
  includedProducts?: string[];
  includedCategories?: string[];
  excludedProducts?: string[];
  priority?: number;
  stackableWithCoupon?: boolean;
}

export interface ResolvedItemPromotion {
  promo: ActivePromotion;
  badgeText: string;
  originalUnitPrice: number | null;
  discountedUnitPrice: number | null;
  unitSavings: number;
  stackableWithCoupon: boolean;
}

export function isItemCoveredByPromotion(
  item: CouponTargetItem,
  promo: ActivePromotion
): boolean {
  const itemId = (item.id || '').trim().toUpperCase();
  const excluded = (promo.excludedProducts || []).map((s) => s.trim().toUpperCase()).filter(Boolean);
  if (itemId && excluded.includes(itemId)) return false;

  const incProducts = (promo.includedProducts || []).map((s) => s.trim().toUpperCase()).filter(Boolean);
  const incCategories = (promo.includedCategories || []).map((s) => normalizeText(s)).filter(Boolean);

  if (itemId && incProducts.includes(itemId)) return true;

  if (incCategories.length > 0) {
    const itemCats = [item.category, item.categoryEn, item.categoryDisplay]
      .filter((c): c is string => Boolean(c && c.trim()))
      .map((c) => normalizeText(c));
    for (const ic of itemCats) {
      if (incCategories.some((rule) => ic === rule || ic.includes(rule) || rule.includes(ic))) {
        return true;
      }
    }
  }

  if (promo.scope === 'selected' || incProducts.length > 0 || incCategories.length > 0) {
    return false;
  }

  return true;
}

export function formatPromotionBadge(promo: ActivePromotion, lang: 'ar' | 'en' = 'ar'): string {
  if (promo.badgeText && promo.badgeText.trim()) return promo.badgeText.trim();
  if (promo.type === 'percent') {
    return lang === 'en' ? `${promo.value}% OFF` : `خصم ${promo.value}%`;
  }
  return lang === 'en' ? `${formatSAR(promo.value, 'en')} OFF` : `خصم ${formatSAR(promo.value, 'ar')}`;
}

/**
 * Picks the single best active automatic promotion for an item (highest SAR savings when priced,
 * or highest priority when unpriced). Never double-stacks multiple automatic offers.
 */
export function resolveBestPromotionForItem(
  item: CouponTargetItem,
  unitPrice: number | null,
  promotions: ActivePromotion[],
  lang: 'ar' | 'en' = 'ar'
): ResolvedItemPromotion | null {
  if (!Array.isArray(promotions) || promotions.length === 0) return null;

  const eligible = promotions.filter((p) => p.value > 0 && isItemCoveredByPromotion(item, p));
  if (eligible.length === 0) return null;

  const safePrice =
    typeof unitPrice === 'number' && Number.isFinite(unitPrice) && unitPrice > 0
      ? Math.round(unitPrice * 100) / 100
      : null;

  let best: ResolvedItemPromotion | null = null;

  for (const promo of eligible) {
    let unitSavings = 0;
    let discountedUnitPrice: number | null = safePrice;

    if (safePrice !== null) {
      let raw = promo.type === 'percent'
        ? (safePrice * Math.min(100, promo.value)) / 100
        : promo.value;
      if (promo.type === 'percent' && promo.maxDiscount && promo.maxDiscount > 0) {
        raw = Math.min(raw, promo.maxDiscount);
      }
      unitSavings = Math.min(safePrice, Math.round(raw * 100) / 100);
      discountedUnitPrice = Math.max(0, Math.round((safePrice - unitSavings) * 100) / 100);
    }

    const candidate: ResolvedItemPromotion = {
      promo,
      badgeText: formatPromotionBadge(promo, lang),
      originalUnitPrice: safePrice,
      discountedUnitPrice,
      unitSavings,
      stackableWithCoupon: promo.stackableWithCoupon !== false,
    };

    if (!best) {
      best = candidate;
    } else if (safePrice !== null && candidate.unitSavings > best.unitSavings) {
      best = candidate;
    } else if (
      safePrice === null &&
      (candidate.promo.priority ?? 10) < (best.promo.priority ?? 10)
    ) {
      best = candidate;
    }
  }

  return best;
}

export interface CouponCalculation {
  subtotal: number;
  discount: number;
  finalTotal: number;
  minOrderMissing: number;
  isEligible: boolean;
}

export function calculateCouponDiscount(
  eligibleSubtotal: number,
  coupon: AppliedCoupon | null,
  totalSubtotal?: number
): CouponCalculation {
  const safeEligible =
    Number.isFinite(eligibleSubtotal) && eligibleSubtotal > 0
      ? Math.round(eligibleSubtotal * 100) / 100
      : 0;
  const safeTotal =
    totalSubtotal !== undefined && Number.isFinite(totalSubtotal) && totalSubtotal >= 0
      ? Math.round(totalSubtotal * 100) / 100
      : safeEligible;

  if (!coupon || safeEligible <= 0) {
    return {
      subtotal: safeTotal,
      discount: 0,
      finalTotal: safeTotal,
      minOrderMissing: 0,
      isEligible: Boolean(coupon) && safeTotal === 0,
    };
  }

  const minOrder = coupon.minOrder && coupon.minOrder > 0 ? coupon.minOrder : 0;
  if (minOrder > 0 && safeEligible < minOrder) {
    return {
      subtotal: safeTotal,
      discount: 0,
      finalTotal: safeTotal,
      minOrderMissing: Math.round((minOrder - safeEligible) * 100) / 100,
      isEligible: false,
    };
  }

  let rawDiscount = 0;
  if (coupon.type === 'percent') {
    const pct = Math.min(100, Math.max(0, coupon.value));
    rawDiscount = (safeEligible * pct) / 100;
    if (coupon.maxDiscount && coupon.maxDiscount > 0) {
      rawDiscount = Math.min(rawDiscount, coupon.maxDiscount);
    }
  } else {
    rawDiscount = Math.max(0, coupon.value);
  }

  const discount = Math.min(safeEligible, Math.round(rawDiscount * 100) / 100);
  const finalTotal = Math.max(0, Math.round((safeTotal - discount) * 100) / 100);

  return {
    subtotal: safeTotal,
    discount,
    finalTotal,
    minOrderMissing: 0,
    isEligible: true,
  };
}
