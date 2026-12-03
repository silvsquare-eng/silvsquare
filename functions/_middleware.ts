interface MiddlewareContext {
  request: Request;
  env: {
    ASSETS?: { fetch: (input: RequestInfo | URL) => Promise<Response> };
  };
  next: () => Promise<Response>;
}

const ALLOWED_QR_HOST_PREFIXES = ['/qr/', '/_astro/', '/api/overrides', '/cdn-cgi/'];
const ALLOWED_QR_HOST_EXACT = new Set(['/logo.jpg', '/favicon.ico', '/favicon.svg']);

/**
 * Dedicated handler when `qr.silvsquare.com` (or any `qr.*` subdomain) is bound
 * directly to the main `silvsquare` Cloudflare Pages project:
 * - `/` or `/index.html` serves the live `/qr/` page directly (preserving `?rep=...`)
 * - `/qr` or `/qr/` redirects 301 to `/` on the QR domain
 * - `/robots.txt` restricts crawling on `qr.*` to the barcode page only (prevents duplicate catalog SEO)
 * - Any other route (e.g. `/catalog/`, `/admin/`) 301-redirects to `https://catalog.silvsquare.com`
 */
export async function onRequest(context: MiddlewareContext): Promise<Response> {
  const url = new URL(context.request.url);
  const host = url.hostname.toLowerCase();

  if (!host.startsWith('qr.')) {
    return context.next();
  }

  const path = url.pathname;

  if (path === '/robots.txt') {
    return new Response('User-agent: *\nAllow: /$\nDisallow: /catalog/\nDisallow: /catalog2/\nDisallow: /en/\nDisallow: /admin/\nDisallow: /api/\n', {
      status: 200,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'public, max-age=3600',
      },
    });
  }

  if (path === '/' || path === '/index.html') {
    const rewritten = new URL(`/qr/${url.search}`, url.origin);
    if (context.env.ASSETS) {
      return context.env.ASSETS.fetch(new Request(rewritten.toString(), context.request));
    }
    return Response.redirect(`https://catalog.silvsquare.com/qr/${url.search}`, 301);
  }

  if (path === '/qr' || path === '/qr/') {
    return Response.redirect(`${url.origin}/${url.search}`, 301);
  }

  if (
    ALLOWED_QR_HOST_EXACT.has(path) ||
    ALLOWED_QR_HOST_PREFIXES.some((prefix) => path.startsWith(prefix))
  ) {
    return context.next();
  }

  return Response.redirect(`https://catalog.silvsquare.com${path}${url.search}`, 301);
}
