import type { APIRoute } from 'astro';
import catalog2Data from '@/data/catalog2.json';
import { toCatalogSummary, type RawCatalogProduct } from '@/utils/catalogSummary';

export const GET: APIRoute = () => {
  const ar = (catalog2Data as RawCatalogProduct[]).map((p) => toCatalogSummary(p, 'ar'));
  const en = (catalog2Data as RawCatalogProduct[]).map((p) => toCatalogSummary(p, 'en'));
  return new Response(JSON.stringify({ ar, en }), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
};
