import type { AdminEnv, D1Database } from './d1';
import { getRiyadhNowString, type RepVisitRow, type VisitStage } from './repVisits';

const DEFAULT_MEACHAT_API_BASE = 'https://app.meachat.com/api/v2';

export const STAGE_LABELS_AR: Record<VisitStage, string> = {
  assigned: 'مهمة مسندة',
  first_visit: 'زيارة أولى',
  interested: 'مهتم',
  samples: 'أخذ عينات',
  quoted: 'طلب تسعيرة',
  ordered: 'تم الطلب',
  declined: 'امتنع',
};

const ALL_STAGE_TAGS = [
  'stage-assigned',
  'stage-first-visit',
  'stage-interested',
  'stage-samples',
  'stage-quoted',
  'stage-ordered',
  'stage-declined',
];

export interface MeachatSyncResult {
  ok: boolean;
  skipped?: boolean;
  status: 'synced' | 'error' | 'skipped';
  mode: 'api_v2' | 'webhook' | 'none';
  tags: string[];
  customFields: Record<string, string>;
  error?: string;
  ipBlocked?: boolean;
}

export function isMeachatAutoSyncConfigured(env: AdminEnv): boolean {
  const hasApi = Boolean((env.MEACHAT_API_TOKEN || '').trim() && (env.MEACHAT_PHONE_NUMBER_ID || '').trim());
  const hasWebhook = Boolean((env.MEACHAT_WEBHOOK_URL || '').trim());
  return hasApi || hasWebhook;
}

export function computeVisitMeachatTags(visit: Pick<RepVisitRow, 'rep_slug' | 'meachat_label' | 'stage' | 'district'>): string[] {
  const tags: string[] = ['field-visit'];

  const repTag = (visit.meachat_label || `rep-${visit.rep_slug || 'sales'}`).trim();
  if (repTag) tags.push(repTag);

  const stageTag = `stage-${String(visit.stage || 'first_visit').replace(/_/g, '-')}`;
  tags.push(stageTag);

  const dist = String(visit.district || '').trim();
  if (dist && dist !== 'غير محدد') {
    const cleanDist = dist
      .replace(/^حي\s+/, '')
      .replace(/[()]/g, '')
      .trim()
      .replace(/\s+/g, '-');
    if (cleanDist) {
      tags.push(`حي-${cleanDist}`);
    }
  }

  return Array.from(new Set(tags));
}

export function computeVisitMeachatCustomFields(
  visit: Pick<RepVisitRow, 'shop_name' | 'district' | 'rep_name' | 'rep_slug' | 'stage' | 'requested_product'>
): Record<string, string> {
  const stageAr = STAGE_LABELS_AR[visit.stage] || 'زيارة أولى';
  const catalogUrl = `https://silvsquare.com/catalog/?rep=${encodeURIComponent(visit.rep_slug || 'omar')}`;
  return {
    shop_name: (visit.shop_name || '').trim() || 'غير محدد',
    district: (visit.district || '').trim() || 'غير محدد',
    rep_name: (visit.rep_name || '').trim() || 'المبيعات',
    stage: stageAr,
    requested_product: (visit.requested_product || '').trim() || 'غير محدد',
    catalog_url: catalogUrl,
  };
}

function formatMeachatError(rawMsg: string): { message: string; ipBlocked: boolean } {
  const lower = rawMsg.toLowerCase();
  if (lower.includes('access denied from this location')) {
    return {
      ipBlocked: true,
      message:
        'ميشات رفض الاتصال بسبب قيد القائمة البيضاء للـ IP (الإعدادات والربط ← الأمان ← إدارة IP). عطّل قيد الـ IP على الـ api أو أضف Webhook Workflow.',
    };
  }
  return { ipBlocked: false, message: rawMsg || 'تعذّر الاتصال بميشات.' };
}

async function meachatRequest(
  baseUrl: string,
  token: string,
  path: string,
  method: 'GET' | 'POST' | 'PATCH',
  formParams?: Record<string, string>
): Promise<{ ok: boolean; status: number; data: Record<string, unknown>; error?: string; ipBlocked?: boolean }> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/json',
  };
  let body: string | undefined;
  if (formParams && method !== 'GET') {
    headers['Content-Type'] = 'application/x-www-form-urlencoded';
    const usp = new URLSearchParams();
    for (const [k, v] of Object.entries(formParams)) {
      usp.set(k, v);
    }
    body = usp.toString();
  }

  const res = await fetch(`${baseUrl}${path}`, { method, headers, body });
  const text = await res.text();
  let json: Record<string, unknown> = {};
  try {
    json = JSON.parse(text) as Record<string, unknown>;
  } catch {
    json = { raw: text.slice(0, 300) };
  }

  const statusField = json.status;
  const logicalFail = statusField === '0' || statusField === 0 || json.error === true;
  if (!res.ok || logicalFail) {
    const rawMsg =
      typeof json.message === 'string'
        ? json.message
        : typeof json.error === 'string'
          ? json.error
          : `HTTP ${res.status}`;
    const parsed = formatMeachatError(rawMsg);
    return { ok: false, status: res.status, data: json, error: parsed.message, ipBlocked: parsed.ipBlocked };
  }

  return { ok: true, status: res.status, data: json };
}

async function loadMeachatLabels(
  baseUrl: string,
  token: string,
  labelCache: Map<string, string>
): Promise<{ ok: boolean; error?: string; ipBlocked?: boolean }> {
  if (labelCache.size > 0) return { ok: true };
  const res = await meachatRequest(baseUrl, token, '/whatsapp/label/list/get', 'GET');
  if (!res.ok) return { ok: false, error: res.error, ipBlocked: res.ipBlocked };

  const list = Array.isArray(res.data.message)
    ? (res.data.message as Array<{ id?: number | string; label_name?: string }>)
    : Array.isArray(res.data.data)
      ? (res.data.data as Array<{ id?: number | string; label_name?: string }>)
      : [];

  for (const item of list) {
    const name = String(item.label_name || '').trim();
    const id = item.id !== undefined && item.id !== null ? String(item.id) : '';
    if (name && id) {
      labelCache.set(name.toLowerCase(), id);
    }
  }
  return { ok: true };
}

async function ensureMeachatLabelIds(
  baseUrl: string,
  token: string,
  tagNames: string[],
  labelCache: Map<string, string>
): Promise<{ ok: boolean; ids: string[]; error?: string; ipBlocked?: boolean }> {
  const loaded = await loadMeachatLabels(baseUrl, token, labelCache);
  if (!loaded.ok) return { ok: false, ids: [], error: loaded.error, ipBlocked: loaded.ipBlocked };

  const missing = tagNames.filter((t) => !labelCache.has(t.toLowerCase()));
  if (missing.length > 0) {
    for (const labelName of missing) {
      const cr = await meachatRequest(baseUrl, token, '/whatsapp/label/create', 'POST', {
        label_name: labelName,
      });
      if (!cr.ok && cr.ipBlocked) {
        return { ok: false, ids: [], error: cr.error, ipBlocked: true };
      }
    }
    // Reload labels to capture newly created IDs
    labelCache.clear();
    const reloaded = await loadMeachatLabels(baseUrl, token, labelCache);
    if (!reloaded.ok) return { ok: false, ids: [], error: reloaded.error, ipBlocked: reloaded.ipBlocked };
  }

  const ids = tagNames
    .map((t) => labelCache.get(t.toLowerCase()))
    .filter((id): id is string => Boolean(id));

  return { ok: true, ids };
}

/**
 * Syncs a single field visit (must have a phone number) to MeaChat:
 * 1) Creates/upserts the WhatsApp subscriber under Silver Square's phone_number_id
 * 2) Auto-creates & assigns broadcast-ready tags (field-visit, rep-*, stage-*, حي-*)
 * 3) Removes stale stage-* tags so segmentations stay accurate
 * 4) Assigns all 6 Custom Fields (shop_name, district, rep_name, stage, requested_product, catalog_url)
 * 5) Adds initial visit note (on first sync only)
 * 6) Updates `meachat_status` & `meachat_synced_at` in D1
 */
export async function syncVisitToMeachat(
  visit: RepVisitRow,
  env: AdminEnv,
  db: D1Database,
  labelCache: Map<string, string> = new Map()
): Promise<MeachatSyncResult> {
  const tags = computeVisitMeachatTags(visit);
  const customFields = computeVisitMeachatCustomFields(visit);

  const phone = String(visit.phone || '').replace(/\D/g, '');
  if (!phone || phone.length < 9) {
    return { ok: false, skipped: true, status: 'skipped', mode: 'none', tags, customFields };
  }

  const token = (env.MEACHAT_API_TOKEN || '').trim();
  const phoneNumberId = (env.MEACHAT_PHONE_NUMBER_ID || '').trim();
  const webhookUrl = (env.MEACHAT_WEBHOOK_URL || '').trim();
  const baseUrl = (env.MEACHAT_API_BASE || DEFAULT_MEACHAT_API_BASE).replace(/\/+$/, '');
  const nowStr = getRiyadhNowString();

  // Mode 1: Direct MeaChat API v2 (Preferred — full Subscriber + Tags + Custom Fields + Notes)
  if (token && phoneNumberId) {
    try {
      const subscriberName = visit.contact_name
        ? `${visit.shop_name} (${visit.contact_name})`
        : visit.shop_name;

      // 1) Create subscriber (ignore "already exists" error, fail only on IP/Auth error)
      const createRes = await meachatRequest(baseUrl, token, '/whatsapp/subscriber/create', 'POST', {
        phoneNumberID: phoneNumberId,
        name: subscriberName.slice(0, 120),
        phoneNumber: phone,
      });

      if (!createRes.ok) {
        const lowerErr = (createRes.error || '').toLowerCase();
        const isAlreadyExists =
          lowerErr.includes('exist') ||
          lowerErr.includes('already') ||
          lowerErr.includes('duplicate') ||
          lowerErr.includes('موجود');
        if (!isAlreadyExists) {
          await db
            .prepare(`UPDATE rep_visits SET meachat_status = 'error', updated_at = datetime('now') WHERE id = ?`)
            .bind(visit.id)
            .run();
          return {
            ok: false,
            status: 'error',
            mode: 'api_v2',
            tags,
            customFields,
            error: createRes.error,
            ipBlocked: createRes.ipBlocked,
          };
        }
      }

      // 2) Ensure & assign broadcast tags
      const labelRes = await ensureMeachatLabelIds(baseUrl, token, tags, labelCache);
      if (!labelRes.ok) {
        await db
          .prepare(`UPDATE rep_visits SET meachat_status = 'error', updated_at = datetime('now') WHERE id = ?`)
          .bind(visit.id)
          .run();
        return {
          ok: false,
          status: 'error',
          mode: 'api_v2',
          tags,
          customFields,
          error: labelRes.error,
          ipBlocked: labelRes.ipBlocked,
        };
      }

      // Remove stale stage-* labels if subscriber changed stage
      const currentStageTag = `stage-${String(visit.stage || 'first_visit').replace(/_/g, '-')}`;
      const staleStageIds = ALL_STAGE_TAGS.filter((t) => t !== currentStageTag)
        .map((t) => labelCache.get(t.toLowerCase()))
        .filter((id): id is string => Boolean(id));
      if (staleStageIds.length > 0 && visit.meachat_status === 'synced') {
        await meachatRequest(baseUrl, token, '/whatsapp/subscriber/chat/labels/remove', 'PATCH', {
          phone_number_id: phoneNumberId,
          phone_number: phone,
          label_ids: staleStageIds.join(','),
        }).catch(() => null);
      }

      if (labelRes.ids.length > 0) {
        const assignLabelsRes = await meachatRequest(
          baseUrl,
          token,
          '/whatsapp/subscriber/chat/labels/assign',
          'PATCH',
          {
            phone_number_id: phoneNumberId,
            phone_number: phone,
            label_ids: labelRes.ids.join(','),
          }
        );
        if (!assignLabelsRes.ok) {
          const lbErr = (assignLabelsRes.error || '').toLowerCase();
          const alreadyTagged =
            lbErr.includes('لم يتم العثور على تصنيفات') ||
            lbErr.includes('no label') ||
            lbErr.includes('already');
          if (!alreadyTagged) {
            await db
              .prepare(`UPDATE rep_visits SET meachat_status = 'error', updated_at = datetime('now') WHERE id = ?`)
              .bind(visit.id)
              .run();
            return {
              ok: false,
              status: 'error',
              mode: 'api_v2',
              tags,
              customFields,
              error: assignLabelsRes.error,
              ipBlocked: assignLabelsRes.ipBlocked,
            };
          }
        }
      }

      // 3) Assign all 6 broadcast custom fields
      const cfRes = await meachatRequest(
        baseUrl,
        token,
        '/whatsapp/subscriber/chat/custom-fields/assign',
        'PATCH',
        {
          phone_number_id: phoneNumberId,
          phone_number: phone,
          custom_fields: JSON.stringify(customFields),
        }
      );
      if (!cfRes.ok) {
        await db
          .prepare(`UPDATE rep_visits SET meachat_status = 'error', updated_at = datetime('now') WHERE id = ?`)
          .bind(visit.id)
          .run();
        return {
          ok: false,
          status: 'error',
          mode: 'api_v2',
          tags,
          customFields,
          error: cfRes.error,
          ipBlocked: cfRes.ipBlocked,
        };
      }

      // 4) Add visit note once on first sync
      if (visit.notes && visit.meachat_status !== 'synced') {
        const noteText = `[زيارة ${visit.rep_name} — ${visit.district}] ${visit.notes}`.slice(0, 500);
        await meachatRequest(baseUrl, token, '/whatsapp/subscriber/chat/notes/create', 'POST', {
          phone_number_id: phoneNumberId,
          phone_number: phone,
          note_text: noteText,
        }).catch(() => null);
      }

      // 5) Mark synced in D1
      await db
        .prepare(
          `UPDATE rep_visits SET meachat_status = 'synced', meachat_synced_at = ?, updated_at = datetime('now') WHERE id = ?`
        )
        .bind(nowStr, visit.id)
        .run();

      return { ok: true, status: 'synced', mode: 'api_v2', tags, customFields };
    } catch (err) {
      await db
        .prepare(`UPDATE rep_visits SET meachat_status = 'error', updated_at = datetime('now') WHERE id = ?`)
        .bind(visit.id)
        .run();
      return {
        ok: false,
        status: 'error',
        mode: 'api_v2',
        tags,
        customFields,
        error: err instanceof Error ? err.message : 'فشل الاتصال بميشات.',
      };
    }
  }

  // Mode 2: Custom MeaChat Webhook Workflow URL fallback
  if (webhookUrl) {
    try {
      const resp = await fetch(webhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          phone,
          name: visit.contact_name ? `${visit.shop_name} (${visit.contact_name})` : visit.shop_name,
          shop_name: visit.shop_name,
          contact_name: visit.contact_name || '',
          district: visit.district,
          rep_slug: visit.rep_slug,
          rep_name: visit.rep_name,
          stage: visit.stage,
          stage_ar: customFields.stage,
          requested_product: customFields.requested_product,
          catalog_url: customFields.catalog_url,
          notes: visit.notes || '',
          tags,
          label: visit.meachat_label || `rep-${visit.rep_slug}`,
          custom_fields: customFields,
        }),
      });
      if (!resp.ok) {
        return {
          ok: false,
          status: 'error',
          mode: 'webhook',
          tags,
          customFields,
          error: `Webhook HTTP ${resp.status}`,
        };
      }
      await db
        .prepare(
          `UPDATE rep_visits SET meachat_status = 'synced', meachat_synced_at = ?, updated_at = datetime('now') WHERE id = ?`
        )
        .bind(nowStr, visit.id)
        .run();
      return { ok: true, status: 'synced', mode: 'webhook', tags, customFields };
    } catch (err) {
      return {
        ok: false,
        status: 'error',
        mode: 'webhook',
        tags,
        customFields,
        error: err instanceof Error ? err.message : 'فشل إرسال Webhook.',
      };
    }
  }

  return { ok: false, skipped: true, status: 'skipped', mode: 'none', tags, customFields };
}

/**
 * Bulk-syncs up to `limit` visits that have a phone number and are not yet synced to MeaChat.
 * Stops early if MeaChat returns an IP Whitelist block so we don't waste requests.
 */
export async function syncUnsyncedVisitsBatch(
  db: D1Database,
  env: AdminEnv,
  limit = 15
): Promise<{
  synced: number;
  failed: number;
  remaining: number;
  lastError?: string;
  ipBlocked?: boolean;
}> {
  if (!isMeachatAutoSyncConfigured(env)) {
    return {
      synced: 0,
      failed: 0,
      remaining: 0,
      lastError: 'متغيرات ميشات (MEACHAT_API_TOKEN و MEACHAT_PHONE_NUMBER_ID) غير مضبوطة.',
    };
  }

  const rowsRes = await db
    .prepare(
      `SELECT * FROM rep_visits WHERE phone != '' AND meachat_status != 'synced' ORDER BY visited_at DESC LIMIT ?`
    )
    .bind(Math.max(1, Math.min(30, limit)))
    .all<RepVisitRow>();

  const rows = rowsRes.results || [];
  const labelCache = new Map<string, string>();
  let synced = 0;
  let failed = 0;
  let lastError: string | undefined;
  let ipBlocked = false;

  for (const row of rows) {
    const res = await syncVisitToMeachat(row, env, db, labelCache);
    if (res.ok) {
      synced++;
    } else if (!res.skipped) {
      failed++;
      lastError = res.error;
      if (res.ipBlocked) {
        ipBlocked = true;
        break;
      }
    }
  }

  const remRow = await db
    .prepare(`SELECT COUNT(*) as cnt FROM rep_visits WHERE phone != '' AND meachat_status != 'synced'`)
    .first<{ cnt: number }>();

  return {
    synced,
    failed,
    remaining: Number(remRow?.cnt || 0),
    lastError,
    ipBlocked,
  };
}
