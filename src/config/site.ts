import settingsData from '../data/settings.json';

export interface BrandConfig {
  name: string;
  subtitle?: string;
  footerDescription?: string;
  factoryName?: string;
  city?: string;
  country?: string;
}

export interface LinksConfig {
  store: string;
  catalog2?: string;
  catalog2_en?: string;
  catalog2_query?: string;
  whatsapp?: string;
  phone?: string;
}

export interface HeroConfig {
  deliveryTime?: string;
  benefits: string[];
}

export interface StatItem {
  value: number;
  suffix?: string;
  label: string;
}

export interface SeoConfig {
  title?: string;
  description?: string;
}

export interface CatalogSettings {
  ignored_columns?: string;
  show_catalog2_nav?: boolean | string;
  catalog2_label_ar?: string;
  catalog2_label_en?: string;
}

export interface CouponsSettings {
  csv_url?: string;
}

export interface SiteConfig {
  brand: BrandConfig;
  links: LinksConfig;
  hero: HeroConfig;
  stats: StatItem[];
  whatsappMessage: string;
  seo: SeoConfig;
  catalog: CatalogSettings;
  coupons?: CouponsSettings;
  ui?: Record<string, string>;
  ui_en?: Record<string, string>;
  reps?: Record<string, string>;
}

declare global {
  interface Window {
    __ACTIVE_WA_NUMBER__?: string;
  }
}

export const SITE_CONFIG = settingsData as unknown as SiteConfig;

export const SECTION_IDS = {
  hero: 'hero',
  clients: 'clients',
  services: 'services',
  packages: 'packages',
  process: 'process',
  cases: 'cases',
  stats: 'stats',
  faq: 'faq',
  cta: 'cta',
} as const;

export type SectionId = keyof typeof SECTION_IDS;

export const normalizeSaudiPhone = (phone: string): string => {
  let cleaned = phone.replace(/\D/g, '');
  if (cleaned.startsWith('00')) {
    cleaned = cleaned.substring(2);
  }
  if (cleaned.startsWith('05') && cleaned.length === 10) {
    cleaned = '966' + cleaned.substring(1);
  } else if (cleaned.startsWith('5') && cleaned.length === 9) {
    cleaned = '966' + cleaned;
  }
  return cleaned;
};

export interface LiveRepOverride {
  phone: string;
  name?: string;
  active: boolean;
  showInQr?: boolean;
  qrName?: string;
  qrRole?: string;
  qrOrder?: number;
}

let liveRepsOverrides: Record<string, LiveRepOverride> = {};

function getEffectiveActiveReps(): Record<string, string> {
  const merged: Record<string, string> = {};
  const staticReps = SITE_CONFIG.reps;
  if (staticReps && typeof staticReps === 'object') {
    for (const [k, v] of Object.entries(staticReps)) {
      if (k.trim() && typeof v === 'string' && v.trim()) {
        merged[k.trim().toLowerCase()] = normalizeSaudiPhone(v.trim());
      }
    }
  }
  for (const [k, ov] of Object.entries(liveRepsOverrides)) {
    const cleanKey = k.trim().toLowerCase();
    if (!cleanKey) continue;
    if (ov.active === false) {
      delete merged[cleanKey];
    } else if (ov.phone && ov.phone.trim()) {
      merged[cleanKey] = normalizeSaudiPhone(ov.phone.trim());
    }
  }
  return merged;
}

/**
 * Applies live D1 rep overrides (added, updated, or deactivated reps) and immediately
 * notifies all WhatsApp buttons and components using `useRepNumber()`.
 */
export const setLiveRepsOverrides = (reps: Record<string, LiveRepOverride>): void => {
  liveRepsOverrides = reps && typeof reps === 'object' ? { ...reps } : {};
  if (typeof window === 'undefined') return;
  try {
    const activeNum = getRepNumber();
    window.__ACTIVE_WA_NUMBER__ = activeNum;
    window.dispatchEvent(new CustomEvent('sales-rep-updated', { detail: { phoneNumber: activeNum } }));
  } catch {
    // ignore storage/dispatch errors
  }
};

/**
 * Resolves a rep identifier strictly against the allowlisted active reps map
 * (static SITE_CONFIG.reps merged with live D1 overrides).
 * Rejects disabled or unknown phone numbers to prevent lead-hijacking via crafted URLs.
 */
export const resolveKnownRepPhone = (repId?: string | null): string | null => {
  if (!repId || !repId.trim()) return null;
  const reps = getEffectiveActiveReps();
  if (Object.keys(reps).length === 0) return null;

  const trimmed = repId.trim();
  const lowerId = trimmed.toLowerCase();

  // 1. Exact match by rep key (case-insensitive)
  if (reps[lowerId]) {
    return reps[lowerId];
  }

  // 2. Match by known rep phone number (exact or suffix match)
  const normalizedInput = normalizeSaudiPhone(trimmed);
  if (normalizedInput.length >= 9) {
    for (const normVal of Object.values(reps)) {
      if (normVal === normalizedInput || normVal.endsWith(normalizedInput)) {
        return normVal;
      }
    }
  }

  return null;
};

export const getRepFromUrlOrStorage = (): string | null => {
  if (typeof window === 'undefined') return null;
  try {
    const params = new URLSearchParams(window.location.search);
    let rep =
      params.get('rep') ||
      params.get('phone') ||
      params.get('wa') ||
      params.get('num') ||
      params.get('id');

    // Support bare query strings like ?busultan
    if (!rep && window.location.search.length > 1) {
      for (const [key, val] of params.entries()) {
        const cleanKey = key.trim();
        if (!val && cleanKey && !['cat', 'catalog', 'type', 'coupon', 'promo'].includes(cleanKey.toLowerCase())) {
          rep = cleanKey;
          break;
        }
      }
    }

    if (rep && rep.trim()) {
      const cleanRep = rep.trim();
      // Only persist allowlisted reps to localStorage
      if (resolveKnownRepPhone(cleanRep)) {
        localStorage.setItem('sales_rep', cleanRep);
        return cleanRep;
      }
    }

    const stored = localStorage.getItem('sales_rep');
    if (stored && resolveKnownRepPhone(stored)) {
      return stored;
    }
    if (stored) {
      localStorage.removeItem('sales_rep');
    }
    return null;
  } catch {
    return null;
  }
};

export const getRepNumber = (repId?: string | null): string => {
  const resolvedId = repId && repId.trim() ? repId.trim() : getRepFromUrlOrStorage();
  const syncWindowActive = (num: string): string => {
    if (!repId && typeof window !== 'undefined' && num) {
      window.__ACTIVE_WA_NUMBER__ = num;
    }
    return num;
  };

  const knownPhone = resolveKnownRepPhone(resolvedId);
  if (knownPhone) {
    return syncWindowActive(knownPhone);
  }

  if (!repId && typeof window !== 'undefined' && window.__ACTIVE_WA_NUMBER__) {
    const activeFromWindow = resolveKnownRepPhone(window.__ACTIVE_WA_NUMBER__);
    if (activeFromWindow) {
      return activeFromWindow;
    }
  }

  return normalizeSaudiPhone(SITE_CONFIG.links?.whatsapp || '966542966582');
};

export const formatDisplayPhone = (whatsappNumber?: string): string => {
  const num = whatsappNumber || getRepNumber();
  if (num.startsWith('966') && num.length === 12) {
    return '0' + num.substring(3);
  }
  return num || SITE_CONFIG.links?.phone || '';
};

export const isCatalog2VisibleInNav = (): boolean => {
  const raw = SITE_CONFIG.catalog?.show_catalog2_nav;
  if (typeof raw === 'boolean') return raw;
  const normalized = String(raw ?? '').trim().toLowerCase();
  return ['true', '1', 'yes', 'on', 'نعم', 'تشغيل'].includes(normalized);
};

export const getCatalog2Label = (lang: 'ar' | 'en' = 'ar'): string => {
  if (lang === 'en') {
    return SITE_CONFIG.catalog?.catalog2_label_en?.trim() || 'Wholesale Catalog';
  }
  return SITE_CONFIG.catalog?.catalog2_label_ar?.trim() || 'كتالوج الجملة';
};
