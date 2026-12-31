#!/usr/bin/env node
/**
 * SilvSquare Admin Full MCP Server (stdio, JSON-RPC 2.0, zero external dependencies)
 *
 * Exposes 100% of https://silvsquare.com/admin/ capabilities directly to AI agents:
 * - Overview status & live Google Sheets catalog sync
 * - Products & Pricing (search, create/update, bulk patch/reorder, archive)
 * - Coupons & Direct Promotions (list, create/update, delete)
 * - Sales Reps & QR Directory (list, create/update PIN & dailyTarget, delete)
 * - Field Sales Rep CRM & MeaChat Auto-Sync (KPIs, scorecard, heatmap, assign tasks, sync to MeaChat)
 * - Marketing Manager Hub (Content Studio, Channels avatar/bio/caption, Reports, Google GBP/GA4/GSC)
 * - Cloudflare R2 Media Studio (list, upload local images & MP4 videos up to 60MB, delete)
 * - Site, VAT Tax & /qr/ Page Settings (get, update)
 *
 * Required env vars:
 *   SILVSQUARE_ADMIN_URL  (default: https://silvsquaresa.pages.dev)
 *   SILVSQUARE_ADMIN_KEY  (matches ADMIN_API_SECRET on Cloudflare Pages)
 */

import dns from 'node:dns';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';

dns.setDefaultResultOrder('ipv4first');

const SERVER_INFO = {
  name: 'silvsquare-admin',
  version: '1.0.0',
};

const BASE_URL = (process.env.SILVSQUARE_ADMIN_URL || 'https://silvsquaresa.pages.dev').replace(/\/+$/, '');
const ADMIN_KEY = (process.env.SILVSQUARE_ADMIN_KEY || process.env.ADMIN_API_SECRET || '').trim();

const EXT_TO_MIME = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
};

async function apiRequest(endpoint, { method = 'GET', query, body, formData } = {}) {
  if (!ADMIN_KEY) {
    throw new Error('SILVSQUARE_ADMIN_KEY is not configured in the MCP server environment.');
  }
  const url = new URL(`${BASE_URL}${endpoint}`);
  if (query) {
    for (const [k, v] of Object.entries(query)) {
      if (v !== undefined && v !== null && String(v) !== '') {
        url.searchParams.set(k, String(v));
      }
    }
  }

  const headers = {
    'X-Admin-Key': ADMIN_KEY,
    Accept: 'application/json',
  };

  let fetchBody;
  if (formData) {
    fetchBody = formData;
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    fetchBody = JSON.stringify(body);
  }

  const res = await fetch(url.toString(), { method, headers, body: fetchBody });
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text.slice(0, 600) };
  }

  if (!res.ok) {
    const msg = data?.message || data?.error || `HTTP ${res.status}`;
    throw new Error(`SilvSquare Admin API error (${res.status}): ${msg}`);
  }
  return data;
}

const TOOLS = [
  // ============ A. OVERVIEW & SYNC ============
  {
    name: 'get_admin_status',
    description: 'Get SilvSquare Admin overview counts (products, published/unpublished, catalog 1 & 2, priced, coupons, promotions, reps, DB status).',
    inputSchema: { type: 'object', properties: {} },
    handler: () => apiRequest('/api/admin/status'),
  },
  {
    name: 'sync_catalog_sheets',
    description: 'Trigger live sync of all products from Google Sheets into Cloudflare D1.',
    inputSchema: { type: 'object', properties: {} },
    handler: () => apiRequest('/api/admin/sync-sheets', { method: 'POST', body: {} }),
  },

  // ============ B. PRODUCTS & PRICING ============
  {
    name: 'list_products',
    description: 'Search and filter SilvSquare catalog products in D1 (returns items, total count, and categories).',
    inputSchema: {
      type: 'object',
      properties: {
        q: { type: 'string', description: 'Search by SKU, Arabic name, English name, or category.' },
        catalog: { type: 'string', enum: ['all', '1', '2'], description: '1 = Main Catalog, 2 = Wholesale Catalog.' },
        category: { type: 'string', description: 'Filter by exact category name.' },
        priceFilter: { type: 'string', enum: ['all', 'priced', 'unpriced'] },
        printFilter: { type: 'string', enum: ['all', 'printable', 'no_print', 'coupon_excluded'] },
        publishFilter: { type: 'string', enum: ['all', 'published', 'unpublished'] },
        page: { type: 'number', description: 'Page number (default 1).' },
        limit: { type: 'number', description: 'Items per page (10-200, default 40).' },
      },
    },
    handler: (args) => apiRequest('/api/admin/products', { query: args }),
  },
  {
    name: 'upsert_product',
    description: 'Create a new product or update an existing product by SKU id in D1.',
    inputSchema: {
      type: 'object',
      required: ['id', 'name'],
      properties: {
        id: { type: 'string', description: 'Product SKU (e.g. SS0128).' },
        name: { type: 'string', description: 'Arabic product name.' },
        name_en: { type: 'string' },
        catalog_group: { type: 'number', enum: [1, 2], description: '1 = Main, 2 = Wholesale.' },
        category: { type: 'string' },
        category_en: { type: 'string' },
        description: { type: 'string' },
        description_en: { type: 'string' },
        base_price: { type: ['number', 'null'], description: 'Price in SAR (null for quote-only).' },
        option_prices: { type: 'object', description: 'Map of variant/size label -> SAR price.' },
        printable: { type: 'boolean' },
        coupon_excluded: { type: 'boolean' },
        main_image: { type: 'string', description: 'Public R2/image URL.' },
        additional_images: { type: 'array', items: { type: 'string' } },
        model_3d: { type: 'string' },
        active: { type: 'boolean', description: 'True = published on site.' },
        sort_order: { type: 'number' },
      },
    },
    handler: (args) => apiRequest('/api/admin/products', { method: 'POST', body: args }),
  },
  {
    name: 'patch_products',
    description: 'Partial or bulk update one or multiple products (price, option_prices, active, printable, coupon_excluded, category, catalog_group, main_image, additional_images, sort_order) OR batch reorder via orders[].',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Single product SKU to patch.' },
        ids: { type: 'array', items: { type: 'string' }, description: 'Multiple SKUs for bulk patch.' },
        patch: { type: 'object', description: 'Fields to update on target SKU(s).' },
        orders: {
          type: 'array',
          description: 'Batch sort_order update list [{ id, sort_order }].',
          items: {
            type: 'object',
            required: ['id', 'sort_order'],
            properties: { id: { type: 'string' }, sort_order: { type: 'number' } },
          },
        },
      },
    },
    handler: (args) => apiRequest('/api/admin/products', { method: 'PATCH', body: args }),
  },
  {
    name: 'archive_product',
    description: 'Unpublish/archive a product by SKU id (sets active = 0).',
    inputSchema: {
      type: 'object',
      required: ['id'],
      properties: { id: { type: 'string' } },
    },
    handler: (args) => apiRequest('/api/admin/products', { method: 'DELETE', query: { id: args.id } }),
  },

  // ============ C. COUPONS & PROMOTIONS ============
  {
    name: 'list_coupons',
    description: 'List all discount coupons in SilvSquare.',
    inputSchema: { type: 'object', properties: {} },
    handler: () => apiRequest('/api/admin/coupons'),
  },
  {
    name: 'upsert_coupon',
    description: 'Create or update a discount coupon.',
    inputSchema: {
      type: 'object',
      required: ['code', 'type', 'value'],
      properties: {
        code: { type: 'string' },
        type: { type: 'string', enum: ['percent', 'fixed'] },
        value: { type: 'number' },
        scope: { type: 'string', enum: ['all', 'selected'] },
        minOrder: { type: ['number', 'null'] },
        maxDiscount: { type: ['number', 'null'] },
        includedProducts: { type: 'array', items: { type: 'string' } },
        includedCategories: { type: 'array', items: { type: 'string' } },
        excludedProducts: { type: 'array', items: { type: 'string' } },
        expiresAt: { type: 'string', description: 'YYYY-MM-DD' },
        active: { type: 'boolean' },
        label: { type: 'string' },
        note: { type: 'string' },
      },
    },
    handler: (args) => apiRequest('/api/admin/coupons', { method: 'POST', body: args }),
  },
  {
    name: 'delete_coupon',
    description: 'Delete a coupon by its code.',
    inputSchema: {
      type: 'object',
      required: ['code'],
      properties: { code: { type: 'string' } },
    },
    handler: (args) => apiRequest('/api/admin/coupons', { method: 'DELETE', query: { code: args.code } }),
  },
  {
    name: 'list_promotions',
    description: 'List all direct catalog promotions.',
    inputSchema: { type: 'object', properties: {} },
    handler: () => apiRequest('/api/admin/promotions'),
  },
  {
    name: 'upsert_promotion',
    description: 'Create or update a direct catalog promotion.',
    inputSchema: {
      type: 'object',
      required: ['name', 'type', 'value'],
      properties: {
        id: { type: 'string' },
        name: { type: 'string' },
        badgeText: { type: 'string' },
        type: { type: 'string', enum: ['percent', 'fixed'] },
        value: { type: 'number' },
        maxDiscount: { type: ['number', 'null'] },
        scope: { type: 'string', enum: ['all', 'selected'] },
        includedProducts: { type: 'array', items: { type: 'string' } },
        includedCategories: { type: 'array', items: { type: 'string' } },
        excludedProducts: { type: 'array', items: { type: 'string' } },
        startsAt: { type: 'string' },
        endsAt: { type: 'string' },
        active: { type: 'boolean' },
        priority: { type: 'number' },
        stackableWithCoupon: { type: 'boolean' },
      },
    },
    handler: (args) => apiRequest('/api/admin/promotions', { method: 'POST', body: args }),
  },
  {
    name: 'delete_promotion',
    description: 'Delete a direct promotion by id.',
    inputSchema: {
      type: 'object',
      required: ['id'],
      properties: { id: { type: 'string' } },
    },
    handler: (args) => apiRequest('/api/admin/promotions', { method: 'DELETE', query: { id: args.id } }),
  },

  // ============ D. SALES REPS & QR DIRECTORY ============
  {
    name: 'list_reps',
    description: 'List all sales reps (slug, name, phone, active, QR visibility, mobilePin, dailyTarget).',
    inputSchema: { type: 'object', properties: {} },
    handler: () => apiRequest('/api/admin/reps'),
  },
  {
    name: 'upsert_rep',
    description: 'Create or update a sales rep (catalog links, /qr/ card, /rep/ mobile PIN & dailyTarget).',
    inputSchema: {
      type: 'object',
      required: ['slug', 'phone'],
      properties: {
        slug: { type: 'string', description: 'English slug (e.g. busultan, omar, mohammed).' },
        name: { type: 'string' },
        phone: { type: 'string', description: '05xxxxxxxx or 9665xxxxxxxx' },
        active: { type: 'boolean' },
        showInQr: { type: 'boolean' },
        qrName: { type: 'string' },
        qrRole: { type: 'string' },
        qrOrder: { type: 'number' },
        mobilePin: { type: 'string', description: '4-6 digit PIN for /rep/ mobile app (empty = last 4 digits of phone).' },
        dailyTarget: { type: 'number', description: 'Daily field visits target.' },
        notes: { type: 'string' },
      },
    },
    handler: (args) => apiRequest('/api/admin/reps', { method: 'POST', body: args }),
  },
  {
    name: 'delete_rep',
    description: 'Delete a sales rep by slug.',
    inputSchema: {
      type: 'object',
      required: ['slug'],
      properties: { slug: { type: 'string' } },
    },
    handler: (args) => apiRequest('/api/admin/reps', { method: 'DELETE', query: { slug: args.slug } }),
  },

  // ============ E. FIELD SALES REP CRM & MEACHAT ============
  {
    name: 'get_crm_dashboard',
    description: 'Get Field Sales Rep CRM analytics: KPI summary, per-rep 0-100 Scorecard, District Heatmap, Duplicate Shop Alerts, and filtered visit records.',
    inputSchema: {
      type: 'object',
      properties: {
        period: { type: 'string', enum: ['today', '7d', 'month', 'all'] },
        rep: { type: 'string', description: 'Rep slug or "all".' },
        district: { type: 'string', description: 'Normalized district name or "all".' },
        stage: { type: 'string', enum: ['all', 'assigned', 'first_visit', 'interested', 'samples', 'quoted', 'ordered', 'declined'] },
        hasPhone: { type: 'boolean', description: 'True to return only visits with phone numbers.' },
        q: { type: 'string', description: 'Search shop name, phone, notes, product.' },
      },
    },
    handler: (args) =>
      apiRequest('/api/admin/reps-visits', {
        query: {
          ...args,
          hasPhone: args?.hasPhone ? '1' : undefined,
        },
      }),
  },
  {
    name: 'create_or_assign_visit',
    description: 'Log a new field visit OR assign a visit task directly to a rep mobile screen (/rep/) by setting stage="assigned". Auto-syncs to MeaChat if phone is provided.',
    inputSchema: {
      type: 'object',
      required: ['repSlug', 'shopName'],
      properties: {
        repSlug: { type: 'string', description: 'e.g. busultan, omar, mohammed, buamer, aljabri.' },
        shopName: { type: 'string' },
        contactName: { type: 'string' },
        district: { type: 'string' },
        phone: { type: 'string' },
        stage: { type: 'string', enum: ['assigned', 'first_visit', 'interested', 'samples', 'quoted', 'ordered', 'declined'] },
        requestedProduct: { type: 'string' },
        orderValue: { type: ['number', 'null'] },
        nextFollowupAt: { type: 'string', description: 'YYYY-MM-DD' },
        notes: { type: 'string' },
        assignedBy: { type: 'string' },
      },
    },
    handler: (args) => apiRequest('/api/admin/reps-visits', { method: 'POST', body: args }),
  },
  {
    name: 'update_visit',
    description: 'Update an existing CRM visit (stage, phone, product, orderValue, nextFollowupAt, notes, repSlug). Automatically re-syncs tags & custom fields to MeaChat.',
    inputSchema: {
      type: 'object',
      required: ['id'],
      properties: {
        id: { type: 'string' },
        stage: { type: 'string', enum: ['assigned', 'first_visit', 'interested', 'samples', 'quoted', 'ordered', 'declined'] },
        shopName: { type: 'string' },
        contactName: { type: 'string' },
        district: { type: 'string' },
        phone: { type: 'string' },
        requestedProduct: { type: 'string' },
        orderValue: { type: ['number', 'null'] },
        nextFollowupAt: { type: 'string' },
        notes: { type: 'string' },
        repSlug: { type: 'string' },
      },
    },
    handler: (args) => apiRequest('/api/admin/reps-visits', { method: 'PATCH', body: args }),
  },
  {
    name: 'delete_visit',
    description: 'Delete a CRM visit by id.',
    inputSchema: {
      type: 'object',
      required: ['id'],
      properties: { id: { type: 'string' } },
    },
    handler: (args) => apiRequest('/api/admin/reps-visits', { method: 'DELETE', query: { id: args.id } }),
  },
  {
    name: 'sync_visit_to_meachat',
    description: 'Sync a specific visit lead to MeaChat (creates subscriber + broadcast tags + 6 custom fields) and returns prefilled WhatsApp link.',
    inputSchema: {
      type: 'object',
      required: ['visitId'],
      properties: {
        visitId: { type: 'string' },
        message: { type: 'string', description: 'Optional custom WhatsApp message text.' },
      },
    },
    handler: (args) =>
      apiRequest('/api/admin/reps-visits', {
        method: 'POST',
        body: { action: 'send_meachat', visitId: args.visitId, message: args.message },
      }),
  },
  {
    name: 'bulk_sync_meachat',
    description: 'Bulk-sync up to 15 unsynced CRM phone leads into MeaChat with broadcast tags & 6 custom fields.',
    inputSchema: { type: 'object', properties: {} },
    handler: () => apiRequest('/api/admin/reps-visits', { method: 'POST', body: { action: 'sync_all_meachat' } }),
  },
  {
    name: 'import_visits_csv',
    description: 'Import field visits from raw CSV text (deduplicated via source_hash) or trigger sync_sheet.',
    inputSchema: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['import_csv', 'sync_sheet'], description: 'Defaults to import_csv if csvText is provided.' },
        csvText: { type: 'string' },
        csvUrl: { type: 'string' },
      },
    },
    handler: (args) =>
      apiRequest('/api/admin/reps-visits', {
        method: 'POST',
        body: { action: args?.action || (args?.csvText ? 'import_csv' : 'sync_sheet'), ...args },
      }),
  },

  // ============ F. MARKETING MANAGER HUB ============
  {
    name: 'get_marketing_hub',
    description: 'Get the full Marketing Manager Hub state: summary KPIs, all channels (avatar, bio, caption templates), all Content Studio items (uploaded vs pending per channel), all Reports & Activity logs, and Google (GBP, GA4, GSC) snapshots.',
    inputSchema: { type: 'object', properties: {} },
    handler: () => apiRequest('/api/admin/marketing'),
  },
  {
    name: 'upsert_marketing_channel',
    description: 'Create or update a marketing channel (instagram, tiktok, youtube, facebook, x, gbp, whatsapp, etc.) including avatarUrl, bio, captionTemplate, followersCount, postsCount, status.',
    inputSchema: {
      type: 'object',
      required: ['id', 'name'],
      properties: {
        id: { type: 'string', description: 'e.g. instagram, tiktok, youtube, facebook, x, gbp, whatsapp.' },
        name: { type: 'string' },
        platform: { type: 'string' },
        handle: { type: 'string' },
        profileUrl: { type: 'string' },
        avatarUrl: { type: 'string' },
        bio: { type: 'string' },
        captionTemplate: { type: 'string' },
        status: { type: 'string', enum: ['active', 'needs_update', 'paused', 'planned'] },
        followersCount: { type: 'number' },
        postsCount: { type: 'number' },
        lastPostAt: { type: 'string' },
        notes: { type: 'string' },
        sortOrder: { type: 'number' },
      },
    },
    handler: (args) => apiRequest('/api/admin/marketing', { method: 'POST', body: { entity: 'channel', data: args } }),
  },
  {
    name: 'upsert_marketing_content',
    description: 'Create or update an item in the Marketing Content Studio (image/video mediaUrl, caption, hashtags, utmUrl, approvalStatus, and per-channel channelStatuses showing uploaded vs pending).',
    inputSchema: {
      type: 'object',
      required: ['title'],
      properties: {
        id: { type: 'string' },
        title: { type: 'string' },
        campaignSlug: { type: 'string' },
        contentType: { type: 'string', enum: ['reel', 'post', 'carousel', 'story', 'short', 'ad', 'broadcast', 'gbp_update'] },
        sku: { type: 'string' },
        mediaUrl: { type: 'string', description: 'R2 URL returned from upload_local_media or external URL.' },
        mediaType: { type: 'string', enum: ['image', 'video'] },
        thumbnailUrl: { type: 'string' },
        caption: { type: 'string' },
        hashtags: { type: 'string' },
        utmUrl: { type: 'string' },
        approvalStatus: { type: 'string', enum: ['draft', 'pending', 'approved', 'revision'] },
        channelStatuses: {
          type: 'object',
          description: 'Map of channelId -> { status: "uploaded"|"pending"|"scheduled"|"skipped", postUrl?: string, publishedAt?: string }.',
        },
        scheduledAt: { type: 'string', description: 'YYYY-MM-DD' },
        notes: { type: 'string' },
        createdBy: { type: 'string' },
      },
    },
    handler: (args) => apiRequest('/api/admin/marketing', { method: 'POST', body: { entity: 'content', data: args } }),
  },
  {
    name: 'update_content_status',
    description: 'Fast update of a Content Studio item: mark a specific channel as uploaded/pending/scheduled (with optional postUrl) and/or change approvalStatus.',
    inputSchema: {
      type: 'object',
      required: ['id'],
      properties: {
        id: { type: 'string' },
        channelId: { type: 'string', description: 'e.g. instagram, tiktok, youtube, facebook, x, gbp.' },
        channelState: { type: 'string', enum: ['uploaded', 'pending', 'scheduled', 'skipped'] },
        postUrl: { type: 'string', description: 'Live URL of the published post.' },
        approvalStatus: { type: 'string', enum: ['draft', 'pending', 'approved', 'revision'] },
      },
    },
    handler: (args) => apiRequest('/api/admin/marketing', { method: 'PATCH', body: { entity: 'content', ...args } }),
  },
  {
    name: 'upsert_marketing_report',
    description: 'Publish or update a Marketing Manager report, campaign analysis, weekly review, audit, market radar, or activity log in /admin/.',
    inputSchema: {
      type: 'object',
      required: ['title'],
      properties: {
        id: { type: 'string' },
        title: { type: 'string' },
        reportType: { type: 'string', enum: ['campaign', 'weekly', 'audit', 'activity', 'market_radar'] },
        periodLabel: { type: 'string' },
        status: { type: 'string', enum: ['published', 'action_needed', 'completed', 'in_progress'] },
        summary: { type: 'string' },
        highlights: {
          type: 'array',
          items: {
            type: 'object',
            required: ['label', 'value'],
            properties: {
              label: { type: 'string' },
              value: { type: 'string' },
              tone: { type: 'string', enum: ['default', 'success', 'warning', 'danger'] },
            },
          },
        },
        bodyMd: { type: 'string' },
        sourceFile: { type: 'string' },
        createdBy: { type: 'string' },
      },
    },
    handler: (args) => apiRequest('/api/admin/marketing', { method: 'POST', body: { entity: 'report', data: args } }),
  },
  {
    name: 'upsert_google_snapshot',
    description: 'Update Google Business Profile (gbp), Google Analytics 4 (ga4), or Google Search Console (gsc) snapshot shown in /admin/.',
    inputSchema: {
      type: 'object',
      required: ['id', 'metrics'],
      properties: {
        id: { type: 'string', enum: ['gbp', 'ga4', 'gsc'] },
        title: { type: 'string' },
        accountRef: { type: 'string' },
        periodLabel: { type: 'string' },
        metrics: { type: 'object', description: 'Structured KPI metrics object.' },
        notes: { type: 'string' },
      },
    },
    handler: (args) => apiRequest('/api/admin/marketing', { method: 'POST', body: { entity: 'google', data: args } }),
  },
  {
    name: 'delete_marketing_item',
    description: 'Delete a marketing channel, content item, or report by entity and id.',
    inputSchema: {
      type: 'object',
      required: ['entity', 'id'],
      properties: {
        entity: { type: 'string', enum: ['channel', 'content', 'report'] },
        id: { type: 'string' },
      },
    },
    handler: (args) => apiRequest('/api/admin/marketing', { method: 'DELETE', query: { entity: args.entity, id: args.id } }),
  },

  // ============ G. CLOUDFLARE R2 MEDIA STUDIO ============
  {
    name: 'list_media',
    description: 'List or search images and videos stored in Cloudflare R2 Media Library.',
    inputSchema: {
      type: 'object',
      properties: {
        prefix: { type: 'string', description: 'Folder prefix (e.g. silvsquaresa, marketing-studio, marketing-avatars).' },
        q: { type: 'string', description: 'Search filename.' },
        limit: { type: 'number' },
        cursor: { type: 'string' },
      },
    },
    handler: (args) => apiRequest('/api/admin/media', { query: args }),
  },
  {
    name: 'upload_local_media',
    description: 'Upload a local image (JPG/PNG/WebP/GIF/AVIF up to 12MB) or video (MP4/WebM/MOV up to 60MB) directly from disk into Cloudflare R2 and return its public URL.',
    inputSchema: {
      type: 'object',
      required: ['filePath'],
      properties: {
        filePath: { type: 'string', description: 'Absolute local path to the image or video file.' },
        folder: { type: 'string', description: 'Target R2 folder (default: marketing-studio; use silvsquaresa for product images or marketing-avatars for avatars).' },
      },
    },
    handler: async (args) => {
      const filePath = String(args.filePath || '').trim();
      if (!filePath || !fs.existsSync(filePath)) {
        throw new Error(`File not found on disk: ${filePath}`);
      }
      const ext = path.extname(filePath).toLowerCase();
      const mime = EXT_TO_MIME[ext];
      if (!mime) {
        throw new Error(`Unsupported file extension (${ext}). Supported: ${Object.keys(EXT_TO_MIME).join(', ')}`);
      }
      const buffer = fs.readFileSync(filePath);
      const filename = path.basename(filePath);
      const form = new FormData();
      form.append('folder', String(args.folder || 'marketing-studio'));
      form.append('files', new Blob([buffer], { type: mime }), filename);
      return apiRequest('/api/admin/media', { method: 'POST', formData: form });
    },
  },
  {
    name: 'delete_media',
    description: 'Delete a media object from Cloudflare R2 by its key.',
    inputSchema: {
      type: 'object',
      required: ['key'],
      properties: { key: { type: 'string' } },
    },
    handler: (args) => apiRequest('/api/admin/media', { method: 'DELETE', query: { key: args.key } }),
  },

  // ============ H. SITE, TAX & QR SETTINGS ============
  {
    name: 'get_settings',
    description: 'Read all live site settings (brand, catalog2 nav, WhatsApp/phone, Saudi VAT tax config, and /qr/ page controls).',
    inputSchema: { type: 'object', properties: {} },
    handler: () => apiRequest('/api/admin/settings'),
  },
  {
    name: 'update_settings',
    description: 'Update one or more site/tax/QR settings key-value pairs in D1.',
    inputSchema: {
      type: 'object',
      required: ['settings'],
      properties: {
        settings: {
          type: 'object',
          description: 'Key-value map of settings (e.g. { "tax.rate": "15", "qr.title": "..." }).',
        },
      },
    },
    handler: (args) => apiRequest('/api/admin/settings', { method: 'POST', body: { settings: args.settings } }),
  },
];

const TOOL_MAP = new Map(TOOLS.map((t) => [t.name, t]));

function writeMessage(msg) {
  process.stdout.write(`${JSON.stringify(msg)}\n`);
}

async function handleRequest(msg) {
  const { id, method, params } = msg;

  // Notifications have no id and expect no response
  if (id === undefined || id === null) {
    return;
  }

  try {
    if (method === 'initialize') {
      const protocolVersion = params?.protocolVersion || '2024-11-05';
      writeMessage({
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion,
          capabilities: { tools: {} },
          serverInfo: SERVER_INFO,
        },
      });
      return;
    }

    if (method === 'ping') {
      writeMessage({ jsonrpc: '2.0', id, result: {} });
      return;
    }

    if (method === 'tools/list') {
      writeMessage({
        jsonrpc: '2.0',
        id,
        result: {
          tools: TOOLS.map(({ name, description, inputSchema }) => ({
            name,
            description,
            inputSchema,
          })),
        },
      });
      return;
    }

    if (method === 'tools/call') {
      const toolName = params?.name;
      const toolArgs = params?.arguments || {};
      const tool = TOOL_MAP.get(toolName);
      if (!tool) {
        writeMessage({
          jsonrpc: '2.0',
          id,
          error: { code: -32601, message: `Unknown tool: ${toolName}` },
        });
        return;
      }

      try {
        const result = await tool.handler(toolArgs);
        writeMessage({
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
          },
        });
      } catch (toolErr) {
        writeMessage({
          jsonrpc: '2.0',
          id,
          result: {
            isError: true,
            content: [{ type: 'text', text: toolErr instanceof Error ? toolErr.message : String(toolErr) }],
          },
        });
      }
      return;
    }

    writeMessage({
      jsonrpc: '2.0',
      id,
      error: { code: -32601, message: `Method not found: ${method}` },
    });
  } catch (err) {
    writeMessage({
      jsonrpc: '2.0',
      id,
      error: { code: -32603, message: err instanceof Error ? err.message : 'Internal server error' },
    });
  }
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on('line', (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  let parsed;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return;
  }
  void handleRequest(parsed);
});
