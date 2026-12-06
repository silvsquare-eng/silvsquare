import { jsonResponse, timingSafeEqual, type PagesContext } from '../../_lib/d1';
import {
  isLocalhostRequest,
  normalizeTeamOrigin,
  parseAllowedAudiences,
  verifyCloudflareAccessJwt,
} from '../../_lib/accessAuth';

export async function onRequest(context: PagesContext): Promise<Response> {
  const { request, env } = context;

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204 });
  }

  const expectedSecret = (env.ADMIN_API_SECRET || '').trim();
  const hasAccessJwtConfig = Boolean(
    normalizeTeamOrigin(env.CF_ACCESS_TEAM_DOMAIN) && parseAllowedAudiences(env.CF_ACCESS_AUD).length > 0
  );

  // 1) Allow valid X-Admin-Key whenever ADMIN_API_SECRET is configured
  if (expectedSecret) {
    const provided = (request.headers.get('X-Admin-Key') || '').trim();
    if (provided && (await timingSafeEqual(provided, expectedSecret))) {
      return context.next();
    }
  }

  // 2) Cryptographically verify Cloudflare Access JWT (RS256 against team JWKS + AUD)
  if (hasAccessJwtConfig) {
    const verified = await verifyCloudflareAccessJwt(request, env);
    if (verified.ok) {
      return context.next();
    }
  }

  // 3) Allow local development on loopback only when no auth secrets are configured
  if (isLocalhostRequest(request) && !expectedSecret && !hasAccessJwtConfig) {
    return context.next();
  }

  // 4) Fail closed in production/preview if neither auth mechanism is configured
  if (!expectedSecret && !hasAccessJwtConfig) {
    return jsonResponse(
      {
        ok: false,
        error: 'AUTH_NOT_CONFIGURED',
        message:
          'حماية لوحة التحكم غير مكتملة: أضف CF_ACCESS_TEAM_DOMAIN و CF_ACCESS_AUD (أو ADMIN_API_SECRET) في Cloudflare Pages > Settings > Variables and secrets.',
      },
      503
    );
  }

  return jsonResponse(
    {
      ok: false,
      error: 'UNAUTHORIZED',
      message: 'مطلوب مصادقة الإدارة الصالحة (Cloudflare Access JWT أو مفتاح الإدارة).',
    },
    401
  );
}
