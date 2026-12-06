import type { AdminEnv } from './d1';

interface AccessJwk extends JsonWebKey {
  kid?: string;
  kty?: string;
  alg?: string;
  use?: string;
}

interface CertsResponse {
  keys?: AccessJwk[];
}

interface CachedJwks {
  keys: AccessJwk[];
  fetchedAt: number;
}

export interface AccessVerificationResult {
  ok: boolean;
  email: string | null;
  reason?: string;
}

const JWKS_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const CLOCK_SKEW_SECONDS = 60;
const jwksCache = new Map<string, CachedJwks>();

/**
 * Normalizes CF_ACCESS_TEAM_DOMAIN to `https://<team>.cloudflareaccess.com`.
 * Rejects non-Cloudflare Access domains to prevent SSRF.
 */
export function normalizeTeamOrigin(raw?: string): string | null {
  const trimmed = (raw || '').trim().replace(/\/+$/, '');
  if (!trimmed) return null;

  let candidate = trimmed;
  if (!candidate.includes('://')) {
    candidate = candidate.includes('.')
      ? `https://${candidate}`
      : `https://${candidate}.cloudflareaccess.com`;
  }

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();
    if (!host.endsWith('.cloudflareaccess.com') || host.length <= '.cloudflareaccess.com'.length) {
      return null;
    }
    return `https://${host}`;
  } catch {
    return null;
  }
}

export function parseAllowedAudiences(raw?: string): string[] {
  if (!raw) return [];
  return raw
    .split(/[\s,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function extractAccessJwt(request: Request): string {
  const headerJwt = (request.headers.get('Cf-Access-Jwt-Assertion') || '').trim();
  if (headerJwt) return headerJwt;

  const cookie = request.headers.get('Cookie') || '';
  const match = cookie.match(/(?:^|;\s*)CF_Authorization=([^;]+)/);
  return match ? match[1].trim() : '';
}

function base64UrlToUint8Array(segment: string): Uint8Array {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function decodeJwtPart<T>(segment: string): T | null {
  try {
    const bytes = base64UrlToUint8Array(segment);
    const text = new TextDecoder().decode(bytes);
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

async function fetchAccessJwks(teamOrigin: string, forceRefresh = false): Promise<AccessJwk[]> {
  const now = Date.now();
  const cached = jwksCache.get(teamOrigin);
  if (!forceRefresh && cached && now - cached.fetchedAt < JWKS_CACHE_TTL_MS) {
    return cached.keys;
  }

  const res = await fetch(`${teamOrigin}/cdn-cgi/access/certs`, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch Cloudflare Access certs (HTTP ${res.status})`);
  }
  const data = (await res.json()) as CertsResponse;
  const keys = Array.isArray(data.keys) ? data.keys : [];
  jwksCache.set(teamOrigin, { keys, fetchedAt: now });
  return keys;
}

/**
 * Cryptographically validates a Cloudflare Access JWT (RS256) against the
 * configured `CF_ACCESS_TEAM_DOMAIN` JWKS endpoint and `CF_ACCESS_AUD` tags.
 */
export async function verifyCloudflareAccessJwt(
  request: Request,
  env: AdminEnv
): Promise<AccessVerificationResult> {
  const teamOrigin = normalizeTeamOrigin(env.CF_ACCESS_TEAM_DOMAIN);
  const allowedAuds = parseAllowedAudiences(env.CF_ACCESS_AUD);

  if (!teamOrigin || allowedAuds.length === 0) {
    return { ok: false, email: null, reason: 'ACCESS_JWT_NOT_CONFIGURED' };
  }

  const token = extractAccessJwt(request);
  if (!token) {
    return { ok: false, email: null, reason: 'MISSING_JWT' };
  }

  const parts = token.split('.');
  if (parts.length !== 3) {
    return { ok: false, email: null, reason: 'MALFORMED_JWT' };
  }

  const [headerSeg, payloadSeg, sigSeg] = parts;
  const header = decodeJwtPart<{ alg?: string; kid?: string }>(headerSeg);
  const payload = decodeJwtPart<{
    aud?: string | string[];
    iss?: string;
    exp?: number;
    nbf?: number;
    email?: string;
    sub?: string;
  }>(payloadSeg);

  if (!header || !payload || header.alg !== 'RS256' || !header.kid) {
    return { ok: false, email: null, reason: 'INVALID_JWT_HEADER' };
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== 'number' || payload.exp + CLOCK_SKEW_SECONDS < nowSec) {
    return { ok: false, email: null, reason: 'JWT_EXPIRED' };
  }
  if (typeof payload.nbf === 'number' && payload.nbf - CLOCK_SKEW_SECONDS > nowSec) {
    return { ok: false, email: null, reason: 'JWT_NOT_YET_VALID' };
  }

  const normalizedIss = (payload.iss || '').trim().replace(/\/+$/, '');
  if (normalizedIss !== teamOrigin) {
    return { ok: false, email: null, reason: 'INVALID_ISSUER' };
  }

  const tokenAuds = Array.isArray(payload.aud)
    ? payload.aud
    : typeof payload.aud === 'string'
      ? [payload.aud]
      : [];
  const audMatched = tokenAuds.some((a) => allowedAuds.includes(a));
  if (!audMatched) {
    return { ok: false, email: null, reason: 'INVALID_AUDIENCE' };
  }

  try {
    let keys = await fetchAccessJwks(teamOrigin, false);
    let jwk = keys.find((k) => k.kid === header.kid && k.kty === 'RSA');

    // Retry once on key rotation if kid wasn't in cached keyset
    if (!jwk) {
      keys = await fetchAccessJwks(teamOrigin, true);
      jwk = keys.find((k) => k.kid === header.kid && k.kty === 'RSA');
    }

    if (!jwk) {
      return { ok: false, email: null, reason: 'SIGNING_KEY_NOT_FOUND' };
    }

    const cryptoKey = await crypto.subtle.importKey(
      'jwk',
      jwk,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify']
    );

    const signingInput = new TextEncoder().encode(`${headerSeg}.${payloadSeg}`);
    const signature = base64UrlToUint8Array(sigSeg);
    const valid = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', cryptoKey, signature, signingInput);

    if (!valid) {
      return { ok: false, email: null, reason: 'INVALID_SIGNATURE' };
    }

    return {
      ok: true,
      email: (payload.email || '').trim() || null,
    };
  } catch {
    return { ok: false, email: null, reason: 'JWKS_VERIFICATION_ERROR' };
  }
}

export function isLocalhostRequest(request: Request): boolean {
  try {
    const host = new URL(request.url).hostname.toLowerCase();
    return host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
  } catch {
    return false;
  }
}
