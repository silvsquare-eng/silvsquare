import { ensureD1Schema, getDb, jsonResponse, type PagesContext } from '../../_lib/d1';

interface RepRow {
  slug: string;
  name: string;
  phone: string;
  active: number;
  show_in_qr?: number;
  qr_name?: string;
  qr_role?: string;
  qr_order?: number;
  mobile_pin?: string;
  daily_target?: number;
  notes: string;
  created_at: string;
  updated_at: string;
}

function normalizeSaudiPhone(raw: string): string {
  let cleaned = String(raw || '').replace(/\D/g, '');
  if (cleaned.startsWith('00')) {
    cleaned = cleaned.substring(2);
  }
  if (cleaned.startsWith('05') && cleaned.length === 10) {
    cleaned = '966' + cleaned.substring(1);
  } else if (cleaned.startsWith('5') && cleaned.length === 9) {
    cleaned = '966' + cleaned;
  }
  return cleaned;
}

function normalizeSlug(raw: string): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9_-]/g, '');
}

function serializeRep(row: RepRow) {
  return {
    slug: row.slug,
    name: row.name || '',
    phone: row.phone,
    active: row.active !== 0,
    showInQr: row.show_in_qr !== 0,
    qrName: row.qr_name || '',
    qrRole: row.qr_role || 'مستشار المبيعات',
    qrOrder: Number.isFinite(Number(row.qr_order)) ? Number(row.qr_order) : 10,
    mobilePin: row.mobile_pin || '',
    dailyTarget: Number.isFinite(Number(row.daily_target)) && Number(row.daily_target) > 0 ? Number(row.daily_target) : 10,
    notes: row.notes || '',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { env } = context;
  const db = getDb(env);
  if (!db) {
    return jsonResponse({ ok: false, error: 'DB_NOT_BOUND', message: 'قاعدة البيانات غير مربوطة بعد.' }, 503);
  }

  try {
    await ensureD1Schema(db);
    const res = await db
      .prepare('SELECT * FROM reps ORDER BY active DESC, qr_order ASC, slug ASC')
      .all<RepRow>();

    return jsonResponse({
      ok: true,
      items: (res.results || []).map(serializeRep),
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
    return jsonResponse({ ok: false, error: 'DB_NOT_BOUND', message: 'قاعدة البيانات غير مربوطة بعد.' }, 503);
  }

  try {
    await ensureD1Schema(db);
    const body = (await request.json().catch(() => ({}))) as {
      action?: string;
      reps?: {
        slug: string;
        name?: string;
        phone: string;
        active?: boolean;
        showInQr?: boolean;
        qrName?: string;
        qrRole?: string;
        qrOrder?: number;
        notes?: string;
      }[];
      slug?: string;
      name?: string;
      phone?: string;
      active?: boolean;
      showInQr?: boolean;
      qrName?: string;
      qrRole?: string;
      qrOrder?: number;
      mobilePin?: string;
      dailyTarget?: number;
      notes?: string;
    };

    // Bulk seed existing static reps without overwriting existing entries
    if (body.action === 'seed' && Array.isArray(body.reps)) {
      const statements = [];
      let idx = 0;
      for (const item of body.reps) {
        const slug = normalizeSlug(item.slug || '');
        const phone = normalizeSaudiPhone(item.phone || '');
        if (!slug || phone.length < 9) continue;
        idx += 1;
        const defaultShowInQr = slug === 'bumohamed' ? 0 : item.showInQr === false ? 0 : 1;
        statements.push(
          db
            .prepare(
              `INSERT INTO reps (slug, name, phone, active, show_in_qr, qr_name, qr_role, qr_order, notes, updated_at)
               VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, datetime('now'))
               ON CONFLICT(slug) DO NOTHING`
            )
            .bind(
              slug,
              String(item.name || '').trim(),
              phone,
              item.active === false ? 0 : 1,
              defaultShowInQr,
              String(item.qrName || '').trim(),
              String(item.qrRole || 'مستشار المبيعات').trim() || 'مستشار المبيعات',
              Number.isFinite(Number(item.qrOrder)) ? Number(item.qrOrder) : idx * 10,
              String(item.notes || '').trim()
            )
        );
      }
      if (statements.length > 0) {
        await db.batch(statements);
      }
      const res = await db
        .prepare('SELECT * FROM reps ORDER BY active DESC, qr_order ASC, slug ASC')
        .all<RepRow>();
      return jsonResponse({
        ok: true,
        seeded: statements.length,
        items: (res.results || []).map(serializeRep),
      });
    }

    const slug = normalizeSlug(body.slug || '');
    if (!slug || slug.length < 2 || slug.length > 40) {
      return jsonResponse(
        {
          ok: false,
          error: 'INVALID_SLUG',
          message: 'معرّف المندوب يجب أن يكون بالإنجليزية/أرقام (مثال: ahmed أو busultan) بطول 2 إلى 40 حرف.',
        },
        400
      );
    }

    const phone = normalizeSaudiPhone(body.phone || '');
    if (phone.length < 9 || phone.length > 15) {
      return jsonResponse(
        {
          ok: false,
          error: 'INVALID_PHONE',
          message: 'أدخل رقم جوال واتساب صحيح (مثال: 05xxxxxxxx أو 9665xxxxxxxx).',
        },
        400
      );
    }

    const name = String(body.name || '').trim();
    const notes = String(body.notes || '').trim();
    const active = body.active === false ? 0 : 1;
    const showInQr = body.showInQr === false ? 0 : 1;
    const qrName = String(body.qrName ?? '').trim();
    const qrRole = String(body.qrRole || '').trim() || 'مستشار المبيعات';
    const qrOrder = Number.isFinite(Number(body.qrOrder)) ? Math.round(Number(body.qrOrder)) : 10;
    const mobilePin = String(body.mobilePin ?? '').replace(/\D/g, '').slice(0, 8);
    const dailyTargetRaw = Number(body.dailyTarget);
    const dailyTarget = Number.isFinite(dailyTargetRaw) && dailyTargetRaw >= 1 ? Math.min(100, Math.round(dailyTargetRaw)) : 10;

    await db
      .prepare(
        `INSERT INTO reps (slug, name, phone, active, show_in_qr, qr_name, qr_role, qr_order, mobile_pin, daily_target, notes, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, datetime('now'))
         ON CONFLICT(slug) DO UPDATE SET
           name = excluded.name,
           phone = excluded.phone,
           active = excluded.active,
           show_in_qr = excluded.show_in_qr,
           qr_name = excluded.qr_name,
           qr_role = excluded.qr_role,
           qr_order = excluded.qr_order,
           mobile_pin = excluded.mobile_pin,
           daily_target = excluded.daily_target,
           notes = excluded.notes,
           updated_at = datetime('now')`
      )
      .bind(slug, name, phone, active, showInQr, qrName, qrRole, qrOrder, mobilePin, dailyTarget, notes)
      .run();

    const saved = await db.prepare('SELECT * FROM reps WHERE slug = ?1').bind(slug).first<RepRow>();
    return jsonResponse({
      ok: true,
      rep: saved ? serializeRep(saved) : null,
    });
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
    return jsonResponse({ ok: false, error: 'DB_NOT_BOUND', message: 'قاعدة البيانات غير مربوطة بعد.' }, 503);
  }

  try {
    await ensureD1Schema(db);
    const url = new URL(request.url);
    const slug = normalizeSlug(url.searchParams.get('slug') || '');
    if (!slug) {
      return jsonResponse({ ok: false, error: 'MISSING_SLUG', message: 'معرّف المندوب مطلوب.' }, 400);
    }

    await db.prepare('DELETE FROM reps WHERE slug = ?1').bind(slug).run();
    return jsonResponse({ ok: true, deleted: slug });
  } catch (err) {
    return jsonResponse(
      { ok: false, error: 'DB_ERROR', message: err instanceof Error ? err.message : 'Database error' },
      500
    );
  }
}
