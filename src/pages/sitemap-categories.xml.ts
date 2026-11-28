import type { APIRoute } from 'astro';
import { CANONICAL_CATEGORIES } from '@/data/categories';
import { SITE_URL } from '@/utils/seo';

export const GET: APIRoute = () => {
  const lastmod = new Date().toISOString().split('T')[0];
  const entries: string[] = [];

  for (const cat of CANONICAL_CATEGORIES) {
    const arUrl = `${SITE_URL}/category/${cat.slug}/`;
    const enUrl = `${SITE_URL}/en/category/${cat.slug}/`;
    for (const loc of [arUrl, enUrl]) {
      entries.push(
        [
          '  <url>',
          `    <loc>${loc}</loc>`,
          `    <xhtml:link rel="alternate" hreflang="ar" href="${arUrl}" />`,
          `    <xhtml:link rel="alternate" hreflang="en" href="${enUrl}" />`,
          `    <xhtml:link rel="alternate" hreflang="x-default" href="${arUrl}" />`,
          `    <lastmod>${lastmod}</lastmod>`,
          `    <changefreq>weekly</changefreq>`,
          `    <priority>0.9</priority>`,
          '  </url>',
        ].join('\n')
      );
    }
  }

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"',
    '        xmlns:xhtml="http://www.w3.org/1999/xhtml">',
    ...entries,
    '</urlset>',
  ].join('\n');

  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
