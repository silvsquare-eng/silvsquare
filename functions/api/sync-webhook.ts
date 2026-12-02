import { getDb, jsonResponse, timingSafeEqual, type PagesContext } from '../_lib/d1';
import { syncAllSheetsToD1 } from '../_lib/sheetsSync';

/**
 * Magic Button Webhook for Google Sheets Apps Script.
 * Lives outside /api/admin/* so Google Apps Script (UrlFetchApp) isn't blocked by browser-only Cloudflare Access.
 * Protected by SYNC_WEBHOOK_SECRET (constant-time SHA-256 comparison).
 */
export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const db = getDb(env);

  const expectedSecret = (env.SYNC_WEBHOOK_SECRET || '').trim();
  if (!expectedSecret) {
    return jsonResponse(
      {
        ok: false,
        error: 'SECRET_NOT_CONFIGURED',
        message: 'أضف المتغير السري SYNC_WEBHOOK_SECRET في Cloudflare Pages > Settings > Variables and secrets لتفعيل الزر السحري.',
      },
      503
    );
  }

  const url = new URL(request.url);
  const provided = (
    request.headers.get('X-Sync-Secret') ||
    request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') ||
    url.searchParams.get('secret') ||
    ''
  ).trim();

  if (!provided || !(await timingSafeEqual(provided, expectedSecret))) {
    return jsonResponse(
      {
        ok: false,
        error: 'UNAUTHORIZED',
        message: 'المفتاح السري للزر السحري غير صحيح.',
      },
      401
    );
  }

  if (!db) {
    return jsonResponse(
      { ok: false, error: 'DB_NOT_BOUND', message: 'قاعدة البيانات D1 غير مربوطة.' },
      503
    );
  }

  try {
    const result = await syncAllSheetsToD1(db, env);
    return jsonResponse({
      ok: true,
      ...result,
      message: `تم تحديث ${result.totalSynced} منتج في النظام (D1) فوراً!`,
    });
  } catch (err) {
    return jsonResponse(
      {
        ok: false,
        error: 'SYNC_FAILED',
        message: err instanceof Error ? err.message : 'فشلت مزامنة الشيت إلى D1.',
      },
      502
    );
  }
}
