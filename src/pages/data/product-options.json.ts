import type { APIRoute } from 'astro';
import catalog1 from '@/data/catalog.json';
import catalog2 from '@/data/catalog2.json';

interface RawOptProduct {
  id?: string;
  options?: Record<string, string[]>;
}

export const GET: APIRoute = () => {
  const map: Record<string, Record<string, string[]>> = {};
  for (const list of [catalog1 as RawOptProduct[], catalog2 as RawOptProduct[]]) {
    if (!Array.isArray(list)) continue;
    for (const p of list) {
      if (!p?.id || !p.options || typeof p.options !== 'object') continue;
      const cleaned: Record<string, string[]> = {};
      for (const [k, vals] of Object.entries(p.options)) {
        const arr = Array.isArray(vals) ? vals.map((v) => String(v).trim()).filter(Boolean) : [];
        if (arr.length > 0) cleaned[k] = arr;
      }
      if (Object.keys(cleaned).length > 0) {
        map[p.id] = cleaned;
      }
    }
  }
  return new Response(JSON.stringify(map), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
};
