import type { PagesContext } from '../../_lib/d1';
import { getR2Bucket, type R2Env } from '../../_lib/r2';

/**
 * Public immutable edge-cached media proxy for bound R2 objects (`/api/media/<key>`).
 * Ensures every image uploaded via the integrated Stripe R2 Studio renders immediately
 * even if a custom R2 public domain isn't mapped to that bucket prefix.
 */
export async function onRequestGet(context: PagesContext<R2Env>): Promise<Response> {
  const { env, params } = context;
  const bucket = getR2Bucket(env);
  if (!bucket) {
    return new Response('R2 not configured', { status: 404 });
  }

  const rawPath = params?.path;
  const key = Array.isArray(rawPath)
    ? rawPath.map((s) => decodeURIComponent(s)).join('/')
    : typeof rawPath === 'string'
      ? decodeURIComponent(rawPath)
      : '';

  const cleanKey = key.replace(/^\/+/, '');
  if (!cleanKey || cleanKey.includes('..')) {
    return new Response('Not found', { status: 404 });
  }

  const obj = await bucket.get(cleanKey);
  if (!obj) {
    return new Response('Not found', { status: 404 });
  }

  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  if (!headers.get('Content-Type')) {
    const lower = cleanKey.toLowerCase();
    if (lower.endsWith('.png')) headers.set('Content-Type', 'image/png');
    else if (lower.endsWith('.webp')) headers.set('Content-Type', 'image/webp');
    else if (lower.endsWith('.avif')) headers.set('Content-Type', 'image/avif');
    else if (lower.endsWith('.gif')) headers.set('Content-Type', 'image/gif');
    else if (lower.endsWith('.svg')) headers.set('Content-Type', 'image/svg+xml');
    else headers.set('Content-Type', 'image/jpeg');
  }
  headers.set('ETag', obj.etag);
  headers.set('Cache-Control', 'public, max-age=31536000, immutable');
  headers.set('Access-Control-Allow-Origin', '*');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Content-Security-Policy', "default-src 'none'; sandbox");
  const resolvedType = (headers.get('Content-Type') || '').toLowerCase();
  if (resolvedType.includes('svg') || cleanKey.toLowerCase().endsWith('.svg')) {
    headers.set('Content-Disposition', 'attachment');
  }

  return new Response(obj.body, { status: 200, headers });
}
