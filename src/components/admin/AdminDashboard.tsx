import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  LayoutDashboard,
  Package,
  Ticket,
  Settings,
  Search,
  Plus,
  ExternalLink,
  Database,
  Printer,
  Ban,
  Check,
  Copy,
  Download,
  RefreshCw,
  Loader2,
  Menu,
  X,
  ShieldCheck,
  AlertTriangle,
  Tag,
  ChevronRight,
  ChevronLeft,
  KeyRound,
  Image as ImageIcon,
  ArrowLeftRight,
  Flame,
  Users,
  Trash2,
  QrCode,
  ArrowUp,
  ArrowDown,
  Save,
  LogOut,
  MapPin,
  Megaphone,
} from 'lucide-react';
import {
  StripeBadge,
  StripeMetricCard,
  StripePageHeader,
  StripeSwitch,
} from './AdminPrimitives';
import {
  adminFetch,
  getStoredAdminKey,
  seedCatalogsIntoD1,
  setStoredAdminKey,
  type AdminCoupon,
  type AdminProduct,
  type AdminPromotion,
  type AdminRep,
  type AdminStatus,
} from './AdminApi';
import { ProductDrawer } from './ProductDrawer';
import { CouponDrawer } from './CouponDrawer';
import { PromotionDrawer } from './PromotionDrawer';
import { RepDrawer } from './RepDrawer';
import { R2MediaStudio } from './R2MediaStudio';
import { RepVisitsCRM } from './RepVisitsCRM';
import { MarketingHub } from './MarketingHub';
import { calculateTaxBreakdown, formatSAR, resolveTaxConfig } from '@/utils/pricing';
import { SarPrice, SarSymbol } from '@/components/SarPrice';
import { SITE_CONFIG } from '@/config/site';

type NavTab = 'overview' | 'products' | 'coupons' | 'marketing' | 'crm' | 'reps' | 'media' | 'settings';

export function AdminDashboard() {
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Status & auth
  const [status, setStatus] = useState<AdminStatus | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [authRequired, setAuthRequired] = useState(false);
  const [accessSyncError, setAccessSyncError] = useState('');
  const [adminKeyInput, setAdminKeyInput] = useState(() => getStoredAdminKey());
  const [toast, setToast] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  // Bootstrap / seeding / live Sheets sync
  const [seeding, setSeeding] = useState(false);
  const [syncingSheets, setSyncingSheets] = useState(false);
  const [seedProgress, setSeedProgress] = useState<{ done: number; total: number }>({ done: 0, total: 0 });

  // Products state
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [productsTotal, setProductsTotal] = useState(0);
  const [categories, setCategories] = useState<{ category: string; count: number }[]>([]);
  const [productsLoading, setProductsLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [catalogFilter, setCatalogFilter] = useState<'all' | '1' | '2'>('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [priceFilter, setPriceFilter] = useState<'all' | 'priced' | 'unpriced'>('all');
  const [printFilter, setPrintFilter] = useState<'all' | 'printable' | 'no_print' | 'coupon_excluded'>('all');
  const [publishFilter, setPublishFilter] = useState<'all' | 'published' | 'unpublished'>('all');
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [inlinePrices, setInlinePrices] = useState<Record<string, string>>({});
  const [inlineSortOrders, setInlineSortOrders] = useState<Record<string, string>>({});
  const [tableDensity, setTableDensity] = useState<'normal' | 'large' | 'xlarge'>(() => {
    if (typeof window === 'undefined') return 'large';
    const saved = localStorage.getItem('ss_admin_table_density_v1');
    return saved === 'normal' || saved === 'large' || saved === 'xlarge' ? saved : 'large';
  });
  const [bulkPriceInput, setBulkPriceInput] = useState('');
  const [bulkBusy, setBulkBusy] = useState(false);

  const changeTableDensity = (next: 'normal' | 'large' | 'xlarge') => {
    setTableDensity(next);
    try {
      localStorage.setItem('ss_admin_table_density_v1', next);
    } catch {
      // ignore
    }
  };

  // Coupons & Automatic Offers state
  const [offersSubTab, setOffersSubTab] = useState<'promotions' | 'coupons'>('promotions');
  const [coupons, setCoupons] = useState<AdminCoupon[]>([]);
  const [couponsLoading, setCouponsLoading] = useState(false);
  const [promotions, setPromotions] = useState<AdminPromotion[]>([]);
  const [promotionsLoading, setPromotionsLoading] = useState(false);
  const [copiedCode, setCopiedCode] = useState('');

  // Sales Reps & QR Page state
  const [repsSubTab, setRepsSubTab] = useState<'reps' | 'qr'>('reps');
  const [reps, setReps] = useState<AdminRep[]>([]);
  const [repsLoading, setRepsLoading] = useState(false);
  const [qrSaving, setQrSaving] = useState(false);
  const [inlineRepQrEdits, setInlineRepQrEdits] = useState<Record<string, { qrName: string; qrRole: string }>>({});
  const repsSeedAttemptedRef = useRef(false);

  // Settings state
  const [settingsMap, setSettingsMap] = useState<Record<string, string>>({});
  const [settingsSaving, setSettingsSaving] = useState(false);

  // Drawers
  const [productDrawerOpen, setProductDrawerOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<AdminProduct | null>(null);
  const [couponDrawerOpen, setCouponDrawerOpen] = useState(false);
  const [editingCoupon, setEditingCoupon] = useState<AdminCoupon | null>(null);
  const [promotionDrawerOpen, setPromotionDrawerOpen] = useState(false);
  const [editingPromotion, setEditingPromotion] = useState<AdminPromotion | null>(null);
  const [repDrawerOpen, setRepDrawerOpen] = useState(false);
  const [editingRep, setEditingRep] = useState<AdminRep | null>(null);

  const showToast = useCallback((tone: 'success' | 'error', text: string) => {
    setToast({ tone, text });
    setTimeout(() => {
      setToast((curr) => (curr?.text === text ? null : curr));
    }, 3500);
  }, []);

  const loadStatus = useCallback(async () => {
    setStatusLoading(true);
    setAccessSyncError('');
    try {
      const data = await adminFetch<AdminStatus>('/api/admin/status');
      setStatus(data);
      setAuthRequired(false);
    } catch (err) {
      const e = err as Error & { status?: number; code?: string };
      if (e.status === 401) {
        setAuthRequired(true);
      } else if (e.code === 'ACCESS_SESSION_REQUIRED' || e.code === 'AUTH_NOT_CONFIGURED') {
        setAccessSyncError(e.message);
      } else {
        showToast('error', e.message || 'تعذّر الاتصال بخادم الإدارة.');
      }
    } finally {
      setStatusLoading(false);
    }
  }, [showToast]);

  const loadProducts = useCallback(async () => {
    if (!status?.dbBound) return;
    setProductsLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: '40',
        catalog: catalogFilter,
        category: categoryFilter,
        priceFilter,
        printFilter,
        publishFilter,
      });
      if (searchQuery.trim()) params.set('q', searchQuery.trim());

      const res = await adminFetch<{
        items: AdminProduct[];
        total: number;
        categories: { category: string; count: number }[];
      }>(`/api/admin/products?${params.toString()}`);

      setProducts(res.items || []);
      setProductsTotal(res.total || 0);
      setCategories(res.categories || []);
      setInlinePrices({});
      setInlineSortOrders({});
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذّر تحميل المنتجات.');
    } finally {
      setProductsLoading(false);
    }
  }, [status?.dbBound, page, catalogFilter, categoryFilter, priceFilter, printFilter, publishFilter, searchQuery, showToast]);

  const loadCoupons = useCallback(async () => {
    if (!status?.dbBound) return;
    setCouponsLoading(true);
    try {
      const res = await adminFetch<{ items: AdminCoupon[] }>('/api/admin/coupons');
      setCoupons(res.items || []);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذّر تحميل الكوبونات.');
    } finally {
      setCouponsLoading(false);
    }
  }, [status?.dbBound, showToast]);

  const loadPromotions = useCallback(async () => {
    if (!status?.dbBound) return;
    setPromotionsLoading(true);
    try {
      const res = await adminFetch<{ items: AdminPromotion[] }>('/api/admin/promotions');
      setPromotions(res.items || []);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذّر تحميل العروض المباشرة.');
    } finally {
      setPromotionsLoading(false);
    }
  }, [status?.dbBound, showToast]);

  const loadReps = useCallback(async () => {
    if (!status?.dbBound) return;
    setRepsLoading(true);
    try {
      const res = await adminFetch<{ items: AdminRep[] }>('/api/admin/reps');
      const items = res.items || [];
      const staticEntries = Object.entries(SITE_CONFIG.reps || {});
      if (items.length === 0 && !repsSeedAttemptedRef.current && staticEntries.length > 0) {
        repsSeedAttemptedRef.current = true;
        const seeded = await adminFetch<{ items: AdminRep[] }>('/api/admin/reps', {
          method: 'POST',
          body: JSON.stringify({
            action: 'seed',
            reps: staticEntries.map(([slug, phone]) => ({
              slug,
              name: slug === 'bumohamed' ? 'الإدارة العامة' : slug,
              phone,
              active: true,
            })),
          }),
        });
        setReps(seeded.items || []);
      } else {
        setReps(items);
      }
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذّر تحميل المندوبين.');
    } finally {
      setRepsLoading(false);
    }
  }, [status?.dbBound, showToast]);

  const loadSettings = useCallback(async () => {
    try {
      const res = await adminFetch<{ settings: Record<string, string> }>('/api/admin/settings');
      setSettingsMap(res.settings || {});
    } catch {
      // ignore if DB not bound
    }
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  useEffect(() => {
    if (!status?.dbBound) return;
    void loadCoupons();
    void loadPromotions();
    void loadReps();
    void loadSettings();
  }, [status?.dbBound, loadCoupons, loadPromotions, loadReps, loadSettings]);

  useEffect(() => {
    if (!status?.dbBound) return;
    const timer = setTimeout(() => {
      void loadProducts();
    }, 180);
    return () => clearTimeout(timer);
  }, [status?.dbBound, loadProducts]);

  const handleBootstrapSeed = async (overwriteExisting = true) => {
    setSeeding(true);
    try {
      const res = await seedCatalogsIntoD1(
        (done, total) => setSeedProgress({ done, total }),
        overwriteExisting
      );
      showToast('success', `تمت مزامنة كل المنتجات (${res.imported} منتج) إلى قاعدة البيانات بنجاح.`);
      await loadStatus();
      await loadProducts();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذّر استيراد الكتالوج.');
    } finally {
      setSeeding(false);
    }
  };

  const handleSyncFromGoogleSheets = async () => {
    setSyncingSheets(true);
    try {
      const res = await adminFetch<{ totalSynced: number; catalog1Count: number; catalog2Count: number; message?: string }>(
        '/api/admin/sync-sheets',
        { method: 'POST' }
      );
      showToast(
        'success',
        res.message || `تم سحب وتحديث ${res.totalSynced} منتج مباشرة من Google Sheets إلى قاعدة البيانات.`
      );
      await loadStatus();
      await loadProducts();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذّرت المزامنة من Google Sheets.');
    } finally {
      setSyncingSheets(false);
    }
  };

  const handleInlinePriceSave = async (product: AdminProduct) => {
    const raw = inlinePrices[product.id];
    if (raw === undefined) return;
    const trimmed = raw.trim();
    const nextPrice = trimmed ? Number(trimmed) : null;
    if (trimmed && (!Number.isFinite(nextPrice) || (nextPrice as number) <= 0)) {
      showToast('error', 'أدخل رقماً صحيحاً أكبر من صفر.');
      return;
    }
    if (nextPrice === product.base_price) return;

    try {
      await adminFetch('/api/admin/products', {
        method: 'PATCH',
        body: JSON.stringify({ id: product.id, patch: { base_price: nextPrice } }),
      });
      setProducts((prev) =>
        prev.map((p) => (p.id === product.id ? { ...p, base_price: nextPrice } : p))
      );
      showToast('success', `تم حفظ سعر ${product.id} فوراً.`);
      void loadStatus();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذّر حفظ السعر.');
    }
  };

  const handleToggleProductFlag = async (
    product: AdminProduct,
    field: 'printable' | 'coupon_excluded' | 'active',
    value: boolean
  ) => {
    try {
      await adminFetch('/api/admin/products', {
        method: 'PATCH',
        body: JSON.stringify({ id: product.id, patch: { [field]: value } }),
      });
      setProducts((prev) =>
        prev.map((p) => (p.id === product.id ? { ...p, [field]: value } : p))
      );
      const msg =
        field === 'active'
          ? value
            ? `تم نشر ${product.id} في المتجر.`
            : `تم إيقاف نشر ${product.id} (مسودة).`
          : `تم تحديث ${product.id} فوراً.`;
      showToast('success', msg);
      void loadStatus();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذّر التحديث.');
    }
  };

  const handleInlineSortOrderSave = async (product: AdminProduct) => {
    const raw = inlineSortOrders[product.id];
    if (raw === undefined) return;
    const trimmed = raw.trim();
    const nextOrder = Math.round(Number(trimmed));
    if (!trimmed || !Number.isFinite(nextOrder) || nextOrder < 1) {
      showToast('error', 'رقم الترتيب لازم يكون 1 أو أكبر.');
      setInlineSortOrders((prev) => {
        const next = { ...prev };
        delete next[product.id];
        return next;
      });
      return;
    }
    if (nextOrder === product.sort_order) return;

    try {
      await adminFetch('/api/admin/products', {
        method: 'PATCH',
        body: JSON.stringify({ id: product.id, patch: { sort_order: nextOrder } }),
      });
      showToast('success', `تم تعديل ترتيب ${product.name} إلى رقم ${nextOrder}.`);
      await loadProducts();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذّر حفظ رقم الترتيب.');
    }
  };

  const handleMoveProductOrder = async (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= products.length) return;
    const current = products[index];
    const neighbor = products[targetIdx];
    if (!current || !neighbor || current.catalog_group !== neighbor.catalog_group) return;

    const currentOrder = current.sort_order > 0 ? current.sort_order : index + 1;
    let neighborOrder = neighbor.sort_order > 0 ? neighbor.sort_order : targetIdx + 1;
    if (currentOrder === neighborOrder) {
      neighborOrder = direction < 0 ? Math.max(1, currentOrder - 1) : currentOrder + 1;
    }

    try {
      await adminFetch('/api/admin/products', {
        method: 'PATCH',
        body: JSON.stringify({
          orders: [
            { id: current.id, sort_order: neighborOrder },
            { id: neighbor.id, sort_order: currentOrder },
          ],
        }),
      });
      await loadProducts();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذّر تغيير الترتيب.');
    }
  };

  const handleMoveProductCatalog = async (product: AdminProduct) => {
    const nextGroup = product.catalog_group === 2 ? 1 : 2;
    try {
      await adminFetch('/api/admin/products', {
        method: 'PATCH',
        body: JSON.stringify({ id: product.id, patch: { catalog_group: nextGroup } }),
      });
      showToast(
        'success',
        `تم نقل ${product.id} إلى آخر ${nextGroup === 1 ? 'الكتالوج الأساسي' : 'كتالوج الجملة'} فوراً.`
      );
      void loadStatus();
      await loadProducts();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذّر نقل المنتج.');
    }
  };

  const handleBulkPatch = async (patch: Record<string, unknown>, successMsg: string) => {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    try {
      await adminFetch('/api/admin/products', {
        method: 'PATCH',
        body: JSON.stringify({ ids: selectedIds, patch }),
      });
      showToast('success', `${successMsg} (${selectedIds.length} منتج)`);
      setSelectedIds([]);
      setBulkPriceInput('');
      await Promise.all([loadProducts(), loadStatus()]);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذّر التحديث الجماعي.');
    } finally {
      setBulkBusy(false);
    }
  };

  const handleCreateCouponFromSelection = () => {
    if (selectedIds.length === 0) return;
    setEditingCoupon({
      code: '',
      type: 'percent',
      value: 10,
      scope: 'selected',
      minOrder: null,
      maxDiscount: null,
      includedProducts: [...selectedIds],
      includedCategories: [],
      excludedProducts: [],
      expiresAt: '',
      active: true,
      label: '',
      note: '',
    });
    setCouponDrawerOpen(true);
  };

  const handleCreatePromotionFromSelection = () => {
    if (selectedIds.length === 0) return;
    setEditingPromotion({
      id: '',
      name: '',
      badgeText: '',
      type: 'percent',
      value: 15,
      maxDiscount: null,
      scope: 'selected',
      includedProducts: [...selectedIds],
      includedCategories: [],
      excludedProducts: [],
      startsAt: '',
      endsAt: '',
      active: true,
      priority: 10,
      stackableWithCoupon: false,
    });
    setPromotionDrawerOpen(true);
  };

  const handleTogglePromotionActive = async (promo: AdminPromotion, nextActive: boolean) => {
    try {
      await adminFetch('/api/admin/promotions', {
        method: 'POST',
        body: JSON.stringify({ ...promo, active: nextActive }),
      });
      setPromotions((prev) =>
        prev.map((p) => (p.id === promo.id ? { ...p, active: nextActive } : p))
      );
      showToast('success', nextActive ? `تم تفعيل العرض: ${promo.name}` : `تم إيقاف العرض: ${promo.name}`);
      void loadStatus();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذّر تحديث العرض.');
    }
  };

  const handleSaveInlineRepQr = async (rep: AdminRep, silent = false) => {
    const draft = inlineRepQrEdits[rep.slug];
    if (!draft) return;
    const nextQrName = draft.qrName.trim();
    const nextQrRole = draft.qrRole.trim() || 'مستشار المبيعات';
    const currentEffectiveQrName = rep.qrName || rep.name || 'فريق المبيعات';
    if (nextQrName === currentEffectiveQrName && nextQrRole === (rep.qrRole || 'مستشار المبيعات')) {
      setInlineRepQrEdits((prev) => {
        const next = { ...prev };
        delete next[rep.slug];
        return next;
      });
      return;
    }

    // Also update internal name if it was still just the raw English slug
    const nextName = !rep.name || rep.name === rep.slug ? (nextQrName || rep.name) : rep.name;

    try {
      await adminFetch('/api/admin/reps', {
        method: 'POST',
        body: JSON.stringify({ ...rep, name: nextName, qrName: nextQrName, qrRole: nextQrRole }),
      });
      setReps((prev) =>
        prev.map((r) =>
          r.slug === rep.slug ? { ...r, name: nextName, qrName: nextQrName, qrRole: nextQrRole } : r
        )
      );
      setInlineRepQrEdits((prev) => {
        const next = { ...prev };
        delete next[rep.slug];
        return next;
      });
      if (!silent) {
        showToast('success', `تم حفظ الاسم «${nextQrName || nextName}» في صفحة الباركود فوراً.`);
      }
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذّر حفظ الاسم في الباركود.');
    }
  };

  const handleToggleRepShowInQr = async (rep: AdminRep, nextShowInQr: boolean) => {
    try {
      await adminFetch('/api/admin/reps', {
        method: 'POST',
        body: JSON.stringify({ ...rep, showInQr: nextShowInQr }),
      });
      setReps((prev) =>
        prev.map((r) => (r.slug === rep.slug ? { ...r, showInQr: nextShowInQr } : r))
      );
      showToast(
        'success',
        nextShowInQr
          ? `تم إظهار ${rep.name || rep.slug} في صفحة الباركود (/qr/).`
          : `تم إخفاء ${rep.name || rep.slug} من صفحة الباركود (مع بقائه مفعّلاً).`
      );
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذّر تحديث الظهور في الباركود.');
    }
  };

  const handleMoveRepQrOrder = async (rep: AdminRep, direction: 'up' | 'down') => {
    const sorted = [...reps].sort((a, b) => (a.qrOrder - b.qrOrder) || a.slug.localeCompare(b.slug));
    const idx = sorted.findIndex((r) => r.slug === rep.slug);
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (idx < 0 || swapIdx < 0 || swapIdx >= sorted.length) return;

    const target = sorted[swapIdx];
    const orderA = (swapIdx + 1) * 10;
    const orderB = (idx + 1) * 10;
    try {
      await Promise.all([
        adminFetch('/api/admin/reps', {
          method: 'POST',
          body: JSON.stringify({ ...rep, qrOrder: orderA }),
        }),
        adminFetch('/api/admin/reps', {
          method: 'POST',
          body: JSON.stringify({ ...target, qrOrder: orderB }),
        }),
      ]);
      setReps((prev) =>
        prev
          .map((r) => {
            if (r.slug === rep.slug) return { ...r, qrOrder: orderA };
            if (r.slug === target.slug) return { ...r, qrOrder: orderB };
            return r;
          })
          .sort((a, b) => (Number(b.active) - Number(a.active)) || (a.qrOrder - b.qrOrder) || a.slug.localeCompare(b.slug))
      );
      showToast('success', 'تم تحديث ترتيب الظهور في صفحة الباركود.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذّر تحديث الترتيب.');
    }
  };

  const handleSaveQrSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setQrSaving(true);
    try {
      // Flush any unsaved inline rep name/role edits together with page settings
      const pendingSlugs = Object.keys(inlineRepQrEdits);
      for (const slug of pendingSlugs) {
        const targetRep = reps.find((r) => r.slug === slug);
        if (targetRep) {
          await handleSaveInlineRepQr(targetRep, true);
        }
      }

      await adminFetch('/api/admin/settings', {
        method: 'POST',
        body: JSON.stringify({
          settings: {
            'qr.title': settingsMap['qr.title'] || 'المربع الفضي للتعبئة والتغليف',
            'qr.subtitle': settingsMap['qr.subtitle'] || '',
            'qr.show_catalog_btn': settingsMap['qr.show_catalog_btn'] ?? 'true',
            'qr.catalog_btn_text': settingsMap['qr.catalog_btn_text'] || 'تصفح كتالوج المنتجات',
            'qr.show_sales_section': settingsMap['qr.show_sales_section'] ?? 'true',
            'qr.sales_title': settingsMap['qr.sales_title'] || 'فريق المبيعات',
            'qr.show_management_section': settingsMap['qr.show_management_section'] ?? 'true',
            'qr.management_title': settingsMap['qr.management_title'] || 'الإدارة',
            'qr.management_name': settingsMap['qr.management_name'] || 'فريق الإدارة',
            'qr.management_role': settingsMap['qr.management_role'] || 'الإدارة العامة',
            'qr.management_phone': settingsMap['qr.management_phone'] || '966546602454',
            'qr.show_social_section': settingsMap['qr.show_social_section'] ?? 'true',
            'qr.social_website': settingsMap['qr.social_website'] ?? '/',
            'qr.social_email': settingsMap['qr.social_email'] ?? '',
            'qr.social_maps': settingsMap['qr.social_maps'] ?? '',
            'qr.social_instagram': settingsMap['qr.social_instagram'] ?? '',
            'qr.social_facebook': settingsMap['qr.social_facebook'] ?? '',
            'qr.social_tiktok': settingsMap['qr.social_tiktok'] ?? '',
            'qr.show_sticky_footer': settingsMap['qr.show_sticky_footer'] ?? 'true',
          },
        }),
      });
      showToast('success', 'تم حفظ إعدادات صفحة الباركود (/qr/) وتطبيقها فوراً.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذّر حفظ إعدادات صفحة الباركود.');
    } finally {
      setQrSaving(false);
    }
  };

  const handleToggleRepActive = async (rep: AdminRep, nextActive: boolean) => {
    try {
      await adminFetch('/api/admin/reps', {
        method: 'POST',
        body: JSON.stringify({ ...rep, active: nextActive }),
      });
      setReps((prev) =>
        prev.map((r) => (r.slug === rep.slug ? { ...r, active: nextActive } : r))
      );
      showToast(
        'success',
        nextActive ? `تم تفعيل المندوب ${rep.name || rep.slug} فوراً.` : `تم إيقاف المندوب ${rep.name || rep.slug} فوراً.`
      );
      void loadStatus();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذّر تحديث حالة المندوب.');
    }
  };

  const handleDeleteRep = async (rep: AdminRep) => {
    try {
      await adminFetch(`/api/admin/reps?slug=${encodeURIComponent(rep.slug)}`, { method: 'DELETE' });
      setReps((prev) => prev.filter((r) => r.slug !== rep.slug));
      showToast('success', `تم حذف المندوب ${rep.name || rep.slug}.`);
      void loadStatus();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذّر حذف المندوب.');
    }
  };

  const handleSeedStaticReps = async () => {
    const staticEntries = Object.entries(SITE_CONFIG.reps || {});
    if (staticEntries.length === 0) return;
    try {
      const seeded = await adminFetch<{ items: AdminRep[] }>('/api/admin/reps', {
        method: 'POST',
        body: JSON.stringify({
          action: 'seed',
          reps: staticEntries.map(([slug, phone]) => ({
            slug,
            name: slug === 'bumohamed' ? 'الإدارة العامة' : slug,
            phone,
            active: true,
          })),
        }),
      });
      setReps(seeded.items || []);
      showToast('success', 'تم استيراد المندوبين المسجلين بنجاح.');
      void loadStatus();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذّر استيراد المندوبين.');
    }
  };

  const handleToggleCouponActive = async (coupon: AdminCoupon, nextActive: boolean) => {
    try {
      await adminFetch('/api/admin/coupons', {
        method: 'POST',
        body: JSON.stringify({ ...coupon, active: nextActive }),
      });
      setCoupons((prev) =>
        prev.map((c) => (c.code === coupon.code ? { ...c, active: nextActive } : c))
      );
      showToast('success', nextActive ? `تم تفعيل الكوبون ${coupon.code}` : `تم إيقاف الكوبون ${coupon.code}`);
      void loadStatus();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذّر تحديث الكوبون.');
    }
  };

  const handleCopyLink = async (text: string, tag: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCode(tag);
      showToast('success', 'تم نسخ الرابط.');
      setTimeout(() => setCopiedCode(''), 2000);
    } catch {
      showToast('error', 'تعذّر النسخ التلقائي.');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSettingsSaving(true);
    try {
      await adminFetch('/api/admin/settings', {
        method: 'POST',
        body: JSON.stringify({
          settings: {
            'catalog.show_catalog2_nav': settingsMap['catalog.show_catalog2_nav'] || 'false',
            'catalog.catalog2_label_ar': settingsMap['catalog.catalog2_label_ar'] || 'كتالوج الجملة',
            'catalog.catalog2_label_en': settingsMap['catalog.catalog2_label_en'] || 'Wholesale Catalog',
            'links.whatsapp': settingsMap['links.whatsapp'] || SITE_CONFIG.links?.whatsapp || '',
            'links.phone': settingsMap['links.phone'] || SITE_CONFIG.links?.phone || '',
            'tax.enabled': settingsMap['tax.enabled'] ?? 'true',
            'tax.rate': settingsMap['tax.rate'] || '15',
            'tax.prices_include_tax': settingsMap['tax.prices_include_tax'] ?? 'true',
            'tax.show_badge': settingsMap['tax.show_badge'] ?? 'true',
          },
        }),
      });
      showToast('success', 'تم حفظ الإعدادات والضريبة بنجاح.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذّر حفظ الإعدادات.');
    } finally {
      setSettingsSaving(false);
    }
  };

  const handleExportCsv = async () => {
    try {
      const res = await adminFetch<{ items: AdminProduct[] }>('/api/admin/products?limit=200&page=1');
      const rows = [
        ['id', 'catalog_group', 'name', 'category', 'base_price', 'printable', 'coupon_excluded'],
        ...(res.items || []).map((p) => [
          p.id,
          String(p.catalog_group),
          p.name,
          p.category,
          p.base_price ?? '',
          p.printable ? 'نعم' : 'لا',
          p.coupon_excluded ? 'نعم' : 'لا',
        ]),
      ];
      const csv =
        '\uFEFF' +
        rows
          .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
          .join('\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `silvsquare-products-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('success', 'تم تنزيل ملف CSV.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذّر التصدير.');
    }
  };

  const categoryNames = useMemo(() => categories.map((c) => c.category), [categories]);
  const totalPages = Math.max(1, Math.ceil(productsTotal / 40));
  const allVisibleSelected =
    products.length > 0 && products.every((p) => selectedIds.includes(p.id));

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      const visibleSet = new Set(products.map((p) => p.id));
      setSelectedIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...products.map((p) => p.id)])));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const activePromotionsCount = status?.counts.activePromotions ?? promotions.filter((p) => p.active).length;
  const activeCouponsCount = status?.counts.activeCoupons ?? coupons.filter((c) => c.active).length;
  const activeRepsCount = status?.counts.activeReps ?? reps.filter((r) => r.active).length;

  const navItems: { id: NavTab; label: string; icon: typeof LayoutDashboard; count?: number }[] = [
    { id: 'overview', label: 'نظرة عامة', icon: LayoutDashboard },
    { id: 'products', label: 'المنتجات والأسعار', icon: Package, count: status?.counts.totalProducts },
    { id: 'coupons', label: 'العروض والكوبونات', icon: Flame, count: activePromotionsCount + activeCouponsCount },
    { id: 'marketing', label: 'مدير التسويق والاستديو', icon: Megaphone },
    { id: 'crm', label: 'متابعة المندوبين (CRM)', icon: MapPin },
    { id: 'reps', label: 'المندوبون والباركود', icon: Users, count: activeRepsCount },
    { id: 'media', label: 'مكتبة الصور', icon: ImageIcon },
    { id: 'settings', label: 'الإعدادات', icon: Settings },
  ];

  // Auth Key Gate (only when ADMIN_API_SECRET is configured without Access)
  if (authRequired) {
    return (
      <div className="min-h-[100dvh] bg-[#F7F9FC] flex items-center justify-center p-4" dir="rtl">
        <div className="w-full max-w-sm bg-white rounded-2xl border border-[#E3E8EE] shadow-sm p-6 space-y-4">
          <div className="w-11 h-11 rounded-xl bg-[#0A2540] text-white flex items-center justify-center">
            <KeyRound className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-[#0A2540]">دخول لوحة إدارة المربع الفضي</h1>
            <p className="text-xs text-[#596780] mt-1">أدخل مفتاح الإدارة للمتابعة إلى قاعدة البيانات.</p>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setStoredAdminKey(adminKeyInput);
              void loadStatus();
            }}
            className="space-y-3"
          >
            <input
              type="password"
              value={adminKeyInput}
              onChange={(e) => setAdminKeyInput(e.target.value)}
              placeholder="ADMIN_API_SECRET"
              dir="ltr"
              required
              className="w-full rounded-lg border border-[#E3E8EE] px-3 py-2.5 text-xs font-mono text-left focus:outline-none focus:border-[#0A2540]"
            />
            <button
              type="submit"
              className="w-full py-2.5 rounded-lg bg-[#0A2540] hover:bg-[#1A365D] text-white text-xs font-semibold transition-colors"
            >
              تسجيل الدخول
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] bg-[#F7F9FC] text-[#0A2540] flex" dir="rtl">
      {/* Desktop Fixed RTL Sidebar (Stripe style) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-60 lg:fixed lg:inset-y-0 lg:right-0 bg-white border-l border-[#E3E8EE] z-30">
        <div className="h-14 px-5 flex items-center gap-2.5 border-b border-[#E3E8EE]">
          <img src="/logo.jpg" alt="المربع الفضي" className="w-7 h-7 rounded-lg object-cover border border-[#E3E8EE]" />
          <div className="min-w-0">
            <p className="text-sm font-bold text-[#0A2540] truncate">المربع الفضي</p>
            <p className="text-[10px] font-medium text-[#596780]">لوحة الإدارة</p>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-[13px] font-semibold transition-colors ${
                  active
                    ? 'bg-[#FFF3EB] text-[#E86011]'
                    : 'text-[#475569] hover:bg-[#F7F9FC] hover:text-[#0A2540]'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="w-4 h-4 shrink-0" />
                  {item.label}
                </span>
                {typeof item.count === 'number' && item.count > 0 && (
                  <span
                    className={`text-[11px] tabular-nums px-1.5 py-0.5 rounded-md ${
                      active ? 'bg-[#E86011]/15 text-[#E86011]' : 'bg-[#F1F5F9] text-[#596780]'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-[#E3E8EE] space-y-2">
          <div className="px-3 py-2 rounded-lg bg-[#F7F9FC] border border-[#E3E8EE] flex items-center justify-between text-[11px]">
            <span className="flex items-center gap-1.5 font-semibold text-[#475569]">
              <Database className="w-3.5 h-3.5 text-[#0E9F6E]" />
              قاعدة البيانات
            </span>
            <StripeBadge tone={statusLoading ? 'neutral' : accessSyncError ? 'warning' : status?.dbBound ? 'success' : 'warning'}>
              {statusLoading ? 'جاري الفحص' : accessSyncError ? 'توثيق Access' : status?.dbBound ? 'متصل' : 'غير مربوط'}
            </StripeBadge>
          </div>
          <a
            href="/catalog/"
            target="_blank"
            rel="noopener noreferrer"
            className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-[#E3E8EE] text-xs font-semibold text-[#475569] hover:text-[#0A2540] hover:bg-[#F7F9FC] transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            معاينة الكتالوج
          </a>
        </div>
      </aside>

      {/* Mobile Nav Overlay */}
      {mobileNavOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div className="w-64 bg-white h-full shadow-2xl border-l border-[#E3E8EE] flex flex-col">
            <div className="h-14 px-4 flex items-center justify-between border-b border-[#E3E8EE]">
              <span className="text-sm font-bold text-[#0A2540]">إدارة المربع الفضي</span>
              <button type="button" onClick={() => setMobileNavOpen(false)} className="p-1.5 text-[#596780]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-semibold ${
                      activeTab === item.id ? 'bg-[#FFF3EB] text-[#E86011]' : 'text-[#475569]'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {item.label}
                  </button>
                );
              })}
            </nav>
          </div>
          <button
            type="button"
            aria-label="إغلاق القائمة"
            className="flex-1 bg-black/30 backdrop-blur-[1px]"
            onClick={() => setMobileNavOpen(false)}
          />
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 lg:pr-60 flex flex-col min-w-0">
        {/* Top Bar (Stripe global search + session info) */}
        <header className="sticky top-0 z-20 h-14 bg-white/95 backdrop-blur border-b border-[#E3E8EE] px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-1 max-w-lg">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="القائمة"
              className="lg:hidden p-2 rounded-lg text-[#475569] hover:bg-[#F1F5F9]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#64748B] absolute right-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                  if (activeTab !== 'products' && e.target.value.trim()) {
                    setActiveTab('products');
                  }
                }}
                placeholder="بحث سريع في المنتجات بالاسم، الكود (SKU)، أو القسم..."
                className="w-full rounded-lg border border-[#E3E8EE] bg-[#F7F9FC] focus:bg-white pr-9 pl-3 py-1.5 text-xs focus:outline-none focus:border-[#0A2540] transition-colors"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {status?.accessEmail || status?.protectedByAccess ? (
              <>
                <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] font-medium text-[#047857] bg-[#ECFDF5] border border-[#A7F3D0] px-2.5 py-1 rounded-lg">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  {status.accessEmail || 'جلسة محمية'}
                </span>
                <a
                  href="/cdn-cgi/access/logout"
                  title="تسجيل الخروج من لوحة الإدارة"
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#596780] hover:text-[#991B1B] hover:bg-[#FEF2F2] border border-[#E3E8EE] hover:border-[#FECACA] px-2.5 py-1 rounded-lg transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">خروج</span>
                </a>
              </>
            ) : status ? (
              <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] font-medium text-[#B45309] bg-[#FFFBEB] border border-[#FDE68A] px-2.5 py-1 rounded-lg">
                <AlertTriangle className="w-3.5 h-3.5" />
                حماية الدخول غير مفعّلة
              </span>
            ) : null}
          </div>
        </header>

        {/* Toast Banner */}
        {toast && (
          <div className="fixed bottom-5 left-5 z-50">
            <div
              className={`px-4 py-2.5 rounded-xl shadow-lg border text-xs font-semibold flex items-center gap-2 ${
                toast.tone === 'success'
                  ? 'bg-[#0A2540] text-white border-[#0A2540]'
                  : 'bg-[#DC2626] text-white border-[#B91C1C]'
              }`}
            >
              {toast.tone === 'success' ? <Check className="w-4 h-4 text-[#34D399]" /> : <AlertTriangle className="w-4 h-4" />}
              {toast.text}
            </div>
          </div>
        )}

        {/* Page Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1280px] w-full mx-auto space-y-6">
          {/* Cloudflare Access Split-App Session Notice */}
          {accessSyncError && (
            <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="text-sm font-bold text-[#991B1B] flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4" />
                  قاعدة البيانات سليمة — لكن جلسة التحقق منفصلة بين /admin و /api/admin
                </p>
                <p className="text-xs text-[#991B1B]/90 leading-relaxed">
                  ادمج المسارين <code className="font-mono bg-white/80 px-1 rounded">silvsquare.com/admin</code> و
                  <code className="font-mono bg-white/80 px-1 rounded">silvsquare.com/api/admin</code> داخل <strong>نفس تطبيق الحماية الواحد</strong>.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href="/api/admin/status"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#991B1B] text-white text-xs font-semibold"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  توثيق /api/admin الآن
                </a>
                <button
                  type="button"
                  onClick={() => void loadStatus()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-[#FECACA] text-[#991B1B] text-xs font-semibold"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  تحديث
                </button>
              </div>
            </div>
          )}

          {/* DB Not Bound Notice */}
          {!statusLoading && status && !status.dbBound && (
            <div className="rounded-xl bg-[#FFFBEB] border border-[#FDE68A] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <p className="text-sm font-bold text-[#92400E] flex items-center gap-2">
                  <Database className="w-4 h-4" />
                  باقي خطوة واحدة: ربط قاعدة البيانات في إعدادات الاستضافة
                </p>
                <p className="text-xs text-[#92400E]/90 leading-relaxed">
                  تأكد من ربط قاعدة البيانات <code className="font-mono bg-white/70 px-1 rounded">silvsquare-db</code> داخل إعدادات الاستضافة ثم أعد الفحص.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void loadStatus()}
                className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#92400E] text-white text-xs font-semibold"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                إعادة فحص
              </button>
            </div>
          )}

          {/* One-Click Bootstrap Banner (DB Bound but Empty) */}
          {status?.dbBound && !status.initialized && (
            <div className="rounded-xl bg-white border border-[#E86011]/40 p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <h2 className="text-base font-bold text-[#0A2540]">قاعدة البيانات متصلة وجاهزة للتهيئة</h2>
                <p className="text-xs text-[#596780]">
                  بضغطة واحدة نستورد كامل الكتالوج الحالي (1,356 منتج بالصور والأقسام وتعطيل طباعة الفلاتر) داخل قاعدة البيانات.
                </p>
                {seeding && seedProgress.total > 0 && (
                  <div className="pt-2 max-w-md">
                    <div className="h-2 rounded-full bg-[#F1F5F9] overflow-hidden">
                      <div
                        className="h-full bg-[#E86011] transition-all duration-200"
                        style={{ width: `${Math.round((seedProgress.done / seedProgress.total) * 100)}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-[#596780] mt-1 tabular-nums">
                      تم استيراد {seedProgress.done} من {seedProgress.total} منتج...
                    </p>
                  </div>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={syncingSheets || seeding}
                  onClick={() => void handleSyncFromGoogleSheets()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#E86011] hover:bg-[#D5520A] disabled:opacity-60 text-white text-xs font-bold transition-colors"
                >
                  {syncingSheets ? <Loader2 className="w-4 h-4 animate-spin" /> : <Database className="w-4 h-4" />}
                  استيراد الكل من Google Sheets الآن
                </button>
              </div>
            </div>
          )}

          {/* ===================== TAB 1: OVERVIEW ===================== */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              <StripePageHeader
                title="نظرة عامة"
                subtitle="إدارة فورية لأسعار المنتجات، العروض المباشرة، الكوبونات، المندوبين وخيارات الطباعة عبر قاعدة البيانات."
                primaryAction={
                  <button
                    type="button"
                    disabled={!status?.dbBound}
                    onClick={() => {
                      setEditingPromotion(null);
                      setPromotionDrawerOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#E86011] hover:bg-[#D5520A] disabled:opacity-50 text-white text-xs font-semibold transition-colors"
                  >
                    <Flame className="w-4 h-4" />
                    عرض مباشر جديد
                  </button>
                }
              />

              {/* Max 4 Stripe KPI Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <StripeMetricCard
                  label="إجمالي المنتجات"
                  value={status?.counts.totalProducts ?? 0}
                  hint={`الأساسي: ${status?.counts.catalog1Count ?? 0} • الجملة: ${status?.counts.catalog2Count ?? 0}`}
                  icon={Package}
                  tone="default"
                  onClick={() => {
                    setPriceFilter('all');
                    setPrintFilter('all');
                    setActiveTab('products');
                  }}
                />
                <StripeMetricCard
                  label="منتجات مسعّرة"
                  value={status?.counts.pricedCount ?? 0}
                  hint="تظهر بالريال وتحسب تلقائياً في السلة"
                  icon={Tag}
                  tone="accent"
                  onClick={() => {
                    setPriceFilter('priced');
                    setPrintFilter('all');
                    setActiveTab('products');
                  }}
                />
                <StripeMetricCard
                  label="بدون طباعة"
                  value={status?.counts.nonPrintableCount ?? 0}
                  hint="أصناف جاهزة بدون خيار طباعة شعار"
                  icon={Printer}
                  tone="warning"
                  onClick={() => {
                    setPriceFilter('all');
                    setPrintFilter('no_print');
                    setActiveTab('products');
                  }}
                />
                <StripeMetricCard
                  label="العروض والكوبونات"
                  value={activePromotionsCount + activeCouponsCount}
                  hint={`${activePromotionsCount} عرض مباشر • ${activeCouponsCount} كوبون فعّال`}
                  icon={Flame}
                  tone="success"
                  onClick={() => setActiveTab('coupons')}
                />
              </div>

              {/* Active Coupons Summary Card */}
              <div className="bg-white rounded-xl border border-[#E3E8EE] shadow-[0_1px_2px_rgba(10,37,64,0.04)] overflow-hidden">
                <div className="px-5 py-4 border-b border-[#E3E8EE] flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-bold text-[#0A2540]">أحدث الكوبونات</h2>
                    <p className="text-[11px] text-[#596780]">تتحقق فورياً على السيرفر بدون كشف الأكواد في المتصفح</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('coupons')}
                    className="text-xs font-semibold text-[#E86011] hover:underline"
                  >
                    عرض الكل
                  </button>
                </div>
                {coupons.length === 0 ? (
                  <div className="p-8 text-center space-y-2">
                    <Ticket className="w-8 h-8 text-[#CBD5E1] mx-auto" />
                    <p className="text-xs text-[#596780]">ما أضفت كوبونات بعد في قاعدة البيانات.</p>
                    <button
                      type="button"
                      disabled={!status?.dbBound}
                      onClick={() => {
                        setEditingCoupon(null);
                        setCouponDrawerOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#0A2540] text-white text-xs font-semibold disabled:opacity-50"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      إنشاء أول كوبون
                    </button>
                  </div>
                ) : (
                  <div className="divide-y divide-[#F1F5F9]">
                    {coupons.slice(0, 5).map((c) => (
                      <div
                        key={c.code}
                        className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-[#F7F9FC] transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="font-mono font-bold text-xs px-2.5 py-1 rounded-md bg-[#F1F5F9] text-[#0A2540]">
                            {c.code}
                          </span>
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[#0A2540] truncate">
                              {c.type === 'percent' ? `خصم ${c.value}%` : `خصم ${formatSAR(c.value, 'ar')}`}
                              {c.label ? ` — ${c.label}` : ''}
                            </p>
                            <p className="text-[11px] text-[#596780]">
                              {c.scope === 'all'
                                ? 'كل المنتجات'
                                : `${c.includedCategories.length} قسم • ${c.includedProducts.length} منتج`}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <StripeBadge tone={c.active ? 'success' : 'neutral'}>
                            {c.active ? 'فعّال' : 'موقّف'}
                          </StripeBadge>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingCoupon(c);
                              setCouponDrawerOpen(true);
                            }}
                            className="text-xs font-semibold text-[#475569] hover:text-[#0A2540] px-2 py-1 rounded-md hover:bg-[#E2E8F0]/50"
                          >
                            تعديل
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ===================== TAB 2: PRODUCTS & PRICING ===================== */}
          {activeTab === 'products' && (
            <div className="space-y-5">
              <StripePageHeader
                title="المنتجات والأسعار"
                subtitle="عدّل السعر مباشرة داخل الجدول أو عطّل الطباعة بضغطة واحدة — كل تعديل يظهر لايف فوراً."
                secondaryActions={
                  <button
                    type="button"
                    onClick={() => void handleExportCsv()}
                    disabled={!status?.dbBound}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E3E8EE] bg-white hover:bg-[#F7F9FC] text-xs font-semibold text-[#475569] disabled:opacity-50"
                  >
                    <Download className="w-3.5 h-3.5" />
                    تصدير CSV
                  </button>
                }
                primaryAction={
                  <button
                    type="button"
                    disabled={!status?.dbBound}
                    onClick={() => {
                      setEditingProduct(null);
                      setProductDrawerOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0A2540] hover:bg-[#1A365D] disabled:opacity-50 text-white text-xs font-semibold transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                    منتج جديد
                  </button>
                }
              />

              {/* 4 Clickable KPI Filter Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <StripeMetricCard
                  label="كل المنتجات"
                  value={status?.counts.totalProducts ?? 0}
                  active={priceFilter === 'all' && printFilter === 'all'}
                  onClick={() => {
                    setPriceFilter('all');
                    setPrintFilter('all');
                    setPage(1);
                  }}
                />
                <StripeMetricCard
                  label="مسعّرة بالريال"
                  value={status?.counts.pricedCount ?? 0}
                  tone="accent"
                  active={priceFilter === 'priced'}
                  onClick={() => {
                    setPriceFilter(priceFilter === 'priced' ? 'all' : 'priced');
                    setPrintFilter('all');
                    setPage(1);
                  }}
                />
                <StripeMetricCard
                  label="بدون طباعة"
                  value={status?.counts.nonPrintableCount ?? 0}
                  tone="warning"
                  active={printFilter === 'no_print'}
                  onClick={() => {
                    setPrintFilter(printFilter === 'no_print' ? 'all' : 'no_print');
                    setPriceFilter('all');
                    setPage(1);
                  }}
                />
                <StripeMetricCard
                  label="مستثناة من الكوبون"
                  value={status?.counts.couponExcludedCount ?? 0}
                  tone="danger"
                  active={printFilter === 'coupon_excluded'}
                  onClick={() => {
                    setPrintFilter(printFilter === 'coupon_excluded' ? 'all' : 'coupon_excluded');
                    setPriceFilter('all');
                    setPage(1);
                  }}
                />
              </div>

              {/* Filter Bar */}
              <div className="bg-white rounded-xl border border-[#E3E8EE] shadow-[0_1px_2px_rgba(10,37,64,0.04)] overflow-hidden">
                <div className="p-3.5 border-b border-[#E3E8EE] bg-[#F7F9FC]/70 flex flex-wrap items-center gap-2.5">
                  <div className="inline-flex rounded-lg bg-[#E2E8F0]/60 p-0.5 text-xs">
                    {(
                      [
                        ['all', 'الكل'],
                        ['1', 'الأساسي'],
                        ['2', 'الجملة'],
                      ] as const
                    ).map(([val, lbl]) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => {
                          setCatalogFilter(val);
                          setPage(1);
                        }}
                        className={`px-3 py-1.5 rounded-md font-semibold transition-colors ${
                          catalogFilter === val ? 'bg-white text-[#0A2540] shadow-xs' : 'text-[#596780]'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>

                  <div className="inline-flex rounded-lg bg-[#E2E8F0]/60 p-0.5 text-xs">
                    {(
                      [
                        ['all', 'الكل'],
                        ['published', 'منشور'],
                        ['unpublished', `غير منشور (${status?.counts.unpublishedCount ?? 0})`],
                      ] as const
                    ).map(([val, lbl]) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => {
                          setPublishFilter(val);
                          setPage(1);
                        }}
                        className={`px-2.5 py-1.5 rounded-md font-semibold transition-colors ${
                          publishFilter === val ? 'bg-white text-[#0A2540] shadow-xs' : 'text-[#596780]'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>

                  <select
                    value={categoryFilter}
                    onChange={(e) => {
                      setCategoryFilter(e.target.value);
                      setPage(1);
                    }}
                    className="rounded-lg border border-[#E3E8EE] bg-white px-3 py-1.5 text-xs font-medium text-[#0A2540] focus:outline-none focus:border-[#0A2540]"
                  >
                    <option value="all">جميع الأقسام ({categories.length})</option>
                    {categories.map((c) => (
                      <option key={c.category} value={c.category}>
                        {c.category} ({c.count})
                      </option>
                    ))}
                  </select>

                  {/* Row View Density Switcher (Windows-style: Normal / Large / Extra Large) */}
                  <div className="inline-flex items-center gap-1 rounded-lg bg-[#E2E8F0]/60 p-0.5 text-xs">
                    <span className="px-2 text-[11px] font-bold text-[#596780]">حجم العرض:</span>
                    {(
                      [
                        ['normal', 'عادي'],
                        ['large', 'كبير'],
                        ['xlarge', 'كبير جداً'],
                      ] as const
                    ).map(([val, lbl]) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => changeTableDensity(val)}
                        className={`px-2.5 py-1.5 rounded-md font-bold transition-colors ${
                          tableDensity === val
                            ? 'bg-[#0A2540] text-white shadow-xs'
                            : 'text-[#596780] hover:text-[#0A2540]'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>

                  <span className="mr-auto text-xs text-[#596780] tabular-nums">
                    النتائج: <strong className="text-[#0A2540]">{productsTotal}</strong>
                  </span>
                </div>

                {/* Bulk Selection Action Bar */}
                {selectedIds.length > 0 && (
                  <div className="px-4 py-2.5 bg-[#0A2540] text-white flex flex-wrap items-center gap-2.5 text-xs">
                    <span className="font-bold tabular-nums">محدّد: {selectedIds.length} منتج</span>

                    <div className="flex items-center gap-1.5 bg-white/10 rounded-lg px-2 py-1">
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={bulkPriceInput}
                        onChange={(e) => setBulkPriceInput(e.target.value)}
                        placeholder="سعر جماعي"
                        dir="ltr"
                        className="w-24 bg-white text-[#0A2540] rounded px-2 py-1 text-xs font-mono text-left focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={bulkBusy || !bulkPriceInput.trim()}
                        onClick={() =>
                          void handleBulkPatch({ base_price: Number(bulkPriceInput) }, 'تم تحديث السعر')
                        }
                        className="px-2.5 py-1 rounded bg-[#E86011] hover:bg-[#D5520A] disabled:opacity-50 font-semibold"
                      >
                        تطبيق
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={bulkBusy}
                      onClick={() => void handleBulkPatch({ catalog_group: 1 }, 'تم النقل للكتالوج الأساسي')}
                      className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 font-semibold"
                    >
                      نقل للأساسي
                    </button>
                    <button
                      type="button"
                      disabled={bulkBusy}
                      onClick={() => void handleBulkPatch({ catalog_group: 2 }, 'تم النقل لكتالوج الجملة')}
                      className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 font-semibold"
                    >
                      نقل للجملة
                    </button>
                    <button
                      type="button"
                      disabled={bulkBusy}
                      onClick={() => void handleBulkPatch({ active: true }, 'تم نشر المحدد')}
                      className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 font-semibold"
                    >
                      نشر
                    </button>
                    <button
                      type="button"
                      disabled={bulkBusy}
                      onClick={() => void handleBulkPatch({ active: false }, 'تم إلغاء نشر المحدد')}
                      className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 font-semibold"
                    >
                      إلغاء النشر
                    </button>
                    <button
                      type="button"
                      disabled={bulkBusy}
                      onClick={() => void handleBulkPatch({ printable: false }, 'تم تعطيل الطباعة')}
                      className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 font-semibold"
                    >
                      تعطيل الطباعة
                    </button>
                    <button
                      type="button"
                      disabled={bulkBusy}
                      onClick={() => void handleBulkPatch({ printable: true }, 'تم تفعيل الطباعة')}
                      className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 font-semibold"
                    >
                      تفعيل الطباعة
                    </button>
                    <button
                      type="button"
                      disabled={bulkBusy}
                      onClick={() => void handleBulkPatch({ coupon_excluded: true }, 'تم الاستثناء من الكوبونات')}
                      className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 font-semibold"
                    >
                      استثناء من الخصم
                    </button>
                    <button
                      type="button"
                      onClick={handleCreatePromotionFromSelection}
                      className="px-3 py-1.5 rounded-lg bg-[#E86011] hover:bg-[#D5520A] font-bold inline-flex items-center gap-1"
                    >
                      <Flame className="w-3.5 h-3.5" />
                      عرض مباشر للمحدد
                    </button>
                    <button
                      type="button"
                      onClick={handleCreateCouponFromSelection}
                      className="px-3 py-1.5 rounded-lg bg-[#0E9F6E] hover:bg-[#057A55] font-bold inline-flex items-center gap-1"
                    >
                      <Ticket className="w-3.5 h-3.5" />
                      إنشاء كوبون للمحدد
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedIds([])}
                      className="mr-auto text-white/75 hover:text-white text-[11px]"
                    >
                      إلغاء التحديد
                    </button>
                  </div>
                )}

                {/* Responsive Semantic Data Table (Modern Web Guidance) */}
                <div
                  tabIndex={0}
                  role="region"
                  aria-label="جدول المنتجات والأسعار"
                  className="overflow-x-auto max-h-[75vh]"
                >
                  <table className="w-full border-separate border-spacing-0 text-right">
                    <thead className="sticky top-0 z-10 bg-[#F7F9FC] text-xs font-bold text-[#596780]">
                      <tr>
                        <th className="py-3 px-3 border-b border-[#E3E8EE] w-10">
                          <input
                            type="checkbox"
                            checked={allVisibleSelected}
                            onChange={toggleSelectAllVisible}
                            aria-label="تحديد كل الظاهر"
                            className="rounded border-[#CBD5E1] w-4 h-4"
                          />
                        </th>
                        <th className="py-3 px-3 border-b border-[#E3E8EE] w-28"># الترتيب</th>
                        <th className="py-3 px-3 border-b border-[#E3E8EE]">المنتج</th>
                        <th className="py-3 px-3 border-b border-[#E3E8EE]">القسم</th>
                        <th className="py-3 px-3 border-b border-[#E3E8EE] w-36">
                          <span className="inline-flex items-center gap-1">
                            السعر (<SarSymbol />)
                          </span>
                        </th>
                        <th className="py-3 px-3 border-b border-[#E3E8EE] w-28">النشر</th>
                        <th className="py-3 px-3 border-b border-[#E3E8EE] w-28">الطباعة</th>
                        <th className="py-3 px-3 border-b border-[#E3E8EE] w-24">الكوبونات</th>
                        <th className="py-3 px-3 border-b border-[#E3E8EE] w-24">إجراء</th>
                      </tr>
                    </thead>
                    <tbody
                      className={`divide-y divide-[#F1F5F9] ${
                        tableDensity === 'xlarge'
                          ? 'text-base'
                          : tableDensity === 'large'
                            ? 'text-sm'
                            : 'text-xs'
                      }`}
                    >
                      {productsLoading ? (
                        <tr>
                          <td colSpan={9} className="py-12 text-center text-[#596780]">
                            <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2" />
                            جاري تحميل المنتجات...
                          </td>
                        </tr>
                      ) : products.length === 0 ? (
                        <tr>
                          <td colSpan={9} className="py-12 text-center text-[#596780]">
                            لا توجد منتجات مطابقة للبحث أو الفلتر.
                          </td>
                        </tr>
                      ) : (
                        products.map((p, idx) => {
                          const checked = selectedIds.includes(p.id);
                          const priceDraft =
                            inlinePrices[p.id] !== undefined
                              ? inlinePrices[p.id]
                              : p.base_price !== null && p.base_price > 0
                                ? String(p.base_price)
                                : '';
                          const sortDraft =
                            inlineSortOrders[p.id] !== undefined
                              ? inlineSortOrders[p.id]
                              : String(p.sort_order > 0 ? p.sort_order : idx + 1);
                          const optionPriceCount = p.option_prices ? Object.keys(p.option_prices).length : 0;

                          const cellPad =
                            tableDensity === 'xlarge'
                              ? 'py-5 px-3.5'
                              : tableDensity === 'large'
                                ? 'py-4 px-3'
                                : 'py-2.5 px-3';
                          const imgSize =
                            tableDensity === 'xlarge'
                              ? 'w-24 h-24 rounded-xl'
                              : tableDensity === 'large'
                                ? 'w-16 h-16 rounded-xl'
                                : 'w-10 h-10 rounded-lg';
                          const titleClass =
                            tableDensity === 'xlarge'
                              ? 'text-base font-bold leading-snug'
                              : tableDensity === 'large'
                                ? 'text-sm font-bold leading-snug'
                                : 'text-xs font-semibold';
                          const inputClass =
                            tableDensity === 'xlarge'
                              ? 'px-3 py-2 text-base font-bold'
                              : tableDensity === 'large'
                                ? 'px-2.5 py-1.5 text-sm font-semibold'
                                : 'px-2 py-1 text-xs';

                          return (
                            <tr
                              key={p.id}
                              className={`hover:bg-[#F7F9FC] transition-colors ${checked ? 'bg-[#FFF3EB]/40' : ''} ${!p.active ? 'opacity-65 bg-[#F8FAFC]' : ''}`}
                            >
                              <td className={`${cellPad} border-b border-[#F1F5F9]`}>
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleSelectOne(p.id)}
                                  aria-label={`تحديد ${p.name}`}
                                  className="rounded border-[#CBD5E1] w-4 h-4"
                                />
                              </td>
                              <td className={`${cellPad} border-b border-[#F1F5F9]`}>
                                <div className="flex items-center gap-1.5">
                                  <input
                                    type="number"
                                    min="1"
                                    step="1"
                                    dir="ltr"
                                    value={sortDraft}
                                    onChange={(e) =>
                                      setInlineSortOrders((prev) => ({ ...prev, [p.id]: e.target.value }))
                                    }
                                    onBlur={() => void handleInlineSortOrderSave(p)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                                    }}
                                    aria-label={`رقم ترتيب ${p.name}`}
                                    className={`w-16 rounded-lg border border-[#CBD5E1] hover:border-[#0A2540] focus:border-[#E86011] bg-white font-mono text-center focus:outline-none ${inputClass}`}
                                  />
                                  <div className="flex flex-col gap-0.5">
                                    <button
                                      type="button"
                                      disabled={idx === 0 || products[idx - 1]?.catalog_group !== p.catalog_group}
                                      onClick={() => void handleMoveProductOrder(idx, -1)}
                                      title="رفع صف للأعلى"
                                      className="p-1 rounded border border-[#E3E8EE] bg-white hover:bg-[#F1F5F9] disabled:opacity-30 text-[#0A2540]"
                                    >
                                      <ArrowUp className="w-3 h-3" />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={idx === products.length - 1 || products[idx + 1]?.catalog_group !== p.catalog_group}
                                      onClick={() => void handleMoveProductOrder(idx, 1)}
                                      title="إنزال صف للأسفل"
                                      className="p-1 rounded border border-[#E3E8EE] bg-white hover:bg-[#F1F5F9] disabled:opacity-30 text-[#0A2540]"
                                    >
                                      <ArrowDown className="w-3 h-3" />
                                    </button>
                                  </div>
                                </div>
                              </td>
                              <td className={`${cellPad} border-b border-[#F1F5F9]`}>
                                <div className="flex items-center gap-3.5 min-w-[260px]">
                                  {p.main_image ? (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingProduct(p);
                                        setProductDrawerOpen(true);
                                      }}
                                      className="shrink-0 group"
                                      title="اضغط لفتح نافذة تعديل المنتج"
                                    >
                                      <img
                                        src={p.main_image}
                                        alt={p.name}
                                        loading="lazy"
                                        className={`${imgSize} object-cover border border-[#E3E8EE] bg-white group-hover:ring-2 group-hover:ring-[#E86011]/40 transition-all`}
                                      />
                                    </button>
                                  ) : (
                                    <div className={`${imgSize} bg-[#F1F5F9] shrink-0`} />
                                  )}
                                  <div className="min-w-0">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingProduct(p);
                                        setProductDrawerOpen(true);
                                      }}
                                      className={`${titleClass} text-[#0A2540] hover:text-[#E86011] text-start line-clamp-2`}
                                    >
                                      {p.name}
                                    </button>
                                    <div className="flex items-center gap-2 mt-1">
                                      <span className="text-xs font-mono text-[#596780]">{p.id}</span>
                                      <button
                                        type="button"
                                        onClick={() => void handleMoveProductCatalog(p)}
                                        title={`اضغط لنقل المنتج إلى آخر ${p.catalog_group === 2 ? 'الكتالوج الأساسي' : 'كتالوج الجملة'}`}
                                        className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded border transition-colors ${
                                          p.catalog_group === 2
                                            ? 'bg-[#FFF3EB] text-[#C2410C] border-[#FED7AA] hover:bg-[#FFEDD5]'
                                            : 'bg-[#F1F5F9] text-[#475569] border-[#E2E8F0] hover:bg-[#E2E8F0]'
                                        }`}
                                      >
                                        {p.catalog_group === 2 ? 'جملة' : 'أساسي'}
                                        <ArrowLeftRight className="w-3 h-3 opacity-75" />
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              </td>
                              <td className={`${cellPad} border-b border-[#F1F5F9] whitespace-nowrap`}>
                                <StripeBadge tone="neutral">{p.category || '—'}</StripeBadge>
                              </td>
                              <td className={`${cellPad} border-b border-[#F1F5F9]`}>
                                <div className="space-y-1">
                                  <input
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    value={priceDraft}
                                    placeholder="واتساب"
                                    dir="ltr"
                                    onChange={(e) =>
                                      setInlinePrices((prev) => ({ ...prev, [p.id]: e.target.value }))
                                    }
                                    onBlur={() => void handleInlinePriceSave(p)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        (e.target as HTMLInputElement).blur();
                                      }
                                    }}
                                    aria-label={`سعر ${p.name}`}
                                    className={`w-28 rounded-lg border border-[#CBD5E1] hover:border-[#94A3B8] focus:border-[#0A2540] bg-white font-mono text-left focus:outline-none ${inputClass}`}
                                  />
                                  {optionPriceCount > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingProduct(p);
                                        setProductDrawerOpen(true);
                                      }}
                                      className="block text-[11px] font-bold text-[#E86011] hover:underline"
                                    >
                                      +{optionPriceCount} أسعار خيارات
                                    </button>
                                  )}
                                </div>
                              </td>
                              <td className={`${cellPad} border-b border-[#F1F5F9]`}>
                                <div className="flex items-center gap-2">
                                  <StripeSwitch
                                    checked={p.active}
                                    onChange={(next) => void handleToggleProductFlag(p, 'active', next)}
                                    label={`حالة نشر ${p.name}`}
                                  />
                                  <span className={`text-xs font-semibold ${p.active ? 'text-[#047857]' : 'text-[#64748B]'}`}>
                                    {p.active ? 'منشور' : 'مسودة'}
                                  </span>
                                </div>
                              </td>
                              <td className={`${cellPad} border-b border-[#F1F5F9]`}>
                                <div className="flex items-center gap-2">
                                  <StripeSwitch
                                    checked={p.printable}
                                    onChange={(next) => void handleToggleProductFlag(p, 'printable', next)}
                                    label={`تفعيل الطباعة لـ ${p.name}`}
                                  />
                                  <span className="text-xs text-[#596780]">
                                    {p.printable ? 'يقبل' : 'بدون'}
                                  </span>
                                </div>
                              </td>
                              <td className={`${cellPad} border-b border-[#F1F5F9]`}>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleToggleProductFlag(p, 'coupon_excluded', !p.coupon_excluded)
                                  }
                                  title="اضغط للتبديل بين مشمول ومستثنى من الكوبونات"
                                >
                                  {p.coupon_excluded ? (
                                    <StripeBadge tone="danger">
                                      <Ban className="w-3 h-3" />
                                      مستثنى
                                    </StripeBadge>
                                  ) : (
                                    <StripeBadge tone="success">مشمول</StripeBadge>
                                  )}
                                </button>
                              </td>
                              <td className="py-2.5 px-3 border-b border-[#F1F5F9]">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingProduct(p);
                                    setProductDrawerOpen(true);
                                  }}
                                  className="text-xs font-semibold text-[#0A2540] hover:text-[#E86011]"
                                >
                                  تفاصيل
                                </button>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Pagination Footer */}
                <div className="px-4 py-3 border-t border-[#E3E8EE] bg-[#F7F9FC]/60 flex items-center justify-between text-xs text-[#596780]">
                  <span className="tabular-nums">
                    صفحة {page} من {totalPages}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E3E8EE] bg-white disabled:opacity-40 text-[#0A2540] font-semibold"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                      السابق
                    </button>
                    <button
                      type="button"
                      disabled={page >= totalPages}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E3E8EE] bg-white disabled:opacity-40 text-[#0A2540] font-semibold"
                    >
                      التالي
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ===================== TAB 3: DIRECT OFFERS & COUPONS ===================== */}
          {activeTab === 'coupons' && (
            <div className="space-y-5">
              <StripePageHeader
                title="العروض والكوبونات"
                subtitle={
                  offersSubTab === 'promotions'
                    ? 'خصومات فورية تظهر مباشرة على المنتجات والسلة تلقائياً بدون ما يكتب العميل أي كود.'
                    : 'أكواد خصم سرّية تُفحص على السيرفر — اختر المنتجات والأقسام بالصور والضغط بدون أي فواصل.'
                }
                primaryAction={
                  offersSubTab === 'promotions' ? (
                    <button
                      type="button"
                      disabled={!status?.dbBound}
                      onClick={() => {
                        setEditingPromotion(null);
                        setPromotionDrawerOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#E86011] hover:bg-[#D5520A] disabled:opacity-50 text-white text-xs font-semibold transition-colors"
                    >
                      <Flame className="w-4 h-4" />
                      عرض مباشر جديد
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={!status?.dbBound}
                      onClick={() => {
                        setEditingCoupon(null);
                        setCouponDrawerOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0A2540] hover:bg-[#1A365D] disabled:opacity-50 text-white text-xs font-semibold transition-colors"
                    >
                      <Plus className="w-4 h-4" />
                      كوبون جديد
                    </button>
                  )
                }
              />

              {/* Stripe Segmented Sub-tabs */}
              <div className="inline-flex p-1 rounded-xl bg-white border border-[#E3E8EE] shadow-[0_1px_2px_rgba(10,37,64,0.04)] gap-1">
                <button
                  type="button"
                  onClick={() => setOffersSubTab('promotions')}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-colors ${
                    offersSubTab === 'promotions'
                      ? 'bg-[#FFF3EB] text-[#E86011]'
                      : 'text-[#596780] hover:text-[#0A2540]'
                  }`}
                >
                  <Flame className="w-3.5 h-3.5" />
                  العروض المباشرة (بدون كوبون)
                  <span className="text-[11px] px-1.5 py-0.5 rounded-md bg-white/80 tabular-nums">
                    {promotions.length}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setOffersSubTab('coupons')}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-colors ${
                    offersSubTab === 'coupons'
                      ? 'bg-[#0A2540] text-white'
                      : 'text-[#596780] hover:text-[#0A2540]'
                  }`}
                >
                  <Ticket className="w-3.5 h-3.5" />
                  أكواد الكوبونات
                  <span
                    className={`text-[11px] px-1.5 py-0.5 rounded-md tabular-nums ${
                      offersSubTab === 'coupons' ? 'bg-white/15 text-white' : 'bg-[#F1F5F9] text-[#596780]'
                    }`}
                  >
                    {coupons.length}
                  </span>
                </button>
              </div>

              {offersSubTab === 'promotions' ? (
                <>
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                    <StripeMetricCard label="إجمالي العروض" value={promotions.length} icon={Flame} />
                    <StripeMetricCard
                      label="فعّالة الآن"
                      value={promotions.filter((p) => p.active).length}
                      tone="success"
                    />
                    <StripeMetricCard
                      label="موقّفة"
                      value={promotions.filter((p) => !p.active).length}
                      tone="warning"
                    />
                    <StripeMetricCard
                      label="مخصّصة لأقسام/منتجات"
                      value={promotions.filter((p) => p.scope === 'selected').length}
                      tone="accent"
                    />
                  </div>

                  <div className="bg-white rounded-xl border border-[#E3E8EE] shadow-[0_1px_2px_rgba(10,37,64,0.04)] overflow-hidden">
                    <div tabIndex={0} role="region" aria-label="جدول العروض المباشرة" className="overflow-x-auto">
                      <table className="w-full border-separate border-spacing-0 text-right">
                        <thead className="bg-[#F7F9FC] text-[11px] font-semibold text-[#596780]">
                          <tr>
                            <th className="py-2.5 px-4 border-b border-[#E3E8EE]">العرض والشارة</th>
                            <th className="py-2.5 px-4 border-b border-[#E3E8EE]">الخصم</th>
                            <th className="py-2.5 px-4 border-b border-[#E3E8EE]">النطاق</th>
                            <th className="py-2.5 px-4 border-b border-[#E3E8EE]">المدة والجمع</th>
                            <th className="py-2.5 px-4 border-b border-[#E3E8EE]">الحالة</th>
                            <th className="py-2.5 px-4 border-b border-[#E3E8EE]">إجراء</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#F1F5F9] text-xs">
                          {promotionsLoading ? (
                            <tr>
                              <td colSpan={6} className="py-10 text-center text-[#596780]">
                                <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2" />
                                جاري تحميل العروض المباشرة...
                              </td>
                            </tr>
                          ) : promotions.length === 0 ? (
                            <tr>
                              <td colSpan={6} className="py-12 text-center text-[#596780] space-y-2">
                                <p>لا توجد عروض مباشرة بعد — اضغط «عرض مباشر جديد» لخصم فوري بدون كوبون.</p>
                              </td>
                            </tr>
                          ) : (
                            promotions.map((p) => {
                              const badgeLabel =
                                p.badgeText ||
                                (p.type === 'percent' ? `خصم ${p.value}%` : `خصم ${formatSAR(p.value, 'ar')}`);
                              return (
                                <tr key={p.id} className="hover:bg-[#F7F9FC] transition-colors">
                                  <td className="py-3 px-4 border-b border-[#F1F5F9]">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingPromotion(p);
                                        setPromotionDrawerOpen(true);
                                      }}
                                      className="font-bold text-[#0A2540] hover:text-[#E86011] text-right block"
                                    >
                                      {p.name}
                                    </button>
                                    <span className="inline-flex items-center gap-1 mt-1 bg-[#E86011] text-white text-[10px] font-bold px-2 py-0.5 rounded-full">
                                      <Flame className="w-2.5 h-2.5" />
                                      {badgeLabel}
                                    </span>
                                  </td>
                                  <td className="py-3 px-4 border-b border-[#F1F5F9] whitespace-nowrap">
                                    <StripeBadge tone="accent">
                                      {p.type === 'percent' ? `${p.value}%` : formatSAR(p.value, 'ar')}
                                    </StripeBadge>
                                    {p.maxDiscount && (
                                      <p className="text-[10px] text-[#596780] mt-1">
                                        سقف: {formatSAR(p.maxDiscount, 'ar')}
                                      </p>
                                    )}
                                  </td>
                                  <td className="py-3 px-4 border-b border-[#F1F5F9]">
                                    {p.scope === 'all' ? (
                                      <StripeBadge tone="neutral">كل المنتجات</StripeBadge>
                                    ) : (
                                      <div className="flex flex-wrap gap-1">
                                        {p.includedCategories.length > 0 && (
                                          <StripeBadge tone="success">{p.includedCategories.length} قسم</StripeBadge>
                                        )}
                                        {p.includedProducts.length > 0 && (
                                          <StripeBadge tone="success">{p.includedProducts.length} منتج</StripeBadge>
                                        )}
                                      </div>
                                    )}
                                    {p.excludedProducts.length > 0 && (
                                      <p className="text-[11px] text-[#DC2626] mt-1">
                                        مستثنى: {p.excludedProducts.length} منتج
                                      </p>
                                    )}
                                  </td>
                                  <td className="py-3 px-4 border-b border-[#F1F5F9] text-[11px] text-[#596780] space-y-1">
                                    {p.startsAt || p.endsAt ? (
                                      <p className="font-mono">
                                        {p.startsAt || 'فوري'} → {p.endsAt || 'مفتوح'}
                                      </p>
                                    ) : (
                                      <p>مفتوح بدون تاريخ</p>
                                    )}
                                    <StripeBadge tone={p.stackableWithCoupon ? 'success' : 'neutral'}>
                                      {p.stackableWithCoupon ? 'يُجمع مع كوبون' : 'لا يُجمع مع كوبون'}
                                    </StripeBadge>
                                  </td>
                                  <td className="py-3 px-4 border-b border-[#F1F5F9]">
                                    <StripeSwitch
                                      checked={p.active}
                                      onChange={(next) => void handleTogglePromotionActive(p, next)}
                                      label={`تفعيل العرض ${p.name}`}
                                    />
                                  </td>
                                  <td className="py-3 px-4 border-b border-[#F1F5F9]">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingPromotion(p);
                                        setPromotionDrawerOpen(true);
                                      }}
                                      className="text-xs font-semibold text-[#475569] hover:text-[#0A2540]"
                                    >
                                      تعديل
                                    </button>
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              ) : (
                <>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <StripeMetricCard label="إجمالي الكوبونات" value={coupons.length} icon={Ticket} />
                <StripeMetricCard
                  label="فعّالة الآن"
                  value={coupons.filter((c) => c.active).length}
                  tone="success"
                />
                <StripeMetricCard
                  label="موقّفة"
                  value={coupons.filter((c) => !c.active).length}
                  tone="warning"
                />
                <StripeMetricCard
                  label="مخصّصة لمنتجات/أقسام"
                  value={coupons.filter((c) => c.scope === 'selected').length}
                  tone="accent"
                />
              </div>

              <div className="bg-white rounded-xl border border-[#E3E8EE] shadow-[0_1px_2px_rgba(10,37,64,0.04)] overflow-hidden">
                <div tabIndex={0} role="region" aria-label="جدول الكوبونات" className="overflow-x-auto">
                  <table className="w-full border-separate border-spacing-0 text-right">
                    <thead className="bg-[#F7F9FC] text-[11px] font-semibold text-[#596780]">
                      <tr>
                        <th className="py-2.5 px-4 border-b border-[#E3E8EE]">الكود</th>
                        <th className="py-2.5 px-4 border-b border-[#E3E8EE]">الخصم</th>
                        <th className="py-2.5 px-4 border-b border-[#E3E8EE]">النطاق</th>
                        <th className="py-2.5 px-4 border-b border-[#E3E8EE]">الشروط والانتهاء</th>
                        <th className="py-2.5 px-4 border-b border-[#E3E8EE]">الحالة</th>
                        <th className="py-2.5 px-4 border-b border-[#E3E8EE]">رابط مباشر</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F5F9] text-xs">
                      {couponsLoading ? (
                        <tr>
                          <td colSpan={6} className="py-10 text-center text-[#596780]">
                            <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2" />
                            جاري تحميل الكوبونات...
                          </td>
                        </tr>
                      ) : coupons.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-12 text-center text-[#596780]">
                            لا توجد كوبونات بعد — اضغط «كوبون جديد» للإنشاء.
                          </td>
                        </tr>
                      ) : (
                        coupons.map((c) => {
                          const shareUrl = `https://silvsquare.com/catalog/?coupon=${encodeURIComponent(c.code)}`;
                          return (
                            <tr key={c.code} className="hover:bg-[#F7F9FC] transition-colors">
                              <td className="py-3 px-4 border-b border-[#F1F5F9]">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingCoupon(c);
                                    setCouponDrawerOpen(true);
                                  }}
                                  className="font-mono font-bold text-[#0A2540] hover:text-[#E86011]"
                                >
                                  {c.code}
                                </button>
                                {c.label && <p className="text-[11px] text-[#596780] mt-0.5">{c.label}</p>}
                              </td>
                              <td className="py-3 px-4 border-b border-[#F1F5F9] whitespace-nowrap">
                                <StripeBadge tone="accent">
                                  {c.type === 'percent' ? `${c.value}%` : formatSAR(c.value, 'ar')}
                                </StripeBadge>
                              </td>
                              <td className="py-3 px-4 border-b border-[#F1F5F9]">
                                {c.scope === 'all' ? (
                                  <StripeBadge tone="neutral">كل المنتجات</StripeBadge>
                                ) : (
                                  <div className="flex flex-wrap gap-1">
                                    {c.includedCategories.length > 0 && (
                                      <StripeBadge tone="success">{c.includedCategories.length} قسم</StripeBadge>
                                    )}
                                    {c.includedProducts.length > 0 && (
                                      <StripeBadge tone="success">{c.includedProducts.length} منتج</StripeBadge>
                                    )}
                                  </div>
                                )}
                                {c.excludedProducts.length > 0 && (
                                  <p className="text-[11px] text-[#DC2626] mt-1">
                                    مستثنى: {c.excludedProducts.length} منتج
                                  </p>
                                )}
                              </td>
                              <td className="py-3 px-4 border-b border-[#F1F5F9] text-[11px] text-[#596780] space-y-0.5">
                                {c.minOrder && <p>حد أدنى: {formatSAR(c.minOrder, 'ar')}</p>}
                                {c.maxDiscount && <p>سقف: {formatSAR(c.maxDiscount, 'ar')}</p>}
                                {c.expiresAt ? <p className="font-mono">ينتهي: {c.expiresAt}</p> : <p>مفتوح</p>}
                              </td>
                              <td className="py-3 px-4 border-b border-[#F1F5F9]">
                                <StripeSwitch
                                  checked={c.active}
                                  onChange={(next) => void handleToggleCouponActive(c, next)}
                                  label={`تفعيل الكوبون ${c.code}`}
                                />
                              </td>
                              <td className="py-3 px-4 border-b border-[#F1F5F9]">
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => void handleCopyLink(shareUrl, c.code)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#E3E8EE] bg-white hover:bg-[#F1F5F9] text-[11px] font-semibold text-[#0A2540]"
                                  >
                                    {copiedCode === c.code ? <Check className="w-3 h-3 text-[#0E9F6E]" /> : <Copy className="w-3 h-3" />}
                                    نسخ
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingCoupon(c);
                                      setCouponDrawerOpen(true);
                                    }}
                                    className="text-xs font-semibold text-[#475569] hover:text-[#0A2540]"
                                  >
                                    تعديل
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
              </div>
                </>
              )}
            </div>
          )}

          {/* ===================== TAB 4: SALES REPS & QR PAGE ===================== */}
          {activeTab === 'reps' && (
            <div className="space-y-5">
              <StripePageHeader
                title="المندوبون وصفحة الباركود"
                subtitle={
                  repsSubTab === 'reps'
                    ? 'فعّل وأوقف أي مندوب، وتحكّم بشكل مستقل بمين يظهر في صفحة الباركود العامة (/qr/) ومين يبقى مفعّل بروابطه فقط.'
                    : 'تحكّم بالكامل بمحتوى وأقسام صفحة الباركود (/qr/) ومين يظهر فيها وترتيبهم فوراً بدون إعادة بناء.'
                }
                secondaryActions={
                  <div className="flex items-center gap-2">
                    {reps.length === 0 && Object.keys(SITE_CONFIG.reps || {}).length > 0 && (
                      <button
                        type="button"
                        disabled={!status?.dbBound}
                        onClick={() => void handleSeedStaticReps()}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E3E8EE] bg-white hover:bg-[#F7F9FC] text-xs font-semibold text-[#475569]"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        استيراد المندوبين الحاليين
                      </button>
                    )}
                    <a
                      href="/qr/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E3E8EE] bg-white hover:bg-[#F7F9FC] text-xs font-semibold text-[#0A2540]"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      معاينة /qr/
                    </a>
                  </div>
                }
                primaryAction={
                  repsSubTab === 'reps' ? (
                    <button
                      type="button"
                      disabled={!status?.dbBound}
                      onClick={() => {
                        setEditingRep(null);
                        setRepDrawerOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0A2540] hover:bg-[#1A365D] disabled:opacity-50 text-white text-xs font-semibold transition-colors"
                    >
                      <Plus className="w-4 h-4" />
                      مندوب جديد
                    </button>
                  ) : (
                    <button
                      type="submit"
                      form="qr-page-settings-form"
                      disabled={qrSaving || !status?.dbBound}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#E86011] hover:bg-[#D5520A] disabled:opacity-50 text-white text-xs font-semibold transition-colors"
                    >
                      {qrSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                      حفظ صفحة الباركود
                    </button>
                  )
                }
              />

              {/* Stripe Segmented Sub-tabs */}
              <div className="inline-flex p-1 rounded-xl bg-white border border-[#E3E8EE] shadow-[0_1px_2px_rgba(10,37,64,0.04)] gap-1">
                <button
                  type="button"
                  onClick={() => setRepsSubTab('reps')}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-colors ${
                    repsSubTab === 'reps'
                      ? 'bg-[#0A2540] text-white'
                      : 'text-[#596780] hover:text-[#0A2540]'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  فريق المبيعات (المندوبون)
                  <span
                    className={`text-[11px] px-1.5 py-0.5 rounded-md tabular-nums ${
                      repsSubTab === 'reps' ? 'bg-white/15 text-white' : 'bg-[#F1F5F9] text-[#596780]'
                    }`}
                  >
                    {reps.length}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setRepsSubTab('qr')}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-colors ${
                    repsSubTab === 'qr'
                      ? 'bg-[#FFF3EB] text-[#E86011]'
                      : 'text-[#596780] hover:text-[#0A2540]'
                  }`}
                >
                  <QrCode className="w-3.5 h-3.5" />
                  التحكم بصفحة الباركود (QR)
                  <span className="text-[11px] px-1.5 py-0.5 rounded-md bg-white/80 tabular-nums">
                    {reps.filter((r) => r.active && r.showInQr).length} ظاهر
                  </span>
                </button>
              </div>

              {repsSubTab === 'reps' ? (
                <>
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                    <StripeMetricCard label="إجمالي المندوبين" value={reps.length} icon={Users} />
                    <StripeMetricCard
                      label="مفعّلون الآن"
                      value={reps.filter((r) => r.active).length}
                      tone="success"
                    />
                    <StripeMetricCard
                      label="ظاهرون في الباركود"
                      value={reps.filter((r) => r.active && r.showInQr).length}
                      hint={`${reps.filter((r) => r.active && !r.showInQr).length} مفعّل بدون ظهور في /qr/`}
                      icon={QrCode}
                      tone="accent"
                      onClick={() => setRepsSubTab('qr')}
                    />
                    <StripeMetricCard
                      label="موقّفون"
                      value={reps.filter((r) => !r.active).length}
                      tone="warning"
                    />
                  </div>

                  <div className="bg-white rounded-xl border border-[#E3E8EE] shadow-[0_1px_2px_rgba(10,37,64,0.04)] overflow-hidden">
                    <div tabIndex={0} role="region" aria-label="جدول المندوبين" className="overflow-x-auto">
                      <table className="w-full border-separate border-spacing-0 text-right">
                        <thead className="bg-[#F7F9FC] text-[11px] font-semibold text-[#596780]">
                          <tr>
                            <th className="py-2.5 px-4 border-b border-[#E3E8EE]">المندوب</th>
                            <th className="py-2.5 px-4 border-b border-[#E3E8EE]">رقم واتساب</th>
                            <th className="py-2.5 px-4 border-b border-[#E3E8EE]">التفعيل</th>
                            <th className="py-2.5 px-4 border-b border-[#E3E8EE]">في صفحة الباركود</th>
                            <th className="py-2.5 px-4 border-b border-[#E3E8EE]">نسخ الروابط</th>
                            <th className="py-2.5 px-4 border-b border-[#E3E8EE]">إجراءات</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#F1F5F9] text-xs">
                          {repsLoading ? (
                            <tr>
                              <td colSpan={6} className="py-10 text-center text-[#596780]">
                                <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2" />
                                جاري تحميل المندوبين...
                              </td>
                            </tr>
                          ) : reps.length === 0 ? (
                            <tr>
                              <td colSpan={6} className="py-12 text-center text-[#596780]">
                                لا يوجد مندوبون بعد — اضغط «مندوب جديد» للإضافة.
                              </td>
                            </tr>
                          ) : (
                            reps.map((r) => {
                              const cat1Url = `https://silvsquare.com/catalog/?rep=${encodeURIComponent(r.slug)}`;
                              const cat2Url = `https://silvsquare.com/catalog2/?rep=${encodeURIComponent(r.slug)}`;
                              const qrUrl = `https://qr.silvsquare.com/?rep=${encodeURIComponent(r.slug)}`;
                              return (
                                <tr key={r.slug} className="hover:bg-[#F7F9FC] transition-colors">
                                  <td className="py-3 px-4 border-b border-[#F1F5F9]">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingRep(r);
                                        setRepDrawerOpen(true);
                                      }}
                                      className="font-bold text-[#0A2540] hover:text-[#E86011] text-right block"
                                    >
                                      {r.name || r.slug}
                                    </button>
                                    <p className="text-[11px] font-mono text-[#596780] mt-0.5">
                                      ?rep={r.slug}
                                      {r.qrRole ? ` • ${r.qrRole}` : ''}
                                    </p>
                                  </td>
                                  <td className="py-3 px-4 border-b border-[#F1F5F9] font-mono text-xs text-[#0A2540]" dir="ltr">
                                    +{r.phone}
                                  </td>
                                  <td className="py-3 px-4 border-b border-[#F1F5F9]">
                                    <div className="flex items-center gap-2">
                                      <StripeSwitch
                                        checked={r.active}
                                        onChange={(next) => void handleToggleRepActive(r, next)}
                                        label={`تفعيل المندوب ${r.name || r.slug}`}
                                      />
                                      <StripeBadge tone={r.active ? 'success' : 'neutral'}>
                                        {r.active ? 'فعّال' : 'موقّف'}
                                      </StripeBadge>
                                    </div>
                                  </td>
                                  <td className="py-3 px-4 border-b border-[#F1F5F9]">
                                    <div className="flex items-center gap-2">
                                      <StripeSwitch
                                        checked={r.active && r.showInQr}
                                        disabled={!r.active}
                                        onChange={(next) => void handleToggleRepShowInQr(r, next)}
                                        label={`إظهار ${r.name || r.slug} في صفحة الباركود`}
                                      />
                                      <StripeBadge
                                        tone={!r.active ? 'neutral' : r.showInQr ? 'accent' : 'warning'}
                                      >
                                        {!r.active ? 'موقّف' : r.showInQr ? 'ظاهر في /qr/' : 'مخفي من /qr/'}
                                      </StripeBadge>
                                    </div>
                                  </td>
                                  <td className="py-3 px-4 border-b border-[#F1F5F9]">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => void handleCopyLink(cat1Url, `cat1-${r.slug}`)}
                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#E3E8EE] bg-white hover:bg-[#F1F5F9] text-[11px] font-semibold text-[#0A2540]"
                                      >
                                        {copiedCode === `cat1-${r.slug}` ? (
                                          <Check className="w-3 h-3 text-[#0E9F6E]" />
                                        ) : (
                                          <Copy className="w-3 h-3" />
                                        )}
                                        الكتالوج
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => void handleCopyLink(cat2Url, `cat2-${r.slug}`)}
                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#E3E8EE] bg-white hover:bg-[#F1F5F9] text-[11px] font-semibold text-[#0A2540]"
                                      >
                                        {copiedCode === `cat2-${r.slug}` ? (
                                          <Check className="w-3 h-3 text-[#0E9F6E]" />
                                        ) : (
                                          <Copy className="w-3 h-3" />
                                        )}
                                        الجملة
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => void handleCopyLink(qrUrl, `qr-${r.slug}`)}
                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#E3E8EE] bg-white hover:bg-[#F1F5F9] text-[11px] font-semibold text-[#0A2540]"
                                      >
                                        {copiedCode === `qr-${r.slug}` ? (
                                          <Check className="w-3 h-3 text-[#0E9F6E]" />
                                        ) : (
                                          <Copy className="w-3 h-3" />
                                        )}
                                        QR
                                      </button>
                                    </div>
                                  </td>
                                  <td className="py-3 px-4 border-b border-[#F1F5F9]">
                                    <div className="flex items-center gap-2">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setEditingRep(r);
                                          setRepDrawerOpen(true);
                                        }}
                                        className="text-xs font-semibold text-[#475569] hover:text-[#0A2540]"
                                      >
                                        تعديل
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => void handleDeleteRep(r)}
                                        aria-label={`حذف ${r.name || r.slug}`}
                                        className="p-1 text-[#94A3B8] hover:text-[#DC2626] rounded"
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
                  </div>
                </>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                  {/* Left/Right: Who Appears in /qr/ Directory */}
                  <div className="lg:col-span-5 bg-white rounded-xl border border-[#E3E8EE] shadow-[0_1px_2px_rgba(10,37,64,0.04)] p-5 space-y-4">
                    <div className="flex items-start justify-between gap-2 pb-3 border-b border-[#F1F5F9]">
                      <div>
                        <h2 className="text-sm font-bold text-[#0A2540]">من يظهر في صفحة الباركود (/qr/)</h2>
                        <p className="text-[11px] text-[#596780] mt-0.5">
                          اختر المندوبين اللي يظهرون للجميع في <code className="font-mono">/qr/</code> ورتّبهم. المندوب المخفي يبقى مفعّل وروابطه الخاصة شغّالة.
                        </p>
                      </div>
                      <StripeBadge tone="accent">
                        {reps.filter((r) => r.active && r.showInQr).length} / {reps.length}
                      </StripeBadge>
                    </div>

                    {reps.length === 0 ? (
                      <p className="text-xs text-[#596780] py-6 text-center">
                        لا يوجد مندوبون بعد — أضف مندوباً أولاً.
                      </p>
                    ) : (
                      <div className="divide-y divide-[#F1F5F9]">
                        {[...reps]
                          .sort((a, b) => (a.qrOrder - b.qrOrder) || a.slug.localeCompare(b.slug))
                          .map((r, idx, arr) => {
                            const draft = inlineRepQrEdits[r.slug];
                            const currentQrName = draft ? draft.qrName : (r.qrName || r.name || 'فريق المبيعات');
                            const currentQrRole = draft ? draft.qrRole : (r.qrRole || 'مستشار المبيعات');
                            const isDirty = Boolean(
                              draft &&
                                (draft.qrName.trim() !== (r.qrName || '') ||
                                  (draft.qrRole.trim() || 'مستشار المبيعات') !== (r.qrRole || 'مستشار المبيعات'))
                            );
                            return (
                              <div key={r.slug} className="py-3 space-y-2">
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-2 min-w-0">
                                    <div className="flex flex-col gap-0.5 shrink-0">
                                      <button
                                        type="button"
                                        disabled={idx === 0}
                                        onClick={() => void handleMoveRepQrOrder(r, 'up')}
                                        aria-label="تحريك لأعلى"
                                        className="p-0.5 rounded hover:bg-[#F1F5F9] disabled:opacity-30 text-[#596780]"
                                      >
                                        <ArrowUp className="w-3 h-3" />
                                      </button>
                                      <button
                                        type="button"
                                        disabled={idx === arr.length - 1}
                                        onClick={() => void handleMoveRepQrOrder(r, 'down')}
                                        aria-label="تحريك لأسفل"
                                        className="p-0.5 rounded hover:bg-[#F1F5F9] disabled:opacity-30 text-[#596780]"
                                      >
                                        <ArrowDown className="w-3 h-3" />
                                      </button>
                                    </div>
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setEditingRep(r);
                                            setRepDrawerOpen(true);
                                          }}
                                          className="text-xs font-bold text-[#0A2540] hover:text-[#E86011] truncate"
                                        >
                                          {r.name || r.slug}
                                        </button>
                                        {!r.active ? (
                                          <StripeBadge tone="neutral">موقّف</StripeBadge>
                                        ) : r.showInQr ? (
                                          <StripeBadge tone="success">ظاهر</StripeBadge>
                                        ) : (
                                          <StripeBadge tone="warning">مفعّل بدون باركود</StripeBadge>
                                        )}
                                      </div>
                                      <p className="text-[11px] font-mono text-[#596780] truncate">
                                        ?rep={r.slug} • +{r.phone}
                                      </p>
                                    </div>
                                  </div>

                                  <StripeSwitch
                                    checked={r.active && r.showInQr}
                                    disabled={!r.active}
                                    onChange={(next) => void handleToggleRepShowInQr(r, next)}
                                    label={`ظهور ${r.name || r.slug} في الباركود`}
                                  />
                                </div>

                                {/* Inline editable QR display name & role */}
                                <div className="grid grid-cols-12 gap-1.5 pr-6">
                                  <input
                                    type="text"
                                    value={currentQrName}
                                    onChange={(e) =>
                                      setInlineRepQrEdits((prev) => ({
                                        ...prev,
                                        [r.slug]: {
                                          qrName: e.target.value,
                                          qrRole: prev[r.slug]?.qrRole ?? (r.qrRole || 'مستشار المبيعات'),
                                        },
                                      }))
                                    }
                                    onBlur={() => void handleSaveInlineRepQr(r)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        e.preventDefault();
                                        void handleSaveInlineRepQr(r);
                                      }
                                    }}
                                    placeholder="الاسم الظاهر في الباركود"
                                    aria-label={`الاسم الظاهر في الباركود لـ ${r.slug}`}
                                    className="col-span-6 rounded-md border border-[#E3E8EE] bg-[#F7F9FC] focus:bg-white px-2 py-1 text-[11px] font-semibold text-[#0A2540] focus:outline-none focus:border-[#0A2540]"
                                  />
                                  <input
                                    type="text"
                                    value={currentQrRole}
                                    onChange={(e) =>
                                      setInlineRepQrEdits((prev) => ({
                                        ...prev,
                                        [r.slug]: {
                                          qrName: prev[r.slug]?.qrName ?? (r.qrName || r.name || 'فريق المبيعات'),
                                          qrRole: e.target.value,
                                        },
                                      }))
                                    }
                                    onBlur={() => void handleSaveInlineRepQr(r)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        e.preventDefault();
                                        void handleSaveInlineRepQr(r);
                                      }
                                    }}
                                    placeholder="المسمى"
                                    aria-label={`المسمى في الباركود لـ ${r.slug}`}
                                    className="col-span-4 rounded-md border border-[#E3E8EE] bg-[#F7F9FC] focus:bg-white px-2 py-1 text-[11px] text-[#596780] focus:outline-none focus:border-[#0A2540]"
                                  />
                                  <button
                                    type="button"
                                    disabled={!isDirty}
                                    onClick={() => void handleSaveInlineRepQr(r)}
                                    className={`col-span-2 rounded-md text-[11px] font-bold transition-colors ${
                                      isDirty
                                        ? 'bg-[#0A2540] hover:bg-[#1A365D] text-white'
                                        : 'bg-[#F1F5F9] text-[#94A3B8] cursor-default'
                                    }`}
                                  >
                                    حفظ
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                      </div>
                    )}

                    <div className="pt-2 border-t border-[#F1F5F9] flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => void handleCopyLink('https://qr.silvsquare.com/', 'qr-main-url')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E3E8EE] bg-[#F7F9FC] hover:bg-[#E2E8F0]/60 text-[11px] font-semibold text-[#0A2540]"
                      >
                        {copiedCode === 'qr-main-url' ? (
                          <Check className="w-3.5 h-3.5 text-[#0E9F6E]" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        نسخ رابط /qr/ العام
                      </button>
                      <button
                        type="button"
                        disabled={!status?.dbBound}
                        onClick={() => {
                          setEditingRep(null);
                          setRepDrawerOpen(true);
                        }}
                        className="inline-flex items-center gap-1 text-xs font-bold text-[#E86011] hover:underline"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        إضافة مندوب
                      </button>
                    </div>
                  </div>

                  {/* Full QR Page Content & Sections Form */}
                  <form
                    id="qr-page-settings-form"
                    onSubmit={handleSaveQrSettings}
                    className="lg:col-span-7 bg-white rounded-xl border border-[#E3E8EE] shadow-[0_1px_2px_rgba(10,37,64,0.04)] p-5 space-y-5"
                  >
                    <h2 className="text-sm font-bold text-[#0A2540] pb-2 border-b border-[#F1F5F9]">
                      محتوى وأقسام صفحة الباركود (/qr/)
                    </h2>

                    {/* Header Texts */}
                    <div className="space-y-3">
                      <div>
                        <label className="block text-xs font-semibold text-[#0A2540] mb-1">العنوان الرئيسي في الصفحة</label>
                        <input
                          type="text"
                          value={settingsMap['qr.title'] || ''}
                          onChange={(e) =>
                            setSettingsMap((prev) => ({ ...prev, 'qr.title': e.target.value }))
                          }
                          placeholder="المربع الفضي للتعبئة والتغليف"
                          className="w-full rounded-lg border border-[#E3E8EE] px-3 py-2 text-xs focus:outline-none focus:border-[#0A2540]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#0A2540] mb-1">الوصف أسفل العنوان</label>
                        <textarea
                          rows={2}
                          value={settingsMap['qr.subtitle'] || ''}
                          onChange={(e) =>
                            setSettingsMap((prev) => ({ ...prev, 'qr.subtitle': e.target.value }))
                          }
                          className="w-full rounded-lg border border-[#E3E8EE] px-3 py-2 text-xs focus:outline-none focus:border-[#0A2540]"
                        />
                      </div>
                    </div>

                    {/* Section Toggles Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {[
                        { key: 'qr.show_catalog_btn', label: 'زر تصفح الكتالوج' },
                        { key: 'qr.show_sales_section', label: 'قسم فريق المبيعات' },
                        { key: 'qr.show_management_section', label: 'قسم الإدارة العامة' },
                        { key: 'qr.show_social_section', label: 'قسم حسابات التواصل' },
                        { key: 'qr.show_sticky_footer', label: 'الشريط السفلي الثابت' },
                      ].map((sec) => {
                        const checked = (settingsMap[sec.key] ?? 'true') !== 'false';
                        return (
                          <div
                            key={sec.key}
                            className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg bg-[#F7F9FC] border border-[#E3E8EE]"
                          >
                            <span className="text-xs font-semibold text-[#0A2540]">{sec.label}</span>
                            <StripeSwitch
                              checked={checked}
                              onChange={(v) =>
                                setSettingsMap((prev) => ({ ...prev, [sec.key]: v ? 'true' : 'false' }))
                              }
                              label={sec.label}
                            />
                          </div>
                        );
                      })}
                    </div>

                    {/* Catalog Button & Sales Section Titles */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-[#0A2540] mb-1">نص زر الكتالوج</label>
                        <input
                          type="text"
                          value={settingsMap['qr.catalog_btn_text'] || ''}
                          onChange={(e) =>
                            setSettingsMap((prev) => ({ ...prev, 'qr.catalog_btn_text': e.target.value }))
                          }
                          className="w-full rounded-lg border border-[#E3E8EE] px-3 py-2 text-xs focus:outline-none focus:border-[#0A2540]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#0A2540] mb-1">عنوان قسم المبيعات</label>
                        <input
                          type="text"
                          value={settingsMap['qr.sales_title'] || ''}
                          onChange={(e) =>
                            setSettingsMap((prev) => ({ ...prev, 'qr.sales_title': e.target.value }))
                          }
                          className="w-full rounded-lg border border-[#E3E8EE] px-3 py-2 text-xs focus:outline-none focus:border-[#0A2540]"
                        />
                      </div>
                    </div>

                    {/* Management Card Settings */}
                    <div className="pt-3 border-t border-[#F1F5F9] space-y-3">
                      <p className="text-xs font-bold text-[#0A2540]">بيانات بطاقة الإدارة في صفحة الباركود</p>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-[#596780] mb-1">الاسم</label>
                          <input
                            type="text"
                            value={settingsMap['qr.management_name'] || ''}
                            onChange={(e) =>
                              setSettingsMap((prev) => ({ ...prev, 'qr.management_name': e.target.value }))
                            }
                            className="w-full rounded-lg border border-[#E3E8EE] px-2.5 py-2 text-xs focus:outline-none focus:border-[#0A2540]"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-[#596780] mb-1">المسمى</label>
                          <input
                            type="text"
                            value={settingsMap['qr.management_role'] || ''}
                            onChange={(e) =>
                              setSettingsMap((prev) => ({ ...prev, 'qr.management_role': e.target.value }))
                            }
                            className="w-full rounded-lg border border-[#E3E8EE] px-2.5 py-2 text-xs focus:outline-none focus:border-[#0A2540]"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-[#596780] mb-1">رقم واتساب واتصال الإدارة</label>
                          <input
                            type="text"
                            dir="ltr"
                            value={settingsMap['qr.management_phone'] || ''}
                            onChange={(e) =>
                              setSettingsMap((prev) => ({ ...prev, 'qr.management_phone': e.target.value }))
                            }
                            className="w-full rounded-lg border border-[#E3E8EE] px-2.5 py-2 text-xs font-mono text-left focus:outline-none focus:border-[#0A2540]"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Social Links */}
                    <div className="pt-3 border-t border-[#F1F5F9] space-y-3">
                      <div>
                        <p className="text-xs font-bold text-[#0A2540]">روابط التواصل في صفحة الباركود</p>
                        <p className="text-[11px] text-[#596780]">اترك أي خانة فاضية لإخفاء زرها من الصفحة تلقائياً.</p>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {[
                          { key: 'qr.social_email', label: 'البريد الإلكتروني', placeholder: 'silvsquare@gmail.com' },
                          { key: 'qr.social_maps', label: 'رابط خريطة قوقل', placeholder: 'https://maps.app.goo.gl/...' },
                          { key: 'qr.social_instagram', label: 'إنستغرام', placeholder: 'https://instagram.com/...' },
                          { key: 'qr.social_facebook', label: 'فيسبوك', placeholder: 'https://facebook.com/...' },
                          { key: 'qr.social_tiktok', label: 'تيك توك', placeholder: 'https://tiktok.com/...' },
                          { key: 'qr.social_website', label: 'رابط الموقع', placeholder: '/' },
                        ].map((field) => (
                          <div key={field.key}>
                            <label className="block text-[11px] font-semibold text-[#596780] mb-1">{field.label}</label>
                            <input
                              type="text"
                              dir="ltr"
                              value={settingsMap[field.key] ?? ''}
                              onChange={(e) =>
                                setSettingsMap((prev) => ({ ...prev, [field.key]: e.target.value }))
                              }
                              placeholder={field.placeholder}
                              className="w-full rounded-lg border border-[#E3E8EE] px-2.5 py-2 text-xs font-mono text-left focus:outline-none focus:border-[#0A2540]"
                            />
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="pt-2 flex items-center justify-end gap-2">
                      <button
                        type="submit"
                        disabled={qrSaving || !status?.dbBound}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#E86011] hover:bg-[#D5520A] disabled:opacity-50 text-white text-xs font-semibold transition-colors"
                      >
                        {qrSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                        حفظ إعدادات صفحة الباركود
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </div>
          )}

          {/* ===================== TAB 4A: MARKETING MANAGER HUB ===================== */}
          {activeTab === 'marketing' && <MarketingHub onToast={showToast} />}

          {/* ===================== TAB 4B: REP VISITS CRM ===================== */}
          {activeTab === 'crm' && <RepVisitsCRM onToast={showToast} />}

          {/* ===================== TAB 5: MEDIA LIBRARY ===================== */}
          {activeTab === 'media' && (
            <R2MediaStudio
              onToast={showToast}
              onProductUpdated={() => {
                void loadProducts();
                void loadStatus();
              }}
            />
          )}

          {/* ===================== TAB 6: SETTINGS ===================== */}
          {activeTab === 'settings' && (
            <div className="space-y-6">
              <StripePageHeader
                title="الإعدادات"
                subtitle="إعدادات الكتالوج والتواصل والمزامنة المباشرة مع Google Sheets وقاعدة البيانات."
              />

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {/* Catalog Settings Form */}
                <form
                  onSubmit={handleSaveSettings}
                  className="bg-white rounded-xl border border-[#E3E8EE] p-5 space-y-4"
                >
                  <h2 className="text-sm font-bold text-[#0A2540] pb-2 border-b border-[#F1F5F9]">
                    إعدادات الكتالوج والتواصل
                  </h2>

                  <div className="flex items-center justify-between gap-3 p-3 rounded-lg bg-[#F7F9FC] border border-[#E3E8EE]">
                    <div>
                      <p className="text-xs font-semibold text-[#0A2540]">إظهار الكتالوج الثاني في الهيدر</p>
                      <p className="text-[11px] text-[#596780]">يبقى شغّال بالرابط المباشر حتى لو مخفي من القائمة.</p>
                    </div>
                    <StripeSwitch
                      checked={settingsMap['catalog.show_catalog2_nav'] === 'true'}
                      onChange={(v) =>
                        setSettingsMap((prev) => ({ ...prev, 'catalog.show_catalog2_nav': v ? 'true' : 'false' }))
                      }
                      label="إظهار الكتالوج الثاني"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#0A2540] mb-1">اسم الكتالوج الثاني (عربي)</label>
                      <input
                        type="text"
                        value={settingsMap['catalog.catalog2_label_ar'] || ''}
                        onChange={(e) =>
                          setSettingsMap((prev) => ({ ...prev, 'catalog.catalog2_label_ar': e.target.value }))
                        }
                        className="w-full rounded-lg border border-[#E3E8EE] px-3 py-2 text-xs focus:outline-none focus:border-[#0A2540]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#0A2540] mb-1">الاسم (إنجليزي)</label>
                      <input
                        type="text"
                        value={settingsMap['catalog.catalog2_label_en'] || ''}
                        onChange={(e) =>
                          setSettingsMap((prev) => ({ ...prev, 'catalog.catalog2_label_en': e.target.value }))
                        }
                        dir="ltr"
                        className="w-full rounded-lg border border-[#E3E8EE] px-3 py-2 text-xs text-left focus:outline-none focus:border-[#0A2540]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#0A2540] mb-1">واتساب الإدارة الافتراضي</label>
                      <input
                        type="text"
                        value={settingsMap['links.whatsapp'] || ''}
                        onChange={(e) =>
                          setSettingsMap((prev) => ({ ...prev, 'links.whatsapp': e.target.value }))
                        }
                        dir="ltr"
                        className="w-full rounded-lg border border-[#E3E8EE] px-3 py-2 text-xs font-mono text-left focus:outline-none focus:border-[#0A2540]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#0A2540] mb-1">رقم الهاتف</label>
                      <input
                        type="text"
                        value={settingsMap['links.phone'] || ''}
                        onChange={(e) =>
                          setSettingsMap((prev) => ({ ...prev, 'links.phone': e.target.value }))
                        }
                        dir="ltr"
                        className="w-full rounded-lg border border-[#E3E8EE] px-3 py-2 text-xs font-mono text-left focus:outline-none focus:border-[#0A2540]"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={settingsSaving || !status?.dbBound}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0A2540] hover:bg-[#1A365D] disabled:opacity-50 text-white text-xs font-semibold"
                  >
                    {settingsSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    حفظ الإعدادات
                  </button>
                </form>

                {/* Saudi VAT & New Riyal Symbol Settings Card */}
                {(() => {
                  const previewTax = resolveTaxConfig(settingsMap);
                  const previewCalc = calculateTaxBreakdown(115, previewTax);
                  return (
                    <form
                      onSubmit={handleSaveSettings}
                      className="bg-white rounded-xl border border-[#E3E8EE] p-5 space-y-4"
                    >
                      <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#F1F5F9]">
                        <h2 className="text-sm font-bold text-[#0A2540] flex items-center gap-1.5">
                          الضريبة والعملة (<SarSymbol className="text-[#E86011]" />)
                        </h2>
                        <StripeBadge tone={previewTax.enabled ? 'success' : 'neutral'}>
                          {previewTax.enabled ? `ضريبة ${previewTax.rate}% مفعّلة` : 'الضريبة موقّفة'}
                        </StripeBadge>
                      </div>

                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-3 p-3 rounded-lg bg-[#F7F9FC] border border-[#E3E8EE]">
                          <div>
                            <p className="text-xs font-semibold text-[#0A2540]">تفعيل ضريبة القيمة المضافة في الكتالوج والسلة</p>
                            <p className="text-[11px] text-[#596780]">تظهر تفاصيل الضريبة تلقائياً في صفحة المنتج وسلة التسعيرة وواتساب.</p>
                          </div>
                          <StripeSwitch
                            checked={(settingsMap['tax.enabled'] ?? 'true') !== 'false'}
                            onChange={(v) =>
                              setSettingsMap((prev) => ({ ...prev, 'tax.enabled': v ? 'true' : 'false' }))
                            }
                            label="تفعيل الضريبة"
                          />
                        </div>

                        <div className="flex items-center justify-between gap-3 p-3 rounded-lg bg-[#F7F9FC] border border-[#E3E8EE]">
                          <div>
                            <p className="text-xs font-semibold text-[#0A2540]">الأسعار المدخلة في الكتالوج شاملة الضريبة (افتراضي)</p>
                            <p className="text-[11px] text-[#596780]">لو شغّال، السعر اللي تكتبه للمنتج يكون هو السعر النهائي شامل الضريبة.</p>
                          </div>
                          <StripeSwitch
                            checked={(settingsMap['tax.prices_include_tax'] ?? 'true') !== 'false'}
                            onChange={(v) =>
                              setSettingsMap((prev) => ({ ...prev, 'tax.prices_include_tax': v ? 'true' : 'false' }))
                            }
                            label="الأسعار شاملة الضريبة"
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs font-semibold text-[#0A2540] mb-1">نسبة الضريبة (%)</label>
                            <input
                              type="number"
                              min="0"
                              max="100"
                              step="0.5"
                              dir="ltr"
                              value={settingsMap['tax.rate'] ?? '15'}
                              onChange={(e) =>
                                setSettingsMap((prev) => ({ ...prev, 'tax.rate': e.target.value }))
                              }
                              className="w-full rounded-lg border border-[#E3E8EE] px-3 py-2 text-xs font-mono text-left focus:outline-none focus:border-[#0A2540]"
                            />
                          </div>
                          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#F7F9FC] border border-[#E3E8EE] self-end">
                            <span className="text-xs font-semibold text-[#0A2540]">إظهار «شامل الضريبة»</span>
                            <StripeSwitch
                              checked={(settingsMap['tax.show_badge'] ?? 'true') !== 'false'}
                              onChange={(v) =>
                                setSettingsMap((prev) => ({ ...prev, 'tax.show_badge': v ? 'true' : 'false' }))
                              }
                              label="إظهار عبارة شامل الضريبة"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Live Preview with New Saudi Riyal Symbol */}
                      <div className="rounded-lg bg-[#FFF7F2] border border-[#FED7AA] p-3 text-xs space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-[#9A3412]">معاينة السعر برمز الريال الجديد (مثال: 115)</span>
                          <span className="text-sm font-black text-[#0A2540]">
                            <SarPrice amount={previewCalc.grossAmount} />
                          </span>
                        </div>
                        {previewTax.enabled && (
                          <p className="text-[11px] text-[#9A3412]/85 flex flex-wrap items-center gap-x-2">
                            <span>
                              قبل الضريبة: <SarPrice amount={previewCalc.netAmount} className="font-bold" />
                            </span>
                            <span>•</span>
                            <span>
                              ضريبة {previewTax.rate}%: <SarPrice amount={previewCalc.taxAmount} className="font-bold" />
                            </span>
                          </p>
                        )}
                      </div>

                      <button
                        type="submit"
                        disabled={settingsSaving || !status?.dbBound}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#E86011] hover:bg-[#D5520A] disabled:opacity-50 text-white text-xs font-semibold"
                      >
                        {settingsSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        حفظ إعدادات الضريبة
                      </button>
                    </form>
                  );
                })()}
              </div>

              {/* Google Business / Google Merchant Center Live Feed Card */}
              <div className="bg-white rounded-xl border border-[#E3E8EE] p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-sm font-bold text-[#0A2540]">
                        شيت ورابط منتجات قوقل للأعمال (Google Merchant Center)
                      </h2>
                      <StripeBadge tone={(status?.counts.pricedCount ?? 0) > 0 ? 'success' : 'warning'}>
                        جاهز لقبول قوقل: {status?.counts.pricedCount ?? 0} منتج مسعّر
                      </StripeBadge>
                    </div>
                    <p className="text-xs text-[#596780] leading-relaxed">
                      قوقل يربط منتجاتك بملف قوقل للأعمال (خرائط قوقل) عبر <strong>Google Merchant Center</strong> ويقبل فقط المنتجات المنشورة اللي لها <strong>سعر شامل الضريبة + صورة</strong> مع الأعمدة الـ 14 الرسمية (بدون باركود عالمي <code className="font-mono">identifier_exists=no</code>).
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <a
                      href="/api/google-merchant?format=csv&download=1"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0A2540] hover:bg-[#1A365D] text-white text-xs font-semibold transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" />
                      تنزيل شيت قوقل الجاهز (CSV)
                    </a>
                    <a
                      href="/api/google-merchant?format=csv&include_unpriced=1&download=1"
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E3E8EE] bg-white hover:bg-[#F7F9FC] text-xs font-semibold text-[#475569]"
                    >
                      <Download className="w-3.5 h-3.5" />
                      قالب كل المنتجات لتعبئة الأسعار
                    </a>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-3 border-t border-[#F1F5F9]">
                  {[
                    {
                      tag: 'gmc-tsv',
                      label: 'رابط التغذية التلقائي لـ Google Merchant (TSV — موصى به)',
                      url: 'https://silvsquare.com/api/google-merchant?format=tsv',
                    },
                    {
                      tag: 'gmc-xml',
                      label: 'رابط التغذية التلقائي بصيغة XML',
                      url: 'https://silvsquare.com/api/google-merchant?format=xml',
                    },
                  ].map((feed) => (
                    <div
                      key={feed.tag}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-[#F7F9FC] border border-[#E3E8EE]"
                    >
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold text-[#0A2540]">{feed.label}</p>
                        <p className="text-[11px] font-mono text-[#596780] truncate" dir="ltr">
                          {feed.url}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleCopyLink(feed.url, feed.tag)}
                        className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-[#E3E8EE] bg-white hover:bg-[#F1F5F9] text-[11px] font-semibold text-[#0A2540]"
                      >
                        {copiedCode === feed.tag ? (
                          <Check className="w-3.5 h-3.5 text-[#0E9F6E]" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        نسخ
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Full Sync Utility (All products from Google Sheets) */}
              <div className="bg-white rounded-xl border border-[#E3E8EE] p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h2 className="text-sm font-bold text-[#0A2540]">مزامنة كل المنتجات من Google Sheets إلى قاعدة البيانات</h2>
                    <p className="text-xs text-[#596780] mt-1">
                      يسحب كل منتجات الكتالوج الأساسي وكتالوج الجملة من Google Sheets مباشرة ويحدّثها في قاعدة البيانات فوراً مع الحفاظ على الأسعار اللي أضفتها في اللوحة.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={syncingSheets || seeding || !status?.dbBound}
                      onClick={() => void handleSyncFromGoogleSheets()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0A2540] hover:bg-[#1A365D] disabled:opacity-50 text-xs font-semibold text-white transition-colors"
                    >
                      {syncingSheets ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                      استيراد وتحديث الكل من الشيت
                    </button>
                    <button
                      type="button"
                      disabled={seeding || syncingSheets || !status?.dbBound}
                      onClick={() => void handleBootstrapSeed(true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#E3E8EE] bg-white hover:bg-[#F7F9FC] disabled:opacity-50 text-xs font-semibold text-[#475569]"
                    >
                      {seeding ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Database className="w-3.5 h-3.5" />}
                      استيراد الكل من نسخة الموقع
                    </button>
                  </div>
                </div>

                {/* Magic Button Webhook Info */}
                <div className="pt-4 border-t border-[#F1F5F9] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#0A2540]">رابط الزر السحري في Google Sheets</p>
                    <p className="text-[11px] text-[#596780] mt-0.5">
                      يربط التحديث التلقائي من ملف الشيت مع قاعدة بيانات المتجر مباشرة.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopyLink('https://silvsquare.com/api/sync-webhook', 'magic-webhook')}
                    className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E3E8EE] bg-[#F7F9FC] hover:bg-[#E2E8F0]/60 text-[11px] font-mono font-semibold text-[#0A2540]"
                  >
                    {copiedCode === 'magic-webhook' ? <Check className="w-3.5 h-3.5 text-[#0E9F6E]" /> : <Copy className="w-3.5 h-3.5" />}
                    /api/sync-webhook
                  </button>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Stripe Side Detail Drawers */}
      <ProductDrawer
        product={editingProduct}
        open={productDrawerOpen}
        categories={categoryNames}
        onClose={() => setProductDrawerOpen(false)}
        onSaved={() => {
          showToast('success', 'تم حفظ المنتج في قاعدة البيانات فوراً.');
          void loadProducts();
          void loadStatus();
        }}
      />

      <CouponDrawer
        coupon={editingCoupon}
        open={couponDrawerOpen}
        categories={categories}
        onClose={() => setCouponDrawerOpen(false)}
        onSaved={() => {
          showToast('success', 'تم حفظ الكوبون في قاعدة البيانات فوراً.');
          setSelectedIds([]);
          void loadCoupons();
          void loadStatus();
        }}
      />

      <PromotionDrawer
        promotion={editingPromotion}
        open={promotionDrawerOpen}
        categories={categories}
        onClose={() => setPromotionDrawerOpen(false)}
        onSaved={() => {
          showToast('success', 'تم حفظ العرض المباشر وتفعيله فوراً.');
          setSelectedIds([]);
          void loadPromotions();
          void loadStatus();
        }}
      />

      <RepDrawer
        rep={editingRep}
        open={repDrawerOpen}
        onClose={() => setRepDrawerOpen(false)}
        onSaved={() => {
          showToast('success', 'تم حفظ بيانات المندوب فوراً.');
          void loadReps();
          void loadStatus();
        }}
      />
    </div>
  );
}
