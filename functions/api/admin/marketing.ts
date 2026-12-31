import { ensureD1Schema, getDb, jsonResponse, type PagesContext } from '../../_lib/d1';
import {
  safeJsonParse,
  serializeChannel,
  serializeContent,
  serializeGoogleSnapshot,
  serializeReport,
  upsertChannel,
  upsertContent,
  upsertGoogleSnapshot,
  upsertReport,
  type ChannelPublishEntry,
  type ChannelPublishState,
  type MarketingChannelRow,
  type MarketingContentRow,
  type MarketingGoogleRow,
  type MarketingReportRow,
} from '../../_lib/marketing';

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { env } = context;
  const db = getDb(env);
  if (!db) {
    return jsonResponse({ ok: false, error: 'DB_NOT_BOUND', message: 'قاعدة البيانات غير مربوطة.' }, 503);
  }

  try {
    await ensureD1Schema(db);

    const [channelsRes, contentRes, reportsRes, googleRes] = await Promise.all([
      db.prepare('SELECT * FROM marketing_channels ORDER BY sort_order ASC, name ASC').all<MarketingChannelRow>(),
      db.prepare('SELECT * FROM marketing_content ORDER BY updated_at DESC, created_at DESC LIMIT 200').all<MarketingContentRow>(),
      db.prepare('SELECT * FROM marketing_reports ORDER BY created_at DESC, updated_at DESC LIMIT 100').all<MarketingReportRow>(),
      db.prepare('SELECT * FROM marketing_google_snapshots').all<MarketingGoogleRow>(),
    ]);

    const channels = (channelsRes.results || []).map(serializeChannel);
    const content = (contentRes.results || []).map(serializeContent);
    const reports = (reportsRes.results || []).map(serializeReport);
    const googleMap: Record<string, ReturnType<typeof serializeGoogleSnapshot>> = {};
    for (const g of googleRes.results || []) {
      googleMap[g.id] = serializeGoogleSnapshot(g);
    }

    const totalChannelPostsUploaded = content.reduce((acc, c) => acc + c.uploadedChannelsCount, 0);
    const totalChannelPostsPending = content.reduce((acc, c) => acc + c.pendingChannelsCount, 0);
    const awaitingApprovalCount = content.filter((c) => c.approvalStatus === 'pending').length;
    const actionReportsCount = reports.filter((r) => r.status === 'action_needed').length;

    return jsonResponse({
      ok: true,
      summary: {
        channelsCount: channels.length,
        activeChannelsCount: channels.filter((c) => c.status === 'active').length,
        totalFollowers: channels.reduce((acc, c) => acc + c.followersCount, 0),
        contentTotal: content.length,
        contentFullyUploaded: content.filter((c) => c.isFullyUploaded).length,
        contentHasPending: content.filter((c) => c.pendingChannelsCount > 0).length,
        totalChannelPostsUploaded,
        totalChannelPostsPending,
        awaitingApprovalCount,
        reportsCount: reports.length,
        actionReportsCount,
      },
      channels,
      content,
      reports,
      google: {
        gbp: googleMap.gbp || null,
        ga4: googleMap.ga4 || null,
        gsc: googleMap.gsc || null,
      },
    });
  } catch (err) {
    return jsonResponse(
      { ok: false, error: 'DB_ERROR', message: err instanceof Error ? err.message : 'Database error' },
      500
    );
  }
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const db = getDb(env);
  if (!db) {
    return jsonResponse({ ok: false, error: 'DB_NOT_BOUND', message: 'قاعدة البيانات غير مربوطة.' }, 503);
  }

  try {
    await ensureD1Schema(db);
    const body = (await request.json().catch(() => ({}))) as {
      entity?: 'channel' | 'content' | 'report' | 'google';
      data?: Record<string, unknown>;
    };

    const entity = body.entity;
    const data = body.data || {};

    if (entity === 'channel') {
      const item = await upsertChannel(db, data);
      return jsonResponse({ ok: true, item, message: 'تم حفظ بيانات القناة بنجاح ✅' });
    }
    if (entity === 'content') {
      const item = await upsertContent(db, data);
      return jsonResponse({ ok: true, item, message: 'تم حفظ المادة في استديو المحتوى ✅' });
    }
    if (entity === 'report') {
      const item = await upsertReport(db, data);
      return jsonResponse({ ok: true, item, message: 'تم حفظ التقرير / النشاط بنجاح ✅' });
    }
    if (entity === 'google') {
      const item = await upsertGoogleSnapshot(db, data);
      return jsonResponse({ ok: true, item, message: 'تم تحديث بيانات قوقل بنجاح ✅' });
    }

    return jsonResponse({ ok: false, error: 'INVALID_ENTITY', message: 'نوع السجل غير معروف.' }, 400);
  } catch (err) {
    return jsonResponse(
      { ok: false, error: 'SAVE_ERROR', message: err instanceof Error ? err.message : 'تعذّر الحفظ.' },
      400
    );
  }
}

export async function onRequestPatch(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const db = getDb(env);
  if (!db) {
    return jsonResponse({ ok: false, error: 'DB_NOT_BOUND', message: 'قاعدة البيانات غير مربوطة.' }, 503);
  }

  try {
    await ensureD1Schema(db);
    const body = (await request.json().catch(() => ({}))) as {
      entity?: 'content' | 'report';
      id?: string;
      channelId?: string;
      channelState?: ChannelPublishState;
      postUrl?: string;
      approvalStatus?: string;
      reportStatus?: string;
    };

    const id = String(body.id || '').trim();
    if (!id) return jsonResponse({ ok: false, error: 'MISSING_ID', message: 'المعرّف مطلوب.' }, 400);

    if (body.entity === 'content') {
      const existing = await db
        .prepare('SELECT * FROM marketing_content WHERE id = ?')
        .bind(id)
        .first<MarketingContentRow>();
      if (!existing) return jsonResponse({ ok: false, error: 'NOT_FOUND', message: 'المادة غير موجودة.' }, 404);

      const channelStatuses = safeJsonParse<Record<string, ChannelPublishEntry>>(existing.channel_statuses_json, {});
      if (body.channelId && body.channelState) {
        const prev = channelStatuses[body.channelId] || { status: 'pending' };
        channelStatuses[body.channelId] = {
          status: body.channelState,
          postUrl: body.postUrl !== undefined ? body.postUrl : prev.postUrl,
          publishedAt:
            body.channelState === 'uploaded'
              ? prev.publishedAt || new Date(Date.now() + 3 * 3600 * 1000).toISOString().slice(0, 10)
              : prev.publishedAt,
        };
      }

      const nextApproval = body.approvalStatus || existing.approval_status;
      await db
        .prepare(
          `UPDATE marketing_content SET approval_status = ?, channel_statuses_json = ?, updated_at = datetime('now') WHERE id = ?`
        )
        .bind(nextApproval, JSON.stringify(channelStatuses), id)
        .run();

      const updated = await db
        .prepare('SELECT * FROM marketing_content WHERE id = ?')
        .bind(id)
        .first<MarketingContentRow>();
      return jsonResponse({ ok: true, item: updated ? serializeContent(updated) : null });
    }

    if (body.entity === 'report' && body.reportStatus) {
      await db
        .prepare(`UPDATE marketing_reports SET status = ?, updated_at = datetime('now') WHERE id = ?`)
        .bind(body.reportStatus, id)
        .run();
      const updated = await db
        .prepare('SELECT * FROM marketing_reports WHERE id = ?')
        .bind(id)
        .first<MarketingReportRow>();
      return jsonResponse({ ok: true, item: updated ? serializeReport(updated) : null });
    }

    return jsonResponse({ ok: false, error: 'INVALID_PATCH', message: 'طلب التحديث غير مكتمل.' }, 400);
  } catch (err) {
    return jsonResponse(
      { ok: false, error: 'PATCH_ERROR', message: err instanceof Error ? err.message : 'تعذّر التحديث.' },
      500
    );
  }
}

export async function onRequestDelete(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const db = getDb(env);
  if (!db) {
    return jsonResponse({ ok: false, error: 'DB_NOT_BOUND', message: 'قاعدة البيانات غير مربوطة.' }, 503);
  }

  try {
    await ensureD1Schema(db);
    const url = new URL(request.url);
    const entity = url.searchParams.get('entity');
    const id = (url.searchParams.get('id') || '').trim();
    if (!id) return jsonResponse({ ok: false, error: 'MISSING_ID', message: 'المعرّف مطلوب.' }, 400);

    const tableMap: Record<string, string> = {
      channel: 'marketing_channels',
      content: 'marketing_content',
      report: 'marketing_reports',
    };
    const table = entity ? tableMap[entity] : '';
    if (!table) return jsonResponse({ ok: false, error: 'INVALID_ENTITY', message: 'نوع السجل غير صالح.' }, 400);

    await db.prepare(`DELETE FROM ${table} WHERE id = ?`).bind(id).run();
    return jsonResponse({ ok: true, id });
  } catch (err) {
    return jsonResponse(
      { ok: false, error: 'DELETE_ERROR', message: err instanceof Error ? err.message : 'تعذّر الحذف.' },
      500
    );
  }
}
