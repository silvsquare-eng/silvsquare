import { ensureD1Schema, getDb, jsonResponse, type PagesContext } from '../../_lib/d1';
import {
  isMeachatAutoSyncConfigured,
  syncUnsyncedVisitsBatch,
  syncVisitToMeachat,
} from '../../_lib/meachat';
import {
  computeCrmAnalytics,
  computePeriodCutoff,
  DEFAULT_REP_VISITS_CSV_URL,
  extractPhoneAndContact,
  getRiyadhNowString,
  inferProductFromNotes,
  inferStageFromNotes,
  mapCsvRecordToVisitInput,
  normalizeDistrict,
  normalizeRepIdentity,
  parseCsvRecords,
  parseVisitTimestamp,
  toEnglishDigits,
  upsertVisitsBatch,
  VALID_STAGES,
  type IncomingVisitInput,
  type RepVisitRow,
  type VisitStage,
} from '../../_lib/repVisits';

function serializeVisit(r: RepVisitRow) {
  return {
    id: r.id,
    source: r.source,
    visitedAt: r.visited_at,
    rawTimestamp: r.raw_timestamp,
    repSlug: r.rep_slug,
    repName: r.rep_name,
    shopName: r.shop_name,
    contactName: r.contact_name || '',
    district: r.district || 'غير محدد',
    rawDistrict: r.raw_district || '',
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
    meachatSyncedAt: r.meachat_synced_at || '',
    assignedBy: r.assigned_by || '',
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { env, request } = context;
  const db = getDb(env);
  if (!db) {
    return jsonResponse({ ok: false, error: 'DB_NOT_BOUND', message: 'قاعدة البيانات غير مربوطة.' }, 503);
  }

  try {
    await ensureD1Schema(db);

    const url = new URL(request.url);
    const period = (url.searchParams.get('period') || 'all').trim();
    const repFilter = (url.searchParams.get('rep') || 'all').trim();
    const districtFilter = (url.searchParams.get('district') || 'all').trim();
    const stageFilter = (url.searchParams.get('stage') || 'all').trim();
    const hasPhoneOnly = url.searchParams.get('hasPhone') === '1' || url.searchParams.get('hasPhone') === 'true';
    const q = (url.searchParams.get('q') || '').trim().toLowerCase();

    const cutoff = computePeriodCutoff(period);
    const periodSql = cutoff
      ? `SELECT * FROM rep_visits WHERE visited_at >= ? OR stage = 'assigned' ORDER BY visited_at DESC, created_at DESC`
      : `SELECT * FROM rep_visits ORDER BY visited_at DESC, created_at DESC`;

    const [periodRes, allDistrictsRes, repsTableRes] = await Promise.all([
      cutoff ? db.prepare(periodSql).bind(cutoff).all<RepVisitRow>() : db.prepare(periodSql).all<RepVisitRow>(),
      db.prepare(`SELECT DISTINCT district FROM rep_visits WHERE district != '' ORDER BY district ASC`).all<{ district: string }>(),
      db.prepare(`SELECT slug, name, phone, active, mobile_pin, daily_target FROM reps ORDER BY active DESC, qr_order ASC, slug ASC`).all<{
        slug: string;
        name: string;
        phone: string;
        active: number;
        mobile_pin?: string;
        daily_target?: number;
      }>(),
    ]);

    const periodRows = periodRes.results || [];
    const analytics = computeCrmAnalytics(periodRows);

    let filtered = periodRows;
    if (repFilter && repFilter !== 'all') {
      filtered = filtered.filter((r) => r.rep_slug === repFilter);
    }
    if (districtFilter && districtFilter !== 'all') {
      filtered = filtered.filter((r) => r.district === districtFilter);
    }
    if (stageFilter && stageFilter !== 'all') {
      filtered = filtered.filter((r) => r.stage === stageFilter);
    }
    if (hasPhoneOnly) {
      filtered = filtered.filter((r) => Boolean(r.phone && r.phone.trim()));
    }
    if (q) {
      filtered = filtered.filter(
        (r) =>
          r.shop_name.toLowerCase().includes(q) ||
          r.district.toLowerCase().includes(q) ||
          r.phone.includes(q) ||
          r.contact_name.toLowerCase().includes(q) ||
          r.notes.toLowerCase().includes(q) ||
          r.requested_product.toLowerCase().includes(q) ||
          r.rep_name.toLowerCase().includes(q)
      );
    }

    const syncedMeachatCount = periodRows.filter((r) => Boolean(r.phone) && r.meachat_status === 'synced').length;
    const unsyncedMeachatCount = periodRows.filter((r) => Boolean(r.phone) && r.meachat_status !== 'synced').length;

    return jsonResponse({
      ok: true,
      period,
      totalInPeriod: periodRows.length,
      filteredCount: filtered.length,
      summary: {
        ...analytics.summary,
        syncedMeachatCount,
        unsyncedMeachatCount,
      },
      scorecard: analytics.scorecard,
      districtHeatmap: analytics.districtHeatmap,
      duplicates: analytics.duplicates,
      districts: (allDistrictsRes.results || []).map((d) => d.district),
      reps: (repsTableRes.results || []).map((r) => ({
        slug: r.slug,
        name: r.name || r.slug,
        phone: r.phone,
        active: r.active !== 0,
        hasCustomPin: Boolean((r.mobile_pin || '').trim()),
        dailyTarget: Number(r.daily_target || 10),
      })),
      hasMeachatToken: isMeachatAutoSyncConfigured(env),
      items: filtered.map(serializeVisit),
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
      action?: string;
      csvText?: string;
      csvUrl?: string;
      visits?: IncomingVisitInput[];
      visitId?: string;
      message?: string;
      // Single create/assign fields
      rep?: string;
      repSlug?: string;
      shopName?: string;
      contactName?: string;
      district?: string;
      phone?: string;
      notes?: string;
      stage?: string;
      requestedProduct?: string;
      orderValue?: number | string | null;
      nextFollowupAt?: string;
      visitedAt?: string;
      assignedBy?: string;
    };

    // 1) Sync directly from Google Sheets CSV URL
    if (body.action === 'sync_sheet') {
      const targetUrl = (body.csvUrl || env.REP_VISITS_CSV_URL || DEFAULT_REP_VISITS_CSV_URL).trim();
      const res = await fetch(targetUrl, {
        headers: { 'User-Agent': 'SilvSquare-CRM-Sync/1.0' },
        redirect: 'follow',
      });
      if (!res.ok) {
        return jsonResponse(
          {
            ok: false,
            error: 'SHEET_FETCH_FAILED',
            message: `تعذّر سحب الشيت مباشرة (HTTP ${res.status}). تأكد أن الشيت منشور للويب أو استخدم زر «استيراد CSV» أو «مزامنة من داخل Google Sheets».`,
          },
          502
        );
      }
      const text = await res.text();
      const trimmed = text.trimStart().toLowerCase();
      if (trimmed.startsWith('<!doctype html') || trimmed.startsWith('<html')) {
        return jsonResponse(
          {
            ok: false,
            error: 'SHEET_PRIVATE',
            message:
              'شيت «بيانات المندوبين» خاص (يتطلب تسجيل دخول قوقل). استخدم زر «استيراد CSV» أو شغّل سكربت Apps Script داخل الشيت للمزامنة التلقائية الفورية.',
          },
          400
        );
      }
      const records = parseCsvRecords(text);
      const inputs = records.map(mapCsvRecordToVisitInput).filter((x): x is IncomingVisitInput => Boolean(x));
      const result = await upsertVisitsBatch(db, inputs);
      return jsonResponse({
        ok: true,
        ...result,
        totalRows: inputs.length,
        message: `تمت مزامنة ${result.imported} زيارة بنجاح بدون تكرار!`,
      });
    }

    // 2) Import pasted/uploaded CSV directly
    if (body.action === 'import_csv') {
      const csvText = String(body.csvText || '').trim();
      if (!csvText) {
        return jsonResponse({ ok: false, error: 'EMPTY_CSV', message: 'الصق أو ارفع ملف CSV أولاً.' }, 400);
      }
      const records = parseCsvRecords(csvText);
      if (records.length === 0) {
        return jsonResponse({ ok: false, error: 'INVALID_CSV', message: 'لم يتم العثور على صفوف صالحة في الملف.' }, 400);
      }
      const inputs = records.map(mapCsvRecordToVisitInput).filter((x): x is IncomingVisitInput => Boolean(x));
      const result = await upsertVisitsBatch(db, inputs);
      return jsonResponse({
        ok: true,
        ...result,
        totalRows: inputs.length,
        message: `تم استيراد وتحديث ${result.imported} زيارة في نظام الـ CRM بنجاح!`,
      });
    }

    // 3) Batch JSON import
    if (body.action === 'batch_import' && Array.isArray(body.visits)) {
      const result = await upsertVisitsBatch(db, body.visits);
      return jsonResponse({ ok: true, ...result, message: `تم استيراد ${result.imported} زيارة.` });
    }

    // 3B) Bulk sync all unsynced phone leads to MeaChat (with Tags + 6 Custom Fields for broadcast)
    if (body.action === 'sync_all_meachat') {
      const batchRes = await syncUnsyncedVisitsBatch(db, env, 15);
      if (batchRes.ipBlocked) {
        return jsonResponse(
          {
            ok: false,
            error: 'MEACHAT_IP_BLOCKED',
            ...batchRes,
            message: batchRes.lastError || 'ميشات حظر الاتصال بسبب قائمة الـ IP البيضاء.',
          },
          502
        );
      }
      return jsonResponse({
        ok: true,
        ...batchRes,
        message:
          batchRes.synced > 0
            ? `تم ترحيل ${batchRes.synced} عميل لميشات بالوسوم والحقول (متبقي ${batchRes.remaining}).`
            : batchRes.lastError || 'كل العملاء الذين لديهم أرقام جوال مُرحّلون بالفعل في ميشات ✅',
      });
    }

    // 4) Send / Tag Lead to MeaChat (Subscriber + Tags + 6 Custom Fields + WhatsApp link)
    if (body.action === 'send_meachat') {
      const visitId = String(body.visitId || '').trim();
      if (!visitId) {
        return jsonResponse({ ok: false, error: 'MISSING_ID', message: 'معرّف الزيارة مطلوب.' }, 400);
      }
      const visit = await db.prepare('SELECT * FROM rep_visits WHERE id = ?').bind(visitId).first<RepVisitRow>();
      if (!visit) {
        return jsonResponse({ ok: false, error: 'NOT_FOUND', message: 'الزيارة غير موجودة.' }, 404);
      }
      if (!visit.phone) {
        return jsonResponse({ ok: false, error: 'NO_PHONE', message: 'لا يوجد رقم جوال مسجل لهذا العميل.' }, 400);
      }

      const label = visit.meachat_label || `rep-${visit.rep_slug}`;
      const catalogLink = `https://silvsquare.com/catalog/?rep=${encodeURIComponent(visit.rep_slug)}`;
      const defaultMsg =
        (body.message || '').trim() ||
        `السلام عليكم ورحمة الله، حياكم الله في ${visit.shop_name}.\nتشرفت بزيارتكم اليوم من شركة المربع الفضي للتعبئة والتغليف (أكواب، بوكسات، أكياس بطباعة شعاركم).\nتقدرون تتصفحون الكتالوج والأسعار مباشرة من هنا:\n${catalogLink}\nحاضرين لأي تسعيرة أو عينة!`;

      const mc = await syncVisitToMeachat(visit, env, db);
      const whatsappUrl = `https://wa.me/${encodeURIComponent(visit.phone)}?text=${encodeURIComponent(defaultMsg)}`;

      if (mc.ok) {
        return jsonResponse({
          ok: true,
          deliveredViaWebhook: true,
          meachatStatus: 'synced',
          label,
          tags: mc.tags,
          customFields: mc.customFields,
          whatsappUrl,
          message: `تم ترحيل «${visit.shop_name}» إلى ميشات تلقائياً بالوسوم (${mc.tags.join('، ')}) والـ 6 حقول المخصصة للبث ✅`,
        });
      }

      // If MeaChat API wasn't reachable (e.g. IP whitelist), still return whatsappUrl + clear explanation
      return jsonResponse({
        ok: true,
        deliveredViaWebhook: false,
        ipBlocked: Boolean(mc.ipBlocked),
        meachatError: mc.error || '',
        meachatStatus: mc.status === 'error' ? 'error' : 'sent',
        label,
        whatsappUrl,
        message: mc.error
          ? `${mc.error} (تم تجهيز رابط واتساب المباشر مؤقتاً).`
          : `تم تجهيز رسالة المتابعة بالوسم (${label}) — افتح واتساب للإرسال.`,
      });
    }

    // 5) Create a single visit OR assign a field visit task to a rep
    const shopName = String(body.shopName || '').trim();
    if (!shopName) {
      return jsonResponse({ ok: false, error: 'INVALID_INPUT', message: 'اسم الكوفي أو المحل مطلوب.' }, 400);
    }

    const repInfo = normalizeRepIdentity(body.repSlug || body.rep || '');
    const district = normalizeDistrict(body.district || '');
    const { phone, contactName } = extractPhoneAndContact(body.phone, body.contactName || '');
    const notes = String(body.notes || '').trim();
    const stage: VisitStage =
      body.stage && VALID_STAGES.includes(body.stage as VisitStage)
        ? (body.stage as VisitStage)
        : inferStageFromNotes(notes);
    const requestedProduct = String(body.requestedProduct || '').trim() || inferProductFromNotes(notes);
    const numOrder =
      body.orderValue !== null && body.orderValue !== undefined && String(body.orderValue).trim() !== ''
        ? Number(toEnglishDigits(String(body.orderValue)).replace(/[^0-9.]/g, ''))
        : null;
    const orderValue = numOrder !== null && Number.isFinite(numOrder) && numOrder > 0 ? Math.round(numOrder * 100) / 100 : null;
    const visitedAt = body.visitedAt ? parseVisitTimestamp(body.visitedAt) : getRiyadhNowString();
    const id = `RV-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

    await db
      .prepare(
        `INSERT INTO rep_visits (
          id, source, visited_at, raw_timestamp,
          rep_slug, rep_name, shop_name, contact_name,
          district, raw_district, phone, notes,
          stage, requested_product, order_value, next_followup_at,
          meachat_label, assigned_by, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
      )
      .bind(
        id,
        stage === 'assigned' ? 'assigned' : 'admin',
        visitedAt,
        visitedAt,
        repInfo.repSlug,
        repInfo.repName,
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
        repInfo.meachatLabel,
        String(body.assignedBy || 'الإدارة').trim()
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
      item: created ? serializeVisit(created) : null,
      message:
        stage === 'assigned'
          ? 'تم إسناد مهمة الزيارة لشاشة المندوب بنجاح!'
          : meachatSynced
            ? 'تم تسجيل الزيارة وترحيلها تلقائياً إلى ميشات بالوسوم والحقول ✅'
            : 'تم تسجيل الزيارة بنجاح!',
    });
  } catch (err) {
    return jsonResponse(
      { ok: false, error: 'DB_ERROR', message: err instanceof Error ? err.message : 'Database error' },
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

  try {
    await ensureD1Schema(db);
    const body = (await request.json().catch(() => ({}))) as {
      id?: string;
      stage?: string;
      requestedProduct?: string;
      orderValue?: number | string | null;
      nextFollowupAt?: string;
      notes?: string;
      phone?: string;
      contactName?: string;
      district?: string;
      shopName?: string;
      repSlug?: string;
      meachatStatus?: string;
    };

    const id = String(body.id || '').trim();
    if (!id) {
      return jsonResponse({ ok: false, error: 'MISSING_ID', message: 'معرّف الزيارة مطلوب.' }, 400);
    }

    const existing = await db.prepare('SELECT * FROM rep_visits WHERE id = ?').bind(id).first<RepVisitRow>();
    if (!existing) {
      return jsonResponse({ ok: false, error: 'NOT_FOUND', message: 'الزيارة غير موجودة.' }, 404);
    }

    const sets: string[] = ["updated_at = datetime('now')"];
    const params: unknown[] = [];

    if (body.stage !== undefined && VALID_STAGES.includes(body.stage as VisitStage)) {
      sets.push('stage = ?');
      params.push(body.stage);
    }
    if (body.shopName !== undefined && String(body.shopName).trim()) {
      sets.push('shop_name = ?');
      params.push(String(body.shopName).trim());
    }
    if (body.district !== undefined) {
      sets.push('district = ?');
      params.push(normalizeDistrict(body.district));
    }
    if (body.phone !== undefined) {
      const parsed = extractPhoneAndContact(body.phone, body.contactName ?? existing.contact_name);
      sets.push('phone = ?');
      params.push(parsed.phone);
      if (body.contactName === undefined && parsed.contactName && !existing.contact_name) {
        sets.push('contact_name = ?');
        params.push(parsed.contactName);
      }
    }
    if (body.contactName !== undefined) {
      sets.push('contact_name = ?');
      params.push(String(body.contactName).trim());
    }
    if (body.notes !== undefined) {
      sets.push('notes = ?');
      params.push(String(body.notes).trim());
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
    if (body.repSlug !== undefined && String(body.repSlug).trim()) {
      const repInfo = normalizeRepIdentity(body.repSlug);
      sets.push('rep_slug = ?, rep_name = ?, meachat_label = ?');
      params.push(repInfo.repSlug, repInfo.repName, repInfo.meachatLabel);
    }
    if (body.meachatStatus !== undefined) {
      sets.push('meachat_status = ?');
      params.push(String(body.meachatStatus).trim());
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
    return jsonResponse({ ok: true, meachatSynced, item: updated ? serializeVisit(updated) : null });
  } catch (err) {
    return jsonResponse(
      { ok: false, error: 'DB_ERROR', message: err instanceof Error ? err.message : 'Database error' },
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
    const id = (url.searchParams.get('id') || '').trim();
    if (!id) {
      return jsonResponse({ ok: false, error: 'MISSING_ID', message: 'معرّف الزيارة مطلوب.' }, 400);
    }
    await db.prepare('DELETE FROM rep_visits WHERE id = ?').bind(id).run();
    return jsonResponse({ ok: true, id });
  } catch (err) {
    return jsonResponse(
      { ok: false, error: 'DB_ERROR', message: err instanceof Error ? err.message : 'Database error' },
      500
    );
  }
}
