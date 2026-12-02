import { useEffect, useState } from 'react';
import { Loader2, Save, Trash2, Search, X, Check, Ban } from 'lucide-react';
import { StripeDrawer, StripeSwitch } from './AdminPrimitives';
import { adminFetch, type AdminCoupon, type AdminProduct } from './AdminApi';

export function CouponDrawer({
  coupon,
  open,
  categories,
  onClose,
  onSaved,
}: {
  coupon: AdminCoupon | null;
  open: boolean;
  categories: { category: string; count: number }[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const isNew = !coupon;
  const [code, setCode] = useState('');
  const [type, setType] = useState<'percent' | 'fixed'>('percent');
  const [value, setValue] = useState('10');
  const [scope, setScope] = useState<'all' | 'selected'>('all');
  const [minOrder, setMinOrder] = useState('');
  const [maxDiscount, setMaxDiscount] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [active, setActive] = useState(true);
  const [label, setLabel] = useState('');
  const [note, setNote] = useState('');

  const [includedCategories, setIncludedCategories] = useState<string[]>([]);
  const [includedProducts, setIncludedProducts] = useState<string[]>([]);
  const [excludedProducts, setExcludedProducts] = useState<string[]>([]);

  // Visual product picker state (zero commas!)
  const [pickerMode, setPickerMode] = useState<'include' | 'exclude'>('include');
  const [pickerQuery, setPickerQuery] = useState('');
  const [pickerResults, setPickerResults] = useState<AdminProduct[]>([]);
  const [pickerLoading, setPickerLoading] = useState(false);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    setPickerQuery('');
    setPickerResults([]);
    if (coupon) {
      setCode(coupon.code);
      setType(coupon.type);
      setValue(String(coupon.value));
      setScope(coupon.scope || 'all');
      setMinOrder(coupon.minOrder ? String(coupon.minOrder) : '');
      setMaxDiscount(coupon.maxDiscount ? String(coupon.maxDiscount) : '');
      setExpiresAt(coupon.expiresAt || '');
      setActive(coupon.active);
      setLabel(coupon.label || '');
      setNote(coupon.note || '');
      setIncludedCategories(coupon.includedCategories || []);
      setIncludedProducts(coupon.includedProducts || []);
      setExcludedProducts(coupon.excludedProducts || []);
      setPickerMode(coupon.scope === 'selected' ? 'include' : 'exclude');
    } else {
      setCode('');
      setType('percent');
      setValue('10');
      setScope('all');
      setMinOrder('');
      setMaxDiscount('');
      setExpiresAt('');
      setActive(true);
      setLabel('');
      setNote('');
      setIncludedCategories([]);
      setIncludedProducts([]);
      setExcludedProducts([]);
      setPickerMode('exclude');
    }
  }, [open, coupon]);

  // Live visual product search inside Drawer
  useEffect(() => {
    if (!open) return;
    const trimmed = pickerQuery.trim();
    if (!trimmed) {
      setPickerResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      setPickerLoading(true);
      try {
        const res = await adminFetch<{ items: AdminProduct[] }>(
          `/api/admin/products?q=${encodeURIComponent(trimmed)}&limit=10`
        );
        setPickerResults(res.items || []);
      } catch {
        setPickerResults([]);
      } finally {
        setPickerLoading(false);
      }
    }, 220);

    return () => clearTimeout(timer);
  }, [open, pickerQuery]);

  const toggleCategory = (cat: string) => {
    setIncludedCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  const toggleProductInList = (sku: string, mode: 'include' | 'exclude') => {
    const upper = sku.toUpperCase();
    if (mode === 'include') {
      setExcludedProducts((prev) => prev.filter((x) => x !== upper));
      setIncludedProducts((prev) =>
        prev.includes(upper) ? prev.filter((x) => x !== upper) : [...prev, upper]
      );
    } else {
      setIncludedProducts((prev) => prev.filter((x) => x !== upper));
      setExcludedProducts((prev) =>
        prev.includes(upper) ? prev.filter((x) => x !== upper) : [...prev, upper]
      );
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanCode = code.trim().toUpperCase().replace(/\s+/g, '');
    const numValue = Number(value);

    if (!cleanCode) {
      setError('أدخل كود الكوبون.');
      return;
    }
    if (!Number.isFinite(numValue) || numValue <= 0 || (type === 'percent' && numValue > 100)) {
      setError('أدخل قيمة خصم صحيحة (النسبة من 1 إلى 100).');
      return;
    }

    setSaving(true);
    try {
      await adminFetch('/api/admin/coupons', {
        method: 'POST',
        body: JSON.stringify({
          code: cleanCode,
          type,
          value: numValue,
          scope,
          minOrder: minOrder.trim() ? Number(minOrder.trim()) : null,
          maxDiscount: maxDiscount.trim() ? Number(maxDiscount.trim()) : null,
          includedCategories: scope === 'selected' ? includedCategories : [],
          includedProducts: scope === 'selected' ? includedProducts : [],
          excludedProducts,
          expiresAt: expiresAt.trim(),
          active,
          label: label.trim(),
          note: note.trim(),
        }),
      });
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذّر حفظ الكوبون.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!coupon) return;
    setSaving(true);
    try {
      await adminFetch(`/api/admin/coupons?code=${encodeURIComponent(coupon.code)}`, { method: 'DELETE' });
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذّر حذف الكوبون.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <StripeDrawer
      open={open}
      onClose={onClose}
      widthClass="max-w-[560px]"
      title={isNew ? 'إنشاء كوبون خصم جديد' : `تعديل الكوبون ${coupon.code}`}
      subtitle="اختيار المنتجات والأقسام بالبحث والضغط — بدون أي فواصل"
      footer={
        <>
          <div>
            {!isNew && (
              <button
                type="button"
                disabled={saving}
                onClick={handleDelete}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#DC2626] hover:bg-[#FEF2F2] px-3 py-2 rounded-lg transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                حذف الكوبون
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
              form="coupon-drawer-form"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0A2540] hover:bg-[#1A365D] disabled:opacity-60 text-white text-xs font-semibold transition-colors"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              حفظ الكوبون
            </button>
          </div>
        </>
      }
    >
      <form id="coupon-drawer-form" onSubmit={handleSave} className="space-y-4">
        {error && (
          <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] text-xs font-medium">
            {error}
          </div>
        )}

        {/* Code + Active Switch */}
        <div className="flex items-end gap-3">
          <div className="flex-1">
            <label className="block text-xs font-semibold text-[#0A2540] mb-1">كود الكوبون</label>
            <input
              type="text"
              value={code}
              disabled={!isNew}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="VIP10"
              dir="ltr"
              required
              className="w-full rounded-lg border border-[#E3E8EE] bg-white disabled:bg-[#F1F5F9] px-3 py-2 text-sm font-mono font-bold uppercase text-left focus:outline-none focus:border-[#0A2540]"
            />
          </div>
          <div className="flex items-center gap-2 px-3 py-2 rounded-lg border border-[#E3E8EE] bg-[#F7F9FC]">
            <span className="text-xs font-semibold text-[#0A2540]">{active ? 'مفعّل' : 'موقّف'}</span>
            <StripeSwitch checked={active} onChange={setActive} label="حالة الكوبون" />
          </div>
        </div>

        {/* Type + Value */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[#0A2540] mb-1">نوع الخصم</label>
            <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#F1F5F9]">
              <button
                type="button"
                onClick={() => setType('percent')}
                className={`py-1.5 rounded-md text-xs font-semibold transition-colors ${
                  type === 'percent' ? 'bg-white text-[#0A2540] shadow-xs' : 'text-[#596780]'
                }`}
              >
                نسبة %
              </button>
              <button
                type="button"
                onClick={() => setType('fixed')}
                className={`py-1.5 rounded-md text-xs font-semibold transition-colors ${
                  type === 'fixed' ? 'bg-white text-[#0A2540] shadow-xs' : 'text-[#596780]'
                }`}
              >
                مبلغ ثابت (ر.س)
              </button>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#0A2540] mb-1">
              {type === 'percent' ? 'نسبة الخصم (%)' : 'قيمة الخصم (ر.س)'}
            </label>
            <input
              type="number"
              min="0.01"
              max={type === 'percent' ? '100' : undefined}
              step="0.01"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              dir="ltr"
              required
              className="w-full rounded-lg border border-[#E3E8EE] bg-white px-3 py-2 text-xs font-mono text-left focus:outline-none focus:border-[#0A2540]"
            />
          </div>
        </div>

        {/* Limits + Expiry */}
        <div className="grid grid-cols-3 gap-2.5">
          <div>
            <label className="block text-[11px] font-semibold text-[#596780] mb-1">الحد الأدنى (ر.س)</label>
            <input
              type="number"
              min="0"
              value={minOrder}
              onChange={(e) => setMinOrder(e.target.value)}
              placeholder="اختياري"
              dir="ltr"
              className="w-full rounded-lg border border-[#E3E8EE] bg-white px-2.5 py-2 text-xs font-mono text-left focus:outline-none focus:border-[#0A2540]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[#596780] mb-1">سقف الخصم (ر.س)</label>
            <input
              type="number"
              min="0"
              value={maxDiscount}
              onChange={(e) => setMaxDiscount(e.target.value)}
              placeholder="اختياري"
              dir="ltr"
              className="w-full rounded-lg border border-[#E3E8EE] bg-white px-2.5 py-2 text-xs font-mono text-left focus:outline-none focus:border-[#0A2540]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[#596780] mb-1">تاريخ الانتهاء</label>
            <input
              type="date"
              value={expiresAt}
              onChange={(e) => setExpiresAt(e.target.value)}
              dir="ltr"
              className="w-full rounded-lg border border-[#E3E8EE] bg-white px-2.5 py-2 text-xs font-mono text-left focus:outline-none focus:border-[#0A2540]"
            />
          </div>
        </div>

        {/* Scope Selector */}
        <div className="rounded-xl border border-[#E3E8EE] p-4 space-y-4 bg-[#F7F9FC]/60">
          <div>
            <label className="block text-xs font-bold text-[#0A2540] mb-2">نطاق تطبيق الخصم</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setScope('all');
                  setPickerMode('exclude');
                }}
                className={`p-3 rounded-lg border text-start transition-all ${
                  scope === 'all'
                    ? 'bg-white border-[#0A2540] ring-2 ring-[#0A2540]/10'
                    : 'bg-white/60 border-[#E3E8EE] hover:border-[#CBD5E1]'
                }`}
              >
                <p className="text-xs font-bold text-[#0A2540]">كل المنتجات</p>
                <p className="text-[11px] text-[#596780] mt-0.5">يشمل الكتالوج كامل مع إمكانية استثناء أصناف</p>
              </button>
              <button
                type="button"
                onClick={() => {
                  setScope('selected');
                  setPickerMode('include');
                }}
                className={`p-3 rounded-lg border text-start transition-all ${
                  scope === 'selected'
                    ? 'bg-white border-[#E86011] ring-2 ring-[#E86011]/15'
                    : 'bg-white/60 border-[#E3E8EE] hover:border-[#CBD5E1]'
                }`}
              >
                <p className="text-xs font-bold text-[#0A2540]">أقسام أو منتجات محددة</p>
                <p className="text-[11px] text-[#596780] mt-0.5">تختارها بالضغط والصور بدون فواصل</p>
              </button>
            </div>
          </div>

          {/* Clickable Category Chips when scope === 'selected' */}
          {scope === 'selected' && categories.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-[#0A2540] mb-2">
                الأقسام المشمولة ({includedCategories.length})
              </p>
              <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto">
                {categories.map((cat) => {
                  const selected = includedCategories.includes(cat.category);
                  return (
                    <button
                      key={cat.category}
                      type="button"
                      onClick={() => toggleCategory(cat.category)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                        selected
                          ? 'bg-[#0A2540] text-white border-[#0A2540]'
                          : 'bg-white text-[#475569] border-[#E3E8EE] hover:border-[#94A3B8]'
                      }`}
                    >
                      {selected && <Check className="w-3 h-3" />}
                      {cat.category}
                      <span className="opacity-65">({cat.count})</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Visual Product Picker WITH THUMBNAILS */}
          <div className="space-y-2.5 pt-2 border-t border-[#E3E8EE]">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[#0A2540]">اختيار منتجات بالصور (بحث فوري)</p>
              {scope === 'selected' && (
                <div className="inline-flex rounded-md bg-[#E2E8F0]/70 p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setPickerMode('include')}
                    className={`px-2 py-0.5 rounded font-semibold ${
                      pickerMode === 'include' ? 'bg-white text-[#0E9F6E] shadow-xs' : 'text-[#596780]'
                    }`}
                  >
                    + مشمولة ({includedProducts.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setPickerMode('exclude')}
                    className={`px-2 py-0.5 rounded font-semibold ${
                      pickerMode === 'exclude' ? 'bg-white text-[#DC2626] shadow-xs' : 'text-[#596780]'
                    }`}
                  >
                    − مستثناة ({excludedProducts.length})
                  </button>
                </div>
              )}
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#64748B] absolute right-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={pickerQuery}
                onChange={(e) => setPickerQuery(e.target.value)}
                placeholder={
                  pickerMode === 'include'
                    ? 'ابحث بالاسم أو الكود لإضافة منتج يشمله الخصم...'
                    : 'ابحث بالاسم أو الكود لاستثناء منتج من الخصم...'
                }
                className="w-full rounded-lg border border-[#E3E8EE] bg-white pr-9 pl-3 py-2 text-xs focus:outline-none focus:border-[#0A2540]"
              />
              {pickerLoading && (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
              )}
            </div>

            {pickerResults.length > 0 && (
              <div className="rounded-lg border border-[#E3E8EE] bg-white divide-y divide-[#F1F5F9] max-h-52 overflow-y-auto">
                {pickerResults.map((p) => {
                  const upper = p.id.toUpperCase();
                  const isSelected =
                    pickerMode === 'include'
                      ? includedProducts.includes(upper)
                      : excludedProducts.includes(upper);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => toggleProductInList(p.id, pickerMode)}
                      className={`w-full flex items-center gap-2.5 p-2 text-start hover:bg-[#F7F9FC] transition-colors ${
                        isSelected ? (pickerMode === 'include' ? 'bg-[#ECFDF5]/60' : 'bg-[#FEF2F2]/60') : ''
                      }`}
                    >
                      {p.main_image ? (
                        <img
                          src={p.main_image}
                          alt={p.name}
                          className="w-9 h-9 rounded-md object-cover border border-[#E3E8EE] shrink-0"
                        />
                      ) : (
                        <div className="w-9 h-9 rounded-md bg-[#F1F5F9] shrink-0" />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-[#0A2540] truncate">{p.name}</p>
                        <p className="text-[11px] text-[#596780] font-mono">
                          {p.id} • {p.category}
                        </p>
                      </div>
                      <span
                        className={`text-[11px] font-bold px-2 py-0.5 rounded-md shrink-0 ${
                          isSelected
                            ? pickerMode === 'include'
                              ? 'bg-[#0E9F6E] text-white'
                              : 'bg-[#DC2626] text-white'
                            : 'bg-[#F1F5F9] text-[#475569]'
                        }`}
                      >
                        {isSelected ? (pickerMode === 'include' ? 'مشمول ✓' : 'مستثنى ✕') : 'اختيار'}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Selected Included Product Chips */}
            {scope === 'selected' && includedProducts.length > 0 && (
              <div>
                <p className="text-[11px] font-semibold text-[#047857] mb-1">منتجات مشمولة ({includedProducts.length}):</p>
                <div className="flex flex-wrap gap-1.5">
                  {includedProducts.map((sku) => (
                    <span
                      key={sku}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#ECFDF5] border border-[#A7F3D0] text-[#047857] text-[11px] font-mono font-semibold"
                    >
                      {sku}
                      <button type="button" onClick={() => toggleProductInList(sku, 'include')} aria-label={`إزالة ${sku}`}>
                        <X className="w-3 h-3 hover:text-[#DC2626]" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Selected Excluded Product Chips */}
            {excludedProducts.length > 0 && (
              <div>
                <p className="text-[11px] font-semibold text-[#B91C1C] mb-1 flex items-center gap-1">
                  <Ban className="w-3 h-3" />
                  منتجات مستثناة ({excludedProducts.length}):
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {excludedProducts.map((sku) => (
                    <span
                      key={sku}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] text-[11px] font-mono font-semibold"
                    >
                      {sku}
                      <button type="button" onClick={() => toggleProductInList(sku, 'exclude')} aria-label={`إزالة ${sku}`}>
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Label + Note */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[#0A2540] mb-1">اسم الحملة (يظهر للعميل)</label>
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="خصم عملاء VIP"
              className="w-full rounded-lg border border-[#E3E8EE] bg-white px-3 py-2 text-xs focus:outline-none focus:border-[#0A2540]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#0A2540] mb-1">ملاحظة داخلية</label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="لعملاء الخبر والدمام"
              className="w-full rounded-lg border border-[#E3E8EE] bg-white px-3 py-2 text-xs focus:outline-none focus:border-[#0A2540]"
            />
          </div>
        </div>
      </form>
    </StripeDrawer>
  );
}
