import { ensureD1Schema, getDb, jsonResponse, type PagesContext } from '../../_lib/d1';

const DEFAULT_MEACHAT_API_BASE = 'https://app.meachat.com/api/v2';

const REP_SLUG_AR_MAP: Record<string, string> = {
  busultan: 'أبو سلطان',
  abosultan: 'أبو سلطان',
  omar: 'عمر',
  buamer: 'أبو عامر',
  aboamer: 'أبو عامر',
  aljabri: 'الجابري',
  bumohamed: 'أبو محمد',
  mohammed: 'محمد',
};

interface RawWhatsappBotDetail {
  display_phone_number?: string;
  phone_number_id?: string;
  whatsapp_business_account_id?: string;
  whatsapp_business_name?: string;
}

interface RawSubscriber {
  subscriber_id?: number;
  subscriber_key?: string;
  chat_id?: string;
  first_name?: string;
  last_name?: string;
  email?: string | null;
  assigned_agent_id?: number | string | null;
  bot_enabled?: string | number;
  ai_enabled?: string | number;
  unseen_count?: number | string;
  subscribed_at?: string;
  last_message_time?: string;
  labels?: string[];
  custom_fields?: Record<string, unknown> | null;
}

interface RawMessage {
  id?: number;
  sender?: string;
  agent_name?: string | null;
  message_content?: string;
  conversation_time?: string;
  wa_message_id?: string;
  message_status?: string | null;
}

interface RepDbRow {
  slug: string;
  name: string;
  phone: string;
  active: number;
  qr_name?: string;
  qr_role?: string;
}

export interface ReceiverAccountInfo {
  phoneNumberId: string;
  displayPhone: string;
  digits: string;
  businessName: string;
  repSlug: string;
  repName: string;
  ownerName: string;
  isRepMatched: boolean;
  unreadChats: number;
  awaitingReplyCount: number;
}

export interface ParsedInboxMessage {
  id: number;
  sender: 'user' | 'bot' | 'agent';
  agentName: string;
  type: 'text' | 'image' | 'video' | 'audio' | 'document' | 'interactive' | 'other';
  text: string;
  mediaUrl: string;
  time: string;
  timeRiyadh: string;
}

function normalizeDigits(raw?: string | null): string {
  let d = String(raw || '').replace(/\D/g, '');
  if (d.startsWith('00966')) d = d.slice(2);
  else if (d.startsWith('05') && d.length === 10) d = '966' + d.slice(1);
  else if (d.startsWith('5') && d.length === 9) d = '966' + d;
  return d;
}

function phoneTail9(raw?: string | null): string {
  const d = normalizeDigits(raw);
  return d.length >= 9 ? d.slice(-9) : d;
}

function formatFriendlyRepName(rep: RepDbRow): string {
  const slugLower = String(rep.slug || '').trim().toLowerCase();
  const rawName = String(rep.name || '').trim();
  // If rep.name already contains Arabic letters, prefer it directly
  if (/[\u0600-\u06FF]/.test(rawName)) return rawName;
  if (REP_SLUG_AR_MAP[slugLower]) return REP_SLUG_AR_MAP[slugLower];
  return rawName || rep.slug;
}

function toRiyadhIso(utcSqlTime?: string | null): string {
  const raw = String(utcSqlTime || '').trim();
  if (!raw) return '';
  const normalized = raw.includes('T') ? raw : raw.replace(' ', 'T') + 'Z';
  const ms = Date.parse(normalized);
  if (Number.isNaN(ms)) return raw;
  const riyadh = new Date(ms + 3 * 3600 * 1000);
  return riyadh.toISOString().replace('T', ' ').slice(0, 16);
}

function getRiyadhTodayPrefix(): string {
  return new Date(Date.now() + 3 * 3600 * 1000).toISOString().slice(0, 10);
}

function parseWhatsAppMessageContent(rawContent?: string): {
  type: ParsedInboxMessage['type'];
  text: string;
  mediaUrl: string;
} {
  const content = String(rawContent || '').trim();
  if (!content) return { type: 'other', text: '', mediaUrl: '' };

  if (!content.startsWith('{')) {
    return { type: 'text', text: content.slice(0, 500), mediaUrl: '' };
  }

  try {
    const parsed = JSON.parse(content) as Record<string, unknown>;
    const entry = Array.isArray(parsed.entry) ? (parsed.entry[0] as Record<string, unknown>) : null;
    const change = entry && Array.isArray(entry.changes) ? (entry.changes[0] as Record<string, unknown>) : null;
    const value = (change?.value || parsed) as Record<string, unknown>;

    const msgObj =
      (Array.isArray(value.messages) ? (value.messages[0] as Record<string, unknown>) : null) ||
      (Array.isArray(value.message_echoes) ? (value.message_echoes[0] as Record<string, unknown>) : null) ||
      (typeof parsed.text === 'object' || typeof parsed.type === 'string' ? parsed : null);

    if (!msgObj) {
      if (typeof parsed.message === 'string') return { type: 'text', text: parsed.message.slice(0, 500), mediaUrl: '' };
      return { type: 'other', text: 'رسالة', mediaUrl: '' };
    }

    const msgType = String(msgObj.type || '').toLowerCase();
    if (msgType === 'text' || msgObj.text) {
      const tObj = msgObj.text as Record<string, unknown> | string | undefined;
      const body = typeof tObj === 'string' ? tObj : String(tObj?.body || '');
      return { type: 'text', text: body.trim().slice(0, 500) || 'رسالة نصية', mediaUrl: '' };
    }
    if (msgType === 'image' || msgObj.image) {
      const img = (msgObj.image || {}) as Record<string, unknown>;
      const caption = String(img.caption || '').trim();
      const url = String(img.url || img.link || '');
      return { type: 'image', text: caption ? `📷 ${caption}` : '📷 صورة', mediaUrl: url };
    }
    if (msgType === 'video' || msgObj.video) {
      const vid = (msgObj.video || {}) as Record<string, unknown>;
      const caption = String(vid.caption || '').trim();
      const url = String(vid.url || vid.link || '');
      return { type: 'video', text: caption ? `🎬 ${caption}` : '🎬 فيديو', mediaUrl: url };
    }
    if (msgType === 'audio' || msgObj.audio) {
      const aud = (msgObj.audio || {}) as Record<string, unknown>;
      const url = String(aud.url || aud.link || '');
      return { type: 'audio', text: '🎙️ رسالة صوتية', mediaUrl: url };
    }
    if (msgType === 'document' || msgObj.document) {
      const doc = (msgObj.document || {}) as Record<string, unknown>;
      const fname = String(doc.filename || doc.caption || 'ملف');
      const url = String(doc.url || doc.link || '');
      return { type: 'document', text: `📄 ${fname}`, mediaUrl: url };
    }
    if (msgType === 'interactive' || msgObj.interactive) {
      const inter = (msgObj.interactive || {}) as Record<string, unknown>;
      const br = inter.button_reply as Record<string, unknown> | undefined;
      const lr = inter.list_reply as Record<string, unknown> | undefined;
      const body = inter.body as Record<string, unknown> | undefined;
      const label = String(br?.title || lr?.title || body?.text || 'رد تفاعلي');
      return { type: 'interactive', text: label.slice(0, 500), mediaUrl: '' };
    }
    if (msgType === 'button' && msgObj.button) {
      const btn = msgObj.button as Record<string, unknown>;
      return { type: 'interactive', text: String(btn.text || btn.payload || 'زر'), mediaUrl: '' };
    }
    if (msgType === 'location') {
      return { type: 'other', text: '📍 موقع جغرافي', mediaUrl: '' };
    }
    if (msgType === 'sticker') {
      return { type: 'other', text: '🏷️ ملصق', mediaUrl: '' };
    }
    if (msgType === 'reaction') {
      const rx = (msgObj.reaction || {}) as Record<string, unknown>;
      return { type: 'other', text: `تفاعل ${String(rx.emoji || '👍')}`, mediaUrl: '' };
    }
    if (msgType === 'template' || msgObj.template) {
      const tpl = (msgObj.template || {}) as Record<string, unknown>;
      return { type: 'text', text: `📋 قالب: ${String(tpl.name || 'رسالة قالب')}`, mediaUrl: '' };
    }
    return { type: 'other', text: msgType ? `رسالة (${msgType})` : 'رسالة', mediaUrl: '' };
  } catch {
    return { type: 'text', text: content.slice(0, 200), mediaUrl: '' };
  }
}

function parseMessageRow(m: RawMessage): ParsedInboxMessage {
  const parsed = parseWhatsAppMessageContent(m.message_content);
  const rawSender = String(m.sender || '').toLowerCase();
  const sender: ParsedInboxMessage['sender'] =
    rawSender === 'user' ? 'user' : m.agent_name ? 'agent' : 'bot';
  return {
    id: Number(m.id || 0),
    sender,
    agentName: String(m.agent_name || '').trim(),
    type: parsed.type,
    text: parsed.text,
    mediaUrl: parsed.mediaUrl,
    time: String(m.conversation_time || ''),
    timeRiyadh: toRiyadhIso(m.conversation_time),
  };
}

async function fetchMeachat(
  baseUrl: string,
  token: string,
  path: string,
  method: 'GET' | 'POST' | 'PATCH' = 'GET',
  form?: Record<string, string>
): Promise<{ ok: boolean; status: number; data: Record<string, unknown>; error?: string }> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/json',
  };
  let body: string | undefined;
  if (form && method !== 'GET') {
    headers['Content-Type'] = 'application/x-www-form-urlencoded';
    const usp = new URLSearchParams();
    for (const [k, v] of Object.entries(form)) usp.set(k, v);
    body = usp.toString();
  }
  const res = await fetch(`${baseUrl}${path}`, { method, headers, body });
  const text = await res.text();
  let data: Record<string, unknown> = {};
  try {
    data = JSON.parse(text) as Record<string, unknown>;
  } catch {
    data = { raw: text.slice(0, 300) };
  }
  const logicalFail = data.status === '0' || data.status === 0 || data.error === true;
  if (!res.ok || logicalFail) {
    return {
      ok: false,
      status: res.status,
      data,
      error: typeof data.message === 'string' ? data.message : `HTTP ${res.status}`,
    };
  }
  return { ok: true, status: res.status, data };
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const token = (env.MEACHAT_API_TOKEN || '').trim();
  const defaultPhoneNumberId = (env.MEACHAT_PHONE_NUMBER_ID || '').trim();
  const baseUrl = (env.MEACHAT_API_BASE || DEFAULT_MEACHAT_API_BASE).replace(/\/+$/, '');

  if (!token) {
    return jsonResponse(
      {
        ok: false,
        configured: false,
        error: 'MEACHAT_NOT_CONFIGURED',
        message: 'متغير ميشات MEACHAT_API_TOKEN غير مضبوط.',
      },
      200
    );
  }

  const url = new URL(request.url);
  const phoneParam = (url.searchParams.get('phone') || '').replace(/\D/g, '');
  const requestedPhoneNumberId = (url.searchParams.get('phone_number_id') || defaultPhoneNumberId).trim();

  // Mode A: Single conversation thread preview
  if (phoneParam) {
    if (!requestedPhoneNumberId) {
      return jsonResponse({ ok: false, error: 'MISSING_PHONE_NUMBER_ID', message: 'معرّف رقم المستلم مطلوب.' }, 400);
    }
    const limit = Math.min(40, Math.max(5, Number(url.searchParams.get('limit') || 20)));
    const convRes = await fetchMeachat(
      baseUrl,
      token,
      `/whatsapp/conversation/get?phone_number_id=${encodeURIComponent(requestedPhoneNumberId)}&phone_number=${encodeURIComponent(phoneParam)}&limit=${limit}&offset=1`
    );
    if (!convRes.ok) {
      return jsonResponse({ ok: false, error: 'MEACHAT_ERROR', message: convRes.error || 'تعذّر جلب المحادثة.' }, 502);
    }
    const rawList = Array.isArray(convRes.data.message) ? (convRes.data.message as RawMessage[]) : [];
    const messages = rawList.map(parseMessageRow);
    return jsonResponse({ ok: true, phone: phoneParam, phoneNumberId: requestedPhoneNumberId, messages });
  }

  // Mode B: Multi-number unread conversations across ALL connected WhatsApp accounts
  // 1) Load MeaChat connected WhatsApp accounts + D1 reps & management settings in parallel
  const db = getDb(env);
  const [accountRes, repsRows, settingsRows] = await Promise.all([
    fetchMeachat(baseUrl, token, '/user/my-info/get'),
    (async () => {
      if (!db) return [] as RepDbRow[];
      try {
        await ensureD1Schema(db);
        const r = await db
          .prepare('SELECT slug, name, phone, active, qr_name, qr_role FROM reps ORDER BY active DESC, qr_order ASC')
          .all<RepDbRow>();
        return r.results || [];
      } catch {
        return [] as RepDbRow[];
      }
    })(),
    (async () => {
      if (!db) return {} as Record<string, string>;
      try {
        const s = await db
          .prepare(`SELECT key, value FROM settings WHERE key IN ('qr.management_phone','qr.management_name','qr.management_role','links.whatsapp','links.phone')`)
          .all<{ key: string; value: string }>();
        const map: Record<string, string> = {};
        for (const row of s.results || []) map[row.key] = row.value;
        return map;
      } catch {
        return {} as Record<string, string>;
      }
    })(),
  ]);

  // Build lookup map from last-9-digits -> best matching rep (active reps take priority)
  const repByTail = new Map<string, RepDbRow>();
  for (const rep of repsRows) {
    const tail = phoneTail9(rep.phone);
    if (!tail) continue;
    const existing = repByTail.get(tail);
    if (!existing || (rep.active === 1 && existing.active !== 1)) {
      repByTail.set(tail, rep);
    }
  }
  const mgmtTail = phoneTail9(settingsRows['qr.management_phone']);
  const mgmtLabel = (settingsRows['qr.management_role'] || settingsRows['qr.management_name'] || 'الإدارة العامة').trim();

  // Extract all connected WhatsApp Business numbers
  const accountMsg = (accountRes.ok && accountRes.data.message && typeof accountRes.data.message === 'object'
    ? (accountRes.data.message as Record<string, unknown>)
    : {}) as Record<string, unknown>;
  const rawBots = Array.isArray(accountMsg.whatsapp_bots_details)
    ? (accountMsg.whatsapp_bots_details as RawWhatsappBotDetail[])
    : [];

  const receivers: ReceiverAccountInfo[] = [];
  for (const b of rawBots) {
    const pid = String(b.phone_number_id || '').trim();
    if (!pid) continue;
    const displayPhone = String(b.display_phone_number || '').trim();
    const digits = normalizeDigits(displayPhone);
    const tail = phoneTail9(digits);
    const businessName = String(b.whatsapp_business_name || 'واتساب الأعمال').trim();
    const matchedRep = tail ? repByTail.get(tail) : undefined;
    const repName = matchedRep ? formatFriendlyRepName(matchedRep) : '';
    const isMgmt = Boolean(mgmtTail && tail === mgmtTail);

    let ownerName = businessName;
    if (repName) {
      ownerName = repName;
    } else if (isMgmt) {
      ownerName = mgmtLabel;
    }

    receivers.push({
      phoneNumberId: pid,
      displayPhone: displayPhone || (digits ? `+${digits}` : pid),
      digits,
      businessName,
      repSlug: matchedRep?.slug || '',
      repName,
      ownerName,
      isRepMatched: Boolean(matchedRep),
      unreadChats: 0,
      awaitingReplyCount: 0,
    });
  }

  // Fallback if /user/my-info/get didn't return bots list
  if (receivers.length === 0 && defaultPhoneNumberId) {
    receivers.push({
      phoneNumberId: defaultPhoneNumberId,
      displayPhone: '+966 54 296 6582',
      digits: '966542966582',
      businessName: 'متجر المربع الفضي',
      repSlug: 'busultan',
      repName: 'أبو سلطان',
      ownerName: 'أبو سلطان',
      isRepMatched: true,
      unreadChats: 0,
      awaitingReplyCount: 0,
    });
  }

  // 2) Fetch most recent active subscribers for EVERY connected WhatsApp number in parallel
  const perAccountLimit = receivers.length > 1 ? 60 : Math.min(100, Math.max(20, Number(url.searchParams.get('limit') || 100)));
  const previewLimit = Math.min(18, Math.max(0, Number(url.searchParams.get('preview') || 16)));

  const perAccountResults = await Promise.all(
    receivers.map(async (acc) => {
      const listRes = await fetchMeachat(
        baseUrl,
        token,
        `/whatsapp/subscriber/list/get?phone_number_id=${encodeURIComponent(acc.phoneNumberId)}&limit=${perAccountLimit}&offset=1&orderBy=1`
      );
      const subs = listRes.ok && Array.isArray(listRes.data.message) ? (listRes.data.message as RawSubscriber[]) : [];
      return { acc, subs, ok: listRes.ok, error: listRes.error };
    })
  );

  let scannedCount = 0;
  const combinedUnread: Array<{ acc: ReceiverAccountInfo; sub: RawSubscriber }> = [];

  for (const r of perAccountResults) {
    scannedCount += r.subs.length;
    for (const s of r.subs) {
      if (Number(s.unseen_count || 0) > 0) {
        combinedUnread.push({ acc: r.acc, sub: s });
      }
    }
  }

  // Build lookup map of internal company/management/rep phones (by last 9 digits) so internal chats are distinguished and excluded from customer stats
  const internalByTail = new Map<string, { role: 'rep' | 'management' | 'company'; label: string }>();
  for (const rep of repsRows) {
    const tail = phoneTail9(rep.phone);
    if (!tail) continue;
    const friendly = formatFriendlyRepName(rep);
    const isMgmtRep = rep.slug === 'bumohamed' || friendly.includes('الإدارة');
    if (!internalByTail.has(tail) || rep.active === 1) {
      internalByTail.set(tail, {
        role: isMgmtRep ? 'management' : 'rep',
        label: isMgmtRep ? `الإدارة (${friendly})` : `المندوب: ${friendly}`,
      });
    }
  }
  for (const k of ['qr.management_phone', 'links.whatsapp', 'links.phone']) {
    const tail = phoneTail9(settingsRows[k]);
    if (tail && !internalByTail.has(tail)) {
      internalByTail.set(tail, {
        role: k === 'qr.management_phone' ? 'management' : 'company',
        label: k === 'qr.management_phone' ? mgmtLabel : 'رقم الشركة الرسمي',
      });
    }
  }
  for (const rec of receivers) {
    const tail = phoneTail9(rec.digits);
    if (tail && !internalByTail.has(tail)) {
      internalByTail.set(tail, {
        role: 'company',
        label: rec.ownerName || rec.businessName,
      });
    }
  }

  // Sort merged unread chats globally by last_message_time DESC (newest first across all numbers!)
  combinedUnread.sort((a, b) => {
    const ta = String(a.sub.last_message_time || '');
    const tb = String(b.sub.last_message_time || '');
    return tb.localeCompare(ta);
  });

  // 3) Fetch last-message preview for the top N most recent CUSTOMER unread chats first (don't waste preview slots on internal chats)
  const previewMap = new Map<string, ParsedInboxMessage>();
  const customerUnreadOnly = combinedUnread.filter(({ sub }) => {
    const tail = phoneTail9(sub.chat_id);
    return !tail || !internalByTail.has(tail);
  });
  const topToPreview = customerUnreadOnly.slice(0, previewLimit);

  await Promise.all(
    topToPreview.map(async ({ acc, sub }) => {
      const chatId = String(sub.chat_id || '').replace(/\D/g, '');
      if (!chatId) return;
      const cacheKey = `${acc.phoneNumberId}:${chatId}`;
      try {
        const cRes = await fetchMeachat(
          baseUrl,
          token,
          `/whatsapp/conversation/get?phone_number_id=${encodeURIComponent(acc.phoneNumberId)}&phone_number=${encodeURIComponent(chatId)}&limit=1&offset=1`
        );
        if (cRes.ok && Array.isArray(cRes.data.message) && cRes.data.message.length > 0) {
          const msgs = cRes.data.message as RawMessage[];
          const last = msgs[msgs.length - 1];
          if (last) previewMap.set(cacheKey, parseMessageRow(last));
        }
      } catch {
        // Non-fatal preview skip
      }
    })
  );

  const todayPrefix = getRiyadhTodayPrefix();
  const receiverStatsMap = new Map<string, ReceiverAccountInfo>(receivers.map((r) => [r.phoneNumberId, r]));

  const items = combinedUnread.map(({ acc, sub }) => {
    const chatId = String(sub.chat_id || '').replace(/\D/g, '');
    const senderTail = phoneTail9(chatId);
    const internalMatch = senderTail ? internalByTail.get(senderTail) : undefined;
    const isInternal = Boolean(internalMatch);

    const fullName = [sub.first_name, sub.last_name].filter(Boolean).join(' ').trim() || chatId;
    const subscriberKey = String(sub.subscriber_key || `${chatId}-${acc.phoneNumberId}`);
    const lastTimeRiyadh = toRiyadhIso(sub.last_message_time);
    const cacheKey = `${acc.phoneNumberId}:${chatId}`;
    const preview = previewMap.get(cacheKey) || null;
    const labels = Array.isArray(sub.labels)
      ? sub.labels.filter((l) => !String(l).startsWith('whatsapp_csv_subscriber_'))
      : [];
    const awaitingReply = preview ? preview.sender === 'user' : null;

    // Exclude internal (management / sales reps) conversations from customer KPI counters
    if (!isInternal) {
      const statRec = receiverStatsMap.get(acc.phoneNumberId);
      if (statRec) {
        statRec.unreadChats += 1;
        if (awaitingReply === true) statRec.awaitingReplyCount += 1;
      }
    }

    return {
      subscriberId: Number(sub.subscriber_id || 0),
      subscriberKey,
      phone: chatId,
      name: fullName,
      unseenCount: Number(sub.unseen_count || 0),
      lastMessageTime: String(sub.last_message_time || ''),
      lastMessageTimeRiyadh: lastTimeRiyadh,
      isToday: lastTimeRiyadh.startsWith(todayPrefix),
      isInternal,
      internalRole: internalMatch?.role || '',
      internalLabel: internalMatch?.label || '',
      labels,
      botEnabled: String(sub.bot_enabled ?? '1') === '1',
      aiEnabled: String(sub.ai_enabled ?? '1') === '1',
      assignedAgentId: sub.assigned_agent_id ? String(sub.assigned_agent_id) : '',
      awaitingReply,
      receiverPhoneNumberId: acc.phoneNumberId,
      receiverDisplayPhone: acc.displayPhone,
      receiverDigits: acc.digits,
      receiverBusinessName: acc.businessName,
      receiverRepSlug: acc.repSlug,
      receiverRepName: acc.repName,
      receiverOwnerName: acc.ownerName,
      receiverIsRepMatched: acc.isRepMatched,
      lastMessage: preview
        ? {
            sender: preview.sender,
            type: preview.type,
            text: preview.text,
            mediaUrl: preview.mediaUrl,
            timeRiyadh: preview.timeRiyadh,
          }
        : null,
      meachatUrl: `https://app.meachat.com/all/livechat?subscriber_id=${encodeURIComponent(subscriberKey)}&from_media=whatsapp`,
      whatsappUrl: `https://wa.me/${chatId}`,
    };
  });

  const customerItems = items.filter((i) => !i.isInternal);
  const internalItems = items.filter((i) => i.isInternal);
  const awaitingReplyCount = customerItems.filter((i) => i.awaitingReply === true).length;
  const activeTodayUnread = customerItems.filter((i) => i.isToday).length;
  const totalUnseenMessages = customerItems.reduce((acc, i) => acc + i.unseenCount, 0);

  return jsonResponse({
    ok: true,
    configured: true,
    syncedAt: toRiyadhIso(new Date().toISOString()),
    receivers,
    summary: {
      scannedCount,
      accountsCount: receivers.length,
      unreadChats: customerItems.length,
      internalChatsCount: internalItems.length,
      totalUnseenMessages,
      awaitingReplyCount,
      activeTodayUnread,
      previewedCount: topToPreview.length,
    },
    items,
  });
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const token = (env.MEACHAT_API_TOKEN || '').trim();
  const defaultPhoneNumberId = (env.MEACHAT_PHONE_NUMBER_ID || '').trim();
  const baseUrl = (env.MEACHAT_API_BASE || DEFAULT_MEACHAT_API_BASE).replace(/\/+$/, '');

  if (!token) {
    return jsonResponse({ ok: false, error: 'MEACHAT_NOT_CONFIGURED', message: 'ربط ميشات غير مضبوط.' }, 503);
  }

  const body = (await request.json().catch(() => ({}))) as {
    action?: 'mark_resolved' | 'mark_open' | 'reply' | 'import_csv';
    phone?: string;
    phoneNumberId?: string;
    message?: string;
    labels?: string[];
    contacts?: Array<{ name?: string; phone?: string; note?: string }>;
  };

  const phoneNumberId = String(body.phoneNumberId || defaultPhoneNumberId).trim();
  if (!phoneNumberId) {
    return jsonResponse({ ok: false, error: 'MISSING_PHONE_NUMBER_ID', message: 'معرّف رقم المستلم مطلوب.' }, 400);
  }

  // Batch CSV Import into chosen MeaChat WhatsApp receiving number
  if (body.action === 'import_csv') {
    const rawContacts = Array.isArray(body.contacts) ? body.contacts : [];
    const seen = new Set<string>();
    const cleanContacts: Array<{ name: string; phone: string; note: string }> = [];
    for (const row of rawContacts) {
      const p = normalizeDigits(row.phone);
      if (!p || p.length < 9 || seen.has(p)) continue;
      seen.add(p);
      cleanContacts.push({
        name: String(row.name || p).trim().slice(0, 120) || p,
        phone: p,
        note: String(row.note || '').trim().slice(0, 500),
      });
    }

    if (cleanContacts.length === 0) {
      return jsonResponse({ ok: false, error: 'NO_VALID_CONTACTS', message: 'لا توجد أرقام جوال صالحة في الملف للاستيراد.' }, 400);
    }

    // Cap per-request batch to 20 so we stay safely within Cloudflare Workers subrequest limits (client chunks larger files)
    const batch = cleanContacts.slice(0, 20);

    // Resolve/create optional labels once
    const wantedLabels = Array.isArray(body.labels)
      ? body.labels.map((l) => String(l || '').trim()).filter(Boolean)
      : [];
    let labelIdsCsv = '';
    if (wantedLabels.length > 0) {
      const lblRes = await fetchMeachat(baseUrl, token, '/whatsapp/label/list/get');
      const existingList = lblRes.ok && Array.isArray(lblRes.data.message)
        ? (lblRes.data.message as Array<{ id?: number | string; label_name?: string }>)
        : [];
      const map = new Map(existingList.map((x) => [String(x.label_name || '').trim().toLowerCase(), String(x.id)]));
      const missing = wantedLabels.filter((n) => !map.has(n.toLowerCase()));
      for (const m of missing) {
        await fetchMeachat(baseUrl, token, '/whatsapp/label/create', 'POST', { label_name: m }).catch(() => null);
      }
      if (missing.length > 0) {
        const reload = await fetchMeachat(baseUrl, token, '/whatsapp/label/list/get');
        const reloadedList = reload.ok && Array.isArray(reload.data.message)
          ? (reload.data.message as Array<{ id?: number | string; label_name?: string }>)
          : [];
        for (const x of reloadedList) map.set(String(x.label_name || '').trim().toLowerCase(), String(x.id));
      }
      labelIdsCsv = wantedLabels.map((n) => map.get(n.toLowerCase())).filter(Boolean).join(',');
    }

    let created = 0;
    let existing = 0;
    let failed = 0;
    const errors: string[] = [];

    for (const c of batch) {
      const cr = await fetchMeachat(baseUrl, token, '/whatsapp/subscriber/create', 'POST', {
        phoneNumberID: phoneNumberId,
        name: c.name,
        phoneNumber: c.phone,
      });
      if (cr.ok) {
        created++;
      } else {
        const lower = (cr.error || '').toLowerCase();
        if (lower.includes('exist') || lower.includes('already') || lower.includes('duplicate') || lower.includes('موجود')) {
          existing++;
        } else {
          failed++;
          if (errors.length < 5) errors.push(`${c.phone}: ${cr.error || 'خطأ'}`);
          continue;
        }
      }

      if (labelIdsCsv) {
        await fetchMeachat(baseUrl, token, '/whatsapp/subscriber/chat/labels/assign', 'PATCH', {
          phone_number_id: phoneNumberId,
          phone_number: c.phone,
          label_ids: labelIdsCsv,
        }).catch(() => null);
      }
    }

    return jsonResponse({
      ok: true,
      processed: batch.length,
      created,
      existing,
      failed,
      errors,
      message: `تمت معالجة ${batch.length} جهة اتصال (جديد: ${created} • موجود مسبقاً: ${existing}${failed ? ` • فشل: ${failed}` : ''}) ✅`,
    });
  }

  const phone = String(body.phone || '').replace(/\D/g, '');
  if (!phone || phone.length < 9) {
    return jsonResponse({ ok: false, error: 'INVALID_PHONE', message: 'رقم الجوال غير صحيح.' }, 400);
  }

  if (body.action === 'mark_resolved' || body.action === 'mark_open') {
    const res = await fetchMeachat(baseUrl, token, '/whatsapp/subscriber/chat/conversation/mark', 'PATCH', {
      phone_number_id: phoneNumberId,
      phone_number: phone,
      action: body.action === 'mark_resolved' ? 'resolved' : 'open',
    });
    if (!res.ok) {
      return jsonResponse({ ok: false, error: 'MEACHAT_ERROR', message: res.error || 'تعذّر تحديث حالة المحادثة.' }, 502);
    }
    return jsonResponse({
      ok: true,
      message: body.action === 'mark_resolved' ? 'تم تحديد المحادثة كمحلولة ✅' : 'تم إعادة فتح المحادثة ✅',
    });
  }

  if (body.action === 'reply') {
    const msg = String(body.message || '').trim();
    if (!msg) return jsonResponse({ ok: false, error: 'EMPTY_MESSAGE', message: 'اكتب نص الرد أولاً.' }, 400);
    const res = await fetchMeachat(baseUrl, token, '/whatsapp/message/send', 'POST', {
      phone_number_id: phoneNumberId,
      phone_number: phone,
      message: msg,
    });
    if (!res.ok) {
      return jsonResponse({ ok: false, error: 'MEACHAT_ERROR', message: res.error || 'تعذّر إرسال الرد.' }, 502);
    }
    return jsonResponse({ ok: true, waMessageId: res.data.wa_message_id || '', message: 'تم إرسال الرد عبر واتساب ميشات ✅' });
  }

  return jsonResponse({ ok: false, error: 'INVALID_ACTION', message: 'إجراء غير معروف.' }, 400);
}
