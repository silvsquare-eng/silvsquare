import { useEffect, useState } from 'react';
import { Loader2, Save, Trash2, ExternalLink } from 'lucide-react';
import { StripeDrawer, StripeSwitch } from './AdminPrimitives';
import { adminFetch, type AdminProduct } from './AdminApi';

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
  const [mainImage, setMainImage] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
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
      setMainImage(product.main_image || '');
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
      setMainImage('');
    }
  }, [open, product, categories]);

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
          main_image: mainImage.trim(),
          additional_images: product?.additional_images || [],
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
    <StripeDrawer
      open={open}
      onClose={onClose}
      title={isNew ? 'إضافة منتج جديد' : product.name}
      subtitle={isNew ? 'يُحفظ مباشرة في قاعدة البيانات D1' : `SKU: ${product.id}`}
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
              disabled={saving}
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

        {/* Preview Strip */}
        <div className="flex items-center gap-3 p-3 rounded-xl bg-[#F7F9FC] border border-[#E3E8EE]">
          {mainImage ? (
            <img
              src={mainImage}
              alt={name || id}
              className="w-16 h-16 rounded-lg object-cover bg-white border border-[#E3E8EE] shrink-0"
            />
          ) : (
            <div className="w-16 h-16 rounded-lg bg-[#E2E8F0] flex items-center justify-center text-[11px] text-[#64748B] shrink-0">
              بدون صورة
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-[#0A2540] truncate">{name || 'اسم المنتج'}</p>
            <p className="text-[11px] font-mono text-[#596780] mt-0.5">{id || 'SKU'}</p>
            {!isNew && (
              <a
                href={`/catalog/${encodeURIComponent(product.id)}/`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#E86011] hover:underline mt-1"
              >
                عرض في المتجر
                <ExternalLink className="w-3 h-3" />
              </a>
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
            <label className="block text-xs font-semibold text-[#0A2540] mb-1">السعر بالريال (اختياري)</label>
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

        {/* Description & Image URL */}
        <div>
          <label className="block text-xs font-semibold text-[#0A2540] mb-1">الوصف</label>
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-lg border border-[#E3E8EE] bg-white px-3 py-2 text-xs focus:outline-none focus:border-[#0A2540]"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-[#0A2540] mb-1">رابط الصورة الرئيسية</label>
          <input
            type="url"
            value={mainImage}
            onChange={(e) => setMainImage(e.target.value)}
            dir="ltr"
            placeholder="https://..."
            className="w-full rounded-lg border border-[#E3E8EE] bg-white px-3 py-2 text-xs font-mono text-left focus:outline-none focus:border-[#0A2540]"
          />
        </div>
      </form>
    </StripeDrawer>
  );
}
