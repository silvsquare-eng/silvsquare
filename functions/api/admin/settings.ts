import settingsData from '../../../src/data/settings.json' with { type: 'json' };
import { ensureD1Schema, getDb, jsonResponse, type PagesContext } from '../../_lib/d1';

function flattenDefaults(obj: Record<string, unknown>, prefix = '', out: Record<string, string> = {}): Record<string, string> {
  for (const [k, v] of Object.entries(obj || {})) {
    const fullKey = prefix ? `${prefix}.${k}` : k;
    if (v !== null && typeof v === 'object' && !Array.isArray(v)) {
      flattenDefaults(v as Record<string, unknown>, fullKey, out);
    } else if (v !== undefined) {
      out[fullKey] = typeof v === 'string' ? v : JSON.stringify(v);
    }
  }
  return out;
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { env } = context;
  const db = getDb(env);
  const merged = flattenDefaults(settingsData as unknown as Record<string, unknown>);

  if (!db) {
    return jsonResponse({ ok: true, dbBound: false, settings: merged });
  }

  try {
    await ensureD1Schema(db);
    const rows = await db.prepare(`SELECT key, value FROM settings`).all<{ key: string; value: string }>();
    for (const row of rows.results || []) {
      if (row.key) merged[row.key] = row.value;
    }
    return jsonResponse({ ok: true, dbBound: true, settings: merged });
  } catch (err) {
    return jsonResponse(
      { ok: false, error: 'DB_ERROR', message: err instanceof Error ? err.message : 'Database error' },
      500
    );
  }
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { env, request } = context;
  const db = getDb(env);
  if (!db) {
    return jsonResponse({ ok: false, error: 'DB_NOT_BOUND', message: 'قاعدة البيانات D1 غير مربوطة.' }, 503);
  }

  try {
    await ensureD1Schema(db);
    const body = (await request.json()) as { settings?: Record<string, string | boolean | number> };
    const entries = Object.entries(body.settings || {}).filter(([k]) => k.trim().length > 0 && k.trim().length <= 120);

    if (entries.length === 0) {
      return jsonResponse({ ok: false, error: 'NO_SETTINGS', message: 'لا توجد إعدادات للحفظ.' }, 400);
    }

    const sql = `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, datetime('now'))
                 ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`;

    await db.batch(entries.map(([k, v]) => db.prepare(sql).bind(k.trim(), String(v ?? ''))));

    return jsonResponse({ ok: true, savedCount: entries.length });
  } catch (err) {
    return jsonResponse(
      { ok: false, error: 'DB_ERROR', message: err instanceof Error ? err.message : 'Database error' },
      500
    );
  }
}
