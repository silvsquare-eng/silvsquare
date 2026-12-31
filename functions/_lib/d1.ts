export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[]; success: boolean; meta?: Record<string, unknown> }>;
  run(): Promise<{ success: boolean; meta?: Record<string, unknown> }>;
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
  batch<T = unknown>(statements: D1PreparedStatement[]): Promise<T[]>;
  exec(query: string): Promise<unknown>;
}

export interface AdminEnv {
  DB?: D1Database;
  'silvsquare-db'?: D1Database;
  COUPONS_CSV_URL?: string;
  ADMIN_API_SECRET?: string;
  CF_ACCESS_TEAM_DOMAIN?: string;
  CF_ACCESS_AUD?: string;
  SYNC_WEBHOOK_SECRET?: string;
  CATALOG_CSV_URL?: string;
  CATALOG_2_CSV_URL?: string;
  REP_VISITS_CSV_URL?: string;
  REP_SESSION_SECRET?: string;
  MEACHAT_API_TOKEN?: string;
  MEACHAT_PHONE_NUMBER_ID?: string;
  MEACHAT_API_BASE?: string;
  MEACHAT_WEBHOOK_URL?: string;
}

export function getDb(env: AdminEnv): D1Database | undefined {
  return env.DB || env['silvsquare-db'];
}

export interface PagesContext<E = AdminEnv> {
  request: Request;
  env: E;
  params?: Record<string, string | string[]>;
  next: () => Promise<Response>;
}

export function jsonResponse(body: Record<string, unknown>, status = 200, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'private, no-store, max-age=0',
      'X-Robots-Tag': 'noindex, nofollow, noarchive',
      ...(extraHeaders || {}),
    },
  });
}

export function safeJsonParse<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string' || !raw.trim()) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export async function ensureD1Schema(db: D1Database): Promise<void> {
  const statements = [
    `CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      catalog_group INTEGER NOT NULL DEFAULT 1,
      name TEXT NOT NULL,
      name_en TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT '',
      category_en TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      description_en TEXT NOT NULL DEFAULT '',
      base_price REAL,
      printable INTEGER NOT NULL DEFAULT 1,
      coupon_excluded INTEGER NOT NULL DEFAULT 0,
      main_image TEXT NOT NULL DEFAULT '',
      additional_images TEXT NOT NULL DEFAULT '[]',
      options_json TEXT NOT NULL DEFAULT '{}',
      options_en_json TEXT NOT NULL DEFAULT '{}',
      option_images_json TEXT NOT NULL DEFAULT '{}',
      linked_options_json TEXT NOT NULL DEFAULT '{}',
      model_3d TEXT NOT NULL DEFAULT '',
      active INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`,
    `CREATE INDEX IF NOT EXISTS idx_products_catalog_active ON products (catalog_group, active)`,
    `CREATE INDEX IF NOT EXISTS idx_products_category ON products (category)`,
    `CREATE INDEX IF NOT EXISTS idx_products_printable ON products (printable)`,
    `CREATE TABLE IF NOT EXISTS coupons (
      code TEXT PRIMARY KEY,
      type TEXT NOT NULL CHECK (type IN ('percent', 'fixed')),
      value REAL NOT NULL,
      scope TEXT NOT NULL DEFAULT 'all' CHECK (scope IN ('all', 'selected')),
      min_order REAL,
      max_discount REAL,
      included_products TEXT NOT NULL DEFAULT '[]',
      included_categories TEXT NOT NULL DEFAULT '[]',
      excluded_products TEXT NOT NULL DEFAULT '[]',
      expires_at TEXT,
      active INTEGER NOT NULL DEFAULT 1,
      label TEXT NOT NULL DEFAULT '',
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`,
    `CREATE INDEX IF NOT EXISTS idx_coupons_active ON coupons (active)`,
    `CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`,
    `CREATE TABLE IF NOT EXISTS promotions (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      badge_text TEXT NOT NULL DEFAULT '',
      type TEXT NOT NULL CHECK (type IN ('percent', 'fixed')),
      value REAL NOT NULL,
      max_discount REAL,
      scope TEXT NOT NULL DEFAULT 'all' CHECK (scope IN ('all', 'selected')),
      included_products TEXT NOT NULL DEFAULT '[]',
      included_categories TEXT NOT NULL DEFAULT '[]',
      excluded_products TEXT NOT NULL DEFAULT '[]',
      starts_at TEXT,
      ends_at TEXT,
      active INTEGER NOT NULL DEFAULT 1,
      priority INTEGER NOT NULL DEFAULT 10,
      stackable_with_coupon INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`,
    `CREATE INDEX IF NOT EXISTS idx_promotions_active ON promotions (active)`,
    `CREATE TABLE IF NOT EXISTS reps (
      slug TEXT PRIMARY KEY,
      name TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1,
      show_in_qr INTEGER NOT NULL DEFAULT 1,
      qr_name TEXT NOT NULL DEFAULT '',
      qr_role TEXT NOT NULL DEFAULT 'مستشار المبيعات',
      qr_order INTEGER NOT NULL DEFAULT 10,
      mobile_pin TEXT NOT NULL DEFAULT '',
      daily_target INTEGER NOT NULL DEFAULT 10,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`,
    `CREATE INDEX IF NOT EXISTS idx_reps_active ON reps (active)`,
    `CREATE TABLE IF NOT EXISTS rep_visits (
      id TEXT PRIMARY KEY,
      source_hash TEXT UNIQUE,
      source TEXT NOT NULL DEFAULT 'mobile',
      visited_at TEXT NOT NULL,
      raw_timestamp TEXT NOT NULL DEFAULT '',
      rep_slug TEXT NOT NULL,
      rep_name TEXT NOT NULL,
      shop_name TEXT NOT NULL,
      contact_name TEXT NOT NULL DEFAULT '',
      district TEXT NOT NULL DEFAULT '',
      raw_district TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      stage TEXT NOT NULL DEFAULT 'first_visit' CHECK (
        stage IN ('assigned', 'first_visit', 'interested', 'samples', 'quoted', 'ordered', 'declined')
      ),
      requested_product TEXT NOT NULL DEFAULT '',
      order_value REAL,
      next_followup_at TEXT NOT NULL DEFAULT '',
      lat REAL,
      lng REAL,
      meachat_status TEXT NOT NULL DEFAULT 'none',
      meachat_label TEXT NOT NULL DEFAULT '',
      meachat_synced_at TEXT NOT NULL DEFAULT '',
      assigned_by TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`,
    `CREATE INDEX IF NOT EXISTS idx_rep_visits_visited_at ON rep_visits (visited_at DESC)`,
    `CREATE INDEX IF NOT EXISTS idx_rep_visits_rep_slug ON rep_visits (rep_slug)`,
    `CREATE INDEX IF NOT EXISTS idx_rep_visits_stage ON rep_visits (stage)`,
    `CREATE INDEX IF NOT EXISTS idx_rep_visits_district ON rep_visits (district)`,
    `CREATE INDEX IF NOT EXISTS idx_rep_visits_phone ON rep_visits (phone)`,
    `CREATE TABLE IF NOT EXISTS marketing_channels (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      platform TEXT NOT NULL,
      handle TEXT NOT NULL DEFAULT '',
      profile_url TEXT NOT NULL DEFAULT '',
      avatar_url TEXT NOT NULL DEFAULT '',
      bio TEXT NOT NULL DEFAULT '',
      caption_template TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'needs_update', 'paused', 'planned')),
      followers_count INTEGER NOT NULL DEFAULT 0,
      posts_count INTEGER NOT NULL DEFAULT 0,
      last_post_at TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 10,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`,
    `CREATE TABLE IF NOT EXISTS marketing_content (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      campaign_slug TEXT NOT NULL DEFAULT '',
      content_type TEXT NOT NULL DEFAULT 'reel' CHECK (
        content_type IN ('reel', 'post', 'carousel', 'story', 'short', 'ad', 'broadcast', 'gbp_update')
      ),
      sku TEXT NOT NULL DEFAULT '',
      media_url TEXT NOT NULL DEFAULT '',
      media_type TEXT NOT NULL DEFAULT 'image' CHECK (media_type IN ('image', 'video')),
      thumbnail_url TEXT NOT NULL DEFAULT '',
      caption TEXT NOT NULL DEFAULT '',
      hashtags TEXT NOT NULL DEFAULT '',
      utm_url TEXT NOT NULL DEFAULT '',
      approval_status TEXT NOT NULL DEFAULT 'pending' CHECK (
        approval_status IN ('draft', 'pending', 'approved', 'revision')
      ),
      channel_statuses_json TEXT NOT NULL DEFAULT '{}',
      scheduled_at TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      created_by TEXT NOT NULL DEFAULT 'مدير التسويق',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`,
    `CREATE TABLE IF NOT EXISTS marketing_reports (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      report_type TEXT NOT NULL DEFAULT 'campaign' CHECK (
        report_type IN ('campaign', 'weekly', 'audit', 'activity', 'market_radar')
      ),
      period_label TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'published' CHECK (
        status IN ('published', 'action_needed', 'completed', 'in_progress')
      ),
      summary TEXT NOT NULL DEFAULT '',
      highlights_json TEXT NOT NULL DEFAULT '[]',
      body_md TEXT NOT NULL DEFAULT '',
      source_file TEXT NOT NULL DEFAULT '',
      created_by TEXT NOT NULL DEFAULT 'مدير التسويق',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`,
    `CREATE TABLE IF NOT EXISTS marketing_google_snapshots (
      id TEXT PRIMARY KEY CHECK (id IN ('gbp', 'ga4', 'gsc')),
      title TEXT NOT NULL,
      account_ref TEXT NOT NULL DEFAULT '',
      period_label TEXT NOT NULL DEFAULT '',
      metrics_json TEXT NOT NULL DEFAULT '{}',
      notes TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`,
    `CREATE INDEX IF NOT EXISTS idx_marketing_content_updated ON marketing_content (updated_at DESC)`,
    `CREATE INDEX IF NOT EXISTS idx_marketing_content_campaign ON marketing_content (campaign_slug)`,
    `CREATE INDEX IF NOT EXISTS idx_marketing_reports_updated ON marketing_reports (updated_at DESC)`,
    `CREATE INDEX IF NOT EXISTS idx_marketing_reports_type ON marketing_reports (report_type)`,
  ];

  await db.batch(statements.map((sql) => db.prepare(sql)));

  // Idempotent additive columns for existing databases
  const additiveAlters = [
    `ALTER TABLE products ADD COLUMN catalog_override INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE products ADD COLUMN option_prices_json TEXT NOT NULL DEFAULT '{}'`,
    `ALTER TABLE products ADD COLUMN sort_order_override INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE products ADD COLUMN image_override INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE reps ADD COLUMN show_in_qr INTEGER NOT NULL DEFAULT 1`,
    `ALTER TABLE reps ADD COLUMN qr_name TEXT NOT NULL DEFAULT ''`,
    `ALTER TABLE reps ADD COLUMN qr_role TEXT NOT NULL DEFAULT 'مستشار المبيعات'`,
    `ALTER TABLE reps ADD COLUMN qr_order INTEGER NOT NULL DEFAULT 10`,
    `ALTER TABLE reps ADD COLUMN mobile_pin TEXT NOT NULL DEFAULT ''`,
    `ALTER TABLE reps ADD COLUMN daily_target INTEGER NOT NULL DEFAULT 10`,
  ];
  for (const sql of additiveAlters) {
    try {
      await db.prepare(sql).run();
    } catch {
      // Column already exists
    }
  }
}

/**
 * Extracts Cloudflare Access identity from standard Cloudflare Access headers / JWT cookie.
 */
export function getCfAccessInfo(request: Request): { protectedByAccess: boolean; email: string | null } {
  const headerEmail = (request.headers.get('Cf-Access-Authenticated-User-Email') || '').trim();
  if (headerEmail) {
    return { protectedByAccess: true, email: headerEmail };
  }

  let jwt = (request.headers.get('Cf-Access-Jwt-Assertion') || '').trim();
  if (!jwt) {
    const cookie = request.headers.get('Cookie') || '';
    const match = cookie.match(/(?:^|;\s*)CF_Authorization=([^;]+)/);
    if (match) jwt = match[1].trim();
  }

  if (!jwt) {
    return { protectedByAccess: false, email: null };
  }

  try {
    const parts = jwt.split('.');
    if (parts.length >= 2) {
      const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
      const payload = JSON.parse(atob(padded)) as { email?: string; sub?: string };
      return {
        protectedByAccess: true,
        email: (payload.email || '').trim() || null,
      };
    }
  } catch {
    // ignore malformed token
  }

  return { protectedByAccess: true, email: null };
}

/**
 * Constant-time string comparison using Web Crypto subtle digest (workers-best-practices).
 */
export async function timingSafeEqual(a: string, b: string): Promise<boolean> {
  const enc = new TextEncoder();
  const [hashA, hashB] = await Promise.all([
    crypto.subtle.digest('SHA-256', enc.encode(a)),
    crypto.subtle.digest('SHA-256', enc.encode(b)),
  ]);
  const bytesA = new Uint8Array(hashA);
  const bytesB = new Uint8Array(hashB);
  let diff = 0;
  for (let i = 0; i < bytesA.length; i++) {
    diff |= bytesA[i] ^ bytesB[i];
  }
  return diff === 0;
}
