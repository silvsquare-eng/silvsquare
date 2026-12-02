export interface R2ObjectMeta {
  key: string;
  size: number;
  etag: string;
  uploaded: Date;
  httpMetadata?: { contentType?: string; cacheControl?: string };
}

export interface R2ObjectBody extends R2ObjectMeta {
  body: ReadableStream;
  writeHttpMetadata(headers: Headers): void;
}

export interface R2ListResult {
  objects: R2ObjectMeta[];
  truncated: boolean;
  cursor?: string;
  delimitedPrefixes: string[];
}

export interface R2Bucket {
  list(options?: {
    prefix?: string;
    delimiter?: string;
    limit?: number;
    cursor?: string;
  }): Promise<R2ListResult>;
  get(key: string): Promise<R2ObjectBody | null>;
  put(
    key: string,
    value: ReadableStream | ArrayBuffer | ArrayBufferView | string | Blob,
    options?: {
      httpMetadata?: { contentType?: string; cacheControl?: string };
      customMetadata?: Record<string, string>;
    }
  ): Promise<R2ObjectMeta | null>;
  delete(keys: string | string[]): Promise<void>;
}

export interface R2Env {
  R2?: R2Bucket;
  MEDIA?: R2Bucket;
  R2_BUCKET?: R2Bucket;
  BUCKET?: R2Bucket;
  SILVSQUARE_R2?: R2Bucket;
  'silvsquare-r2'?: R2Bucket;
  silvsquaresa?: R2Bucket;
  R2_PUBLIC_BASE_URL?: string;
  R2_DEFAULT_PREFIX?: string;
  [key: string]: unknown;
}

function isR2BucketLike(val: unknown): val is R2Bucket {
  if (!val || typeof val !== 'object') return false;
  const candidate = val as Record<string, unknown>;
  return (
    typeof candidate.list === 'function' &&
    typeof candidate.put === 'function' &&
    typeof candidate.get === 'function' &&
    typeof candidate.delete === 'function'
  );
}

/**
 * Resolves the bound Cloudflare R2 bucket regardless of whether the owner named
 * the Pages binding `R2`, `MEDIA`, `R2_BUCKET`, `silvsquaresa`, or any other name.
 */
export function getR2Bucket(env: R2Env): R2Bucket | undefined {
  const preferred = [
    env.R2,
    env.MEDIA,
    env.R2_BUCKET,
    env.BUCKET,
    env.SILVSQUARE_R2,
    env['silvsquare-r2'],
    env.silvsquaresa,
  ];
  for (const b of preferred) {
    if (isR2BucketLike(b)) return b;
  }
  for (const val of Object.values(env)) {
    if (isR2BucketLike(val)) return val;
  }
  return undefined;
}

/**
 * Builds the public URL for an R2 object key.
 * Uses `R2_PUBLIC_BASE_URL` if configured; otherwise serves cleanly through
 * our immutable edge-cached `/api/media/<key>` proxy (guaranteed to work for
 * any bound bucket without extra CORS/domain setup) OR `r2.silvsquare.com/file/<key>`
 * when matching the legacy r2-studio prefix structure.
 */
export function buildR2PublicUrl(key: string, env: R2Env, origin?: string): string {
  const cleanKey = key.replace(/^\/+/, '');
  const encodedKey = cleanKey
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');

  const explicitBase = (env.R2_PUBLIC_BASE_URL || '').trim().replace(/\/+$/, '');
  if (explicitBase) {
    return `${explicitBase}/${encodedKey}`;
  }

  // Legacy r2-studio structure uses `silvsquaresa/...` or `typespastry/...` under https://r2.silvsquare.com/file/
  if (cleanKey.startsWith('silvsquaresa/') || cleanKey.startsWith('typespastry/')) {
    return `https://r2.silvsquare.com/file/${encodedKey}`;
  }

  // Universal fallback: served directly from the bound R2 bucket via /api/media/ with 1-year immutable cache
  const baseOrigin = origin ? origin.replace(/\/+$/, '') : 'https://catalog.silvsquare.com';
  return `${baseOrigin}/api/media/${encodedKey}`;
}

export function sanitizeUploadFilename(name: string): string {
  const trimmed = (name || 'image.jpg').trim();
  const dotIdx = trimmed.lastIndexOf('.');
  const rawExt = dotIdx > 0 ? trimmed.slice(dotIdx + 1).toLowerCase().replace(/[^a-z0-9]/g, '') : 'jpg';
  const ext = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif', 'svg'].includes(rawExt) ? rawExt : 'jpg';
  const stem = (dotIdx > 0 ? trimmed.slice(0, dotIdx) : trimmed)
    .replace(/[^\w\u0600-\u06FF-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 60) || 'product';
  return `${Date.now()}-${stem}.${ext}`;
}
