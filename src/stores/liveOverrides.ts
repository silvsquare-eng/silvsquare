import { atom } from 'nanostores';
import { useStore } from '@nanostores/react';
import { useEffect } from 'react';
import type { ActivePromotion } from '@/utils/pricing';
import { setLiveRepsOverrides, type LiveRepOverride } from '@/config/site';

export interface ProductOverride {
  p?: number | null;              // base_price
  op?: Record<string, number>;    // option_prices
  so?: number;                    // sort_order (1-based)
  pr?: boolean;                   // printable (false when disabled)
  ex?: boolean;                   // coupon_excluded
  h?: boolean;                    // hidden (active = 0 / unpublished)
  cg?: number;                    // catalog_group override (1 or 2)
  img?: string;                   // live R2 main_image
  imgs?: string[];                // live R2 additional_images
}

export interface MovedProductSummary {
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
}

export interface LiveOverridesState {
  loaded: boolean;
  source: 'none' | 'static' | 'd1' | 'fallback';
  products: Record<string, ProductOverride>;
  moved: MovedProductSummary[];
  promotions: ActivePromotion[];
  reps: Record<string, LiveRepOverride>;
  settings: Record<string, string>;
}

export const liveOverridesStore = atom<LiveOverridesState>({
  loaded: false,
  source: 'none',
  products: {},
  moved: [],
  promotions: [],
  reps: {},
  settings: {},
});

let fetchPromise: Promise<void> | null = null;

export function ensureLiveOverridesLoaded(): void {
  if (typeof window === 'undefined' || fetchPromise) return;
  fetchPromise = (async () => {
    try {
      const res = await fetch('/api/overrides');
      const ct = res.headers.get('content-type') || '';
      if (!res.ok || !ct.includes('application/json')) return;
      const data = (await res.json()) as {
        ok?: boolean;
        source?: 'static' | 'd1' | 'fallback';
        products?: Record<string, ProductOverride>;
        moved?: MovedProductSummary[];
        promotions?: ActivePromotion[];
        reps?: Record<string, LiveRepOverride>;
        settings?: Record<string, string>;
      };
      if (data?.ok) {
        const reps = data.reps && typeof data.reps === 'object' ? data.reps : {};
        liveOverridesStore.set({
          loaded: true,
          source: data.source || 'static',
          products: data.products || {},
          moved: Array.isArray(data.moved) ? data.moved : [],
          promotions: Array.isArray(data.promotions) ? data.promotions : [],
          reps,
          settings: data.settings || {},
        });
        if (Object.keys(reps).length > 0) {
          setLiveRepsOverrides(reps);
        }
      }
    } catch {
      // Keep static data gracefully offline or during local astro dev
    }
  })();
}

export function useLiveOverrides() {
  const state = useStore(liveOverridesStore);
  useEffect(() => {
    ensureLiveOverridesLoaded();
  }, []);
  return state;
}
