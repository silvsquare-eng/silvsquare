import { useEffect, useRef, useState } from 'react';
import { X, Trash2, ShoppingBag, MessageCircle, Plus, Minus } from 'lucide-react';
import { useQuoteCart } from '@/stores/quoteCart';
import { useRepNumber } from '@/hooks/useRepNumber';
import { SITE_URL } from '@/utils/seo';

export function QuoteCartDrawer({ lang = 'ar' }: { lang?: 'ar' | 'en' }) {
  const {
    items,
    isOpen,
    hydrateQuoteCart,
    closeQuoteDrawer,
    updateQuoteItemQty,
    updateQuoteItemPrint,
    removeQuoteItem,
    clearQuoteCart,
  } = useQuoteCart();
  const phoneNumber = useRepNumber();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [businessName, setBusinessName] = useState('');
  const [city, setCity] = useState('');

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

    items.forEach((item, idx) => {
      const printLabel =
        item.printType === 'custom_logo'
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
      if (item.optionsSummary) {
        lines.push(lang === 'en' ? `   • Options: ${item.optionsSummary}` : `   • الخيارات: ${item.optionsSummary}`);
      }
      lines.push(`   • ${productUrl}`);
    });

    return `https://wa.me/${phoneNumber}?text=${encodeURIComponent(lines.join('\n'))}`;
  };

  const t = {
    title: lang === 'en' ? 'Quote Basket' : 'سلة التسعيرة',
    empty: lang === 'en' ? 'Your quote basket is empty. Add products to request a unified wholesale quote.' : 'سلة التسعيرة فاضية. أضف المنتجات اللي تحتاجها واطلب تسعيرة موحدة بضغطة وحدة.',
    browse: lang === 'en' ? 'Browse Catalog' : 'تصفح المنتجات',
    businessPlaceholder: lang === 'en' ? 'Business / Restaurant Name (optional)' : 'اسم المطعم أو المشروع (اختياري)',
    cityPlaceholder: lang === 'en' ? 'City (e.g., Riyadh, Khobar...)' : 'المدينة (مثال: الرياض، الخبر...)',
    plain: lang === 'en' ? 'Plain' : 'سادة',
    customLogo: lang === 'en' ? 'Custom Print' : 'طباعة شعار',
    qtyLabel: lang === 'en' ? 'Qty' : 'الكمية',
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

              {items.map((item) => (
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
                    <p className="text-[11px] font-mono text-neutral-500 mt-0.5">SKU: {item.id}</p>
                    {item.optionsSummary && (
                      <p className="text-xs text-neutral-600 mt-1 line-clamp-1">{item.optionsSummary}</p>
                    )}

                    {/* Print type + Qty */}
                    <div className="flex flex-wrap items-center justify-between gap-2 mt-3">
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
              ))}
            </>
          )}
        </div>

        {/* Footer */}
        {items.length > 0 && (
          <div className="p-5 border-t border-neutral-200 bg-white space-y-3">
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
