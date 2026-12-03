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
} from 'lucide-react';
import { StripeDrawer, StripeSwitch } from './AdminPrimitives';
import { adminFetch, uploadFilesToR2, type AdminProduct } from './AdminApi';
import { MediaPickerDrawer } from './R2MediaStudio';
import { SarSymbol } from '@/components/SarPrice';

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
    if (product) {
      setId(product.id);
      setCatalogGroup(product.catalog_group || 1);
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
    } else {
      setId('');
      setCatalogGroup(1);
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

      await adminFetch('/api/admin/products', {
        method: 'POST',
        body: JSON.stringify({
          id: id.trim(),
          catalog_group: catalogGroup,
          name: name.trim(),
          name_en: nameEn.trim(),
          category: category.trim(),
          description: description.trim(),
          base_price: parsedPrice,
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

  return (
    <>
      <StripeDrawer
        open={open}
        onClose={onClose}
        widthClass="max-w-[560px]"
        title={isNew ? 'إضافة منتج جديد' : product.name}
        subtitle={isNew ? 'يُحفظ مباشرة في قاعدة البيانات' : `كود المنتج: ${product.id}`}
        footer={
          <>
            <div>
              {!isNew && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleArchive}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#DC2626] hover:bg-[#FEF2F2] px-3 py-2 rounded-lg transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  إخفاء المنتج
                </button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 rounded-lg border border-[#E3E8EE] bg-white text-xs font-semibold text-[#475569] hover:bg-[#F1F5F9]"
              >
                إلغاء
              </button>
              <button
                type="submit"
                form="product-drawer-form"
                disabled={saving || uploadingImage}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0A2540] hover:bg-[#1A365D] disabled:opacity-60 text-white text-xs font-semibold transition-colors"
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                حفظ فوري
              </button>
            </div>
          </>
        }
      >
        <form id="product-drawer-form" onSubmit={handleSave} className="space-y-4">
          {error && (
            <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] text-xs font-medium">
              {error}
            </div>
          )}

          {/* Stripe Visual Media Gallery (ZERO raw URL inputs!) */}
          <div className="rounded-xl border border-[#E3E8EE] bg-[#F7F9FC]/70 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#0A2540] flex items-center gap-1.5">
                <ImageIcon className="w-4 h-4 text-[#E86011]" />
                صور المنتج
              </span>
              {!isNew && (
                <a
                  href={`/catalog/${encodeURIComponent(product.id)}/`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#E86011] hover:underline"
                >
                  عرض في المتجر
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>

            {/* Hidden file inputs */}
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

            {/* Main Image Showcase + Actions */}
            <div className="flex items-center gap-3.5 bg-white p-3 rounded-xl border border-[#E3E8EE]">
              <div className="relative w-20 h-20 rounded-lg overflow-hidden bg-[#F1F5F9] border border-[#E3E8EE] shrink-0">
                {mainImage ? (
                  <img src={mainImage} alt={name || id} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-[#94A3B8]">
                    <ImageIcon className="w-6 h-6" />
                  </div>
                )}
                <span className="absolute bottom-1 right-1 bg-[#0A2540]/85 text-white text-[9px] font-bold px-1.5 py-0.5 rounded">
                  رئيسية
                </span>
              </div>
              <div className="flex-1 min-w-0 space-y-2">
                <p className="text-xs font-semibold text-[#0A2540]">
                  {mainImage ? 'الصورة الرئيسية للمنتج' : 'لا توجد صورة رئيسية بعد'}
                </p>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={uploadingImage}
                    onClick={() => mainFileRef.current?.click()}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0A2540] hover:bg-[#1A365D] disabled:opacity-50 text-white text-[11px] font-semibold"
                  >
                    {uploadingImage ? <Loader2 className="w-3 h-3 animate-spin" /> : <Upload className="w-3 h-3" />}
                    رفع من جهازك
                  </button>
                  <button
                    type="button"
                    onClick={() => setPickerTarget('main')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E3E8EE] bg-white hover:bg-[#F7F9FC] text-[#0A2540] text-[11px] font-semibold"
                  >
                    <ImageIcon className="w-3 h-3 text-[#E86011]" />
                    اختيار من المكتبة
                  </button>
                  {mainImage && (
                    <button
                      type="button"
                      onClick={() => setMainImage('')}
                      className="p-1.5 rounded-lg text-[#64748B] hover:text-[#DC2626] hover:bg-[#FEF2F2]"
                      title="إزالة الصورة الرئيسية"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Additional Gallery Thumbnails */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-semibold text-[#596780]">
                  صور إضافية في المعرض ({additionalImages.length})
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={uploadingImage}
                    onClick={() => extraFilesRef.current?.click()}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0A2540] hover:text-[#E86011]"
                  >
                    <Plus className="w-3 h-3" />
                    رفع صور
                  </button>
                  <span className="text-[#CBD5E1]">|</span>
                  <button
                    type="button"
                    onClick={() => setPickerTarget('extra')}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#E86011] hover:underline"
                  >
                    من مكتبة الصور
                  </button>
                </div>
              </div>

              {additionalImages.length > 0 && (
                <div className="grid grid-cols-4 gap-2">
                  {additionalImages.map((imgUrl) => (
                    <div
                      key={imgUrl}
                      className="group relative aspect-square rounded-lg overflow-hidden border border-[#E3E8EE] bg-white"
                    >
                      <img src={imgUrl} alt="" loading="lazy" className="w-full h-full object-cover" />
                      <div className="absolute inset-0 bg-[#0A2540]/55 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => promoteToMain(imgUrl)}
                          title="تعيين كصورة رئيسية"
                          className="p-1.5 rounded-md bg-white text-[#E86011] hover:scale-105 transition-transform"
                        >
                          <Star className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeExtraImage(imgUrl)}
                          title="حذف من المعرض"
                          className="p-1.5 rounded-md bg-white text-[#DC2626] hover:scale-105 transition-transform"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* SKU + Catalog */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#0A2540] mb-1">كود المنتج (SKU)</label>
              <input
                type="text"
                value={id}
                disabled={!isNew}
                onChange={(e) => setId(e.target.value)}
                placeholder="SS-001"
                dir="ltr"
                className="w-full rounded-lg border border-[#E3E8EE] bg-white disabled:bg-[#F1F5F9] px-3 py-2 text-xs font-mono text-left focus:outline-none focus:border-[#0A2540]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0A2540] mb-1">الكتالوج</label>
              <select
                value={catalogGroup}
                onChange={(e) => setCatalogGroup(Number(e.target.value))}
                className="w-full rounded-lg border border-[#E3E8EE] bg-white px-3 py-2 text-xs focus:outline-none focus:border-[#0A2540]"
              >
                <option value={1}>الكتالوج الأساسي</option>
                <option value={2}>كتالوج الجملة (الثاني)</option>
              </select>
            </div>
          </div>

          {/* Name AR / EN */}
          <div>
            <label className="block text-xs font-semibold text-[#0A2540] mb-1">اسم المنتج (عربي)</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              className="w-full rounded-lg border border-[#E3E8EE] bg-white px-3 py-2 text-xs focus:outline-none focus:border-[#0A2540]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#0A2540] mb-1">اسم المنتج (إنجليزي — اختياري)</label>
            <input
              type="text"
              value={nameEn}
              onChange={(e) => setNameEn(e.target.value)}
              dir="ltr"
              className="w-full rounded-lg border border-[#E3E8EE] bg-white px-3 py-2 text-xs text-left focus:outline-none focus:border-[#0A2540]"
            />
          </div>

          {/* Category + Price */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#0A2540] mb-1">القسم</label>
              <input
                type="text"
                list="admin-categories-datalist"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-lg border border-[#E3E8EE] bg-white px-3 py-2 text-xs focus:outline-none focus:border-[#0A2540]"
              />
              <datalist id="admin-categories-datalist">
                {categories.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="flex items-center gap-1 text-xs font-semibold text-[#0A2540] mb-1">
                <span>السعر</span>
                <SarSymbol className="text-[#E86011]" />
                <span className="font-normal text-[#596780]">(شامل الضريبة — اختياري)</span>
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={basePrice}
                onChange={(e) => setBasePrice(e.target.value)}
                placeholder="فاضي = تسعيرة واتساب"
                dir="ltr"
                className="w-full rounded-lg border border-[#E3E8EE] bg-white px-3 py-2 text-xs font-mono text-left focus:outline-none focus:border-[#0A2540]"
              />
            </div>
          </div>

          {/* Stripe-style Toggle Controls */}
          <div className="rounded-xl border border-[#E3E8EE] divide-y divide-[#E3E8EE] bg-[#F7F9FC]/60">
            <div className="flex items-center justify-between gap-3 px-4 py-3">
              <div>
                <p className="text-xs font-semibold text-[#0A2540]">منشور في المتجر</p>
                <p className="text-[11px] text-[#596780]">عند إيقاف النشر يختفي المنتج من الكتالوج وتُغلق صفحته للزوار فوراً.</p>
              </div>
              <StripeSwitch checked={active} onChange={setActive} label="حالة النشر" />
            </div>
            <div className="flex items-center justify-between gap-3 px-4 py-3">
              <div>
                <p className="text-xs font-semibold text-[#0A2540]">يقبل طباعة شعار خاص</p>
                <p className="text-[11px] text-[#596780]">أوقفه للمنتجات الجاهزة فقط مثل فلاتر القهوة والمكائن.</p>
              </div>
              <StripeSwitch checked={printable} onChange={setPrintable} label="يقبل الطباعة" />
            </div>
            <div className="flex items-center justify-between gap-3 px-4 py-3">
              <div>
                <p className="text-xs font-semibold text-[#0A2540]">مستثنى من جميع الكوبونات</p>
                <p className="text-[11px] text-[#596780]">عند التفعيل لا يُطبّق عليه أي كود خصم في السلة.</p>
              </div>
              <StripeSwitch checked={couponExcluded} onChange={setCouponExcluded} label="مستثنى من الخصم" />
            </div>
          </div>

          {/* Description */}
          <div>
            <label className="block text-xs font-semibold text-[#0A2540] mb-1">الوصف</label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-lg border border-[#E3E8EE] bg-white px-3 py-2 text-xs focus:outline-none focus:border-[#0A2540]"
            />
          </div>
        </form>
      </StripeDrawer>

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
