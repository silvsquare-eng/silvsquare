import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Image as ImageIcon,
  Upload,
  Folder,
  Search,
  Copy,
  Check,
  Trash2,
  ExternalLink,
  Loader2,
  RefreshCw,
  HardDrive,
  Link2,
  ChevronLeft,
  AlertTriangle,
} from 'lucide-react';
import {
  StripeBadge,
  StripeDrawer,
  StripeMetricCard,
  StripePageHeader,
} from './AdminPrimitives';
import {
  adminFetch,
  uploadFilesToR2,
  type AdminProduct,
  type R2MediaItem,
} from './AdminApi';

interface MediaListResponse {
  ok: boolean;
  r2Bound: boolean;
  prefix: string;
  folders: string[];
  items: R2MediaItem[];
  truncated: boolean;
  cursor: string | null;
  legacyStudioUrl: string;
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Full Stripe-style R2 Media Studio tab inside /admin/
 * Keeps a direct link to the legacy r2-studio (https://r2.silvsquare.com/) alongside it.
 */
export function R2MediaStudio({
  onToast,
  onProductUpdated,
}: {
  onToast: (tone: 'success' | 'error', text: string) => void;
  onProductUpdated?: () => void;
}) {
  const [r2Bound, setR2Bound] = useState<boolean>(true);
  const [prefix, setPrefix] = useState<string>('');
  const [uploadFolder, setUploadFolder] = useState<string>('silvsquaresa');
  const [folders, setFolders] = useState<string[]>([]);
  const [items, setItems] = useState<R2MediaItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [uploading, setUploading] = useState<boolean>(false);
  const [dragging, setDragging] = useState<boolean>(false);
  const [query, setQuery] = useState<string>('');
  const [copiedKey, setCopiedKey] = useState<string>('');
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string>('');
  const [legacyUrl, setLegacyUrl] = useState<string>('https://r2.silvsquare.com/');

  // Assign-to-product drawer
  const [assignMedia, setAssignMedia] = useState<R2MediaItem | null>(null);
  const [assignQuery, setAssignQuery] = useState<string>('');
  const [assignResults, setAssignResults] = useState<AdminProduct[]>([]);
  const [assignBusy, setAssignBusy] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadMedia = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: '120' });
      if (prefix) params.set('prefix', prefix.endsWith('/') ? prefix : `${prefix}/`);
      if (query.trim()) params.set('q', query.trim());

      const res = await adminFetch<MediaListResponse>(`/api/admin/media?${params.toString()}`);
      setR2Bound(Boolean(res.r2Bound));
      setFolders(res.folders || []);
      setItems(res.items || []);
      if (res.legacyStudioUrl) setLegacyUrl(res.legacyStudioUrl);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'تعذّر تحميل صور R2.');
    } finally {
      setLoading(false);
    }
  }, [prefix, query, onToast]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadMedia();
    }, 150);
    return () => clearTimeout(timer);
  }, [loadMedia]);

  useEffect(() => {
    if (!assignMedia) return;
    const trimmed = assignQuery.trim();
    if (!trimmed) {
      setAssignResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await adminFetch<{ items: AdminProduct[] }>(
          `/api/admin/products?q=${encodeURIComponent(trimmed)}&limit=10`
        );
        setAssignResults(res.items || []);
      } catch {
        setAssignResults([]);
      }
    }, 200);
    return () => clearTimeout(timer);
  }, [assignMedia, assignQuery]);

  const handleUpload = async (fileList: FileList | File[]) => {
    if (!fileList || fileList.length === 0) return;
    setUploading(true);
    try {
      const targetFolder = prefix ? prefix.replace(/\/+$/, '') : uploadFolder;
      const uploaded = await uploadFilesToR2(fileList, targetFolder);
      onToast('success', `تم رفع ${uploaded.length} صورة بنجاح إلى R2.`);
      await loadMedia();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'فشل رفع الصور.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDelete = async (key: string) => {
    try {
      await adminFetch(`/api/admin/media?key=${encodeURIComponent(key)}`, { method: 'DELETE' });
      setItems((prev) => prev.filter((item) => item.key !== key));
      setConfirmDeleteKey('');
      onToast('success', 'تم حذف الصورة من R2.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'تعذّر حذف الصورة.');
    }
  };

  const handleAssignToProduct = async (product: AdminProduct, mode: 'main' | 'extra') => {
    if (!assignMedia) return;
    setAssignBusy(true);
    try {
      if (mode === 'main') {
        await adminFetch('/api/admin/products', {
          method: 'POST',
          body: JSON.stringify({
            ...product,
            main_image: assignMedia.url,
          }),
        });
      } else {
        const nextExtras = Array.from(new Set([...(product.additional_images || []), assignMedia.url]));
        await adminFetch('/api/admin/products', {
          method: 'POST',
          body: JSON.stringify({
            ...product,
            additional_images: nextExtras,
          }),
        });
      }
      onToast(
        'success',
        mode === 'main'
          ? `تم تعيين الصورة كرئيسية للمنتج ${product.id}.`
          : `تمت إضافة الصورة لمعرض المنتج ${product.id}.`
      );
      setAssignMedia(null);
      setAssignQuery('');
      onProductUpdated?.();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'تعذّر ربط الصورة بالمنتج.');
    } finally {
      setAssignBusy(false);
    }
  };

  const totalBytes = items.reduce((acc, item) => acc + (item.size || 0), 0);

  return (
    <div className="space-y-5">
      <StripePageHeader
        title="استوديو الصور (R2)"
        subtitle="ارفع صور المنتجات وأدِر مكتبة R2 واربطها بالمنتجات بضغطة واحدة — مع إبقاء الاستوديو القديم متاحاً بالكامل."
        secondaryActions={
          <a
            href={legacyUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E3E8EE] bg-white hover:bg-[#F7F9FC] text-xs font-semibold text-[#475569]"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            فتح استوديو R2 القديم
          </a>
        }
        primaryAction={
          <>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files) void handleUpload(e.target.files);
              }}
            />
            <button
              type="button"
              disabled={!r2Bound || uploading}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0A2540] hover:bg-[#1A365D] disabled:opacity-50 text-white text-xs font-semibold transition-colors"
            >
              {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
              رفع صور إلى R2
            </button>
          </>
        }
      />

      {/* R2 Not Bound Setup Card */}
      {!loading && !r2Bound && (
        <div className="rounded-xl bg-[#FFFBEB] border border-[#FDE68A] p-5 space-y-3">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div className="space-y-1">
              <p className="text-sm font-bold text-[#92400E] flex items-center gap-2">
                <AlertTriangle className="w-4 h-4" />
                اربط مخزن R2 بمشروع Pages لتفعيل الرفع والاستعراض من داخل اللوحة
              </p>
              <p className="text-xs text-[#92400E]/90 leading-relaxed">
                في لوحة Cloudflare: <strong>Workers &amp; Pages &gt; silvsquare &gt; Settings &gt; Bindings &gt; Add &gt; R2 bucket</strong> —
                سمّ المتغير <code className="font-mono font-bold bg-white/80 px-1 rounded">R2</code> واختر نفس الباكت اللي يشتغل عليه{' '}
                <code className="font-mono bg-white/80 px-1 rounded">r2-studio</code> ثم سوّ Retry deployment.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <a
                href={legacyUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-[#FDE68A] text-[#92400E] text-xs font-semibold hover:bg-[#FEF3C7]"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                استوديو R2 القديم
              </a>
              <button
                type="button"
                onClick={() => void loadMedia()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#92400E] text-white text-xs font-semibold"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                إعادة فحص
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 4 Stripe KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StripeMetricCard
          label="الصور في العرض الحالي"
          value={items.length}
          icon={ImageIcon}
          tone="accent"
        />
        <StripeMetricCard
          label="الحجم الإجمالي"
          value={formatBytes(totalBytes)}
          icon={HardDrive}
          tone="default"
        />
        <StripeMetricCard
          label="المجلدات"
          value={folders.length}
          icon={Folder}
          tone="warning"
        />
        <StripeMetricCard
          label="حالة مخزن R2"
          value={r2Bound ? 'متصل' : 'غير مربوط'}
          hint={prefix ? `المجلد: ${prefix}` : 'الجذر الرئيسي'}
          tone={r2Bound ? 'success' : 'danger'}
        />
      </div>

      {/* Drag & Drop Upload Zone */}
      {r2Bound && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            if (e.dataTransfer.files?.length) {
              void handleUpload(e.dataTransfer.files);
            }
          }}
          className={`rounded-xl border-2 border-dashed p-5 transition-colors flex flex-col sm:flex-row items-center justify-between gap-4 ${
            dragging
              ? 'border-[#E86011] bg-[#FFF3EB]/60'
              : 'border-[#CBD5E1] bg-white hover:border-[#94A3B8]'
          }`}
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#FFF3EB] text-[#E86011] flex items-center justify-center shrink-0">
              <Upload className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-bold text-[#0A2540]">اسحب الصور وأفلتها هنا للرفع المباشر إلى R2</p>
              <p className="text-[11px] text-[#596780]">JPG، PNG، WebP، AVIF — حتى 12 ميجا للصورة، وتُحفظ بكاش سريع سنة كاملة.</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <label className="text-[11px] font-semibold text-[#596780]">المجلد:</label>
            <input
              type="text"
              value={prefix ? prefix.replace(/\/+$/, '') : uploadFolder}
              onChange={(e) => {
                if (prefix) setPrefix(e.target.value);
                else setUploadFolder(e.target.value);
              }}
              dir="ltr"
              className="w-32 rounded-lg border border-[#E3E8EE] bg-[#F7F9FC] px-2.5 py-1.5 text-xs font-mono text-left focus:outline-none focus:border-[#0A2540]"
            />
          </div>
        </div>
      )}

      {/* Filter + Folders + Grid Card */}
      <div className="bg-white rounded-xl border border-[#E3E8EE] shadow-[0_1px_2px_rgba(10,37,64,0.04)] overflow-hidden">
        <div className="p-3.5 border-b border-[#E3E8EE] bg-[#F7F9FC]/70 flex flex-wrap items-center gap-2.5">
          {/* Folder Breadcrumb */}
          <div className="flex items-center gap-1.5 text-xs">
            <button
              type="button"
              onClick={() => setPrefix('')}
              className={`px-2.5 py-1 rounded-lg font-semibold transition-colors ${
                !prefix ? 'bg-[#0A2540] text-white' : 'bg-white border border-[#E3E8EE] text-[#475569] hover:text-[#0A2540]'
              }`}
            >
              كل المجلدات
            </button>
            {prefix && (
              <>
                <ChevronLeft className="w-3.5 h-3.5 text-[#94A3B8]" />
                <span className="px-2.5 py-1 rounded-lg bg-[#FFF3EB] text-[#E86011] font-mono font-bold">
                  {prefix}
                </span>
              </>
            )}
          </div>

          {/* Search */}
          <div className="relative flex-1 min-w-[200px] max-w-xs mr-auto">
            <Search className="w-3.5 h-3.5 text-[#64748B] absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="بحث باسم الصورة..."
              className="w-full rounded-lg border border-[#E3E8EE] bg-white pr-8 pl-3 py-1.5 text-xs focus:outline-none focus:border-[#0A2540]"
            />
          </div>

          <button
            type="button"
            onClick={() => void loadMedia()}
            aria-label="تحديث"
            className="p-1.5 rounded-lg border border-[#E3E8EE] bg-white text-[#475569] hover:text-[#0A2540]"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {/* Folder Chips */}
        {folders.length > 0 && (
          <div className="px-4 py-3 border-b border-[#F1F5F9] flex flex-wrap gap-2">
            {folders.map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setPrefix(f)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E3E8EE] bg-[#F7F9FC] hover:border-[#0A2540] text-xs font-semibold text-[#0A2540] transition-colors"
              >
                <Folder className="w-3.5 h-3.5 text-[#E86011]" />
                <span className="font-mono">{f}</span>
              </button>
            ))}
          </div>
        )}

        {/* Images Grid */}
        <div className="p-4">
          {loading ? (
            <div className="py-12 text-center text-xs text-[#596780]">
              <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2" />
              جاري تحميل صور R2...
            </div>
          ) : items.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <ImageIcon className="w-9 h-9 text-[#CBD5E1] mx-auto" />
              <p className="text-xs text-[#596780]">
                {folders.length > 0
                  ? 'اختر أحد المجلدات أعلاه لاستعراض الصور، أو ارفع صوراً جديدة.'
                  : 'لا توجد صور في هذا المجلد حالياً.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3.5">
              {items.map((item) => (
                <div
                  key={item.key}
                  className="group rounded-xl border border-[#E3E8EE] bg-white overflow-hidden hover:border-[#CBD5E1] hover:shadow-sm transition-all flex flex-col"
                >
                  <div className="relative aspect-square bg-[#F7F9FC] overflow-hidden">
                    <img
                      src={item.proxyUrl}
                      alt={item.filename}
                      loading="lazy"
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-[#0A2540]/75 text-white text-[10px] font-mono">
                      {formatBytes(item.size)}
                    </span>
                  </div>
                  <div className="p-2.5 flex-1 flex flex-col gap-2">
                    <p className="text-[11px] font-semibold text-[#0A2540] truncate" title={item.filename}>
                      {item.filename}
                    </p>
                    <div className="mt-auto flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setAssignMedia(item);
                          setAssignQuery('');
                          setAssignResults([]);
                        }}
                        className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-md bg-[#0A2540] hover:bg-[#1A365D] text-white text-[11px] font-semibold transition-colors"
                      >
                        <Link2 className="w-3 h-3" />
                        ربط بمنتج
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(item.url);
                            setCopiedKey(item.key);
                            onToast('success', 'تم نسخ رابط الصورة.');
                            setTimeout(() => setCopiedKey(''), 1800);
                          } catch {
                            onToast('error', 'تعذّر النسخ.');
                          }
                        }}
                        title="نسخ الرابط"
                        className="p-1.5 rounded-md border border-[#E3E8EE] text-[#475569] hover:text-[#0A2540]"
                      >
                        {copiedKey === item.key ? (
                          <Check className="w-3.5 h-3.5 text-[#0E9F6E]" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                      {confirmDeleteKey === item.key ? (
                        <button
                          type="button"
                          onClick={() => void handleDelete(item.key)}
                          className="px-2 py-1 rounded-md bg-[#DC2626] text-white text-[10px] font-bold"
                        >
                          تأكيد
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteKey(item.key)}
                          title="حذف من R2"
                          className="p-1.5 rounded-md border border-[#E3E8EE] text-[#64748B] hover:text-[#DC2626] hover:border-[#FECACA]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Assign Media to Product Drawer */}
      <StripeDrawer
        open={Boolean(assignMedia)}
        onClose={() => setAssignMedia(null)}
        title="ربط الصورة بمنتج"
        subtitle={assignMedia?.filename}
      >
        {assignMedia && (
          <div className="space-y-4">
            <div className="flex items-center gap-3 p-3 rounded-xl bg-[#F7F9FC] border border-[#E3E8EE]">
              <img
                src={assignMedia.proxyUrl}
                alt={assignMedia.filename}
                className="w-16 h-16 rounded-lg object-cover border border-[#E3E8EE]"
              />
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#0A2540] truncate">{assignMedia.filename}</p>
                <p className="text-[11px] text-[#596780]">{formatBytes(assignMedia.size)}</p>
              </div>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-[#64748B] absolute right-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={assignQuery}
                onChange={(e) => setAssignQuery(e.target.value)}
                placeholder="ابحث باسم المنتج أو كود SKU..."
                className="w-full rounded-lg border border-[#E3E8EE] bg-white pr-9 pl-3 py-2 text-xs focus:outline-none focus:border-[#0A2540]"
              />
            </div>

            <div className="divide-y divide-[#F1F5F9] rounded-xl border border-[#E3E8EE] overflow-hidden">
              {assignResults.length === 0 ? (
                <p className="p-6 text-center text-xs text-[#596780]">
                  {assignQuery.trim() ? 'لا توجد منتجات مطابقة.' : 'اكتب اسم المنتج أو الكود للبحث.'}
                </p>
              ) : (
                assignResults.map((p) => (
                  <div key={p.id} className="p-3 bg-white flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {p.main_image ? (
                        <img
                          src={p.main_image}
                          alt={p.name}
                          className="w-9 h-9 rounded-md object-cover border border-[#E3E8EE] shrink-0"
                        />
                      ) : (
                        <div className="w-9 h-9 rounded-md bg-[#F1F5F9] shrink-0" />
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#0A2540] truncate">{p.name}</p>
                        <p className="text-[11px] font-mono text-[#596780]">{p.id}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={assignBusy}
                        onClick={() => void handleAssignToProduct(p, 'main')}
                        className="px-2.5 py-1 rounded-md bg-[#0A2540] hover:bg-[#1A365D] text-white text-[11px] font-semibold"
                      >
                        رئيسية
                      </button>
                      <button
                        type="button"
                        disabled={assignBusy}
                        onClick={() => void handleAssignToProduct(p, 'extra')}
                        className="px-2.5 py-1 rounded-md border border-[#E3E8EE] hover:bg-[#F7F9FC] text-[#0A2540] text-[11px] font-semibold"
                      >
                        + للمعرض
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </StripeDrawer>
    </div>
  );
}

/**
 * Reusable Stripe Media Picker Drawer opened straight from ProductDrawer
 * so users pick or upload R2 images visually without ever touching raw URLs.
 */
export function MediaPickerDrawer({
  open,
  onClose,
  onSelect,
  title = 'اختيار صورة من استوديو R2',
}: {
  open: boolean;
  onClose: () => void;
  onSelect: (url: string) => void;
  title?: string;
}) {
  const [r2Bound, setR2Bound] = useState(true);
  const [prefix, setPrefix] = useState('');
  const [folders, setFolders] = useState<string[]>([]);
  const [items, setItems] = useState<R2MediaItem[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    if (!open) return;
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ limit: '80' });
      if (prefix) params.set('prefix', prefix.endsWith('/') ? prefix : `${prefix}/`);
      if (query.trim()) params.set('q', query.trim());
      const res = await adminFetch<MediaListResponse>(`/api/admin/media?${params.toString()}`);
      setR2Bound(Boolean(res.r2Bound));
      setFolders(res.folders || []);
      setItems(res.items || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذّر تحميل صور R2.');
    } finally {
      setLoading(false);
    }
  }, [open, prefix, query]);

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => void load(), 120);
    return () => clearTimeout(t);
  }, [open, load]);

  const handleQuickUpload = async (files: FileList) => {
    if (!files.length) return;
    setUploading(true);
    setError('');
    try {
      const uploaded = await uploadFilesToR2(files, prefix || 'silvsquaresa');
      if (uploaded[0]) {
        onSelect(uploaded[0].url);
        onClose();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'فشل رفع الصورة.');
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <StripeDrawer
      open={open}
      onClose={onClose}
      widthClass="max-w-[560px]"
      title={title}
      subtitle="اختر صورة موجودة في R2 أو ارفع صورة جديدة مباشرة"
    >
      <div className="space-y-4">
        {error && (
          <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] text-xs font-medium">
            {error}
          </div>
        )}

        {!loading && !r2Bound ? (
          <div className="p-4 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] text-xs text-[#92400E] space-y-2">
            <p className="font-bold">مخزن R2 غير مربوط بمشروع Pages بعد.</p>
            <p>اربطه في Cloudflare Pages &gt; Settings &gt; Bindings &gt; Add R2 bucket باسم المتغير R2.</p>
            <a
              href="https://r2.silvsquare.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-bold underline"
            >
              فتح استوديو R2 القديم <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-[#64748B] absolute right-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="بحث في صور R2..."
                  className="w-full rounded-lg border border-[#E3E8EE] bg-white pr-8 pl-3 py-2 text-xs focus:outline-none focus:border-[#0A2540]"
                />
              </div>
              <input
                ref={inputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files) void handleQuickUpload(e.target.files);
                }}
              />
              <button
                type="button"
                disabled={uploading}
                onClick={() => inputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0A2540] hover:bg-[#1A365D] text-white text-xs font-semibold shrink-0"
              >
                {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                رفع جديدة
              </button>
            </div>

            {(prefix || folders.length > 0) && (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPrefix('')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold ${
                    !prefix ? 'bg-[#0A2540] text-white' : 'bg-[#F1F5F9] text-[#475569]'
                  }`}
                >
                  الكل
                </button>
                {folders.map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setPrefix(f)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold font-mono ${
                      prefix === f ? 'bg-[#FFF3EB] text-[#E86011] border border-[#FED7AA]' : 'bg-[#F1F5F9] text-[#475569]'
                    }`}
                  >
                    <Folder className="w-3 h-3" />
                    {f}
                  </button>
                ))}
              </div>
            )}

            {loading ? (
              <div className="py-10 text-center text-xs text-[#596780]">
                <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2" />
                جاري التحميل...
              </div>
            ) : items.length === 0 ? (
              <div className="py-10 text-center text-xs text-[#596780]">
                <StripeBadge tone="neutral">اختر مجلداً أو ارفع صورة جديدة</StripeBadge>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2.5">
                {items.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      onSelect(item.url);
                      onClose();
                    }}
                    className="group rounded-xl border border-[#E3E8EE] hover:border-[#E86011] overflow-hidden bg-white text-start transition-all"
                  >
                    <div className="aspect-square bg-[#F7F9FC] overflow-hidden">
                      <img
                        src={item.proxyUrl}
                        alt={item.filename}
                        loading="lazy"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      />
                    </div>
                    <p className="px-2 py-1.5 text-[10px] font-medium text-[#0A2540] truncate">
                      {item.filename}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </StripeDrawer>
  );
}
