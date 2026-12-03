import { useEffect, useMemo, useRef, useState } from 'react';
import { X, Trash2, ShoppingBag, MessageCircle, Plus, Minus, Ticket, Loader2, Check, Flame } from 'lucide-react';
import { useQuoteCart } from '@/stores/quoteCart';
import { useLiveOverrides } from '@/stores/liveOverrides';
import { useRepNumber } from '@/hooks/useRepNumber';
import { SITE_URL } from '@/utils/seo';
import {
  calculateCouponDiscount,
  calculateTaxBreakdown,
  describeCoupon,
  formatSAR,
  isCouponTargeted,
  isItemEligibleForCoupon,
  resolveBestPromotionForItem,
  resolveTaxConfig,
} from '@/utils/pricing';
import { SarPrice } from '@/components/SarPrice';

export function QuoteCartDrawer({ lang = 'ar' }: { lang?: 'ar' | 'en' }) {
  const {
    items,
    isOpen,
    appliedCoupon,
    hydrateQuoteCart,
    closeQuoteDrawer,
    updateQuoteItemQty,
    updateQuoteItemPrint,
    removeQuoteItem,
    clearQuoteCart,
    applyCouponCode,
    removeAppliedCoupon,
  } = useQuoteCart();
  const phoneNumber = useRepNumber();
  const liveOverrides = useLiveOverrides();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [businessName, setBusinessName] = useState('');
  const [city, setCity] = useState('');
  const [couponInput, setCouponInput] = useState('');
  const [couponLoading, setCouponLoading] = useState(false);
  const [couponError, setCouponError] = useState('');

  useEffect(() => {
    hydrateQuoteCart();
  }, [hydrateQuoteCart]);

  // Sync native <dialog> top-layer modal state via showModal() / close()
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen && !dialog.open) {
      dialog.showModal();
    } else if (!isOpen && dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  // Mandatory Safari fallback for <dialog closedby="any"> light-dismiss
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleNativeClose = () => {
      closeQuoteDrawer();
    };
    dialog.addEventListener('close', handleNativeClose);

    let handleBackdropClick: ((event: MouseEvent) => void) | null = null;
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      handleBackdropClick = (event: MouseEvent) => {
        if (event.target !== dialog) return;
        const rect = dialog.getBoundingClientRect();
        const isInside =
          rect.top <= event.clientY &&
          event.clientY <= rect.top + rect.height &&
          rect.left <= event.clientX &&
          event.clientX <= rect.left + rect.width;
        if (!isInside) {
          dialog.close();
        }
      };
      dialog.addEventListener('click', handleBackdropClick);
    }

    return () => {
      dialog.removeEventListener('close', handleNativeClose);
      if (handleBackdropClick) {
        dialog.removeEventListener('click', handleBackdropClick);
      }
    };
  }, [closeQuoteDrawer]);

  // Resolve live automatic offer per cart item so offers starting/expiring update immediately
  const resolvedItems = useMemo(() => {
    return items.map((item) => {
      const liveOv = liveOverrides.source === 'd1' ? liveOverrides.products[item.id] : undefined;
      const baseUnitPrice =
        liveOv && liveOv.p !== undefined
          ? (typeof liveOv.p === 'number' && liveOv.p > 0 ? liveOv.p : undefined)
          : (item.originalUnitPrice ?? item.unitPrice);

      if (liveOverrides.loaded) {
        const promo = resolveBestPromotionForItem(
          {
            id: item.id,
            category: item.category,
            categoryDisplay: item.category,
          },
          baseUnitPrice ?? null,
          liveOverrides.promotions,
          lang
        );
        const hasPromoDiscount = Boolean(
          promo && promo.unitSavings > 0 && promo.discountedUnitPrice !== null
        );
        const effectiveUnitPrice = hasPromoDiscount
          ? (promo!.discountedUnitPrice as number)
          : baseUnitPrice;
        return {
          item,
          effectiveUnitPrice,
          originalUnitPrice: hasPromoDiscount ? baseUnitPrice : undefined,
          promoName: promo?.promo.name,
          promoBadge: promo?.badgeText,
          promoStackable: promo ? promo.stackableWithCoupon : true,
          unitPromoSavings: promo?.unitSavings ?? 0,
        };
      }

      const hasStoredDiscount = Boolean(
        item.originalUnitPrice && item.unitPrice && item.originalUnitPrice > item.unitPrice
      );
      return {
        item,
        effectiveUnitPrice: item.unitPrice,
        originalUnitPrice: hasStoredDiscount ? item.originalUnitPrice : undefined,
        promoName: item.promoName,
        promoBadge: item.promoBadge,
        promoStackable: item.promoStackable !== false,
        unitPromoSavings: hasStoredDiscount
          ? Math.round(((item.originalUnitPrice as number) - (item.unitPrice as number)) * 100) / 100
          : 0,
      };
    });
  }, [items, liveOverrides, lang]);

  const {
    pricedSubtotal,
    promoTotalSavings,
    eligibleSubtotal,
    pricedCount,
    unpricedCount,
    eligibleItemCount,
  } = useMemo(() => {
    let subtotal = 0;
    let promoSavings = 0;
    let eligible = 0;
    let priced = 0;
    let unpriced = 0;
    let eligibleCount = 0;
    for (const row of resolvedItems) {
      const { item, effectiveUnitPrice, promoStackable, unitPromoSavings } = row;
      const itemEligible =
        promoStackable &&
        isItemEligibleForCoupon(
          {
            id: item.id,
            category: item.category,
            couponExcluded: item.couponExcluded,
            couponCodes: item.couponCodes,
          },
          appliedCoupon
        );
      if (itemEligible) eligibleCount++;
      if (typeof effectiveUnitPrice === 'number' && Number.isFinite(effectiveUnitPrice) && effectiveUnitPrice > 0) {
        const line = effectiveUnitPrice * item.quantity;
        subtotal += line;
        promoSavings += unitPromoSavings * item.quantity;
        priced++;
        if (itemEligible) eligible += line;
      } else {
        unpriced++;
      }
    }
    return {
      pricedSubtotal: Math.round(subtotal * 100) / 100,
      promoTotalSavings: Math.round(promoSavings * 100) / 100,
      eligibleSubtotal: Math.round(eligible * 100) / 100,
      pricedCount: priced,
      unpricedCount: unpriced,
      eligibleItemCount: eligibleCount,
    };
  }, [resolvedItems, appliedCoupon]);

  const targetedCoupon = isCouponTargeted(appliedCoupon);

  const couponCalc = useMemo(
    () => calculateCouponDiscount(eligibleSubtotal, appliedCoupon, pricedSubtotal),
    [eligibleSubtotal, appliedCoupon, pricedSubtotal]
  );

  const taxConfig = useMemo(() => resolveTaxConfig(liveOverrides.settings), [liveOverrides.settings]);
  const taxBreakdown = useMemo(
    () => calculateTaxBreakdown(couponCalc.finalTotal, taxConfig),
    [couponCalc.finalTotal, taxConfig]
  );

  const handleApplyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    setCouponError('');
    const code = couponInput.trim();
    if (!code) {
      setCouponError(lang === 'en' ? 'Please enter a coupon code.' : 'أدخل كود الخصم أولاً.');
      return;
    }
    setCouponLoading(true);
    const result = await applyCouponCode(code);
    setCouponLoading(false);
    if (result.ok) {
      setCouponInput('');
      setCouponError('');
    } else {
      setCouponError(
        lang === 'en'
          ? (result.messageEn || 'Invalid coupon code.')
          : (result.messageAr || 'كود الخصم غير صحيح.')
      );
    }
  };

  const buildBulkWhatsAppUrl = () => {
    const urlPrefix = lang === 'en' ? '/en' : '';
    const header =
      lang === 'en'
        ? 'Hello Silver Square, I would like a wholesale quote for the following items:'
        : 'السلام عليكم المربع الفضي، أرغب في تسعيرة للمنتجات التالية:';

    const lines: string[] = [header, ''];
    if (businessName.trim()) {
      lines.push(lang === 'en' ? `🏪 Business: ${businessName.trim()}` : `🏪 اسم المشروع/المطعم: ${businessName.trim()}`);
    }
    if (city.trim()) {
      lines.push(lang === 'en' ? `📍 City: ${city.trim()}` : `📍 المدينة: ${city.trim()}`);
    }
    if (businessName.trim() || city.trim()) lines.push('');

    resolvedItems.forEach(({ item, effectiveUnitPrice, originalUnitPrice, promoName, promoBadge }, idx) => {
      const printLabel =
        item.printable === false
          ? (lang === 'en' ? 'Ready Stock (No Print)' : 'جاهز (بدون طباعة)')
          : item.printType === 'custom_logo'
            ? (lang === 'en' ? 'Custom Logo Print' : 'طباعة شعار خاص')
            : (lang === 'en' ? 'Plain (No Print)' : 'سادة بدون طباعة');
      const productUrl = `${SITE_URL}${urlPrefix}/catalog/${encodeURIComponent(item.id)}/`;

      lines.push(`${idx + 1}) ${item.name}`);
      lines.push(`   • SKU: ${item.id}`);
      lines.push(
        lang === 'en'
          ? `   • Qty: ${item.quantity} | Type: ${printLabel}`
          : `   • الكمية: ${item.quantity} | النوع: ${printLabel}`
      );
      if (promoName || promoBadge) {
        lines.push(
          lang === 'en'
            ? `   • 🔥 Direct Offer: ${promoName || promoBadge}${promoName && promoBadge ? ` (${promoBadge})` : ''}`
            : `   • 🔥 العرض المباشر: ${promoName || promoBadge}${promoName && promoBadge ? ` (${promoBadge})` : ''}`
        );
      }
      if (typeof effectiveUnitPrice === 'number' && effectiveUnitPrice > 0) {
        const lineTotal = Math.round(effectiveUnitPrice * item.quantity * 100) / 100;
        const wasText =
          originalUnitPrice && originalUnitPrice > effectiveUnitPrice
            ? (lang === 'en' ? ` (was ${formatSAR(originalUnitPrice, 'en')})` : ` (بدل ${formatSAR(originalUnitPrice, 'ar')})`)
            : '';
        lines.push(
          lang === 'en'
            ? `   • Price: ${formatSAR(effectiveUnitPrice, 'en')}${wasText} × ${item.quantity} = ${formatSAR(lineTotal, 'en')}`
            : `   • السعر: ${formatSAR(effectiveUnitPrice, 'ar')}${wasText} × ${item.quantity} = ${formatSAR(lineTotal, 'ar')}`
        );
      }
      if (item.optionsSummary) {
        lines.push(lang === 'en' ? `   • Options: ${item.optionsSummary}` : `   • الخيارات: ${item.optionsSummary}`);
      }
      lines.push(`   • ${productUrl}`);
    });

    if (pricedSubtotal > 0 || appliedCoupon) {
      lines.push('');
      lines.push('──────────');
    }

    if (promoTotalSavings > 0) {
      lines.push(
        lang === 'en'
          ? `🔥 Direct Offer Savings: -${formatSAR(promoTotalSavings, 'en')}`
          : `🔥 توفير العروض المباشرة: -${formatSAR(promoTotalSavings, 'ar')}`
      );
    }

    if (pricedSubtotal > 0) {
      lines.push(
        lang === 'en'
          ? `🧾 Priced Items Subtotal: ${formatSAR(pricedSubtotal, 'en')}`
          : `🧾 مجموع المنتجات المسعّرة: ${formatSAR(pricedSubtotal, 'ar')}`
      );
    }

    if (appliedCoupon && eligibleItemCount > 0) {
      const desc = describeCoupon(appliedCoupon, lang);
      lines.push(
        lang === 'en'
          ? `🎟️ Coupon Code: ${appliedCoupon.code} (${desc})`
          : `🎟️ كود الخصم: ${appliedCoupon.code} (${desc})`
      );
      if (appliedCoupon.label) {
        lines.push(lang === 'en' ? `   • Campaign: ${appliedCoupon.label}` : `   • الحملة: ${appliedCoupon.label}`);
      }
      if (pricedSubtotal > 0 && couponCalc.discount > 0) {
        lines.push(
          lang === 'en'
            ? `✨ Discount: -${formatSAR(couponCalc.discount, 'en')}`
            : `✨ قيمة الخصم: -${formatSAR(couponCalc.discount, 'ar')}`
        );
      } else if (pricedSubtotal > 0 && couponCalc.minOrderMissing > 0 && appliedCoupon.minOrder) {
        lines.push(
          lang === 'en'
            ? `ℹ️ Coupon min. order: ${formatSAR(appliedCoupon.minOrder, 'en')}`
            : `ℹ️ الحد الأدنى للكوبون: ${formatSAR(appliedCoupon.minOrder, 'ar')}`
        );
      } else if (eligibleSubtotal === 0) {
        lines.push(
          lang === 'en'
            ? 'ℹ️ Verified coupon to be applied on eligible items during quoting.'
            : 'ℹ️ كوبون خصم مُتحقّق منه يُطبّق على الأصناف المشمولة عند التسعير.'
        );
      }
    }

    if (pricedSubtotal > 0) {
      if (taxConfig.enabled && taxConfig.rate > 0) {
        lines.push(
          lang === 'en'
            ? `📄 Net (Excl. VAT): ${formatSAR(taxBreakdown.netAmount, 'en')}`
            : `📄 قبل الضريبة: ${formatSAR(taxBreakdown.netAmount, 'ar')}`
        );
        lines.push(
          lang === 'en'
            ? `🏛️ VAT (${taxConfig.rate}%): ${formatSAR(taxBreakdown.taxAmount, 'en')}`
            : `🏛️ ضريبة القيمة المضافة (${taxConfig.rate}%): ${formatSAR(taxBreakdown.taxAmount, 'ar')}`
        );
        lines.push(
          lang === 'en'
            ? `✅ Estimated Total (Incl. VAT): ${formatSAR(taxBreakdown.grossAmount, 'en')}`
            : `✅ الإجمالي التقديري (شامل الضريبة): ${formatSAR(taxBreakdown.grossAmount, 'ar')}`
        );
      } else {
        lines.push(
          lang === 'en'
            ? `✅ Estimated Total: ${formatSAR(couponCalc.finalTotal, 'en')}`
            : `✅ الإجمالي التقديري: ${formatSAR(couponCalc.finalTotal, 'ar')}`
        );
      }
    }

    if (pricedCount > 0 && unpricedCount > 0) {
      lines.push(
        lang === 'en'
          ? `📌 Plus ${unpricedCount} additional item(s) pending quote.`
          : `📌 بالإضافة إلى ${unpricedCount} صنف حسب التسعيرة.`
      );
    }

    return `https://wa.me/${phoneNumber}?text=${encodeURIComponent(lines.join('\n'))}`;
  };

  const t = {
    title: lang === 'en' ? 'Quote Basket' : 'سلة التسعيرة',
    empty: lang === 'en' ? 'Your quote basket is empty. Add products to request a unified wholesale quote.' : 'سلة التسعيرة فاضية. أضف المنتجات اللي تحتاجها واطلب تسعيرة موحدة بضغطة وحدة.',
    browse: lang === 'en' ? 'Browse Catalog' : 'تصفح المنتجات',
    businessPlaceholder: lang === 'en' ? 'Business / Restaurant Name (optional)' : 'اسم المطعم أو المشروع (اختياري)',
    cityPlaceholder: lang === 'en' ? 'City (e.g., Riyadh, Khobar...)' : 'المدينة (مثال: الرياض، الخبر...)',
    couponPlaceholder: lang === 'en' ? 'Coupon code (optional)' : 'كود الخصم (اختياري)',
    apply: lang === 'en' ? 'Apply' : 'تطبيق',
    plain: lang === 'en' ? 'Plain' : 'سادة',
    customLogo: lang === 'en' ? 'Custom Print' : 'طباعة شعار',
    qtyLabel: lang === 'en' ? 'Qty' : 'الكمية',
    onQuote: lang === 'en' ? 'Quote on request' : 'حسب التسعيرة',
    subtotal: lang === 'en' ? 'Priced subtotal' : 'مجموع المسعّر',
    discount: lang === 'en' ? 'Discount' : 'الخصم',
    estTotal: lang === 'en' ? 'Estimated total' : 'الإجمالي التقديري',
    clearAll: lang === 'en' ? 'Clear all' : 'مسح الكل',
    sendWa: lang === 'en' ? 'Send Quote Request via WhatsApp' : 'إرسال طلب التسعيرة عبر واتساب',
    close: lang === 'en' ? 'Close' : 'إغلاق',
  };

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: 'any' } as Record<string, string>)}
      aria-labelledby="quote-drawer-title"
      className={`ss-quote-drawer m-0 p-0 h-[100dvh] max-h-[100dvh] w-full max-w-[440px] bg-white shadow-2xl border-0 overflow-hidden ${
        lang === 'en' ? 'ml-auto mr-0' : 'mr-auto ml-0'
      }`}
    >
      <div className="flex flex-col h-full" dir={lang === 'en' ? 'ltr' : 'rtl'}>
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-neutral-200 bg-sand">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-primary-accent/15 text-primary-accent flex items-center justify-center">
              <ShoppingBag className="w-5 h-5" />
            </div>
            <div>
              <h2 id="quote-drawer-title" className="text-base font-bold text-primary-dark">
                {t.title} ({items.length})
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={closeQuoteDrawer}
            aria-label={t.close}
            className="p-2 rounded-lg text-neutral-500 hover:text-primary-dark hover:bg-neutral-200/60 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12 px-4">
              <ShoppingBag className="w-12 h-12 text-neutral-300 mb-4" />
              <p className="text-sm text-neutral-500 leading-relaxed mb-6">{t.empty}</p>
              {appliedCoupon && (
                <div className="mb-5 px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
                  <Ticket className="w-4 h-4 flex-shrink-0" />
                  <span>
                    {appliedCoupon.code} • {describeCoupon(appliedCoupon, lang)}
                  </span>
                  <button
                    type="button"
                    onClick={removeAppliedCoupon}
                    aria-label="Remove coupon"
                    className="p-0.5 hover:text-red-600"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
              <a
                href={lang === 'en' ? '/en/catalog' : '/catalog'}
                onClick={closeQuoteDrawer}
                className="btn-primary text-sm py-2.5 px-6"
              >
                {t.browse}
              </a>
            </div>
          ) : (
            <>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={clearQuoteCart}
                  className="text-xs text-red-600 hover:underline flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {t.clearAll}
                </button>
              </div>

              {resolvedItems.map(({ item, effectiveUnitPrice, originalUnitPrice, promoBadge, promoStackable }) => {
                const hasPrice = typeof effectiveUnitPrice === 'number' && effectiveUnitPrice > 0;
                const lineTotal = hasPrice ? Math.round((effectiveUnitPrice as number) * item.quantity * 100) / 100 : 0;
                const originalLineTotal =
                  originalUnitPrice && originalUnitPrice > (effectiveUnitPrice || 0)
                    ? Math.round(originalUnitPrice * item.quantity * 100) / 100
                    : 0;
                const itemCovered =
                  promoStackable &&
                  isItemEligibleForCoupon(
                    {
                      id: item.id,
                      category: item.category,
                      couponExcluded: item.couponExcluded,
                      couponCodes: item.couponCodes,
                    },
                    appliedCoupon
                  );
                const showCoverageBadge = Boolean(
                  appliedCoupon && (targetedCoupon || item.couponExcluded || !promoStackable)
                );

                return (
                  <div
                    key={item.key}
                    className="bg-neutral-50 border border-neutral-200 rounded-2xl p-3.5 flex gap-3"
                  >
                    {item.image && (
                      <img
                        src={item.image}
                        alt={item.name}
                        loading="lazy"
                        className="w-16 h-16 rounded-xl object-cover bg-white border border-neutral-100 flex-shrink-0"
                      />
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-sm font-bold text-primary-dark line-clamp-2 leading-snug">
                          {item.name}
                        </h3>
                        <button
                          type="button"
                          onClick={() => removeQuoteItem(item.key)}
                          aria-label="Remove item"
                          className="text-neutral-400 hover:text-red-500 p-1 flex-shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 mt-0.5">
                        <p className="text-[11px] font-mono text-neutral-500">SKU: {item.id}</p>
                        {hasPrice ? (
                          <span className="inline-flex items-baseline gap-1.5 text-xs font-bold text-primary-accent">
                            <span className={originalLineTotal > 0 ? 'text-emerald-700' : ''}>
                              <SarPrice amount={lineTotal} lang={lang} />
                            </span>
                            {originalLineTotal > 0 && (
                              <span className="text-[10px] font-normal text-neutral-400 line-through">
                                <SarPrice amount={originalLineTotal} lang={lang} />
                              </span>
                            )}
                            {item.quantity > 1 && (
                              <span className="text-[10px] font-normal text-neutral-500">
                                (<SarPrice amount={effectiveUnitPrice as number} lang={lang} />)
                              </span>
                            )}
                          </span>
                        ) : pricedCount > 0 ? (
                          <span className="text-[11px] text-neutral-500 bg-neutral-200/70 px-1.5 py-0.5 rounded">
                            {t.onQuote}
                          </span>
                        ) : null}
                        {promoBadge && (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded bg-orange-100 text-[#c94e08]">
                            <Flame className="w-3 h-3" />
                            {promoBadge}
                          </span>
                        )}
                        {showCoverageBadge && (
                          <span
                            className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                              itemCovered
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-neutral-200/80 text-neutral-500'
                            }`}
                          >
                            {itemCovered
                              ? (lang === 'en' ? 'Coupon applies' : 'يشمله الخصم')
                              : !promoStackable
                                ? (lang === 'en' ? 'Offer only' : 'عرض مباشر فقط')
                                : (lang === 'en' ? 'Not covered' : 'خارج الكوبون')}
                          </span>
                        )}
                      </div>
                      {item.optionsSummary && (
                        <p className="text-xs text-neutral-600 mt-1 line-clamp-1">{item.optionsSummary}</p>
                      )}

                      {/* Print type + Qty */}
                      <div className="flex flex-wrap items-center justify-between gap-2 mt-3">
                        {item.printable === false ? (
                          <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-neutral-200/70 text-neutral-600 text-[11px] font-semibold">
                            {lang === 'en' ? 'Plain only' : 'جاهز (بدون طباعة)'}
                          </span>
                        ) : (
                          <div className="inline-flex rounded-lg border border-neutral-200 bg-white p-0.5 text-xs">
                            <button
                              type="button"
                              onClick={() => updateQuoteItemPrint(item.key, 'plain')}
                              className={`px-2 py-1 rounded-md font-medium transition-colors ${
                                item.printType === 'plain'
                                  ? 'bg-primary-dark text-white'
                                  : 'text-neutral-600 hover:text-primary-dark'
                              }`}
                            >
                              {t.plain}
                            </button>
                            <button
                              type="button"
                              onClick={() => updateQuoteItemPrint(item.key, 'custom_logo')}
                              className={`px-2 py-1 rounded-md font-medium transition-colors ${
                                item.printType === 'custom_logo'
                                  ? 'bg-primary-accent text-white'
                                  : 'text-neutral-600 hover:text-primary-dark'
                              }`}
                            >
                              {t.customLogo}
                            </button>
                          </div>
                        )}

                        <div className="inline-flex items-center gap-1.5 bg-white border border-neutral-200 rounded-lg px-1.5 py-0.5">
                          <span className="text-[11px] text-neutral-500 px-1">{t.qtyLabel}:</span>
                          <button
                            type="button"
                            onClick={() => updateQuoteItemQty(item.key, item.quantity - 1)}
                            aria-label="Decrease quantity"
                            className="p-1 text-neutral-600 hover:text-primary-dark"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <input
                            type="number"
                            min={1}
                            value={item.quantity}
                            onChange={(e) => updateQuoteItemQty(item.key, Number(e.target.value))}
                            className="w-12 text-center text-xs font-bold text-primary-dark focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => updateQuoteItemQty(item.key, item.quantity + 1)}
                            aria-label="Increase quantity"
                            className="p-1 text-neutral-600 hover:text-primary-dark"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </>
          )}
        </div>

        {/* Footer */}
        {items.length > 0 && (
          <div className="p-4 sm:p-5 border-t border-neutral-200 bg-white space-y-3">
            {/* Coupon Box */}
            {appliedCoupon ? (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Check className="w-4 h-4 text-emerald-700 flex-shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-emerald-900 truncate">
                        {appliedCoupon.code} • {describeCoupon(appliedCoupon, lang)}
                      </p>
                      {appliedCoupon.label && (
                        <p className="text-[11px] text-emerald-700 truncate">{appliedCoupon.label}</p>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      removeAppliedCoupon();
                      setCouponError('');
                    }}
                    aria-label={lang === 'en' ? 'Remove coupon' : 'إزالة الكوبون'}
                    className="p-1 text-emerald-700 hover:text-red-600 rounded-md"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                {eligibleItemCount === 0 ? (
                  <p className="mt-1.5 text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1">
                    {lang === 'en'
                      ? 'This coupon targets specific products/categories not currently in your basket.'
                      : 'هذا الكوبون مخصص لمنتجات أو أقسام محددة غير موجودة في سلتك حالياً.'}
                  </p>
                ) : eligibleSubtotal > 0 && couponCalc.minOrderMissing > 0 && appliedCoupon.minOrder ? (
                  <p className="mt-1.5 text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1">
                    {lang === 'en'
                      ? `Min. order ${formatSAR(appliedCoupon.minOrder, 'en')} — add ${formatSAR(couponCalc.minOrderMissing, 'en')} more.`
                      : `الحد الأدنى للخصم ${formatSAR(appliedCoupon.minOrder, 'ar')} — باقي ${formatSAR(couponCalc.minOrderMissing, 'ar')}.`}
                  </p>
                ) : null}
              </div>
            ) : (
              <div>
                <form onSubmit={handleApplyCoupon} className="flex gap-2">
                  <div className="relative flex-1">
                    <Ticket
                      className={`w-4 h-4 text-neutral-400 absolute top-1/2 -translate-y-1/2 ${
                        lang === 'en' ? 'left-3' : 'right-3'
                      }`}
                    />
                    <input
                      type="text"
                      value={couponInput}
                      onChange={(e) => {
                        setCouponInput(e.target.value);
                        if (couponError) setCouponError('');
                      }}
                      placeholder={t.couponPlaceholder}
                      dir="ltr"
                      className={`w-full bg-neutral-50 border border-neutral-200 rounded-xl py-2 text-xs font-mono uppercase focus:outline-none focus:border-primary-accent ${
                        lang === 'en' ? 'pl-9 pr-3 text-left' : 'pr-9 pl-3 text-right'
                      }`}
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={couponLoading}
                    className="px-3.5 py-2 rounded-xl bg-primary-dark hover:bg-primary-accent disabled:opacity-60 text-white text-xs font-bold transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    {couponLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    {t.apply}
                  </button>
                </form>
                {couponError && (
                  <p className="mt-1 text-[11px] text-red-600 font-medium">{couponError}</p>
                )}
              </div>
            )}

            {/* Pricing Summary (shown when at least one item has a price) */}
            {pricedSubtotal > 0 && (
              <div className="rounded-xl bg-sand/70 border border-neutral-200/80 px-3.5 py-2.5 space-y-1 text-xs">
                <div className="flex items-center justify-between text-neutral-600">
                  <span>{t.subtotal}</span>
                  <span className="font-semibold text-primary-dark">
                    <SarPrice amount={pricedSubtotal} lang={lang} />
                  </span>
                </div>
                {promoTotalSavings > 0 && (
                  <div className="flex items-center justify-between text-[#c94e08] font-semibold">
                    <span>{lang === 'en' ? 'Direct offer savings' : 'توفير العروض المباشرة'}</span>
                    <SarPrice amount={promoTotalSavings} lang={lang} prefix="-" />
                  </div>
                )}
                {couponCalc.discount > 0 && appliedCoupon && (
                  <div className="flex items-center justify-between text-emerald-700 font-semibold">
                    <span>
                      {t.discount} ({appliedCoupon.code})
                    </span>
                    <SarPrice amount={couponCalc.discount} lang={lang} prefix="-" />
                  </div>
                )}
                {taxConfig.enabled && taxConfig.rate > 0 && (
                  <>
                    <div className="flex items-center justify-between text-neutral-500 text-[11px] pt-0.5">
                      <span>{lang === 'en' ? 'Subtotal (Excl. VAT)' : 'المجموع قبل الضريبة'}</span>
                      <SarPrice amount={taxBreakdown.netAmount} lang={lang} />
                    </div>
                    <div className="flex items-center justify-between text-neutral-600 text-[11px]">
                      <span>
                        {lang === 'en'
                          ? `VAT (${taxConfig.rate}%)${taxConfig.pricesIncludeTax ? ' — included' : ''}`
                          : `ضريبة القيمة المضافة (${taxConfig.rate}%)${taxConfig.pricesIncludeTax ? ' — مشمولة' : ''}`}
                      </span>
                      <SarPrice amount={taxBreakdown.taxAmount} lang={lang} />
                    </div>
                  </>
                )}
                <div className="flex items-center justify-between pt-1.5 border-t border-neutral-200/80 text-sm font-extrabold text-primary-dark">
                  <span>
                    {taxConfig.enabled && taxConfig.rate > 0
                      ? (lang === 'en' ? 'Total (Incl. VAT)' : 'الإجمالي شامل الضريبة')
                      : t.estTotal}
                  </span>
                  <SarPrice amount={taxBreakdown.grossAmount} lang={lang} />
                </div>
                {unpricedCount > 0 && (
                  <p className="text-[11px] text-neutral-500 pt-0.5">
                    {lang === 'en'
                      ? `+ ${unpricedCount} additional item(s) quoted via WhatsApp`
                      : `+ ${unpricedCount} صنف إضافي حسب التسعيرة عبر واتساب`}
                  </p>
                )}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                placeholder={t.businessPlaceholder}
                className="w-full bg-neutral-50 border border-neutral-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-primary-accent"
              />
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder={t.cityPlaceholder}
                className="w-full bg-neutral-50 border border-neutral-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-primary-accent"
              />
            </div>

            <a
              href={buildBulkWhatsAppUrl()}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-2 w-full bg-[#25D366] hover:bg-[#1EBE5D] text-white font-bold py-3.5 px-4 rounded-xl text-sm transition-colors shadow-sm"
            >
              <MessageCircle className="w-5 h-5" />
              {t.sendWa} ({items.length})
            </a>
          </div>
        )}
      </div>
    </dialog>
  );
}
