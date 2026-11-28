import { useState, useEffect } from "react";
import { ChevronRight, MessageCircle, Box } from "lucide-react";
import type { Product } from "@/components/ProductCard";
import { SITE_CONFIG } from "@/config/site";
import { useRepNumber } from "@/hooks/useRepNumber";
import { SITE_URL } from "@/utils/seo";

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
}: {
  product: DetailedProduct;
  lang?: "ar" | "en";
  isCatalog2?: boolean;
}) {
  const optionsToUse = lang === "en" && product.options_en ? product.options_en : product.options;

  const [selectedOptions, setSelectedOptions] = useState<
    Record<string, string>
  >(() => {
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
  const phoneNumber = useRepNumber();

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

  // Lazy-load model-viewer script ONLY when a product actually has a 3D model and the user activates 3D view
  useEffect(() => {
    if (!show3D || !product.model_3d || typeof window === "undefined") return;
    if (customElements.get("model-viewer")) return;
    const existing = document.querySelector<HTMLScriptElement>('script[data-model-viewer]');
    if (existing) return;
    const script = document.createElement("script");
    script.type = "module";
    script.src = "https://ajax.googleapis.com/ajax/libs/model-viewer/4.0.0/model-viewer.min.js";
    script.dataset.modelViewer = "true";
    document.head.appendChild(script);
  }, [show3D, product.model_3d]);

  const loadingText = lang === "en" ? "Loading product..." : "جاري تحميل المنتج...";

  if (!product) {
    return <div className="pt-32 text-center h-screen">{loadingText}</div>;
  }

  const baseName = lang === "en" && product.name_en ? product.name_en : product.name;
  const baseCategory = lang === "en" && product.category_en ? product.category_en : product.category;
  const baseDescription = lang === "en" && product.description_en ? product.description_en : product.description;

  let dynamicName = baseName;
  let dynamicSku = product.id;

  if (selectedOptions) {
    const optionsString = Object.values(selectedOptions)
      .filter(Boolean)
      .join(" - ");
    if (optionsString) {
      dynamicName = `${baseName} - ${optionsString}`;
      dynamicSku = `${product.id}-${Object.values(selectedOptions)
        .filter(Boolean)
        .map((v) => v.replace(/\s+/g, ""))
        .join("-")}`;
    }
  }

  const urlPrefix = lang === "en" ? "/en" : "";
  const validAdditionalImages = (product.additional_images || []).filter(isValidImageUrl);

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
    const validMain = isValidImageUrl(product.main_image) ? product.main_image : validAdditionalImages[0];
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

  const buildWhatsAppLink = () => {
    const productUrl = `${SITE_URL}${urlPrefix}/catalog/${encodeURIComponent(product.id)}`;
    const imageUrl = getColorImage();

    const greeting = lang === "en"
      ? "Hello, I would like to order:\n"
      : "السلام عليكم، أريد طلب:\n";
    const productLabel = lang === "en" ? "📦 Product:" : "📦 المنتج:";
    const skuLabel = lang === "en" ? "🏷️ SKU:" : "🏷️ رمز المنتج (SKU):";
    const imageLabel = lang === "en" ? "🖼️ Image:" : "🖼️ صورة المنتج:";
    const detailsLabel = lang === "en" ? "Details:" : "التفاصيل:";

    let msg = `${greeting}${productUrl}\n\n`;
    msg += `${productLabel} ${dynamicName}\n`;
    msg += `${skuLabel} ${dynamicSku}\n`;
    if (imageUrl) {
      msg += `${imageLabel} ${imageUrl}\n`;
    }
    if (Object.keys(selectedOptions).length > 0) {
      msg += `\n${detailsLabel}\n`;
      Object.entries(selectedOptions).forEach(([key, value]) => {
        msg += `- ${key}: ${value}\n`;
      });
    }
    const encodedMsg = encodeURIComponent(msg);
    return `https://wa.me/${phoneNumber}?text=${encodedMsg}`;
  };

  const getMarketingDescription = () => {
    return lang === "en"
      ? "Specially designed to meet the needs of restaurants and cafes. It professionally reflects your brand identity and features high quality that withstands intensive use, ensuring an excellent serving experience for your customers and raising their satisfaction level."
      : "مصمم خصيصاً لتلبية احتياجات المطاعم والكافيهات. يعكس هوية علامتك التجارية بشكل احترافي، ويتميز بجودة عالية تتحمل الاستخدام المكثف، مما يضمن تجربة تقديم ممتازة لعملائك ويرفع من مستوى رضاهم.";
  };

  const displayImage =
    activeImageIndex !== null && validAdditionalImages.length > activeImageIndex
      ? validAdditionalImages[activeImageIndex]
      : getColorImage();

  const backCatalogHref = `${urlPrefix}${isCatalog2 ? "/catalog2" : "/catalog"}`;
  const backToCatalogText = lang === "en"
    ? (isCatalog2 ? "Back to Second Catalog" : (SITE_CONFIG.ui_en?.view_catalog || "Back to Catalog"))
    : (isCatalog2 ? "العودة للكتالوج الثاني" : (SITE_CONFIG.ui?.view_catalog || "العودة للكتالوج"));

  const noImageText = lang === "en" ? "No image available" : "لا توجد صورة";
  const view3DText = lang === "en" ? "View 3D" : "عرض 3D";
  const viewImagesText = lang === "en" ? "View Images" : "عرض الصور";
  const forRestaurantsText = lang === "en" ? "🌟 For Restaurants & Cafes" : "🌟 لأصحاب المطاعم والكافيهات";
  const quoteText = lang === "en"
    ? (SITE_CONFIG.ui_en?.request_product_quote || "Request Quote")
    : (SITE_CONFIG.ui?.request_product_quote || "طلب تسعيرة");

  const brandingTitle = lang === "en" ? "Printing & Branding Services" : "خدمات الطباعة والهوية البصرية";
  const brandingSubtitle = lang === "en" ? "Let your packaging tell your brand story" : "اجعل تغليفك يحكي قصة علامتك التجارية";
  const brandingDesc = lang === "en"
    ? "Whether you need your logo printed in a simple, elegant single color, or want to implement a complete, consistent visual identity across all products (cups, bags, and boxes)... our team is ready to turn your vision into a professional reality that reflects the quality of your business and leaves an unforgettable impression on your customers."
    : "سواءً كنت تحتاج إلى طباعة شعارك بلون واحد بسيط وأنيق، أو ترغب في تنفيذ هوية بصرية كاملة متناسقة على جميع المنتجات (الأكواب، الأكياس، والبوكسات).. فريقنا مستعد لتحويل رؤيتك إلى واقع احترافي يعكس جودة مشروعك ويترك انطباعاً لا يُنسى لدى عملائك.";
  const brandingBtn = lang === "en" ? "Inquire about printing & customization" : "استفسر عن الطباعة والتخصيص";

  const mainThumb = getColorImage();

  return (
    <div className="bg-neutral-50 min-h-screen pt-28 pb-20">
      <div className="content-max-width px-5 md:px-10">
        <a
          href={backCatalogHref}
          className="inline-flex items-center text-sm text-neutral-500 hover:text-primary-accent transition-colors mb-8"
        >
          <ChevronRight className={`w-4 h-4 ${lang === 'en' ? 'mr-1 rotate-180' : 'ml-1'}`} />
          {backToCatalogText}
        </a>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-10 bg-white rounded-3xl p-6 shadow-sm border border-neutral-100">
          {/* Gallery */}
          <div className="space-y-4">
            <div className="aspect-square bg-neutral-100 rounded-2xl overflow-hidden relative">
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
                <img
                  src={displayImage}
                  alt={baseName}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-neutral-400">
                  {noImageText}
                </div>
              )}

              {/* 3D Toggle Button */}
              {product.model_3d && (
                <button
                  type="button"
                  onClick={() => setShow3D(!show3D)}
                  className={`absolute top-4 ${lang === "en" ? "left-4" : "right-4"} bg-white/90 backdrop-blur-sm p-3 rounded-xl shadow-sm hover:bg-white transition-colors z-10 flex items-center gap-2`}
                >
                  <Box className="w-5 h-5 text-primary-accent" />
                  <span className="text-sm font-semibold text-primary-dark">
                    {show3D ? viewImagesText : view3DText}
                  </span>
                </button>
              )}
            </div>

            {(mainThumb || validAdditionalImages.length > 0) && (
              <div className="grid grid-cols-5 gap-3">
                {mainThumb && (
                  <button
                    type="button"
                    className={`aspect-square rounded-xl overflow-hidden cursor-pointer border-2 transition-colors ${!show3D && activeImageIndex === null ? "border-primary-accent" : "border-transparent"}`}
                    onClick={() => {
                      setActiveImageIndex(null);
                      setShow3D(false);
                    }}
                  >
                    <img
                      src={mainThumb}
                      alt={baseName}
                      className="w-full h-full object-cover"
                    />
                  </button>
                )}

                {validAdditionalImages.map((img, i) => (
                  <button
                    type="button"
                    key={i}
                    className={`aspect-square rounded-xl overflow-hidden cursor-pointer border-2 transition-colors ${!show3D && activeImageIndex === i ? "border-primary-accent" : "border-transparent"}`}
                    onClick={() => {
                      setActiveImageIndex(i);
                      setShow3D(false);
                    }}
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
            )}
          </div>

          {/* Info */}
          <div className="flex flex-col">
            <span className="text-sm font-medium text-primary-accent mb-2">
              {baseCategory}
            </span>
            <h1 className="text-3xl font-bold text-primary-dark mb-2">
              {dynamicName}
            </h1>
            <div className="flex items-center gap-2 mb-4">
              <span className="text-xs font-mono bg-neutral-100 text-neutral-500 px-2 py-1 rounded">
                SKU: {dynamicSku}
              </span>
            </div>

            <p className="text-neutral-600 mb-6 leading-relaxed" dir={lang === 'en' ? 'ltr' : 'rtl'}>
              {baseDescription}
            </p>

            <div className="bg-primary-accent/10 p-5 rounded-2xl mb-8 border border-primary-accent/20">
              <h3 className="font-semibold text-primary-dark mb-2 text-sm flex items-center gap-2">
                {forRestaurantsText}
              </h3>
              <p className="text-sm text-neutral-700 leading-relaxed" dir={lang === 'en' ? 'ltr' : 'rtl'}>
                {getMarketingDescription()}
              </p>
            </div>

            {/* Options */}
            <div className="space-y-4 mb-10">
              {optionsToUse &&
                Object.entries(optionsToUse).map(([key, values]) => {
                  if (!values || values.length === 0) return null;
                  return (
                    <div key={key}>
                      <label className="block text-sm font-medium text-neutral-700 mb-2">
                        {key}:
                      </label>
                      <select
                        className={`w-full bg-white border border-neutral-300 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary-accent ${lang === 'en' ? 'text-left' : 'text-right'}`}
                        value={selectedOptions[key] || ""}
                        onChange={(e) =>
                          handleOptionChange(key, e.target.value)
                        }
                      >
                        {values.map((v) => (
                          <option key={v} value={v}>
                            {v}
                          </option>
                        ))}
                      </select>
                    </div>
                  );
                })}
            </div>

            {/* Contact Action */}
            <div className="mt-auto pt-6 border-t border-neutral-100">
              <a
                href={buildWhatsAppLink()}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-2 bg-[#25D366] hover:bg-[#1EBE5D] text-white py-3 px-4 rounded-xl text-lg font-bold transition-colors w-full"
              >
                <MessageCircle className="w-5 h-5" />{" "}
                {quoteText}
              </a>
            </div>
          </div>
        </div>

        {/* Branding & Printing Service Banner */}
        <div className="mt-16 bg-white rounded-3xl overflow-hidden shadow-sm border border-neutral-100 flex flex-col md:flex-row items-stretch">
          <div className="w-full md:w-1/2 p-8 md:p-12 flex flex-col justify-center order-2 md:order-1">
            <span className="text-sm font-bold text-primary-accent mb-3 block">{brandingTitle}</span>
            <h2 className="text-2xl md:text-3xl font-bold text-primary-dark mb-4 leading-snug">
              {brandingSubtitle}
            </h2>
            <p className="text-neutral-600 mb-8 leading-relaxed" dir={lang === 'en' ? 'ltr' : 'rtl'}>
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
              className="w-full h-full object-cover min-h-[300px]"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
