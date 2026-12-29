import { ensureD1Schema, getDb, jsonResponse, type PagesContext } from '../../_lib/d1';
import { isMeachatAutoSyncConfigured, syncVisitToMeachat } from '../../_lib/meachat';
import {
  computeCrmAnalytics,
  extractPhoneAndContact,
  getRiyadhNowString,
  getRiyadhTodayDate,
  inferProductFromNotes,
  inferStageFromNotes,
  normalizeDistrict,
  normalizeRepIdentity,
  toEnglishDigits,
  VALID_STAGES,
  verifyRepSession,
  type RepVisitRow,
  type VisitStage,
} from '../../_lib/repVisits';

function serializeRepVisit(r: RepVisitRow) {
  return {
    id: r.id,
    source: r.source,
    visitedAt: r.visited_at,
    repSlug: r.rep_slug,
    repName: r.rep_name,
    shopName: r.shop_name,
    contactName: r.contact_name || '',
    district: r.district || 'غير محدد',
    phone: r.phone || '',
    notes: r.notes || '',
    stage: r.stage,
    requestedProduct: r.requested_product || '',
    orderValue: r.order_value !== null && r.order_value !== undefined ? Number(r.order_value) : null,
    nextFollowupAt: r.next_followup_at || '',
    lat: r.lat !== null && r.lat !== undefined ? Number(r.lat) : null,
    lng: r.lng !== null && r.lng !== undefined ? Number(r.lng) : null,
    meachatStatus: r.meachat_status || 'none',
    meachatLabel: r.meachat_label || `rep-${r.rep_slug}`,
    assignedBy: r.assigned_by || '',
  };
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const db = getDb(env);
  if (!db) {
    return jsonResponse({ ok: false, error: 'DB_NOT_BOUND', message: 'قاعدة البيانات غير مربوطة.' }, 503);
  }

  const session = await verifyRepSession(request, env);
  if (!session.ok || !session.repSlug) {
    return jsonResponse({ ok: false, error: 'UNAUTHORIZED', message: 'سجّل الدخول أولاً للوصول إلى شاشتك.' }, 401);
  }

  try {
    await ensureD1Schema(db);
    const repSlug = session.repSlug.toLowerCase();

    const [visitsRes, repRow] = await Promise.all([
      db
        .prepare(`SELECT * FROM rep_visits WHERE LOWER(rep_slug) = ? ORDER BY visited_at DESC, created_at DESC LIMIT 500`)
        .bind(repSlug)
        .all<RepVisitRow>(),
      db
        .prepare(`SELECT slug, name, phone, daily_target FROM reps WHERE LOWER(slug) = ?`)
        .bind(repSlug)
        .first<{ slug: string; name: string; phone: string; daily_target?: number }>(),
    ]);

    const allRows = visitsRes.results || [];
    const todayStr = getRiyadhTodayDate();
    const todayVisits = allRows.filter((r) => r.stage !== 'assigned' && r.visited_at.startsWith(todayStr));
    const assignedTasks = allRows.filter((r) => r.stage === 'assigned');
    const dueFollowups = allRows.filter(
      (r) => r.next_followup_at && r.next_followup_at <= todayStr && r.stage !== 'ordered' && r.stage !== 'declined'
    );

    const analytics = computeCrmAnalytics(allRows);
    const repScore = analytics.scorecard[0] || {
      repSlug,
      repName: repRow?.name || normalizeRepIdentity(repSlug).repName,
      meachatLabel: `rep-${repSlug}`,
      totalVisits: 0,
      activeDays: 0,
      dailyAvg: 0,
      withPhone: 0,
      phoneRate: 0,
      samplesCount: 0,
      quotedCount: 0,
      quoteRate: 0,
      orderedCount: 0,
      closeRate: 0,
      declinedCount: 0,
      assignedCount: assignedTasks.length,
      totalOrderValue: 0,
      score: 0,
    };

    const dailyTarget = Number(repRow?.daily_target || 10);

    return jsonResponse({
      ok: true,
      today: todayStr,
      dailyTarget,
      todayVisitsCount: todayVisits.length,
      todayPhonesCount: todayVisits.filter((v) => Boolean(v.phone)).length,
      scorecard: repScore,
      assignedTasks: assignedTasks.map(serializeRepVisit),
      dueFollowups: dueFollowups.map(serializeRepVisit),
      items: allRows.map(serializeRepVisit),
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

  const session = await verifyRepSession(request, env);
  if (!session.ok || !session.repSlug) {
    return jsonResponse({ ok: false, error: 'UNAUTHORIZED', message: 'انتهت الجلسة، سجّل الدخول مرة ثانية.' }, 401);
  }

  try {
    await ensureD1Schema(db);
    const body = (await request.json().catch(() => ({}))) as {
      shopName?: string;
      contactName?: string;
      district?: string;
      phone?: string;
      notes?: string;
      stage?: string;
      requestedProduct?: string;
      orderValue?: number | string | null;
      nextFollowupAt?: string;
      lat?: number | null;
      lng?: number | null;
    };

    const shopName = String(body.shopName || '').trim();
    if (!shopName) {
      return jsonResponse({ ok: false, error: 'INVALID_INPUT', message: 'اكتب اسم الكوفي أو المحل.' }, 400);
    }

    const repInfo = normalizeRepIdentity(session.repSlug);
    const repRow = await db
      .prepare('SELECT name FROM reps WHERE LOWER(slug) = ?')
      .bind(repInfo.repSlug.toLowerCase())
      .first<{ name: string }>();
    const displayName =
      repRow?.name && repRow.name.toLowerCase() !== repInfo.repSlug.toLowerCase() ? repRow.name : repInfo.repName;

    const district = normalizeDistrict(body.district || '');
    const { phone, contactName } = extractPhoneAndContact(body.phone, body.contactName || '');
    const notes = String(body.notes || '').trim();
    const stage: VisitStage =
      body.stage && VALID_STAGES.includes(body.stage as VisitStage) && body.stage !== 'assigned'
        ? (body.stage as VisitStage)
        : inferStageFromNotes(notes);
    const requestedProduct = String(body.requestedProduct || '').trim() || inferProductFromNotes(notes);
    const rawVal =
      body.orderValue !== null && body.orderValue !== undefined && String(body.orderValue).trim() !== ''
        ? toEnglishDigits(String(body.orderValue)).replace(/[^0-9.]/g, '')
        : '';
    const numVal = rawVal ? Number(rawVal) : null;
    const orderValue = numVal !== null && Number.isFinite(numVal) && numVal > 0 ? Math.round(numVal * 100) / 100 : null;
    const visitedAt = getRiyadhNowString();
    const id = `MOB-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

    await db
      .prepare(
        `INSERT INTO rep_visits (
          id, source, visited_at, raw_timestamp,
          rep_slug, rep_name, shop_name, contact_name,
          district, raw_district, phone, notes,
          stage, requested_product, order_value, next_followup_at,
          lat, lng, meachat_label, updated_at
        ) VALUES (?, 'mobile', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
      )
      .bind(
        id,
        visitedAt,
        visitedAt,
        repInfo.repSlug,
        displayName,
        shopName,
        contactName,
        district,
        String(body.district || '').trim(),
        phone,
        notes,
        stage,
        requestedProduct,
        orderValue,
        String(body.nextFollowupAt || '').trim(),
        typeof body.lat === 'number' && Number.isFinite(body.lat) ? body.lat : null,
        typeof body.lng === 'number' && Number.isFinite(body.lng) ? body.lng : null,
        repInfo.meachatLabel
      )
      .run();

    let created = await db.prepare('SELECT * FROM rep_visits WHERE id = ?').bind(id).first<RepVisitRow>();
    let meachatSynced = false;
    if (created && created.phone && isMeachatAutoSyncConfigured(env)) {
      const mc = await syncVisitToMeachat(created, env, db);
      meachatSynced = mc.ok;
      if (mc.ok) {
        created = (await db.prepare('SELECT * FROM rep_visits WHERE id = ?').bind(id).first<RepVisitRow>()) || created;
      }
    }
    return jsonResponse({
      ok: true,
      meachatSynced,
      item: created ? serializeRepVisit(created) : null,
      message: meachatSynced
        ? 'تم تسجيل الزيارة وترحيلها تلقائياً لميشات بالوسوم والحقول ✅'
        : 'تم تسجيل الزيارة وحفظها فوراً في النظام ✅',
    });
  } catch (err) {
    return jsonResponse(
      { ok: false, error: 'DB_ERROR', message: err instanceof Error ? err.message : 'تعذّر حفظ الزيارة.' },
      500
    );
  }
}

export async function onRequestPatch(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const db = getDb(env);
  if (!db) {
    return jsonResponse({ ok: false, error: 'DB_NOT_BOUND', message: 'قاعدة البيانات غير مربوطة.' }, 503);
  }

  const session = await verifyRepSession(request, env);
  if (!session.ok || !session.repSlug) {
    return jsonResponse({ ok: false, error: 'UNAUTHORIZED', message: 'انتهت الجلسة، سجّل الدخول مرة ثانية.' }, 401);
  }

  try {
    await ensureD1Schema(db);
    const body = (await request.json().catch(() => ({}))) as {
      id?: string;
      stage?: string;
      phone?: string;
      contactName?: string;
      requestedProduct?: string;
      orderValue?: number | string | null;
      nextFollowupAt?: string;
      notes?: string;
      lat?: number | null;
      lng?: number | null;
    };

    const id = String(body.id || '').trim();
    if (!id) {
      return jsonResponse({ ok: false, error: 'MISSING_ID', message: 'معرّف الزيارة مطلوب.' }, 400);
    }

    const existing = await db.prepare('SELECT * FROM rep_visits WHERE id = ?').bind(id).first<RepVisitRow>();
    if (!existing) {
      return jsonResponse({ ok: false, error: 'NOT_FOUND', message: 'الزيارة غير موجودة.' }, 404);
    }
    if (existing.rep_slug.toLowerCase() !== session.repSlug.toLowerCase()) {
      return jsonResponse({ ok: false, error: 'FORBIDDEN', message: 'لا يمكنك تعديل زيارات مندوب آخر.' }, 403);
    }

    const sets: string[] = ["updated_at = datetime('now')"];
    const params: unknown[] = [];

    // If completing an assigned task, stamp visited_at to now
    if (existing.stage === 'assigned' && body.stage && body.stage !== 'assigned') {
      sets.push('visited_at = ?');
      params.push(getRiyadhNowString());
    }

    if (body.stage !== undefined && VALID_STAGES.includes(body.stage as VisitStage)) {
      sets.push('stage = ?');
      params.push(body.stage);
    }
    if (body.phone !== undefined) {
      const parsed = extractPhoneAndContact(body.phone, body.contactName ?? existing.contact_name);
      sets.push('phone = ?');
      params.push(parsed.phone);
    }
    if (body.contactName !== undefined) {
      sets.push('contact_name = ?');
      params.push(String(body.contactName).trim());
    }
    if (body.requestedProduct !== undefined) {
      sets.push('requested_product = ?');
      params.push(String(body.requestedProduct).trim());
    }
    if (body.orderValue !== undefined) {
      const raw = body.orderValue === null ? '' : toEnglishDigits(String(body.orderValue)).replace(/[^0-9.]/g, '');
      const num = raw ? Number(raw) : null;
      sets.push('order_value = ?');
      params.push(num !== null && Number.isFinite(num) && num > 0 ? Math.round(num * 100) / 100 : null);
    }
    if (body.nextFollowupAt !== undefined) {
      sets.push('next_followup_at = ?');
      params.push(String(body.nextFollowupAt || '').trim());
    }
    if (body.notes !== undefined) {
      sets.push('notes = ?');
      params.push(String(body.notes).trim());
    }
    if (typeof body.lat === 'number' && Number.isFinite(body.lat)) {
      sets.push('lat = ?');
      params.push(body.lat);
    }
    if (typeof body.lng === 'number' && Number.isFinite(body.lng)) {
      sets.push('lng = ?');
      params.push(body.lng);
    }

    params.push(id);
    await db.prepare(`UPDATE rep_visits SET ${sets.join(', ')} WHERE id = ?`).bind(...params).run();

    let updated = await db.prepare('SELECT * FROM rep_visits WHERE id = ?').bind(id).first<RepVisitRow>();
    let meachatSynced = false;
    if (updated && updated.phone && isMeachatAutoSyncConfigured(env)) {
      const mc = await syncVisitToMeachat(updated, env, db);
      meachatSynced = mc.ok;
      if (mc.ok) {
        updated = (await db.prepare('SELECT * FROM rep_visits WHERE id = ?').bind(id).first<RepVisitRow>()) || updated;
      }
    }
    return jsonResponse({ ok: true, meachatSynced, item: updated ? serializeRepVisit(updated) : null });
  } catch (err) {
    return jsonResponse(
      { ok: false, error: 'DB_ERROR', message: err instanceof Error ? err.message : 'تعذّر تحديث الزيارة.' },
      500
    );
  }
}
