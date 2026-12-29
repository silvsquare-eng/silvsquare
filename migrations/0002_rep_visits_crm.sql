-- Migration 0002: Field Sales Rep CRM (rep_visits) + Mobile Rep Portal fields on reps

CREATE TABLE IF NOT EXISTS rep_visits (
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
);

CREATE INDEX IF NOT EXISTS idx_rep_visits_visited_at ON rep_visits (visited_at DESC);
CREATE INDEX IF NOT EXISTS idx_rep_visits_rep_slug ON rep_visits (rep_slug);
CREATE INDEX IF NOT EXISTS idx_rep_visits_stage ON rep_visits (stage);
CREATE INDEX IF NOT EXISTS idx_rep_visits_district ON rep_visits (district);
CREATE INDEX IF NOT EXISTS idx_rep_visits_phone ON rep_visits (phone);
