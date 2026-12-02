import { atom } from 'nanostores';
import { useStore } from '@nanostores/react';
import { useEffect } from 'react';

export interface ProductOverride {
  p?: number | null; // base_price
  pr?: boolean;      // printable (false when disabled)
  ex?: boolean;      // coupon_excluded
  h?: boolean;       // hidden (active = 0)
  img?: string;      // live R2 main_image
  imgs?: string[];   // live R2 additional_images
}

export interface LiveOverridesState {
  loaded: boolean;
  source: 'none' | 'static' | 'd1' | 'fallback';
  products: Record<string, ProductOverride>;
  settings: Record<string, string>;
}

export const liveOverridesStore = atom<LiveOverridesState>({
  loaded: false,
  source: 'none',
  products: {},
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
        settings?: Record<string, string>;
      };
      if (data?.ok) {
        liveOverridesStore.set({
          loaded: true,
          source: data.source || 'static',
          products: data.products || {},
          settings: data.settings || {},
        });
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
