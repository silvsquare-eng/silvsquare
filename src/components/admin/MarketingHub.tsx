import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Bot,
  Check,
  CheckCheck,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  FileText,
  Film,
  Globe,
  Image as ImageIcon,
  LayoutGrid,
  Link2,
  Loader2,
  MapPin,
  MessageCircle,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Send,
  Share2,
  Sparkles,
  Star,
  Table2,
  Trash2,
  TrendingUp,
  Upload,
  Users,
} from 'lucide-react';
import {
  StripeBadge,
  StripeDrawer,
  StripeMetricCard,
  StripeModal,
  StripePageHeader,
} from './AdminPrimitives';
import {
  adminFetch,
  uploadFilesToR2,
  type ChannelPublishEntry,
  type ChannelPublishState,
  type MarketingApprovalStatus,
  type MarketingChannel,
  type MarketingChannelStatus,
  type MarketingContentItem,
  type MarketingContentType,
  type MarketingGoogleSnapshot,
  type MarketingHubResponse,
  type MarketingReportItem,
  type MarketingReportStatus,
  type MarketingReportType,
  type MeachatInboxItem,
  type MeachatInboxMessage,
  type MeachatInboxResponse,
  type MeachatThreadResponse,
} from './AdminApi';

type SubTab = 'reports' | 'studio' | 'channels' | 'google' | 'inbox';

const CONTENT_TYPE_LABELS: Record<MarketingContentType, string> = {
  reel: 'ريلز / فيديو',
  post: 'بوست صورة',
  carousel: 'كاروسيل',
  story: 'ستوري',
  short: 'يوتيوب Shorts',
  ad: 'إعلان مدفوع',
  broadcast: 'بث واتساب',
  gbp_update: 'تحديث قوقل أعمال',
};

const APPROVAL_META: Record<
  MarketingApprovalStatus,
  { label: string; tone: 'neutral' | 'warning' | 'success' | 'danger' }
> = {
  draft: { label: 'مسودة', tone: 'neutral' },
  pending: { label: 'بانتظار اعتمادك', tone: 'warning' },
  approved: { label: 'معتمد ✅', tone: 'success' },
  revision: { label: 'يحتاج تعديل', tone: 'danger' },
};

const CHANNEL_STATUS_META: Record<
  MarketingChannelStatus,
  { label: string; tone: 'success' | 'warning' | 'neutral' | 'accent' }
> = {
  active: { label: 'نشط', tone: 'success' },
  needs_update: { label: 'يحتاج تحديث', tone: 'warning' },
  paused: { label: 'متوقف مؤقتاً', tone: 'neutral' },
  planned: { label: 'مخطط له', tone: 'accent' },
};

const REPORT_TYPE_LABELS: Record<MarketingReportType, string> = {
  campaign: 'تقرير حملات',
  weekly: 'تقرير أسبوعي',
  audit: 'تدقيق شامل',
  activity: 'نشاط عمل',
  market_radar: 'رادار السوق',
};

const REPORT_STATUS_META: Record<
  MarketingReportStatus,
  { label: string; tone: 'success' | 'warning' | 'neutral' | 'accent' }
> = {
  published: { label: 'منشور', tone: 'neutral' },
  action_needed: { label: 'يتطلب قرارك', tone: 'warning' },
  completed: { label: 'مكتمل ✅', tone: 'success' },
  in_progress: { label: 'قيد التنفيذ', tone: 'accent' },
};

const DEFAULT_CHANNEL_LIST = [
  { id: 'instagram', name: 'إنستغرام' },
  { id: 'tiktok', name: 'تيك توك' },
  { id: 'youtube', name: 'يوتيوب Shorts' },
  { id: 'facebook', name: 'فيسبوك' },
  { id: 'x', name: 'إكس (تويتر)' },
  { id: 'gbp', name: 'قوقل للأعمال' },
  { id: 'whatsapp', name: 'واتساب / ميشات' },
];

export function MarketingHub({
  onToast,
}: {
  onToast: (tone: 'success' | 'error', text: string) => void;
}) {
  const [subTab, setSubTab] = useState<SubTab>('studio');
  const [data, setData] = useState<MarketingHubResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState('');

  // MeaChat Unread Inbox state
  const [inbox, setInbox] = useState<MeachatInboxResponse | null>(null);
  const [inboxLoading, setInboxLoading] = useState(false);
  const [inboxFilter, setInboxFilter] = useState<'all' | 'awaiting' | 'today' | 'internal'>('all');
  const [inboxReceiverFilter, setInboxReceiverFilter] = useState<string>('all');
  const [inboxViewMode, setInboxViewMode] = useState<'cards' | 'table'>('cards');
  const [inboxSortBy, setInboxSortBy] = useState<'newest' | 'awaiting' | 'unseen'>('newest');
  const [inboxSearch, setInboxSearch] = useState('');
  const [activeChat, setActiveChat] = useState<MeachatInboxItem | null>(null);
  const [chatMessages, setChatMessages] = useState<MeachatInboxMessage[]>([]);
  const [chatLoading, setChatLoading] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [replySending, setReplySending] = useState(false);
  const [markingKey, setMarkingKey] = useState('');

  // Inbox CSV Import Modal
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importReceiverId, setImportReceiverId] = useState('');
  const [importLabels, setImportLabels] = useState('');
  const [importCsvText, setImportCsvText] = useState('');
  const [importRunning, setImportRunning] = useState(false);
  const [importSummary, setImportSummary] = useState('');

  // Studio filters
  const [studioUploadFilter, setStudioUploadFilter] = useState<'all' | 'pending' | 'uploaded' | 'approval'>('all');
  const [studioChannelFilter, setStudioChannelFilter] = useState('all');
  const [studioSearch, setStudioSearch] = useState('');

  // Report filters & reader modal
  const [reportTypeFilter, setReportTypeFilter] = useState<'all' | MarketingReportType>('all');
  const [readingReport, setReadingReport] = useState<MarketingReportItem | null>(null);

  // Studio Add/Edit Modal
  const [contentModalOpen, setContentModalOpen] = useState(false);
  const [editingContentId, setEditingContentId] = useState<string>('');
  const [cTitle, setCTitle] = useState('');
  const [cCampaign, setCCampaign] = useState('');
  const [cType, setCType] = useState<MarketingContentType>('reel');
  const [cSku, setCSku] = useState('');
  const [cMediaUrl, setCMediaUrl] = useState('');
  const [cMediaType, setCMediaType] = useState<'image' | 'video'>('image');
  const [cCaption, setCCaption] = useState('');
  const [cHashtags, setCHashtags] = useState('');
  const [cUtmUrl, setCUtmUrl] = useState('');
  const [cApproval, setCApproval] = useState<MarketingApprovalStatus>('pending');
  const [cScheduled, setCScheduled] = useState('');
  const [cNotes, setCNotes] = useState('');
  const [cChannels, setCChannels] = useState<Record<string, ChannelPublishEntry>>({});
  const [cUploading, setCUploading] = useState(false);
  const [cSaving, setCSaving] = useState(false);

  // Channel Edit Drawer
  const [channelDrawerOpen, setChannelDrawerOpen] = useState(false);
  const [chIsNew, setChIsNew] = useState(false);
  const [chId, setChId] = useState('');
  const [chName, setChName] = useState('');
  const [chPlatform, setChPlatform] = useState('');
  const [chHandle, setChHandle] = useState('');
  const [chUrl, setChUrl] = useState('');
  const [chAvatar, setChAvatar] = useState('');
  const [chBio, setChBio] = useState('');
  const [chCaptionTemplate, setChCaptionTemplate] = useState('');
  const [chStatus, setChStatus] = useState<MarketingChannelStatus>('active');
  const [chFollowers, setChFollowers] = useState('0');
  const [chPosts, setChPosts] = useState('0');
  const [chLastPost, setChLastPost] = useState('');
  const [chNotes, setChNotes] = useState('');
  const [chSort, setChSort] = useState('10');
  const [chUploadingAvatar, setChUploadingAvatar] = useState(false);
  const [chSaving, setChSaving] = useState(false);

  // Report Add/Edit Modal
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [rId, setRId] = useState('');
  const [rTitle, setRTitle] = useState('');
  const [rType, setRType] = useState<MarketingReportType>('activity');
  const [rPeriod, setRPeriod] = useState('');
  const [rStatus, setRStatus] = useState<MarketingReportStatus>('published');
  const [rSummary, setRSummary] = useState('');
  const [rBody, setRBody] = useState('');
  const [rSaving, setRSaving] = useState(false);

  // Google Snapshot Edit Modal
  const [googleEditTarget, setGoogleEditTarget] = useState<MarketingGoogleSnapshot | null>(null);
  const [gAccountRef, setGAccountRef] = useState('');
  const [gPeriod, setGPeriod] = useState('');
  const [gMetricsJson, setGMetricsJson] = useState('{}');
  const [gNotes, setGNotes] = useState('');
  const [gSaving, setGSaving] = useState(false);

  const loadInbox = useCallback(async () => {
    setInboxLoading(true);
    try {
      const res = await adminFetch<MeachatInboxResponse>('/api/admin/meachat-inbox?limit=100&preview=16');
      setInbox(res);
    } catch (err) {
      setInbox({
        ok: false,
        configured: true,
        message: err instanceof Error ? err.message : 'تعذّر جلب المحادثات من ميشات.',
      });
    } finally {
      setInboxLoading(false);
    }
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminFetch<MarketingHubResponse>('/api/admin/marketing');
      setData(res);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'تعذّر تحميل بيانات مدير التسويق.');
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    void loadData();
    void loadInbox();
  }, [loadData, loadInbox]);

  const openChatPreview = async (item: MeachatInboxItem) => {
    setActiveChat(item);
    setChatMessages([]);
    setReplyText('');
    setChatLoading(true);
    try {
      const res = await adminFetch<MeachatThreadResponse>(
        `/api/admin/meachat-inbox?phone=${encodeURIComponent(item.phone)}&phone_number_id=${encodeURIComponent(item.receiverPhoneNumberId)}&limit=20`
      );
      setChatMessages(res.messages || []);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'تعذّر تحميل رسائل المحادثة.');
    } finally {
      setChatLoading(false);
    }
  };

  const handleMarkResolved = async (item: MeachatInboxItem) => {
    setMarkingKey(item.subscriberKey);
    try {
      const res = await adminFetch<{ ok: boolean; message?: string }>('/api/admin/meachat-inbox', {
        method: 'POST',
        body: JSON.stringify({
          action: 'mark_resolved',
          phone: item.phone,
          phoneNumberId: item.receiverPhoneNumberId,
        }),
      });
      onToast('success', res.message || 'تم تحديد المحادثة كمحلولة ✅');
      setInbox((prev) => {
        if (!prev?.items) return prev;
        const nextItems = prev.items.filter((i) => i.subscriberKey !== item.subscriberKey);
        const nextCustomerItems = nextItems.filter((i) => !i.isInternal);
        const nextInternalItems = nextItems.filter((i) => i.isInternal);
        return {
          ...prev,
          items: nextItems,
          receivers: prev.receivers?.map((rec) =>
            rec.phoneNumberId === item.receiverPhoneNumberId
              ? {
                  ...rec,
                  unreadChats: nextCustomerItems.filter((i) => i.receiverPhoneNumberId === rec.phoneNumberId).length,
                  awaitingReplyCount: nextCustomerItems.filter(
                    (i) => i.receiverPhoneNumberId === rec.phoneNumberId && i.awaitingReply === true
                  ).length,
                }
              : rec
          ),
          summary: prev.summary
            ? {
                ...prev.summary,
                unreadChats: nextCustomerItems.length,
                internalChatsCount: nextInternalItems.length,
                awaitingReplyCount: nextCustomerItems.filter((i) => i.awaitingReply === true).length,
                activeTodayUnread: nextCustomerItems.filter((i) => i.isToday).length,
              }
            : prev.summary,
        };
      });
      if (activeChat?.subscriberKey === item.subscriberKey) setActiveChat(null);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'تعذّر تحديث حالة المحادثة.');
    } finally {
      setMarkingKey('');
    }
  };

  const handleSendQuickReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeChat || !replyText.trim()) return;
    setReplySending(true);
    try {
      const textToSend = replyText.trim();
      const res = await adminFetch<{ ok: boolean; message?: string }>('/api/admin/meachat-inbox', {
        method: 'POST',
        body: JSON.stringify({
          action: 'reply',
          phone: activeChat.phone,
          phoneNumberId: activeChat.receiverPhoneNumberId,
          message: textToSend,
        }),
      });
      onToast('success', res.message || 'تم إرسال الرد عبر واتساب ميشات ✅');
      setReplyText('');
      setChatMessages((prev) => [
        ...prev,
        {
          id: Date.now(),
          sender: 'agent',
          agentName: activeChat.receiverOwnerName || 'الإدارة',
          type: 'text',
          text: textToSend,
          mediaUrl: '',
          time: new Date().toISOString(),
          timeRiyadh: new Date(Date.now() + 3 * 3600 * 1000).toISOString().replace('T', ' ').slice(0, 16),
        },
      ]);
      setInbox((prev) => {
        if (!prev?.items) return prev;
        const nextItems = prev.items.map((it) =>
          it.subscriberKey === activeChat.subscriberKey
            ? {
                ...it,
                awaitingReply: false,
                lastMessage: {
                  sender: 'agent' as const,
                  type: 'text' as const,
                  text: textToSend,
                  mediaUrl: '',
                  timeRiyadh: new Date(Date.now() + 3 * 3600 * 1000).toISOString().replace('T', ' ').slice(0, 16),
                },
              }
            : it
        );
        return {
          ...prev,
          items: nextItems,
          summary: prev.summary
            ? { ...prev.summary, awaitingReplyCount: nextItems.filter((i) => !i.isInternal && i.awaitingReply === true).length }
            : prev.summary,
        };
      });
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'تعذّر إرسال الرد.');
    } finally {
      setReplySending(false);
    }
  };

  const channels = useMemo(() => data?.channels || [], [data]);
  const channelNameMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const d of DEFAULT_CHANNEL_LIST) m.set(d.id, d.name);
    for (const c of channels) m.set(c.id, c.name);
    return m;
  }, [channels]);

  const handleCopy = async (text: string, key: string, label = 'النص') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      setTimeout(() => setCopiedId(''), 1800);
      onToast('success', `تم نسخ ${label} بنجاح.`);
    } catch {
      onToast('error', 'تعذّر النسخ.');
    }
  };

  // --- Studio Actions ---
  const openContentModal = (item?: MarketingContentItem) => {
    if (item) {
      setEditingContentId(item.id);
      setCTitle(item.title);
      setCCampaign(item.campaignSlug);
      setCType(item.contentType);
      setCSku(item.sku);
      setCMediaUrl(item.mediaUrl);
      setCMediaType(item.mediaType);
      setCCaption(item.caption);
      setCHashtags(item.hashtags);
      setCUtmUrl(item.utmUrl);
      setCApproval(item.approvalStatus);
      setCScheduled(item.scheduledAt);
      setCNotes(item.notes);
      setCChannels({ ...item.channelStatuses });
    } else {
      setEditingContentId('');
      setCTitle('');
      setCCampaign('2026-12-winter-packaging-launch');
      setCType('reel');
      setCSku('');
      setCMediaUrl('');
      setCMediaType('image');
      setCCaption('');
      setCHashtags('#المربع_الفضي #تغليف_مقاهي #تغليف_مطاعم #طباعة_أكواب #السعودية');
      setCUtmUrl('https://silvsquare.com/catalog/');
      setCApproval('pending');
      setCScheduled('');
      setCNotes('');
      setCChannels({
        instagram: { status: 'pending' },
        tiktok: { status: 'pending' },
        youtube: { status: 'pending' },
      });
    }
    setContentModalOpen(true);
  };

  const handleStudioFileUpload = async (file: File | null) => {
    if (!file) return;
    setCUploading(true);
    try {
      const uploaded = await uploadFilesToR2([file], 'marketing-studio');
      const first = uploaded[0];
      if (first) {
        setCMediaUrl(first.url);
        setCMediaType(file.type.startsWith('video/') ? 'video' : 'image');
        onToast('success', `تم رفع الملف إلى الاستديو (R2) بنجاح: ${first.filename}`);
      }
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'فشل رفع الملف إلى R2.');
    } finally {
      setCUploading(false);
    }
  };

  const handleSaveContent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cTitle.trim()) return;
    setCSaving(true);
    try {
      await adminFetch('/api/admin/marketing', {
        method: 'POST',
        body: JSON.stringify({
          entity: 'content',
          data: {
            id: editingContentId || undefined,
            title: cTitle.trim(),
            campaignSlug: cCampaign.trim(),
            contentType: cType,
            sku: cSku.trim(),
            mediaUrl: cMediaUrl.trim(),
            mediaType: cMediaType,
            caption: cCaption.trim(),
            hashtags: cHashtags.trim(),
            utmUrl: cUtmUrl.trim(),
            approvalStatus: cApproval,
            channelStatuses: cChannels,
            scheduledAt: cScheduled.trim(),
            notes: cNotes.trim(),
          },
        }),
      });
      onToast('success', 'تم حفظ المادة في استديو المحتوى بنجاح ✅');
      setContentModalOpen(false);
      await loadData();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'تعذّر حفظ المادة.');
    } finally {
      setCSaving(false);
    }
  };

  const toggleChannelPublish = async (item: MarketingContentItem, channelId: string) => {
    const current = item.channelStatuses[channelId]?.status || 'pending';
    const nextState: ChannelPublishState = current === 'uploaded' ? 'pending' : 'uploaded';
    try {
      await adminFetch('/api/admin/marketing', {
        method: 'PATCH',
        body: JSON.stringify({
          entity: 'content',
          id: item.id,
          channelId,
          channelState: nextState,
        }),
      });
      onToast(
        'success',
        nextState === 'uploaded'
          ? `تم التأشير: «${channelNameMap.get(channelId) || channelId}» تم الرفع ✅`
          : `تم التغيير: «${channelNameMap.get(channelId) || channelId}» بانتظار الرفع ⏳`
      );
      await loadData();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'تعذّر تحديث حالة القناة.');
    }
  };

  const changeApproval = async (item: MarketingContentItem, next: MarketingApprovalStatus) => {
    try {
      await adminFetch('/api/admin/marketing', {
        method: 'PATCH',
        body: JSON.stringify({
          entity: 'content',
          id: item.id,
          approvalStatus: next,
        }),
      });
      onToast('success', `تم تحديث اعتماد «${item.title}» إلى ${APPROVAL_META[next].label}`);
      await loadData();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'تعذّر تحديث الاعتماد.');
    }
  };

  const deleteEntity = async (entity: 'content' | 'channel' | 'report', id: string, label: string) => {
    if (!window.confirm(`هل تريد حذف «${label}» نهائياً؟`)) return;
    try {
      await adminFetch(`/api/admin/marketing?entity=${entity}&id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      onToast('success', 'تم الحذف بنجاح.');
      await loadData();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'تعذّر الحذف.');
    }
  };

  // --- Channel Actions ---
  const openChannelDrawer = (ch?: MarketingChannel) => {
    if (ch) {
      setChIsNew(false);
      setChId(ch.id);
      setChName(ch.name);
      setChPlatform(ch.platform);
      setChHandle(ch.handle);
      setChUrl(ch.profileUrl);
      setChAvatar(ch.avatarUrl);
      setChBio(ch.bio);
      setChCaptionTemplate(ch.captionTemplate);
      setChStatus(ch.status);
      setChFollowers(String(ch.followersCount));
      setChPosts(String(ch.postsCount));
      setChLastPost(ch.lastPostAt);
      setChNotes(ch.notes);
      setChSort(String(ch.sortOrder));
    } else {
      setChIsNew(true);
      setChId('');
      setChName('');
      setChPlatform('');
      setChHandle('');
      setChUrl('');
      setChAvatar('');
      setChBio('');
      setChCaptionTemplate('');
      setChStatus('active');
      setChFollowers('0');
      setChPosts('0');
      setChLastPost('');
      setChNotes('');
      setChSort('20');
    }
    setChannelDrawerOpen(true);
  };

  const handleAvatarUpload = async (file: File | null) => {
    if (!file) return;
    setChUploadingAvatar(true);
    try {
      const uploaded = await uploadFilesToR2([file], 'marketing-avatars');
      if (uploaded[0]) {
        setChAvatar(uploaded[0].url);
        onToast('success', 'تم رفع صورة الأفاتار بنجاح ✅');
      }
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'تعذّر رفع الأفاتار.');
    } finally {
      setChUploadingAvatar(false);
    }
  };

  const handleSaveChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chId.trim() || !chName.trim()) return;
    setChSaving(true);
    try {
      await adminFetch('/api/admin/marketing', {
        method: 'POST',
        body: JSON.stringify({
          entity: 'channel',
          data: {
            id: chId.trim(),
            name: chName.trim(),
            platform: chPlatform.trim() || chId.trim(),
            handle: chHandle.trim(),
            profileUrl: chUrl.trim(),
            avatarUrl: chAvatar.trim(),
            bio: chBio.trim(),
            captionTemplate: chCaptionTemplate.trim(),
            status: chStatus,
            followersCount: Number(chFollowers) || 0,
            postsCount: Number(chPosts) || 0,
            lastPostAt: chLastPost.trim(),
            notes: chNotes.trim(),
            sortOrder: Number(chSort) || 10,
          },
        }),
      });
      onToast('success', 'تم حفظ بيانات القناة والهوية ✅');
      setChannelDrawerOpen(false);
      await loadData();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'تعذّر حفظ القناة.');
    } finally {
      setChSaving(false);
    }
  };

  // --- Report Actions ---
  const openReportModal = (rep?: MarketingReportItem) => {
    if (rep) {
      setRId(rep.id);
      setRTitle(rep.title);
      setRType(rep.reportType);
      setRPeriod(rep.periodLabel);
      setRStatus(rep.status);
      setRSummary(rep.summary);
      setRBody(rep.bodyMd);
    } else {
      setRId('');
      setRTitle('');
      setRType('activity');
      setRPeriod('');
      setRStatus('published');
      setRSummary('');
      setRBody('');
    }
    setReportModalOpen(true);
  };

  const handleSaveReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rTitle.trim()) return;
    setRSaving(true);
    try {
      await adminFetch('/api/admin/marketing', {
        method: 'POST',
        body: JSON.stringify({
          entity: 'report',
          data: {
            id: rId || undefined,
            title: rTitle.trim(),
            reportType: rType,
            periodLabel: rPeriod.trim(),
            status: rStatus,
            summary: rSummary.trim(),
            bodyMd: rBody.trim(),
          },
        }),
      });
      onToast('success', 'تم حفظ التقرير / النشاط بنجاح ✅');
      setReportModalOpen(false);
      await loadData();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'تعذّر حفظ التقرير.');
    } finally {
      setRSaving(false);
    }
  };

  // --- Google Snapshot Actions ---
  const openGoogleEdit = (snap: MarketingGoogleSnapshot) => {
    setGoogleEditTarget(snap);
    setGAccountRef(snap.accountRef);
    setGPeriod(snap.periodLabel);
    setGMetricsJson(JSON.stringify(snap.metrics || {}, null, 2));
    setGNotes(snap.notes);
  };

  const handleSaveGoogle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!googleEditTarget) return;
    let parsedMetrics: Record<string, unknown> = {};
    try {
      parsedMetrics = JSON.parse(gMetricsJson || '{}') as Record<string, unknown>;
    } catch {
      onToast('error', 'صيغة JSON في المؤشرات غير صحيحة — راجع الأقواس والفواصل.');
      return;
    }
    setGSaving(true);
    try {
      await adminFetch('/api/admin/marketing', {
        method: 'POST',
        body: JSON.stringify({
          entity: 'google',
          data: {
            id: googleEditTarget.id,
            title: googleEditTarget.title,
            accountRef: gAccountRef.trim(),
            periodLabel: gPeriod.trim(),
            metrics: parsedMetrics,
            notes: gNotes.trim(),
          },
        }),
      });
      onToast('success', 'تم تحديث بيانات قوقل بنجاح ✅');
      setGoogleEditTarget(null);
      await loadData();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'تعذّر التحديث.');
    } finally {
      setGSaving(false);
    }
  };

  const filteredContent = useMemo(() => {
    return (data?.content || []).filter((item) => {
      if (studioUploadFilter === 'pending' && item.pendingChannelsCount === 0) return false;
      if (studioUploadFilter === 'uploaded' && !item.isFullyUploaded) return false;
      if (studioUploadFilter === 'approval' && item.approvalStatus !== 'pending') return false;
      if (studioChannelFilter !== 'all' && !item.channelStatuses[studioChannelFilter]) return false;
      if (studioSearch.trim()) {
        const q = studioSearch.trim().toLowerCase();
        return (
          item.title.toLowerCase().includes(q) ||
          item.caption.toLowerCase().includes(q) ||
          item.sku.toLowerCase().includes(q) ||
          item.campaignSlug.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [data, studioUploadFilter, studioChannelFilter, studioSearch]);

  const filteredReports = useMemo(() => {
    return (data?.reports || []).filter((r) =>
      reportTypeFilter === 'all' ? true : r.reportType === reportTypeFilter
    );
  }, [data, reportTypeFilter]);

  const filteredInbox = useMemo(() => {
    const list = (inbox?.items || []).filter((item) => {
      // Internal management/rep chats are separated from customer unread counts and shown only under the 'internal' filter
      if (inboxFilter === 'internal') {
        if (!item.isInternal) return false;
      } else {
        if (item.isInternal) return false;
        if (inboxFilter === 'awaiting' && item.awaitingReply !== true) return false;
        if (inboxFilter === 'today' && !item.isToday) return false;
      }
      if (inboxReceiverFilter !== 'all' && item.receiverPhoneNumberId !== inboxReceiverFilter) return false;
      if (inboxSearch.trim()) {
        const q = inboxSearch.trim().toLowerCase();
        return (
          item.name.toLowerCase().includes(q) ||
          item.phone.includes(q) ||
          (item.internalLabel || '').toLowerCase().includes(q) ||
          item.receiverOwnerName.toLowerCase().includes(q) ||
          item.receiverDisplayPhone.toLowerCase().includes(q) ||
          item.receiverDigits.includes(q) ||
          item.receiverBusinessName.toLowerCase().includes(q) ||
          item.labels.some((l) => l.toLowerCase().includes(q)) ||
          (item.lastMessage?.text || '').toLowerCase().includes(q)
        );
      }
      return true;
    });

    const sorted = [...list];
    if (inboxSortBy === 'unseen') {
      sorted.sort((a, b) => b.unseenCount - a.unseenCount || b.lastMessageTime.localeCompare(a.lastMessageTime));
    } else if (inboxSortBy === 'awaiting') {
      sorted.sort((a, b) => {
        const sa = a.awaitingReply === true ? 2 : a.awaitingReply === null ? 1 : 0;
        const sb = b.awaitingReply === true ? 2 : b.awaitingReply === null ? 1 : 0;
        if (sb !== sa) return sb - sa;
        return b.lastMessageTime.localeCompare(a.lastMessageTime);
      });
    } else {
      sorted.sort((a, b) => b.lastMessageTime.localeCompare(a.lastMessageTime));
    }
    return sorted;
  }, [inbox, inboxFilter, inboxReceiverFilter, inboxSearch, inboxSortBy]);

  const handleExportInboxCsv = () => {
    if (filteredInbox.length === 0) {
      onToast('error', 'لا توجد محادثات لتصديرها ضمن الفلتر الحالي.');
      return;
    }
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""').replace(/\r?\n/g, ' ')}"`;
    const headers = [
      'اسم العميل',
      'رقم العميل',
      'رقم المستلم',
      'صاحب الرقم / المندوب',
      'اسم حساب الواتساب',
      'الحالة',
      'عدد غير المقروءة',
      'آخر رسالة',
      'وقت آخر رسالة (الرياض)',
      'الوسوم',
      'رابط ميشات',
    ];
    const rows = filteredInbox.map((c) => [
      c.name,
      `+${c.phone}`,
      c.receiverDisplayPhone,
      c.receiverIsRepMatched ? `المندوب: ${c.receiverRepName}` : c.receiverOwnerName,
      c.receiverBusinessName,
      c.awaitingReply === true ? 'بانتظار الرد' : c.awaitingReply === false ? 'تم الرد' : 'غير مقروءة',
      c.unseenCount,
      c.lastMessage?.text || '',
      c.lastMessageTimeRiyadh || c.lastMessageTime,
      c.labels.join(' | '),
      c.meachatUrl,
    ]);
    const csv = '\uFEFF' + [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `silvsquare-meachat-unread-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onToast('success', `تم تصدير ${filteredInbox.length} محادثة إلى ملف CSV ✅`);
  };

  const handleDownloadImportTemplate = () => {
    const csv = '\uFEFFالاسم,الجوال\nمقهى مثال,0501234567\nمحمصة مثال,966551234567\n';
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'meachat-import-template.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const openImportModal = () => {
    setImportReceiverId(
      inboxReceiverFilter !== 'all'
        ? inboxReceiverFilter
        : inbox?.receivers?.[0]?.phoneNumberId || ''
    );
    setImportLabels('');
    setImportCsvText('');
    setImportSummary('');
    setImportModalOpen(true);
  };

  const parseCsvContacts = (rawText: string): Array<{ name: string; phone: string }> => {
    const lines = rawText
      .replace(/^\uFEFF/, '')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const out: Array<{ name: string; phone: string }> = [];
    for (let i = 0; i < lines.length; i++) {
      const cols = lines[i]
        .split(/[,;\t]/)
        .map((c) => c.replace(/^"|"$/g, '').trim());
      if (cols.length === 0) continue;
      if (i === 0 && /name|phone|mobile|الاسم|الجوال|الرقم/i.test(lines[i])) continue;
      let name = '';
      let phone = '';
      if (cols.length === 1) {
        phone = cols[0];
        name = cols[0];
      } else {
        const digits0 = cols[0].replace(/\D/g, '');
        const digits1 = cols[1].replace(/\D/g, '');
        if (digits1.length >= 9) {
          name = cols[0] || cols[1];
          phone = cols[1];
        } else if (digits0.length >= 9) {
          phone = cols[0];
          name = cols[1] || cols[0];
        } else {
          continue;
        }
      }
      if (phone.replace(/\D/g, '').length >= 9) {
        out.push({ name: name || phone, phone });
      }
    }
    return out;
  };

  const handleImportFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setImportCsvText(text);
    e.target.value = '';
  };

  const handleRunCsvImport = async (e: React.FormEvent) => {
    e.preventDefault();
    const contacts = parseCsvContacts(importCsvText);
    if (contacts.length === 0) {
      onToast('error', 'لم يتم العثور على أرقام جوال صالحة. استخدم صيغة: الاسم,الجوال');
      return;
    }
    if (!importReceiverId) {
      onToast('error', 'اختر رقم المستلم أولاً.');
      return;
    }
    setImportRunning(true);
    setImportSummary('');
    try {
      const labels = importLabels
        .split(/[,،]/)
        .map((l) => l.trim())
        .filter(Boolean);
      let totalCreated = 0;
      let totalExisting = 0;
      let totalFailed = 0;
      for (let i = 0; i < contacts.length; i += 15) {
        const chunk = contacts.slice(i, i + 15);
        const res = await adminFetch<{
          ok: boolean;
          created?: number;
          existing?: number;
          failed?: number;
        }>('/api/admin/meachat-inbox', {
          method: 'POST',
          body: JSON.stringify({
            action: 'import_csv',
            phoneNumberId: importReceiverId,
            labels,
            contacts: chunk,
          }),
        });
        totalCreated += res.created || 0;
        totalExisting += res.existing || 0;
        totalFailed += res.failed || 0;
      }
      const msg = `تم استيراد ${contacts.length} جهة اتصال إلى ميشات (جديد: ${totalCreated} • موجود مسبقاً: ${totalExisting}${totalFailed ? ` • فشل: ${totalFailed}` : ''}) ✅`;
      setImportSummary(msg);
      onToast('success', msg);
      void loadInbox();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'تعذّر استيراد جهات الاتصال.');
    } finally {
      setImportRunning(false);
    }
  };

  const summary = data?.summary;
  const inboxSummary = inbox?.summary;
  const gbp = data?.google.gbp;
  const ga4 = data?.google.ga4;
  const gsc = data?.google.gsc;

  const availableStudioChannels = useMemo(() => {
    if (channels.length > 0) return channels.map((c) => ({ id: c.id, name: c.name }));
    return DEFAULT_CHANNEL_LIST;
  }, [channels]);

  return (
    <div className="space-y-6">
      <StripePageHeader
        title="مدير التسويق والاستديو"
        subtitle="مراجعة نشاط عمل مدير التسويق والنتائج والتقارير، استديو المحتوى (ما تم رفعه وما لم يُرفع)، هوية القنوات (الأفاتار والبايو والكابشن)، وبيانات قوقل (الأعمال، الإحصائيات، والبحث)."
        badge={
          <StripeBadge tone="accent">
            <Sparkles className="w-3 h-3" />
            مربوط بـ silvsquare-marketing
          </StripeBadge>
        }
        secondaryActions={
          <>
            <button
              type="button"
              onClick={() => openReportModal()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E3E8EE] bg-white hover:bg-[#F7F9FC] text-xs font-semibold text-[#0A2540]"
            >
              <FileText className="w-3.5 h-3.5 text-[#596780]" />
              + تقرير / نشاط
            </button>
            <button
              type="button"
              onClick={() => {
                void loadData();
                void loadInbox();
              }}
              className="p-2 rounded-lg border border-[#E3E8EE] bg-white hover:bg-[#F7F9FC] text-[#596780]"
              title="تحديث"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading || inboxLoading ? 'animate-spin' : ''}`} />
            </button>
          </>
        }
        primaryAction={
          <button
            type="button"
            onClick={() => openContentModal()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#E86011] hover:bg-[#D5520A] text-white text-xs font-semibold shadow-sm"
          >
            <Upload className="w-3.5 h-3.5" />
            رفع محتوى للاستديو
          </button>
        }
      />

      {/* Executive Summary KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <StripeMetricCard
          label="محادثات غير مقروءة"
          value={inboxLoading && !inboxSummary ? '...' : (inboxSummary?.unreadChats ?? 0)}
          hint={
            inboxLoading && !inboxSummary
              ? 'جاري الجلب من ميشات...'
              : inbox?.ok === false
                ? 'تعذّر الاتصال بميشات'
                : `${inboxSummary?.awaitingReplyCount ?? 0} بانتظار رد فوري • ${inboxSummary?.activeTodayUnread ?? 0} اليوم`
          }
          icon={MessageCircle}
          tone={
            (inboxSummary?.awaitingReplyCount ?? 0) > 0
              ? 'danger'
              : (inboxSummary?.unreadChats ?? 0) > 0
                ? 'warning'
                : 'success'
          }
          active={subTab === 'inbox'}
          onClick={() => setSubTab('inbox')}
        />
        <StripeMetricCard
          label="نشر القنوات (تم vs متبقي)"
          value={`${summary?.totalChannelPostsUploaded ?? 0} / ${(summary?.totalChannelPostsUploaded ?? 0) + (summary?.totalChannelPostsPending ?? 0)}`}
          hint={`${summary?.totalChannelPostsPending ?? 0} نشر بانتظار الرفع`}
          icon={Film}
          tone={(summary?.totalChannelPostsPending ?? 0) > 0 ? 'warning' : 'success'}
          active={subTab === 'studio'}
          onClick={() => setSubTab('studio')}
        />
        <StripeMetricCard
          label="بانتظار اعتمادك"
          value={summary?.awaitingApprovalCount ?? 0}
          hint="مواد جاهزة لموافقتك"
          icon={Clock}
          tone={(summary?.awaitingApprovalCount ?? 0) > 0 ? 'accent' : 'default'}
          onClick={() => {
            setSubTab('studio');
            setStudioUploadFilter('approval');
          }}
        />
        <StripeMetricCard
          label="التقارير والنتائج"
          value={summary?.reportsCount ?? 0}
          hint={
            summary?.actionReportsCount
              ? `${summary.actionReportsCount} تقارير تتطلب قرارك`
              : 'تقارير الحملات والأداء'
          }
          icon={BarChart3}
          tone={(summary?.actionReportsCount ?? 0) > 0 ? 'warning' : 'default'}
          active={subTab === 'reports'}
          onClick={() => setSubTab('reports')}
        />
        <StripeMetricCard
          label="القنوات والمتابعون"
          value={(summary?.totalFollowers ?? 0).toLocaleString('en-US')}
          hint={`${summary?.activeChannelsCount ?? 0} من ${summary?.channelsCount ?? 0} قناة نشطة`}
          icon={Users}
          tone="success"
          active={subTab === 'channels'}
          onClick={() => setSubTab('channels')}
        />
        <StripeMetricCard
          label="قوقل (أعمال + GA4 + بحث)"
          value={`${String((gbp?.metrics as Record<string, unknown>)?.rating ?? '4.8')} ★`}
          hint={`تقييم قوقل أعمال • ${String((gsc?.metrics as Record<string, unknown>)?.indexedPages ?? '80')} صفحة مفهرسة`}
          icon={Globe}
          tone="accent"
          active={subTab === 'google'}
          onClick={() => setSubTab('google')}
        />
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-white border border-[#E3E8EE] shadow-[0_1px_2px_rgba(10,37,64,0.03)]">
        {[
          { id: 'studio' as SubTab, label: 'استديو المحتوى (المرفوع والمتبقي)', icon: Film, badge: summary?.contentHasPending },
          { id: 'inbox' as SubTab, label: 'المحادثات غير المقروءة (ميشات)', icon: MessageCircle, badge: inboxSummary?.unreadChats ?? 0 },
          { id: 'reports' as SubTab, label: 'النشاط والتقارير والنتائج', icon: BarChart3, badge: summary?.actionReportsCount },
          { id: 'channels' as SubTab, label: 'القنوات (الأفاتار / البايو / الكابشن)', icon: Share2, badge: 0 },
          { id: 'google' as SubTab, label: 'قوقل (الأعمال / الإحصائيات / البحث)', icon: Globe, badge: 0 },
        ].map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold transition-colors ${
                active
                  ? 'bg-[#0A2540] text-white shadow-xs'
                  : 'text-[#475569] hover:text-[#0A2540] hover:bg-[#F7F9FC]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
              {typeof t.badge === 'number' && t.badge > 0 && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${
                    active ? 'bg-[#E86011] text-white' : 'bg-[#FFF3EB] text-[#E86011]'
                  }`}
                >
                  {t.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* ===================== SUB-TAB 1: CONTENT STUDIO ===================== */}
      {subTab === 'studio' && (
        <div className="space-y-4">
          {/* Studio Filter Bar */}
          <div className="bg-white rounded-xl border border-[#E3E8EE] p-3.5 flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1 p-1 rounded-lg bg-[#F7F9FC] border border-[#E3E8EE]">
              {[
                { id: 'all' as const, label: `الكل (${data?.content.length ?? 0})` },
                { id: 'pending' as const, label: `⏳ لم يُرفع بعد (${summary?.contentHasPending ?? 0})` },
                { id: 'uploaded' as const, label: `✅ تم رفعه (${summary?.contentFullyUploaded ?? 0})` },
                { id: 'approval' as const, label: `🔔 بانتظار اعتمادك (${summary?.awaitingApprovalCount ?? 0})` },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setStudioUploadFilter(f.id)}
                  className={`px-2.5 py-1.5 rounded-md text-[11px] font-bold transition-colors ${
                    studioUploadFilter === f.id
                      ? 'bg-[#0A2540] text-white'
                      : 'text-[#596780] hover:text-[#0A2540]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <select
              value={studioChannelFilter}
              onChange={(e) => setStudioChannelFilter(e.target.value)}
              className="rounded-lg border border-[#E3E8EE] bg-white px-3 py-1.5 text-xs font-semibold text-[#0A2540]"
            >
              <option value="all">كل القنوات</option>
              {availableStudioChannels.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            <div className="relative flex-1 min-w-[180px]">
              <Search className="w-3.5 h-3.5 text-[#596780] absolute right-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={studioSearch}
                onChange={(e) => setStudioSearch(e.target.value)}
                placeholder="بحث بالعنوان، SKU، الحملة، أو الكابشن..."
                className="w-full rounded-lg border border-[#E3E8EE] bg-[#F7F9FC] focus:bg-white pr-8 pl-3 py-1.5 text-xs focus:outline-none focus:border-[#0A2540]"
              />
            </div>
          </div>

          {/* Studio Grid */}
          {filteredContent.length === 0 ? (
            <div className="bg-white rounded-xl border border-dashed border-[#CBD5E1] p-10 text-center space-y-2">
              <Film className="w-8 h-8 text-[#94A3B8] mx-auto" />
              <p className="text-sm font-bold text-[#0A2540]">لا توجد مواد مطابقة للفلتر</p>
              <p className="text-xs text-[#596780]">اضغط «رفع محتوى للاستديو» لرفع صورة أو فيديو (MP4) وتحديد القنوات والكابشن.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {filteredContent.map((item) => {
                const approval = APPROVAL_META[item.approvalStatus] || APPROVAL_META.pending;
                const channelEntries = Object.entries(item.channelStatuses || {});
                const fullCaption = [item.caption, item.hashtags].filter(Boolean).join('\n\n');

                return (
                  <div
                    key={item.id}
                    className="bg-white rounded-2xl border border-[#E3E8EE] shadow-[0_1px_3px_rgba(10,37,64,0.04)] overflow-hidden flex flex-col"
                  >
                    {/* Top Row: Media Preview + Meta */}
                    <div className="p-4 flex gap-3.5">
                      <div className="w-28 h-32 rounded-xl bg-[#0A2540]/5 border border-[#E3E8EE] overflow-hidden shrink-0 flex items-center justify-center relative">
                        {item.mediaUrl ? (
                          item.mediaType === 'video' ? (
                            <video
                              src={item.mediaUrl}
                              controls
                              preload="metadata"
                              className="w-full h-full object-cover bg-black"
                            />
                          ) : (
                            <img src={item.mediaUrl} alt={item.title} className="w-full h-full object-cover" />
                          )
                        ) : (
                          <div className="text-center p-2 text-[#94A3B8]">
                            {item.mediaType === 'video' ? (
                              <Film className="w-6 h-6 mx-auto mb-1" />
                            ) : (
                              <ImageIcon className="w-6 h-6 mx-auto mb-1" />
                            )}
                            <span className="text-[10px]">بدون ملف مرفوع</span>
                          </div>
                        )}
                      </div>

                      <div className="flex-1 min-w-0 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5 mb-1">
                              <StripeBadge tone="neutral">
                                {CONTENT_TYPE_LABELS[item.contentType] || item.contentType}
                              </StripeBadge>
                              {item.sku && (
                                <span className="text-[10px] font-mono font-bold bg-[#F1F5F9] text-[#0A2540] px-1.5 py-0.5 rounded">
                                  {item.sku}
                                </span>
                              )}
                              <StripeBadge tone={approval.tone}>{approval.label}</StripeBadge>
                            </div>
                            <h3 className="text-sm font-bold text-[#0A2540] leading-snug">{item.title}</h3>
                            {item.campaignSlug && (
                              <p className="text-[11px] text-[#596780] font-mono mt-0.5 truncate" dir="ltr">
                                {item.campaignSlug}
                              </p>
                            )}
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => openContentModal(item)}
                              className="p-1.5 rounded-lg border border-[#E3E8EE] hover:bg-[#F7F9FC] text-[#475569]"
                              title="تعديل"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void deleteEntity('content', item.id, item.title)}
                              className="p-1.5 rounded-lg border border-[#E3E8EE] hover:bg-[#FEF2F2] text-[#DC2626]"
                              title="حذف"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Quick Approval Controls */}
                        <div className="flex flex-wrap items-center gap-1.5">
                          {item.approvalStatus !== 'approved' && (
                            <button
                              type="button"
                              onClick={() => void changeApproval(item, 'approved')}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#ECFDF5] hover:bg-[#D1FAE5] text-[#047857] border border-[#A7F3D0] text-[11px] font-bold"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              اعتماد للنشر
                            </button>
                          )}
                          {item.approvalStatus !== 'revision' && (
                            <button
                              type="button"
                              onClick={() => void changeApproval(item, 'revision')}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#F7F9FC] hover:bg-[#FEF2F2] text-[#596780] hover:text-[#DC2626] border border-[#E3E8EE] text-[11px] font-semibold"
                            >
                              طلب تعديل
                            </button>
                          )}
                          {item.scheduledAt && (
                            <span className="text-[11px] text-[#596780] font-mono mr-auto" dir="ltr">
                              📅 {item.scheduledAt}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Per-Channel Upload Tracker («اللي انرفع واللي ما انرفع») */}
                    <div className="px-4 py-3 bg-[#F7F9FC] border-y border-[#E3E8EE] space-y-2">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-bold text-[#0A2540]">
                          حالة الرفع على القنوات (اضغط على القناة لتغيير الحالة):
                        </span>
                        <span className="font-semibold text-[#596780]">
                          تم رفع {item.uploadedChannelsCount} من {channelEntries.length}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {channelEntries.length === 0 ? (
                          <span className="text-[11px] text-[#94A3B8]">لم تُحدد قنوات بعد</span>
                        ) : (
                          channelEntries.map(([cid, entry]) => {
                            const isUp = entry.status === 'uploaded';
                            return (
                              <div key={cid} className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => void toggleChannelPublish(item, cid)}
                                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-colors ${
                                    isUp
                                      ? 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0] hover:bg-[#D1FAE5]'
                                      : 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A] hover:bg-[#FEF3C7]'
                                  }`}
                                >
                                  {isUp ? <Check className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                                  {channelNameMap.get(cid) || cid}
                                  <span className="font-normal opacity-80">
                                    ({isUp ? 'تم الرفع' : entry.status === 'scheduled' ? 'مجدول' : 'لم يُرفع'})
                                  </span>
                                </button>
                                {entry.postUrl && (
                                  <a
                                    href={entry.postUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="p-1 rounded-md border border-[#E3E8EE] bg-white text-[#2563EB] hover:bg-[#EFF6FF]"
                                    title="فتح المنشور المنشور"
                                  >
                                    <ExternalLink className="w-3 h-3" />
                                  </a>
                                )}
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>

                    {/* Caption + Hashtags + UTM */}
                    <div className="p-4 space-y-2.5 flex-1 flex flex-col justify-between">
                      {item.caption ? (
                        <div className="rounded-xl bg-[#F7F9FC] border border-[#E3E8EE] p-3 text-xs text-[#334155] whitespace-pre-line line-clamp-4 leading-relaxed">
                          {item.caption}
                        </div>
                      ) : (
                        <p className="text-xs text-[#94A3B8]">لا يوجد كابشن مكتوب بعد.</p>
                      )}

                      {item.notes && (
                        <p className="text-[11px] text-[#596780] bg-[#FFFBF8] border border-[#FED7AA]/60 rounded-lg px-2.5 py-1.5">
                          💡 {item.notes}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {fullCaption && (
                          <button
                            type="button"
                            onClick={() => void handleCopy(fullCaption, `cap-${item.id}`, 'الكابشن والهاشتاقات')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E3E8EE] bg-white hover:bg-[#F7F9FC] text-[11px] font-bold text-[#0A2540]"
                          >
                            {copiedId === `cap-${item.id}` ? (
                              <Check className="w-3.5 h-3.5 text-[#0E9F6E]" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                            نسخ الكابشن والهاشتاقات
                          </button>
                        )}
                        {item.utmUrl && (
                          <button
                            type="button"
                            onClick={() => void handleCopy(item.utmUrl, `utm-${item.id}`, 'رابط التتبع UTM')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E3E8EE] bg-white hover:bg-[#F7F9FC] text-[11px] font-semibold text-[#475569]"
                          >
                            {copiedId === `utm-${item.id}` ? (
                              <Check className="w-3.5 h-3.5 text-[#0E9F6E]" />
                            ) : (
                              <Link2 className="w-3.5 h-3.5" />
                            )}
                            نسخ رابط UTM
                          </button>
                        )}
                        {item.mediaUrl && (
                          <a
                            href={item.mediaUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E3E8EE] bg-white hover:bg-[#F7F9FC] text-[11px] font-semibold text-[#2563EB] mr-auto"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            فتح الملف
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ===================== SUB-TAB 2: REPORTS & ACTIVITY ===================== */}
      {subTab === 'reports' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-white border border-[#E3E8EE]">
              {(['all', 'campaign', 'weekly', 'audit', 'activity', 'market_radar'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setReportTypeFilter(t)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                    reportTypeFilter === t
                      ? 'bg-[#0A2540] text-white'
                      : 'text-[#596780] hover:text-[#0A2540] hover:bg-[#F7F9FC]'
                  }`}
                >
                  {t === 'all' ? 'كل التقارير والنشاطات' : REPORT_TYPE_LABELS[t]}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => openReportModal()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0A2540] text-white text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" />
              إضافة تقرير / إنجاز
            </button>
          </div>

          {filteredReports.length === 0 ? (
            <div className="bg-white rounded-xl border border-dashed border-[#CBD5E1] p-10 text-center text-xs text-[#596780]">
              لا توجد تقارير في هذا التصنيف حالياً.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredReports.map((rep) => {
                const st = REPORT_STATUS_META[rep.status] || REPORT_STATUS_META.published;
                return (
                  <div
                    key={rep.id}
                    className="bg-white rounded-2xl border border-[#E3E8EE] p-5 shadow-[0_1px_2px_rgba(10,37,64,0.04)] space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <StripeBadge tone="accent">{REPORT_TYPE_LABELS[rep.reportType]}</StripeBadge>
                          <StripeBadge tone={st.tone}>{st.label}</StripeBadge>
                          {rep.periodLabel && (
                            <span className="text-[11px] font-semibold text-[#596780] bg-[#F1F5F9] px-2 py-0.5 rounded-md">
                              {rep.periodLabel}
                            </span>
                          )}
                        </div>
                        <h3 className="text-base font-bold text-[#0A2540]">{rep.title}</h3>
                        {rep.summary && <p className="text-xs text-[#475569] leading-relaxed">{rep.summary}</p>}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {rep.bodyMd && (
                          <button
                            type="button"
                            onClick={() => setReadingReport(rep)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0A2540] hover:bg-[#1A365D] text-white text-xs font-semibold"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            قراءة التقرير بالكامل
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openReportModal(rep)}
                          className="p-1.5 rounded-lg border border-[#E3E8EE] hover:bg-[#F7F9FC] text-[#475569]"
                          title="تعديل"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void deleteEntity('report', rep.id, rep.title)}
                          className="p-1.5 rounded-lg border border-[#E3E8EE] hover:bg-[#FEF2F2] text-[#DC2626]"
                          title="حذف"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {rep.highlights.length > 0 && (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                        {rep.highlights.map((h, i) => (
                          <div
                            key={i}
                            className="rounded-xl bg-[#F7F9FC] border border-[#E3E8EE] px-3 py-2"
                          >
                            <p className="text-[10px] font-semibold text-[#596780]">{h.label}</p>
                            <p
                              className={`text-sm font-black mt-0.5 tabular-nums ${
                                h.tone === 'success'
                                  ? 'text-[#047857]'
                                  : h.tone === 'danger'
                                  ? 'text-[#DC2626]'
                                  : h.tone === 'warning'
                                  ? 'text-[#D97706]'
                                  : 'text-[#0A2540]'
                              }`}
                            >
                              {h.value}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="flex items-center justify-between text-[11px] text-[#697386] pt-1 border-t border-[#F1F5F9]">
                      <span>بواسطة: {rep.createdBy}</span>
                      {rep.sourceFile && (
                        <span className="font-mono text-[10px]" dir="ltr">
                          {rep.sourceFile}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ===================== SUB-TAB 3: CHANNELS (AVATAR, BIO, CAPTION) ===================== */}
      {subTab === 'channels' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-[#596780]">
              دليل قنوات المربع الفضي الموحّد — صورة الأفاتار، البايو المعتمد، وقالب الكابشن والهاشتاقات لكل منصة.
            </p>
            <button
              type="button"
              onClick={() => openChannelDrawer()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0A2540] text-white text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" />
              إضافة قناة جديدة
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {channels.map((ch) => {
              const st = CHANNEL_STATUS_META[ch.status] || CHANNEL_STATUS_META.active;
              return (
                <div
                  key={ch.id}
                  className="bg-white rounded-2xl border border-[#E3E8EE] p-4 shadow-[0_1px_2px_rgba(10,37,64,0.04)] space-y-3.5"
                >
                  {/* Channel Header with Avatar */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-14 h-14 rounded-2xl bg-[#0A2540] text-white border-2 border-[#E3E8EE] overflow-hidden flex items-center justify-center shrink-0">
                        {ch.avatarUrl ? (
                          <img src={ch.avatarUrl} alt={ch.name} className="w-full h-full object-cover" />
                        ) : (
                          <span className="text-base font-black">{ch.name.slice(0, 2)}</span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-sm font-extrabold text-[#0A2540]">{ch.name}</h3>
                          <StripeBadge tone={st.tone}>{st.label}</StripeBadge>
                        </div>
                        {ch.handle && (
                          <p className="text-xs font-mono text-[#E86011] font-bold mt-0.5 truncate" dir="ltr">
                            {ch.handle}
                          </p>
                        )}
                        <div className="flex items-center gap-3 text-[11px] text-[#596780] mt-1">
                          <span>
                            المتابعون: <strong className="text-[#0A2540]">{ch.followersCount.toLocaleString('en-US')}</strong>
                          </span>
                          <span>
                            المنشورات: <strong className="text-[#0A2540]">{ch.postsCount}</strong>
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {ch.profileUrl && (
                        <a
                          href={ch.profileUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-1.5 rounded-lg border border-[#E3E8EE] hover:bg-[#F7F9FC] text-[#2563EB]"
                          title="فتح الحساب"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => openChannelDrawer(ch)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E3E8EE] bg-[#F7F9FC] hover:bg-[#E2E8F0]/60 text-[11px] font-bold text-[#0A2540]"
                      >
                        <Edit3 className="w-3 h-3" />
                        تعديل
                      </button>
                    </div>
                  </div>

                  {/* Bio Box */}
                  <div className="rounded-xl bg-[#F7F9FC] border border-[#E3E8EE] p-3 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-[#0A2540]">البايو (Bio)</span>
                      {ch.bio && (
                        <button
                          type="button"
                          onClick={() => void handleCopy(ch.bio, `bio-${ch.id}`, 'البايو')}
                          className="inline-flex items-center gap-1 text-[10px] font-bold text-[#E86011] hover:underline"
                        >
                          {copiedId === `bio-${ch.id}` ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                          نسخ البايو
                        </button>
                      )}
                    </div>
                    <p className="text-xs text-[#334155] whitespace-pre-line leading-relaxed">
                      {ch.bio || 'لم يُكتب بايو بعد.'}
                    </p>
                  </div>

                  {/* Default Caption & Hashtags Box */}
                  <div className="rounded-xl bg-[#FFFBF8] border border-[#FED7AA]/70 p-3 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-[#9A3412]">قالب الكابشن والهاشتاقات</span>
                      {ch.captionTemplate && (
                        <button
                          type="button"
                          onClick={() => void handleCopy(ch.captionTemplate, `tpl-${ch.id}`, 'قالب الكابشن')}
                          className="inline-flex items-center gap-1 text-[10px] font-bold text-[#E86011] hover:underline"
                        >
                          {copiedId === `tpl-${ch.id}` ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                          نسخ القالب
                        </button>
                      )}
                    </div>
                    <p className="text-xs text-[#475569] whitespace-pre-line leading-relaxed line-clamp-4">
                      {ch.captionTemplate || 'لم يُضبط قالب كابشن لهذه القناة بعد.'}
                    </p>
                  </div>

                  {ch.notes && (
                    <p className="text-[11px] text-[#596780] flex items-start gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-[#D97706] shrink-0 mt-0.5" />
                      <span>{ch.notes}</span>
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ===================== SUB-TAB 4: GOOGLE (GBP + GA4 + GSC) ===================== */}
      {subTab === 'google' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* 1. Google Business Profile */}
          <div className="bg-white rounded-2xl border border-[#E3E8EE] p-5 shadow-xs space-y-4">
            <div className="flex items-start justify-between gap-2 pb-3 border-b border-[#F1F5F9]">
              <div>
                <StripeBadge tone="success">
                  <MapPin className="w-3 h-3" />
                  قوقل للأعمال (GBP)
                </StripeBadge>
                <h3 className="text-base font-extrabold text-[#0A2540] mt-1.5">ملف قوقل للأعمال والخرائط</h3>
                <p className="text-[11px] text-[#596780] font-mono mt-0.5" dir="ltr">
                  {gbp?.accountRef || 'CID 137923221464519150'}
                </p>
              </div>
              {gbp && (
                <button
                  type="button"
                  onClick={() => openGoogleEdit(gbp)}
                  className="p-1.5 rounded-lg border border-[#E3E8EE] hover:bg-[#F7F9FC] text-[#475569]"
                  title="تحديث بيانات قوقل أعمال"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {(() => {
              const m = (gbp?.metrics || {}) as Record<string, unknown>;
              return (
                <div className="space-y-3 text-xs">
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] p-3">
                      <p className="text-[10px] font-semibold text-[#047857]">التقييم العام</p>
                      <p className="text-xl font-black text-[#047857] flex items-center gap-1 mt-0.5">
                        {String(m.rating ?? '4.8')} <Star className="w-4 h-4 fill-[#F59E0B] text-[#F59E0B]" />
                      </p>
                      <p className="text-[10px] text-[#047857]/80">{String(m.reviewsCount ?? '36')} تقييم</p>
                    </div>
                    <div className="rounded-xl bg-[#F7F9FC] border border-[#E3E8EE] p-3">
                      <p className="text-[10px] font-semibold text-[#596780]">تفاعلات العملاء</p>
                      <p className="text-xl font-black text-[#0A2540] mt-0.5">{String(m.interactions ?? '620')}</p>
                      <p className="text-[10px] text-[#697386]">اتصالات وزيارات وخرائط</p>
                    </div>
                  </div>

                  <div className="space-y-1.5 bg-[#F7F9FC] rounded-xl p-3 border border-[#E3E8EE]">
                    <p>
                      <strong className="text-[#0A2540]">العنوان:</strong> {String(m.address || 'الخبر — المنطقة الشرقية')}
                    </p>
                    <p>
                      <strong className="text-[#0A2540]">الهاتف المسجل:</strong>{' '}
                      <span dir="ltr" className="font-mono">
                        {String(m.phone || '+966 54 660 2454')}
                      </span>
                    </p>
                    <p>
                      <strong className="text-[#0A2540]">آخر تحديث منشور:</strong> {String(m.lastPostDate || '—')}
                    </p>
                    {typeof m.googleAdsCredit === 'string' && (
                      <p className="text-[#047857] font-semibold">🎁 {m.googleAdsCredit}</p>
                    )}
                  </div>

                  {typeof m.reviewUrl === 'string' && (
                    <button
                      type="button"
                      onClick={() => void handleCopy(String(m.reviewUrl), 'gbp-rev', 'رابط التقييم في قوقل')}
                      className="w-full py-2 px-3 rounded-xl border border-[#E3E8EE] bg-white hover:bg-[#F7F9FC] text-xs font-bold text-[#0A2540] flex items-center justify-center gap-1.5"
                    >
                      {copiedId === 'gbp-rev' ? <Check className="w-3.5 h-3.5 text-[#0E9F6E]" /> : <Copy className="w-3.5 h-3.5" />}
                      نسخ رابط تقييم العملاء في قوقل
                    </button>
                  )}

                  {gbp?.notes && <p className="text-[11px] text-[#596780] leading-relaxed">{gbp.notes}</p>}
                </div>
              );
            })()}
          </div>

          {/* 2. Google Analytics 4 */}
          <div className="bg-white rounded-2xl border border-[#E3E8EE] p-5 shadow-xs space-y-4">
            <div className="flex items-start justify-between gap-2 pb-3 border-b border-[#F1F5F9]">
              <div>
                <StripeBadge tone="accent">
                  <TrendingUp className="w-3 h-3" />
                  إحصائيات قوقل (GA4)
                </StripeBadge>
                <h3 className="text-base font-extrabold text-[#0A2540] mt-1.5">Google Analytics 4 & GTM</h3>
                <p className="text-[11px] text-[#596780] font-mono mt-0.5" dir="ltr">
                  {ga4?.accountRef || 'G-V74YMN9GL1 • GTM-NQJR27D'}
                </p>
              </div>
              {ga4 && (
                <button
                  type="button"
                  onClick={() => openGoogleEdit(ga4)}
                  className="p-1.5 rounded-lg border border-[#E3E8EE] hover:bg-[#F7F9FC] text-[#475569]"
                  title="تحديث أرقام GA4"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {(() => {
              const m = (ga4?.metrics || {}) as Record<string, unknown>;
              const events = Array.isArray(m.trackedEvents) ? (m.trackedEvents as string[]) : [];
              return (
                <div className="space-y-3 text-xs">
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="rounded-xl bg-[#FFF3EB] border border-[#FED7AA] p-3">
                      <p className="text-[10px] font-semibold text-[#C2410C]">الجلسات / الزوار</p>
                      <p className="text-xl font-black text-[#0A2540] mt-0.5">{String(m.sessions ?? '—')}</p>
                      <p className="text-[10px] text-[#697386]">{ga4?.periodLabel || 'آخر 28 يوم'}</p>
                    </div>
                    <div className="rounded-xl bg-[#F7F9FC] border border-[#E3E8EE] p-3">
                      <p className="text-[10px] font-semibold text-[#596780]">نقرات الواتساب والتحويلات</p>
                      <p className="text-xl font-black text-[#047857] mt-0.5">{String(m.whatsappClicks ?? '—')}</p>
                      <p className="text-[10px] text-[#697386]">whatsapp_click + leads</p>
                    </div>
                  </div>

                  <div className="bg-[#F7F9FC] rounded-xl p-3 border border-[#E3E8EE] space-y-1.5">
                    <p className="font-bold text-[#0A2540]">أحداث التحويل المفعّلة تلقائياً على الموقع:</p>
                    <div className="flex flex-wrap gap-1">
                      {(events.length > 0
                        ? events
                        : ['whatsapp_click', 'generate_lead', 'phone_call_click', 'view_item', 'add_to_cart', 'apply_coupon']
                      ).map((ev) => (
                        <span
                          key={ev}
                          dir="ltr"
                          className="px-2 py-0.5 rounded-md bg-white border border-[#E3E8EE] font-mono text-[10px] font-bold text-[#047857]"
                        >
                          ✓ {ev}
                        </span>
                      ))}
                    </div>
                  </div>

                  <a
                    href="https://analytics.google.com/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full py-2 px-3 rounded-xl border border-[#E3E8EE] bg-white hover:bg-[#F7F9FC] text-xs font-bold text-[#0A2540] flex items-center justify-center gap-1.5"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    فتح Google Analytics 4 مباشرة
                  </a>

                  {ga4?.notes && <p className="text-[11px] text-[#596780] leading-relaxed">{ga4.notes}</p>}
                </div>
              );
            })()}
          </div>

          {/* 3. Google Search Console */}
          <div className="bg-white rounded-2xl border border-[#E3E8EE] p-5 shadow-xs space-y-4">
            <div className="flex items-start justify-between gap-2 pb-3 border-b border-[#F1F5F9]">
              <div>
                <StripeBadge tone="neutral">
                  <Search className="w-3 h-3" />
                  بحث قوقل (Search Console)
                </StripeBadge>
                <h3 className="text-base font-extrabold text-[#0A2540] mt-1.5">Google Search Console</h3>
                <p className="text-[11px] text-[#596780] font-mono mt-0.5" dir="ltr">
                  {gsc?.accountRef || 'sc-domain:silvsquare.com'}
                </p>
              </div>
              {gsc && (
                <button
                  type="button"
                  onClick={() => openGoogleEdit(gsc)}
                  className="p-1.5 rounded-lg border border-[#E3E8EE] hover:bg-[#F7F9FC] text-[#475569]"
                  title="تحديث أرقام Search Console"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {(() => {
              const m = (gsc?.metrics || {}) as Record<string, unknown>;
              const topQueries = Array.isArray(m.topQueries) ? (m.topQueries as string[]) : [];
              return (
                <div className="space-y-3 text-xs">
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="rounded-xl bg-[#EFF6FF] border border-[#BFDBFE] p-3">
                      <p className="text-[10px] font-semibold text-[#1D4ED8]">الصفحات المفهرسة</p>
                      <p className="text-xl font-black text-[#1D4ED8] mt-0.5">{String(m.indexedPages ?? '80')}</p>
                      <p className="text-[10px] text-[#DC2626]">{String(m.unindexedPages ?? '102')} غير مفهرسة</p>
                    </div>
                    <div className="rounded-xl bg-[#F7F9FC] border border-[#E3E8EE] p-3">
                      <p className="text-[10px] font-semibold text-[#596780]">النقرات / الظهور</p>
                      <p className="text-xl font-black text-[#0A2540] mt-0.5">{String(m.clicks ?? '4')}</p>
                      <p className="text-[10px] text-[#697386]">ظهور: {String(m.impressions ?? '—')}</p>
                    </div>
                  </div>

                  {topQueries.length > 0 && (
                    <div className="bg-[#F7F9FC] rounded-xl p-3 border border-[#E3E8EE] space-y-1.5">
                      <p className="font-bold text-[#0A2540]">أبرز الكلمات المستهدفة في البحث:</p>
                      <div className="flex flex-wrap gap-1">
                        {topQueries.map((q) => (
                          <span
                            key={q}
                            className="px-2 py-0.5 rounded-md bg-white border border-[#E3E8EE] text-[11px] font-medium text-[#334155]"
                          >
                            {q}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  <a
                    href="https://search.google.com/search-console"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full py-2 px-3 rounded-xl border border-[#E3E8EE] bg-white hover:bg-[#F7F9FC] text-xs font-bold text-[#0A2540] flex items-center justify-center gap-1.5"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    فتح Google Search Console مباشرة
                  </a>

                  {gsc?.notes && <p className="text-[11px] text-[#596780] leading-relaxed">{gsc.notes}</p>}
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* ===================== SUB-TAB 5: UNREAD MEACHAT CONVERSATIONS ===================== */}
      {subTab === 'inbox' && (
        <div className="space-y-4">
          {/* Inbox Filter & Action Bar */}
          <div className="bg-white rounded-xl border border-[#E3E8EE] p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#F7F9FC] border border-[#E3E8EE]">
                  {[
                    { id: 'all' as const, label: `📩 العملاء غير المقروءة (${inboxSummary?.unreadChats ?? 0})` },
                    { id: 'awaiting' as const, label: `🔥 بانتظار الرد (${inboxSummary?.awaitingReplyCount ?? 0})` },
                    { id: 'today' as const, label: `📅 اليوم (${inboxSummary?.activeTodayUnread ?? 0})` },
                    { id: 'internal' as const, label: `🏢 داخلية - إدارة ومناديب (${inboxSummary?.internalChatsCount ?? 0})` },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setInboxFilter(f.id)}
                      className={`px-2.5 py-1.5 rounded-md text-[11px] font-bold transition-colors ${
                        inboxFilter === f.id
                          ? f.id === 'internal'
                            ? 'bg-[#6D28D9] text-white'
                            : 'bg-[#0A2540] text-white'
                          : 'text-[#475569] hover:text-[#0A2540]'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <div className="relative min-w-[220px]">
                  <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute right-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={inboxSearch}
                    onChange={(e) => setInboxSearch(e.target.value)}
                    placeholder="بحث بالعميل أو المندوب أو رقم المستلم..."
                    className="w-full rounded-lg border border-[#E3E8EE] bg-[#F7F9FC] pr-8 pl-3 py-1.5 text-xs focus:bg-white focus:outline-none focus:border-[#E86011]"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Sort Selector */}
                <select
                  value={inboxSortBy}
                  onChange={(e) => setInboxSortBy(e.target.value as 'newest' | 'awaiting' | 'unseen')}
                  className="rounded-lg border border-[#E3E8EE] bg-[#F7F9FC] px-2.5 py-1.5 text-[11px] font-bold text-[#0A2540]"
                  title="ترتيب المحادثات"
                >
                  <option value="newest">الترتيب: الأحدث</option>
                  <option value="awaiting">الترتيب: بانتظار الرد أولاً</option>
                  <option value="unseen">الترتيب: الأكثر غير مقروءة</option>
                </select>

                {/* View Mode Toggle: Cards vs Table */}
                <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-[#F7F9FC] border border-[#E3E8EE]">
                  <button
                    type="button"
                    onClick={() => setInboxViewMode('cards')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors ${
                      inboxViewMode === 'cards'
                        ? 'bg-[#0A2540] text-white'
                        : 'text-[#475569] hover:text-[#0A2540]'
                    }`}
                    title="عرض كروت"
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                    كروت
                  </button>
                  <button
                    type="button"
                    onClick={() => setInboxViewMode('table')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors ${
                      inboxViewMode === 'table'
                        ? 'bg-[#0A2540] text-white'
                        : 'text-[#475569] hover:text-[#0A2540]'
                    }`}
                    title="عرض جدول"
                  >
                    <Table2 className="w-3.5 h-3.5" />
                    جدول
                  </button>
                </div>

                {/* Export & Import CSV */}
                <button
                  type="button"
                  onClick={handleExportInboxCsv}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E3E8EE] bg-white hover:bg-[#F7F9FC] text-[11px] font-bold text-[#0A2540]"
                  title="تصدير المحادثات المعروضة إلى ملف CSV"
                >
                  <Download className="w-3.5 h-3.5 text-[#0E9F6E]" />
                  تصدير CSV
                </button>
                <button
                  type="button"
                  onClick={openImportModal}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E3E8EE] bg-white hover:bg-[#F7F9FC] text-[11px] font-bold text-[#0A2540]"
                  title="استيراد جهات اتصال CSV إلى ميشات"
                >
                  <Upload className="w-3.5 h-3.5 text-[#E86011]" />
                  استيراد CSV
                </button>

                <button
                  type="button"
                  onClick={() => void loadInbox()}
                  disabled={inboxLoading}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#E3E8EE] bg-white hover:bg-[#F7F9FC] text-[11px] font-bold text-[#0A2540]"
                  title="تحديث من ميشات"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${inboxLoading ? 'animate-spin' : ''}`} />
                  تحديث
                </button>
                <a
                  href="https://app.meachat.com/all/livechat?from_media=whatsapp"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#0A2540] hover:bg-[#173A5E] text-white text-[11px] font-bold"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  ميشات
                </a>
              </div>
            </div>

            {/* Receiver Numbers / Sales Reps Filter Pills */}
            {inbox?.receivers && inbox.receivers.length > 0 && (
              <div className="pt-2.5 border-t border-[#F1F5F9] flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-bold text-[#596780]">فلتر حسب رقم المستلم / المندوب:</span>
                <button
                  type="button"
                  onClick={() => setInboxReceiverFilter('all')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-colors ${
                    inboxReceiverFilter === 'all'
                      ? 'bg-[#0A2540] text-white border-[#0A2540]'
                      : 'bg-[#F7F9FC] text-[#475569] border-[#E3E8EE] hover:border-[#CBD5E1]'
                  }`}
                >
                  جميع الأرقام ({inboxSummary?.unreadChats ?? 0})
                </button>
                {inbox.receivers.map((rec) => {
                  const active = inboxReceiverFilter === rec.phoneNumberId;
                  return (
                    <button
                      key={rec.phoneNumberId}
                      type="button"
                      onClick={() => setInboxReceiverFilter(rec.phoneNumberId)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-colors ${
                        active
                          ? 'bg-[#E86011] text-white border-[#E86011]'
                          : 'bg-white text-[#0A2540] border-[#E3E8EE] hover:border-[#E86011]/50'
                      }`}
                    >
                      <span>{rec.isRepMatched ? `👤 ${rec.repName}` : `🏢 ${rec.ownerName}`}</span>
                      <span dir="ltr" className={`font-mono text-[10px] ${active ? 'text-white/90' : 'text-[#596780]'}`}>
                        {rec.displayPhone}
                      </span>
                      <span
                        className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
                          active ? 'bg-white/20 text-white' : 'bg-[#FFF3EB] text-[#E86011]'
                        }`}
                      >
                        {rec.unreadChats}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Info banner when error or loading */}
          {inboxLoading && !inbox && (
            <div className="bg-white rounded-xl border border-[#E3E8EE] p-10 text-center text-xs text-[#596780] flex flex-col items-center gap-2">
              <Loader2 className="w-5 h-5 animate-spin text-[#E86011]" />
              جاري جلب المحادثات غير المقروءة ومعاينة آخر الرسائل من ميشات...
            </div>
          )}

          {!inboxLoading && inbox && inbox.ok === false && (
            <div className="bg-[#FEF2F2] border border-[#FECACA] rounded-xl p-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-xs text-[#991B1B]">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{inbox.message || 'تعذّر جلب المحادثات غير المقروءة من ميشات.'}</span>
              </div>
              <button
                type="button"
                onClick={() => void loadInbox()}
                className="px-3 py-1.5 rounded-lg bg-white border border-[#FECACA] text-[#991B1B] text-xs font-bold hover:bg-[#FFF5F5]"
              >
                إعادة المحاولة
              </button>
            </div>
          )}

          {/* Unread Conversations Grid */}
          {inbox?.ok && filteredInbox.length === 0 && (
            <div className="bg-white rounded-xl border border-[#E3E8EE] p-10 text-center space-y-2">
              <CheckCircle2 className="w-8 h-8 text-[#0E9F6E] mx-auto" />
              <p className="text-sm font-bold text-[#0A2540]">لا توجد محادثات غير مقروءة ضمن هذا الفلتر 🎉</p>
              <p className="text-xs text-[#596780]">تم فحص أحدث {inboxSummary?.scannedCount ?? 100} محادثة نشطة في ميشات.</p>
            </div>
          )}

          {inbox?.ok && filteredInbox.length > 0 && inboxViewMode === 'cards' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {filteredInbox.map((chat) => (
                <div
                  key={chat.subscriberKey}
                  className={`bg-white rounded-xl border p-4 transition-all hover:shadow-sm flex flex-col justify-between gap-3 ${
                    chat.isInternal
                      ? 'border-[#DDD6FE] bg-gradient-to-l from-[#FAF5FF] to-white'
                      : chat.awaitingReply === true
                        ? 'border-[#FCA5A5] bg-gradient-to-l from-[#FFFBFB] to-white'
                        : 'border-[#E3E8EE]'
                  }`}
                >
                  <div className="space-y-2.5">
                    {/* Header row */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-sm font-bold text-[#0A2540] truncate max-w-[230px]" title={chat.name}>
                            {chat.name}
                          </h3>
                          {chat.isInternal ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-[#C4B5FD] bg-[#F3E8FF] text-[#6D28D9] text-[11px] font-bold whitespace-nowrap">
                              🏢 داخلية ({chat.internalLabel || 'فريق العمل'}) — غير محسوبة
                            </span>
                          ) : chat.awaitingReply === true ? (
                            <StripeBadge tone="danger">🔥 بانتظار الرد</StripeBadge>
                          ) : chat.awaitingReply === false ? (
                            <StripeBadge tone="success">✅ تم الرد</StripeBadge>
                          ) : (
                            <StripeBadge tone="warning">📩 غير مقروءة</StripeBadge>
                          )}
                          {chat.isToday && <StripeBadge tone="accent">اليوم</StripeBadge>}
                        </div>
                        <div className="flex items-center gap-2 mt-1 text-[11px] text-[#596780]">
                          <span dir="ltr" className="font-mono font-semibold text-[#334155]">
                            +{chat.phone}
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleCopy(chat.phone, `phone-${chat.phone}`, 'رقم الجوال')}
                            className="text-[#94A3B8] hover:text-[#0A2540]"
                            title="نسخ الرقم"
                          >
                            {copiedId === `phone-${chat.phone}` ? (
                              <Check className="w-3 h-3 text-[#0E9F6E]" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                          </button>
                          <span>•</span>
                          <span dir="ltr" className="font-mono text-[10px]">
                            {chat.lastMessageTimeRiyadh || chat.lastMessageTime}
                          </span>
                        </div>
                      </div>

                      <div className="shrink-0 flex flex-col items-end gap-1">
                        <span className="inline-flex items-center justify-center min-w-[28px] px-2 py-0.5 rounded-full bg-[#DC2626] text-white text-[11px] font-black tabular-nums">
                          {chat.unseenCount}
                        </span>
                        <span className="text-[10px] text-[#697386]">غير مقروء</span>
                      </div>
                    </div>

                    {/* Receiver Number & Rep Owner Strip */}
                    <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#F0F7FF] border border-[#DBEAFE] text-[11px]">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[#1E40AF] font-bold">المستلم:</span>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-[#BFDBFE] font-extrabold text-[#0A2540]">
                          {chat.receiverIsRepMatched ? `👤 المندوب: ${chat.receiverRepName}` : `🏢 ${chat.receiverOwnerName}`}
                        </span>
                        {chat.receiverBusinessName && chat.receiverBusinessName !== chat.receiverOwnerName && (
                          <span className="text-[10px] text-[#475569]">({chat.receiverBusinessName})</span>
                        )}
                      </div>
                      <span dir="ltr" className="font-mono font-bold text-[#1D4ED8] text-[11px]">
                        {chat.receiverDisplayPhone}
                      </span>
                    </div>

                    {/* Last message preview */}
                    {chat.lastMessage ? (
                      <div
                        className={`rounded-lg p-2.5 text-xs leading-relaxed border flex items-start gap-2.5 ${
                          chat.lastMessage.sender === 'user'
                            ? 'bg-[#FFF7ED] border-[#FED7AA] text-[#7C2D12]'
                            : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#334155]'
                        }`}
                      >
                        {chat.lastMessage.mediaUrl && chat.lastMessage.type === 'image' && (
                          <img
                            src={chat.lastMessage.mediaUrl}
                            alt="مرفق"
                            className="w-10 h-10 rounded-md object-cover border border-black/10 shrink-0"
                          />
                        )}
                        <div className="min-w-0 flex-1">
                          <span className="text-[10px] font-bold block mb-0.5 opacity-80">
                            {chat.lastMessage.sender === 'user' ? 'آخر رسالة من العميل:' : 'آخر رد من المربع الفضي:'}
                          </span>
                          <p className="line-clamp-2 break-words">{chat.lastMessage.text || 'رسالة'}</p>
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-lg p-2.5 bg-[#F8FAFC] border border-[#E2E8F0] text-[11px] text-[#64748B]">
                        اضغط «معاينة ورد» لقراءة أحدث رسائل هذه المحادثة مباشرة.
                      </div>
                    )}

                    {/* Labels & Bot status */}
                    {(chat.labels.length > 0 || chat.aiEnabled) && (
                      <div className="flex flex-wrap items-center gap-1">
                        {chat.labels.slice(0, 5).map((lbl) => (
                          <span
                            key={lbl}
                            className="px-2 py-0.5 rounded-md bg-[#F1F5F9] border border-[#E2E8F0] text-[10px] font-semibold text-[#475569]"
                          >
                            #{lbl}
                          </span>
                        ))}
                        {chat.aiEnabled && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#ECFDF5] border border-[#A7F3D0] text-[10px] font-semibold text-[#047857]">
                            <Bot className="w-2.5 h-2.5" /> AI نشط
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Quick Actions */}
                  <div className="pt-2.5 border-t border-[#F1F5F9] flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void openChatPreview(chat)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#E86011] hover:bg-[#D5520A] text-white text-[11px] font-bold"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      معاينة ورد
                    </button>
                    <a
                      href={chat.meachatUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E3E8EE] bg-white hover:bg-[#F7F9FC] text-[11px] font-bold text-[#0A2540]"
                    >
                      <ExternalLink className="w-3 h-3" />
                      ميشات
                    </a>
                    <a
                      href={chat.whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] hover:bg-[#DCFCE7] text-[11px] font-bold text-[#15803D]"
                    >
                      <Phone className="w-3 h-3" />
                      واتساب
                    </a>
                    <button
                      type="button"
                      disabled={markingKey === chat.subscriberKey}
                      onClick={() => void handleMarkResolved(chat)}
                      className="ms-auto inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E3E8EE] bg-white hover:bg-[#ECFDF5] hover:border-[#A7F3D0] hover:text-[#047857] text-[11px] font-bold text-[#475569]"
                      title="تحديد المحادثة كمحلولة في ميشات"
                    >
                      {markingKey === chat.subscriberKey ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <CheckCheck className="w-3.5 h-3.5" />
                      )}
                      محلولة
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Table View */}
          {inbox?.ok && filteredInbox.length > 0 && inboxViewMode === 'table' && (
            <div className="bg-white rounded-xl border border-[#E3E8EE] overflow-hidden shadow-[0_1px_2px_rgba(10,37,64,0.03)]">
              <div className="overflow-x-auto">
                <table className="w-full text-right border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#F7F9FC] border-b border-[#E3E8EE] text-[11px] text-[#596780] font-bold">
                      <th className="py-2.5 px-3">العميل والرقم</th>
                      <th className="py-2.5 px-3">رقم المستلم / صاحب الرقم</th>
                      <th className="py-2.5 px-3">الحالة</th>
                      <th className="py-2.5 px-3 text-center">غير مقروء</th>
                      <th className="py-2.5 px-3">آخر رسالة والوقت</th>
                      <th className="py-2.5 px-3 text-left">إجراءات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9]">
                    {filteredInbox.map((chat) => (
                      <tr
                        key={chat.subscriberKey}
                        className={`hover:bg-[#F8FAFC] transition-colors ${
                          chat.awaitingReply === true ? 'bg-[#FFFDFC]' : ''
                        }`}
                      >
                        <td className="py-2.5 px-3 align-top">
                          <div className="font-bold text-[#0A2540] max-w-[200px] truncate" title={chat.name}>
                            {chat.name}
                          </div>
                          <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-[#596780]">
                            <span dir="ltr" className="font-mono">
                              +{chat.phone}
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleCopy(chat.phone, `tbl-${chat.phone}`, 'رقم الجوال')}
                              className="text-[#94A3B8] hover:text-[#0A2540]"
                              title="نسخ الرقم"
                            >
                              {copiedId === `tbl-${chat.phone}` ? (
                                <Check className="w-3 h-3 text-[#0E9F6E]" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                            </button>
                          </div>
                        </td>

                        <td className="py-2.5 px-3 align-top">
                          <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#F0F7FF] border border-[#DBEAFE] text-[11px] font-bold text-[#0A2540]">
                            {chat.receiverIsRepMatched
                              ? `👤 المندوب: ${chat.receiverRepName}`
                              : `🏢 ${chat.receiverOwnerName}`}
                          </div>
                          <div dir="ltr" className="font-mono text-[10px] text-[#1D4ED8] mt-0.5 text-right">
                            {chat.receiverDisplayPhone}
                          </div>
                        </td>

                        <td className="py-2.5 px-3 align-top">
                          <div className="flex flex-col items-start gap-1">
                            {chat.isInternal ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-[#C4B5FD] bg-[#F3E8FF] text-[#6D28D9] text-[10px] font-bold whitespace-nowrap">
                                🏢 داخلية ({chat.internalLabel}) — غير محسوبة
                              </span>
                            ) : chat.awaitingReply === true ? (
                              <StripeBadge tone="danger">🔥 بانتظار الرد</StripeBadge>
                            ) : chat.awaitingReply === false ? (
                              <StripeBadge tone="success">✅ تم الرد</StripeBadge>
                            ) : (
                              <StripeBadge tone="warning">📩 غير مقروءة</StripeBadge>
                            )}
                            {chat.isToday && <span className="text-[10px] font-bold text-[#E86011]">اليوم</span>}
                          </div>
                        </td>

                        <td className="py-2.5 px-3 align-top text-center">
                          <span className="inline-flex items-center justify-center min-w-[26px] px-2 py-0.5 rounded-full bg-[#DC2626] text-white text-[11px] font-black tabular-nums">
                            {chat.unseenCount}
                          </span>
                        </td>

                        <td className="py-2.5 px-3 align-top max-w-[260px]">
                          <p className="text-[11px] text-[#334155] line-clamp-2 break-words">
                            {chat.lastMessage?.text || 'اضغط معاينة لقراءة الرسائل'}
                          </p>
                          <div dir="ltr" className="font-mono text-[10px] text-[#697386] mt-0.5 text-right">
                            {chat.lastMessageTimeRiyadh || chat.lastMessageTime}
                          </div>
                        </td>

                        <td className="py-2.5 px-3 align-top">
                          <div className="flex items-center justify-end gap-1 flex-wrap">
                            <button
                              type="button"
                              onClick={() => void openChatPreview(chat)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#E86011] hover:bg-[#D5520A] text-white text-[11px] font-bold"
                            >
                              <MessageCircle className="w-3 h-3" />
                              معاينة
                            </button>
                            <a
                              href={chat.meachatUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2 py-1 rounded-md border border-[#E3E8EE] bg-white hover:bg-[#F7F9FC] text-[11px] font-bold text-[#0A2540]"
                            >
                              ميشات
                            </a>
                            <button
                              type="button"
                              disabled={markingKey === chat.subscriberKey}
                              onClick={() => void handleMarkResolved(chat)}
                              className="px-2 py-1 rounded-md border border-[#E3E8EE] bg-white hover:bg-[#ECFDF5] hover:text-[#047857] text-[11px] font-bold text-[#475569]"
                              title="تحديد كمحلولة"
                            >
                              {markingKey === chat.subscriberKey ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <CheckCheck className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ===================== MODAL: IMPORT CSV CONTACTS TO MEACHAT ===================== */}
      <StripeModal
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        maxWidthClass="max-w-xl"
        title="استيراد جهات اتصال CSV إلى ميشات"
        subtitle="ارفع ملف CSV أو الصق الأرقام (الاسم,الجوال) ليتم إضافتها تلقائياً في ميشات تحت رقم المستلم المختار مع الوسوم."
        footer={
          <>
            <button
              type="button"
              onClick={() => setImportModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-[#E3E8EE] bg-white text-xs font-semibold text-[#475569]"
            >
              إغلاق
            </button>
            <button
              type="submit"
              form="meachat-csv-import-form"
              disabled={importRunning || !importCsvText.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#E86011] hover:bg-[#D5520A] disabled:opacity-50 text-white text-xs font-bold"
            >
              {importRunning && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              استيراد ورفع لميشات
            </button>
          </>
        }
      >
        <form id="meachat-csv-import-form" onSubmit={handleRunCsvImport} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-[#0A2540] mb-1">رقم المستلم / المندوب المستهدف</label>
            <select
              value={importReceiverId}
              onChange={(e) => setImportReceiverId(e.target.value)}
              className="w-full rounded-lg border border-[#E3E8EE] px-3 py-2 text-xs bg-white"
              required
            >
              {(inbox?.receivers || []).map((rec) => (
                <option key={rec.phoneNumberId} value={rec.phoneNumberId}>
                  {rec.isRepMatched ? `👤 المندوب: ${rec.repName}` : `🏢 ${rec.ownerName}`} — {rec.displayPhone} ({rec.businessName})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#0A2540] mb-1">
              وسوم تلقائية (اختياري — مفصولة بفاصلة)
            </label>
            <input
              type="text"
              value={importLabels}
              onChange={(e) => setImportLabels(e.target.value)}
              placeholder="مثال: عملاء-المعرض, حملة-الشتاء"
              className="w-full rounded-lg border border-[#E3E8EE] px-3 py-2 text-xs"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-bold text-[#0A2540]">ملف CSV أو لصق مباشر (الاسم,الجوال)</label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadImportTemplate}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[#1D4ED8] hover:underline"
                >
                  <Download className="w-3 h-3" />
                  تحميل قالب CSV
                </button>
                <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#E3E8EE] bg-[#F7F9FC] hover:bg-white text-[11px] font-bold text-[#0A2540] cursor-pointer">
                  <Upload className="w-3 h-3 text-[#E86011]" />
                  اختر ملف CSV
                  <input type="file" accept=".csv,.txt" onChange={handleImportFileSelect} className="hidden" />
                </label>
              </div>
            </div>
            <textarea
              rows={7}
              value={importCsvText}
              onChange={(e) => setImportCsvText(e.target.value)}
              placeholder={'الاسم,الجوال\nمقهى مثال,0501234567\nمحمصة مثال,966551234567'}
              className="w-full rounded-lg border border-[#E3E8EE] px-3 py-2 text-xs font-mono"
            />
            <p className="text-[11px] text-[#596780]">
              جهات الاتصال الجاهزة للاستيراد: <strong className="text-[#0A2540]">{parseCsvContacts(importCsvText).length}</strong> (يُحوَّل تلقائياً 05xxxxxxxx إلى 9665xxxxxxxx ويُزال التكرار).
            </p>
          </div>

          {importSummary && (
            <div className="rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] p-3 text-xs font-bold text-[#047857]">
              {importSummary}
            </div>
          )}
        </form>
      </StripeModal>

      {/* ===================== DRAWER: LIVE CHAT PREVIEW & QUICK REPLY ===================== */}
      <StripeDrawer
        open={Boolean(activeChat)}
        onClose={() => setActiveChat(null)}
        title={activeChat ? activeChat.name : 'معاينة المحادثة'}
        subtitle={
          activeChat
            ? `العميل: +${activeChat.phone} • المستلم: ${activeChat.receiverIsRepMatched ? `المندوب ${activeChat.receiverRepName}` : activeChat.receiverOwnerName} (${activeChat.receiverDisplayPhone})`
            : undefined
        }
        footer={
          activeChat ? (
            <form onSubmit={handleSendQuickReply} className="w-full space-y-2">
              <div className="text-[10px] text-[#475569] flex items-center justify-between bg-[#F0F7FF] border border-[#DBEAFE] rounded-lg px-2.5 py-1">
                <span>
                  الرد سيُرسل من رقم:{' '}
                  <strong className="text-[#0A2540]">
                    {activeChat.receiverIsRepMatched ? `المندوب ${activeChat.receiverRepName}` : activeChat.receiverOwnerName}
                  </strong>
                </span>
                <span dir="ltr" className="font-mono font-bold text-[#1D4ED8]">
                  {activeChat.receiverDisplayPhone}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="اكتب رداً سريعاً للعميل عبر واتساب ميشات..."
                  className="flex-1 rounded-lg border border-[#E3E8EE] px-3 py-2 text-xs focus:outline-none focus:border-[#E86011]"
                />
                <button
                  type="submit"
                  disabled={replySending || !replyText.trim()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#E86011] hover:bg-[#D5520A] disabled:opacity-50 text-white text-xs font-bold shrink-0"
                >
                  {replySending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                  إرسال
                </button>
              </div>
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <a
                  href={activeChat.meachatUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[#0A2540] font-bold hover:underline"
                >
                  <ExternalLink className="w-3 h-3" />
                  فتح المحادثة الكاملة في ميشات
                </a>
                <button
                  type="button"
                  disabled={markingKey === activeChat.subscriberKey}
                  onClick={() => void handleMarkResolved(activeChat)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#ECFDF5] border border-[#A7F3D0] text-[#047857] font-bold"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  تحديد كمحلولة ✅
                </button>
              </div>
            </form>
          ) : undefined
        }
      >
        {chatLoading ? (
          <div className="py-12 text-center text-xs text-[#596780] flex flex-col items-center gap-2">
            <Loader2 className="w-5 h-5 animate-spin text-[#E86011]" />
            جاري تحميل المحادثة من ميشات...
          </div>
        ) : chatMessages.length === 0 ? (
          <div className="py-12 text-center text-xs text-[#596780]">لا توجد رسائل حديثة للعرض.</div>
        ) : (
          <div className="space-y-2.5">
            {chatMessages.map((m) => {
              const isUser = m.sender === 'user';
              return (
                <div key={m.id} className={`flex flex-col ${isUser ? 'items-start' : 'items-end'}`}>
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed space-y-1.5 ${
                      isUser
                        ? 'bg-[#F1F5F9] text-[#0F172A] rounded-tr-sm'
                        : 'bg-[#0A2540] text-white rounded-tl-sm'
                    }`}
                  >
                    {m.mediaUrl && m.type === 'image' && (
                      <a href={m.mediaUrl} target="_blank" rel="noopener noreferrer" className="block">
                        <img
                          src={m.mediaUrl}
                          alt="صورة العميل"
                          className="rounded-lg max-h-56 object-contain bg-black/5"
                        />
                      </a>
                    )}
                    {m.mediaUrl && m.type !== 'image' && (
                      <a
                        href={m.mediaUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 underline text-[11px]"
                      >
                        <ExternalLink className="w-3 h-3" />
                        فتح المرفق
                      </a>
                    )}
                    <p className="whitespace-pre-wrap break-words">{m.text}</p>
                    <div
                      className={`text-[10px] flex items-center gap-1.5 ${
                        isUser ? 'text-[#64748B]' : 'text-white/70'
                      }`}
                    >
                      <span>{isUser ? 'العميل' : m.agentName || 'المربع الفضي'}</span>
                      <span>•</span>
                      <span dir="ltr" className="font-mono">
                        {m.timeRiyadh || m.time}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </StripeDrawer>

      {/* ===================== MODAL: UPLOAD / EDIT STUDIO CONTENT ===================== */}
      <StripeModal
        open={contentModalOpen}
        onClose={() => setContentModalOpen(false)}
        maxWidthClass="max-w-3xl"
        title={editingContentId ? 'تعديل مادة في استديو المحتوى' : 'رفع مادة جديدة إلى استديو المحتوى'}
        subtitle="ارفع صورة أو فيديو (MP4 حتى 60 ميجا) مباشرة إلى Cloudflare R2، واكتب الكابشن وحدّد القنوات اللي انرفع عليها واللي باقي."
        footer={
          <>
            <button
              type="button"
              onClick={() => setContentModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-[#E3E8EE] bg-white text-xs font-semibold text-[#475569]"
            >
              إلغاء
            </button>
            <button
              type="submit"
              form="studio-content-form"
              disabled={cSaving || cUploading}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#E86011] hover:bg-[#D5520A] disabled:opacity-50 text-white text-xs font-semibold"
            >
              {cSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              حفظ في الاستديو
            </button>
          </>
        }
      >
        <form id="studio-content-form" onSubmit={handleSaveContent} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-[#0A2540] mb-1">عنوان المادة / الفيديو *</label>
              <input
                type="text"
                required
                value={cTitle}
                onChange={(e) => setCTitle(e.target.value)}
                placeholder="مثال: ريلز بوكس الجمعات الشتوي SS0128"
                className="w-full rounded-lg border border-[#E3E8EE] px-3 py-2 text-xs focus:outline-none focus:border-[#0A2540]"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-bold text-[#0A2540] mb-1">النوع</label>
                <select
                  value={cType}
                  onChange={(e) => setCType(e.target.value as MarketingContentType)}
                  className="w-full rounded-lg border border-[#E3E8EE] px-2.5 py-2 text-xs bg-white"
                >
                  {Object.entries(CONTENT_TYPE_LABELS).map(([k, lbl]) => (
                    <option key={k} value={k}>
                      {lbl}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#0A2540] mb-1">كود المنتج (SKU)</label>
                <input
                  type="text"
                  dir="ltr"
                  value={cSku}
                  onChange={(e) => setCSku(e.target.value)}
                  placeholder="SS0128"
                  className="w-full rounded-lg border border-[#E3E8EE] px-2.5 py-2 text-xs font-mono text-left"
                />
              </div>
            </div>
          </div>

          {/* Direct R2 Media Upload */}
          <div className="rounded-xl border border-[#E3E8EE] bg-[#F7F9FC] p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-bold text-[#0A2540]">ملف الصورة أو الفيديو (يرفع مباشرة على R2)</label>
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0A2540] hover:bg-[#1A365D] text-white text-xs font-semibold cursor-pointer">
                {cUploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                {cUploading ? 'جاري الرفع على R2...' : 'اختيار صورة أو فيديو (MP4)'}
                <input
                  type="file"
                  accept="image/*,video/mp4,video/webm,video/quicktime"
                  className="hidden"
                  onChange={(e) => void handleStudioFileUpload(e.target.files?.[0] || null)}
                />
              </label>
            </div>
            <input
              type="url"
              dir="ltr"
              value={cMediaUrl}
              onChange={(e) => {
                setCMediaUrl(e.target.value);
                if (/\.(mp4|webm|mov)(\?|$)/i.test(e.target.value)) setCMediaType('video');
              }}
              placeholder="أو الصق رابط ملف مباشر (https://...)"
              className="w-full rounded-lg border border-[#E3E8EE] bg-white px-3 py-2 text-xs font-mono text-left"
            />
          </div>

          {/* Per-Channel Upload Matrix */}
          <div className="rounded-xl border border-[#E3E8EE] bg-[#F7F9FC] p-3.5 space-y-2.5">
            <p className="text-xs font-bold text-[#0A2540]">القنوات المستهدفة وحالة الرفع (انرفع / لم يُرفع بعد)</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {availableStudioChannels.map((ch) => {
                const entry = cChannels[ch.id];
                const enabled = Boolean(entry);
                return (
                  <div
                    key={ch.id}
                    className={`rounded-lg border p-2.5 space-y-2 ${
                      enabled ? 'bg-white border-[#0A2540]/30' : 'bg-white/50 border-[#E3E8EE]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-2 text-xs font-bold text-[#0A2540] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={enabled}
                          onChange={(e) => {
                            setCChannels((prev) => {
                              const next = { ...prev };
                              if (e.target.checked) next[ch.id] = { status: 'pending' };
                              else delete next[ch.id];
                              return next;
                            });
                          }}
                        />
                        {ch.name}
                      </label>
                      {enabled && (
                        <select
                          value={entry.status}
                          onChange={(e) =>
                            setCChannels((prev) => ({
                              ...prev,
                              [ch.id]: { ...prev[ch.id], status: e.target.value as ChannelPublishState },
                            }))
                          }
                          className="rounded-md border border-[#E3E8EE] px-2 py-0.5 text-[11px] font-bold bg-[#F7F9FC]"
                        >
                          <option value="pending">⏳ لم يُرفع بعد</option>
                          <option value="scheduled">📅 مجدول</option>
                          <option value="uploaded">✅ تم الرفع</option>
                        </select>
                      )}
                    </div>
                    {enabled && entry.status === 'uploaded' && (
                      <input
                        type="url"
                        dir="ltr"
                        value={entry.postUrl || ''}
                        onChange={(e) =>
                          setCChannels((prev) => ({
                            ...prev,
                            [ch.id]: { ...prev[ch.id], postUrl: e.target.value },
                          }))
                        }
                        placeholder="رابط المنشور المنشور (اختياري)"
                        className="w-full rounded-md border border-[#E3E8EE] px-2 py-1 text-[11px] font-mono text-left"
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#0A2540] mb-1">الكابشن (Caption)</label>
            <textarea
              rows={4}
              value={cCaption}
              onChange={(e) => setCCaption(e.target.value)}
              placeholder="نص المنشور الكامل جاهز للنسخ والنشر..."
              className="w-full rounded-lg border border-[#E3E8EE] px-3 py-2 text-xs"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-[#0A2540] mb-1">الهاشتاقات</label>
              <input
                type="text"
                value={cHashtags}
                onChange={(e) => setCHashtags(e.target.value)}
                className="w-full rounded-lg border border-[#E3E8EE] px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#0A2540] mb-1">رابط التتبع (UTM URL)</label>
              <input
                type="url"
                dir="ltr"
                value={cUtmUrl}
                onChange={(e) => setCUtmUrl(e.target.value)}
                className="w-full rounded-lg border border-[#E3E8EE] px-3 py-2 text-xs font-mono text-left"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-[#0A2540] mb-1">اسم الحملة</label>
              <input
                type="text"
                dir="ltr"
                value={cCampaign}
                onChange={(e) => setCCampaign(e.target.value)}
                className="w-full rounded-lg border border-[#E3E8EE] px-3 py-2 text-xs font-mono text-left"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#0A2540] mb-1">حالة الاعتماد</label>
              <select
                value={cApproval}
                onChange={(e) => setCApproval(e.target.value as MarketingApprovalStatus)}
                className="w-full rounded-lg border border-[#E3E8EE] px-3 py-2 text-xs bg-white font-semibold"
              >
                <option value="pending">بانتظار اعتمادك</option>
                <option value="approved">معتمد ✅</option>
                <option value="revision">يحتاج تعديل</option>
                <option value="draft">مسودة</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-[#0A2540] mb-1">موعد النشر المقترح</label>
              <input
                type="date"
                dir="ltr"
                value={cScheduled}
                onChange={(e) => setCScheduled(e.target.value)}
                className="w-full rounded-lg border border-[#E3E8EE] px-3 py-2 text-xs font-mono text-left"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#0A2540] mb-1">ملاحظات</label>
            <input
              type="text"
              value={cNotes}
              onChange={(e) => setCNotes(e.target.value)}
              className="w-full rounded-lg border border-[#E3E8EE] px-3 py-2 text-xs"
            />
          </div>
        </form>
      </StripeModal>

      {/* ===================== DRAWER: EDIT CHANNEL (AVATAR, BIO, CAPTION) ===================== */}
      <StripeDrawer
        open={channelDrawerOpen}
        onClose={() => setChannelDrawerOpen(false)}
        title={chIsNew ? 'إضافة قناة تسويقية جديدة' : `تعديل قناة: ${chName}`}
        subtitle="إدارة صورة الأفاتار، البايو الرسمي، وقالب الكابشن والهاشتاقات."
        footer={
          <>
            {!chIsNew && (
              <button
                type="button"
                onClick={() => {
                  setChannelDrawerOpen(false);
                  void deleteEntity('channel', chId, chName);
                }}
                className="text-xs font-semibold text-[#DC2626] hover:bg-[#FEF2F2] px-3 py-2 rounded-lg"
              >
                حذف القناة
              </button>
            )}
            <div className="flex items-center gap-2 mr-auto">
              <button
                type="button"
                onClick={() => setChannelDrawerOpen(false)}
                className="px-3.5 py-2 rounded-lg border border-[#E3E8EE] bg-white text-xs font-semibold text-[#475569]"
              >
                إلغاء
              </button>
              <button
                type="submit"
                form="channel-edit-form"
                disabled={chSaving}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0A2540] text-white text-xs font-semibold"
              >
                {chSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                حفظ القناة
              </button>
            </div>
          </>
        }
      >
        <form id="channel-edit-form" onSubmit={handleSaveChannel} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-[#0A2540] mb-1">المعرّف (إنجليزي) *</label>
              <input
                type="text"
                dir="ltr"
                required
                disabled={!chIsNew}
                value={chId}
                onChange={(e) => setChId(e.target.value)}
                placeholder="instagram / snapchat"
                className="w-full rounded-lg border border-[#E3E8EE] disabled:bg-[#F1F5F9] px-3 py-2 text-xs font-mono text-left"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#0A2540] mb-1">اسم القناة *</label>
              <input
                type="text"
                required
                value={chName}
                onChange={(e) => setChName(e.target.value)}
                placeholder="إنستغرام"
                className="w-full rounded-lg border border-[#E3E8EE] px-3 py-2 text-xs"
              />
            </div>
          </div>

          {/* Avatar Upload */}
          <div className="rounded-xl border border-[#E3E8EE] bg-[#F7F9FC] p-3.5 flex items-center gap-3">
            <div className="w-14 h-14 rounded-2xl bg-[#0A2540] text-white overflow-hidden flex items-center justify-center shrink-0">
              {chAvatar ? (
                <img src={chAvatar} alt="Avatar" className="w-full h-full object-cover" />
              ) : (
                <ImageIcon className="w-5 h-5 opacity-60" />
              )}
            </div>
            <div className="flex-1 space-y-1.5 min-w-0">
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0A2540] text-white text-[11px] font-semibold cursor-pointer">
                {chUploadingAvatar ? <Loader2 className="w-3 h-3 animate-spin" /> : <Upload className="w-3 h-3" />}
                رفع صورة أفاتار جديدة
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => void handleAvatarUpload(e.target.files?.[0] || null)}
                />
              </label>
              <input
                type="url"
                dir="ltr"
                value={chAvatar}
                onChange={(e) => setChAvatar(e.target.value)}
                placeholder="رابط صورة الأفاتار"
                className="w-full rounded-lg border border-[#E3E8EE] bg-white px-2.5 py-1 text-[11px] font-mono text-left"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-[#0A2540] mb-1">اسم الحساب (Handle)</label>
              <input
                type="text"
                dir="ltr"
                value={chHandle}
                onChange={(e) => setChHandle(e.target.value)}
                placeholder="@silvsquare"
                className="w-full rounded-lg border border-[#E3E8EE] px-3 py-2 text-xs font-mono text-left"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#0A2540] mb-1">الحالة</label>
              <select
                value={chStatus}
                onChange={(e) => setChStatus(e.target.value as MarketingChannelStatus)}
                className="w-full rounded-lg border border-[#E3E8EE] px-3 py-2 text-xs bg-white font-semibold"
              >
                <option value="active">نشط</option>
                <option value="needs_update">يحتاج تحديث</option>
                <option value="paused">متوقف مؤقتاً</option>
                <option value="planned">مخطط له</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#0A2540] mb-1">رابط الحساب</label>
            <input
              type="url"
              dir="ltr"
              value={chUrl}
              onChange={(e) => setChUrl(e.target.value)}
              className="w-full rounded-lg border border-[#E3E8EE] px-3 py-2 text-xs font-mono text-left"
            />
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-xs font-bold text-[#0A2540] mb-1">المتابعون</label>
              <input
                type="number"
                dir="ltr"
                value={chFollowers}
                onChange={(e) => setChFollowers(e.target.value)}
                className="w-full rounded-lg border border-[#E3E8EE] px-2.5 py-2 text-xs font-mono text-left"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#0A2540] mb-1">المنشورات</label>
              <input
                type="number"
                dir="ltr"
                value={chPosts}
                onChange={(e) => setChPosts(e.target.value)}
                className="w-full rounded-lg border border-[#E3E8EE] px-2.5 py-2 text-xs font-mono text-left"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#0A2540] mb-1">الترتيب</label>
              <input
                type="number"
                dir="ltr"
                value={chSort}
                onChange={(e) => setChSort(e.target.value)}
                className="w-full rounded-lg border border-[#E3E8EE] px-2.5 py-2 text-xs font-mono text-left"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#0A2540] mb-1">البايو المعتمد (Bio)</label>
            <textarea
              rows={4}
              value={chBio}
              onChange={(e) => setChBio(e.target.value)}
              className="w-full rounded-lg border border-[#E3E8EE] px-3 py-2 text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#0A2540] mb-1">قالب الكابشن والهاشتاقات</label>
            <textarea
              rows={4}
              value={chCaptionTemplate}
              onChange={(e) => setChCaptionTemplate(e.target.value)}
              className="w-full rounded-lg border border-[#E3E8EE] px-3 py-2 text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#0A2540] mb-1">ملاحظات تشغيلية</label>
            <input
              type="text"
              value={chNotes}
              onChange={(e) => setChNotes(e.target.value)}
              className="w-full rounded-lg border border-[#E3E8EE] px-3 py-2 text-xs"
            />
          </div>
        </form>
      </StripeDrawer>

      {/* ===================== MODAL: READ FULL REPORT ===================== */}
      <StripeModal
        open={Boolean(readingReport)}
        onClose={() => setReadingReport(null)}
        maxWidthClass="max-w-3xl"
        title={readingReport?.title || 'التقرير'}
        subtitle={readingReport ? `${REPORT_TYPE_LABELS[readingReport.reportType]} • ${readingReport.periodLabel}` : ''}
      >
        <div className="space-y-4">
          {readingReport?.highlights && readingReport.highlights.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {readingReport.highlights.map((h, idx) => (
                <div key={idx} className="rounded-xl bg-[#F7F9FC] border border-[#E3E8EE] p-3">
                  <p className="text-[10px] text-[#596780] font-semibold">{h.label}</p>
                  <p className="text-sm font-black text-[#0A2540] mt-0.5">{h.value}</p>
                </div>
              ))}
            </div>
          )}
          <div className="rounded-xl bg-[#F7F9FC] border border-[#E3E8EE] p-5 text-xs text-[#1E293B] whitespace-pre-wrap leading-7 font-sans">
            {readingReport?.bodyMd || readingReport?.summary}
          </div>
        </div>
      </StripeModal>

      {/* ===================== MODAL: ADD/EDIT REPORT ===================== */}
      <StripeModal
        open={reportModalOpen}
        onClose={() => setReportModalOpen(false)}
        maxWidthClass="max-w-2xl"
        title={rId ? 'تعديل التقرير / النشاط' : 'إضافة تقرير أو نشاط تسويقي جديد'}
        footer={
          <>
            <button
              type="button"
              onClick={() => setReportModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-[#E3E8EE] bg-white text-xs font-semibold text-[#475569]"
            >
              إلغاء
            </button>
            <button
              type="submit"
              form="report-edit-form"
              disabled={rSaving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0A2540] text-white text-xs font-semibold"
            >
              {rSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              حفظ التقرير
            </button>
          </>
        }
      >
        <form id="report-edit-form" onSubmit={handleSaveReport} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-[#0A2540] mb-1">العنوان *</label>
            <input
              type="text"
              required
              value={rTitle}
              onChange={(e) => setRTitle(e.target.value)}
              className="w-full rounded-lg border border-[#E3E8EE] px-3 py-2 text-xs"
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-[#0A2540] mb-1">النوع</label>
              <select
                value={rType}
                onChange={(e) => setRType(e.target.value as MarketingReportType)}
                className="w-full rounded-lg border border-[#E3E8EE] px-2.5 py-2 text-xs bg-white"
              >
                {Object.entries(REPORT_TYPE_LABELS).map(([k, lbl]) => (
                  <option key={k} value={k}>
                    {lbl}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-[#0A2540] mb-1">الحالة</label>
              <select
                value={rStatus}
                onChange={(e) => setRStatus(e.target.value as MarketingReportStatus)}
                className="w-full rounded-lg border border-[#E3E8EE] px-2.5 py-2 text-xs bg-white"
              >
                <option value="published">منشور</option>
                <option value="action_needed">يتطلب قرارك</option>
                <option value="in_progress">قيد التنفيذ</option>
                <option value="completed">مكتمل ✅</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-[#0A2540] mb-1">الفترة</label>
              <input
                type="text"
                value={rPeriod}
                onChange={(e) => setRPeriod(e.target.value)}
                placeholder="ديسمبر 2026"
                className="w-full rounded-lg border border-[#E3E8EE] px-2.5 py-2 text-xs"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold text-[#0A2540] mb-1">الملخص التنفيذي</label>
            <textarea
              rows={2}
              value={rSummary}
              onChange={(e) => setRSummary(e.target.value)}
              className="w-full rounded-lg border border-[#E3E8EE] px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#0A2540] mb-1">تفاصيل التقرير</label>
            <textarea
              rows={8}
              value={rBody}
              onChange={(e) => setRBody(e.target.value)}
              className="w-full rounded-lg border border-[#E3E8EE] px-3 py-2 text-xs"
            />
          </div>
        </form>
      </StripeModal>

      {/* ===================== MODAL: EDIT GOOGLE SNAPSHOT ===================== */}
      <StripeModal
        open={Boolean(googleEditTarget)}
        onClose={() => setGoogleEditTarget(null)}
        maxWidthClass="max-w-xl"
        title={googleEditTarget ? `تحديث ${googleEditTarget.title}` : 'تحديث قوقل'}
        footer={
          <>
            <button
              type="button"
              onClick={() => setGoogleEditTarget(null)}
              className="px-4 py-2 rounded-lg border border-[#E3E8EE] bg-white text-xs font-semibold text-[#475569]"
            >
              إلغاء
            </button>
            <button
              type="submit"
              form="google-snap-form"
              disabled={gSaving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0A2540] text-white text-xs font-semibold"
            >
              {gSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              حفظ التحديث
            </button>
          </>
        }
      >
        <form id="google-snap-form" onSubmit={handleSaveGoogle} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-[#0A2540] mb-1">المعرّف / الحساب</label>
              <input
                type="text"
                dir="ltr"
                value={gAccountRef}
                onChange={(e) => setGAccountRef(e.target.value)}
                className="w-full rounded-lg border border-[#E3E8EE] px-3 py-2 text-xs font-mono text-left"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#0A2540] mb-1">الفترة</label>
              <input
                type="text"
                value={gPeriod}
                onChange={(e) => setGPeriod(e.target.value)}
                className="w-full rounded-lg border border-[#E3E8EE] px-3 py-2 text-xs"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold text-[#0A2540] mb-1">المؤشرات والأرقام (JSON)</label>
            <textarea
              rows={8}
              dir="ltr"
              value={gMetricsJson}
              onChange={(e) => setGMetricsJson(e.target.value)}
              className="w-full rounded-lg border border-[#E3E8EE] px-3 py-2 text-xs font-mono text-left"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#0A2540] mb-1">ملاحظات وتوصيات</label>
            <textarea
              rows={3}
              value={gNotes}
              onChange={(e) => setGNotes(e.target.value)}
              className="w-full rounded-lg border border-[#E3E8EE] px-3 py-2 text-xs"
            />
          </div>
        </form>
      </StripeModal>
    </div>
  );
}
