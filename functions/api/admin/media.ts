import { jsonResponse, type PagesContext } from '../../_lib/d1';
import {
  buildR2PublicUrl,
  getR2Bucket,
  sanitizeUploadFilename,
  type R2Env,
} from '../../_lib/r2';

const MAX_IMAGE_BYTES = 12 * 1024 * 1024; // 12 MB
const MAX_VIDEO_BYTES = 60 * 1024 * 1024; // 60 MB (Reels / TikTok / Shorts)
const ALLOWED_MIME = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
  'video/mp4',
  'video/webm',
  'video/quicktime',
]);

export async function onRequestGet(context: PagesContext<R2Env>): Promise<Response> {
  const { env, request } = context;
  const bucket = getR2Bucket(env);

  if (!bucket) {
    return jsonResponse({
      ok: true,
      r2Bound: false,
      folders: [],
      items: [],
      truncated: false,
      cursor: null,
    });
  }

  try {
    const url = new URL(request.url);
    const prefix = (url.searchParams.get('prefix') || '').replace(/^\/+/, '');
    const q = (url.searchParams.get('q') || '').trim().toLowerCase();
    const cursor = url.searchParams.get('cursor') || undefined;
    const limit = Math.min(200, Math.max(10, Number(url.searchParams.get('limit') || 100) || 100));

    // When searching, list without delimiter so nested folder items match too
    const listed = await bucket.list({
      prefix: prefix || undefined,
      delimiter: q ? undefined : '/',
      limit,
      cursor,
    });

    const origin = url.origin;
    let items = (listed.objects || [])
      .filter((obj) => !obj.key.endsWith('/') && obj.size > 0)
      .map((obj) => {
        const parts = obj.key.split('/');
        const filename = parts[parts.length - 1] || obj.key;
        const folder = parts.length > 1 ? parts.slice(0, -1).join('/') : '';
        return {
          key: obj.key,
          filename,
          folder,
          size: obj.size,
          uploaded: obj.uploaded instanceof Date ? obj.uploaded.toISOString() : String(obj.uploaded || ''),
          contentType: obj.httpMetadata?.contentType || '',
          url: buildR2PublicUrl(obj.key, env, origin),
          proxyUrl: `${origin}/api/media/${obj.key.split('/').map(encodeURIComponent).join('/')}`,
        };
      });

    if (q) {
      items = items.filter(
        (item) =>
          item.filename.toLowerCase().includes(q) ||
          item.key.toLowerCase().includes(q)
      );
    }

    // Sort newest first
    items.sort((a, b) => (b.uploaded || '').localeCompare(a.uploaded || ''));

    const folders = (listed.delimitedPrefixes || [])
      .map((p) => p.replace(/\/+$/, ''))
      .filter(Boolean);

    return jsonResponse({
      ok: true,
      r2Bound: true,
      prefix,
      folders,
      items,
      truncated: Boolean(listed.truncated),
      cursor: listed.truncated ? listed.cursor || null : null,
    });
  } catch (err) {
    return jsonResponse(
      {
        ok: false,
        r2Bound: true,
        error: 'R2_LIST_ERROR',
        message: err instanceof Error ? err.message : 'تعذّر قراءة ملفات R2.',
      },
      500
    );
  }
}

export async function onRequestPost(context: PagesContext<R2Env>): Promise<Response> {
  const { env, request } = context;
  const bucket = getR2Bucket(env);

  if (!bucket) {
    return jsonResponse(
      {
        ok: false,
        error: 'R2_NOT_BOUND',
        message: 'مخزن الصور R2 غير مربوط بعد في إعدادات Cloudflare Pages (Settings > Bindings > Add R2 bucket).',
      },
      503
    );
  }

  try {
    const formData = await request.formData();
    const rawFolder = String(formData.get('folder') || env.R2_DEFAULT_PREFIX || 'silvsquaresa')
      .trim()
      .replace(/^\/+|\/+$/g, '')
      .replace(/[^a-zA-Z0-9/_-]/g, '');

    const files: File[] = [];
    for (const entry of formData.getAll('file')) {
      if (entry instanceof File) files.push(entry);
    }
    for (const entry of formData.getAll('files')) {
      if (entry instanceof File) files.push(entry);
    }

    if (files.length === 0) {
      return jsonResponse({ ok: false, error: 'NO_FILES', message: 'اختر صورة واحدة على الأقل للرفع.' }, 400);
    }

    const origin = new URL(request.url).origin;
    const uploaded: {
      key: string;
      filename: string;
      folder: string;
      size: number;
      url: string;
      proxyUrl: string;
    }[] = [];

    for (const file of files.slice(0, 20)) {
      const contentType = (file.type || 'image/jpeg').toLowerCase();
      if (contentType && !ALLOWED_MIME.has(contentType)) {
        return jsonResponse(
          {
            ok: false,
            error: 'INVALID_TYPE',
            message: `نوع الملف غير مدعوم (${file.name}). يُسمح بالصور (JPG, PNG, WebP, AVIF) والفيديو (MP4, WebM, MOV) فقط.`,
          },
          400
        );
      }

      const isVideo = contentType.startsWith('video/');
      const maxBytes = isVideo ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
      if (file.size <= 0 || file.size > maxBytes) {
        return jsonResponse(
          {
            ok: false,
            error: 'FILE_TOO_LARGE',
            message: `الملف ${file.name} أكبر من الحد المسموح (${isVideo ? '60 ميجا للفيديو' : '12 ميجا للصور'}).`,
          },
          400
        );
      }

      const safeFilename = sanitizeUploadFilename(file.name);
      const key = rawFolder ? `${rawFolder}/${safeFilename}` : safeFilename;

      const buffer = await file.arrayBuffer();
      await bucket.put(key, buffer, {
        httpMetadata: {
          contentType,
          cacheControl: 'public, max-age=31536000, immutable',
        },
        customMetadata: {
          originalName: file.name.slice(0, 120),
          uploadedBy: request.headers.get('Cf-Access-Authenticated-User-Email') || 'admin',
        },
      });

      uploaded.push({
        key,
        filename: safeFilename,
        folder: rawFolder,
        size: file.size,
        url: buildR2PublicUrl(key, env, origin),
        proxyUrl: `${origin}/api/media/${key.split('/').map(encodeURIComponent).join('/')}`,
      });
    }

    return jsonResponse({
      ok: true,
      uploaded,
      count: uploaded.length,
    });
  } catch (err) {
    return jsonResponse(
      {
        ok: false,
        error: 'R2_UPLOAD_ERROR',
        message: err instanceof Error ? err.message : 'تعذّر رفع الصورة إلى R2.',
      },
      500
    );
  }
}

export async function onRequestDelete(context: PagesContext<R2Env>): Promise<Response> {
  const { env, request } = context;
  const bucket = getR2Bucket(env);

  if (!bucket) {
    return jsonResponse({ ok: false, error: 'R2_NOT_BOUND', message: 'مخزن الصور R2 غير مربوط.' }, 503);
  }

  try {
    const url = new URL(request.url);
    const key = (url.searchParams.get('key') || '').trim().replace(/^\/+/, '');
    if (!key) {
      return jsonResponse({ ok: false, error: 'INVALID_KEY', message: 'مسار الصورة مطلوب.' }, 400);
    }
    await bucket.delete(key);
    return jsonResponse({ ok: true, key });
  } catch (err) {
    return jsonResponse(
      {
        ok: false,
        error: 'R2_DELETE_ERROR',
        message: err instanceof Error ? err.message : 'تعذّر حذف الصورة من R2.',
      },
      500
    );
  }
}
