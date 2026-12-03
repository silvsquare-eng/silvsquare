-- Silver Square D1 Database Schema (Migration 0001)

CREATE TABLE IF NOT EXISTS products (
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
);

CREATE INDEX IF NOT EXISTS idx_products_catalog_active ON products (catalog_group, active);
CREATE INDEX IF NOT EXISTS idx_products_category ON products (category);
CREATE INDEX IF NOT EXISTS idx_products_printable ON products (printable);

CREATE TABLE IF NOT EXISTS coupons (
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
);

CREATE INDEX IF NOT EXISTS idx_coupons_active ON coupons (active);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS promotions (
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
);

CREATE INDEX IF NOT EXISTS idx_promotions_active ON promotions (active);

-- Sales reps / distributors managed from /admin/ (live via /api/overrides)
CREATE TABLE IF NOT EXISTS reps (
  slug TEXT PRIMARY KEY,
  name TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  show_in_qr INTEGER NOT NULL DEFAULT 1,
  qr_name TEXT NOT NULL DEFAULT '',
  qr_role TEXT NOT NULL DEFAULT 'مستشار المبيعات',
  qr_order INTEGER NOT NULL DEFAULT 10,
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_reps_active ON reps (active);
