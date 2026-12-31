import type { D1Database } from './d1';

export type ChannelStatus = 'active' | 'needs_update' | 'paused' | 'planned';
export type ContentType = 'reel' | 'post' | 'carousel' | 'story' | 'short' | 'ad' | 'broadcast' | 'gbp_update';
export type ApprovalStatus = 'draft' | 'pending' | 'approved' | 'revision';
export type ChannelPublishState = 'uploaded' | 'pending' | 'scheduled' | 'skipped';
export type ReportType = 'campaign' | 'weekly' | 'audit' | 'activity' | 'market_radar';
export type ReportStatus = 'published' | 'action_needed' | 'completed' | 'in_progress';
export type GoogleSnapshotId = 'gbp' | 'ga4' | 'gsc';

export interface ChannelPublishEntry {
  status: ChannelPublishState;
  postUrl?: string;
  publishedAt?: string;
}

export interface MarketingChannelRow {
  id: string;
  name: string;
  platform: string;
  handle: string;
  profile_url: string;
  avatar_url: string;
  bio: string;
  caption_template: string;
  status: ChannelStatus;
  followers_count: number;
  posts_count: number;
  last_post_at: string;
  notes: string;
  sort_order: number;
  updated_at: string;
}

export interface MarketingContentRow {
  id: string;
  title: string;
  campaign_slug: string;
  content_type: ContentType;
  sku: string;
  media_url: string;
  media_type: 'image' | 'video';
  thumbnail_url: string;
  caption: string;
  hashtags: string;
  utm_url: string;
  approval_status: ApprovalStatus;
  channel_statuses_json: string;
  scheduled_at: string;
  notes: string;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface MarketingReportRow {
  id: string;
  title: string;
  report_type: ReportType;
  period_label: string;
  status: ReportStatus;
  summary: string;
  highlights_json: string;
  body_md: string;
  source_file: string;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface MarketingGoogleRow {
  id: GoogleSnapshotId;
  title: string;
  account_ref: string;
  period_label: string;
  metrics_json: string;
  notes: string;
  updated_at: string;
}

const VALID_CHANNEL_STATUS = new Set<ChannelStatus>(['active', 'needs_update', 'paused', 'planned']);
const VALID_CONTENT_TYPE = new Set<ContentType>(['reel', 'post', 'carousel', 'story', 'short', 'ad', 'broadcast', 'gbp_update']);
const VALID_APPROVAL = new Set<ApprovalStatus>(['draft', 'pending', 'approved', 'revision']);
const VALID_REPORT_TYPE = new Set<ReportType>(['campaign', 'weekly', 'audit', 'activity', 'market_radar']);
const VALID_REPORT_STATUS = new Set<ReportStatus>(['published', 'action_needed', 'completed', 'in_progress']);
const VALID_GOOGLE_IDS = new Set<GoogleSnapshotId>(['gbp', 'ga4', 'gsc']);

export function safeJsonParse<T>(raw: string | undefined | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function serializeChannel(r: MarketingChannelRow) {
  return {
    id: r.id,
    name: r.name,
    platform: r.platform,
    handle: r.handle || '',
    profileUrl: r.profile_url || '',
    avatarUrl: r.avatar_url || '',
    bio: r.bio || '',
    captionTemplate: r.caption_template || '',
    status: r.status,
    followersCount: Number(r.followers_count || 0),
    postsCount: Number(r.posts_count || 0),
    lastPostAt: r.last_post_at || '',
    notes: r.notes || '',
    sortOrder: Number(r.sort_order ?? 10),
    updatedAt: r.updated_at || '',
  };
}

export function serializeContent(r: MarketingContentRow) {
  const channelStatuses = safeJsonParse<Record<string, ChannelPublishEntry>>(r.channel_statuses_json, {});
  const entries = Object.values(channelStatuses);
  const uploadedChannelsCount = entries.filter((e) => e?.status === 'uploaded').length;
  const pendingChannelsCount = entries.filter((e) => e?.status === 'pending' || e?.status === 'scheduled').length;

  return {
    id: r.id,
    title: r.title,
    campaignSlug: r.campaign_slug || '',
    contentType: r.content_type,
    sku: r.sku || '',
    mediaUrl: r.media_url || '',
    mediaType: r.media_type === 'video' ? 'video' : 'image',
    thumbnailUrl: r.thumbnail_url || '',
    caption: r.caption || '',
    hashtags: r.hashtags || '',
    utmUrl: r.utm_url || '',
    approvalStatus: r.approval_status,
    channelStatuses,
    uploadedChannelsCount,
    pendingChannelsCount,
    isFullyUploaded: entries.length > 0 && pendingChannelsCount === 0 && uploadedChannelsCount > 0,
    scheduledAt: r.scheduled_at || '',
    notes: r.notes || '',
    createdBy: r.created_by || 'مدير التسويق',
    createdAt: r.created_at || '',
    updatedAt: r.updated_at || '',
  };
}

export function serializeReport(r: MarketingReportRow) {
  return {
    id: r.id,
    title: r.title,
    reportType: r.report_type,
    periodLabel: r.period_label || '',
    status: r.status,
    summary: r.summary || '',
    highlights: safeJsonParse<Array<{ label: string; value: string; tone?: string }>>(r.highlights_json, []),
    bodyMd: r.body_md || '',
    sourceFile: r.source_file || '',
    createdBy: r.created_by || 'مدير التسويق',
    createdAt: r.created_at || '',
    updatedAt: r.updated_at || '',
  };
}

export function serializeGoogleSnapshot(r: MarketingGoogleRow) {
  return {
    id: r.id,
    title: r.title,
    accountRef: r.account_ref || '',
    periodLabel: r.period_label || '',
    metrics: safeJsonParse<Record<string, unknown>>(r.metrics_json, {}),
    notes: r.notes || '',
    updatedAt: r.updated_at || '',
  };
}

export async function upsertChannel(db: D1Database, input: Record<string, unknown>) {
  const id = String(input.id || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '');
  const name = String(input.name || '').trim();
  if (!id || !name) throw new Error('معرّف القناة واسمها مطلوبان.');

  const platform = String(input.platform || id).trim();
  const status = VALID_CHANNEL_STATUS.has(input.status as ChannelStatus)
    ? (input.status as ChannelStatus)
    : 'active';

  await db
    .prepare(
      `INSERT INTO marketing_channels (
        id, name, platform, handle, profile_url, avatar_url, bio, caption_template,
        status, followers_count, posts_count, last_post_at, notes, sort_order, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        platform = excluded.platform,
        handle = excluded.handle,
        profile_url = excluded.profile_url,
        avatar_url = excluded.avatar_url,
        bio = excluded.bio,
        caption_template = excluded.caption_template,
        status = excluded.status,
        followers_count = excluded.followers_count,
        posts_count = excluded.posts_count,
        last_post_at = excluded.last_post_at,
        notes = excluded.notes,
        sort_order = excluded.sort_order,
        updated_at = datetime('now')`
    )
    .bind(
      id,
      name,
      platform,
      String(input.handle || '').trim(),
      String(input.profileUrl ?? input.profile_url ?? '').trim(),
      String(input.avatarUrl ?? input.avatar_url ?? '').trim(),
      String(input.bio || '').trim(),
      String(input.captionTemplate ?? input.caption_template ?? '').trim(),
      status,
      Math.max(0, Math.round(Number(input.followersCount ?? input.followers_count ?? 0) || 0)),
      Math.max(0, Math.round(Number(input.postsCount ?? input.posts_count ?? 0) || 0)),
      String(input.lastPostAt ?? input.last_post_at ?? '').trim(),
      String(input.notes || '').trim(),
      Number(input.sortOrder ?? input.sort_order ?? 10) || 10
    )
    .run();

  const row = await db.prepare('SELECT * FROM marketing_channels WHERE id = ?').bind(id).first<MarketingChannelRow>();
  return row ? serializeChannel(row) : null;
}

export async function upsertContent(db: D1Database, input: Record<string, unknown>) {
  const title = String(input.title || '').trim();
  if (!title) throw new Error('عنوان المادة الإعلانية مطلوب.');

  const id =
    String(input.id || '')
      .trim()
      .replace(/[^a-zA-Z0-9_-]/g, '') || `MC-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

  const contentType = VALID_CONTENT_TYPE.has((input.contentType ?? input.content_type) as ContentType)
    ? ((input.contentType ?? input.content_type) as ContentType)
    : 'reel';
  const approvalStatus = VALID_APPROVAL.has((input.approvalStatus ?? input.approval_status) as ApprovalStatus)
    ? ((input.approvalStatus ?? input.approval_status) as ApprovalStatus)
    : 'pending';
  const mediaUrl = String(input.mediaUrl ?? input.media_url ?? '').trim();
  const explicitMediaType = String(input.mediaType ?? input.media_type ?? '').toLowerCase();
  const mediaType =
    explicitMediaType === 'video' || /\.(mp4|webm|mov)(\?|$)/i.test(mediaUrl) ? 'video' : 'image';

  const rawChannels = input.channelStatuses ?? input.channel_statuses ?? {};
  const channelStatusesJson =
    typeof rawChannels === 'string' ? rawChannels : JSON.stringify(rawChannels || {});

  await db
    .prepare(
      `INSERT INTO marketing_content (
        id, title, campaign_slug, content_type, sku, media_url, media_type, thumbnail_url,
        caption, hashtags, utm_url, approval_status, channel_statuses_json, scheduled_at,
        notes, created_by, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
      ON CONFLICT(id) DO UPDATE SET
        title = excluded.title,
        campaign_slug = excluded.campaign_slug,
        content_type = excluded.content_type,
        sku = excluded.sku,
        media_url = excluded.media_url,
        media_type = excluded.media_type,
        thumbnail_url = excluded.thumbnail_url,
        caption = excluded.caption,
        hashtags = excluded.hashtags,
        utm_url = excluded.utm_url,
        approval_status = excluded.approval_status,
        channel_statuses_json = excluded.channel_statuses_json,
        scheduled_at = excluded.scheduled_at,
        notes = excluded.notes,
        updated_at = datetime('now')`
    )
    .bind(
      id,
      title,
      String(input.campaignSlug ?? input.campaign_slug ?? '').trim(),
      contentType,
      String(input.sku || '').trim(),
      mediaUrl,
      mediaType,
      String(input.thumbnailUrl ?? input.thumbnail_url ?? '').trim(),
      String(input.caption || '').trim(),
      String(input.hashtags || '').trim(),
      String(input.utmUrl ?? input.utm_url ?? '').trim(),
      approvalStatus,
      channelStatusesJson,
      String(input.scheduledAt ?? input.scheduled_at ?? '').trim(),
      String(input.notes || '').trim(),
      String(input.createdBy ?? input.created_by ?? 'مدير التسويق').trim()
    )
    .run();

  const row = await db.prepare('SELECT * FROM marketing_content WHERE id = ?').bind(id).first<MarketingContentRow>();
  return row ? serializeContent(row) : null;
}

export async function upsertReport(db: D1Database, input: Record<string, unknown>) {
  const title = String(input.title || '').trim();
  if (!title) throw new Error('عنوان التقرير أو النشاط مطلوب.');

  const id =
    String(input.id || '')
      .trim()
      .replace(/[^a-zA-Z0-9_-]/g, '') || `MR-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

  const reportType = VALID_REPORT_TYPE.has((input.reportType ?? input.report_type) as ReportType)
    ? ((input.reportType ?? input.report_type) as ReportType)
    : 'campaign';
  const status = VALID_REPORT_STATUS.has(input.status as ReportStatus)
    ? (input.status as ReportStatus)
    : 'published';

  const rawHighlights = input.highlights ?? input.highlights_json ?? [];
  const highlightsJson =
    typeof rawHighlights === 'string' ? rawHighlights : JSON.stringify(Array.isArray(rawHighlights) ? rawHighlights : []);

  await db
    .prepare(
      `INSERT INTO marketing_reports (
        id, title, report_type, period_label, status, summary, highlights_json, body_md,
        source_file, created_by, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
      ON CONFLICT(id) DO UPDATE SET
        title = excluded.title,
        report_type = excluded.report_type,
        period_label = excluded.period_label,
        status = excluded.status,
        summary = excluded.summary,
        highlights_json = excluded.highlights_json,
        body_md = excluded.body_md,
        source_file = excluded.source_file,
        updated_at = datetime('now')`
    )
    .bind(
      id,
      title,
      reportType,
      String(input.periodLabel ?? input.period_label ?? '').trim(),
      status,
      String(input.summary || '').trim(),
      highlightsJson,
      String(input.bodyMd ?? input.body_md ?? '').trim(),
      String(input.sourceFile ?? input.source_file ?? '').trim(),
      String(input.createdBy ?? input.created_by ?? 'مدير التسويق').trim()
    )
    .run();

  const row = await db.prepare('SELECT * FROM marketing_reports WHERE id = ?').bind(id).first<MarketingReportRow>();
  return row ? serializeReport(row) : null;
}

export async function upsertGoogleSnapshot(db: D1Database, input: Record<string, unknown>) {
  const id = String(input.id || '').trim().toLowerCase() as GoogleSnapshotId;
  if (!VALID_GOOGLE_IDS.has(id)) {
    throw new Error('معرّف قوقل يجب أن يكون gbp أو ga4 أو gsc.');
  }

  const defaultTitles: Record<GoogleSnapshotId, string> = {
    gbp: 'ملف قوقل للأعمال (Google Business Profile)',
    ga4: 'إحصائيات قوقل (Google Analytics 4)',
    gsc: 'بحث قوقل (Google Search Console)',
  };

  const rawMetrics = input.metrics ?? input.metrics_json ?? {};
  const metricsJson = typeof rawMetrics === 'string' ? rawMetrics : JSON.stringify(rawMetrics || {});

  await db
    .prepare(
      `INSERT INTO marketing_google_snapshots (
        id, title, account_ref, period_label, metrics_json, notes, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, datetime('now'))
      ON CONFLICT(id) DO UPDATE SET
        title = excluded.title,
        account_ref = excluded.account_ref,
        period_label = excluded.period_label,
        metrics_json = excluded.metrics_json,
        notes = excluded.notes,
        updated_at = datetime('now')`
    )
    .bind(
      id,
      String(input.title || defaultTitles[id]).trim(),
      String(input.accountRef ?? input.account_ref ?? '').trim(),
      String(input.periodLabel ?? input.period_label ?? '').trim(),
      metricsJson,
      String(input.notes || '').trim()
    )
    .run();

  const row = await db
    .prepare('SELECT * FROM marketing_google_snapshots WHERE id = ?')
    .bind(id)
    .first<MarketingGoogleRow>();
  return row ? serializeGoogleSnapshot(row) : null;
}
