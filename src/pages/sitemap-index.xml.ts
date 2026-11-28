import type { APIRoute } from 'astro';
import { SITE_URL } from '@/utils/seo';

export const GET: APIRoute = () => {
  const lastmod = new Date().toISOString().split('T')[0];
  const sitemaps = [
    `${SITE_URL}/sitemap-core.xml`,
    `${SITE_URL}/sitemap-categories.xml`,
    `${SITE_URL}/sitemap-solutions.xml`,
    `${SITE_URL}/sitemap-products.xml`,
  ];

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...sitemaps.map(
      (loc) =>
        `  <sitemap>\n    <loc>${loc}</loc>\n    <lastmod>${lastmod}</lastmod>\n  </sitemap>`
    ),
    '</sitemapindex>',
  ].join('\n');

  return new Response(xml, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
};
