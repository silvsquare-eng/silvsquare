-- Marketing Manager Hub (Activity/Reports, Content Studio, Channels, Google GBP/GA4/GSC)

CREATE TABLE IF NOT EXISTS marketing_channels (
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
);

CREATE TABLE IF NOT EXISTS marketing_content (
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
);

CREATE TABLE IF NOT EXISTS marketing_reports (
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
);

CREATE TABLE IF NOT EXISTS marketing_google_snapshots (
  id TEXT PRIMARY KEY CHECK (id IN ('gbp', 'ga4', 'gsc')),
  title TEXT NOT NULL,
  account_ref TEXT NOT NULL DEFAULT '',
  period_label TEXT NOT NULL DEFAULT '',
  metrics_json TEXT NOT NULL DEFAULT '{}',
  notes TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_marketing_content_updated ON marketing_content (updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_marketing_content_campaign ON marketing_content (campaign_slug);
CREATE INDEX IF NOT EXISTS idx_marketing_reports_updated ON marketing_reports (updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_marketing_reports_type ON marketing_reports (report_type);
