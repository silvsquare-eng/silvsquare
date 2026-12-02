import { jsonResponse, timingSafeEqual, type PagesContext } from '../../_lib/d1';

export async function onRequest(context: PagesContext): Promise<Response> {
  const { request, env } = context;

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204 });
  }

  const cfAccessEmail = request.headers.get('Cf-Access-Authenticated-User-Email');
  const expectedSecret = (env.ADMIN_API_SECRET || '').trim();

  // If ADMIN_API_SECRET is configured, require either Cloudflare Access OR a valid X-Admin-Key
  if (expectedSecret && !cfAccessEmail) {
    const provided = (request.headers.get('X-Admin-Key') || '').trim();
    if (!provided || !(await timingSafeEqual(provided, expectedSecret))) {
      return jsonResponse(
        {
          ok: false,
          error: 'UNAUTHORIZED',
          message: 'مطلوب مصادقة الإدارة (Cloudflare Access أو مفتاح الإدارة).',
        },
        401
      );
    }
  }

  return context.next();
}
