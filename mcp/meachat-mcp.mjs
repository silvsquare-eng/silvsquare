#!/usr/bin/env node
/**
 * MeaChat MCP Server — Silver Square Packaging (المربع الفضي)
 *
 * Exposes 100% of MeaChat Modern API v2 capabilities via stdio JSON-RPC 2.0 (MCP)
 * so AI agents can manage subscribers, labels, custom fields, conversations, CRM deals,
 * notes, bot flows, sequences, templates, broadcasts, catalogs, and orders directly
 * without opening app.meachat.com in a browser.
 *
 * Environment variables (configured in ~/.gemini/config/mcp_config.json):
 *   MEACHAT_API_TOKEN       (required) — Modern API v2 Bearer token
 *   MEACHAT_PHONE_NUMBER_ID (required) — Default WhatsApp Business phone_number_id (e.g. 230243436829853)
 *   MEACHAT_API_BASE        (optional) — Defaults to https://app.meachat.com/api/v2
 */

import dns from 'node:dns';
import fs from 'node:fs/promises';
import path from 'node:path';
import readline from 'node:readline';

dns.setDefaultResultOrder('ipv4first');

const API_BASE = (process.env.MEACHAT_API_BASE || 'https://app.meachat.com/api/v2').replace(/\/+$/, '');
const API_TOKEN = (process.env.MEACHAT_API_TOKEN || '').trim();
const DEFAULT_PHONE_NUMBER_ID = (process.env.MEACHAT_PHONE_NUMBER_ID || '').trim();

const SERVER_INFO = {
  name: 'meachat',
  version: '1.0.0',
};

const MIME_BY_EXT = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.pdf': 'application/pdf',
  '.mp4': 'video/mp4',
  '.mov': 'video/quicktime',
  '.webm': 'video/webm',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xls': 'application/vnd.ms-excel',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

function requireToken() {
  if (!API_TOKEN) {
    throw new Error('MEACHAT_API_TOKEN is not configured in the MCP server environment.');
  }
}

function resolvePhoneNumberId(args) {
  const id = String(args?.phone_number_id || DEFAULT_PHONE_NUMBER_ID || '').trim();
  if (!id) {
    throw new Error('phone_number_id is required (pass it as an argument or set MEACHAT_PHONE_NUMBER_ID).');
  }
  return id;
}

function normalizePhone(raw) {
  let digits = String(raw || '').replace(/\D/g, '');
  if (!digits) throw new Error('phone_number is required.');
  if (digits.startsWith('00966')) digits = digits.slice(2);
  else if (digits.startsWith('05') && digits.length === 10) digits = '966' + digits.slice(1);
  else if (digits.startsWith('5') && digits.length === 9) digits = '966' + digits;
  return digits;
}

async function mcRequest(endpoint, { method = 'GET', query, form, jsonBody, formData, allowEmpty = false } = {}) {
  requireToken();
  const url = new URL(`${API_BASE}${endpoint}`);
  if (query) {
    for (const [k, v] of Object.entries(query)) {
      if (v !== undefined && v !== null && v !== '') {
        url.searchParams.set(k, String(v));
      }
    }
  }

  const headers = {
    Authorization: `Bearer ${API_TOKEN}`,
    Accept: 'application/json',
  };

  let body;
  if (formData) {
    body = formData;
  } else if (jsonBody !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(jsonBody);
  } else if (form && method !== 'GET') {
    headers['Content-Type'] = 'application/x-www-form-urlencoded';
    const usp = new URLSearchParams();
    for (const [k, v] of Object.entries(form)) {
      if (v !== undefined && v !== null && v !== '') {
        usp.set(k, typeof v === 'object' ? JSON.stringify(v) : String(v));
      }
    }
    body = usp.toString();
  }

  const res = await fetch(url.toString(), { method, headers, body });
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text.slice(0, 1000) };
  }

  const logicalFail = data && (data.status === '0' || data.status === 0 || data.error === true);
  if (res.ok && logicalFail && allowEmpty) {
    const msg = typeof data.message === 'string' ? data.message : '';
    const lower = msg.toLowerCase();
    if (
      msg.includes('لم يتم العثور') ||
      lower.includes('not found') ||
      lower.includes('no data') ||
      lower.includes('no record') ||
      lower.includes('no label') ||
      lower.includes('no note') ||
      lower.includes('no sequence') ||
      lower.includes('no flow') ||
      lower.includes('no team') ||
      lower.includes('no template')
    ) {
      return { status: '1', ok: true, message: [], note: msg };
    }
  }

  if (!res.ok || logicalFail) {
    const errMsg =
      (data && (typeof data.message === 'string' ? data.message : typeof data.error === 'string' ? data.error : null)) ||
      `HTTP ${res.status}`;
    const err = new Error(`MeaChat API ${method} ${endpoint} failed (${res.status}): ${errMsg}`);
    err.details = data;
    throw err;
  }
  return data;
}

const PHONE_ID_PROP = {
  type: 'string',
  description: 'WhatsApp phone_number_id (optional — defaults to Silver Square account 230243436829853).',
};

const PHONE_PROP = {
  type: 'string',
  description: 'Subscriber phone number (e.g. 9665xxxxxxxx or 05xxxxxxxx; auto-normalized to 9665xxxxxxxx).',
};

const TOOLS = [
  // ==================== 1. Account, Usage & Team ====================
  {
    name: 'get_account_info',
    description: 'Get connected MeaChat account profile, package, expiry date, and user info.',
    inputSchema: { type: 'object', properties: {} },
    handler: async () => mcRequest('/user/my-info/get'),
  },
  {
    name: 'get_usage_log',
    description: 'Get MeaChat account quotas and current usage (subscribers limit, message credits, AI tokens, connected accounts).',
    inputSchema: { type: 'object', properties: {} },
    handler: async () => mcRequest('/user/usage/log/get'),
  },
  {
    name: 'list_team_members',
    description: 'List MeaChat team members / agents with their IDs, emails, and roles (used for assigning conversations or CRM deals).',
    inputSchema: { type: 'object', properties: {} },
    handler: async () => mcRequest('/user/team-member/list/get', { allowEmpty: true }),
  },

  // ==================== 2. Subscribers & Custom Fields ====================
  {
    name: 'list_subscribers',
    description: 'List WhatsApp subscribers with pagination (returns subscriber_id, chat_id/phone, names, assigned_agent_id, nextOffset).',
    inputSchema: {
      type: 'object',
      properties: {
        phone_number_id: PHONE_ID_PROP,
        limit: { type: 'number', description: 'Number of subscribers per page (default 50, max 100).' },
        offset: { type: 'number', description: 'Pagination offset / page index (default 1).' },
        orderBy: { type: 'number', description: '0 = newest first (default), 1 = oldest first.' },
      },
    },
    handler: async (args) =>
      mcRequest('/whatsapp/subscriber/list/get', {
        query: {
          phone_number_id: resolvePhoneNumberId(args),
          limit: args?.limit ?? 50,
          offset: args?.offset ?? 1,
          orderBy: args?.orderBy ?? 0,
        },
      }),
  },
  {
    name: 'get_subscriber',
    description: 'Get full profile of a single WhatsApp subscriber by phone number (labels, assigned agent, bot/AI status, created_at).',
    inputSchema: {
      type: 'object',
      required: ['phone_number'],
      properties: {
        phone_number_id: PHONE_ID_PROP,
        phone_number: PHONE_PROP,
      },
    },
    handler: async (args) =>
      mcRequest('/whatsapp/subscriber/get', {
        query: {
          phone_number_id: resolvePhoneNumberId(args),
          phone_number: normalizePhone(args.phone_number),
        },
      }),
  },
  {
    name: 'create_subscriber',
    description: 'Create a new WhatsApp subscriber in MeaChat.',
    inputSchema: {
      type: 'object',
      required: ['name', 'phone_number'],
      properties: {
        phone_number_id: PHONE_ID_PROP,
        name: { type: 'string', description: 'Subscriber display name (e.g. Coffee Shop Name).' },
        phone_number: PHONE_PROP,
      },
    },
    handler: async (args) =>
      mcRequest('/whatsapp/subscriber/create', {
        method: 'POST',
        form: {
          phoneNumberID: resolvePhoneNumberId(args),
          name: String(args.name).slice(0, 120),
          phoneNumber: normalizePhone(args.phone_number),
        },
      }),
  },
  {
    name: 'update_subscriber',
    description: 'Update an existing WhatsApp subscriber profile (first_name, last_name, gender, label_ids).',
    inputSchema: {
      type: 'object',
      required: ['phone_number'],
      properties: {
        phone_number_id: PHONE_ID_PROP,
        phone_number: PHONE_PROP,
        first_name: { type: 'string' },
        last_name: { type: 'string' },
        gender: { type: 'string' },
        label_ids: { type: 'string', description: 'Comma-separated label IDs (e.g. "1,4,5").' },
      },
    },
    handler: async (args) =>
      mcRequest('/whatsapp/subscriber/update', {
        method: 'PATCH',
        form: {
          phone_number_id: resolvePhoneNumberId(args),
          phone_number: normalizePhone(args.phone_number),
          first_name: args.first_name,
          last_name: args.last_name,
          gender: args.gender,
          label_ids: args.label_ids,
        },
      }),
  },
  {
    name: 'delete_subscriber',
    description: 'Permanently delete a WhatsApp subscriber from MeaChat (use with caution).',
    inputSchema: {
      type: 'object',
      required: ['phone_number'],
      properties: {
        phone_number_id: PHONE_ID_PROP,
        phone_number: PHONE_PROP,
      },
    },
    handler: async (args) =>
      mcRequest('/whatsapp/subscriber/delete', {
        method: 'DELETE',
        form: {
          phone_number_id: resolvePhoneNumberId(args),
          phone_number: normalizePhone(args.phone_number),
        },
      }),
  },
  {
    name: 'list_custom_fields',
    description: 'List defined WhatsApp subscriber custom fields in MeaChat (e.g. shop_name, district, rep_name, stage, requested_product, catalog_url).',
    inputSchema: { type: 'object', properties: {} },
    handler: async () => mcRequest('/whatsapp/subscriber/custom-fields/list/get', { allowEmpty: true }),
  },
  {
    name: 'assign_custom_fields',
    description: 'Assign or update custom fields on a WhatsApp subscriber for personalized broadcasts (e.g. shop_name, district, rep_name, stage, requested_product, catalog_url).',
    inputSchema: {
      type: 'object',
      required: ['phone_number', 'custom_fields'],
      properties: {
        phone_number_id: PHONE_ID_PROP,
        phone_number: PHONE_PROP,
        custom_fields: {
          type: 'object',
          description: 'Key-value object of custom field names to string values.',
        },
      },
    },
    handler: async (args) =>
      mcRequest('/whatsapp/subscriber/chat/custom-fields/assign', {
        method: 'PATCH',
        form: {
          phone_number_id: resolvePhoneNumberId(args),
          phone_number: normalizePhone(args.phone_number),
          custom_fields: JSON.stringify(args.custom_fields || {}),
        },
      }),
  },
  {
    name: 'reset_user_input_flow',
    description: 'Reset an active user input flow state for a subscriber if they are stuck in a bot prompt.',
    inputSchema: {
      type: 'object',
      required: ['phone_number'],
      properties: {
        phone_number_id: PHONE_ID_PROP,
        phone_number: PHONE_PROP,
      },
    },
    handler: async (args) =>
      mcRequest('/whatsapp/subscriber/user-input-flow/reset', {
        method: 'PATCH',
        form: {
          phone_number_id: resolvePhoneNumberId(args),
          phone_number: normalizePhone(args.phone_number),
        },
      }),
  },

  // ==================== 3. Labels & Segmentation ====================
  {
    name: 'list_labels',
    description: 'List all WhatsApp broadcast/segmentation labels with their IDs and names (e.g. field-visit, rep-*, stage-*, حي-*).',
    inputSchema: { type: 'object', properties: {} },
    handler: async () => mcRequest('/whatsapp/label/list/get', { allowEmpty: true }),
  },
  {
    name: 'create_label',
    description: 'Create a new WhatsApp segmentation/broadcast label.',
    inputSchema: {
      type: 'object',
      required: ['label_name'],
      properties: {
        label_name: { type: 'string', description: 'New label name.' },
      },
    },
    handler: async (args) =>
      mcRequest('/whatsapp/label/create', {
        method: 'POST',
        form: { label_name: String(args.label_name).trim() },
      }),
  },
  {
    name: 'assign_labels',
    description: 'Assign one or more labels to a WhatsApp subscriber (pass label_ids as comma-separated IDs or array, OR pass label_names to auto-resolve/create IDs).',
    inputSchema: {
      type: 'object',
      required: ['phone_number'],
      properties: {
        phone_number_id: PHONE_ID_PROP,
        phone_number: PHONE_PROP,
        label_ids: {
          type: 'string',
          description: 'Comma-separated label IDs (e.g. "12,15"). Optional if label_names is provided.',
        },
        label_names: {
          type: 'array',
          items: { type: 'string' },
          description: 'Optional list of label names — automatically looks up (and creates if missing) their IDs before assigning.',
        },
      },
    },
    handler: async (args) => {
      let labelIds = String(args.label_ids || '').trim();
      if (!labelIds && Array.isArray(args.label_names) && args.label_names.length > 0) {
        const names = args.label_names.map((n) => String(n).trim()).filter(Boolean);
        let listRes = await mcRequest('/whatsapp/label/list/get');
        let items = Array.isArray(listRes.message) ? listRes.message : [];
        let map = new Map(items.map((x) => [String(x.label_name || '').trim().toLowerCase(), String(x.id)]));
        const missing = names.filter((n) => !map.has(n.toLowerCase()));
        for (const m of missing) {
          await mcRequest('/whatsapp/label/create', { method: 'POST', form: { label_name: m } }).catch(() => null);
        }
        if (missing.length > 0) {
          listRes = await mcRequest('/whatsapp/label/list/get');
          items = Array.isArray(listRes.message) ? listRes.message : [];
          map = new Map(items.map((x) => [String(x.label_name || '').trim().toLowerCase(), String(x.id)]));
        }
        labelIds = names.map((n) => map.get(n.toLowerCase())).filter(Boolean).join(',');
      }
      if (!labelIds) throw new Error('Provide either label_ids or label_names.');
      return mcRequest('/whatsapp/subscriber/chat/labels/assign', {
        method: 'PATCH',
        allowEmpty: true,
        form: {
          phone_number_id: resolvePhoneNumberId(args),
          phone_number: normalizePhone(args.phone_number),
          label_ids: labelIds,
        },
      });
    },
  },
  {
    name: 'remove_labels',
    description: 'Remove one or more labels from a WhatsApp subscriber.',
    inputSchema: {
      type: 'object',
      required: ['phone_number', 'label_ids'],
      properties: {
        phone_number_id: PHONE_ID_PROP,
        phone_number: PHONE_PROP,
        label_ids: { type: 'string', description: 'Comma-separated label IDs to remove (e.g. "12,15").' },
      },
    },
    handler: async (args) =>
      mcRequest('/whatsapp/subscriber/chat/labels/remove', {
        method: 'PATCH',
        form: {
          phone_number_id: resolvePhoneNumberId(args),
          phone_number: normalizePhone(args.phone_number),
          label_ids: String(args.label_ids),
        },
      }),
  },

  // ==================== 4. Conversations, Notes & Bot/AI Control ====================
  {
    name: 'get_conversation',
    description: 'Read recent WhatsApp chat messages with a subscriber (up to 50 messages per page).',
    inputSchema: {
      type: 'object',
      required: ['phone_number'],
      properties: {
        phone_number_id: PHONE_ID_PROP,
        phone_number: PHONE_PROP,
        limit: { type: 'number', description: 'Number of messages to fetch (1-50, default 20).' },
        offset: { type: 'number', description: 'Pagination offset (default 1).' },
      },
    },
    handler: async (args) =>
      mcRequest('/whatsapp/conversation/get', {
        query: {
          phone_number_id: resolvePhoneNumberId(args),
          phone_number: normalizePhone(args.phone_number),
          limit: Math.min(50, Math.max(1, Number(args?.limit || 20))),
          offset: args?.offset ?? 1,
        },
      }),
  },
  {
    name: 'mark_conversation',
    description: 'Mark a subscriber conversation status: open (reopen/unarchive/unblock), resolved, archived, or blocked.',
    inputSchema: {
      type: 'object',
      required: ['phone_number', 'action'],
      properties: {
        phone_number_id: PHONE_ID_PROP,
        phone_number: PHONE_PROP,
        action: { type: 'string', enum: ['open', 'resolved', 'archived', 'blocked'] },
      },
    },
    handler: async (args) =>
      mcRequest('/whatsapp/subscriber/chat/conversation/mark', {
        method: 'PATCH',
        form: {
          phone_number_id: resolvePhoneNumberId(args),
          phone_number: normalizePhone(args.phone_number),
          action: args.action,
        },
      }),
  },
  {
    name: 'assign_team_member',
    description: 'Assign a subscriber conversation to a specific team member / sales agent by team_member_id.',
    inputSchema: {
      type: 'object',
      required: ['phone_number', 'team_member_id'],
      properties: {
        phone_number_id: PHONE_ID_PROP,
        phone_number: PHONE_PROP,
        team_member_id: { type: 'string', description: 'Team member ID from list_team_members.' },
      },
    },
    handler: async (args) =>
      mcRequest('/whatsapp/subscriber/chat/team-member/assign', {
        method: 'PATCH',
        form: {
          phone_number_id: resolvePhoneNumberId(args),
          phone_number: normalizePhone(args.phone_number),
          team_member_id: String(args.team_member_id),
        },
      }),
  },
  {
    name: 'update_automation_status',
    description: 'Pause or resume Bot Reply and/or AI Agent Reply for a specific subscriber chat (0 = pause, 1 = resume).',
    inputSchema: {
      type: 'object',
      required: ['phone_number'],
      properties: {
        phone_number_id: PHONE_ID_PROP,
        phone_number: PHONE_PROP,
        bot_status: { type: 'number', enum: [0, 1], description: '0 = pause bot reply, 1 = resume bot reply.' },
        ai_agent_status: { type: 'number', enum: [0, 1], description: '0 = pause AI agent reply, 1 = resume AI agent reply.' },
      },
    },
    handler: async (args) =>
      mcRequest('/whatsapp/subscriber/chat/automation-status/update', {
        method: 'PATCH',
        form: {
          phone_number_id: resolvePhoneNumberId(args),
          phone_number: normalizePhone(args.phone_number),
          bot_status: args.bot_status !== undefined ? String(args.bot_status) : undefined,
          ai_agent_status: args.ai_agent_status !== undefined ? String(args.ai_agent_status) : undefined,
        },
      }),
  },
  {
    name: 'get_subscriber_notes',
    description: 'Get all internal team notes attached to a WhatsApp subscriber.',
    inputSchema: {
      type: 'object',
      required: ['phone_number'],
      properties: {
        phone_number_id: PHONE_ID_PROP,
        phone_number: PHONE_PROP,
      },
    },
    handler: async (args) =>
      mcRequest('/whatsapp/subscriber/chat/notes/get', {
        allowEmpty: true,
        query: {
          phone_number_id: resolvePhoneNumberId(args),
          phone_number: normalizePhone(args.phone_number),
        },
      }),
  },
  {
    name: 'add_subscriber_note',
    description: 'Add an internal team note to a WhatsApp subscriber profile (not visible to customer).',
    inputSchema: {
      type: 'object',
      required: ['phone_number', 'note_text'],
      properties: {
        phone_number_id: PHONE_ID_PROP,
        phone_number: PHONE_PROP,
        note_text: { type: 'string', description: 'Internal note text.' },
      },
    },
    handler: async (args) =>
      mcRequest('/whatsapp/subscriber/chat/notes/create', {
        method: 'POST',
        form: {
          phone_number_id: resolvePhoneNumberId(args),
          phone_number: normalizePhone(args.phone_number),
          note_text: String(args.note_text).slice(0, 1000),
        },
      }),
  },

  // ==================== 5. MeaChat CRM Deals ====================
  {
    name: 'get_subscriber_crm',
    description: 'Get MeaChat CRM deal overview for a subscriber (deal title, pipeline, stage, value, owner, lead_score, source).',
    inputSchema: {
      type: 'object',
      required: ['phone_number'],
      properties: {
        phone_number_id: PHONE_ID_PROP,
        phone_number: PHONE_PROP,
      },
    },
    handler: async (args) =>
      mcRequest('/whatsapp/subscriber/crm/get', {
        query: {
          phone_number_id: resolvePhoneNumberId(args),
          phone_number: normalizePhone(args.phone_number),
        },
      }),
  },
  {
    name: 'update_subscriber_crm',
    description: 'Create or update a MeaChat CRM deal for a subscriber (title, pipeline_id, stage_id, value, currency, expected_close_date, owner_user_id, lead_score, source).',
    inputSchema: {
      type: 'object',
      required: ['phone_number'],
      properties: {
        phone_number_id: PHONE_ID_PROP,
        phone_number: PHONE_PROP,
        title: { type: 'string' },
        pipeline_id: { type: 'string' },
        stage_id: { type: 'string' },
        value: { type: 'string', description: 'Deal monetary value (e.g. "1500.00").' },
        currency: { type: 'string', description: 'Currency code (e.g. "SAR").' },
        expected_close_date: { type: 'string', description: 'YYYY-MM-DD' },
        owner_user_id: { type: 'string' },
        lead_score: { type: 'string', description: 'e.g. hot, warm, cold' },
        source: { type: 'string', description: 'e.g. WhatsApp, Field Visit, Instagram' },
      },
    },
    handler: async (args) =>
      mcRequest('/whatsapp/subscriber/crm/update', {
        method: 'PATCH',
        form: {
          phone_number_id: resolvePhoneNumberId(args),
          phone_number: normalizePhone(args.phone_number),
          title: args.title,
          pipeline_id: args.pipeline_id,
          stage_id: args.stage_id,
          value: args.value,
          currency: args.currency,
          expected_close_date: args.expected_close_date,
          owner_user_id: args.owner_user_id,
          lead_score: args.lead_score,
          source: args.source,
        },
      }),
  },

  // ==================== 6. Messaging & Media (LIVE CUSTOMER ACTION) ====================
  {
    name: 'send_text_message',
    description: 'Send a direct WhatsApp text message to a subscriber (within 24h customer window). IMPORTANT: Only call after explicit user approval.',
    inputSchema: {
      type: 'object',
      required: ['phone_number', 'message'],
      properties: {
        phone_number_id: PHONE_ID_PROP,
        phone_number: PHONE_PROP,
        message: { type: 'string', description: 'Text message body.' },
      },
    },
    handler: async (args) =>
      mcRequest('/whatsapp/message/send', {
        method: 'POST',
        form: {
          phone_number_id: resolvePhoneNumberId(args),
          phone_number: normalizePhone(args.phone_number),
          message: String(args.message),
        },
      }),
  },
  {
    name: 'send_file_message',
    description: 'Send an image, PDF, video, or audio file via WhatsApp (by public media_url or uploaded media_id). IMPORTANT: Only call after explicit user approval.',
    inputSchema: {
      type: 'object',
      required: ['phone_number', 'media_type'],
      properties: {
        phone_number_id: PHONE_ID_PROP,
        phone_number: PHONE_PROP,
        media_url: { type: 'string', description: 'Public HTTPS URL of the file (required if media_id is omitted).' },
        media_id: { type: 'string', description: 'Uploaded WhatsApp media ID from upload_local_media.' },
        media_type: { type: 'string', enum: ['image', 'document', 'video', 'audio'] },
        media_name: { type: 'string', description: 'Filename shown to customer (e.g. quote.pdf).' },
        media_caption_text: { type: 'string', description: 'Optional caption text.' },
      },
    },
    handler: async (args) =>
      mcRequest('/whatsapp/message/file/send', {
        method: 'POST',
        form: {
          phone_number_id: resolvePhoneNumberId(args),
          phone_number: normalizePhone(args.phone_number),
          media_url: args.media_url || '',
          media_id: args.media_id || '',
          media_type: args.media_type,
          media_name: args.media_name || '',
          media_caption_text: args.media_caption_text || '',
        },
      }),
  },
  {
    name: 'send_interactive_buttons',
    description: 'Send a WhatsApp message with interactive quick-reply buttons (up to 3 buttons). IMPORTANT: Only call after explicit user approval.',
    inputSchema: {
      type: 'object',
      required: ['phone_number', 'message', 'buttons'],
      properties: {
        phone_number_id: PHONE_ID_PROP,
        phone_number: PHONE_PROP,
        message: { type: 'string', description: 'Message body.' },
        buttons: {
          type: 'array',
          description: 'Array of up to 3 buttons: [{ id: "btn_1", title: "Button Label" }].',
          items: {
            type: 'object',
            required: ['id', 'title'],
            properties: {
              id: { type: 'string' },
              title: { type: 'string' },
            },
          },
        },
        button_header_text: { type: 'string' },
        button_footer_text: { type: 'string' },
      },
    },
    handler: async (args) =>
      mcRequest('/whatsapp/message/interactive-buttons/send', {
        method: 'POST',
        form: {
          phone_number_id: resolvePhoneNumberId(args),
          phone_number: normalizePhone(args.phone_number),
          message: String(args.message),
          buttons: JSON.stringify(args.buttons || []),
          button_header_text: args.button_header_text,
          button_footer_text: args.button_footer_text,
        },
      }),
  },
  {
    name: 'send_template_message',
    description: 'Send a Meta-approved WhatsApp template message to any subscriber (works outside 24h window). Pass template variables in `variables` object (e.g. {"templateVariable-Name-1": "أحمد"}). IMPORTANT: Only call after explicit user approval.',
    inputSchema: {
      type: 'object',
      required: ['phone_number', 'template_id'],
      properties: {
        phone_number_id: PHONE_ID_PROP,
        phone_number: PHONE_PROP,
        template_id: { type: 'string', description: 'Template ID from list_templates.' },
        template_header_media_url: { type: 'string', description: 'Optional public HTTPS header media URL.' },
        variables: {
          type: 'object',
          description: 'Optional dynamic template variable key/value pairs (e.g. {"templateVariable-Name-1": "value"}).',
        },
      },
    },
    handler: async (args) => {
      const form = {
        phone_number_id: resolvePhoneNumberId(args),
        phone_number: normalizePhone(args.phone_number),
        template_id: String(args.template_id),
      };
      if (args.template_header_media_url) form.template_header_media_url = args.template_header_media_url;
      if (args.variables && typeof args.variables === 'object') {
        for (const [k, v] of Object.entries(args.variables)) {
          form[k] = String(v);
        }
      }
      return mcRequest('/whatsapp/message/template/send', { method: 'POST', form });
    },
  },
  {
    name: 'get_message_status',
    description: 'Check WhatsApp delivery/read/failed status of a sent message by wa_message_id (wamid.*).',
    inputSchema: {
      type: 'object',
      required: ['wa_message_id'],
      properties: {
        wa_message_id: { type: 'string', description: 'WhatsApp message ID (wamid.XXXX).' },
      },
    },
    handler: async (args) =>
      mcRequest('/whatsapp/message/status/get', {
        query: { wa_message_id: String(args.wa_message_id) },
      }),
  },
  {
    name: 'upload_local_media',
    description: 'Upload a local image, PDF, video, or audio file to WhatsApp via MeaChat to obtain a reusable media_id.',
    inputSchema: {
      type: 'object',
      required: ['file_path'],
      properties: {
        phone_number_id: PHONE_ID_PROP,
        file_path: { type: 'string', description: 'Absolute local file path to upload.' },
      },
    },
    handler: async (args) => {
      const absPath = path.resolve(String(args.file_path));
      const buf = await fs.readFile(absPath);
      const fileName = path.basename(absPath);
      const ext = path.extname(fileName).toLowerCase();
      const mime = MIME_BY_EXT[ext] || 'application/octet-stream';
      const fd = new FormData();
      fd.set('phone_number_id', resolvePhoneNumberId(args));
      fd.set('media_file', new Blob([buf], { type: mime }), fileName);
      return mcRequest('/whatsapp/message/media/upload', { method: 'POST', formData: fd });
    },
  },

  // ==================== 7. Templates, Broadcasts, Flows & Sequences ====================
  {
    name: 'list_templates',
    description: 'List all WhatsApp message templates (approved, pending, rejected) with their IDs, names, categories, and languages.',
    inputSchema: {
      type: 'object',
      properties: { phone_number_id: PHONE_ID_PROP },
    },
    handler: async (args) =>
      mcRequest('/whatsapp/template/list/get', {
        allowEmpty: true,
        query: { phone_number_id: resolvePhoneNumberId(args) },
      }),
  },
  {
    name: 'get_template',
    description: 'Get details of a specific WhatsApp message template by template_id or template_name.',
    inputSchema: {
      type: 'object',
      properties: {
        phone_number_id: PHONE_ID_PROP,
        template_id: { type: 'string' },
        template_name: { type: 'string' },
      },
    },
    handler: async (args) =>
      mcRequest('/whatsapp/template/get', {
        query: {
          phone_number_id: resolvePhoneNumberId(args),
          template_id: args?.template_id,
          template_name: args?.template_name,
        },
      }),
  },
  {
    name: 'create_template',
    description: 'Submit a new WhatsApp message template to Meta for approval (MARKETING, UTILITY, or AUTHENTICATION).',
    inputSchema: {
      type: 'object',
      required: ['name', 'category', 'language', 'body_text'],
      properties: {
        phone_number_id: PHONE_ID_PROP,
        name: { type: 'string', description: 'Lowercase alphanumeric + underscores (e.g. silvsquare_price_quote).' },
        category: { type: 'string', enum: ['MARKETING', 'UTILITY', 'AUTHENTICATION'] },
        language: { type: 'string', description: 'Locale code (e.g. ar, en_US).' },
        template_type: { type: 'string', description: 'e.g. single, mixed, carousel (default single).' },
        header: { type: 'object', description: 'Optional header object: { type: "image"|"text"|"video"|"document", media_url?, text? }.' },
        body_text: { type: 'string', description: 'Template body text with variables.' },
        footer_text: { type: 'string' },
        buttons: { type: 'array', items: { type: 'object' }, description: 'Optional CTA/quick-reply buttons.' },
      },
    },
    handler: async (args) =>
      mcRequest('/whatsapp/template/create', {
        method: 'POST',
        jsonBody: {
          phone_number_id: resolvePhoneNumberId(args),
          name: args.name,
          category: args.category,
          language: args.language,
          template_type: args.template_type || 'single',
          ...(args.header ? { header: args.header } : {}),
          body_text: args.body_text,
          ...(args.footer_text ? { footer_text: args.footer_text } : {}),
          ...(args.buttons ? { buttons: args.buttons } : {}),
        },
      }),
  },
  {
    name: 'get_template_status',
    description: 'Check Meta approval status of a WhatsApp template by template_id.',
    inputSchema: {
      type: 'object',
      required: ['template_id'],
      properties: {
        phone_number_id: PHONE_ID_PROP,
        template_id: { type: 'string' },
      },
    },
    handler: async (args) =>
      mcRequest('/whatsapp/template/status/get', {
        method: 'GET',
        query: {
          phone_number_id: resolvePhoneNumberId(args),
          template_id: String(args.template_id),
        },
      }),
  },
  {
    name: 'send_broadcast_template',
    description: 'Create/launch a WhatsApp template broadcast campaign via flow_data JSON. IMPORTANT: Only call after explicit user approval.',
    inputSchema: {
      type: 'object',
      required: ['flow_data'],
      properties: {
        phone_number_id: PHONE_ID_PROP,
        flow_data: { type: 'object', description: 'Broadcast flow_data JSON payload.' },
      },
    },
    handler: async (args) =>
      mcRequest('/whatsapp/broadcast/template/send', {
        method: 'POST',
        form: {
          phone_number_id: resolvePhoneNumberId(args),
          flow_data: JSON.stringify(args.flow_data),
        },
      }),
  },
  {
    name: 'list_bot_flows',
    description: 'List all configured WhatsApp bot flows (Flow Builder) with their IDs, names, unique_id, and active status.',
    inputSchema: {
      type: 'object',
      properties: { phone_number_id: PHONE_ID_PROP },
    },
    handler: async (args) =>
      mcRequest('/whatsapp/bot/flow/list/get', {
        allowEmpty: true,
        query: { phone_number_id: resolvePhoneNumberId(args) },
      }),
  },
  {
    name: 'trigger_bot_flow',
    description: 'Trigger a specific WhatsApp bot flow for a subscriber by bot_flow_unique_id. IMPORTANT: Only call after explicit user approval.',
    inputSchema: {
      type: 'object',
      required: ['phone_number', 'bot_flow_unique_id'],
      properties: {
        phone_number_id: PHONE_ID_PROP,
        phone_number: PHONE_PROP,
        bot_flow_unique_id: { type: 'string', description: 'unique_id from list_bot_flows.' },
      },
    },
    handler: async (args) =>
      mcRequest('/whatsapp/bot/flow/trigger', {
        method: 'POST',
        form: {
          phone_number_id: resolvePhoneNumberId(args),
          phone_number: normalizePhone(args.phone_number),
          bot_flow_unique_id: String(args.bot_flow_unique_id),
        },
      }),
  },
  {
    name: 'list_postbacks',
    description: 'List WhatsApp bot postback triggers configured on the account.',
    inputSchema: {
      type: 'object',
      properties: { phone_number_id: PHONE_ID_PROP },
    },
    handler: async (args) =>
      mcRequest('/whatsapp/post-back/list/get', {
        allowEmpty: true,
        query: { phone_number_id: resolvePhoneNumberId(args) },
      }),
  },
  {
    name: 'list_sequences',
    description: 'List automated WhatsApp follow-up sequences configured on the account.',
    inputSchema: {
      type: 'object',
      properties: { phone_number_id: PHONE_ID_PROP },
    },
    handler: async (args) =>
      mcRequest('/whatsapp/subscriber/sequence/list/get', {
        allowEmpty: true,
        query: { phone_number_id: resolvePhoneNumberId(args) },
      }),
  },
  {
    name: 'assign_sequences',
    description: 'Enroll a WhatsApp subscriber into one or more follow-up sequences.',
    inputSchema: {
      type: 'object',
      required: ['phone_number', 'sequence_ids'],
      properties: {
        phone_number_id: PHONE_ID_PROP,
        phone_number: PHONE_PROP,
        sequence_ids: { type: 'string', description: 'Comma-separated sequence IDs from list_sequences.' },
      },
    },
    handler: async (args) =>
      mcRequest('/whatsapp/subscriber/chat/sequence/assign', {
        method: 'PATCH',
        form: {
          phone_number_id: resolvePhoneNumberId(args),
          phone_number: normalizePhone(args.phone_number),
          sequence_ids: String(args.sequence_ids),
        },
      }),
  },
  {
    name: 'remove_sequences',
    description: 'Remove a WhatsApp subscriber from one or more follow-up sequences.',
    inputSchema: {
      type: 'object',
      required: ['phone_number', 'sequence_ids'],
      properties: {
        phone_number_id: PHONE_ID_PROP,
        phone_number: PHONE_PROP,
        sequence_ids: { type: 'string', description: 'Comma-separated sequence IDs.' },
      },
    },
    handler: async (args) =>
      mcRequest('/whatsapp/subscriber/chat/sequence/remove', {
        method: 'PATCH',
        form: {
          phone_number_id: resolvePhoneNumberId(args),
          phone_number: normalizePhone(args.phone_number),
          sequence_ids: String(args.sequence_ids),
        },
      }),
  },

  // ==================== 8. WhatsApp Catalog & Orders ====================
  {
    name: 'list_catalogs',
    description: 'List connected WhatsApp Commerce catalogs.',
    inputSchema: { type: 'object', properties: {} },
    handler: async () => mcRequest('/whatsapp/catalog/list/get', { allowEmpty: true }),
  },
  {
    name: 'sync_catalog',
    description: 'Sync products for a connected WhatsApp catalog.',
    inputSchema: {
      type: 'object',
      required: ['whatsapp_catalog_id'],
      properties: {
        whatsapp_catalog_id: { type: 'string', description: 'Catalog ID from list_catalogs.' },
      },
    },
    handler: async (args) =>
      mcRequest('/whatsapp/catalog/sync', {
        method: 'PATCH',
        form: { whatsapp_catalog_id: String(args.whatsapp_catalog_id) },
      }),
  },
  {
    name: 'list_catalog_orders',
    description: 'List orders placed through a connected WhatsApp catalog.',
    inputSchema: {
      type: 'object',
      required: ['whatsapp_catalog_id'],
      properties: {
        whatsapp_catalog_id: { type: 'string', description: 'Catalog ID from list_catalogs.' },
      },
    },
    handler: async (args) =>
      mcRequest('/whatsapp/catalog/order/list/get', {
        query: { whatsapp_catalog_id: String(args.whatsapp_catalog_id) },
      }),
  },
  {
    name: 'update_catalog_order_status',
    description: 'Update the status of a WhatsApp catalog order.',
    inputSchema: {
      type: 'object',
      required: ['order_unique_id', 'cart_status'],
      properties: {
        order_unique_id: { type: 'string' },
        cart_status: { type: 'string', description: 'New order status (e.g. Submitted, Confirmed, Shipped, Delivered, Cancelled).' },
      },
    },
    handler: async (args) =>
      mcRequest('/whatsapp/catalog/order/status/update', {
        method: 'PATCH',
        form: {
          order_unique_id: String(args.order_unique_id),
          cart_status: String(args.cart_status),
        },
      }),
  },
];

const TOOL_MAP = new Map(TOOLS.map((t) => [t.name, t]));

function sendMessage(msg) {
  process.stdout.write(JSON.stringify(msg) + '\n');
}

function sendResult(id, result) {
  sendMessage({ jsonrpc: '2.0', id, result });
}

function sendError(id, code, message, data) {
  sendMessage({ jsonrpc: '2.0', id, error: { code, message, ...(data !== undefined ? { data } : {}) } });
}

async function handleRequest(req) {
  const { id, method, params } = req;
  if (!method) return;

  if (method === 'notifications/initialized' || method === 'notifications/cancelled') {
    return;
  }

  if (method === 'initialize') {
    sendResult(id, {
      protocolVersion: params?.protocolVersion || '2024-11-05',
      capabilities: { tools: {} },
      serverInfo: SERVER_INFO,
    });
    return;
  }

  if (method === 'ping') {
    sendResult(id, {});
    return;
  }

  if (method === 'tools/list') {
    sendResult(id, {
      tools: TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })),
    });
    return;
  }

  if (method === 'tools/call') {
    const toolName = params?.name;
    const tool = TOOL_MAP.get(toolName);
    if (!tool) {
      sendError(id, -32602, `Unknown tool: ${toolName}`);
      return;
    }
    try {
      const result = await tool.handler(params?.arguments || {});
      sendResult(id, {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
      });
    } catch (err) {
      const errObj = {
        ok: false,
        error: err instanceof Error ? err.message : String(err),
        ...(err && err.details ? { details: err.details } : {}),
      };
      sendResult(id, {
        isError: true,
        content: [{ type: 'text', text: JSON.stringify(errObj, null, 2) }],
      });
    }
    return;
  }

  if (id !== undefined) {
    sendError(id, -32601, `Method not found: ${method}`);
  }
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on('line', (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  let msg;
  try {
    msg = JSON.parse(trimmed);
  } catch {
    return;
  }
  handleRequest(msg).catch((err) => {
    if (msg?.id !== undefined) {
      sendError(msg.id, -32603, err instanceof Error ? err.message : String(err));
    }
  });
});
