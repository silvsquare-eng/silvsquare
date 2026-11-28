import type { APIRoute } from 'astro';
import catalogData from '@/data/catalog.json';
import { toCatalogSummary, type RawCatalogProduct } from '@/utils/catalogSummary';

export const GET: APIRoute = () => {
  const ar = (catalogData as RawCatalogProduct[]).map((p) => toCatalogSummary(p, 'ar'));
  const en = (catalogData as RawCatalogProduct[]).map((p) => toCatalogSummary(p, 'en'));
  return new Response(JSON.stringify({ ar, en }), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
};
