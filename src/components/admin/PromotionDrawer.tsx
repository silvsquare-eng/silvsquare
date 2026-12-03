import { useEffect, useState } from 'react';
import { Loader2, Save, Trash2, Search, X, Check, Ban, Flame } from 'lucide-react';
import { StripeDrawer, StripeSwitch } from './AdminPrimitives';
import { adminFetch, type AdminPromotion, type AdminProduct } from './AdminApi';

export function PromotionDrawer({
  promotion,
  open,
  categories,
  onClose,
  onSaved,
}: {
  promotion: AdminPromotion | null;
  open: boolean;
  categories: { category: string; count: number }[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const isNew = !promotion;
  const [name, setName] = useState('');
  const [badgeText, setBadgeText] = useState('');
  const [type, setType] = useState<'percent' | 'fixed'>('percent');
  const [value, setValue] = useState('15');
  const [maxDiscount, setMaxDiscount] = useState('');
  const [scope, setScope] = useState<'all' | 'selected'>('all');
  const [startsAt, setStartsAt] = useState('');
  const [endsAt, setEndsAt] = useState('');
  const [active, setActive] = useState(true);
  const [stackableWithCoupon, setStackableWithCoupon] = useState(false);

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
    if (promotion) {
      setName(promotion.name);
      setBadgeText(promotion.badgeText || '');
      setType(promotion.type);
      setValue(String(promotion.value));
      setMaxDiscount(promotion.maxDiscount ? String(promotion.maxDiscount) : '');
      setScope(promotion.scope || 'all');
      setStartsAt(promotion.startsAt || '');
      setEndsAt(promotion.endsAt || '');
      setActive(promotion.active);
      setStackableWithCoupon(promotion.stackableWithCoupon);
      setIncludedCategories(promotion.includedCategories || []);
      setIncludedProducts(promotion.includedProducts || []);
      setExcludedProducts(promotion.excludedProducts || []);
      setPickerMode(promotion.scope === 'selected' ? 'include' : 'exclude');
    } else {
      setName('');
      setBadgeText('');
      setType('percent');
      setValue('15');
      setMaxDiscount('');
      setScope('all');
      setStartsAt('');
      setEndsAt('');
      setActive(true);
      setStackableWithCoupon(false);
      setIncludedCategories([]);
      setIncludedProducts([]);
      setExcludedProducts([]);
      setPickerMode('exclude');
    }
  }, [open, promotion]);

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
    const cleanName = name.trim();
    const numValue = Number(value);

    if (!cleanName) {
      setError('أدخل اسم العرض المباشر.');
      return;
    }
    if (!Number.isFinite(numValue) || numValue <= 0 || (type === 'percent' && numValue > 100)) {
      setError('أدخل قيمة خصم صحيحة (النسبة من 1 إلى 100).');
      return;
    }
    if (scope === 'selected' && includedCategories.length === 0 && includedProducts.length === 0) {
      setError('اختر قسماً واحداً أو منتجاً واحداً على الأقل، أو حوّل النطاق إلى «كل المنتجات».');
      return;
    }

    setSaving(true);
    try {
      await adminFetch('/api/admin/promotions', {
        method: 'POST',
        body: JSON.stringify({
          ...(promotion?.id ? { id: promotion.id } : {}),
          name: cleanName,
          badgeText: badgeText.trim(),
          type,
          value: numValue,
          maxDiscount: maxDiscount.trim() ? Number(maxDiscount.trim()) : null,
          scope,
          includedCategories: scope === 'selected' ? includedCategories : [],
          includedProducts: scope === 'selected' ? includedProducts : [],
          excludedProducts,
          startsAt: startsAt.trim(),
          endsAt: endsAt.trim(),
          active,
          priority: promotion?.priority ?? 10,
          stackableWithCoupon,
        }),
      });
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذّر حفظ العرض المباشر.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!promotion) return;
    setSaving(true);
    try {
      await adminFetch(`/api/admin/promotions?id=${encodeURIComponent(promotion.id)}`, { method: 'DELETE' });
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذّر حذف العرض.');
    } finally {
      setSaving(false);
    }
  };

  const previewBadge =
    badgeText.trim() ||
    (type === 'percent' ? `خصم ${value || 0}%` : `خصم ${value || 0} ر.س`);

  return (
    <StripeDrawer
      open={open}
      onClose={onClose}
      widthClass="max-w-[560px]"
      title={isNew ? 'إنشاء عرض مباشر (بدون كوبون)' : `تعديل العرض: ${promotion.name}`}
      subtitle="يتطبّق تلقائياً على بطاقات المنتجات والصفحة والسلة بدون ما يدخل العميل أي كود"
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
                حذف العرض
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
              form="promotion-drawer-form"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#E86011] hover:bg-[#D5520A] disabled:opacity-60 text-white text-xs font-semibold transition-colors"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              حفظ العرض المباشر
            </button>
          </div>
        </>
      }
    >
      <form id="promotion-drawer-form" onSubmit={handleSave} className="space-y-4">
        {error && (
          <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] text-xs font-medium">
            {error}
          </div>
        )}

        {/* Live Badge Preview */}
        <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#FFF7F2] border border-[#FED7AA]">
          <div className="text-xs">
            <p className="font-bold text-[#9A3412]">معاينة الشارة على صورة المنتج</p>
            <p className="text-[11px] text-[#9A3412]/80 mt-0.5">يظهر السعر القديم مشطوب والسعر الجديد بالأخضر تلقائياً</p>
          </div>
          <span className="inline-flex items-center gap-1 bg-[#E86011] text-white text-[11px] font-extrabold px-2.5 py-1 rounded-full shadow-xs shrink-0">
            <Flame className="w-3 h-3" />
            {previewBadge}
          </span>
        </div>

        {/* Name + Active Switch */}
        <div className="flex items-end gap-3">
          <div className="flex-1">
            <label className="block text-xs font-semibold text-[#0A2540] mb-1">اسم العرض</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="مثال: عرض نهاية الأسبوع على الأكواب"
              required
              className="w-full rounded-lg border border-[#E3E8EE] bg-white px-3 py-2 text-xs font-semibold focus:outline-none focus:border-[#0A2540]"
            />
          </div>
          <div className="flex items-center gap-2 px-3 py-2 rounded-lg border border-[#E3E8EE] bg-[#F7F9FC]">
            <span className="text-xs font-semibold text-[#0A2540]">{active ? 'مفعّل' : 'موقّف'}</span>
            <StripeSwitch checked={active} onChange={setActive} label="حالة العرض" />
          </div>
        </div>

        {/* Badge Text */}
        <div>
          <label className="block text-xs font-semibold text-[#0A2540] mb-1">
            نص الشارة على البطاقة <span className="font-normal text-[#596780]">(اختياري — لو فاضي نكتب الخصم تلقائياً)</span>
          </label>
          <input
            type="text"
            value={badgeText}
            onChange={(e) => setBadgeText(e.target.value)}
            placeholder="مثال: عرض خاص 15% أو وفر 20 ر.س"
            className="w-full rounded-lg border border-[#E3E8EE] bg-white px-3 py-2 text-xs focus:outline-none focus:border-[#0A2540]"
          />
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
              {type === 'percent' ? 'نسبة الخصم (%)' : 'قيمة الخصم للوحدة (ر.س)'}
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

        {/* Schedule + Max Cap */}
        <div className="grid grid-cols-3 gap-2.5">
          <div>
            <label className="block text-[11px] font-semibold text-[#596780] mb-1">تاريخ البداية</label>
            <input
              type="date"
              value={startsAt}
              onChange={(e) => setStartsAt(e.target.value)}
              dir="ltr"
              className="w-full rounded-lg border border-[#E3E8EE] bg-white px-2.5 py-2 text-xs font-mono text-left focus:outline-none focus:border-[#0A2540]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[#596780] mb-1">تاريخ النهاية</label>
            <input
              type="date"
              value={endsAt}
              onChange={(e) => setEndsAt(e.target.value)}
              dir="ltr"
              className="w-full rounded-lg border border-[#E3E8EE] bg-white px-2.5 py-2 text-xs font-mono text-left focus:outline-none focus:border-[#0A2540]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[#596780] mb-1">سقف للوحدة (ر.س)</label>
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
        </div>

        {/* Stackable with Coupon Switch */}
        <div className="flex items-center justify-between gap-3 p-3 rounded-xl border border-[#E3E8EE] bg-[#F7F9FC]">
          <div>
            <p className="text-xs font-semibold text-[#0A2540]">السماح بالجمع مع كود كوبون</p>
            <p className="text-[11px] text-[#596780]">
              لو مقفل، ما ينحسب خصم كوبون إضافي فوق سعر العرض المباشر.
            </p>
          </div>
          <StripeSwitch
            checked={stackableWithCoupon}
            onChange={setStackableWithCoupon}
            label="الجمع مع الكوبون"
          />
        </div>

        {/* Scope Selector (Zero Commas!) */}
        <div className="rounded-xl border border-[#E3E8EE] p-4 space-y-4 bg-[#F7F9FC]/60">
          <div>
            <label className="block text-xs font-bold text-[#0A2540] mb-2">المنتجات المشمولة بالعرض</label>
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
                <p className="text-[11px] text-[#596780] mt-0.5">خصم عام على كل الكتالوج مع إمكانية الاستثناء</p>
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
                <p className="text-[11px] text-[#596780] mt-0.5">اختر بالضغط والصور بدون فواصل</p>
              </button>
            </div>
          </div>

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
                    ? 'ابحث بالاسم أو الكود لإضافة منتج يشمله العرض...'
                    : 'ابحث بالاسم أو الكود لاستثناء منتج من العرض...'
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
                        <X className="w-3 h-3 hover:text-[#DC2626]" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </form>
    </StripeDrawer>
  );
}
