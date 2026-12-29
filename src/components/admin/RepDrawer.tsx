import { useEffect, useState } from 'react';
import { Loader2, Save, Trash2, Copy, Check } from 'lucide-react';
import { StripeDrawer, StripeSwitch } from './AdminPrimitives';
import { adminFetch, type AdminRep } from './AdminApi';

export function RepDrawer({
  rep,
  open,
  onClose,
  onSaved,
}: {
  rep: AdminRep | null;
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const isNew = !rep;
  const [slug, setSlug] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [active, setActive] = useState(true);
  const [showInQr, setShowInQr] = useState(true);
  const [qrName, setQrName] = useState('');
  const [qrRole, setQrRole] = useState('مستشار المبيعات');
  const [qrOrder, setQrOrder] = useState('10');
  const [mobilePin, setMobilePin] = useState('');
  const [dailyTarget, setDailyTarget] = useState('10');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [copiedUrl, setCopiedUrl] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    setCopiedUrl('');
    if (rep) {
      setSlug(rep.slug);
      setName(rep.name || '');
      setPhone(rep.phone || '');
      setNotes(rep.notes || '');
      setActive(rep.active);
      setShowInQr(rep.showInQr !== false);
      setQrName(rep.qrName || '');
      setQrRole(rep.qrRole || 'مستشار المبيعات');
      setQrOrder(String(rep.qrOrder ?? 10));
      setMobilePin(rep.mobilePin || '');
      setDailyTarget(String(rep.dailyTarget ?? 10));
    } else {
      setSlug('');
      setName('');
      setPhone('');
      setNotes('');
      setActive(true);
      setShowInQr(true);
      setQrName('');
      setQrRole('مستشار المبيعات');
      setQrOrder('10');
      setMobilePin('');
      setDailyTarget('10');
    }
  }, [open, rep]);

  const cleanPreviewSlug = slug
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9_-]/g, '');

  const handleCopy = async (url: string, tag: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedUrl(tag);
      setTimeout(() => setCopiedUrl(''), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!cleanPreviewSlug || cleanPreviewSlug.length < 2) {
      setError('أدخل معرّف الرابط بالإنجليزية (مثال: ahmed أو busultan).');
      return;
    }
    if (!phone.trim() || phone.replace(/\D/g, '').length < 9) {
      setError('أدخل رقم واتساب صحيح (مثال: 05xxxxxxxx أو 9665xxxxxxxx).');
      return;
    }

    const trimmedName = name.trim();
    let effectiveQrName = qrName.trim();
    // If the admin renamed the rep in the main name field while qrName was still the generic default,
    // automatically reflect the new name on the QR page instead of shadowing it with "فريق المبيعات".
    if (
      rep &&
      trimmedName &&
      trimmedName !== rep.name &&
      (effectiveQrName === '' || effectiveQrName === 'فريق المبيعات' || effectiveQrName === rep.name)
    ) {
      effectiveQrName = trimmedName;
    }

    setSaving(true);
    try {
      await adminFetch('/api/admin/reps', {
        method: 'POST',
        body: JSON.stringify({
          slug: cleanPreviewSlug,
          name: trimmedName,
          phone: phone.trim(),
          active,
          showInQr,
          qrName: effectiveQrName,
          qrRole: qrRole.trim() || 'مستشار المبيعات',
          qrOrder: Number(qrOrder) || 10,
          mobilePin: mobilePin.replace(/\D/g, '').trim(),
          dailyTarget: Math.max(1, Math.min(100, Number(dailyTarget) || 10)),
          notes: notes.trim(),
        }),
      });
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذّر حفظ بيانات المندوب.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!rep) return;
    setSaving(true);
    try {
      await adminFetch(`/api/admin/reps?slug=${encodeURIComponent(rep.slug)}`, { method: 'DELETE' });
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذّر حذف المندوب.');
    } finally {
      setSaving(false);
    }
  };

  const catalog1Url = cleanPreviewSlug ? `https://silvsquare.com/catalog/?rep=${cleanPreviewSlug}` : '';
  const catalog2Url = cleanPreviewSlug ? `https://silvsquare.com/catalog2/?rep=${cleanPreviewSlug}` : '';
  const qrUrl = cleanPreviewSlug ? `https://qr.silvsquare.com/?rep=${cleanPreviewSlug}` : '';
  const repMobileUrl = 'https://silvsquare.com/rep/';
  const defaultPinHint = phone.replace(/\D/g, '').slice(-4) || '1234';

  return (
    <StripeDrawer
      open={open}
      onClose={onClose}
      widthClass="max-w-[500px]"
      title={isNew ? 'إضافة مندوب مبيعات جديد' : `تعديل المندوب: ${rep.name || rep.slug}`}
      subtitle="التفعيل والإيقاف والإضافة تتطبّق فوراً على روابط الكتالوج وواتساب وصفحة QR"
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
                حذف المندوب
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
              form="rep-drawer-form"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0A2540] hover:bg-[#1A365D] disabled:opacity-60 text-white text-xs font-semibold transition-colors"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              حفظ المندوب
            </button>
          </div>
        </>
      }
    >
      <form id="rep-drawer-form" onSubmit={handleSave} className="space-y-4">
        {error && (
          <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] text-xs font-medium">
            {error}
          </div>
        )}

        <div className="flex items-end gap-3">
          <div className="flex-1">
            <label className="block text-xs font-semibold text-[#0A2540] mb-1">
              معرّف الرابط (Slug) <span className="font-normal text-[#596780]">— إنجليزي فقط</span>
            </label>
            <input
              type="text"
              value={slug}
              disabled={!isNew}
              onChange={(e) => setSlug(e.target.value)}
              placeholder="مثال: ahmed أو busultan"
              dir="ltr"
              required
              className="w-full rounded-lg border border-[#E3E8EE] bg-white disabled:bg-[#F1F5F9] px-3 py-2 text-xs font-mono font-bold text-left focus:outline-none focus:border-[#0A2540]"
            />
          </div>
          <div className="flex items-center gap-2 px-3 py-2 rounded-lg border border-[#E3E8EE] bg-[#F7F9FC]">
            <span className="text-xs font-semibold text-[#0A2540]">{active ? 'فعّال' : 'موقّف'}</span>
            <StripeSwitch checked={active} onChange={setActive} label="حالة المندوب" />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[#0A2540] mb-1">اسم المندوب</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="مثال: أحمد العتيبي"
              className="w-full rounded-lg border border-[#E3E8EE] bg-white px-3 py-2 text-xs focus:outline-none focus:border-[#0A2540]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#0A2540] mb-1">رقم واتساب المندوب</label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="05xxxxxxxx أو 9665xxxxxxxx"
              dir="ltr"
              required
              className="w-full rounded-lg border border-[#E3E8EE] bg-white px-3 py-2 text-xs font-mono text-left focus:outline-none focus:border-[#0A2540]"
            />
          </div>
        </div>

        {/* QR Directory Visibility & Display Role */}
        <div className="rounded-xl border border-[#E3E8EE] bg-[#F7F9FC] p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold text-[#0A2540]">إظهار المندوب في صفحة الباركود العامة (/qr/)</p>
              <p className="text-[11px] text-[#596780] mt-0.5">
                لو مقفل، يبقى المندوب مفعّل وروابطه المباشرة شغّالة، لكن ما يظهر في قائمة /qr/ العامة.
              </p>
            </div>
            <StripeSwitch
              checked={showInQr}
              onChange={setShowInQr}
              label="إظهار في صفحة الباركود"
            />
          </div>

          <div className="space-y-2.5 pt-2 border-t border-[#E3E8EE]">
            <div>
              <label className="block text-[11px] font-semibold text-[#596780] mb-1">
                الاسم الظاهر في صفحة الباركود <span className="font-normal">(لو فاضي يظهر اسم المندوب)</span>
              </label>
              <input
                type="text"
                value={qrName}
                onChange={(e) => setQrName(e.target.value)}
                placeholder="مثال: فريق المبيعات أو أبو سلطان أو مبيعات الرياض"
                className="w-full rounded-lg border border-[#E3E8EE] bg-white px-2.5 py-1.5 text-xs focus:outline-none focus:border-[#0A2540]"
              />
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              <div className="col-span-2">
                <label className="block text-[11px] font-semibold text-[#596780] mb-1">المسمى الوظيفي في صفحة الباركود</label>
                <input
                  type="text"
                  value={qrRole}
                  onChange={(e) => setQrRole(e.target.value)}
                  placeholder="مستشار المبيعات"
                  className="w-full rounded-lg border border-[#E3E8EE] bg-white px-2.5 py-1.5 text-xs focus:outline-none focus:border-[#0A2540]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#596780] mb-1">الترتيب</label>
                <input
                  type="number"
                  value={qrOrder}
                  onChange={(e) => setQrOrder(e.target.value)}
                  dir="ltr"
                  className="w-full rounded-lg border border-[#E3E8EE] bg-white px-2.5 py-1.5 text-xs font-mono text-left focus:outline-none focus:border-[#0A2540]"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Mobile Rep App Settings (/rep/) */}
        <div className="rounded-xl border border-[#E3E8EE] bg-[#FFFBF8] p-3.5 space-y-2.5">
          <div>
            <p className="text-xs font-bold text-[#0A2540]">شاشة جوال المندوب الميداني (/rep/)</p>
            <p className="text-[11px] text-[#596780] mt-0.5">
              لو تركت رمز الدخول فاضي، يدخل المندوب تلقائياً بآخر 4 أرقام من رقم جواله ({defaultPinHint}).
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-[#596780] mb-1">
                رمز الدخول PIN (4–6 أرقام)
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={mobilePin}
                onChange={(e) => setMobilePin(e.target.value.replace(/\D/g, ''))}
                placeholder={`افتراضي: ${defaultPinHint}`}
                dir="ltr"
                className="w-full rounded-lg border border-[#E3E8EE] bg-white px-2.5 py-1.5 text-xs font-mono text-left focus:outline-none focus:border-[#0A2540]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#596780] mb-1">
                الهدف اليومي للزيارات
              </label>
              <input
                type="number"
                min={1}
                max={100}
                value={dailyTarget}
                onChange={(e) => setDailyTarget(e.target.value)}
                dir="ltr"
                className="w-full rounded-lg border border-[#E3E8EE] bg-white px-2.5 py-1.5 text-xs font-mono text-left focus:outline-none focus:border-[#0A2540]"
              />
            </div>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#0A2540] mb-1">ملاحظة داخلية (اختياري)</label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="مثال: مبيعات الشرقية والرياض"
            className="w-full rounded-lg border border-[#E3E8EE] bg-white px-3 py-2 text-xs focus:outline-none focus:border-[#0A2540]"
          />
        </div>

        {cleanPreviewSlug && (
          <div className="rounded-xl border border-[#E3E8EE] bg-[#F7F9FC] p-3.5 space-y-2">
            <p className="text-xs font-bold text-[#0A2540]">روابط المندوب الجاهزة للنسخ</p>
            {[
              { tag: 'cat1', label: 'الكتالوج الأساسي', url: catalog1Url },
              { tag: 'cat2', label: 'كتالوج الجملة', url: catalog2Url },
              { tag: 'qr', label: 'صفحة الباركود QR', url: qrUrl },
              { tag: 'rep-app', label: 'شاشة جوال المندوب (CRM)', url: repMobileUrl },
            ].map((item) => (
              <div
                key={item.tag}
                className="flex items-center justify-between gap-2 bg-white border border-[#E3E8EE] rounded-lg px-2.5 py-2"
              >
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-[#0A2540]">{item.label}</p>
                  <p className="text-[11px] font-mono text-[#596780] truncate" dir="ltr">
                    {item.url}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopy(item.url, item.tag)}
                  className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#E3E8EE] hover:bg-[#F1F5F9] text-[11px] font-semibold text-[#0A2540]"
                >
                  {copiedUrl === item.tag ? <Check className="w-3 h-3 text-[#0E9F6E]" /> : <Copy className="w-3 h-3" />}
                  نسخ
                </button>
              </div>
            ))}
          </div>
        )}
      </form>
    </StripeDrawer>
  );
}
