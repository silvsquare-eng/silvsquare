import { ensureD1Schema, getDb, jsonResponse, timingSafeEqual, type PagesContext } from '../_lib/d1';
import {
  upsertChannel,
  upsertContent,
  upsertGoogleSnapshot,
  upsertReport,
} from '../_lib/marketing';

/**
 * Automated sync bridge for `silvsquare-marketing` (Marketing Manager workspace).
 * Protected by `SYNC_WEBHOOK_SECRET` so the Marketing Manager agent/scripts can push
 * reports, content studio items, channel profiles, and GA4/GSC/GBP snapshots directly into `/admin/`.
 */
export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const db = getDb(env);

  const expectedSecret = (env.SYNC_WEBHOOK_SECRET || '').trim();
  if (!expectedSecret) {
    return jsonResponse({ ok: false, error: 'SECRET_NOT_CONFIGURED', message: 'SYNC_WEBHOOK_SECRET غير مضبوط.' }, 503);
  }

  const provided = (
    request.headers.get('X-Sync-Secret') ||
    request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') ||
    ''
  ).trim();

  if (!provided || !(await timingSafeEqual(provided, expectedSecret))) {
    return jsonResponse({ ok: false, error: 'UNAUTHORIZED', message: 'المفتاح السري غير صحيح.' }, 401);
  }

  if (!db) {
    return jsonResponse({ ok: false, error: 'DB_NOT_BOUND', message: 'قاعدة البيانات D1 غير مربوطة.' }, 503);
  }

  try {
    await ensureD1Schema(db);
    const body = (await request.json().catch(() => ({}))) as {
      channels?: Record<string, unknown>[];
      content?: Record<string, unknown>[];
      reports?: Record<string, unknown>[];
      google?: Record<string, unknown>[];
    };

    let channelsCount = 0;
    let contentCount = 0;
    let reportsCount = 0;
    let googleCount = 0;

    for (const c of body.channels || []) {
      await upsertChannel(db, c);
      channelsCount++;
    }
    for (const item of body.content || []) {
      await upsertContent(db, item);
      contentCount++;
    }
    for (const rep of body.reports || []) {
      await upsertReport(db, rep);
      reportsCount++;
    }
    for (const g of body.google || []) {
      await upsertGoogleSnapshot(db, g);
      googleCount++;
    }

    return jsonResponse({
      ok: true,
      synced: { channelsCount, contentCount, reportsCount, googleCount },
      message: `تمت مزامنة بيانات مدير التسويق بنجاح (${channelsCount} قنوات، ${contentCount} محتوى، ${reportsCount} تقارير، ${googleCount} قوقل).`,
    });
  } catch (err) {
    return jsonResponse(
      { ok: false, error: 'SYNC_ERROR', message: err instanceof Error ? err.message : 'فشلت مزامنة التسويق.' },
      500
    );
  }
}
