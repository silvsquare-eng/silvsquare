import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Edit3,
  ExternalLink,
  FileSpreadsheet,
  Filter,
  Loader2,
  MapPin,
  MessageCircle,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Send,
  Smartphone,
  Target,
  Trash2,
  TrendingUp,
  Upload,
  Users,
  X,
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
  type AdminRepVisit,
  type RepVisitsResponse,
  type VisitStage,
} from './AdminApi';

export const STAGE_META: Record<
  VisitStage,
  { label: string; shortLabel: string; tone: 'neutral' | 'success' | 'warning' | 'danger' | 'accent'; pillClass: string }
> = {
  assigned: {
    label: 'مهمة مسندة (بانتظار الزيارة)',
    shortLabel: 'مهمة مسندة',
    tone: 'warning',
    pillClass: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
  },
  first_visit: {
    label: 'زيارة أولى',
    shortLabel: 'زيارة أولى',
    tone: 'neutral',
    pillClass: 'bg-[#F1F5F9] text-[#475569] border-[#E2E8F0]',
  },
  interested: {
    label: 'مهتم',
    shortLabel: 'مهتم',
    tone: 'accent',
    pillClass: 'bg-[#FFF3EB] text-[#C2410C] border-[#FED7AA]',
  },
  samples: {
    label: 'أخذ عينات',
    shortLabel: 'أخذ عينات',
    tone: 'accent',
    pillClass: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]',
  },
  quoted: {
    label: 'طلب تسعيرة',
    shortLabel: 'طلب تسعيرة',
    tone: 'warning',
    pillClass: 'bg-[#F5F3FF] text-[#6D28D9] border-[#DDD6FE]',
  },
  ordered: {
    label: 'تم الطلب ✅',
    shortLabel: 'تم الطلب ✅',
    tone: 'success',
    pillClass: 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]',
  },
  declined: {
    label: 'امتنع ❌',
    shortLabel: 'امتنع ❌',
    tone: 'danger',
    pillClass: 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]',
  },
};

const STAGE_ORDER: VisitStage[] = [
  'assigned',
  'first_visit',
  'interested',
  'samples',
  'quoted',
  'ordered',
  'declined',
];

const PERIOD_OPTIONS = [
  { id: 'today', label: 'اليوم' },
  { id: '7d', label: 'آخر 7 أيام' },
  { id: 'month', label: 'هذا الشهر' },
  { id: 'all', label: 'الكل' },
] as const;

const COMMON_PRODUCTS = ['أكواب', 'بوكسات', 'أكياس', 'علب طعام/حلى', 'ورق لف', 'طباعة شعار', 'مستلزمات قهوة'];

function formatDisplayDate(dt?: string): string {
  if (!dt) return '—';
  const [datePart, timePart] = dt.split(' ');
  if (!timePart) return datePart;
  return `${datePart} • ${timePart.slice(0, 5)}`;
}

function getTodayRiyadh(): string {
  const d = new Date(Date.now() + 3 * 60 * 60 * 1000);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

export function RepVisitsCRM({
  onToast,
}: {
  onToast: (tone: 'success' | 'error', text: string) => void;
}) {
  const [period, setPeriod] = useState<'today' | '7d' | 'month' | 'all'>('all');
  const [repFilter, setRepFilter] = useState('all');
  const [districtFilter, setDistrictFilter] = useState('all');
  const [stageFilter, setStageFilter] = useState('all');
  const [hasPhoneOnly, setHasPhoneOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const [data, setData] = useState<RepVisitsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncingSheet, setSyncingSheet] = useState(false);
  const [bulkMeachatSyncing, setBulkMeachatSyncing] = useState(false);
  const [bulkMeachatProgress, setBulkMeachatProgress] = useState('');
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [sendingMeachatId, setSendingMeachatId] = useState<string | null>(null);
  const [copiedWebhook, setCopiedWebhook] = useState(false);
  const [showInsights, setShowInsights] = useState(true);

  // Assign / Add Visit Modal
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [assignMode, setAssignMode] = useState<'assigned' | 'first_visit'>('assigned');
  const [newRepSlug, setNewRepSlug] = useState('busultan');
  const [newShopName, setNewShopName] = useState('');
  const [newContactName, setNewContactName] = useState('');
  const [newDistrict, setNewDistrict] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newProduct, setNewProduct] = useState('');
  const [newFollowup, setNewFollowup] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [assignSaving, setAssignSaving] = useState(false);

  // CSV Import Modal
  const [csvModalOpen, setCsvModalOpen] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [csvImporting, setCsvImporting] = useState(false);

  // Edit Visit Drawer
  const [editingVisit, setEditingVisit] = useState<AdminRepVisit | null>(null);
  const [editShopName, setEditShopName] = useState('');
  const [editContactName, setEditContactName] = useState('');
  const [editDistrict, setEditDistrict] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editRepSlug, setEditRepSlug] = useState('');
  const [editStage, setEditStage] = useState<VisitStage>('first_visit');
  const [editProduct, setEditProduct] = useState('');
  const [editOrderValue, setEditOrderValue] = useState('');
  const [editFollowup, setEditFollowup] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editSaving, setEditSaving] = useState(false);

  const loadVisits = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ period });
      if (repFilter !== 'all') params.set('rep', repFilter);
      if (districtFilter !== 'all') params.set('district', districtFilter);
      if (stageFilter !== 'all') params.set('stage', stageFilter);
      if (hasPhoneOnly) params.set('hasPhone', '1');
      if (searchQuery.trim()) params.set('q', searchQuery.trim());

      const res = await adminFetch<RepVisitsResponse>(`/api/admin/reps-visits?${params.toString()}`);
      setData(res);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'تعذّر تحميل بيانات متابعة المندوبين.');
    } finally {
      setLoading(false);
    }
  }, [period, repFilter, districtFilter, stageFilter, hasPhoneOnly, searchQuery, onToast]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadVisits();
    }, searchQuery ? 240 : 0);
    return () => clearTimeout(t);
  }, [loadVisits, searchQuery]);

  const repOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of data?.reps || []) {
      map.set(r.slug, r.name || r.slug);
    }
    for (const sc of data?.scorecard || []) {
      if (!map.has(sc.repSlug)) map.set(sc.repSlug, sc.repName);
    }
    if (map.size === 0) {
      map.set('busultan', 'أبوسلطان');
      map.set('omar', 'عمر');
      map.set('mohammed', 'محمد');
      map.set('buamer', 'بوعامر');
      map.set('aljabri', 'الجابري');
    }
    return Array.from(map.entries()).map(([slug, name]) => ({ slug, name }));
  }, [data]);

  const todayStr = useMemo(() => getTodayRiyadh(), []);

  const handleSyncSheet = async () => {
    setSyncingSheet(true);
    try {
      const res = await adminFetch<{ ok: boolean; imported?: number; message?: string }>('/api/admin/reps-visits', {
        method: 'POST',
        body: JSON.stringify({ action: 'sync_sheet' }),
      });
      onToast('success', res.message || `تمت مزامنة ${res.imported ?? 0} زيارة بنجاح.`);
      await loadVisits();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذّرت مزامنة الشيت مباشرة.';
      onToast('error', msg);
      // If sheet is private, gently open the CSV import modal so user can paste/upload right away
      if (msg.includes('خاص') || msg.includes('CSV')) {
        setCsvModalOpen(true);
      }
    } finally {
      setSyncingSheet(false);
    }
  };

  const handleImportCsv = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!csvText.trim()) return;
    setCsvImporting(true);
    try {
      const res = await adminFetch<{ ok: boolean; imported?: number; message?: string }>('/api/admin/reps-visits', {
        method: 'POST',
        body: JSON.stringify({ action: 'import_csv', csvText }),
      });
      onToast('success', res.message || `تم استيراد ${res.imported ?? 0} زيارة بنجاح.`);
      setCsvText('');
      setCsvModalOpen(false);
      await loadVisits();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'فشل استيراد ملف CSV.');
    } finally {
      setCsvImporting(false);
    }
  };

  const handleCsvFileChange = async (file: File | null) => {
    if (!file) return;
    const text = await file.text();
    setCsvText(text);
  };

  const handleQuickStageChange = async (visit: AdminRepVisit, nextStage: VisitStage) => {
    setUpdatingId(visit.id);
    try {
      await adminFetch('/api/admin/reps-visits', {
        method: 'PATCH',
        body: JSON.stringify({ id: visit.id, stage: nextStage }),
      });
      onToast('success', `تم تحديث مرحلة «${visit.shopName}» إلى ${STAGE_META[nextStage].shortLabel}.`);
      await loadVisits();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'تعذّر تحديث المرحلة.');
    } finally {
      setUpdatingId(null);
    }
  };

  const handleBulkSyncMeachat = async () => {
    setBulkMeachatSyncing(true);
    setBulkMeachatProgress('جاري الترحيل...');
    let totalSynced = 0;
    try {
      for (let round = 0; round < 20; round++) {
        const res = await adminFetch<{
          ok: boolean;
          synced: number;
          failed: number;
          remaining: number;
          lastError?: string;
          message?: string;
        }>('/api/admin/reps-visits', {
          method: 'POST',
          body: JSON.stringify({ action: 'sync_all_meachat' }),
        });
        totalSynced += res.synced || 0;
        setBulkMeachatProgress(`تم ترحيل ${totalSynced} • متبقي ${res.remaining}`);
        if (res.remaining <= 0 || res.synced === 0) {
          onToast(
            res.failed > 0 && totalSynced === 0 ? 'error' : 'success',
            totalSynced > 0
              ? `تم ترحيل ${totalSynced} عميل إلى ميشات بالوسوم والـ 6 حقول المخصصة (جاهزين للبث) ✅`
              : res.message || 'كل العملاء مُرحّلون في ميشات بالفعل.'
          );
          break;
        }
      }
      await loadVisits();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'تعذّر الترحيل الجماعي إلى ميشات.');
    } finally {
      setBulkMeachatSyncing(false);
      setBulkMeachatProgress('');
    }
  };

  const handleSendMeachat = async (visit: AdminRepVisit) => {
    if (!visit.phone) {
      onToast('error', 'لا يوجد رقم جوال مسجل لهذا العميل.');
      return;
    }
    setSendingMeachatId(visit.id);
    try {
      const res = await adminFetch<{
        ok: boolean;
        deliveredViaWebhook: boolean;
        whatsappUrl: string;
        label: string;
        message: string;
      }>('/api/admin/reps-visits', {
        method: 'POST',
        body: JSON.stringify({ action: 'send_meachat', visitId: visit.id }),
      });
      onToast('success', res.message);
      if (!res.deliveredViaWebhook && res.whatsappUrl) {
        window.open(res.whatsappUrl, '_blank', 'noopener,noreferrer');
      }
      await loadVisits();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'تعذّر تجهيز رسالة واتساب/ميشات.');
    } finally {
      setSendingMeachatId(null);
    }
  };

  const handleDeleteVisit = async (visit: AdminRepVisit) => {
    if (!window.confirm(`هل تريد حذف زيارة «${visit.shopName}» نهائياً؟`)) return;
    setUpdatingId(visit.id);
    try {
      await adminFetch(`/api/admin/reps-visits?id=${encodeURIComponent(visit.id)}`, { method: 'DELETE' });
      onToast('success', 'تم حذف سجل الزيارة.');
      if (editingVisit?.id === visit.id) setEditingVisit(null);
      await loadVisits();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'تعذّر حذف الزيارة.');
    } finally {
      setUpdatingId(null);
    }
  };

  const openEditDrawer = (v: AdminRepVisit) => {
    setEditingVisit(v);
    setEditShopName(v.shopName);
    setEditContactName(v.contactName || '');
    setEditDistrict(v.district || '');
    setEditPhone(v.phone || '');
    setEditRepSlug(v.repSlug);
    setEditStage(v.stage);
    setEditProduct(v.requestedProduct || '');
    setEditOrderValue(v.orderValue ? String(v.orderValue) : '');
    setEditFollowup(v.nextFollowupAt || '');
    setEditNotes(v.notes || '');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingVisit) return;
    setEditSaving(true);
    try {
      await adminFetch('/api/admin/reps-visits', {
        method: 'PATCH',
        body: JSON.stringify({
          id: editingVisit.id,
          shopName: editShopName.trim(),
          contactName: editContactName.trim(),
          district: editDistrict.trim(),
          phone: editPhone.trim(),
          repSlug: editRepSlug,
          stage: editStage,
          requestedProduct: editProduct.trim(),
          orderValue: editOrderValue.trim() ? editOrderValue.trim() : null,
          nextFollowupAt: editFollowup.trim(),
          notes: editNotes.trim(),
        }),
      });
      onToast('success', 'تم حفظ تعديلات العميل والزيارة بنجاح.');
      setEditingVisit(null);
      await loadVisits();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'تعذّر حفظ التعديلات.');
    } finally {
      setEditSaving(false);
    }
  };

  const handleCreateOrAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newShopName.trim()) return;
    setAssignSaving(true);
    try {
      const res = await adminFetch<{ ok: boolean; message?: string }>('/api/admin/reps-visits', {
        method: 'POST',
        body: JSON.stringify({
          repSlug: newRepSlug,
          shopName: newShopName.trim(),
          contactName: newContactName.trim(),
          district: newDistrict.trim(),
          phone: newPhone.trim(),
          requestedProduct: newProduct.trim(),
          nextFollowupAt: newFollowup.trim(),
          notes: newNotes.trim(),
          stage: assignMode,
          assignedBy: 'الإدارة',
        }),
      });
      onToast('success', res.message || 'تم الحفظ بنجاح.');
      setAssignModalOpen(false);
      setNewShopName('');
      setNewContactName('');
      setNewDistrict('');
      setNewPhone('');
      setNewProduct('');
      setNewFollowup('');
      setNewNotes('');
      await loadVisits();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'تعذّر حفظ المهمة/الزيارة.');
    } finally {
      setAssignSaving(false);
    }
  };

  const handleCopyWebhook = async () => {
    try {
      await navigator.clipboard.writeText('https://silvsquare.com/api/rep-visits-webhook');
      setCopiedWebhook(true);
      setTimeout(() => setCopiedWebhook(false), 1800);
    } catch {
      // ignore
    }
  };

  const summary = data?.summary;
  const scorecard = data?.scorecard || [];
  const heatmap = data?.districtHeatmap || [];
  const duplicates = data?.duplicates || [];
  const items = data?.items || [];

  const activeFiltersCount =
    (repFilter !== 'all' ? 1 : 0) +
    (districtFilter !== 'all' ? 1 : 0) +
    (stageFilter !== 'all' ? 1 : 0) +
    (hasPhoneOnly ? 1 : 0) +
    (searchQuery.trim() ? 1 : 0);

  return (
    <div className="space-y-6">
      <StripePageHeader
        title="متابعة المندوبين (CRM)"
        subtitle="لوحة قياس أداء الزيارات الميدانية، تحليل الأحياء، إسناد المهام لشاشة الجوال (/rep/)، والربط مع واتساب وميشات."
        badge={
          <StripeBadge tone="success">
            <Smartphone className="w-3 h-3" />
            مربوط بشاشة الجوال (/rep/)
          </StripeBadge>
        }
        secondaryActions={
          <>
            <a
              href="/rep/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E3E8EE] bg-white hover:bg-[#F7F9FC] text-xs font-semibold text-[#0A2540] transition-colors"
            >
              <Smartphone className="w-3.5 h-3.5 text-[#E86011]" />
              شاشة الجوال
              <ExternalLink className="w-3 h-3 text-[#596780]" />
            </a>
            <button
              type="button"
              onClick={() => setCsvModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E3E8EE] bg-white hover:bg-[#F7F9FC] text-xs font-semibold text-[#0A2540] transition-colors"
            >
              <Upload className="w-3.5 h-3.5 text-[#596780]" />
              استيراد CSV
            </button>
            <button
              type="button"
              disabled={bulkMeachatSyncing || !data?.hasMeachatToken}
              onClick={() => void handleBulkSyncMeachat()}
              title="ترحيل كل العملاء الذين لديهم رقم جوال إلى ميشات بالوسوم والـ 6 حقول المخصصة للبث"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] hover:bg-[#D1FAE5] disabled:opacity-50 text-xs font-bold text-[#047857] transition-colors"
            >
              {bulkMeachatSyncing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
              {bulkMeachatSyncing
                ? bulkMeachatProgress
                : `ترحيل لميشات للبث${summary?.unsyncedMeachatCount ? ` (${summary.unsyncedMeachatCount})` : ''}`}
            </button>
            <button
              type="button"
              disabled={syncingSheet}
              onClick={() => void handleSyncSheet()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E3E8EE] bg-white hover:bg-[#F7F9FC] disabled:opacity-50 text-xs font-semibold text-[#0A2540] transition-colors"
            >
              {syncingSheet ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5 text-[#0E9F6E]" />}
              مزامنة الشيت
            </button>
          </>
        }
        primaryAction={
          <button
            type="button"
            onClick={() => {
              setAssignMode('assigned');
              if (repOptions[0]) setNewRepSlug(repOptions[0].slug);
              setAssignModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#E86011] hover:bg-[#D5520A] text-white text-xs font-semibold shadow-sm transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            إسناد زيارة جديدة
          </button>
        }
      />

      {/* Period Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-white border border-[#E3E8EE] shadow-[0_1px_2px_rgba(10,37,64,0.03)]">
          {PERIOD_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setPeriod(opt.id)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                period === opt.id
                  ? 'bg-[#0A2540] text-white shadow-xs'
                  : 'text-[#596780] hover:text-[#0A2540] hover:bg-[#F7F9FC]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 text-xs text-[#596780]">
          <button
            type="button"
            onClick={() => setShowInsights((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E3E8EE] bg-white hover:bg-[#F7F9FC] text-xs font-semibold text-[#475569]"
          >
            <MapPin className="w-3.5 h-3.5 text-[#E86011]" />
            {showInsights ? 'إخفاء تحليل الأحياء والتكرار' : 'إظهار تحليل الأحياء والتكرار'}
          </button>
          <button
            type="button"
            onClick={() => void loadVisits()}
            className="p-2 rounded-lg border border-[#E3E8EE] bg-white hover:bg-[#F7F9FC] text-[#596780]"
            title="تحديث البيانات"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* KPIs Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <StripeMetricCard
          label="إجمالي الزيارات"
          value={summary?.totalVisits ?? 0}
          hint={summary?.assignedTasks ? `+ ${summary.assignedTasks} مهمة مسندة` : 'زيارات ميدانية مكتملة'}
          icon={ClipboardCheck}
          tone="default"
          active={stageFilter === 'all' && !hasPhoneOnly}
          onClick={() => {
            setStageFilter('all');
            setHasPhoneOnly(false);
          }}
        />
        <StripeMetricCard
          label="نسبة جمع الأرقام"
          value={`${summary?.phoneRate ?? 0}%`}
          hint={`${summary?.withPhone ?? 0} رقم جوال جاهز للمتابعة`}
          icon={Phone}
          tone={(summary?.phoneRate ?? 0) >= 50 ? 'success' : 'warning'}
          active={hasPhoneOnly}
          onClick={() => setHasPhoneOnly((v) => !v)}
        />
        <StripeMetricCard
          label="تسعيرات وعينات"
          value={summary?.quotedOrSamples ?? 0}
          hint="عملاء في مرحلة العرض"
          icon={TrendingUp}
          tone="accent"
          active={stageFilter === 'quoted'}
          onClick={() => setStageFilter((prev) => (prev === 'quoted' ? 'all' : 'quoted'))}
        />
        <StripeMetricCard
          label="الطلبات المغلقة"
          value={summary?.orderedCount ?? 0}
          hint={
            summary?.totalOrderValue
              ? `${summary.totalOrderValue.toLocaleString('en-US')} ر.س (${summary.closeRate}%)`
              : `نسبة الإغلاق ${summary?.closeRate ?? 0}%`
          }
          icon={CheckCircle2}
          tone="success"
          active={stageFilter === 'ordered'}
          onClick={() => setStageFilter((prev) => (prev === 'ordered' ? 'all' : 'ordered'))}
        />
        <StripeMetricCard
          label="مهام مسندة نشطة"
          value={summary?.assignedTasks ?? 0}
          hint="تظهر في شاشة الجوال"
          icon={Target}
          tone="warning"
          active={stageFilter === 'assigned'}
          onClick={() => setStageFilter((prev) => (prev === 'assigned' ? 'all' : 'assigned'))}
        />
        <StripeMetricCard
          label="متابعات / تكرار"
          value={summary?.dueFollowups ?? 0}
          hint={`${summary?.duplicateShopsCount ?? 0} كوفي بزيارات مكررة`}
          icon={CalendarClock}
          tone={(summary?.dueFollowups ?? 0) > 0 ? 'danger' : 'default'}
        />
      </div>

      {/* Per-Rep Scorecard */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-[#0A2540] flex items-center gap-2">
            <Users className="w-4 h-4 text-[#E86011]" />
            بطاقات أداء المناديب (Scorecard من 100)
          </h2>
          {repFilter !== 'all' && (
            <button
              type="button"
              onClick={() => setRepFilter('all')}
              className="text-xs font-semibold text-[#E86011] hover:underline"
            >
              عرض جميع المناديب
            </button>
          )}
        </div>

        {scorecard.length === 0 ? (
          <div className="bg-white rounded-xl border border-dashed border-[#CBD5E1] p-8 text-center space-y-3">
            <FileSpreadsheet className="w-8 h-8 text-[#94A3B8] mx-auto" />
            <div>
              <p className="text-sm font-bold text-[#0A2540]">لا توجد زيارات مسجلة في هذه الفترة بعد</p>
              <p className="text-xs text-[#596780] mt-1">
                اضغط «مزامنة الشيت» أو «استيراد CSV» لاستيراد الـ 245 زيارة الحالية من Google Sheets، أو «إسناد زيارة جديدة» للمندوبين.
              </p>
            </div>
            <div className="flex items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setCsvModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0A2540] text-white text-xs font-semibold"
              >
                <Upload className="w-3.5 h-3.5" />
                استيراد زيارات الشيت (CSV)
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {scorecard.map((rep) => {
              const isSelected = repFilter === rep.repSlug;
              const scoreColor =
                rep.score >= 70 ? 'bg-[#0E9F6E]' : rep.score >= 45 ? 'bg-[#F59E0B]' : 'bg-[#EF4444]';
              const scoreTextColor =
                rep.score >= 70 ? 'text-[#047857]' : rep.score >= 45 ? 'text-[#B45309]' : 'text-[#B91C1C]';

              return (
                <button
                  key={rep.repSlug}
                  type="button"
                  onClick={() => setRepFilter((prev) => (prev === rep.repSlug ? 'all' : rep.repSlug))}
                  className={`text-start bg-white rounded-xl border p-4 transition-all shadow-[0_1px_2px_rgba(10,37,64,0.04)] ${
                    isSelected
                      ? 'border-[#E86011] ring-2 ring-[#E86011]/20 bg-[#FFFBF8]'
                      : 'border-[#E3E8EE] hover:border-[#CBD5E1] hover:shadow-sm'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-[#0A2540] text-white font-bold text-sm flex items-center justify-center shrink-0">
                        {rep.repName.slice(0, 2)}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#0A2540] truncate">{rep.repName}</p>
                        <p className="text-[11px] text-[#596780] font-mono truncate" dir="ltr">
                          {rep.meachatLabel}
                        </p>
                      </div>
                    </div>
                    <div className="text-left shrink-0">
                      <span className={`text-xl font-black tabular-nums ${scoreTextColor}`}>{rep.score}</span>
                      <span className="text-[11px] text-[#697386] font-semibold">/100</span>
                    </div>
                  </div>

                  {/* Score progress bar */}
                  <div className="mt-3 h-2 w-full rounded-full bg-[#F1F5F9] overflow-hidden">
                    <div className={`h-full rounded-full transition-all ${scoreColor}`} style={{ width: `${rep.score}%` }} />
                  </div>

                  <div className="mt-3.5 grid grid-cols-4 gap-2 text-center">
                    <div className="rounded-lg bg-[#F7F9FC] p-2 border border-[#F1F5F9]">
                      <p className="text-[10px] text-[#596780]">الزيارات</p>
                      <p className="text-sm font-bold text-[#0A2540] tabular-nums">{rep.totalVisits}</p>
                      <p className="text-[10px] text-[#697386]">{rep.dailyAvg}/يوم</p>
                    </div>
                    <div className="rounded-lg bg-[#F7F9FC] p-2 border border-[#F1F5F9]">
                      <p className="text-[10px] text-[#596780]">الأرقام</p>
                      <p
                        className={`text-sm font-bold tabular-nums ${
                          rep.phoneRate >= 50 ? 'text-[#047857]' : rep.phoneRate >= 25 ? 'text-[#B45309]' : 'text-[#B91C1C]'
                        }`}
                      >
                        {rep.phoneRate}%
                      </p>
                      <p className="text-[10px] text-[#697386]">{rep.withPhone} رقم</p>
                    </div>
                    <div className="rounded-lg bg-[#F7F9FC] p-2 border border-[#F1F5F9]">
                      <p className="text-[10px] text-[#596780]">تسعيرات</p>
                      <p className="text-sm font-bold text-[#6D28D9] tabular-nums">{rep.quoteRate}%</p>
                      <p className="text-[10px] text-[#697386]">{rep.quotedCount + rep.samplesCount} عميل</p>
                    </div>
                    <div className="rounded-lg bg-[#F7F9FC] p-2 border border-[#F1F5F9]">
                      <p className="text-[10px] text-[#596780]">الإغلاق</p>
                      <p className="text-sm font-bold text-[#0E9F6E] tabular-nums">{rep.closeRate}%</p>
                      <p className="text-[10px] text-[#697386]">{rep.orderedCount} طلب</p>
                    </div>
                  </div>

                  {(rep.totalOrderValue > 0 || rep.assignedCount > 0) && (
                    <div className="mt-2.5 pt-2.5 border-t border-[#F1F5F9] flex items-center justify-between text-[11px]">
                      <span className="text-[#596780]">
                        قيمة الطلبات:{' '}
                        <strong className="text-[#0A2540] tabular-nums">
                          {rep.totalOrderValue.toLocaleString('en-US')} ر.س
                        </strong>
                      </span>
                      {rep.assignedCount > 0 && (
                        <StripeBadge tone="warning">{rep.assignedCount} مهام نشطة</StripeBadge>
                      )}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* District Heatmap & Duplicate Alerts */}
      {showInsights && (heatmap.length > 0 || duplicates.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* District Heatmap */}
          <div className="lg:col-span-7 bg-white rounded-xl border border-[#E3E8EE] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[#0A2540] flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-[#E86011]" />
                  تحليل الأحياء ونسبة جمع الأرقام (Heatmap)
                </h3>
                <p className="text-[11px] text-[#596780] mt-0.5">
                  اضغط على أي حي لفلترة الجدول وعرض زياراته مباشرة.
                </p>
              </div>
              {districtFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setDistrictFilter('all')}
                  className="text-[11px] font-semibold text-[#E86011] hover:underline"
                >
                  إلغاء فلتر الحي
                </button>
              )}
            </div>

            <div className="overflow-x-auto max-h-[260px] overflow-y-auto">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-[#F7F9FC] text-[#596780] border-b border-[#E3E8EE]">
                  <tr>
                    <th className="text-right py-2 px-2.5 font-semibold">الحي</th>
                    <th className="text-center py-2 px-2 font-semibold">الزيارات</th>
                    <th className="text-center py-2 px-2 font-semibold">أرقام جوال</th>
                    <th className="text-right py-2 px-2.5 font-semibold">نسبة الجمع</th>
                    <th className="text-center py-2 px-2 font-semibold">طلبات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {heatmap.map((d) => {
                    const active = districtFilter === d.district;
                    const barColor =
                      d.phoneRate >= 70
                        ? 'bg-[#0E9F6E]'
                        : d.phoneRate >= 35
                        ? 'bg-[#F59E0B]'
                        : 'bg-[#EF4444]';
                    const badgeTone =
                      d.phoneRate >= 70 ? 'success' : d.phoneRate >= 35 ? 'warning' : 'danger';

                    return (
                      <tr
                        key={d.district}
                        onClick={() => setDistrictFilter((prev) => (prev === d.district ? 'all' : d.district))}
                        className={`cursor-pointer transition-colors ${
                          active ? 'bg-[#FFF3EB]' : 'hover:bg-[#F7F9FC]'
                        }`}
                      >
                        <td className="py-2 px-2.5 font-semibold text-[#0A2540]">{d.district}</td>
                        <td className="py-2 px-2 text-center font-bold tabular-nums">{d.totalVisits}</td>
                        <td className="py-2 px-2 text-center tabular-nums text-[#596780]">{d.withPhone}</td>
                        <td className="py-2 px-2.5">
                          <div className="flex items-center gap-2">
                            <div className="flex-1 h-1.5 bg-[#F1F5F9] rounded-full overflow-hidden min-w-[55px]">
                              <div className={`h-full rounded-full ${barColor}`} style={{ width: `${d.phoneRate}%` }} />
                            </div>
                            <StripeBadge tone={badgeTone}>{d.phoneRate}%</StripeBadge>
                          </div>
                        </td>
                        <td className="py-2 px-2 text-center tabular-nums font-semibold text-[#047857]">
                          {d.orderedCount > 0 ? d.orderedCount : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Duplicate Shop Visits Alert */}
          <div className="lg:col-span-5 bg-white rounded-xl border border-[#E3E8EE] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[#0A2540] flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-[#D97706]" />
                  تنبيه الزيارات المكررة ({duplicates.length})
                </h3>
                <p className="text-[11px] text-[#596780] mt-0.5">
                  كوفيهات تمت زيارتها أكثر من مرة في نفس الحي — اضغط للبحث عنها.
                </p>
              </div>
            </div>

            {duplicates.length === 0 ? (
              <div className="py-10 text-center text-xs text-[#596780]">
                لا توجد زيارات مكررة لنفس الكوفي في هذه الفترة 👍
              </div>
            ) : (
              <div className="space-y-2 max-h-[260px] overflow-y-auto pl-1">
                {duplicates.map((dup, idx) => (
                  <button
                    key={`${dup.shopName}-${dup.district}-${idx}`}
                    type="button"
                    onClick={() => {
                      setSearchQuery(dup.shopName);
                      setDistrictFilter(dup.district);
                    }}
                    className="w-full text-start p-2.5 rounded-lg border border-[#FDE68A] bg-[#FFFBEB]/60 hover:bg-[#FFFBEB] transition-colors flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#0A2540] truncate">{dup.shopName}</p>
                      <p className="text-[11px] text-[#697386] truncate">
                        {dup.district} • المناديب: {dup.reps.join('، ')}
                      </p>
                    </div>
                    <StripeBadge tone="warning">{dup.count} زيارات</StripeBadge>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Interactive CRM Table */}
      <section className="bg-white rounded-xl border border-[#E3E8EE] shadow-[0_1px_2px_rgba(10,37,64,0.04)] overflow-hidden">
        {/* Filters Toolbar */}
        <div className="p-4 border-b border-[#E3E8EE] bg-[#F7F9FC]/70 space-y-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[210px]">
              <Search className="w-3.5 h-3.5 text-[#596780] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="بحث باسم الكوفي، الجوال، الحي، المنتج، أو الملاحظات..."
                className="w-full rounded-lg border border-[#E3E8EE] bg-white pr-8 pl-3 py-2 text-xs focus:outline-none focus:border-[#0A2540]"
              />
            </div>

            <select
              value={repFilter}
              onChange={(e) => setRepFilter(e.target.value)}
              className="rounded-lg border border-[#E3E8EE] bg-white px-3 py-2 text-xs font-semibold text-[#0A2540] focus:outline-none focus:border-[#0A2540]"
            >
              <option value="all">كل المناديب</option>
              {repOptions.map((r) => (
                <option key={r.slug} value={r.slug}>
                  {r.name}
                </option>
              ))}
            </select>

            <select
              value={districtFilter}
              onChange={(e) => setDistrictFilter(e.target.value)}
              className="rounded-lg border border-[#E3E8EE] bg-white px-3 py-2 text-xs font-semibold text-[#0A2540] focus:outline-none focus:border-[#0A2540]"
            >
              <option value="all">كل الأحياء ({data?.districts.length ?? 0})</option>
              {(data?.districts || []).map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>

            <select
              value={stageFilter}
              onChange={(e) => setStageFilter(e.target.value)}
              className="rounded-lg border border-[#E3E8EE] bg-white px-3 py-2 text-xs font-semibold text-[#0A2540] focus:outline-none focus:border-[#0A2540]"
            >
              <option value="all">كل المراحل</option>
              {STAGE_ORDER.map((s) => (
                <option key={s} value={s}>
                  {STAGE_META[s].label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setHasPhoneOnly((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold transition-colors ${
                hasPhoneOnly
                  ? 'bg-[#0E9F6E] text-white border-[#0E9F6E]'
                  : 'bg-white text-[#475569] border-[#E3E8EE] hover:bg-[#F7F9FC]'
              }`}
            >
              <Phone className="w-3.5 h-3.5" />
              أرقام جوال فقط
            </button>

            {activeFiltersCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  setRepFilter('all');
                  setDistrictFilter('all');
                  setStageFilter('all');
                  setHasPhoneOnly(false);
                  setSearchQuery('');
                }}
                className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg text-xs font-semibold text-[#DC2626] hover:bg-[#FEF2F2]"
              >
                <X className="w-3.5 h-3.5" />
                مسح ({activeFiltersCount})
              </button>
            )}
          </div>

          <div className="flex items-center justify-between text-[11px] text-[#596780]">
            <span className="flex items-center gap-1.5">
              <Filter className="w-3.5 h-3.5" />
              عرض <strong className="text-[#0A2540] tabular-nums">{items.length}</strong> من أصل{' '}
              <strong className="text-[#0A2540] tabular-nums">{data?.totalInPeriod ?? 0}</strong> زيارة
            </span>
            <button
              type="button"
              onClick={() => void handleCopyWebhook()}
              className="inline-flex items-center gap-1 text-[11px] font-mono text-[#475569] hover:text-[#0A2540]"
              title="نسخ رابط Webhook لربط نموذج قوقل الفوري"
            >
              {copiedWebhook ? <Check className="w-3 h-3 text-[#0E9F6E]" /> : <Copy className="w-3 h-3" />}
              Webhook: /api/rep-visits-webhook
            </button>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#F7F9FC] text-[#596780] border-b border-[#E3E8EE]">
              <tr>
                <th className="text-right py-3 px-3.5 font-semibold">الكوفي / العميل</th>
                <th className="text-right py-3 px-3 font-semibold">المندوب والحي</th>
                <th className="text-right py-3 px-3 font-semibold">الجوال</th>
                <th className="text-right py-3 px-3 font-semibold">المرحلة</th>
                <th className="text-right py-3 px-3 font-semibold">المنتج / القيمة / المتابعة</th>
                <th className="text-right py-3 px-3 font-semibold">التاريخ</th>
                <th className="text-center py-3 px-3 font-semibold">إجراءات وميشات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {loading && items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-[#596780]">
                    <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-[#E86011]" />
                    جاري تحميل سجل زيارات المناديب...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-[#596780]">
                    لا توجد نتائج مطابقة للفلاتر المحددة.
                  </td>
                </tr>
              ) : (
                items.map((v) => {
                  const isDue =
                    v.nextFollowupAt &&
                    v.nextFollowupAt <= todayStr &&
                    v.stage !== 'ordered' &&
                    v.stage !== 'declined';
                  const stageStyle = STAGE_META[v.stage] || STAGE_META.first_visit;

                  return (
                    <tr key={v.id} className="hover:bg-[#F7F9FC]/80 transition-colors align-top">
                      <td className="py-3 px-3.5 max-w-[240px]">
                        <div className="flex items-start gap-2">
                          <div className="min-w-0">
                            <p className="font-bold text-[#0A2540] leading-snug">{v.shopName}</p>
                            {v.contactName && (
                              <p className="text-[11px] text-[#475569] mt-0.5">المسؤول: {v.contactName}</p>
                            )}
                            {v.notes && (
                              <p className="text-[11px] text-[#697386] mt-0.5 line-clamp-2" title={v.notes}>
                                {v.notes}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        <p className="font-semibold text-[#0A2540]">{v.repName}</p>
                        <p className="text-[11px] text-[#596780] flex items-center gap-1 mt-0.5">
                          <MapPin className="w-3 h-3 text-[#94A3B8]" />
                          {v.district}
                        </p>
                        {v.lat !== null && v.lng !== null && (
                          <a
                            href={`https://maps.google.com/?q=${v.lat},${v.lng}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-0.5 text-[10px] text-[#2563EB] hover:underline mt-0.5"
                          >
                            موقع GPS ↗
                          </a>
                        )}
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        {v.phone ? (
                          <div className="space-y-1">
                            <a
                              href={`tel:+${v.phone}`}
                              dir="ltr"
                              className="inline-block font-mono font-bold text-[#0A2540] hover:text-[#E86011]"
                            >
                              +{v.phone}
                            </a>
                            {v.meachatStatus && v.meachatStatus !== 'none' && (
                              <div>
                                <StripeBadge tone={v.meachatStatus === 'error' ? 'danger' : 'success'}>
                                  {v.meachatStatus === 'synced' ? (
                                    <>
                                      <Check className="w-2.5 h-2.5" />
                                      مُرحّل للبث (ميشات)
                                    </>
                                  ) : v.meachatStatus === 'error' ? (
                                    'فشل ترحيل ميشات'
                                  ) : (
                                    <>
                                      <Check className="w-2.5 h-2.5" />
                                      تمت المراسلة
                                    </>
                                  )}
                                </StripeBadge>
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-[11px] text-[#94A3B8]">بدون رقم</span>
                        )}
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        <select
                          value={v.stage}
                          disabled={updatingId === v.id}
                          onChange={(e) => void handleQuickStageChange(v, e.target.value as VisitStage)}
                          className={`rounded-lg border px-2 py-1 text-[11px] font-bold cursor-pointer focus:outline-none ${stageStyle.pillClass}`}
                        >
                          {STAGE_ORDER.map((st) => (
                            <option key={st} value={st} className="bg-white text-[#0A2540]">
                              {STAGE_META[st].shortLabel}
                            </option>
                          ))}
                        </select>
                      </td>

                      <td className="py-3 px-3 max-w-[200px]">
                        <div className="space-y-1">
                          {v.requestedProduct ? (
                            <p className="text-[11px] font-semibold text-[#0A2540]">{v.requestedProduct}</p>
                          ) : (
                            <p className="text-[11px] text-[#94A3B8]">—</p>
                          )}
                          {v.orderValue ? (
                            <StripeBadge tone="success">{v.orderValue.toLocaleString('en-US')} ر.س</StripeBadge>
                          ) : null}
                          {v.nextFollowupAt && (
                            <p
                              className={`text-[10px] font-semibold flex items-center gap-1 ${
                                isDue ? 'text-[#DC2626]' : 'text-[#596780]'
                              }`}
                            >
                              <CalendarClock className="w-3 h-3" />
                              متابعة: {v.nextFollowupAt}
                            </p>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap text-[11px] text-[#596780] tabular-nums" dir="ltr">
                        {formatDisplayDate(v.visitedAt)}
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            disabled={!v.phone || sendingMeachatId === v.id}
                            onClick={() => void handleSendMeachat(v)}
                            title={
                              v.phone
                                ? `إرسال متابعة واتساب / ترحيل لميشات بوسم ${v.meachatLabel}`
                                : 'أضف رقم جوال أولاً'
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#ECFDF5] hover:bg-[#D1FAE5] disabled:opacity-40 text-[#047857] border border-[#A7F3D0] text-[11px] font-bold transition-colors"
                          >
                            {sendingMeachatId === v.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <MessageCircle className="w-3.5 h-3.5" />
                            )}
                            واتساب / ميشات
                          </button>

                          <button
                            type="button"
                            onClick={() => openEditDrawer(v)}
                            title="تعديل تفاصيل العميل والطلبية"
                            className="p-1.5 rounded-lg border border-[#E3E8EE] bg-white hover:bg-[#F1F5F9] text-[#475569]"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            disabled={updatingId === v.id}
                            onClick={() => void handleDeleteVisit(v)}
                            title="حذف"
                            className="p-1.5 rounded-lg border border-[#E3E8EE] bg-white hover:bg-[#FEF2F2] hover:border-[#FECACA] text-[#DC2626]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Modal 1: Assign Task to Rep Mobile Screen / Add Visit */}
      <StripeModal
        open={assignModalOpen}
        onClose={() => setAssignModalOpen(false)}
        maxWidthClass="max-w-xl"
        title="إسناد زيارة لمندوب أو تسجيل زيارة جديدة"
        subtitle="المهام المسندة تنزل فوراً في تبويب «اليوم» داخل شاشة جوال المندوب (/rep/)."
        footer={
          <>
            <button
              type="button"
              onClick={() => setAssignModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-[#E3E8EE] bg-white text-xs font-semibold text-[#475569]"
            >
              إلغاء
            </button>
            <button
              type="submit"
              form="assign-visit-form"
              disabled={assignSaving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#E86011] hover:bg-[#D5520A] disabled:opacity-50 text-white text-xs font-semibold"
            >
              {assignSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              {assignMode === 'assigned' ? 'إرسال المهمة لشاشة المندوب' : 'حفظ الزيارة في الـ CRM'}
            </button>
          </>
        }
      >
        <form id="assign-visit-form" onSubmit={handleCreateOrAssign} className="space-y-4">
          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#F1F5F9]">
            <button
              type="button"
              onClick={() => setAssignMode('assigned')}
              className={`py-2 rounded-lg text-xs font-bold transition-colors ${
                assignMode === 'assigned' ? 'bg-white text-[#0A2540] shadow-xs' : 'text-[#596780]'
              }`}
            >
              📌 إسناد مهمة لمندوب (تظهر بجواله)
            </button>
            <button
              type="button"
              onClick={() => setAssignMode('first_visit')}
              className={`py-2 rounded-lg text-xs font-bold transition-colors ${
                assignMode === 'first_visit' ? 'bg-white text-[#0A2540] shadow-xs' : 'text-[#596780]'
              }`}
            >
              ✅ تسجيل زيارة تمت بالفعل
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#0A2540] mb-1">المندوب *</label>
              <select
                value={newRepSlug}
                onChange={(e) => setNewRepSlug(e.target.value)}
                required
                className="w-full rounded-lg border border-[#E3E8EE] px-3 py-2 text-xs font-semibold bg-white focus:outline-none focus:border-[#0A2540]"
              >
                {repOptions.map((r) => (
                  <option key={r.slug} value={r.slug}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0A2540] mb-1">اسم الكوفي / المحل *</label>
              <input
                type="text"
                value={newShopName}
                onChange={(e) => setNewShopName(e.target.value)}
                placeholder="مثال: كوفي مذاق الشرقية"
                required
                className="w-full rounded-lg border border-[#E3E8EE] px-3 py-2 text-xs focus:outline-none focus:border-[#0A2540]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#0A2540] mb-1">الحي</label>
              <input
                type="text"
                value={newDistrict}
                onChange={(e) => setNewDistrict(e.target.value)}
                list="crm-districts-list"
                placeholder="مثال: حي بدر، الخبر الشمالية، الراكة..."
                className="w-full rounded-lg border border-[#E3E8EE] px-3 py-2 text-xs focus:outline-none focus:border-[#0A2540]"
              />
              <datalist id="crm-districts-list">
                {(data?.districts || []).map((d) => (
                  <option key={d} value={d} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0A2540] mb-1">رقم الجوال (اختياري)</label>
              <input
                type="tel"
                dir="ltr"
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
                placeholder="05xxxxxxxx"
                className="w-full rounded-lg border border-[#E3E8EE] px-3 py-2 text-xs font-mono text-left focus:outline-none focus:border-[#0A2540]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#0A2540] mb-1">اسم المسؤول (اختياري)</label>
              <input
                type="text"
                value={newContactName}
                onChange={(e) => setNewContactName(e.target.value)}
                placeholder="مثال: أبو فهد"
                className="w-full rounded-lg border border-[#E3E8EE] px-3 py-2 text-xs focus:outline-none focus:border-[#0A2540]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0A2540] mb-1">تاريخ المتابعة / التنفيذ</label>
              <input
                type="date"
                dir="ltr"
                value={newFollowup}
                onChange={(e) => setNewFollowup(e.target.value)}
                className="w-full rounded-lg border border-[#E3E8EE] px-3 py-2 text-xs font-mono text-left focus:outline-none focus:border-[#0A2540]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0A2540] mb-1">المنتجات المطلوبة</label>
            <input
              type="text"
              value={newProduct}
              onChange={(e) => setNewProduct(e.target.value)}
              placeholder="مثال: أكواب ورقية دبل وول + بوكسات حلى"
              className="w-full rounded-lg border border-[#E3E8EE] px-3 py-2 text-xs focus:outline-none focus:border-[#0A2540]"
            />
            <div className="flex flex-wrap gap-1.5 mt-2">
              {COMMON_PRODUCTS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() =>
                    setNewProduct((prev) =>
                      prev.includes(p) ? prev : prev ? `${prev}، ${p}` : p
                    )
                  }
                  className="px-2 py-1 rounded-md bg-[#F7F9FC] hover:bg-[#FFF3EB] border border-[#E3E8EE] text-[11px] font-medium text-[#475569]"
                >
                  + {p}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0A2540] mb-1">توجيهات / ملاحظات للمندوب</label>
            <textarea
              rows={3}
              value={newNotes}
              onChange={(e) => setNewNotes(e.target.value)}
              placeholder="مثال: عميل تواصل معنا على ميشات ويحتاج عينات بوكسات 12 أونص..."
              className="w-full rounded-lg border border-[#E3E8EE] px-3 py-2 text-xs focus:outline-none focus:border-[#0A2540]"
            />
          </div>
        </form>
      </StripeModal>

      {/* Modal 2: CSV Import */}
      <StripeModal
        open={csvModalOpen}
        onClose={() => setCsvModalOpen(false)}
        maxWidthClass="max-w-2xl"
        title="استيراد زيارات نموذج قوقل (CSV)"
        subtitle="ارفع ملف CSV المصدّر من شيت «بيانات المندوبين» أو الصقه هنا — النظام ينظّف الأحياء والأرقام ويمنع التكرار تلقائياً."
        footer={
          <>
            <button
              type="button"
              onClick={() => setCsvModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-[#E3E8EE] bg-white text-xs font-semibold text-[#475569]"
            >
              إغلاق
            </button>
            <button
              type="submit"
              form="csv-import-form"
              disabled={csvImporting || !csvText.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0A2540] hover:bg-[#1A365D] disabled:opacity-50 text-white text-xs font-semibold"
            >
              {csvImporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
              استيراد وتحديث بدون تكرار
            </button>
          </>
        }
      >
        <form id="csv-import-form" onSubmit={handleImportCsv} className="space-y-4">
          <div className="rounded-xl border border-[#E3E8EE] bg-[#F7F9FC] p-3.5 text-xs text-[#475569] space-y-1.5">
            <p className="font-bold text-[#0A2540]">كيف أصدّر ملف CSV من Google Sheets؟</p>
            <p>
              من داخل شيت <strong>بيانات المندوبين</strong> اختر: <code>ملف ← تنزيل ← قيم مفصولة بفواصل (.csv)</code> ثم ارفعه هنا، أو اربط سكربت <code>google-apps-script-rep-visits.js</code> للمزامنة الفورية مع كل إرسال جديد.
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0A2540] mb-1.5">اختر ملف CSV من جهازك</label>
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={(e) => void handleCsvFileChange(e.target.files?.[0] || null)}
              className="block w-full text-xs text-[#475569] file:ml-3 file:py-2 file:px-3.5 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-[#0A2540] file:text-white hover:file:bg-[#1A365D]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0A2540] mb-1.5">أو الصق محتوى CSV مباشرة</label>
            <textarea
              rows={8}
              dir="rtl"
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder="طابع زمني,المندوب,اسم الكوفي,الحي,رقم الجوال,ملاحظات"
              className="w-full rounded-lg border border-[#E3E8EE] px-3 py-2 text-xs font-mono focus:outline-none focus:border-[#0A2540]"
            />
          </div>
        </form>
      </StripeModal>

      {/* Drawer: Edit Visit CRM Details */}
      <StripeDrawer
        open={Boolean(editingVisit)}
        onClose={() => setEditingVisit(null)}
        title={editingVisit ? `تفاصيل العميل: ${editingVisit.shopName}` : 'تفاصيل الزيارة'}
        subtitle={editingVisit ? `${editingVisit.repName} • ${editingVisit.district}` : ''}
        footer={
          <>
            {editingVisit && (
              <button
                type="button"
                onClick={() => void handleDeleteVisit(editingVisit)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#DC2626] hover:bg-[#FEF2F2] px-3 py-2 rounded-lg"
              >
                <Trash2 className="w-3.5 h-3.5" />
                حذف
              </button>
            )}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setEditingVisit(null)}
                className="px-3.5 py-2 rounded-lg border border-[#E3E8EE] bg-white text-xs font-semibold text-[#475569]"
              >
                إلغاء
              </button>
              <button
                type="submit"
                form="edit-visit-form"
                disabled={editSaving}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0A2540] hover:bg-[#1A365D] disabled:opacity-50 text-white text-xs font-semibold"
              >
                {editSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                حفظ التعديلات
              </button>
            </div>
          </>
        }
      >
        <form id="edit-visit-form" onSubmit={handleSaveEdit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#0A2540] mb-1">اسم الكوفي / المحل</label>
              <input
                type="text"
                value={editShopName}
                onChange={(e) => setEditShopName(e.target.value)}
                required
                className="w-full rounded-lg border border-[#E3E8EE] px-3 py-2 text-xs focus:outline-none focus:border-[#0A2540]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0A2540] mb-1">المندوب المسؤول</label>
              <select
                value={editRepSlug}
                onChange={(e) => setEditRepSlug(e.target.value)}
                className="w-full rounded-lg border border-[#E3E8EE] px-3 py-2 text-xs bg-white focus:outline-none focus:border-[#0A2540]"
              >
                {repOptions.map((r) => (
                  <option key={r.slug} value={r.slug}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#0A2540] mb-1">الحي</label>
              <input
                type="text"
                value={editDistrict}
                onChange={(e) => setEditDistrict(e.target.value)}
                className="w-full rounded-lg border border-[#E3E8EE] px-3 py-2 text-xs focus:outline-none focus:border-[#0A2540]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0A2540] mb-1">المرحلة</label>
              <select
                value={editStage}
                onChange={(e) => setEditStage(e.target.value as VisitStage)}
                className="w-full rounded-lg border border-[#E3E8EE] px-3 py-2 text-xs font-semibold bg-white focus:outline-none focus:border-[#0A2540]"
              >
                {STAGE_ORDER.map((st) => (
                  <option key={st} value={st}>
                    {STAGE_META[st].label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#0A2540] mb-1">رقم الجوال</label>
              <input
                type="tel"
                dir="ltr"
                value={editPhone}
                onChange={(e) => setEditPhone(e.target.value)}
                placeholder="9665xxxxxxxx"
                className="w-full rounded-lg border border-[#E3E8EE] px-3 py-2 text-xs font-mono text-left focus:outline-none focus:border-[#0A2540]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0A2540] mb-1">اسم المسؤول</label>
              <input
                type="text"
                value={editContactName}
                onChange={(e) => setEditContactName(e.target.value)}
                className="w-full rounded-lg border border-[#E3E8EE] px-3 py-2 text-xs focus:outline-none focus:border-[#0A2540]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#0A2540] mb-1">قيمة الطلبية (ر.س)</label>
              <input
                type="number"
                dir="ltr"
                step="0.01"
                value={editOrderValue}
                onChange={(e) => setEditOrderValue(e.target.value)}
                placeholder="0"
                className="w-full rounded-lg border border-[#E3E8EE] px-3 py-2 text-xs font-mono text-left focus:outline-none focus:border-[#0A2540]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0A2540] mb-1">تاريخ المتابعة القادم</label>
              <input
                type="date"
                dir="ltr"
                value={editFollowup}
                onChange={(e) => setEditFollowup(e.target.value)}
                className="w-full rounded-lg border border-[#E3E8EE] px-3 py-2 text-xs font-mono text-left focus:outline-none focus:border-[#0A2540]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0A2540] mb-1">المنتج المطلوب</label>
            <input
              type="text"
              value={editProduct}
              onChange={(e) => setEditProduct(e.target.value)}
              placeholder="مثال: أكواب، بوكسات، أكياس"
              className="w-full rounded-lg border border-[#E3E8EE] px-3 py-2 text-xs focus:outline-none focus:border-[#0A2540]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0A2540] mb-1">الملاحظات</label>
            <textarea
              rows={4}
              value={editNotes}
              onChange={(e) => setEditNotes(e.target.value)}
              className="w-full rounded-lg border border-[#E3E8EE] px-3 py-2 text-xs focus:outline-none focus:border-[#0A2540]"
            />
          </div>
        </form>
      </StripeDrawer>
    </div>
  );
}
