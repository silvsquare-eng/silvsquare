import { useState } from "react";
import { ChevronRight, ChevronLeft, Plus, Check, MessageCircle } from "lucide-react";
import { SITE_CONFIG } from "@/config/site";
import { useRepNumber } from "@/hooks/useRepNumber";
import { SITE_URL } from "@/utils/seo";
import { addToQuoteCart } from "@/stores/quoteCart";
import { formatSAR } from "@/utils/pricing";

export type ProductOptions = Record<string, string[]>;

export interface CatalogProductSummary {
  id: string;
  name: string;
  name_en?: string;
  category: string;
  category_en?: string;
  categorySlug?: string;
  description: string;
  description_en?: string;
  main_image: string;
  additional_images: string[];
  dims?: string;
  packing?: string;
  price?: number;
  printable?: boolean;
  coupon_excluded?: boolean;
  coupon_codes?: string[];
  model_3d?: string;
}

export interface Product extends CatalogProductSummary {
  base_price: string;
  options: ProductOptions;
  options_en?: ProductOptions;
  option_images?: Record<string, string>;
  linked_options?: Record<string, string>;
  skus: string[];
}

interface ProductCardProps {
  product: CatalogProductSummary;
  lang?: "ar" | "en";
  eager?: boolean;
  deferRender?: boolean;
}

function isValidImageUrl(url?: string): url is string {
  if (!url) return false;
  const trimmed = url.trim();
  return trimmed.startsWith("http://") || trimmed.startsWith("https://") || trimmed.startsWith("/");
}

  export function ProductCard({
    product,
    lang = "ar",
    eager = false,
    deferRender = false,
  }: ProductCardProps) {
    const phoneNumber = useRepNumber();
    const [currentImageIndex, setCurrentImageIndex] = useState(0);
    const [justAdded, setJustAdded] = useState(false);

    const allImages = [product.main_image, ...(product.additional_images || [])].filter(isValidImageUrl);

    const nextImage = (e: React.MouseEvent) => {
      e.preventDefault();
      setCurrentImageIndex((prev) =>
        prev === allImages.length - 1 ? 0 : prev + 1,
      );
    };

    const prevImage = (e: React.MouseEvent) => {
      e.preventDefault();
      setCurrentImageIndex((prev) =>
        prev === 0 ? allImages.length - 1 : prev - 1,
      );
    };

    const name = lang === "en" && product.name_en ? product.name_en : product.name;
    const category = lang === "en" && product.category_en ? product.category_en : product.category;
    const description = lang === "en" && product.description_en ? product.description_en : product.description;
    const urlPrefix = lang === "en" ? "/en" : "";

    const buildWhatsAppLink = (item: CatalogProductSummary) => {
      const productUrl = `${SITE_URL}${urlPrefix}/catalog/${encodeURIComponent(item.id)}/`;

      const defaultMsg = lang === "en"
        ? "Hello, I would like to inquire about the following product:"
        : "مرحباً، أود الاستفسار عن المنتج التالي:";
      const whatsappMsg = lang === "en"
        ? (SITE_CONFIG.ui_en?.whatsapp_message || defaultMsg)
        : (SITE_CONFIG.ui?.whatsapp_message || defaultMsg);

      const message = encodeURIComponent(
        `${whatsappMsg}\n\n` +
        `📦 ${lang === "en" ? "Model:" : "الموديل:"} ${name}\n` +
        `🏷️ ${lang === "en" ? "Code:" : "الكود:"} ${item.id}\n` +
        `${lang === "en" ? "Product Link:" : "رابط المنتج:"}\n${productUrl}`,
      );
      return `https://wa.me/${phoneNumber}?text=${message}`;
    };

    const handleAddToCart = () => {
      addToQuoteCart({
        id: product.id,
        name,
        category,
        image: allImages[0],
        quantity: 1,
        printType: "plain",
        printable: product.printable === false ? false : undefined,
        unitPrice: typeof product.price === "number" && product.price > 0 ? product.price : undefined,
        couponExcluded: product.coupon_excluded ? true : undefined,
        couponCodes: product.coupon_codes,
        optionsSummary: [product.dims, product.packing].filter(Boolean).join(" • ") || undefined,
        lang,
      });
      setJustAdded(true);
      setTimeout(() => setJustAdded(false), 1600);
    };

    const quoteText = lang === "en" ? "WhatsApp" : "واتساب";
    const addBasketText = lang === "en" ? "Add Quote" : "للسلة";
    const addedText = lang === "en" ? "Added" : "أُضيف";
    const model3dText = lang === "en" ? "3D" : "3D";
    const noImageText = lang === "en" ? "No image" : "بدون صورة";

    return (
        <article
          className={`group bg-white rounded-2xl overflow-hidden shadow-sm hover:shadow-card-hover transition-all duration-300 border border-neutral-200/80 flex flex-col ${deferRender ? "product-card-deferred" : ""
            }`}
        >
          <a
            href={`${urlPrefix}/catalog/${encodeURIComponent(product.id)}/`}
            className="block relative aspect-square overflow-hidden bg-sand group/image"
          >
            {allImages.length > 0 ? (
              <img
                src={allImages[currentImageIndex] || allImages[0]}
                alt={name}
                loading={eager ? undefined : "lazy"}
                decoding="async"
                className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-neutral-400 text-sm">
                {noImageText}
              </div>
            )}

            {/* SKU Badge */}
            <span
              className={`absolute top-2.5 ${lang === "en" ? "right-2.5" : "left-2.5"} bg-primary-dark/75 backdrop-blur-sm text-white text-[10px] font-mono px-2 py-0.5 rounded-md`}
            >
              {product.id}
            </span>

            {allImages.length > 1 && (
          <>
                <button
                  type="button"
                  onClick={lang === 'en' ? nextImage : prevImage}
                  aria-label={lang === 'en' ? 'Next image' : 'الصورة السابقة'}
                  className="absolute top-1/2 right-2 -translate-y-1/2 bg-white/85 backdrop-blur text-primary-dark p-1.5 rounded-full shadow-sm opacity-0 group-hover/image:opacity-100 transition-opacity hover:bg-white"
                >
                  <ChevronRight className={`w-4 h-4 ${lang === 'en' ? 'rotate-180' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={lang === 'en' ? prevImage : nextImage}
                  aria-label={lang === 'en' ? 'Previous image' : 'الصورة التالية'}
                  className="absolute top-1/2 left-2 -translate-y-1/2 bg-white/85 backdrop-blur text-primary-dark p-1.5 rounded-full shadow-sm opacity-0 group-hover/image:opacity-100 transition-opacity hover:bg-white"
                >
                  <ChevronLeft className={`w-4 h-4 ${lang === 'en' ? 'rotate-180' : ''}`} />
                </button>
                  <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 flex gap-1 bg-black/25 backdrop-blur-sm px-2 py-1 rounded-full">
                    {allImages.map((_, i) => (
                      <div
                        key={i}
                        className={`w-1.5 h-1.5 rounded-full transition-colors ${i === currentImageIndex ? "bg-white" : "bg-white/50"}`}
                      />
                    ))}
                  </div>
                </>
        )}

                {product.model_3d && (
          <div className={`absolute top-2.5 ${lang === "en" ? "left-2.5" : "right-2.5"} bg-white/90 backdrop-blur text-primary-dark text-[11px] font-bold px-2 py-0.5 rounded-full shadow-sm`}>
            {model3dText}
          </div>
        )}
      </a>

      <div className="p-4 flex flex-col gap-2.5 flex-1">
        <div>
          {product.categorySlug ? (
            <a
              href={`${urlPrefix}/category/${product.categorySlug}/`}
              className="text-xs font-semibold text-primary-accent hover:underline mb-1 inline-block"
            >
              {category}
            </a>
          ) : (
            <span className="text-xs font-semibold text-primary-accent mb-1 block">
              {category}
            </span>
          )}
          <a href={`${urlPrefix}/catalog/${encodeURIComponent(product.id)}/`}>
            <h3 className="text-sm md:text-base font-bold text-primary-dark hover:text-primary-accent transition-colors line-clamp-2 leading-snug">
              {name}
            </h3>
          </a>
        </div>

        {(product.dims || product.packing) && (
          <div className="flex flex-wrap gap-1.5">
            {product.dims && (
              <span className="text-[11px] bg-sand text-warm-dark px-2 py-0.5 rounded-md font-medium">
                {product.dims}
              </span>
            )}
            {product.packing && (
              <span className="text-[11px] bg-neutral-100 text-neutral-600 px-2 py-0.5 rounded-md">
                {product.packing}
              </span>
            )}
          </div>
        )}

        <p className="text-xs text-muted-text line-clamp-2 leading-relaxed" dir={lang === 'en' ? 'ltr' : 'rtl'}>
          {description}
        </p>

        {typeof product.price === "number" && product.price > 0 && (
          <div className="flex items-baseline gap-1.5 pt-1">
            <span className="text-base font-extrabold text-primary-dark">
              {formatSAR(product.price, lang)}
            </span>
          </div>
        )}

        <div className="pt-3 mt-auto border-t border-sand grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleAddToCart}
            className={`inline-flex items-center justify-center gap-1 py-2 px-2 rounded-button text-xs font-bold transition-colors ${
              justAdded
                ? "bg-primary-dark text-white"
                : "bg-primary-accent/10 text-primary-accent hover:bg-primary-accent hover:text-white"
            }`}
          >
            {justAdded ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
            {justAdded ? addedText : addBasketText}
          </button>
          <a
            href={buildWhatsAppLink(product)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-1 bg-[#25D366] text-white py-2 px-2 rounded-button text-xs font-bold hover:bg-[#20bd5a] transition-colors whitespace-nowrap"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            {quoteText}
          </a>
        </div>
      </div>
    </article>
  );
}
