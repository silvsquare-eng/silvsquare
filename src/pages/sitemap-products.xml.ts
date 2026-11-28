import type { APIRoute } from 'astro';
import catalogData from '@/data/catalog.json';
import catalog2Data from '@/data/catalog2.json';
import { SITE_URL } from '@/utils/seo';

function escapeXml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export const GET: APIRoute = () => {
  const lastmod = new Date().toISOString().split('T')[0];
  const entries: string[] = [];
  const seenIds = new Set<string>();

  for (const product of [...catalogData, ...catalog2Data]) {
    if (!product?.id || seenIds.has(product.id)) continue;
    seenIds.add(product.id);

    const encodedId = encodeURIComponent(product.id);
    const arUrl = escapeXml(`${SITE_URL}/catalog/${encodedId}/`);
    const enUrl = escapeXml(`${SITE_URL}/en/catalog/${encodedId}/`);
    const imgUrl =
      typeof product.main_image === 'string' && product.main_image.startsWith('http')
        ? escapeXml(product.main_image)
        : '';

    const arImgXml = imgUrl
      ? `    <image:image>\n      <image:loc>${imgUrl}</image:loc>\n      <image:title>${escapeXml(product.name)}</image:title>\n    </image:image>`
      : '';
    const enImgXml = imgUrl
      ? `    <image:image>\n      <image:loc>${imgUrl}</image:loc>\n      <image:title>${escapeXml(product.name_en || product.name)}</image:title>\n    </image:image>`
      : '';

    entries.push(
      [
        '  <url>',
        `    <loc>${arUrl}</loc>`,
        `    <xhtml:link rel="alternate" hreflang="ar" href="${arUrl}" />`,
        `    <xhtml:link rel="alternate" hreflang="en" href="${enUrl}" />`,
        `    <xhtml:link rel="alternate" hreflang="x-default" href="${arUrl}" />`,
        `    <lastmod>${lastmod}</lastmod>`,
        `    <changefreq>weekly</changefreq>`,
        `    <priority>0.8</priority>`,
        arImgXml,
        '  </url>',
      ]
        .filter(Boolean)
        .join('\n')
    );

    entries.push(
      [
        '  <url>',
        `    <loc>${enUrl}</loc>`,
        `    <xhtml:link rel="alternate" hreflang="ar" href="${arUrl}" />`,
        `    <xhtml:link rel="alternate" hreflang="en" href="${enUrl}" />`,
        `    <xhtml:link rel="alternate" hreflang="x-default" href="${arUrl}" />`,
        `    <lastmod>${lastmod}</lastmod>`,
        `    <changefreq>weekly</changefreq>`,
        `    <priority>0.8</priority>`,
        enImgXml,
        '  </url>',
      ]
        .filter(Boolean)
        .join('\n')
    );
  }

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"',
    '        xmlns:xhtml="http://www.w3.org/1999/xhtml"',
    '        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">',
    ...entries,
    '</urlset>',
  ].join('\n');

  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
