import { useEffect, useRef, useState } from 'react';
import {
  Loader2,
  Save,
  Trash2,
  ExternalLink,
  Upload,
  Image as ImageIcon,
  Star,
  X,
  Plus,
  Hash,
  Tags,
} from 'lucide-react';
import { StripeModal, StripeSwitch } from './AdminPrimitives';
import { adminFetch, uploadFilesToR2, type AdminProduct } from './AdminApi';
import { MediaPickerDrawer } from './R2MediaStudio';
import { SarSymbol } from '@/components/SarPrice';

let cachedStaticOptionsMap: Record<string, Record<string, string[]>> | null = null;
let staticOptionsPromise: Promise<Record<string, Record<string, string[]>>> | null = null;

async function loadStaticOptionsMap(): Promise<Record<string, Record<string, string[]>>> {
  if (cachedStaticOptionsMap) return cachedStaticOptionsMap;
  if (!staticOptionsPromise) {
    staticOptionsPromise = fetch('/data/product-options.json')
      .then((r) => (r.ok ? r.json() : {}))
      .then((data) => {
        cachedStaticOptionsMap = (data && typeof data === 'object' ? data : {}) as Record<
          string,
          Record<string, string[]>
        >;
        return cachedStaticOptionsMap;
      })
      .catch(() => ({}));
  }
  return staticOptionsPromise;
}

export function ProductDrawer({
  product,
  open,
  categories,
  onClose,
  onSaved,
}: {
  product: AdminProduct | null;
  open: boolean;
  categories: string[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const isNew = !product;
  const [id, setId] = useState('');
  const [catalogGroup, setCatalogGroup] = useState<number>(1);
  const [sortOrder, setSortOrder] = useState('');
  const [name, setName] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');
  const [basePrice, setBasePrice] = useState('');
  const [printable, setPrintable] = useState(true);
  const [couponExcluded, setCouponExcluded] = useState(false);
  const [active, setActive] = useState(true);
  const [mainImage, setMainImage] = useState('');
  const [additionalImages, setAdditionalImages] = useState<string[]>([]);
  const [productOptions, setProductOptions] = useState<Record<string, string[]>>({});
  const [optionPricesDraft, setOptionPricesDraft] = useState<Record<string, string>>({});
  const [customOptName, setCustomOptName] = useState('');
  const [customOptPrice, setCustomOptPrice] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [pickerTarget, setPickerTarget] = useState<'main' | 'extra' | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const mainFileRef = useRef<HTMLInputElement>(null);
  const extraFilesRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setError('');
    setPickerTarget(null);
    setCustomOptName('');
    setCustomOptPrice('');

    if (product) {
      setId(product.id);
      setCatalogGroup(product.catalog_group || 1);
      setSortOrder(product.sort_order > 0 ? String(product.sort_order) : '');
      setName(product.name || '');
      setNameEn(product.name_en || '');
      setCategory(product.category || '');
      setDescription(product.description || '');
      setBasePrice(product.base_price !== null && product.base_price > 0 ? String(product.base_price) : '');
      setPrintable(product.printable !== false);
      setCouponExcluded(Boolean(product.coupon_excluded));
      setActive(product.active !== false);
      setMainImage(product.main_image || '');
      setAdditionalImages(
        Array.isArray(product.additional_images)
          ? product.additional_images.filter((u) => Boolean(u) && u !== product.main_image)
          : []
      );

      const initialPrices: Record<string, string> = {};
      if (product.option_prices && typeof product.option_prices === 'object') {
        for (const [k, v] of Object.entries(product.option_prices)) {
          if (typeof v === 'number' && v > 0) initialPrices[k] = String(v);
        }
      }
      setOptionPricesDraft(initialPrices);

      const hasDbOpts = product.options && Object.values(product.options).some((v) => Array.isArray(v) && v.length > 0);
      if (hasDbOpts) {
        setProductOptions(product.options || {});
      } else {
        setProductOptions({});
        void loadStaticOptionsMap().then((map) => {
          if (map[product.id]) {
            setProductOptions(map[product.id]);
          }
        });
      }
    } else {
      setId('');
      setCatalogGroup(1);
      setSortOrder('');
      setName('');
      setNameEn('');
      setCategory(categories[0] || '');
      setDescription('');
      setBasePrice('');
      setPrintable(true);
      setCouponExcluded(false);
      setActive(true);
      setMainImage('');
      setAdditionalImages([]);
      setProductOptions({});
      setOptionPricesDraft({});
    }
  }, [open, product, categories]);

  const handleDirectUpload = async (files: FileList, target: 'main' | 'extra') => {
    if (!files.length) return;
    setError('');
    setUploadingImage(true);
    try {
      const uploaded = await uploadFilesToR2(files, 'silvsquaresa');
      const urls = uploaded.map((u) => u.url);
      if (target === 'main' && urls[0]) {
        if (mainImage && mainImage !== urls[0]) {
          setAdditionalImages((prev) => Array.from(new Set([mainImage, ...prev])));
        }
        setMainImage(urls[0]);
        if (urls.length > 1) {
          setAdditionalImages((prev) => Array.from(new Set([...prev, ...urls.slice(1)])));
        }
      } else if (urls.length > 0) {
        if (!mainImage) {
          setMainImage(urls[0]);
          if (urls.length > 1) {
            setAdditionalImages((prev) => Array.from(new Set([...prev, ...urls.slice(1)])));
          }
        } else {
          setAdditionalImages((prev) => Array.from(new Set([...prev, ...urls])));
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذّر رفع الصورة.');
    } finally {
      setUploadingImage(false);
      if (mainFileRef.current) mainFileRef.current.value = '';
      if (extraFilesRef.current) extraFilesRef.current.value = '';
    }
  };

  const promoteToMain = (imgUrl: string) => {
    const prevMain = mainImage;
    setMainImage(imgUrl);
    setAdditionalImages((prev) => {
      const filtered = prev.filter((u) => u !== imgUrl);
      return prevMain && prevMain !== imgUrl ? [prevMain, ...filtered] : filtered;
    });
  };

  const removeExtraImage = (imgUrl: string) => {
    setAdditionalImages((prev) => prev.filter((u) => u !== imgUrl));
  };

  const handleAddCustomOptionPrice = () => {
    const k = customOptName.trim();
    const p = Number(customOptPrice.trim());
    if (!k || !Number.isFinite(p) || p <= 0) return;
    setOptionPricesDraft((prev) => ({ ...prev, [k]: String(p) }));
    setCustomOptName('');
    setCustomOptPrice('');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!id.trim() || !name.trim()) {
      setError('كود المنتج واسمه مطلوبان.');
      return;
    }

    setSaving(true);
    try {
      const parsedPrice = basePrice.trim() ? Number(basePrice.trim()) : null;
      if (basePrice.trim() && (!Number.isFinite(parsedPrice) || (parsedPrice as number) <= 0)) {
        setError('السعر لازم يكون رقم أكبر من صفر (أو اتركه فاضي لتسعيرة الواتساب).');
        setSaving(false);
        return;
      }

      const parsedSort = sortOrder.trim() ? Math.round(Number(sortOrder.trim())) : null;
      if (sortOrder.trim() && (!Number.isFinite(parsedSort) || (parsedSort as number) < 1)) {
        setError('رقم الترتيب لازم يكون 1 أو أكبر (أو اتركه فاضي عشان يصير آخر منتج).');
        setSaving(false);
        return;
      }

      const cleanOptionPrices: Record<string, number> = {};
      for (const [k, rawVal] of Object.entries(optionPricesDraft)) {
        const trimmed = String(rawVal || '').trim();
        if (!trimmed) continue;
        const num = Number(trimmed);
        if (!Number.isFinite(num) || num <= 0) {
          setError(`سعر الخيار "${k}" غير صالح.`);
          setSaving(false);
          return;
        }
        cleanOptionPrices[k] = Math.round(num * 100) / 100;
      }

      await adminFetch('/api/admin/products', {
        method: 'POST',
        body: JSON.stringify({
          id: id.trim(),
          catalog_group: catalogGroup,
          sort_order: parsedSort,
          name: name.trim(),
          name_en: nameEn.trim(),
          category: category.trim(),
          description: description.trim(),
          base_price: parsedPrice,
          option_prices: cleanOptionPrices,
          printable,
          coupon_excluded: couponExcluded,
          active,
          main_image: mainImage.trim(),
          additional_images: additionalImages.filter((u) => Boolean(u) && u !== mainImage.trim()),
          model_3d: product?.model_3d || '',
        }),
      });
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذّر حفظ المنتج.');
    } finally {
      setSaving(false);
    }
  };

  const handleArchive = async () => {
    if (!product) return;
    setSaving(true);
    try {
      await adminFetch(`/api/admin/products?id=${encodeURIComponent(product.id)}`, { method: 'DELETE' });
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذّر إخفاء المنتج.');
    } finally {
      setSaving(false);
    }
  };

  // Build flat list of known option keys so admin can price each variant cleanly
  const knownOptionEntries: { group: string; value: string; key: string }[] = [];
  for (const [group, values] of Object.entries(productOptions)) {
    if (!Array.isArray(values)) continue;
    for (const val of values) {
      const trimmed = String(val || '').trim();
      if (!trimmed) continue;
      knownOptionEntries.push({ group, value: trimmed, key: trimmed });
    }
  }
  const knownKeysSet = new Set(knownOptionEntries.map((e) => e.key));
  const extraOptionPriceKeys = Object.keys(optionPricesDraft).filter((k) => !knownKeysSet.has(k));

  return (
    <>
      <StripeModal
        open={open}
        onClose={onClose}
        maxWidthClass="max-w-5xl"
        title={isNew ? 'إضافة منتج جديد' : product.name}
        subtitle={isNew ? 'يُحفظ مباشرة في قاعدة البيانات ويُضاف لآخر الكتالوج تلقائياً' : `كود المنتج: ${product.id}`}
        footer={
          <>
            <div>
              {!isNew && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleArchive}
                  className="inline-flex items-center gap-2 text-sm font-semibold text-[#DC2626] hover:bg-[#FEF2F2] px-4 py-2.5 rounded-xl transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                  إخفاء المنتج
                </button>
              )}
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 rounded-xl border border-[#E3E8EE] bg-white text-sm font-semibold text-[#475569] hover:bg-[#F1F5F9]"
              >
                إلغاء
              </button>
              <button
                type="submit"
                form="product-drawer-form"
                disabled={saving || uploadingImage}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#0A2540] hover:bg-[#1A365D] disabled:opacity-60 text-white text-sm font-bold transition-colors"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                حفظ فوري
              </button>
            </div>
          </>
        }
      >
        <form id="product-drawer-form" onSubmit={handleSave} className="space-y-6">
          {error && (
            <div className="p-4 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] text-sm font-semibold">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Column 1: Images & Quick Toggles */}
            <div className="lg:col-span-5 space-y-5">
              {/* Visual Media Gallery */}
              <div className="rounded-2xl border border-[#E3E8EE] bg-[#F7F9FC]/70 p-4 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-[#0A2540] flex items-center gap-2">
                    <ImageIcon className="w-4 h-4 text-[#E86011]" />
                    صور المنتج
                  </span>
                  {!isNew && (
                    <a
                      href={`/catalog/${encodeURIComponent(product.id)}/`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-[#E86011] hover:underline"
                    >
                      عرض في المتجر
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>

                <input
                  ref={mainFileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files) void handleDirectUpload(e.target.files, 'main');
                  }}
                />
                <input
                  ref={extraFilesRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files) void handleDirectUpload(e.target.files, 'extra');
                  }}
                />

                <div className="flex items-center gap-4 bg-white p-3.5 rounded-xl border border-[#E3E8EE]">
                  <div className="relative w-28 h-28 rounded-xl overflow-hidden bg-[#F1F5F9] border border-[#E3E8EE] shrink-0">
                    {mainImage ? (
                      <img src={mainImage} alt={name || id} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[#94A3B8]">
                        <ImageIcon className="w-8 h-8" />
                      </div>
                    )}
                    <span className="absolute bottom-1.5 right-1.5 bg-[#0A2540]/85 text-white text-[10px] font-bold px-2 py-0.5 rounded">
                      رئيسية
                    </span>
                  </div>
                  <div className="flex-1 min-w-0 space-y-2.5">
                    <p className="text-sm font-bold text-[#0A2540]">
                      {mainImage ? 'الصورة الرئيسية' : 'لا توجد صورة رئيسية'}
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={uploadingImage}
                        onClick={() => mainFileRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0A2540] hover:bg-[#1A365D] disabled:opacity-50 text-white text-xs font-semibold"
                      >
                        {uploadingImage ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                        رفع من جهازك
                      </button>
                      <button
                        type="button"
                        onClick={() => setPickerTarget('main')}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E3E8EE] bg-white hover:bg-[#F7F9FC] text-[#0A2540] text-xs font-semibold"
                      >
                        <ImageIcon className="w-3.5 h-3.5 text-[#E86011]" />
                        من المكتبة
                      </button>
                      {mainImage && (
                        <button
                          type="button"
                          onClick={() => setMainImage('')}
                          className="p-2 rounded-lg text-[#64748B] hover:text-[#DC2626] hover:bg-[#FEF2F2]"
                          title="إزالة الصورة الرئيسية"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold text-[#596780]">
                      صور إضافية ({additionalImages.length})
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={uploadingImage}
                        onClick={() => extraFilesRef.current?.click()}
                        className="inline-flex items-center gap-1 text-xs font-bold text-[#0A2540] hover:text-[#E86011]"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        رفع صور
                      </button>
                      <span className="text-[#CBD5E1]">|</span>
                      <button
                        type="button"
                        onClick={() => setPickerTarget('extra')}
                        className="inline-flex items-center gap-1 text-xs font-bold text-[#E86011] hover:underline"
                      >
                        من المكتبة
                      </button>
                    </div>
                  </div>

                  {additionalImages.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-[11px] text-[#596780]">
                        اضغط <strong>«تعيين رئيسية»</strong> تحت أي صورة لتبديلها مع الصورة الأساسية فوراً.
                      </p>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                        {additionalImages.map((imgUrl, idx) => (
                          <div
                            key={`${imgUrl}-${idx}`}
                            className="rounded-xl overflow-hidden border border-[#E3E8EE] bg-white flex flex-col shadow-[0_1px_2px_rgba(10,37,64,0.04)]"
                          >
                            <div className="relative aspect-square bg-[#F8FAFC] overflow-hidden">
                              <img src={imgUrl} alt="" loading="lazy" className="w-full h-full object-cover" />
                              <button
                                type="button"
                                onClick={() => removeExtraImage(imgUrl)}
                                title="حذف من المعرض"
                                aria-label="حذف الصورة الإضافية"
                                className="absolute top-1.5 left-1.5 p-1 rounded-md bg-white/95 text-[#DC2626] hover:bg-[#FEF2F2] shadow-xs border border-[#E3E8EE]"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <button
                              type="button"
                              onClick={() => promoteToMain(imgUrl)}
                              className="w-full py-1.5 px-2 bg-[#FFF7F2] hover:bg-[#E86011] text-[#C2410C] hover:text-white border-t border-[#FED7AA] text-[11px] font-bold inline-flex items-center justify-center gap-1 transition-colors"
                            >
                              <Star className="w-3 h-3 fill-current" />
                              تعيين رئيسية
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Toggle Controls */}
              <div className="rounded-2xl border border-[#E3E8EE] divide-y divide-[#E3E8EE] bg-[#F7F9FC]/60">
                <div className="flex items-center justify-between gap-3 px-4 py-3.5">
                  <div>
                    <p className="text-sm font-bold text-[#0A2540]">منشور في المتجر</p>
                    <p className="text-xs text-[#596780]">إيقافه يخفي المنتج من الكتالوج فوراً.</p>
                  </div>
                  <StripeSwitch checked={active} onChange={setActive} label="حالة النشر" />
                </div>
                <div className="flex items-center justify-between gap-3 px-4 py-3.5">
                  <div>
                    <p className="text-sm font-bold text-[#0A2540]">يقبل طباعة شعار خاص</p>
                    <p className="text-xs text-[#596780]">أوقفه للمنتجات الجاهزة فقط مثل فلاتر القهوة.</p>
                  </div>
                  <StripeSwitch checked={printable} onChange={setPrintable} label="يقبل الطباعة" />
                </div>
                <div className="flex items-center justify-between gap-3 px-4 py-3.5">
                  <div>
                    <p className="text-sm font-bold text-[#0A2540]">مستثنى من الكوبونات</p>
                    <p className="text-xs text-[#596780]">لا يُطبّق عليه أي كود خصم في السلة.</p>
                  </div>
                  <StripeSwitch checked={couponExcluded} onChange={setCouponExcluded} label="مستثنى من الخصم" />
                </div>
              </div>
            </div>

            {/* Column 2: Product Info, Sort Number & Option-Level Pricing */}
            <div className="lg:col-span-7 space-y-4">
              {/* SKU + Catalog + Sort Order */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-sm font-bold text-[#0A2540] mb-1.5">كود المنتج (SKU)</label>
                  <input
                    type="text"
                    value={id}
                    disabled={!isNew}
                    onChange={(e) => setId(e.target.value)}
                    placeholder="SS-001"
                    dir="ltr"
                    className="w-full rounded-xl border border-[#E3E8EE] bg-white disabled:bg-[#F1F5F9] px-3.5 py-2.5 text-sm font-mono text-left focus:outline-none focus:border-[#0A2540]"
                  />
                </div>
                <div>
                  <label className="block text-sm font-bold text-[#0A2540] mb-1.5">الكتالوج</label>
                  <select
                    value={catalogGroup}
                    onChange={(e) => setCatalogGroup(Number(e.target.value))}
                    className="w-full rounded-xl border border-[#E3E8EE] bg-white px-3.5 py-2.5 text-sm font-semibold focus:outline-none focus:border-[#0A2540]"
                  >
                    <option value={1}>الكتالوج الأساسي</option>
                    <option value={2}>كتالوج الجملة (الثاني)</option>
                  </select>
                </div>
                <div>
                  <label className="flex items-center gap-1 text-sm font-bold text-[#0A2540] mb-1.5">
                    <Hash className="w-3.5 h-3.5 text-[#E86011]" />
                    رقم الترتيب
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={sortOrder}
                    onChange={(e) => setSortOrder(e.target.value)}
                    placeholder="تلقائي (آخر واحد)"
                    dir="ltr"
                    className="w-full rounded-xl border border-[#E3E8EE] bg-white px-3.5 py-2.5 text-sm font-mono text-left focus:outline-none focus:border-[#0A2540]"
                  />
                </div>
              </div>

              {/* Name AR / EN */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-bold text-[#0A2540] mb-1.5">اسم المنتج (عربي)</label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    className="w-full rounded-xl border border-[#E3E8EE] bg-white px-3.5 py-2.5 text-sm font-semibold focus:outline-none focus:border-[#0A2540]"
                  />
                </div>
                <div>
                  <label className="block text-sm font-bold text-[#0A2540] mb-1.5">اسم المنتج (إنجليزي — اختياري)</label>
                  <input
                    type="text"
                    value={nameEn}
                    onChange={(e) => setNameEn(e.target.value)}
                    dir="ltr"
                    className="w-full rounded-xl border border-[#E3E8EE] bg-white px-3.5 py-2.5 text-sm text-left focus:outline-none focus:border-[#0A2540]"
                  />
                </div>
              </div>

              {/* Category + Base Price */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-bold text-[#0A2540] mb-1.5">القسم</label>
                  <input
                    type="text"
                    list="admin-categories-datalist"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full rounded-xl border border-[#E3E8EE] bg-white px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#0A2540]"
                  />
                  <datalist id="admin-categories-datalist">
                    {categories.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="flex items-center gap-1.5 text-sm font-bold text-[#0A2540] mb-1.5">
                    <span>السعر الأساسي</span>
                    <SarSymbol className="text-[#E86011]" />
                    <span className="font-normal text-xs text-[#596780]">(اختياري)</span>
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={basePrice}
                    onChange={(e) => setBasePrice(e.target.value)}
                    placeholder="فاضي = تسعيرة واتساب"
                    dir="ltr"
                    className="w-full rounded-xl border border-[#E3E8EE] bg-white px-3.5 py-2.5 text-sm font-mono font-bold text-left focus:outline-none focus:border-[#0A2540]"
                  />
                </div>
              </div>

              {/* Option-Level Pricing Section */}
              <div className="rounded-2xl border border-[#E3E8EE] bg-[#FFFBF8] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-[#0A2540] flex items-center gap-2">
                    <Tags className="w-4 h-4 text-[#E86011]" />
                    أسعار حسب الخيار (المقاس / الحجم / النوع)
                  </span>
                  <span className="text-xs text-[#596780]">اتركه فاضي لاستخدام السعر الأساسي</span>
                </div>

                {knownOptionEntries.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-56 overflow-y-auto pr-1">
                    {knownOptionEntries.map((entry) => (
                      <div
                        key={`${entry.group}-${entry.value}`}
                        className="flex items-center justify-between gap-2 bg-white border border-[#E3E8EE] rounded-xl px-3 py-2"
                      >
                        <div className="min-w-0">
                          <div className="text-[11px] font-semibold text-[#596780] truncate">{entry.group}</div>
                          <div className="text-sm font-bold text-[#0A2540] truncate" title={entry.value}>
                            {entry.value}
                          </div>
                        </div>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          dir="ltr"
                          placeholder={basePrice || 'السعر'}
                          value={optionPricesDraft[entry.key] ?? ''}
                          onChange={(e) =>
                            setOptionPricesDraft((prev) => ({ ...prev, [entry.key]: e.target.value }))
                          }
                          className="w-24 shrink-0 rounded-lg border border-[#CBD5E1] focus:border-[#0A2540] bg-white px-2.5 py-1.5 text-sm font-mono font-bold text-left focus:outline-none"
                        />
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[#596780]">
                    لا توجد خيارات مسجلة لهذا المنتج بعد — تقدر تضيف سعر خيار مخصص أدناه.
                  </p>
                )}

                {extraOptionPriceKeys.length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-[#F1E4D8]">
                    {extraOptionPriceKeys.map((k) => (
                      <div key={k} className="flex items-center gap-2 bg-white border border-[#E3E8EE] rounded-xl px-3 py-2">
                        <span className="text-sm font-bold text-[#0A2540] flex-1 truncate">{k}</span>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          dir="ltr"
                          value={optionPricesDraft[k] ?? ''}
                          onChange={(e) => setOptionPricesDraft((prev) => ({ ...prev, [k]: e.target.value }))}
                          className="w-24 rounded-lg border border-[#CBD5E1] px-2.5 py-1.5 text-sm font-mono font-bold text-left"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setOptionPricesDraft((prev) => {
                              const next = { ...prev };
                              delete next[k];
                              return next;
                            })
                          }
                          className="p-1.5 text-[#DC2626] hover:bg-[#FEF2F2] rounded-lg"
                          title="حذف سعر الخيار"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* Add custom option price */}
                <div className="flex items-center gap-2 pt-2 border-t border-[#F1E4D8]">
                  <input
                    type="text"
                    value={customOptName}
                    onChange={(e) => setCustomOptName(e.target.value)}
                    placeholder="اسم الخيار (مثلاً: 12 أونص)"
                    className="flex-1 rounded-xl border border-[#E3E8EE] bg-white px-3 py-2 text-sm focus:outline-none focus:border-[#0A2540]"
                  />
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    dir="ltr"
                    value={customOptPrice}
                    onChange={(e) => setCustomOptPrice(e.target.value)}
                    placeholder="السعر"
                    className="w-24 rounded-xl border border-[#E3E8EE] bg-white px-3 py-2 text-sm font-mono text-left focus:outline-none focus:border-[#0A2540]"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomOptionPrice}
                    disabled={!customOptName.trim() || !customOptPrice.trim()}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#E86011] hover:bg-[#D5520A] disabled:opacity-40 text-white text-xs font-bold shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    إضافة
                  </button>
                </div>
              </div>

              {/* Description */}
              <div>
                <label className="block text-sm font-bold text-[#0A2540] mb-1.5">الوصف</label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded-xl border border-[#E3E8EE] bg-white px-3.5 py-2.5 text-sm leading-relaxed focus:outline-none focus:border-[#0A2540]"
                />
              </div>
            </div>
          </div>
        </form>
      </StripeModal>

      {/* Nested Media Picker Drawer */}
      <MediaPickerDrawer
        open={pickerTarget !== null}
        onClose={() => setPickerTarget(null)}
        title={pickerTarget === 'main' ? 'اختيار الصورة الرئيسية من المكتبة' : 'إضافة صورة للمعرض من المكتبة'}
        onSelect={(selectedUrl) => {
          if (pickerTarget === 'main') {
            if (mainImage && mainImage !== selectedUrl) {
              setAdditionalImages((prev) => Array.from(new Set([mainImage, ...prev])));
            }
            setMainImage(selectedUrl);
          } else if (pickerTarget === 'extra') {
            if (!mainImage) setMainImage(selectedUrl);
            else setAdditionalImages((prev) => Array.from(new Set([...prev, selectedUrl])));
          }
        }}
      />
    </>
  );
}
