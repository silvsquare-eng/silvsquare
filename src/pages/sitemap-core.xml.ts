import type { APIRoute } from 'astro';
import { SITE_URL } from '@/utils/seo';

function entry(arPath: string, enPath: string, priority: string, changefreq: string, lastmod: string): string[] {
  const arUrl = `${SITE_URL}${arPath}`;
  const enUrl = `${SITE_URL}${enPath}`;
  return [arUrl, enUrl].map((loc) =>
    [
      '  <url>',
      `    <loc>${loc}</loc>`,
      `    <xhtml:link rel="alternate" hreflang="ar" href="${arUrl}" />`,
      `    <xhtml:link rel="alternate" hreflang="en" href="${enUrl}" />`,
      `    <xhtml:link rel="alternate" hreflang="x-default" href="${arUrl}" />`,
      `    <lastmod>${lastmod}</lastmod>`,
      `    <changefreq>${changefreq}</changefreq>`,
      `    <priority>${priority}</priority>`,
      '  </url>',
    ].join('\n')
  );
}

export const GET: APIRoute = () => {
  const lastmod = new Date().toISOString().split('T')[0];
  const entries = [
    ...entry('/', '/en/', '1.0', 'weekly', lastmod),
    ...entry('/catalog/', '/en/catalog/', '0.9', 'weekly', lastmod),
    ...entry('/catalog2/', '/en/catalog2/', '0.9', 'weekly', lastmod),
    ...entry('/privacy/', '/en/privacy/', '0.3', 'yearly', lastmod),
    ...entry('/terms/', '/en/terms/', '0.3', 'yearly', lastmod),
  ];

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"',
    '        xmlns:xhtml="http://www.w3.org/1999/xhtml">',
    ...entries,
    '</urlset>',
  ].join('\n');

  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
