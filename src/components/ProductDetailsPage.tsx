import { useState, useEffect, useRef } from "react";
import {
  ChevronRight,
  ChevronLeft,
  MessageCircle,
  Box,
  ShoppingBag,
  ZoomIn,
  X,
  Check,
  Printer,
  Package,
  Ruler,
  Tag,
  Ticket,
  Flame,
} from "lucide-react";
import { ProductCard } from "@/components/ProductCard";
import type { Product, CatalogProductSummary } from "@/components/ProductCard";
import { SITE_CONFIG, getCatalog2Label } from "@/config/site";
import { useRepNumber } from "@/hooks/useRepNumber";
import { SITE_URL } from "@/utils/seo";
import { addToQuoteCart, openQuoteDrawer, useQuoteCart, type PrintType } from "@/stores/quoteCart";
import { trackViewItem } from "@/utils/analytics";
import { useLiveOverrides } from "@/stores/liveOverrides";
import {
  calculateCouponDiscount,
  calculateTaxBreakdown,
  describeCoupon,
  formatSAR,
  isItemEligibleForCoupon,
  parsePrice,
  resolveBestPromotionForItem,
  resolveTaxConfig,
} from "@/utils/pricing";
import { SarPrice } from "@/components/SarPrice";

export interface DetailedProduct extends Product {
  rating?: number;
  reviews?: unknown[];
}

function isValidImageUrl(url?: string): url is string {
  if (!url) return false;
  const trimmed = url.trim();
  return trimmed.startsWith("http://") || trimmed.startsWith("https://") || trimmed.startsWith("/");
}

export function ProductDetailsPage({
  product,
  lang = "ar",
  isCatalog2 = false,
  categorySlug,
  categoryDisplayName,
  dims,
  packing,
  relatedProducts = [],
}: {
  product: DetailedProduct;
  lang?: "ar" | "en";
  isCatalog2?: boolean;
  categorySlug?: string;
  categoryDisplayName?: string;
  dims?: string;
  packing?: string;
  relatedProducts?: CatalogProductSummary[];
}) {
  const optionsToUse = lang === "en" && product.options_en ? product.options_en : product.options;

    const [selectedOptions, setSelectedOptions] = useState<Record<string, string>>(() => {
      const initial: Record<string, string> = {};
      if (optionsToUse) {
        Object.entries(optionsToUse).forEach(([key, values]) => {
          if (values && values.length > 0) initial[key] = values[0];
        });
      }
      return initial;
    });

    const [show3D, setShow3D] = useState(false);
    const [activeImageIndex, setActiveImageIndex] = useState<number | null>(null);
    const [printType, setPrintType] = useState<PrintType>("plain");
    const [quantity, setQuantity] = useState<number>(1);
    const [justAdded, setJustAdded] = useState(false);
    const [lightboxOpen, setLightboxOpen] = useState(false);
    const lightboxRef = useRef<HTMLDialogElement>(null);
    const phoneNumber = useRepNumber();
    const { appliedCoupon, hydrateQuoteCart } = useQuoteCart();
    const liveOverrides = useLiveOverrides();

    useEffect(() => {
      hydrateQuoteCart();
    }, [hydrateQuoteCart]);

    useEffect(() => {
      const parsedBase = parsePrice(product.base_price);
      trackViewItem({
        id: product.id,
        name: lang === "en" ? product.name_en || product.name : product.name,
        category: lang === "en" ? product.category_en || product.category : product.category,
        price: parsedBase ?? undefined,
        lang,
      });
    }, [product.id, product.name, product.name_en, product.category, product.category_en, product.base_price, lang]);

    const handleOptionChange = (key: string, value: string) => {
      setSelectedOptions((prev) => {
        const newOptions = { ...prev, [key]: value };
        if (product.linked_options && product.linked_options[value]) {
          const targetValue = product.linked_options[value];
          if (optionsToUse) {
            Object.entries(optionsToUse).forEach(([optKey, optValues]) => {
              if (optValues.includes(targetValue)) {
                newOptions[optKey] = targetValue;
              }
            });
          }
        }
        return newOptions;
      });
      setActiveImageIndex(null);
      setShow3D(false);
    };

    // Lazy-load model-viewer script ONLY when a product has a 3D model and the user activates 3D view
    useEffect(() => {
      if (!show3D || !product.model_3d || typeof window === "undefined") return;
      if (customElements.get("model-viewer")) return;
      const existing = document.querySelector<HTMLScriptElement>("script[data-model-viewer]");
      if (existing) return;
      const script = document.createElement("script");
      script.type = "module";
      script.src = "https://ajax.googleapis.com/ajax/libs/model-viewer/4.0.0/model-viewer.min.js";
      script.dataset.modelViewer = "true";
      document.head.appendChild(script);
    }, [show3D, product.model_3d]);

    // Native <dialog closedby="any"> lightbox synchronization + Safari fallback
    useEffect(() => {
      const dialog = lightboxRef.current;
      if (!dialog) return;
      if (lightboxOpen && !dialog.open) {
        dialog.showModal();
      } else if (!lightboxOpen && dialog.open) {
        dialog.close();
      }
    }, [lightboxOpen]);

    useEffect(() => {
      const dialog = lightboxRef.current;
      if (!dialog) return;

      const handleClose = () => setLightboxOpen(false);
      dialog.addEventListener("close", handleClose);

      let handleBackdropClick: ((event: MouseEvent) => void) | null = null;
      if (!("closedBy" in HTMLDialogElement.prototype)) {
        handleBackdropClick = (event: MouseEvent) => {
          if (event.target !== dialog) return;
          const rect = dialog.getBoundingClientRect();
          const isInside =
            rect.top <= event.clientY &&
            event.clientY <= rect.top + rect.height &&
            rect.left <= event.clientX &&
            event.clientX <= rect.left + rect.width;
          if (!isInside) dialog.close();
        };
        dialog.addEventListener("click", handleBackdropClick);
      }

      return () => {
        dialog.removeEventListener("close", handleClose);
        if (handleBackdropClick) dialog.removeEventListener("click", handleBackdropClick);
      };
    }, []);

    // Keep Product JSON-LD Offer price synchronized with live D1 price & active direct offers
    // so Google Merchant Center price-verification crawler always matches the live feed 100%.
    useEffect(() => {
      if (typeof document === "undefined" || !product || !liveOverrides.loaded) return;
      const ov = liveOverrides.source === "d1" ? liveOverrides.products[product.id] : undefined;
      const baseP =
        ov && ov.p !== undefined
          ? (typeof ov.p === "number" && ov.p > 0 ? ov.p : null)
          : parsePrice(product.base_price);
      if (baseP === null) return;

      const promo = resolveBestPromotionForItem(
        {
          id: product.id,
          category: product.category,
          categoryEn: product.category_en,
          categoryDisplay: categoryDisplayName || product.category,
        },
        baseP,
        liveOverrides.promotions,
        lang
      );
      const effPrice =
        promo && promo.unitSavings > 0 && promo.discountedUnitPrice !== null
          ? promo.discountedUnitPrice
          : baseP;
      const grossPrice = calculateTaxBreakdown(effPrice, resolveTaxConfig(liveOverrides.settings)).grossAmount;

      const scripts = document.querySelectorAll<HTMLScriptElement>('script[type="application/ld+json"]');
      for (const script of scripts) {
        try {
          const parsed = JSON.parse(script.textContent || "");
          if (parsed && parsed["@type"] === "Product" && parsed.sku === product.id && parsed.offers) {
            const nextPrice = grossPrice.toFixed(2);
            if (parsed.offers.price !== nextPrice || parsed.offers.priceCurrency !== "SAR") {
              parsed.offers.price = nextPrice;
              parsed.offers.priceCurrency = "SAR";
              script.textContent = JSON.stringify(parsed);
            }
            break;
          }
        } catch {
          // ignore non-matching JSON-LD blocks
        }
      }
    }, [liveOverrides, product, categoryDisplayName, lang]);

    if (!product) {
      return (
        <div className="pt-32 text-center h-screen">
          {lang === "en" ? "Loading product..." : "جاري تحميل المنتج..."}
        </div>
      );
    }

    const baseName = lang === "en" && product.name_en ? product.name_en : product.name;
    const baseCategory =
      categoryDisplayName || (lang === "en" && product.category_en ? product.category_en : product.category);
    const baseDescription =
      lang === "en" && product.description_en ? product.description_en : product.description;

    const optionsSummary = Object.entries(selectedOptions)
      .filter(([, v]) => Boolean(v))
      .map(([k, v]) => `${k}: ${v}`)
      .join(" | ");

    const liveOv = liveOverrides.source === "d1" ? liveOverrides.products[product.id] : undefined;
    const effectiveMainImage = liveOv?.img || product.main_image;
    const effectiveAdditionalImages = liveOv?.imgs !== undefined ? liveOv.imgs : (product.additional_images || []);
    const urlPrefix = lang === "en" ? "/en" : "";
    const validAdditionalImages = effectiveAdditionalImages.filter(isValidImageUrl);

    const getColorImage = (): string | undefined => {
      if (product?.option_images) {
        for (const [, selectedValue] of Object.entries(selectedOptions)) {
          if (selectedValue) {
            const matchKey = Object.keys(product.option_images).find(
              (k) => k.toLowerCase() === selectedValue.toLowerCase()
            );
            if (matchKey && isValidImageUrl(product.option_images[matchKey])) {
              return product.option_images[matchKey];
            }
          }
        }
      }

      const colorKey = Object.keys(optionsToUse || {}).find(
        (k) => k.toLowerCase() === "colors" || k === "اللون" || k === "color"
      );
      const validMain = isValidImageUrl(effectiveMainImage) ? effectiveMainImage : validAdditionalImages[0];
      if (!colorKey) return validMain;

      const selectedColor = selectedOptions[colorKey];
      if (!selectedColor) return validMain;

      const colorIndex = optionsToUse[colorKey].indexOf(selectedColor);
      if (colorIndex === 0) return validMain;
      if (colorIndex > 0 && validAdditionalImages.length >= colorIndex) {
        return validAdditionalImages[colorIndex - 1];
      }
      return validMain;
    };

    const mainThumb = getColorImage();
    const galleryImages = [mainThumb, ...validAdditionalImages].filter(
      (img, idx, arr): img is string => Boolean(img) && arr.indexOf(img) === idx
    );

    const currentIdx = activeImageIndex !== null ? activeImageIndex : 0;
    const displayImage = galleryImages[currentIdx] || galleryImages[0];

    const isPrintable = liveOv?.pr !== undefined ? liveOv.pr !== false : product.printable !== false;
    const effectiveCouponExcluded = liveOv?.ex !== undefined ? Boolean(liveOv.ex) : Boolean(product.coupon_excluded);
    const effectivePrintType: PrintType = isPrintable ? printType : "plain";

    const printLabel = !isPrintable
      ? (lang === "en" ? "Ready Stock (Plain Only)" : "جاهز (بدون طباعة)")
      : effectivePrintType === "custom_logo"
        ? (lang === "en" ? "Custom Logo Printing" : "طباعة شعار خاص")
        : (lang === "en" ? "Plain (No Print)" : "سادة بدون طباعة");

    const baseUnitPrice =
      liveOv && liveOv.p !== undefined
        ? (typeof liveOv.p === "number" && liveOv.p > 0 ? liveOv.p : null)
        : parsePrice(product.base_price);

    // Resolve per-option price if the admin assigned a specific price for any selected option value
    const optionPricesMap = liveOv?.op || {};
    const resolveOptionPrice = (optKey: string, optVal: string): number | null => {
      if (!optVal) return null;
      const compositeKey = `${optKey}: ${optVal}`;
      const direct = optionPricesMap[compositeKey] ?? optionPricesMap[optVal];
      if (typeof direct === "number" && Number.isFinite(direct) && direct > 0) return direct;
      return null;
    };

    let matchedOptionPrice: number | null = null;
    for (const [optKey, optVal] of Object.entries(selectedOptions)) {
      const p = resolveOptionPrice(optKey, optVal);
      if (p !== null) {
        matchedOptionPrice = p;
        break;
      }
    }

    const unitPrice = matchedOptionPrice ?? baseUnitPrice;

    const activePromo = resolveBestPromotionForItem(
      {
        id: product.id,
        category: product.category,
        categoryEn: product.category_en,
        categoryDisplay: baseCategory,
      },
      unitPrice,
      liveOverrides.promotions,
      lang
    );
    const hasPromoDiscount = Boolean(
      activePromo && activePromo.unitSavings > 0 && activePromo.discountedUnitPrice !== null
    );
    const effectiveUnitPrice = hasPromoDiscount
      ? (activePromo!.discountedUnitPrice as number)
      : unitPrice;

    const originalLineSubtotal = unitPrice !== null ? Math.round(unitPrice * quantity * 100) / 100 : 0;
    const lineSubtotal = effectiveUnitPrice !== null ? Math.round(effectiveUnitPrice * quantity * 100) / 100 : 0;
    const couponBlockedByPromo = Boolean(activePromo && !activePromo.stackableWithCoupon);
    const itemEligibleForCoupon =
      !couponBlockedByPromo &&
      isItemEligibleForCoupon(
        {
          id: product.id,
          category: product.category,
          categoryEn: product.category_en,
          categoryDisplay: baseCategory,
          couponExcluded: effectiveCouponExcluded,
          couponCodes: product.coupon_codes,
        },
        appliedCoupon
      );
    const activeItemCoupon = itemEligibleForCoupon ? appliedCoupon : null;
    const priceCalc = effectiveUnitPrice !== null ? calculateCouponDiscount(lineSubtotal, activeItemCoupon) : null;
    const finalDisplayTotal = priceCalc ? priceCalc.finalTotal : lineSubtotal;
    const hasAnyDiscount = Boolean(hasPromoDiscount || (priceCalc && priceCalc.discount > 0));
    const taxConfig = resolveTaxConfig(liveOverrides.settings);
    const taxBreakdown = calculateTaxBreakdown(finalDisplayTotal, taxConfig);
    const originalTaxBreakdown = calculateTaxBreakdown(originalLineSubtotal, taxConfig);

    const buildWhatsAppLink = () => {
      const productUrl = `${SITE_URL}${urlPrefix}/catalog/${encodeURIComponent(product.id)}/`;
      const greeting = lang === "en" ? "Hello, I would like to request a quote:\n" : "السلام عليكم، أريد طلب تسعيرة:\n";

      let msg = `${greeting}${productUrl}\n\n`;
        msg += `${lang === "en" ? "📦 Product:" : "📦 المنتج:"} ${baseName}\n`;
        msg += `${lang === "en" ? "🏷️ SKU:" : "🏷️ الكود (SKU):"} ${product.id}\n`;
        msg += `${lang === "en" ? "🖨️ Type:" : "🖨️ النوع:"} ${printLabel}\n`;
        msg += `${lang === "en" ? "🔢 Qty:" : "🔢 الكمية:"} ${quantity}\n`;
        if (activePromo) {
          msg += `${lang === "en" ? "🔥 Direct Offer:" : "🔥 عرض مباشر:"} ${activePromo.promo.name} (${activePromo.badgeText})\n`;
        }
        if (unitPrice !== null && effectiveUnitPrice !== null) {
          const vatTag = taxConfig.enabled
            ? (taxConfig.pricesIncludeTax
                ? (lang === "en" ? ` (Incl. ${taxConfig.rate}% VAT)` : ` (شامل الضريبة ${taxConfig.rate}%)`)
                : (lang === "en" ? ` (Excl. ${taxConfig.rate}% VAT)` : ` (قبل الضريبة)`))
            : "";
          if (hasPromoDiscount) {
            msg += `${lang === "en" ? "💰 Unit Price:" : "💰 سعر الوحدة:"} ${formatSAR(effectiveUnitPrice, lang)}${vatTag} (${lang === "en" ? "was" : "بدل"} ${formatSAR(unitPrice, lang)})\n`;
            msg += `${lang === "en" ? "🧾 Subtotal after offer:" : "🧾 الإجمالي بعد العرض:"} ${formatSAR(lineSubtotal, lang)}\n`;
          } else {
            msg += `${lang === "en" ? "💰 Unit Price:" : "💰 سعر الوحدة:"} ${formatSAR(unitPrice, lang)}${vatTag}\n`;
            msg += `${lang === "en" ? "🧾 Subtotal:" : "🧾 الإجمالي:"} ${formatSAR(lineSubtotal, lang)}\n`;
          }
        }
        if (activeItemCoupon) {
          msg += `${lang === "en" ? "🎟️ Coupon:" : "🎟️ كود الخصم:"} ${activeItemCoupon.code} (${describeCoupon(activeItemCoupon, lang)})\n`;
          if (priceCalc && priceCalc.discount > 0) {
            msg += `${lang === "en" ? "✨ Coupon Discount:" : "✨ خصم الكوبون:"} -${formatSAR(priceCalc.discount, lang)}\n`;
          }
        }
        if (unitPrice !== null && taxConfig.enabled && taxConfig.rate > 0) {
          msg += `${lang === "en" ? "📄 Net (Excl. VAT):" : "📄 قبل الضريبة:"} ${formatSAR(taxBreakdown.netAmount, lang)}\n`;
          msg += `${lang === "en" ? `🏛️ VAT (${taxConfig.rate}%):` : `🏛️ ضريبة القيمة المضافة (${taxConfig.rate}%):`} ${formatSAR(taxBreakdown.taxAmount, lang)}\n`;
          msg += `${lang === "en" ? "✅ Total (Incl. VAT):" : "✅ الإجمالي شامل الضريبة:"} ${formatSAR(taxBreakdown.grossAmount, lang)}\n`;
        } else if (activeItemCoupon && priceCalc && priceCalc.discount > 0) {
          msg += `${lang === "en" ? "✅ Est. Total:" : "✅ الإجمالي النهائي:"} ${formatSAR(priceCalc.finalTotal, lang)}\n`;
        }
        if (optionsSummary) {
          msg += `${lang === "en" ? "📋 Options:" : "📋 الخيارات:"} ${optionsSummary}\n`;
        }
          if (displayImage) {
            msg += `${lang === "en" ? "🖼️ Image:" : "🖼️ الصورة:"} ${displayImage}\n`;
          }
          return `https://wa.me/${phoneNumber}?text=${encodeURIComponent(msg)}`;
        };

          const handleAddToQuoteCart = () => {
            addToQuoteCart({
              id: product.id,
              name: baseName,
              category: baseCategory,
              image: displayImage,
              quantity,
              printType: effectivePrintType,
              printable: isPrintable ? undefined : false,
              unitPrice: effectiveUnitPrice ?? undefined,
              originalUnitPrice: hasPromoDiscount ? (unitPrice ?? undefined) : undefined,
              promoName: activePromo?.promo.name,
              promoBadge: activePromo?.badgeText,
              promoStackable: activePromo ? activePromo.stackableWithCoupon : undefined,
              couponExcluded: effectiveCouponExcluded ? true : undefined,
              couponCodes: product.coupon_codes,
              optionsSummary: optionsSummary || [dims, packing].filter(Boolean).join(" • ") || undefined,
              lang,
            });
            setJustAdded(true);
            setTimeout(() => setJustAdded(false), 1800);
            openQuoteDrawer();
          };

    const effectiveIsCatalog2 = liveOv?.cg !== undefined ? liveOv.cg === 2 : isCatalog2;
    const isUnpublished = Boolean(liveOv?.h);

    if (isUnpublished) {
      return (
        <div className="bg-neutral-50 min-h-[70vh] pt-36 pb-20 px-5 text-center" dir={lang === "en" ? "ltr" : "rtl"}>
          <div className="max-w-md mx-auto bg-white rounded-3xl border border-neutral-200 p-8 shadow-sm space-y-4">
            <h1 className="text-xl font-bold text-primary-dark">
              {lang === "en" ? "Product Currently Unavailable" : "هذا المنتج غير متاح حالياً"}
            </h1>
            <p className="text-sm text-neutral-500">
              {lang === "en"
                ? "This product has been paused by management. You can browse other available products in our catalog."
                : "تم إيقاف عرض هذا المنتج مؤقتاً من الإدارة. يمكنك تصفح باقي المنتجات المتوفرة في الكتالوج."}
            </p>
            <a href={`${urlPrefix}/catalog/`} className="btn-primary inline-flex text-sm py-2.5 px-6">
              {lang === "en" ? "Browse Catalog" : "تصفح المنتجات"}
            </a>
          </div>
        </div>
      );
    }

          const backCatalogHref = `${urlPrefix}${effectiveIsCatalog2 ? "/catalog2/" : "/catalog/"}`;
          const catalogLabel = effectiveIsCatalog2
            ? (lang === "en"
                ? (liveOverrides.settings["catalog.catalog2_label_en"]?.trim() || getCatalog2Label("en"))
                : (liveOverrides.settings["catalog.catalog2_label_ar"]?.trim() || getCatalog2Label("ar")))
            : (lang === "en" ? "Main Catalog" : "الكتالوج الأساسي");

          const quoteText = lang === "en"
    ? (SITE_CONFIG.ui_en?.request_product_quote || "Order via WhatsApp")
    : (SITE_CONFIG.ui?.request_product_quote || "طلب تسعيرة واتساب");

  const brandingTitle = lang === "en" ? "Printing & Branding Services" : "خدمات الطباعة والهوية البصرية";
  const brandingSubtitle = lang === "en" ? "Let your packaging tell your brand story" : "اجعل تغليفك يحكي قصة علامتك التجارية";
  const brandingDesc = lang === "en"
    ?"Whether you need your logo printed in a simple, elegant single color, or want to implement a complete, consistent visual identity across all products (cups, bags, and boxes)... our team is ready to turn your vision into a professional reality."
    : "سواءً كنت تحتاج إلى طباعة شعارك بلون واحد بسيط وأنيق، أو ترغب في تنفيذ هوية بصرية كاملة متناسقة على جميع المنتجات (الأكواب، الأكياس، والبوكسات).. فريقنا مستعد لتحويل رؤيتك إلى واقع احترافي يعكس جودة مشروعك.";
  const brandingBtn = lang === "en" ? "Inquire about printing & customization" : "استفسر عن الطباعة والتخصيص";

  return (
        <div className="bg-neutral-50 min-h-screen pt-24 pb-28 md:pb-20">
          <div className="content-max-width px-5 md:px-10" dir={lang === "en" ? "ltr" : "rtl"}>

              {/* Visible Breadcrumb (matches BreadcrumbList JSON-LD 1-to-1) */}
              <nav aria-label="Breadcrumb" className="mb-6 flex flex-wrap items-center gap-1.5 text-xs md:text-sm text-neutral-500">
                <a href={lang === "en" ? "/en/" : "/"} className="hover:text-primary-accent transition-colors">
                  {lang === "en" ? "Home" : "الرئيسية"}
                </a>
                <span>/</span>
                <a href={backCatalogHref} className="hover:text-primary-accent transition-colors">
                  {catalogLabel}
                </a>
                {categorySlug && (
                  <>
                    <span>/</span>
                    <a href={`${urlPrefix}/category/${categorySlug}/`} className="hover:text-primary-accent transition-colors">
                      {baseCategory}
                    </a>
                  </>
                )}
                <span>/</span>
                <span className="text-primary-dark font-semibold line-clamp-1">{baseName}</span>
              </nav>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 bg-white rounded-3xl p-5 md:p-8 shadow-sm border border-neutral-200/70">
                {/* Gallery */}
                    <div className="lg:col-span-6 space-y-4">
                      <div className="aspect-square bg-neutral-100 rounded-2xl overflow-hidden relative group">
                        {show3D && product.model_3d ? (
                          <model-viewer
                            src={product.model_3d}
                            alt={baseName}
                            auto-rotate
                            camera-controls
                            ar
                            style={{ width: "100%", height: "100%" }}
                          />
                        ) : displayImage ? (
                <>
                  <img
                    src={displayImage}
                    alt={baseName}
                    fetchPriority="high"
                    className="w-full h-full object-contain bg-white cursor-zoom-in"
                    onClick={() => setLightboxOpen(true)}
                  />
                  <button
                    type="button"
                    onClick={() => setLightboxOpen(true)}
                    aria-label={lang === "en" ? "Zoom image" : "تكبير الصورة"}
                    className={`absolute bottom-3 ${lang === "en" ? "right-3" : "left-3"} bg-primary-dark/80 hover:bg-primary-dark text-white px-3 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 backdrop-blur-sm transition-colors`}
                  >
                    <ZoomIn className="w-4 h-4" />
                    {lang === "en" ? "Zoom" : "تكبير"}
                  </button>
                </>
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-neutral-400">
                            {lang === "en" ? "No image available" : "لا توجد صورة"}
                          </div>
                        )}

                        {activePromo && (
                          <div className={`absolute top-4 ${lang === "en" ? "right-4" : "left-4"} bg-[#E86011] text-white text-xs font-extrabold px-3 py-1.5 rounded-full shadow-md z-10 inline-flex items-center gap-1.5`}>
                            <Flame className="w-3.5 h-3.5" />
                            <span>{activePromo.badgeText}</span>
                          </div>
                        )}

                        {product.model_3d && (
                          <button
                            type="button"
                            onClick={() => setShow3D(!show3D)}
                            className={`absolute top-4 ${lang === "en" ? "left-4" : "right-4"} bg-white/90 backdrop-blur-sm p-3 rounded-xl shadow-sm hover:bg-white transition-colors z-10 flex items-center gap-2`}
                          >
                            <Box className="w-5 h-5 text-primary-accent" />
                            <span className="text-sm font-semibold text-primary-dark">
                              {show3D
                                ? (lang === "en" ? "View Images" : "عرض الصور")
                                : (lang === "en" ? "View 3D" : "عرض 3D")}
                            </span>
                          </button>
                        )}
                      </div>

                            {
                              galleryImages.length > 1 && (
                                <div className="grid grid-cols-5 gap-2.5">
                                  {galleryImages.map((img, i) => (
                                    <button
                                      type="button"
                                      key={img}
                                      onClick={() => {
                                        setActiveImageIndex(i);
                                        setShow3D(false);
                                      }}
                                      className={`aspect-square rounded-xl overflow-hidden cursor-pointer border-2 transition-colors bg-white ${!show3D && currentIdx === i ? "border-primary-accent" : "border-neutral-200 hover:border-neutral-300"
                                        }`}
                                    >
                                      <img
                                        src={img}
                                        alt={`${baseName} - ${i + 1}`}
                                        loading="lazy"
                                        className="w-full h-full object-cover"
                                      />
                                    </button>
                                  ))}
                                </div>
                              )
                            }
          </div>

                            {/* Info & Order Builder */}
                            <div className="lg:col-span-6 flex flex-col">
                              <div className="flex flex-wrap items-center gap-2 mb-2">
                                {categorySlug ? (
                                  <a
                                    href={`${urlPrefix}/category/${categorySlug}/`}
                                    className="text-xs font-bold text-primary-accent bg-primary-accent/10 px-3 py-1 rounded-full hover:bg-primary-accent hover:text-white transition-colors"
                                  >
                                    {baseCategory}
                                  </a>
                                ) : (
                                  <span className="text-xs font-bold text-primary-accent bg-primary-accent/10 px-3 py-1 rounded-full">
                                    {baseCategory}
                                  </span>
                                )}
                                <span className="text-xs font-mono bg-neutral-100 text-neutral-600 px-2.5 py-1 rounded-full">
                                  SKU: {product.id}
                                </span>
                              </div>

                                <h1 className="text-2xl md:text-3xl font-extrabold text-primary-dark mb-3 leading-snug">
                                  {baseName}
                                </h1>

                                {unitPrice !== null && effectiveUnitPrice !== null && (
                                  <div className="mb-4 p-4 rounded-2xl bg-neutral-50 border border-neutral-200/80 flex flex-wrap items-center justify-between gap-3">
                                    <div>
                                      <div className="flex flex-wrap items-center gap-2 mb-0.5">
                                        <span className="text-[11px] font-semibold text-neutral-500">
                                          {quantity > 1
                                            ? (lang === "en" ? `Estimated total (${quantity} units)` : `الإجمالي التقديري (${quantity} وحدة)`)
                                            : (lang === "en" ? "Unit Price" : "السعر")}
                                        </span>
                                        {taxConfig.enabled && taxConfig.showBadge && (
                                          <span className="text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/80 px-2 py-0.5 rounded-full">
                                            {lang === "en"
                                              ? `Incl. ${taxConfig.rate}% VAT`
                                              : `شامل الضريبة ${taxConfig.rate}%`}
                                          </span>
                                        )}
                                      </div>
                                      {hasAnyDiscount ? (
                                        <div className="flex items-baseline gap-2.5">
                                          <span className="text-2xl font-black text-emerald-700">
                                            <SarPrice amount={taxBreakdown.grossAmount} lang={lang} />
                                          </span>
                                          <span className="text-sm text-neutral-400 line-through">
                                            <SarPrice amount={originalTaxBreakdown.grossAmount} lang={lang} />
                                          </span>
                                        </div>
                                      ) : (
                                        <span className="text-2xl font-black text-primary-dark">
                                          <SarPrice amount={taxBreakdown.grossAmount} lang={lang} />
                                        </span>
                                      )}
                                      {taxConfig.enabled && taxConfig.rate > 0 && (
                                        <p className="text-[11px] text-neutral-500 mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                          <span>
                                            {lang === "en" ? "Net:" : "قبل الضريبة:"}{" "}
                                            <SarPrice amount={taxBreakdown.netAmount} lang={lang} className="font-semibold text-neutral-700" />
                                          </span>
                                          <span>•</span>
                                          <span>
                                            {lang === "en" ? `VAT (${taxConfig.rate}%):` : `الضريبة (${taxConfig.rate}%):`}{" "}
                                            <SarPrice amount={taxBreakdown.taxAmount} lang={lang} className="font-semibold text-neutral-700" />
                                          </span>
                                        </p>
                                      )}
                                      {quantity > 1 && (
                                        <span className="block text-xs text-neutral-500 mt-0.5">
                                          {hasPromoDiscount ? (
                                            <>
                                              <span className="font-semibold text-emerald-700">
                                                <SarPrice amount={effectiveUnitPrice} lang={lang} />{" "}
                                                {lang === "en" ? "/ unit" : "للوحدة"}
                                              </span>
                                              <span className="ms-1.5 line-through text-neutral-400">
                                                <SarPrice amount={unitPrice} lang={lang} />
                                              </span>
                                            </>
                                          ) : (
                                            <>
                                              <SarPrice amount={unitPrice} lang={lang} />{" "}
                                              {lang === "en" ? "/ unit" : "للوحدة"}
                                            </>
                                          )}
                                        </span>
                                      )}
                                    </div>
                                    <div className="flex flex-wrap items-center gap-2">
                                      {activePromo && (
                                        <div className="inline-flex items-center gap-1.5 bg-orange-50 border border-orange-200 text-[#c94e08] px-3 py-1.5 rounded-xl text-xs font-bold">
                                          <Flame className="w-4 h-4 flex-shrink-0" />
                                          <span>{activePromo.promo.name}</span>
                                          <span>•</span>
                                          <span>{activePromo.badgeText}</span>
                                        </div>
                                      )}
                                      {activeItemCoupon ? (
                                        <div className="inline-flex items-center gap-1.5 bg-emerald-50 border border-emerald-200 text-emerald-800 px-3 py-1.5 rounded-xl text-xs font-bold">
                                          <Ticket className="w-4 h-4 flex-shrink-0" />
                                          <span>{activeItemCoupon.code}</span>
                                          <span>•</span>
                                          <span>{describeCoupon(activeItemCoupon, lang)}</span>
                                        </div>
                                      ) : appliedCoupon ? (
                                        <div className="inline-flex items-center gap-1.5 bg-neutral-100 border border-neutral-200 text-neutral-600 px-3 py-1.5 rounded-xl text-xs font-medium">
                                          <Ticket className="w-4 h-4 flex-shrink-0" />
                                          <span>
                                            {couponBlockedByPromo
                                              ? (lang === "en"
                                                  ? `Direct offer cannot combine with ${appliedCoupon.code}`
                                                  : `العرض المباشر غير قابل للجمع مع ${appliedCoupon.code}`)
                                              : (lang === "en"
                                                  ? `Coupon ${appliedCoupon.code} does not apply to this item`
                                                  : `كوبون ${appliedCoupon.code} لا يشمل هذا المنتج`)}
                                          </span>
                                        </div>
                                      ) : null}
                                    </div>
                                  </div>
                                )}

                                {unitPrice === null && activePromo && (
                                  <div className="mb-3 px-3.5 py-2.5 rounded-xl bg-orange-50 border border-orange-200 text-[#c94e08] text-xs font-semibold flex items-center gap-2">
                                    <Flame className="w-4 h-4 flex-shrink-0" />
                                    <span>
                                      {lang === "en"
                                        ? `Direct Offer: ${activePromo.promo.name} (${activePromo.badgeText}) applies automatically to this item.`
                                        : `عرض مباشر: ${activePromo.promo.name} (${activePromo.badgeText}) مطبّق تلقائياً على هذا المنتج عند التسعير.`}
                                    </span>
                                  </div>
                                )}

                                {unitPrice === null && activeItemCoupon && (
                                  <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
                                    <Ticket className="w-4 h-4 flex-shrink-0" />
                                    <span>
                                      {lang === "en"
                                        ? `Coupon ${activeItemCoupon.code} (${describeCoupon(activeItemCoupon, "en")}) is active and will be included in your WhatsApp quote.`
                                        : `كوبون ${activeItemCoupon.code} (${describeCoupon(activeItemCoupon, "ar")}) مفعّل وسيُضاف تلقائياً لطلب التسعيرة.`}
                                    </span>
                                  </div>
                                )}

                                <p className="text-sm md:text-base text-neutral-600 mb-5 leading-relaxed">
                                  {baseDescription}
                                </p>

                                  {/* Structured Specs Table */}
                                  <div className="bg-sand/70 border border-neutral-200/80 rounded-2xl p-4 mb-5">
                                    <h2 className="text-xs font-bold text-warm-dark uppercase tracking-wider mb-3">
                                      {lang === "en" ? "Product Specifications" : "مواصفات المنتج"}
                                    </h2>
                                    <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs md:text-sm">
                                      <div className="flex items-center gap-2">
                                        <Tag className="w-4 h-4 text-primary-accent flex-shrink-0" />
                                        <dt className="text-neutral-500">{lang === "en" ? "Code:" : "الرمز:"}</dt>
                                        <dd className="font-mono font-bold text-primary-dark">{product.id}</dd>
                                      </div>
                                      {dims && (
                                        <div className="flex items-center gap-2">
                                          <Ruler className="w-4 h-4 text-primary-accent flex-shrink-0" />
                                          <dt className="text-neutral-500">{lang === "en" ? "Dimensions:" : "المقاس:"}</dt>
                                          <dd className="font-semibold text-primary-dark">{dims}</dd>
                                        </div>
                                      )}
                                      {packing && (
                                        <div className="flex items-center gap-2">
                                          <Package className="w-4 h-4 text-primary-accent flex-shrink-0" />
                                          <dt className="text-neutral-500">{lang === "en" ? "Pack Size:" : "الشدّة:"}</dt>
                                          <dd className="font-semibold text-primary-dark">{packing}</dd>
                                        </div>
                                      )}
                                      <div className="flex items-center gap-2">
                                        <Printer className="w-4 h-4 text-primary-accent flex-shrink-0" />
                                        <dt className="text-neutral-500">{lang === "en" ? "Branding:" : "الطباعة:"}</dt>
                                        <dd className="font-semibold text-primary-dark">
                                          {isPrintable
                                            ? (lang === "en" ? "Plain or Custom Logo" : "سادة أو طباعة شعارك")
                                            : (lang === "en" ? "Ready stock (No printing)" : "جاهز بدون طباعة")}
                                        </dd>
                                      </div>
                                    </dl>
                                  </div>

                                        {/* Dynamic Sheet Options */ }
                                        {
                                          optionsToUse && Object.values(optionsToUse).some((v) => v && v.length > 0) && (
                                            <div className="space-y-3.5 mb-5">
                                              {Object.entries(optionsToUse).map(([key, values]) => {
                                                if (!values || values.length === 0) return null;
                                                return (
                                                  <div key={key}>
                                                      <label className="block text-xs font-bold text-neutral-700 mb-1.5">
                                                        {key}:
                                                      </label>
                                                      <select
                                                        className={`w-full bg-white border border-neutral-300 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary-accent ${lang === "en" ? "text-left" : "text-right"
                                                          }`}
                                                        value={selectedOptions[key] || ""}
                                                        onChange={(e) => handleOptionChange(key, e.target.value)}
                                                      >
                                                        {values.map((v) => {
                                                          const optP = resolveOptionPrice(key, v);
                                                          return (
                                                            <option key={v} value={v}>
                                                              {optP !== null
                                                                ? `${v} — ${formatSAR(optP, lang)}`
                                                                : v}
                                                            </option>
                                                          );
                                                        })}
                                                      </select>
                                                  </div>
                                                );
                                              })}
                                            </div>
                                          )
                                        }

                                        {/* Print Type & Quantity Selector */ }
                                        <div className={`grid grid-cols-1 ${isPrintable ? "sm:grid-cols-2" : ""} gap-3 mb-6`}>
                                          {isPrintable && (
                                            <div>
                                              <span className="block text-xs font-bold text-neutral-700 mb-1.5">
                                                {lang === "en" ? "Print Option" : "خيار الطباعة"}
                                              </span>
                                              <div className="grid grid-cols-2 gap-1.5 p-1 bg-neutral-100 rounded-xl">
                                                <button
                                                  type="button"
                                                  onClick={() => setPrintType("plain")}
                                                  className={`py-2 rounded-lg text-xs font-bold transition-colors ${printType === "plain"
                                                      ? "bg-primary-dark text-white shadow-xs"
                                                      : "text-neutral-600 hover:text-primary-dark"
                                                    }`}
                                                >
                                                  {lang === "en" ? "Plain Stock" : "سادة جاهز"}
                                                </button>
                                                <button
                                                  type="button"
                                                  onClick={() => setPrintType("custom_logo")}
                                                  className={`py-2 rounded-lg text-xs font-bold transition-colors ${printType === "custom_logo"
                                                      ? "bg-primary-accent text-white shadow-xs"
                                                      : "text-neutral-600 hover:text-primary-dark"
                                                    }`}
                                                >
                                                  {lang === "en" ? "Custom Logo" : "طباعة شعار"}
                                                </button>
                                              </div>
                                            </div>
                                          )}

                                          <div>
                                            <label htmlFor="product-qty" className="block text-xs font-bold text-neutral-700 mb-1.5">
                                              {lang === "en" ? "Estimated Qty (Cartons / Units)" : "الكمية المطلوبة (كرتون / وحدة)"}
                                            </label>
                                            <input
                                              id="product-qty"
                                              type="number"
                                              min={1}
                                              value={quantity}
                                              onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || 1))}
                                              className="w-full bg-white border border-neutral-300 rounded-xl px-4 py-2 text-sm font-bold text-primary-dark focus:outline-none focus:ring-2 focus:ring-primary-accent"
                                            />
                                          </div>
                                        </div>

                                          {/* Dual CTA Actions */}
                                          <div className="mt-auto pt-5 border-t border-neutral-100 grid grid-cols-1 sm:grid-cols-2 gap-3">
                                            <button
                                              type="button"
                                              onClick={handleAddToQuoteCart}
                                              className="flex items-center justify-center gap-2 bg-primary-dark hover:bg-primary-accent text-white py-3.5 px-4 rounded-xl text-sm md:text-base font-bold transition-colors w-full"
                                            >
                                              {justAdded ? <Check className="w-5 h-5" /> : <ShoppingBag className="w-5 h-5" />}
                                              {justAdded
                                                ? (lang === "en" ? "Added to Basket" : "تمت الإضافة للسلة")
                                                : (lang === "en" ? "Add to Quote Basket" : "أضف لسلة التسعيرة")}
                                            </button>
                                            <a
                                              href={buildWhatsAppLink()}
                                              target="_blank"
                                              rel="noopener noreferrer"
                                              className="flex items-center justify-center gap-2 bg-[#25D366] hover:bg-[#1EBE5D] text-white py-3.5 px-4 rounded-xl text-sm md:text-base font-bold transition-colors w-full"
                                            >
                                              <MessageCircle className="w-5 h-5" />
                                              {quoteText}
                                            </a>
                                          </div>
                                        </div>
        </div>

                                  {/* Related Products (UX + SEO Internal Linking) */}
                                  {relatedProducts.length > 0 && (
                                    <section className="mt-14">
                                      <div className="flex items-center justify-between mb-6">
                                        <h2 className="text-xl md:text-2xl font-bold text-primary-dark">
                                          {lang === "en" ? "Related Products" : "منتجات مشابهة من نفس القسم"}
                                        </h2>
                                        {categorySlug && (
                                          <a
                                            href={`${urlPrefix}/category/${categorySlug}/`}
                                            className="text-sm font-semibold text-primary-accent hover:underline"
                                          >
                                            {lang === "en" ? "View all in category" : "عرض كامل القسم"}
                                          </a>
                                        )}
                                      </div>
                                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                                        {relatedProducts.map((rel) => (
                                          <ProductCard key={rel.id} product={rel} lang={lang} />
                                        ))}
                                      </div>
                                    </section>
                                  )}

                                  {/* Branding & Printing Service Banner (only for printable products) */}
                                  {isPrintable && (
                                    <div className="mt-14 bg-white rounded-3xl overflow-hidden shadow-sm border border-neutral-100 flex flex-col md:flex-row items-stretch">
                                      <div className="w-full md:w-1/2 p-8 md:p-12 flex flex-col justify-center order-2 md:order-1">
                                        <span className="text-sm font-bold text-primary-accent mb-3 block">{brandingTitle}</span>
                                        <h2 className="text-2xl md:text-3xl font-bold text-primary-dark mb-4 leading-snug">
                                          {brandingSubtitle}
                                        </h2>
                                          <p className="text-neutral-600 mb-8 leading-relaxed">
                                            {brandingDesc}
                                          </p>
                                          <a
                                            href={buildWhatsAppLink()}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="inline-flex w-fit items-center justify-center gap-2 bg-primary-dark hover:bg-primary-accent text-white py-3 px-8 rounded-xl font-semibold transition-colors"
                                          >
                                            {brandingBtn}
                                          </a>
                                      </div>
                                      <div className="w-full md:w-1/2 order-1 md:order-2">
                                        <img
                                          src="/branding-mockup.jpg"
                                          alt={brandingTitle}
                                          loading="lazy"
                                          className="w-full h-full object-cover min-h-[280px]"
                                        />
                                      </div>
                                    </div>
                                  )}
                                  </div>

                                  {/* Sticky Mobile CTA Bar */}
                                  <div
                                    className="md:hidden fixed bottom-0 left-0 right-0 z-[990] bg-white/95 backdrop-blur-md border-t border-neutral-200 px-4 py-3 grid grid-cols-2 gap-2.5 shadow-lg"
                                    dir={lang === "en" ? "ltr" : "rtl"}
                                  >
                                    <button
                                      type="button"
                                      onClick={handleAddToQuoteCart}
                                      className="flex items-center justify-center gap-1.5 bg-primary-dark text-white py-2.5 px-3 rounded-xl text-xs font-bold"
                                    >
                                      <ShoppingBag className="w-4 h-4" />
                                      {lang === "en" ? "Add Quote" : "أضف للتسعيرة"}
                                    </button>
                                    <a
                                      href={buildWhatsAppLink()}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="flex items-center justify-center gap-1.5 bg-[#25D366] text-white py-2.5 px-3 rounded-xl text-xs font-bold"
                                    >
                                      <MessageCircle className="w-4 h-4" />
                                      {quoteText}
                                    </a>
                                  </div>

                                  {/* Native <dialog closedby="any"> Fullscreen Image Lightbox */}
                                  <dialog
                                    ref={lightboxRef}
                                    {...({ closedby: "any" } as Record<string, string>)}
                                    aria-label={baseName}
                                    className="ss-lightbox-dialog p-0 bg-transparent max-w-4xl w-[94vw] max-h-[90vh] overflow-visible border-0"
                                  >
                                    <div className="relative bg-white rounded-2xl overflow-hidden shadow-2xl">
                                      <button
                                        type="button"
                                        onClick={() => setLightboxOpen(false)}
                                        aria-label={lang === "en" ? "Close zoom" : "إغلاق التكبير"}
                                        className="absolute top-3 right-3 z-20 bg-primary-dark/80 hover:bg-primary-dark text-white p-2 rounded-full"
                                      >
                                        <X className="w-5 h-5" />
                                      </button>

                                      {displayImage && (
                                        <img
                                          src={displayImage}
                                          alt={baseName}
                                          className="w-full max-h-[82vh] object-contain bg-white"
                                        />
                                      )}

                                      {galleryImages.length > 1 && (
                                        <>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setActiveImageIndex((currentIdx - 1 + galleryImages.length) % galleryImages.length)
                                            }
                                            aria-label="Previous image"
                                            className="absolute left-3 top-1/2 -translate-y-1/2 bg-white/90 hover:bg-white text-primary-dark p-2.5 rounded-full shadow-md"
                                          >
                                            <ChevronLeft className="w-5 h-5" />
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => setActiveImageIndex((currentIdx + 1) % galleryImages.length)}
                                            aria-label="Next image"
                                            className="absolute right-3 top-1/2 -translate-y-1/2 bg-white/90 hover:bg-white text-primary-dark p-2.5 rounded-full shadow-md"
                                          >
                                            <ChevronRight className="w-5 h-5" />
                                          </button>
                                        </>
                                      )}
                                    </div>
                                  </dialog>
                                </div>
                                );
}
