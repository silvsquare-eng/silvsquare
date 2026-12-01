export type CouponType = 'percent' | 'fixed';

export interface AppliedCoupon {
  code: string;
  type: CouponType;
  value: number;
  minOrder?: number;
  maxDiscount?: number;
  label?: string;
  note?: string;
  expiresAt?: string;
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

export function formatSAR(amount: number, lang: 'ar' | 'en' = 'ar'): string {
  const safe = Number.isFinite(amount) ? Math.max(0, Math.round(amount * 100) / 100) : 0;
  const hasDecimals = Math.abs(safe - Math.round(safe)) > 0.001;
  const formatted = safe.toLocaleString('en-US', {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: 2,
  });
  return lang === 'en' ? `${formatted} SAR` : `${formatted} ر.س`;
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

export interface CouponCalculation {
  subtotal: number;
  discount: number;
  finalTotal: number;
  minOrderMissing: number;
  isEligible: boolean;
}

export function calculateCouponDiscount(
  subtotal: number,
  coupon: AppliedCoupon | null
): CouponCalculation {
  const safeSubtotal = Number.isFinite(subtotal) && subtotal > 0 ? Math.round(subtotal * 100) / 100 : 0;

  if (!coupon || safeSubtotal <= 0) {
    return {
      subtotal: safeSubtotal,
      discount: 0,
      finalTotal: safeSubtotal,
      minOrderMissing: 0,
      isEligible: Boolean(coupon),
    };
  }

  const minOrder = coupon.minOrder && coupon.minOrder > 0 ? coupon.minOrder : 0;
  if (minOrder > 0 && safeSubtotal < minOrder) {
    return {
      subtotal: safeSubtotal,
      discount: 0,
      finalTotal: safeSubtotal,
      minOrderMissing: Math.round((minOrder - safeSubtotal) * 100) / 100,
      isEligible: false,
    };
  }

  let rawDiscount = 0;
  if (coupon.type === 'percent') {
    const pct = Math.min(100, Math.max(0, coupon.value));
    rawDiscount = (safeSubtotal * pct) / 100;
    if (coupon.maxDiscount && coupon.maxDiscount > 0) {
      rawDiscount = Math.min(rawDiscount, coupon.maxDiscount);
    }
  } else {
    rawDiscount = Math.max(0, coupon.value);
  }

  const discount = Math.min(safeSubtotal, Math.round(rawDiscount * 100) / 100);
  const finalTotal = Math.max(0, Math.round((safeSubtotal - discount) * 100) / 100);

  return {
    subtotal: safeSubtotal,
    discount,
    finalTotal,
    minOrderMissing: 0,
    isEligible: true,
  };
}
