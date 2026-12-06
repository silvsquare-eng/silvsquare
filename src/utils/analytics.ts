declare global {
  interface Window {
    dataLayer?: Record<string, unknown>[];
    gtag?: (...args: unknown[]) => void;
    ssTrackEvent?: (eventName: string, params?: Record<string, unknown>) => void;
  }
}

export function trackEvent(eventName: string, params: Record<string, unknown> = {}): void {
  if (typeof window === 'undefined') return;
  try {
    if (typeof window.ssTrackEvent === 'function') {
      window.ssTrackEvent(eventName, params);
      return;
    }
    if (typeof window.gtag === 'function') {
      window.gtag('event', eventName, params);
    } else if (Array.isArray(window.dataLayer)) {
      window.dataLayer.push({ event: eventName, ...params });
    }
  } catch {
    // Ignore analytics errors (e.g., ad blockers)
  }
}

export function trackViewItem(item: {
  id: string;
  name: string;
  category?: string;
  price?: number;
  lang?: 'ar' | 'en';
}): void {
  const numericPrice = typeof item.price === 'number' && Number.isFinite(item.price) && item.price > 0 ? item.price : undefined;
  trackEvent('view_item', {
    currency: 'SAR',
    ...(numericPrice ? { value: numericPrice } : {}),
    language: item.lang || 'ar',
    items: [
      {
        item_id: item.id,
        item_name: item.name,
        item_category: item.category || '',
        ...(numericPrice ? { price: numericPrice } : {}),
        quantity: 1,
      },
    ],
  });
}

export function trackAddToCart(item: {
  id: string;
  name: string;
  category?: string;
  price?: number;
  quantity: number;
  printType?: string;
  optionsSummary?: string;
}): void {
  const numericPrice = typeof item.price === 'number' && Number.isFinite(item.price) && item.price > 0 ? item.price : undefined;
  const qty = Math.max(1, item.quantity || 1);
  trackEvent('add_to_cart', {
    currency: 'SAR',
    ...(numericPrice ? { value: Math.round(numericPrice * qty * 100) / 100 } : {}),
    print_type: item.printType || 'plain',
    items: [
      {
        item_id: item.id,
        item_name: item.name,
        item_category: item.category || '',
        item_variant: item.optionsSummary || item.printType || '',
        ...(numericPrice ? { price: numericPrice } : {}),
        quantity: qty,
      },
    ],
  });
}

export function trackApplyCoupon(code: string, type: string, value: number): void {
  trackEvent('apply_coupon', {
    coupon: code,
    discount_type: type,
    discount_value: value,
    currency: 'SAR',
  });
}
