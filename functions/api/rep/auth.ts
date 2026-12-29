import { ensureD1Schema, getDb, jsonResponse, timingSafeEqual, type PagesContext } from '../../_lib/d1';
import {
  clearRepSessionCookie,
  createRepSessionCookie,
  normalizeRepIdentity,
  resolveExpectedRepPin,
  toEnglishDigits,
  verifyRepSession,
} from '../../_lib/repVisits';

interface RepDbRow {
  slug: string;
  name: string;
  phone: string;
  active: number;
  mobile_pin?: string;
  daily_target?: number;
}

const DEFAULT_FALLBACK_REPS = [
  { slug: 'busultan', name: 'أبوسلطان', phone: '966542966582', daily_target: 10 },
  { slug: 'omar', name: 'عمر', phone: '966548008247', daily_target: 10 },
  { slug: 'buamer', name: 'بوعامر', phone: '966546101912', daily_target: 10 },
  { slug: 'mohammed', name: 'محمد', phone: '966546602454', daily_target: 10 },
  { slug: 'aljabri', name: 'الجابري', phone: '966564779087', daily_target: 10 },
];

async function getActiveRepsList(db: NonNullable<ReturnType<typeof getDb>>): Promise<RepDbRow[]> {
  const res = await db
    .prepare('SELECT slug, name, phone, active, mobile_pin, daily_target FROM reps WHERE active = 1 ORDER BY qr_order ASC, slug ASC')
    .all<RepDbRow>();

  const map = new Map<string, RepDbRow>();
  for (const r of res.results || []) {
    const info = normalizeRepIdentity(r.slug);
    map.set(r.slug.toLowerCase(), {
      ...r,
      name: r.name && r.name.toLowerCase() !== r.slug.toLowerCase() ? r.name : info.repName,
    });
  }

  // Ensure any rep who already has visits in rep_visits is selectable even if not yet added to reps table
  const visitReps = await db
    .prepare('SELECT DISTINCT rep_slug, rep_name FROM rep_visits')
    .all<{ rep_slug: string; rep_name: string }>();
  for (const vr of visitReps.results || []) {
    const key = (vr.rep_slug || '').toLowerCase();
    if (key && !map.has(key)) {
      const fb = DEFAULT_FALLBACK_REPS.find((d) => d.slug === key);
      map.set(key, {
        slug: key,
        name: vr.rep_name || fb?.name || key,
        phone: fb?.phone || '',
        active: 1,
        mobile_pin: '',
        daily_target: 10,
      });
    }
  }

  if (map.size === 0) {
    return DEFAULT_FALLBACK_REPS.map((r) => ({ ...r, active: 1, mobile_pin: '' }));
  }
  return Array.from(map.values());
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const db = getDb(env);
  if (!db) {
    return jsonResponse({ ok: false, error: 'DB_NOT_BOUND', message: 'قاعدة البيانات غير مربوطة.' }, 503);
  }

  try {
    await ensureD1Schema(db);
    const reps = await getActiveRepsList(db);
    const session = await verifyRepSession(request, env);
    const currentRep = session.ok && session.repSlug
      ? reps.find((r) => r.slug.toLowerCase() === session.repSlug?.toLowerCase()) || null
      : null;

    return jsonResponse({
      ok: true,
      authenticated: Boolean(currentRep),
      rep: currentRep
        ? {
            slug: currentRep.slug,
            name: currentRep.name,
            phone: currentRep.phone,
            dailyTarget: Number(currentRep.daily_target || 10),
          }
        : null,
      // Public selector list — only slug + display name (never expose phone or PIN!)
      availableReps: reps.map((r) => ({
        slug: r.slug,
        name: r.name,
      })),
    });
  } catch (err) {
    return jsonResponse(
      { ok: false, error: 'AUTH_ERROR', message: err instanceof Error ? err.message : 'تعذّر تحميل بيانات المناديب.' },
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
    const body = (await request.json().catch(() => ({}))) as { slug?: string; pin?: string };
    const slug = String(body.slug || '').trim().toLowerCase();
    const pin = toEnglishDigits(String(body.pin || '')).replace(/\D/g, '').trim();

    if (!slug || pin.length < 4) {
      return jsonResponse({ ok: false, error: 'INVALID_INPUT', message: 'اختر اسم المندوب وأدخل رمز الدخول (4 أرقام).' }, 400);
    }

    const reps = await getActiveRepsList(db);
    const target = reps.find((r) => r.slug.toLowerCase() === slug);
    if (!target) {
      return jsonResponse({ ok: false, error: 'REP_NOT_FOUND', message: 'حساب المندوب غير موجود أو غير نشط.' }, 404);
    }

    const expectedPin = resolveExpectedRepPin(target.mobile_pin, target.phone);
    if (!(await timingSafeEqual(pin, expectedPin))) {
      return jsonResponse({ ok: false, error: 'WRONG_PIN', message: 'رمز الدخول غير صحيح. (الافتراضي: آخر 4 أرقام من جوالك)' }, 401);
    }

    const isHttps = new URL(request.url).protocol === 'https:';
    const setCookie = await createRepSessionCookie(target.slug, env, isHttps);

    return jsonResponse(
      {
        ok: true,
        authenticated: true,
        rep: {
          slug: target.slug,
          name: target.name,
          phone: target.phone,
          dailyTarget: Number(target.daily_target || 10),
        },
      },
      200,
      { 'Set-Cookie': setCookie }
    );
  } catch (err) {
    return jsonResponse(
      { ok: false, error: 'AUTH_ERROR', message: err instanceof Error ? err.message : 'فشل تسجيل الدخول.' },
      500
    );
  }
}

export async function onRequestDelete(context: PagesContext): Promise<Response> {
  const isHttps = new URL(context.request.url).protocol === 'https:';
  return jsonResponse({ ok: true, authenticated: false }, 200, {
    'Set-Cookie': clearRepSessionCookie(isHttps),
  });
}
