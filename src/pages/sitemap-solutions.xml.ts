import type { APIRoute } from 'astro';
import { CITY_SOLUTIONS } from '@/data/pseo';
import { SITE_URL } from '@/utils/seo';

export const GET: APIRoute = () => {
  const lastmod = new Date().toISOString().split('T')[0];
  const entries: string[] = [];

  for (const city of CITY_SOLUTIONS) {
    const arUrl = `${SITE_URL}/solutions/${city.slug}/`;
    const enUrl = `${SITE_URL}/en/solutions/${city.slug}/`;
    for (const loc of [arUrl, enUrl]) {
      entries.push(
        [
          '  <url>',
          `    <loc>${loc}</loc>`,
          `    <xhtml:link rel="alternate" hreflang="ar" href="${arUrl}" />`,
          `    <xhtml:link rel="alternate" hreflang="en" href="${enUrl}" />`,
          `    <xhtml:link rel="alternate" hreflang="x-default" href="${arUrl}" />`,
          `    <lastmod>${lastmod}</lastmod>`,
          `    <changefreq>monthly</changefreq>`,
          `    <priority>0.85</priority>`,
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
