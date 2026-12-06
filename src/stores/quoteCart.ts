import { atom } from 'nanostores';
import { useStore } from '@nanostores/react';
import type { AppliedCoupon } from '@/utils/pricing';
import { trackAddToCart, trackApplyCoupon } from '@/utils/analytics';

export type PrintType = 'plain' | 'custom_logo';

export interface QuoteCartItem {
  key: string;
  id: string;
  name: string;
  category: string;
  image?: string;
  quantity: number;
  printType: PrintType;
  printable?: boolean;
  unitPrice?: number;
  originalUnitPrice?: number;
  promoName?: string;
  promoBadge?: string;
  promoStackable?: boolean;
  couponExcluded?: boolean;
  couponCodes?: string[];
  optionsSummary?: string;
  lang: 'ar' | 'en';
}

export interface ApplyCouponResult {
  ok: boolean;
  coupon?: AppliedCoupon;
  reason?: string;
  messageAr?: string;
  messageEn?: string;
}

const STORAGE_KEY = 'ss_quote_cart_v1';
const COUPON_STORAGE_KEY = 'ss_quote_coupon_v1';

function loadInitialItems(): QuoteCartItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadInitialCoupon(): AppliedCoupon | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(COUPON_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed.code === 'string' &&
      (parsed.type === 'percent' || parsed.type === 'fixed') &&
      typeof parsed.value === 'number' &&
      parsed.value > 0
    ) {
      return parsed as AppliedCoupon;
    }
    return null;
  } catch {
    return null;
  }
}

function persistItems(items: QuoteCartItem[]) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
}

function persistCoupon(coupon: AppliedCoupon | null) {
  if (typeof window === 'undefined') return;
  try {
    if (coupon) {
      localStorage.setItem(COUPON_STORAGE_KEY, JSON.stringify(coupon));
    } else {
      localStorage.removeItem(COUPON_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota errors
  }
}

export const quoteCartItems = atom<QuoteCartItem[]>([]);
export const isQuoteDrawerOpen = atom<boolean>(false);
export const appliedCouponStore = atom<AppliedCoupon | null>(null);

let hydrated = false;

export async function applyCouponCode(rawCode: string): Promise<ApplyCouponResult> {
  const cleanCode = rawCode.trim().toUpperCase();
  if (!cleanCode) {
    return {
      ok: false,
      reason: 'EMPTY_CODE',
      messageAr: 'أدخل كود الخصم أولاً.',
      messageEn: 'Please enter a coupon code.',
    };
  }

  try {
    const res = await fetch('/api/coupon', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: cleanCode }),
    });

    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return {
        ok: false,
        reason: 'UNAVAILABLE',
        messageAr: 'خدمة التحقق من الكوبون تعمل على النسخة المنشورة فقط.',
        messageEn: 'Coupon validation is available on the live site.',
      };
    }

    const data = (await res.json()) as {
      valid?: boolean;
      coupon?: AppliedCoupon;
      reason?: string;
      message_ar?: string;
      message_en?: string;
    };

    if (data.valid && data.coupon) {
      appliedCouponStore.set(data.coupon);
      persistCoupon(data.coupon);
      trackApplyCoupon(data.coupon.code, data.coupon.type, data.coupon.value);
      return { ok: true, coupon: data.coupon };
    }

    return {
      ok: false,
      reason: data.reason || 'INVALID_CODE',
      messageAr: data.message_ar || 'كود الخصم غير صحيح.',
      messageEn: data.message_en || 'Invalid coupon code.',
    };
  } catch {
    return {
      ok: false,
      reason: 'NETWORK_ERROR',
      messageAr: 'تعذّر الاتصال بالخادم، جرّب مرة ثانية.',
      messageEn: 'Network error. Please try again.',
    };
  }
}

export function removeAppliedCoupon() {
  appliedCouponStore.set(null);
  persistCoupon(null);
}

export function hydrateQuoteCart() {
  if (hydrated || typeof window === 'undefined') return;
  hydrated = true;
  quoteCartItems.set(loadInitialItems());

  const cachedCoupon = loadInitialCoupon();
  if (cachedCoupon) {
    appliedCouponStore.set(cachedCoupon);
  }

  // Auto-apply ?coupon=CODE or ?promo=CODE from URL if provided
  try {
    const params = new URLSearchParams(window.location.search);
    const urlCode = (params.get('coupon') || params.get('promo') || '').trim();
    if (urlCode) {
      void applyCouponCode(urlCode);
      return;
    }
  } catch {
    // Ignore malformed URLs
  }

  // Silently re-verify cached coupon so revoked/expired coupons don't persist
  if (cachedCoupon) {
    void applyCouponCode(cachedCoupon.code).then((result) => {
      if (
        !result.ok &&
        result.reason &&
        ['INVALID_CODE', 'EXPIRED', 'INACTIVE'].includes(result.reason)
      ) {
        removeAppliedCoupon();
      }
    });
  }
}

export function openQuoteDrawer() {
  hydrateQuoteCart();
  isQuoteDrawerOpen.set(true);
}

export function closeQuoteDrawer() {
  isQuoteDrawerOpen.set(false);
}

export function addToQuoteCart(item: Omit<QuoteCartItem, 'key'>) {
  hydrateQuoteCart();
  const effectivePrintType: PrintType = item.printable === false ? 'plain' : item.printType;
  const normalizedItem: Omit<QuoteCartItem, 'key'> = {
    ...item,
    printType: effectivePrintType,
  };
  const key = `${normalizedItem.id}::${normalizedItem.printType}::${normalizedItem.optionsSummary || ''}`;
  const current = quoteCartItems.get();
  const existingIdx = current.findIndex((x) => x.key === key);

  let next: QuoteCartItem[];
  if (existingIdx !== -1) {
    next = current.map((x, idx) =>
      idx === existingIdx
        ? {
            ...x,
            quantity: x.quantity + normalizedItem.quantity,
            unitPrice: normalizedItem.unitPrice ?? x.unitPrice,
            originalUnitPrice: normalizedItem.originalUnitPrice ?? x.originalUnitPrice,
            promoName: normalizedItem.promoName ?? x.promoName,
            promoBadge: normalizedItem.promoBadge ?? x.promoBadge,
            promoStackable: normalizedItem.promoStackable ?? x.promoStackable,
            printable: normalizedItem.printable ?? x.printable,
            couponExcluded: normalizedItem.couponExcluded ?? x.couponExcluded,
            couponCodes: normalizedItem.couponCodes ?? x.couponCodes,
          }
        : x
    );
  } else {
    next = [{ ...normalizedItem, key }, ...current];
  }

  quoteCartItems.set(next);
  persistItems(next);
  trackAddToCart({
    id: normalizedItem.id,
    name: normalizedItem.name,
    category: normalizedItem.category,
    price: normalizedItem.unitPrice,
    quantity: normalizedItem.quantity,
    printType: normalizedItem.printType,
    optionsSummary: normalizedItem.optionsSummary,
  });
}

export function updateQuoteItemQty(key: string, quantity: number) {
  const safeQty = Math.max(1, Math.min(99999, Math.floor(quantity || 1)));
  const next = quoteCartItems.get().map((x) => (x.key === key ? { ...x, quantity: safeQty } : x));
  quoteCartItems.set(next);
  persistItems(next);
}

export function updateQuoteItemPrint(key: string, printType: PrintType) {
  const next = quoteCartItems.get().map((x) => {
    if (x.key !== key) return x;
    if (x.printable === false) return { ...x, printType: 'plain' as PrintType };
    return { ...x, printType };
  });
  quoteCartItems.set(next);
  persistItems(next);
}

export function removeQuoteItem(key: string) {
  const next = quoteCartItems.get().filter((x) => x.key !== key);
  quoteCartItems.set(next);
  persistItems(next);
}

export function clearQuoteCart() {
  quoteCartItems.set([]);
  persistItems([]);
}

export function useQuoteCart() {
  const items = useStore(quoteCartItems);
  const isOpen = useStore(isQuoteDrawerOpen);
  const appliedCoupon = useStore(appliedCouponStore);
  const totalCount = items.length;
  return {
    items,
    isOpen,
    totalCount,
    appliedCoupon,
    hydrateQuoteCart,
    openQuoteDrawer,
    closeQuoteDrawer,
    addToQuoteCart,
    updateQuoteItemQty,
    updateQuoteItemPrint,
    removeQuoteItem,
    clearQuoteCart,
    applyCouponCode,
    removeAppliedCoupon,
  };
}
