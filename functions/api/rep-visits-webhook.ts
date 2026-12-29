import { ensureD1Schema, getDb, jsonResponse, timingSafeEqual, type PagesContext } from '../_lib/d1';
import { isMeachatAutoSyncConfigured, syncUnsyncedVisitsBatch } from '../_lib/meachat';
import {
  mapCsvRecordToVisitInput,
  upsertVisitsBatch,
  type IncomingVisitInput,
} from '../_lib/repVisits';

/**
 * Real-time Google Form / Google Sheets Webhook for Rep Visits (`بيانات المندوبين`).
 * Lives outside `/api/admin/*` so Google Apps Script (`UrlFetchApp`) can push new visits
 * immediately without browser Cloudflare Access cookies. Protected by `SYNC_WEBHOOK_SECRET`.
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
        message: 'أضف SYNC_WEBHOOK_SECRET في Cloudflare Pages لتفعيل مزامنة زيارات المندوبين.',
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
    return jsonResponse({ ok: false, error: 'UNAUTHORIZED', message: 'المفتاح السري غير صحيح.' }, 401);
  }

  if (!db) {
    return jsonResponse({ ok: false, error: 'DB_NOT_BOUND', message: 'قاعدة البيانات D1 غير مربوطة.' }, 503);
  }

  try {
    await ensureD1Schema(db);
    const body = (await request.json().catch(() => ({}))) as {
      visits?: (IncomingVisitInput | Record<string, string>)[];
      visit?: IncomingVisitInput | Record<string, string>;
    } & IncomingVisitInput &
      Record<string, string>;

    const rawItems = Array.isArray(body.visits)
      ? body.visits
      : body.visit
        ? [body.visit]
        : [body];

    const normalized: IncomingVisitInput[] = [];
    for (const raw of rawItems) {
      if (!raw || typeof raw !== 'object') continue;
      if ('shopName' in raw && raw.shopName) {
        normalized.push({ ...(raw as IncomingVisitInput), source: (raw as IncomingVisitInput).source || 'google_form' });
      } else {
        const mapped = mapCsvRecordToVisitInput(raw as Record<string, string>);
        if (mapped) normalized.push(mapped);
      }
    }

    if (normalized.length === 0) {
      return jsonResponse({ ok: false, error: 'EMPTY_PAYLOAD', message: 'لا توجد زيارات صالحة في الطلب.' }, 400);
    }

    const result = await upsertVisitsBatch(db, normalized);

    // Auto-sync newly arriving leads with phone numbers to MeaChat (tags + 6 custom fields)
    let meachat = { synced: 0, failed: 0, remaining: 0, lastError: undefined as string | undefined };
    if (isMeachatAutoSyncConfigured(env)) {
      const batchLimit = Math.min(15, Math.max(1, normalized.length));
      const mcRes = await syncUnsyncedVisitsBatch(db, env, batchLimit);
      meachat = {
        synced: mcRes.synced,
        failed: mcRes.failed,
        remaining: mcRes.remaining,
        lastError: mcRes.lastError,
      };
    }

    return jsonResponse({
      ok: true,
      ...result,
      meachat,
      message:
        meachat.synced > 0
          ? `تم حفظ ${result.imported} زيارة وترحيل ${meachat.synced} عميل تلقائياً إلى ميشات بالوسوم والحقول!`
          : `تم حفظ ${result.imported} زيارة في نظام الـ CRM بنجاح!`,
    });
  } catch (err) {
    return jsonResponse(
      { ok: false, error: 'SYNC_ERROR', message: err instanceof Error ? err.message : 'فشلت مزامنة الزيارة.' },
      500
    );
  }
}
