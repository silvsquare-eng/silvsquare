import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  CalendarClock,
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  Delete,
  ExternalLink,
  Home,
  KeyRound,
  Loader2,
  LogOut,
  MapPin,
  MessageCircle,
  Navigation,
  Phone,
  PlusCircle,
  RefreshCw,
  Search,
  Share2,
  Target,
  UserCheck,
  X,
} from 'lucide-react';
import type { RepScorecardItem, VisitStage } from '@/components/admin/AdminApi';

interface RepProfile {
  slug: string;
  name: string;
  phone: string;
  dailyTarget: number;
}

interface RepSelectorItem {
  slug: string;
  name: string;
}

interface MobileVisit {
  id: string;
  source: string;
  visitedAt: string;
  repSlug: string;
  repName: string;
  shopName: string;
  contactName: string;
  district: string;
  phone: string;
  notes: string;
  stage: VisitStage;
  requestedProduct: string;
  orderValue: number | null;
  nextFollowupAt: string;
  lat: number | null;
  lng: number | null;
  meachatStatus: string;
  meachatLabel: string;
  assignedBy: string;
}

interface RepVisitsPayload {
  ok: boolean;
  today: string;
  dailyTarget: number;
  todayVisitsCount: number;
  todayPhonesCount: number;
  scorecard: RepScorecardItem;
  assignedTasks: MobileVisit[];
  dueFollowups: MobileVisit[];
  items: MobileVisit[];
}

type MobileTab = 'today' | 'new' | 'leads' | 'score';

const STAGE_OPTIONS: { id: VisitStage; label: string; color: string }[] = [
  { id: 'first_visit', label: 'زيارة أولى', color: 'bg-[#F1F5F9] text-[#475569] border-[#E2E8F0]' },
  { id: 'interested', label: 'مهتم', color: 'bg-[#FFF3EB] text-[#C2410C] border-[#FED7AA]' },
  { id: 'samples', label: 'أخذ عينات', color: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]' },
  { id: 'quoted', label: 'طلب تسعيرة', color: 'bg-[#F5F3FF] text-[#6D28D9] border-[#DDD6FE]' },
  { id: 'ordered', label: 'تم الطلب ✅', color: 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]' },
  { id: 'declined', label: 'امتنع ❌', color: 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]' },
];

const ALL_STAGE_BADGE: Record<VisitStage, { label: string; cls: string }> = {
  assigned: { label: 'مهمة مسندة', cls: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]' },
  first_visit: { label: 'زيارة أولى', cls: 'bg-[#F1F5F9] text-[#475569] border-[#E2E8F0]' },
  interested: { label: 'مهتم', cls: 'bg-[#FFF3EB] text-[#C2410C] border-[#FED7AA]' },
  samples: { label: 'أخذ عينات', cls: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]' },
  quoted: { label: 'طلب تسعيرة', cls: 'bg-[#F5F3FF] text-[#6D28D9] border-[#DDD6FE]' },
  ordered: { label: 'تم الطلب ✅', cls: 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]' },
  declined: { label: 'امتنع ❌', cls: 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]' },
};

const QUICK_DISTRICTS = [
  'حي بدر',
  'الخبر الشمالية',
  'الراكة',
  'الشعلة',
  'البندرية',
  'العقربية',
  'الحزام الذهبي',
  'الثقبة',
  'الضاحية',
  'سيهات',
  'القطيف',
  'العليا',
  'العزيزية',
  'الفيصلية',
  'الجسر',
];

const QUICK_PRODUCTS = ['أكواب', 'بوكسات', 'أكياس', 'علب حلى/طعام', 'ورق لف', 'طباعة شعار', 'مستلزمات قهوة'];

function buildWhatsAppCatalogUrl(phone: string, shopName: string, repSlug: string): string {
  const digits = phone.replace(/\D/g, '');
  const catalogUrl = `https://silvsquare.com/catalog/?rep=${encodeURIComponent(repSlug)}`;
  const msg = `السلام عليكم ورحمة الله، حياكم الله في ${shopName}.\nتشرفت بزيارتكم من شركة المربع الفضي للتعبئة والتغليف (أكواب، بوكسات، أكياس بطباعة شعاركم).\nتقدرون تتصفحون الكتالوج مباشرة من هنا:\n${catalogUrl}\nحاضرين لأي تسعيرة أو عينات!`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(msg)}`;
}

export function RepMobileApp() {
  // Auth state
  const [authLoading, setAuthLoading] = useState(true);
  const [rep, setRep] = useState<RepProfile | null>(null);
  const [availableReps, setAvailableReps] = useState<RepSelectorItem[]>([]);
  const [selectedLoginSlug, setSelectedLoginSlug] = useState<string>('');
  const [pinInput, setPinInput] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState('');

  // App state
  const [tab, setTab] = useState<MobileTab>('today');
  const [data, setData] = useState<RepVisitsPayload | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [toast, setToast] = useState<{ tone: 'success' | 'error'; text: string; waUrl?: string } | null>(null);

  // Quick Visit Logger form state
  const [shopName, setShopName] = useState('');
  const [contactName, setContactName] = useState('');
  const [district, setDistrict] = useState('');
  const [phone, setPhone] = useState('');
  const [stage, setStage] = useState<VisitStage>('first_visit');
  const [requestedProduct, setRequestedProduct] = useState('');
  const [orderValue, setOrderValue] = useState('');
  const [nextFollowupAt, setNextFollowupAt] = useState('');
  const [notes, setNotes] = useState('');
  const [gps, setGps] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsBusy, setGpsBusy] = useState(false);
  const [submittingVisit, setSubmittingVisit] = useState(false);

  // Leads tab filters
  const [leadSearch, setLeadSearch] = useState('');
  const [leadStageFilter, setLeadStageFilter] = useState<'all' | VisitStage>('all');
  const [leadPhonesOnly, setLeadPhonesOnly] = useState(false);

  // Edit / Complete Task bottom sheet
  const [activeVisit, setActiveVisit] = useState<MobileVisit | null>(null);
  const [sheetStage, setSheetStage] = useState<VisitStage>('first_visit');
  const [sheetPhone, setSheetPhone] = useState('');
  const [sheetContact, setSheetContact] = useState('');
  const [sheetProduct, setSheetProduct] = useState('');
  const [sheetOrderValue, setSheetOrderValue] = useState('');
  const [sheetFollowup, setSheetFollowup] = useState('');
  const [sheetNotes, setSheetNotes] = useState('');
  const [sheetGps, setSheetGps] = useState<{ lat: number; lng: number } | null>(null);
  const [sheetSaving, setSheetSaving] = useState(false);

  // Copy feedback
  const [copiedKey, setCopiedKey] = useState('');

  const showToast = useCallback((tone: 'success' | 'error', text: string, waUrl?: string) => {
    setToast({ tone, text, waUrl });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.waUrl ? 7000 : 3500);
    return () => clearTimeout(t);
  }, [toast]);

  const loadAuth = useCallback(async () => {
    setAuthLoading(true);
    try {
      const res = await fetch('/api/rep/auth', { credentials: 'same-origin' });
      const json = (await res.json()) as {
        ok?: boolean;
        authenticated?: boolean;
        rep?: RepProfile | null;
        availableReps?: RepSelectorItem[];
      };
      setAvailableReps(json.availableReps || []);
      if (json.authenticated && json.rep) {
        setRep(json.rep);
      } else {
        setRep(null);
      }
    } catch {
      setLoginError('تعذّر الاتصال بالسيرفر، تأكد من الإنترنت.');
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const loadVisits = useCallback(async () => {
    setLoadingData(true);
    try {
      const res = await fetch('/api/rep/visits', { credentials: 'same-origin' });
      if (res.status === 401) {
        setRep(null);
        return;
      }
      const json = (await res.json()) as RepVisitsPayload & { message?: string };
      if (!res.ok || !json.ok) {
        throw new Error(json.message || 'تعذّر تحميل الزيارات.');
      }
      setData(json);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذّر تحميل بياناتك.');
    } finally {
      setLoadingData(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadAuth();
  }, [loadAuth]);

  useEffect(() => {
    if (rep) {
      void loadVisits();
    }
  }, [rep, loadVisits]);

  const handlePinLogin = async (overridePin?: string) => {
    const code = (overridePin ?? pinInput).trim();
    if (!selectedLoginSlug || code.length < 4) {
      setLoginError('أدخل رمز الدخول المكون من 4 أرقام.');
      return;
    }
    setLoginBusy(true);
    setLoginError('');
    try {
      const res = await fetch('/api/rep/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ slug: selectedLoginSlug, pin: code }),
      });
      const json = (await res.json()) as { ok?: boolean; rep?: RepProfile; message?: string };
      if (!res.ok || !json.ok || !json.rep) {
        setLoginError(json.message || 'رمز الدخول غير صحيح.');
        setPinInput('');
        return;
      }
      setRep(json.rep);
      setPinInput('');
    } catch {
      setLoginError('حدث خطأ في الاتصال. حاول مرة ثانية.');
    } finally {
      setLoginBusy(false);
    }
  };

  const handleLogout = async () => {
    await fetch('/api/rep/auth', { method: 'DELETE', credentials: 'same-origin' });
    setRep(null);
    setData(null);
    setSelectedLoginSlug('');
    setPinInput('');
    setTab('today');
  };

  const captureGps = (target: 'new' | 'sheet') => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      showToast('error', 'المتصفح لا يدعم تحديد الموقع GPS.');
      return;
    }
    setGpsBusy(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = {
          lat: Math.round(pos.coords.latitude * 100000) / 100000,
          lng: Math.round(pos.coords.longitude * 100000) / 100000,
        };
        if (target === 'new') setGps(coords);
        else setSheetGps(coords);
        setGpsBusy(false);
        showToast('success', 'تم التقاط إحداثيات موقعك بنجاح 📍');
      },
      () => {
        setGpsBusy(false);
        showToast('error', 'تعذّر قراءة الموقع — تأكد من تفعيل صلاحية الموقع للمتصفح.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleCreateVisit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shopName.trim() || !rep) return;
    setSubmittingVisit(true);
    try {
      const res = await fetch('/api/rep/visits', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          shopName: shopName.trim(),
          contactName: contactName.trim(),
          district: district.trim(),
          phone: phone.trim(),
          stage,
          requestedProduct: requestedProduct.trim(),
          orderValue: orderValue.trim() ? orderValue.trim() : null,
          nextFollowupAt: nextFollowupAt.trim(),
          notes: notes.trim(),
          lat: gps?.lat ?? null,
          lng: gps?.lng ?? null,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; item?: MobileVisit; message?: string };
      if (!res.ok || !json.ok) {
        throw new Error(json.message || 'تعذّر حفظ الزيارة.');
      }

      const savedPhone = json.item?.phone || '';
      const savedShop = json.item?.shopName || shopName.trim();
      const waUrl = savedPhone ? buildWhatsAppCatalogUrl(savedPhone, savedShop, rep.slug) : undefined;

      showToast('success', 'تم تسجيل الزيارة في النظام فوراً ✅', waUrl);
      setShopName('');
      setContactName('');
      setPhone('');
      setStage('first_visit');
      setRequestedProduct('');
      setOrderValue('');
      setNextFollowupAt('');
      setNotes('');
      setGps(null);
      setTab('today');
      await loadVisits();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذّر حفظ الزيارة.');
    } finally {
      setSubmittingVisit(false);
    }
  };

  const openVisitSheet = (v: MobileVisit) => {
    setActiveVisit(v);
    setSheetStage(v.stage === 'assigned' ? 'first_visit' : v.stage);
    setSheetPhone(v.phone || '');
    setSheetContact(v.contactName || '');
    setSheetProduct(v.requestedProduct || '');
    setSheetOrderValue(v.orderValue ? String(v.orderValue) : '');
    setSheetFollowup(v.nextFollowupAt || '');
    setSheetNotes(v.notes || '');
    setSheetGps(v.lat !== null && v.lng !== null ? { lat: v.lat, lng: v.lng } : null);
  };

  const handleSaveSheet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeVisit) return;
    setSheetSaving(true);
    try {
      const res = await fetch('/api/rep/visits', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          id: activeVisit.id,
          stage: sheetStage,
          phone: sheetPhone.trim(),
          contactName: sheetContact.trim(),
          requestedProduct: sheetProduct.trim(),
          orderValue: sheetOrderValue.trim() ? sheetOrderValue.trim() : null,
          nextFollowupAt: sheetFollowup.trim(),
          notes: sheetNotes.trim(),
          lat: sheetGps?.lat ?? undefined,
          lng: sheetGps?.lng ?? undefined,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; message?: string };
      if (!res.ok || !json.ok) {
        throw new Error(json.message || 'تعذّر حفظ التحديث.');
      }
      showToast(
        'success',
        activeVisit.stage === 'assigned' ? 'تم إتمام المهمة وتوثيق الزيارة ✅' : 'تم تحديث بيانات العميل ✅'
      );
      setActiveVisit(null);
      await loadVisits();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذّر التحديث.');
    } finally {
      setSheetSaving(false);
    }
  };

  const copyLink = async (url: string, key: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(''), 1800);
      showToast('success', 'تم نسخ الرابط بنجاح.');
    } catch {
      showToast('error', 'تعذّر النسخ التلقائي.');
    }
  };

  const filteredLeads = useMemo(() => {
    const all = (data?.items || []).filter((i) => i.stage !== 'assigned');
    return all.filter((v) => {
      if (leadStageFilter !== 'all' && v.stage !== leadStageFilter) return false;
      if (leadPhonesOnly && !v.phone) return false;
      if (leadSearch.trim()) {
        const q = leadSearch.trim().toLowerCase();
        return (
          v.shopName.toLowerCase().includes(q) ||
          v.district.toLowerCase().includes(q) ||
          v.phone.includes(q) ||
          v.notes.toLowerCase().includes(q) ||
          v.requestedProduct.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [data, leadStageFilter, leadPhonesOnly, leadSearch]);

  // ============================================
  // LOADING SCREEN
  // ============================================
  if (authLoading) {
    return (
      <div className="min-h-[100dvh] bg-[#0A2540] text-white flex flex-col items-center justify-center p-6 gap-3" dir="rtl">
        <img src="/logo.jpg" alt="المربع الفضي" className="w-16 h-16 rounded-2xl object-cover shadow-lg border border-white/20" />
        <Loader2 className="w-6 h-6 animate-spin text-[#E86011]" />
        <p className="text-xs text-white/75 font-medium">جاري فتح شاشة المندوب...</p>
      </div>
    );
  }

  // ============================================
  // LOGIN GATE (TELLA-STYLE REP PICKER + PIN PAD)
  // ============================================
  if (!rep) {
    const selectedObj = availableReps.find((r) => r.slug === selectedLoginSlug);

    return (
      <div className="min-h-[100dvh] bg-[#F5F7FB] flex flex-col" dir="rtl">
        <header className="bg-[#0A2540] text-white px-5 pt-8 pb-10 rounded-b-[28px] shadow-md">
          <div className="max-w-md mx-auto flex items-center gap-3">
            <img
              src="/logo.jpg"
              alt="المربع الفضي"
              className="w-12 h-12 rounded-2xl object-cover border border-white/20 shadow-sm"
            />
            <div>
              <h1 className="text-lg font-extrabold tracking-tight">المربع الفضي — شاشة المندوب</h1>
              <p className="text-xs text-white/75 mt-0.5">تسجيل الزيارات الميدانية، المهام، وروابط الكتالوج</p>
            </div>
          </div>
        </header>

        <main className="flex-1 px-4 -mt-5 pb-8 max-w-md w-full mx-auto">
          <div className="bg-white rounded-2xl border border-[#E3E8EE] shadow-sm p-5 space-y-5">
            {!selectedLoginSlug ? (
              <>
                <div>
                  <h2 className="text-sm font-bold text-[#0A2540] flex items-center gap-2">
                    <UserCheck className="w-4 h-4 text-[#E86011]" />
                    اختر اسمك للدخول
                  </h2>
                  <p className="text-xs text-[#596780] mt-1">كل مندوب يشوف مهامه اليومية وعملاءه وأداءه فقط.</p>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  {availableReps.map((r) => (
                    <button
                      key={r.slug}
                      type="button"
                      onClick={() => {
                        setSelectedLoginSlug(r.slug);
                        setPinInput('');
                        setLoginError('');
                      }}
                      className="flex flex-col items-center gap-2 p-4 rounded-xl border border-[#E3E8EE] bg-[#F7F9FC] hover:border-[#E86011] hover:bg-[#FFFBF8] active:scale-[0.98] transition-all"
                    >
                      <div className="w-12 h-12 rounded-2xl bg-[#0A2540] text-white font-extrabold text-base flex items-center justify-center shadow-xs">
                        {r.name.slice(0, 2)}
                      </div>
                      <span className="text-sm font-bold text-[#0A2540]">{r.name}</span>
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-xl bg-[#0A2540] text-white font-bold text-sm flex items-center justify-center">
                      {selectedObj?.name.slice(0, 2) || 'م'}
                    </div>
                    <div>
                      <p className="text-sm font-bold text-[#0A2540]">{selectedObj?.name}</p>
                      <p className="text-[11px] text-[#596780]">أدخل رمز الدخول (آخر 4 أرقام من جوالك)</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedLoginSlug('');
                      setPinInput('');
                      setLoginError('');
                    }}
                    className="text-xs font-semibold text-[#E86011] hover:underline"
                  >
                    تغيير
                  </button>
                </div>

                {loginError && (
                  <div className="p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] text-xs font-semibold text-center">
                    {loginError}
                  </div>
                )}

                {/* PIN Dots Display */}
                <div className="flex items-center justify-center gap-3 py-2" dir="ltr">
                  {[0, 1, 2, 3].map((idx) => (
                    <div
                      key={idx}
                      className={`w-12 h-12 rounded-xl border-2 flex items-center justify-center text-xl font-black transition-all ${
                        pinInput.length > idx
                          ? 'border-[#E86011] bg-[#FFF3EB] text-[#0A2540]'
                          : 'border-[#E3E8EE] bg-[#F7F9FC] text-transparent'
                      }`}
                    >
                      {pinInput[idx] ? '•' : '0'}
                    </div>
                  ))}
                </div>

                {/* Touch Numeric Keypad */}
                <div className="grid grid-cols-3 gap-2.5" dir="ltr">
                  {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                    <button
                      key={digit}
                      type="button"
                      disabled={loginBusy}
                      onClick={() => {
                        const next = (pinInput + digit).slice(0, 6);
                        setPinInput(next);
                        setLoginError('');
                        if (next.length === 4) {
                          void handlePinLogin(next);
                        }
                      }}
                      className="h-13 rounded-xl border border-[#E3E8EE] bg-[#F7F9FC] hover:bg-[#EDF2F7] active:scale-95 text-lg font-extrabold text-[#0A2540] transition-transform"
                    >
                      {digit}
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={loginBusy}
                    onClick={() => setPinInput((p) => p.slice(0, -1))}
                    aria-label="مسح رقم"
                    className="h-13 rounded-xl border border-[#E3E8EE] bg-white hover:bg-[#FEF2F2] text-[#DC2626] flex items-center justify-center active:scale-95"
                  >
                    <Delete className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    disabled={loginBusy}
                    onClick={() => {
                      const next = (pinInput + '0').slice(0, 6);
                      setPinInput(next);
                      setLoginError('');
                      if (next.length === 4) {
                        void handlePinLogin(next);
                      }
                    }}
                    className="h-13 rounded-xl border border-[#E3E8EE] bg-[#F7F9FC] hover:bg-[#EDF2F7] active:scale-95 text-lg font-extrabold text-[#0A2540]"
                  >
                    0
                  </button>
                  <button
                    type="button"
                    disabled={loginBusy || pinInput.length < 4}
                    onClick={() => void handlePinLogin()}
                    className="h-13 rounded-xl bg-[#E86011] hover:bg-[#D5520A] disabled:opacity-40 text-white text-xs font-bold flex items-center justify-center gap-1 active:scale-95"
                  >
                    {loginBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
                    دخول
                  </button>
                </div>
              </div>
            )}
          </div>
        </main>
      </div>
    );
  }

  // ============================================
  // AUTHENTICATED MOBILE REP SHELL
  // ============================================
  const dailyTarget = data?.dailyTarget || rep.dailyTarget || 10;
  const todayCount = data?.todayVisitsCount || 0;
  const todayPhones = data?.todayPhonesCount || 0;
  const targetPct = Math.min(100, Math.round((todayCount / Math.max(1, dailyTarget)) * 100));
  const assignedTasks = data?.assignedTasks || [];
  const dueFollowups = data?.dueFollowups || [];
  const sc = data?.scorecard;

  const repCatalog1 = `https://silvsquare.com/catalog/?rep=${rep.slug}`;
  const repCatalog2 = `https://silvsquare.com/catalog2/?rep=${rep.slug}`;
  const repQrUrl = `https://qr.silvsquare.com/?rep=${rep.slug}`;

  return (
    <div className="min-h-[100dvh] bg-[#F5F7FB] pb-24" dir="rtl">
      {/* Sticky Top App Header */}
      <header className="sticky top-0 z-30 bg-[#0A2540] text-white px-4 py-3 shadow-sm">
        <div className="max-w-lg mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <img src="/logo.jpg" alt="المربع الفضي" className="w-9 h-9 rounded-xl object-cover border border-white/20" />
            <div className="min-w-0">
              <p className="text-sm font-extrabold truncate">حياك الله، {rep.name}</p>
              <p className="text-[11px] text-white/70 truncate">
                {data?.today || ''} • هدف اليوم: {todayCount}/{dailyTarget} زيارة
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void loadVisits()}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors"
              aria-label="تحديث"
            >
              <RefreshCw className={`w-4 h-4 ${loadingData ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="p-2 rounded-xl bg-white/10 hover:bg-[#DC2626] text-white transition-colors"
              aria-label="تسجيل الخروج"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed top-16 inset-x-4 z-50 max-w-lg mx-auto">
          <div
            className={`rounded-2xl p-3.5 shadow-xl border flex flex-col gap-2 ${
              toast.tone === 'success'
                ? 'bg-[#0A2540] text-white border-[#1E3A5F]'
                : 'bg-[#DC2626] text-white border-[#B91C1C]'
            }`}
          >
            <div className="flex items-center justify-between gap-2 text-xs font-bold">
              <span>{toast.text}</span>
              <button type="button" onClick={() => setToast(null)} className="p-1 opacity-75">
                <X className="w-4 h-4" />
              </button>
            </div>
            {toast.waUrl && (
              <a
                href={toast.waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-2 rounded-xl bg-[#25D366] text-white text-xs font-extrabold flex items-center justify-center gap-1.5"
              >
                <MessageCircle className="w-4 h-4" />
                أرسل الكتالوج للعميل واتساب الآن
              </a>
            )}
          </div>
        </div>
      )}

      {/* Main Content Container */}
      <main className="max-w-lg mx-auto px-4 pt-4 space-y-4">
        {/* ================= TAB 1: TODAY ================= */}
        {tab === 'today' && (
          <>
            {/* Daily Target Card */}
            <div className="bg-gradient-to-l from-[#0A2540] to-[#163A5F] text-white rounded-2xl p-4 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-white/75 font-medium">إنجازك اليوم</p>
                  <p className="text-2xl font-black tabular-nums mt-0.5">
                    {todayCount} <span className="text-sm font-semibold text-white/70">/ {dailyTarget} زيارة</span>
                  </p>
                </div>
                <div className="w-14 h-14 rounded-2xl bg-white/10 border border-white/15 flex flex-col items-center justify-center">
                  <span className="text-lg font-black text-[#FF8A47] tabular-nums">{targetPct}%</span>
                  <span className="text-[9px] text-white/70">الهدف</span>
                </div>
              </div>

              <div className="h-2.5 w-full rounded-full bg-white/15 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-l from-[#E86011] to-[#FF9B5E] transition-all duration-300"
                  style={{ width: `${targetPct}%` }}
                />
              </div>

              <div className="grid grid-cols-3 gap-2 pt-1 text-center">
                <div className="rounded-xl bg-white/10 py-2 px-1">
                  <p className="text-[10px] text-white/70">أرقام اليوم</p>
                  <p className="text-sm font-extrabold tabular-nums">{todayPhones}</p>
                </div>
                <div className="rounded-xl bg-white/10 py-2 px-1">
                  <p className="text-[10px] text-white/70">مهام مسندة</p>
                  <p className="text-sm font-extrabold text-[#FCD34D] tabular-nums">{assignedTasks.length}</p>
                </div>
                <div className="rounded-xl bg-white/10 py-2 px-1">
                  <p className="text-[10px] text-white/70">نقاط الأداء</p>
                  <p className="text-sm font-extrabold text-[#34D399] tabular-nums">{sc?.score ?? 0}/100</p>
                </div>
              </div>
            </div>

            {/* Quick Start Field Visit Button */}
            <button
              type="button"
              onClick={() => setTab('new')}
              className="w-full py-3.5 px-4 rounded-2xl bg-[#E86011] hover:bg-[#D5520A] active:scale-[0.99] text-white font-extrabold text-sm shadow-md flex items-center justify-center gap-2 transition-all"
            >
              <PlusCircle className="w-5 h-5" />
              تسجيل زيارة كوفي جديد الآن (10 ثوانٍ)
            </button>

            {/* Assigned Tasks from Admin (Tella-style Dispatch) */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-extrabold text-[#0A2540] flex items-center gap-1.5">
                  <Target className="w-4 h-4 text-[#E86011]" />
                  مهام مسندة لك من الإدارة ({assignedTasks.length})
                </h2>
              </div>

              {assignedTasks.length === 0 ? (
                <div className="bg-white rounded-2xl border border-[#E3E8EE] p-4 text-center text-xs text-[#596780]">
                  لا توجد مهام مسندة جديدة حالياً — تقدر تبدأ زياراتك الميدانية وتوثقها مباشرة.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {assignedTasks.map((task) => (
                    <div
                      key={task.id}
                      className="bg-white rounded-2xl border-2 border-[#FED7AA] p-4 shadow-xs space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#FFF3EB] text-[#C2410C] text-[10px] font-bold mb-1">
                            📌 مهمة من الإدارة
                          </span>
                          <h3 className="text-sm font-extrabold text-[#0A2540]">{task.shopName}</h3>
                          <p className="text-xs text-[#596780] flex items-center gap-1 mt-0.5">
                            <MapPin className="w-3.5 h-3.5 text-[#E86011]" />
                            {task.district}
                            {task.contactName ? ` • ${task.contactName}` : ''}
                          </p>
                        </div>
                        {task.nextFollowupAt && (
                          <span className="text-[11px] font-mono font-bold text-[#B45309] bg-[#FFFBEB] px-2 py-1 rounded-lg">
                            {task.nextFollowupAt}
                          </span>
                        )}
                      </div>

                      {task.requestedProduct && (
                        <p className="text-xs font-semibold text-[#0A2540] bg-[#F7F9FC] px-3 py-1.5 rounded-lg">
                          المطلوب: {task.requestedProduct}
                        </p>
                      )}
                      {task.notes && <p className="text-xs text-[#475569] leading-relaxed">{task.notes}</p>}

                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => openVisitSheet(task)}
                          className="flex-1 py-2.5 rounded-xl bg-[#0A2540] text-white text-xs font-bold flex items-center justify-center gap-1.5"
                        >
                          <CheckCircle2 className="w-4 h-4 text-[#34D399]" />
                          توثيق وإتمام الزيارة
                        </button>
                        {task.phone && (
                          <>
                            <a
                              href={buildWhatsAppCatalogUrl(task.phone, task.shopName, rep.slug)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-2.5 rounded-xl bg-[#ECFDF5] text-[#047857] border border-[#A7F3D0]"
                              aria-label="واتساب"
                            >
                              <MessageCircle className="w-4 h-4" />
                            </a>
                            <a
                              href={`tel:+${task.phone}`}
                              className="p-2.5 rounded-xl bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE]"
                              aria-label="اتصال"
                            >
                              <Phone className="w-4 h-4" />
                            </a>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Due Follow-ups Today */}
            {dueFollowups.length > 0 && (
              <section className="space-y-2.5">
                <h2 className="text-sm font-extrabold text-[#0A2540] flex items-center gap-1.5">
                  <CalendarClock className="w-4 h-4 text-[#DC2626]" />
                  متابعات مستحقة اليوم ({dueFollowups.length})
                </h2>
                <div className="space-y-2.5">
                  {dueFollowups.map((item) => (
                    <div
                      key={item.id}
                      className="bg-white rounded-2xl border border-[#FECACA] p-3.5 shadow-xs space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-bold text-[#0A2540]">{item.shopName}</p>
                          <p className="text-xs text-[#596780]">
                            {item.district} • موعد المتابعة: {item.nextFollowupAt}
                          </p>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${ALL_STAGE_BADGE[item.stage].cls}`}
                        >
                          {ALL_STAGE_BADGE[item.stage].label}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        {item.phone && (
                          <a
                            href={buildWhatsAppCatalogUrl(item.phone, item.shopName, rep.slug)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex-1 py-2 rounded-xl bg-[#ECFDF5] text-[#047857] border border-[#A7F3D0] text-xs font-bold flex items-center justify-center gap-1"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            واتساب بالكتالوج
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => openVisitSheet(item)}
                          className="flex-1 py-2 rounded-xl bg-[#F7F9FC] border border-[#E3E8EE] text-[#0A2540] text-xs font-bold"
                        >
                          تحديث النتيجة
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </>
        )}

        {/* ================= TAB 2: + NEW VISIT ================= */}
        {tab === 'new' && (
          <form onSubmit={handleCreateVisit} className="bg-white rounded-2xl border border-[#E3E8EE] p-4 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-[#F1F5F9] pb-3">
              <div>
                <h2 className="text-base font-extrabold text-[#0A2540]">توثيق زيارة ميدانية</h2>
                <p className="text-[11px] text-[#596780]">تنحفظ فوراً في لوحة الإدارة والـ CRM</p>
              </div>
              <button
                type="button"
                disabled={gpsBusy}
                onClick={() => captureGps('new')}
                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                  gps
                    ? 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]'
                    : 'bg-[#F7F9FC] text-[#0A2540] border-[#E3E8EE]'
                }`}
              >
                {gpsBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Navigation className="w-3.5 h-3.5" />}
                {gps ? 'تم التقاط الموقع ✓' : 'تحديد GPS'}
              </button>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#0A2540] mb-1">اسم الكوفي / المحل *</label>
              <input
                type="text"
                required
                value={shopName}
                onChange={(e) => setShopName(e.target.value)}
                placeholder="مثال: كوفي روز، محمصة سحاب..."
                className="w-full rounded-xl border border-[#E3E8EE] bg-[#F7F9FC] focus:bg-white px-3.5 py-2.5 text-sm font-medium focus:outline-none focus:border-[#E86011]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#0A2540] mb-1">الحي</label>
              <input
                type="text"
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                placeholder="اختر من الأسفل أو اكتب اسم الحي"
                className="w-full rounded-xl border border-[#E3E8EE] bg-[#F7F9FC] focus:bg-white px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#E86011]"
              />
              <div className="flex flex-wrap gap-1.5 mt-2">
                {QUICK_DISTRICTS.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDistrict(d)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                      district === d
                        ? 'bg-[#0A2540] text-white border-[#0A2540]'
                        : 'bg-[#F7F9FC] text-[#475569] border-[#E3E8EE]'
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-bold text-[#0A2540] mb-1">رقم جوال العميل</label>
                <input
                  type="tel"
                  inputMode="tel"
                  dir="ltr"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="05xxxxxxxx"
                  className="w-full rounded-xl border border-[#E3E8EE] bg-[#F7F9FC] focus:bg-white px-3 py-2.5 text-sm font-mono text-left focus:outline-none focus:border-[#E86011]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#0A2540] mb-1">اسم المسؤول</label>
                <input
                  type="text"
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  placeholder="اختياري"
                  className="w-full rounded-xl border border-[#E3E8EE] bg-[#F7F9FC] focus:bg-white px-3 py-2.5 text-sm focus:outline-none focus:border-[#E86011]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#0A2540] mb-1.5">نتيجة الزيارة (المرحلة)</label>
              <div className="grid grid-cols-3 gap-2">
                {STAGE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setStage(opt.id)}
                    className={`py-2 px-2 rounded-xl border text-xs font-bold transition-all ${
                      stage === opt.id
                        ? 'bg-[#0A2540] text-white border-[#0A2540] shadow-xs'
                        : opt.color
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#0A2540] mb-1.5">المنتج المطلوب</label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {QUICK_PRODUCTS.map((p) => {
                  const selected = requestedProduct.includes(p);
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() =>
                        setRequestedProduct((prev) => {
                          if (prev.includes(p)) {
                            return prev
                              .split('،')
                              .map((x) => x.trim())
                              .filter((x) => x && x !== p)
                              .join('، ');
                          }
                          return prev ? `${prev}، ${p}` : p;
                        })
                      }
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                        selected
                          ? 'bg-[#FFF3EB] text-[#E86011] border-[#E86011]'
                          : 'bg-[#F7F9FC] text-[#475569] border-[#E3E8EE]'
                      }`}
                    >
                      {selected ? '✓ ' : '+ '}
                      {p}
                    </button>
                  );
                })}
              </div>
              <input
                type="text"
                value={requestedProduct}
                onChange={(e) => setRequestedProduct(e.target.value)}
                placeholder="أو اكتب تفاصيل المنتج..."
                className="w-full rounded-xl border border-[#E3E8EE] bg-[#F7F9FC] px-3 py-2 text-xs focus:outline-none focus:border-[#E86011]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-bold text-[#0A2540] mb-1">قيمة الطلبية (ر.س)</label>
                <input
                  type="number"
                  inputMode="decimal"
                  dir="ltr"
                  value={orderValue}
                  onChange={(e) => setOrderValue(e.target.value)}
                  placeholder="اختياري"
                  className="w-full rounded-xl border border-[#E3E8EE] bg-[#F7F9FC] px-3 py-2 text-xs font-mono text-left focus:outline-none focus:border-[#E86011]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#0A2540] mb-1">موعد المتابعة القادم</label>
                <input
                  type="date"
                  dir="ltr"
                  value={nextFollowupAt}
                  onChange={(e) => setNextFollowupAt(e.target.value)}
                  className="w-full rounded-xl border border-[#E3E8EE] bg-[#F7F9FC] px-3 py-2 text-xs font-mono text-left focus:outline-none focus:border-[#E86011]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#0A2540] mb-1">ملاحظات الزيارة</label>
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="مثال: المسؤول غير متواجد، نرجع له العصر / يبي عينة أكواب 8 أونص..."
                className="w-full rounded-xl border border-[#E3E8EE] bg-[#F7F9FC] focus:bg-white px-3.5 py-2.5 text-xs focus:outline-none focus:border-[#E86011]"
              />
            </div>

            <button
              type="submit"
              disabled={submittingVisit || !shopName.trim()}
              className="w-full py-3.5 rounded-xl bg-[#E86011] hover:bg-[#D5520A] disabled:opacity-50 text-white font-extrabold text-sm shadow-md flex items-center justify-center gap-2"
            >
              {submittingVisit ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-5 h-5" />}
              حفظ الزيارة فوراً
            </button>
          </form>
        )}

        {/* ================= TAB 3: MY LEADS ================= */}
        {tab === 'leads' && (
          <div className="space-y-3">
            <div className="bg-white rounded-2xl border border-[#E3E8EE] p-3 space-y-2.5">
              <div className="relative">
                <Search className="w-4 h-4 text-[#596780] absolute right-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={leadSearch}
                  onChange={(e) => setLeadSearch(e.target.value)}
                  placeholder="ابحث باسم الكوفي، الحي، أو الجوال..."
                  className="w-full rounded-xl border border-[#E3E8EE] bg-[#F7F9FC] pr-9 pl-3 py-2 text-xs focus:outline-none focus:border-[#0A2540]"
                />
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => setLeadPhonesOnly((v) => !v)}
                  className={`shrink-0 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border ${
                    leadPhonesOnly
                      ? 'bg-[#0E9F6E] text-white border-[#0E9F6E]'
                      : 'bg-[#F7F9FC] text-[#475569] border-[#E3E8EE]'
                  }`}
                >
                  📞 بأرقام فقط
                </button>
                <button
                  type="button"
                  onClick={() => setLeadStageFilter('all')}
                  className={`shrink-0 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border ${
                    leadStageFilter === 'all'
                      ? 'bg-[#0A2540] text-white border-[#0A2540]'
                      : 'bg-[#F7F9FC] text-[#475569] border-[#E3E8EE]'
                  }`}
                >
                  الكل ({(data?.items || []).filter((i) => i.stage !== 'assigned').length})
                </button>
                {STAGE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setLeadStageFilter(opt.id)}
                    className={`shrink-0 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border ${
                      leadStageFilter === opt.id
                        ? 'bg-[#0A2540] text-white border-[#0A2540]'
                        : 'bg-[#F7F9FC] text-[#475569] border-[#E3E8EE]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredLeads.length === 0 ? (
              <div className="bg-white rounded-2xl border border-[#E3E8EE] p-8 text-center text-xs text-[#596780]">
                لا توجد زيارات مطابقة للبحث.
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredLeads.map((v) => {
                  const st = ALL_STAGE_BADGE[v.stage] || ALL_STAGE_BADGE.first_visit;
                  return (
                    <div key={v.id} className="bg-white rounded-2xl border border-[#E3E8EE] p-3.5 shadow-xs space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="text-sm font-extrabold text-[#0A2540] truncate">{v.shopName}</h3>
                          <p className="text-[11px] text-[#596780] flex items-center gap-1 mt-0.5">
                            <MapPin className="w-3 h-3 text-[#94A3B8]" />
                            {v.district} • <span dir="ltr">{v.visitedAt.slice(0, 10)}</span>
                          </p>
                        </div>
                        <span className={`shrink-0 px-2 py-0.5 rounded-md border text-[10px] font-bold ${st.cls}`}>
                          {st.label}
                        </span>
                      </div>

                      {(v.requestedProduct || v.orderValue || v.notes) && (
                        <div className="text-xs text-[#475569] space-y-1 bg-[#F7F9FC] rounded-xl p-2.5">
                          {v.requestedProduct && <p className="font-semibold text-[#0A2540]">المنتج: {v.requestedProduct}</p>}
                          {v.orderValue ? (
                            <p className="font-bold text-[#047857]">
                              قيمة الطلبية: {v.orderValue.toLocaleString('en-US')} ر.س
                            </p>
                          ) : null}
                          {v.notes && <p className="text-[11px] text-[#596780]">{v.notes}</p>}
                        </div>
                      )}

                      <div className="flex items-center gap-2 pt-0.5">
                        {v.phone ? (
                          <>
                            <a
                              href={buildWhatsAppCatalogUrl(v.phone, v.shopName, rep.slug)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex-1 py-2 rounded-xl bg-[#ECFDF5] text-[#047857] border border-[#A7F3D0] text-xs font-bold flex items-center justify-center gap-1"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              واتساب
                            </a>
                            <a
                              href={`tel:+${v.phone}`}
                              className="py-2 px-3 rounded-xl bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE] text-xs font-bold flex items-center justify-center gap-1"
                            >
                              <Phone className="w-3.5 h-3.5" />
                              اتصال
                            </a>
                          </>
                        ) : (
                          <span className="flex-1 text-[11px] text-[#94A3B8] pr-1">بدون رقم جوال</span>
                        )}
                        <button
                          type="button"
                          onClick={() => openVisitSheet(v)}
                          className="py-2 px-3.5 rounded-xl bg-[#0A2540] text-white text-xs font-bold"
                        >
                          تحديث
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ================= TAB 4: MY SCORE & LINKS ================= */}
        {tab === 'score' && (
          <div className="space-y-4">
            {/* Personal Scorecard */}
            <div className="bg-white rounded-2xl border border-[#E3E8EE] p-4 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold text-[#596780]">تقييم الأداء الميداني</p>
                  <h2 className="text-base font-extrabold text-[#0A2540] mt-0.5">{rep.name}</h2>
                </div>
                <div className="text-left">
                  <span className="text-3xl font-black text-[#E86011] tabular-nums">{sc?.score ?? 0}</span>
                  <span className="text-xs font-bold text-[#596780]">/100</span>
                </div>
              </div>

              <div className="h-2.5 w-full rounded-full bg-[#F1F5F9] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#0E9F6E] transition-all"
                  style={{ width: `${sc?.score ?? 0}%` }}
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-xl bg-[#F7F9FC] p-3 border border-[#E3E8EE]">
                  <p className="text-[11px] text-[#596780]">إجمالي الزيارات</p>
                  <p className="text-xl font-black text-[#0A2540] tabular-nums mt-0.5">{sc?.totalVisits ?? 0}</p>
                  <p className="text-[11px] text-[#697386]">المتوسط: {sc?.dailyAvg ?? 0} زيارة/يوم</p>
                </div>
                <div className="rounded-xl bg-[#F7F9FC] p-3 border border-[#E3E8EE]">
                  <p className="text-[11px] text-[#596780]">نسبة جمع الأرقام</p>
                  <p className="text-xl font-black text-[#047857] tabular-nums mt-0.5">{sc?.phoneRate ?? 0}%</p>
                  <p className="text-[11px] text-[#697386]">{sc?.withPhone ?? 0} رقم جوال</p>
                </div>
                <div className="rounded-xl bg-[#F7F9FC] p-3 border border-[#E3E8EE]">
                  <p className="text-[11px] text-[#596780]">تسعيرات وعينات</p>
                  <p className="text-xl font-black text-[#6D28D9] tabular-nums mt-0.5">{sc?.quoteRate ?? 0}%</p>
                  <p className="text-[11px] text-[#697386]">
                    {(sc?.quotedCount ?? 0) + (sc?.samplesCount ?? 0)} عميل مهتم
                  </p>
                </div>
                <div className="rounded-xl bg-[#F7F9FC] p-3 border border-[#E3E8EE]">
                  <p className="text-[11px] text-[#596780]">الطلبات المغلقة</p>
                  <p className="text-xl font-black text-[#E86011] tabular-nums mt-0.5">{sc?.orderedCount ?? 0}</p>
                  <p className="text-[11px] text-[#697386]">
                    {(sc?.totalOrderValue ?? 0).toLocaleString('en-US')} ر.س
                  </p>
                </div>
              </div>
            </div>

            {/* Rep Personal Links (1-tap copy & share) */}
            <div className="bg-white rounded-2xl border border-[#E3E8EE] p-4 shadow-xs space-y-3">
              <h3 className="text-sm font-extrabold text-[#0A2540] flex items-center gap-1.5">
                <Share2 className="w-4 h-4 text-[#E86011]" />
                روابطك الشخصية لإرسالها للعملاء
              </h3>
              {[
                { key: 'cat1', title: 'الكتالوج الأساسي (برقمك)', url: repCatalog1 },
                { key: 'cat2', title: 'كتالوج الجملة (برقمك)', url: repCatalog2 },
                { key: 'qr', title: 'صفحة الباركود الرقمية (QR)', url: repQrUrl },
              ].map((lnk) => (
                <div
                  key={lnk.key}
                  className="rounded-xl border border-[#E3E8EE] bg-[#F7F9FC] p-3 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#0A2540]">{lnk.title}</p>
                    <p className="text-[11px] font-mono text-[#596780] truncate" dir="ltr">
                      {lnk.url}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void copyLink(lnk.url, lnk.key)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-[#E3E8EE] text-xs font-bold text-[#0A2540]"
                    >
                      {copiedKey === lnk.key ? <Check className="w-3.5 h-3.5 text-[#0E9F6E]" /> : <Copy className="w-3.5 h-3.5" />}
                      نسخ
                    </button>
                    <a
                      href={lnk.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-1.5 rounded-lg bg-white border border-[#E3E8EE] text-[#596780]"
                      aria-label="فتح الرابط"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>

      {/* Edit / Complete Task Bottom Sheet */}
      {activeVisit && (
        <div className="fixed inset-0 z-50 bg-[#0A2540]/60 backdrop-blur-[2px] flex items-end justify-center">
          <div className="w-full max-w-lg bg-white rounded-t-3xl max-h-[90dvh] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-5 py-4 border-b border-[#E3E8EE] flex items-center justify-between bg-[#F7F9FC]">
              <div className="min-w-0">
                <h3 className="text-sm font-extrabold text-[#0A2540] truncate">
                  {activeVisit.stage === 'assigned' ? `توثيق مهمة: ${activeVisit.shopName}` : activeVisit.shopName}
                </h3>
                <p className="text-[11px] text-[#596780]">{activeVisit.district}</p>
              </div>
              <button
                type="button"
                onClick={() => setActiveVisit(null)}
                className="p-1.5 rounded-lg text-[#596780] hover:bg-[#E3E8EE]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveSheet} className="flex-1 overflow-y-auto p-5 space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#0A2540] mb-1.5">المرحلة الجديدة</label>
                <div className="grid grid-cols-3 gap-2">
                  {STAGE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSheetStage(opt.id)}
                      className={`py-2 px-2 rounded-xl border text-xs font-bold ${
                        sheetStage === opt.id ? 'bg-[#0A2540] text-white border-[#0A2540]' : opt.color
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-bold text-[#0A2540] mb-1">رقم الجوال</label>
                  <input
                    type="tel"
                    dir="ltr"
                    value={sheetPhone}
                    onChange={(e) => setSheetPhone(e.target.value)}
                    placeholder="05xxxxxxxx"
                    className="w-full rounded-xl border border-[#E3E8EE] px-3 py-2 text-xs font-mono text-left"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#0A2540] mb-1">اسم المسؤول</label>
                  <input
                    type="text"
                    value={sheetContact}
                    onChange={(e) => setSheetContact(e.target.value)}
                    className="w-full rounded-xl border border-[#E3E8EE] px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-bold text-[#0A2540] mb-1">قيمة الطلبية (ر.س)</label>
                  <input
                    type="number"
                    dir="ltr"
                    value={sheetOrderValue}
                    onChange={(e) => setSheetOrderValue(e.target.value)}
                    placeholder="0"
                    className="w-full rounded-xl border border-[#E3E8EE] px-3 py-2 text-xs font-mono text-left"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#0A2540] mb-1">تاريخ المتابعة</label>
                  <input
                    type="date"
                    dir="ltr"
                    value={sheetFollowup}
                    onChange={(e) => setSheetFollowup(e.target.value)}
                    className="w-full rounded-xl border border-[#E3E8EE] px-3 py-2 text-xs font-mono text-left"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#0A2540] mb-1">المنتج المطلوب</label>
                <input
                  type="text"
                  value={sheetProduct}
                  onChange={(e) => setSheetProduct(e.target.value)}
                  className="w-full rounded-xl border border-[#E3E8EE] px-3 py-2 text-xs"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-bold text-[#0A2540]">الملاحظات</label>
                  <button
                    type="button"
                    disabled={gpsBusy}
                    onClick={() => captureGps('sheet')}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#E86011]"
                  >
                    <Navigation className="w-3 h-3" />
                    {sheetGps ? 'تم تحديد GPS ✓' : 'تحديث موقع GPS'}
                  </button>
                </div>
                <textarea
                  rows={3}
                  value={sheetNotes}
                  onChange={(e) => setSheetNotes(e.target.value)}
                  className="w-full rounded-xl border border-[#E3E8EE] px-3 py-2 text-xs"
                />
              </div>

              <button
                type="submit"
                disabled={sheetSaving}
                className="w-full py-3 rounded-xl bg-[#E86011] hover:bg-[#D5520A] disabled:opacity-50 text-white font-extrabold text-sm flex items-center justify-center gap-2"
              >
                {sheetSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                حفظ التحديث
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Fixed Mobile Bottom Navigation Bar (Tella-style) */}
      <nav className="fixed bottom-0 inset-x-0 z-40 bg-white border-t border-[#E3E8EE] shadow-[0_-2px_12px_rgba(10,37,64,0.06)] pb-[env(safe-area-inset-bottom)]">
        <div className="max-w-lg mx-auto grid grid-cols-4">
          {[
            { id: 'today' as MobileTab, label: 'اليوم', icon: Home, badge: assignedTasks.length + dueFollowups.length },
            { id: 'new' as MobileTab, label: '+ زيارة', icon: PlusCircle, badge: 0 },
            { id: 'leads' as MobileTab, label: 'عملائي', icon: ClipboardList, badge: 0 },
            { id: 'score' as MobileTab, label: 'إنجازي', icon: Award, badge: 0 },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`relative flex flex-col items-center justify-center py-2.5 gap-1 transition-colors ${
                  active ? 'text-[#E86011]' : 'text-[#64748B]'
                }`}
              >
                <div className="relative">
                  <Icon className={`w-5 h-5 ${item.id === 'new' && active ? 'scale-110' : ''}`} />
                  {item.badge > 0 && (
                    <span className="absolute -top-1.5 -left-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[#DC2626] text-white text-[9px] font-black flex items-center justify-center">
                      {item.badge}
                    </span>
                  )}
                </div>
                <span className={`text-[11px] ${active ? 'font-extrabold' : 'font-semibold'}`}>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
