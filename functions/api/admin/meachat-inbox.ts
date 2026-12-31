import { jsonResponse, type PagesContext } from '../../_lib/d1';

const DEFAULT_MEACHAT_API_BASE = 'https://app.meachat.com/api/v2';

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
  const phoneNumberId = (env.MEACHAT_PHONE_NUMBER_ID || '').trim();
  const baseUrl = (env.MEACHAT_API_BASE || DEFAULT_MEACHAT_API_BASE).replace(/\/+$/, '');

  if (!token || !phoneNumberId) {
    return jsonResponse(
      {
        ok: false,
        configured: false,
        error: 'MEACHAT_NOT_CONFIGURED',
        message: 'متغيرات ميشات (MEACHAT_API_TOKEN و MEACHAT_PHONE_NUMBER_ID) غير مضبوطة.',
      },
      200
    );
  }

  const url = new URL(request.url);
  const phoneParam = (url.searchParams.get('phone') || '').replace(/\D/g, '');

  // Mode A: Single conversation thread preview
  if (phoneParam) {
    const limit = Math.min(40, Math.max(5, Number(url.searchParams.get('limit') || 20)));
    const convRes = await fetchMeachat(
      baseUrl,
      token,
      `/whatsapp/conversation/get?phone_number_id=${encodeURIComponent(phoneNumberId)}&phone_number=${encodeURIComponent(phoneParam)}&limit=${limit}&offset=1`
    );
    if (!convRes.ok) {
      return jsonResponse({ ok: false, error: 'MEACHAT_ERROR', message: convRes.error || 'تعذّر جلب المحادثة.' }, 502);
    }
    const rawList = Array.isArray(convRes.data.message) ? (convRes.data.message as RawMessage[]) : [];
    const messages = rawList.map(parseMessageRow);
    return jsonResponse({ ok: true, phone: phoneParam, messages });
  }

  // Mode B: Unread conversations dashboard list (most recent 100 active chats)
  const limit = Math.min(100, Math.max(20, Number(url.searchParams.get('limit') || 100)));
  const previewCount = Math.min(20, Math.max(0, Number(url.searchParams.get('preview') || 16)));

  const listRes = await fetchMeachat(
    baseUrl,
    token,
    `/whatsapp/subscriber/list/get?phone_number_id=${encodeURIComponent(phoneNumberId)}&limit=${limit}&offset=1&orderBy=1`
  );
  if (!listRes.ok) {
    return jsonResponse(
      { ok: false, configured: true, error: 'MEACHAT_ERROR', message: listRes.error || 'تعذّر الاتصال بميشات.' },
      502
    );
  }

  const allSubs = Array.isArray(listRes.data.message) ? (listRes.data.message as RawSubscriber[]) : [];
  const unreadSubs = allSubs.filter((s) => Number(s.unseen_count || 0) > 0);
  const todayPrefix = getRiyadhTodayPrefix();

  // Fetch last-message preview for the top N most recent unread chats in parallel
  const previewMap = new Map<string, ParsedInboxMessage>();
  const topToPreview = unreadSubs.slice(0, previewCount);

  await Promise.all(
    topToPreview.map(async (sub) => {
      const chatId = String(sub.chat_id || '').replace(/\D/g, '');
      if (!chatId) return;
      try {
        const cRes = await fetchMeachat(
          baseUrl,
          token,
          `/whatsapp/conversation/get?phone_number_id=${encodeURIComponent(phoneNumberId)}&phone_number=${encodeURIComponent(chatId)}&limit=1&offset=1`
        );
        if (cRes.ok && Array.isArray(cRes.data.message) && cRes.data.message.length > 0) {
          const msgs = cRes.data.message as RawMessage[];
          const last = msgs[msgs.length - 1];
          if (last) previewMap.set(chatId, parseMessageRow(last));
        }
      } catch {
        // Non-fatal preview skip
      }
    })
  );

  const items = unreadSubs.map((s) => {
    const chatId = String(s.chat_id || '').replace(/\D/g, '');
    const fullName = [s.first_name, s.last_name].filter(Boolean).join(' ').trim() || chatId;
    const subscriberKey = String(s.subscriber_key || `${chatId}-478416`);
    const lastTimeRiyadh = toRiyadhIso(s.last_message_time);
    const preview = previewMap.get(chatId) || null;
    const labels = Array.isArray(s.labels)
      ? s.labels.filter((l) => !String(l).startsWith('whatsapp_csv_subscriber_'))
      : [];
    const awaitingReply = preview ? preview.sender === 'user' : null;

    return {
      subscriberId: Number(s.subscriber_id || 0),
      subscriberKey,
      phone: chatId,
      name: fullName,
      unseenCount: Number(s.unseen_count || 0),
      lastMessageTime: String(s.last_message_time || ''),
      lastMessageTimeRiyadh: lastTimeRiyadh,
      isToday: lastTimeRiyadh.startsWith(todayPrefix),
      labels,
      botEnabled: String(s.bot_enabled ?? '1') === '1',
      aiEnabled: String(s.ai_enabled ?? '1') === '1',
      assignedAgentId: s.assigned_agent_id ? String(s.assigned_agent_id) : '',
      awaitingReply,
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

  const awaitingReplyCount = items.filter((i) => i.awaitingReply === true).length;
  const activeTodayUnread = items.filter((i) => i.isToday).length;
  const totalUnseenMessages = items.reduce((acc, i) => acc + i.unseenCount, 0);

  return jsonResponse({
    ok: true,
    configured: true,
    syncedAt: toRiyadhIso(new Date().toISOString()),
    summary: {
      scannedCount: allSubs.length,
      unreadChats: items.length,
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
  const phoneNumberId = (env.MEACHAT_PHONE_NUMBER_ID || '').trim();
  const baseUrl = (env.MEACHAT_API_BASE || DEFAULT_MEACHAT_API_BASE).replace(/\/+$/, '');

  if (!token || !phoneNumberId) {
    return jsonResponse({ ok: false, error: 'MEACHAT_NOT_CONFIGURED', message: 'ربط ميشات غير مضبوط.' }, 503);
  }

  const body = (await request.json().catch(() => ({}))) as {
    action?: 'mark_resolved' | 'mark_open' | 'reply';
    phone?: string;
    message?: string;
  };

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
