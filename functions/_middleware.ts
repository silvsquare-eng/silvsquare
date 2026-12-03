interface MiddlewareContext {
  request: Request;
  env: {
    ASSETS?: { fetch: (input: RequestInfo | URL) => Promise<Response> };
  };
  next: () => Promise<Response>;
}

/**
 * Allows binding a dedicated QR domain (e.g. qr.silvsquare.com) directly onto
 * the main silvsquare Pages project so visiting https://qr.silvsquare.com/
 * (with or without ?rep=...) serves the live /qr/ barcode page seamlessly.
 */
export async function onRequest(context: MiddlewareContext): Promise<Response> {
  const url = new URL(context.request.url);
  const host = url.hostname.toLowerCase();

  if (host.startsWith('qr.') && (url.pathname === '/' || url.pathname === '/index.html')) {
    const rewritten = new URL(`/qr/${url.search}`, url.origin);
    if (context.env.ASSETS) {
      return context.env.ASSETS.fetch(new Request(rewritten.toString(), context.request));
    }
    return Response.redirect(`https://catalog.silvsquare.com/qr/${url.search}`, 301);
  }

  return context.next();
}
