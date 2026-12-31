export interface AdminStatus {
  ok: boolean;
  dbBound: boolean;
  initialized: boolean;
  accessEmail: string | null;
  protectedByAccess?: boolean;
  hasAdminSecret: boolean;
  counts: {
    totalProducts: number;
    publishedCount: number;
    unpublishedCount: number;
    catalog1Count: number;
    catalog2Count: number;
    pricedCount: number;
    nonPrintableCount: number;
    couponExcludedCount: number;
    totalCoupons: number;
    activeCoupons: number;
    totalPromotions?: number;
    activePromotions?: number;
    totalReps?: number;
    activeReps?: number;
  };
}

export interface AdminProduct {
  id: string;
  catalog_group: number;
  name: string;
  name_en: string;
  category: string;
  category_en: string;
  description: string;
  description_en: string;
  base_price: number | null;
  printable: boolean;
  coupon_excluded: boolean;
  main_image: string;
  additional_images: string[];
  options?: Record<string, string[]>;
  option_prices?: Record<string, number>;
  model_3d: string;
  active: boolean;
  sort_order: number;
  updated_at?: string;
}

export interface AdminCoupon {
  code: string;
  type: 'percent' | 'fixed';
  value: number;
  scope: 'all' | 'selected';
  minOrder: number | null;
  maxDiscount: number | null;
  includedProducts: string[];
  includedCategories: string[];
  excludedProducts: string[];
  expiresAt: string;
  active: boolean;
  label: string;
  note: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface AdminPromotion {
  id: string;
  name: string;
  badgeText: string;
  type: 'percent' | 'fixed';
  value: number;
  maxDiscount: number | null;
  scope: 'all' | 'selected';
  includedProducts: string[];
  includedCategories: string[];
  excludedProducts: string[];
  startsAt: string;
  endsAt: string;
  active: boolean;
  priority: number;
  stackableWithCoupon: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface AdminRep {
  slug: string;
  name: string;
  phone: string;
  active: boolean;
  showInQr: boolean;
  qrName: string;
  qrRole: string;
  qrOrder: number;
  notes: string;
  mobilePin?: string;
  dailyTarget?: number;
  createdAt?: string;
  updatedAt?: string;
}

export type VisitStage =
  | 'assigned'
  | 'first_visit'
  | 'interested'
  | 'samples'
  | 'quoted'
  | 'ordered'
  | 'declined';

export interface AdminRepVisit {
  id: string;
  source: string;
  visitedAt: string;
  rawTimestamp?: string;
  repSlug: string;
  repName: string;
  shopName: string;
  contactName: string;
  district: string;
  rawDistrict?: string;
  phone: string;
  notes: string;
  stage: VisitStage;
  requestedProduct: string;
  orderValue: number | null;
  nextFollowupAt: string;
  lat: number | null;
  lng: number | null;
  meachatStatus: string;
  meachatLabel: string;
  meachatSyncedAt?: string;
  assignedBy?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface RepScorecardItem {
  repSlug: string;
  repName: string;
  meachatLabel: string;
  totalVisits: number;
  activeDays: number;
  dailyAvg: number;
  withPhone: number;
  phoneRate: number;
  samplesCount: number;
  quotedCount: number;
  quoteRate: number;
  orderedCount: number;
  closeRate: number;
  declinedCount: number;
  assignedCount: number;
  totalOrderValue: number;
  score: number;
}

export interface DistrictHeatmapItem {
  district: string;
  totalVisits: number;
  withPhone: number;
  phoneRate: number;
  orderedCount: number;
  reps: string[];
}

export interface DuplicateShopAlert {
  shopName: string;
  district: string;
  count: number;
  reps: string[];
  latestVisit: string;
  ids: string[];
}

export interface RepVisitsSummary {
  totalVisits: number;
  assignedTasks: number;
  withPhone: number;
  phoneRate: number;
  quotedOrSamples: number;
  orderedCount: number;
  closeRate: number;
  totalOrderValue: number;
  dueFollowups: number;
  duplicateShopsCount: number;
  syncedMeachatCount?: number;
  unsyncedMeachatCount?: number;
}

export interface RepVisitsResponse {
  ok: boolean;
  period: string;
  totalInPeriod: number;
  filteredCount: number;
  summary: RepVisitsSummary;
  scorecard: RepScorecardItem[];
  districtHeatmap: DistrictHeatmapItem[];
  duplicates: DuplicateShopAlert[];
  districts: string[];
  reps: {
    slug: string;
    name: string;
    phone: string;
    active: boolean;
    hasCustomPin: boolean;
    dailyTarget: number;
  }[];
  hasMeachatToken: boolean;
  items: AdminRepVisit[];
}

export type MarketingChannelStatus = 'active' | 'needs_update' | 'paused' | 'planned';
export type MarketingContentType =
  | 'reel'
  | 'post'
  | 'carousel'
  | 'story'
  | 'short'
  | 'ad'
  | 'broadcast'
  | 'gbp_update';
export type MarketingApprovalStatus = 'draft' | 'pending' | 'approved' | 'revision';
export type ChannelPublishState = 'uploaded' | 'pending' | 'scheduled' | 'skipped';
export type MarketingReportType = 'campaign' | 'weekly' | 'audit' | 'activity' | 'market_radar';
export type MarketingReportStatus = 'published' | 'action_needed' | 'completed' | 'in_progress';

export interface ChannelPublishEntry {
  status: ChannelPublishState;
  postUrl?: string;
  publishedAt?: string;
}

export interface MarketingChannel {
  id: string;
  name: string;
  platform: string;
  handle: string;
  profileUrl: string;
  avatarUrl: string;
  bio: string;
  captionTemplate: string;
  status: MarketingChannelStatus;
  followersCount: number;
  postsCount: number;
  lastPostAt: string;
  notes: string;
  sortOrder: number;
  updatedAt: string;
}

export interface MarketingContentItem {
  id: string;
  title: string;
  campaignSlug: string;
  contentType: MarketingContentType;
  sku: string;
  mediaUrl: string;
  mediaType: 'image' | 'video';
  thumbnailUrl: string;
  caption: string;
  hashtags: string;
  utmUrl: string;
  approvalStatus: MarketingApprovalStatus;
  channelStatuses: Record<string, ChannelPublishEntry>;
  uploadedChannelsCount: number;
  pendingChannelsCount: number;
  isFullyUploaded: boolean;
  scheduledAt: string;
  notes: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface MarketingReportItem {
  id: string;
  title: string;
  reportType: MarketingReportType;
  periodLabel: string;
  status: MarketingReportStatus;
  summary: string;
  highlights: Array<{ label: string; value: string; tone?: string }>;
  bodyMd: string;
  sourceFile: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface MarketingGoogleSnapshot {
  id: 'gbp' | 'ga4' | 'gsc';
  title: string;
  accountRef: string;
  periodLabel: string;
  metrics: Record<string, unknown>;
  notes: string;
  updatedAt: string;
}

export interface MarketingHubResponse {
  ok: boolean;
  summary: {
    channelsCount: number;
    activeChannelsCount: number;
    totalFollowers: number;
    contentTotal: number;
    contentFullyUploaded: number;
    contentHasPending: number;
    totalChannelPostsUploaded: number;
    totalChannelPostsPending: number;
    awaitingApprovalCount: number;
    reportsCount: number;
    actionReportsCount: number;
  };
  channels: MarketingChannel[];
  content: MarketingContentItem[];
  reports: MarketingReportItem[];
  google: {
    gbp: MarketingGoogleSnapshot | null;
    ga4: MarketingGoogleSnapshot | null;
    gsc: MarketingGoogleSnapshot | null;
  };
}

export interface MeachatInboxMessage {
  id: number;
  sender: 'user' | 'bot' | 'agent';
  agentName: string;
  type: 'text' | 'image' | 'video' | 'audio' | 'document' | 'interactive' | 'other';
  text: string;
  mediaUrl: string;
  time: string;
  timeRiyadh: string;
}

export interface MeachatReceiverAccount {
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

export interface MeachatInboxItem {
  subscriberId: number;
  subscriberKey: string;
  phone: string;
  name: string;
  unseenCount: number;
  lastMessageTime: string;
  lastMessageTimeRiyadh: string;
  isToday: boolean;
  isInternal?: boolean;
  internalRole?: 'rep' | 'management' | 'company' | '';
  internalLabel?: string;
  labels: string[];
  botEnabled: boolean;
  aiEnabled: boolean;
  assignedAgentId: string;
  awaitingReply: boolean | null;
  receiverPhoneNumberId: string;
  receiverDisplayPhone: string;
  receiverDigits: string;
  receiverBusinessName: string;
  receiverRepSlug: string;
  receiverRepName: string;
  receiverOwnerName: string;
  receiverIsRepMatched: boolean;
  lastMessage: {
    sender: 'user' | 'bot' | 'agent';
    type: MeachatInboxMessage['type'];
    text: string;
    mediaUrl: string;
    timeRiyadh: string;
  } | null;
  meachatUrl: string;
  whatsappUrl: string;
}

export interface MeachatInboxResponse {
  ok: boolean;
  configured?: boolean;
  syncedAt?: string;
  message?: string;
  receivers?: MeachatReceiverAccount[];
  summary?: {
    scannedCount: number;
    accountsCount?: number;
    unreadChats: number;
    internalChatsCount?: number;
    totalUnseenMessages: number;
    awaitingReplyCount: number;
    activeTodayUnread: number;
    previewedCount: number;
  };
  items?: MeachatInboxItem[];
}

export interface MeachatThreadResponse {
  ok: boolean;
  phone: string;
  messages: MeachatInboxMessage[];
}

export interface R2MediaItem {
  key: string;
  filename: string;
  folder: string;
  size: number;
  uploaded: string;
  contentType: string;
  url: string;
  proxyUrl: string;
}

export async function uploadFilesToR2(
  files: FileList | File[],
  folder = 'silvsquaresa'
): Promise<R2MediaItem[]> {
  const form = new FormData();
  form.append('folder', folder);
  for (const f of Array.from(files)) {
    form.append('files', f);
  }

  const headers: Record<string, string> = {};
  const key = getStoredAdminKey();
  if (key) headers['X-Admin-Key'] = key;

  const res = await fetch('/api/admin/media', {
    method: 'POST',
    headers,
    body: form,
  });
  const ct = res.headers.get('content-type') || '';
  if (!ct.includes('application/json')) {
    throw new Error('خدمة مكتبة الصور غير نشطة في هذه البيئة.');
  }
  const data = (await res.json()) as { ok?: boolean; uploaded?: R2MediaItem[]; message?: string };
  if (!res.ok || !data.ok) {
    throw new Error(data.message || `HTTP ${res.status}`);
  }
  return data.uploaded || [];
}

const ADMIN_KEY_STORAGE = 'ss_admin_key_v1';

export function getStoredAdminKey(): string {
  if (typeof window === 'undefined') return '';
  try {
    return sessionStorage.getItem(ADMIN_KEY_STORAGE) || '';
  } catch {
    return '';
  }
}

export function setStoredAdminKey(key: string): void {
  if (typeof window === 'undefined') return;
  try {
    if (key.trim()) sessionStorage.setItem(ADMIN_KEY_STORAGE, key.trim());
    else sessionStorage.removeItem(ADMIN_KEY_STORAGE);
  } catch {
    // ignore
  }
}

export async function adminFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const key = getStoredAdminKey();
  const headers: Record<string, string> = {
    ...(init?.headers as Record<string, string> | undefined),
  };
  if (init?.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  if (key) {
    headers['X-Admin-Key'] = key;
  }

  let res: Response;
  try {
    res = await fetch(url, { ...init, headers, credentials: 'same-origin' });
  } catch {
    const err = new Error('انتهت جلسة Cloudflare Access أو مسار /api/admin في تطبيق Access منفصل عن /admin.') as Error & {
      code?: string;
      status?: number;
    };
    err.code = 'ACCESS_SESSION_REQUIRED';
    throw err;
  }

  const ct = res.headers.get('content-type') || '';
  if (res.redirected || res.url.includes('cloudflareaccess.com') || !ct.includes('application/json')) {
    const err = new Error('جلسة Cloudflare Access غير مفعّلة على /api/admin — ادمج /admin و /api/admin في نفس تطبيق Access.') as Error & {
      code?: string;
      status?: number;
    };
    err.code = 'ACCESS_SESSION_REQUIRED';
    throw err;
  }
  const data = (await res.json()) as T & { ok?: boolean; error?: string; message?: string };
  if (!res.ok) {
    const err = new Error(data.message || `HTTP ${res.status}`) as Error & { code?: string; status?: number };
    err.code = data.error;
    err.status = res.status;
    throw err;
  }
  return data;
}

interface StaticCatalogJsonItem {
  id: string;
  name: string;
  category?: string;
  description?: string;
  main_image?: string;
  additional_images?: string[];
  price?: number;
  printable?: boolean;
  coupon_excluded?: boolean;
  model_3d?: string;
}

/**
 * Fetches the built-in static catalog JSON endpoints and imports all 1,356 products
 * into Cloudflare D1 in clean chunks with live progress reporting.
 */
export async function seedCatalogsIntoD1(
  onProgress?: (done: number, total: number) => void,
  overwriteExisting = false
): Promise<{ imported: number }> {
  const [r1, r2] = await Promise.all([fetch('/data/catalog1.json'), fetch('/data/catalog2.json')]);
  const j1 = r1.ok ? ((await r1.json()) as { ar?: StaticCatalogJsonItem[]; en?: StaticCatalogJsonItem[] }) : { ar: [], en: [] };
  const j2 = r2.ok ? ((await r2.json()) as { ar?: StaticCatalogJsonItem[]; en?: StaticCatalogJsonItem[] }) : { ar: [], en: [] };

  const enMap = new Map<string, StaticCatalogJsonItem>();
  for (const item of [...(j1.en || []), ...(j2.en || [])]) {
    if (item?.id) enMap.set(item.id, item);
  }

  const seen = new Set<string>();
  const combined: Record<string, unknown>[] = [];

  const pushGroup = (items: StaticCatalogJsonItem[], group: number) => {
    items.forEach((p, idx) => {
      if (!p?.id || seen.has(p.id)) return;
      seen.add(p.id);
      const en = enMap.get(p.id);
      combined.push({
        id: p.id,
        catalog_group: group,
        name: p.name,
        name_en: en?.name || '',
        category: p.category || '',
        category_en: en?.category || '',
        description: p.description || '',
        description_en: en?.description || '',
        base_price: typeof p.price === 'number' && p.price > 0 ? p.price : null,
        printable: p.printable !== false,
        coupon_excluded: Boolean(p.coupon_excluded),
        main_image: p.main_image || '',
        additional_images: p.additional_images || [],
        model_3d: p.model_3d || '',
        sort_order: idx + 1,
      });
    });
  };

  pushGroup(j1.ar || [], 1);
  pushGroup(j2.ar || [], 2);

  const CHUNK_SIZE = 150;
  let imported = 0;
  onProgress?.(0, combined.length);

  for (let i = 0; i < combined.length; i += CHUNK_SIZE) {
    const chunk = combined.slice(i, i + CHUNK_SIZE);
    await adminFetch('/api/admin/bootstrap', {
      method: 'POST',
      body: JSON.stringify({ products: chunk, overwriteExisting }),
    });
    imported += chunk.length;
    onProgress?.(imported, combined.length);
  }

  return { imported };
}
