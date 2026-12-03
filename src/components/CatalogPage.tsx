import { useMemo, useState, useCallback, useEffect } from 'react';
import { ChevronRight, ChevronLeft, Search, X, ShoppingBag, Loader2, Ticket } from 'lucide-react';
import { ProductCard } from '@/components/ProductCard';
import type { CatalogProductSummary } from '@/components/ProductCard';
import { SITE_CONFIG, isCatalog2VisibleInNav, getCatalog2Label } from '@/config/site';
import { useQuoteCart } from '@/stores/quoteCart';
import { useLiveOverrides } from '@/stores/liveOverrides';
import { getCanonicalCategory } from '@/data/categories';
import { describeCoupon } from '@/utils/pricing';

const PAGE_SIZE = 24;

export interface CategoryCountItem {
  slug: string;
  label: string;
  count: number;
}

type SortOption = 'default' | 'name_asc' | 'most_images';

export function CatalogPage({
  initialProducts,
  totalProductCount,
  categoryCounts,
  dataEndpoint,
  lang = 'ar',
  isCatalog2 = false,
  lockedCategorySlug,
  pageHeading,
  pageSubtitle,
}: {
  initialProducts: CatalogProductSummary[];
  totalProductCount: number;
  categoryCounts: CategoryCountItem[];
  dataEndpoint?: string;
  lang?: 'ar' | 'en';
  isCatalog2?: boolean;
  lockedCategorySlug?: string;
  pageHeading?: string;
  pageSubtitle?: string;
}) {
  const { totalCount: cartCount, openQuoteDrawer, appliedCoupon, removeAppliedCoupon, hydrateQuoteCart } = useQuoteCart();
  const liveOverrides = useLiveOverrides();

  useEffect(() => {
    hydrateQuoteCart();
  }, [hydrateQuoteCart]);
  const allLabel = lang === 'en' ? 'All' : 'الكل';

  const [allProducts, setAllProducts] = useState<CatalogProductSummary[]>(initialProducts);
  const [loadedFull, setLoadedFull] = useState<boolean>(!dataEndpoint || initialProducts.length >= totalProductCount);
  const [loadingFull, setLoadingFull] = useState<boolean>(false);

  const [selectedCategorySlug, setSelectedCategorySlug] = useState<string>(lockedCategorySlug || 'all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortBy, setSortBy] = useState<SortOption>('default');
  const [visibleCount, setVisibleCount] = useState<number>(PAGE_SIZE);

  const ensureFullCatalogLoaded = useCallback(async () => {
    if (loadedFull || loadingFull || !dataEndpoint) return;
    setLoadingFull(true);
    try {
      const res = await fetch(dataEndpoint);
      if (res.ok) {
        const json = await res.json();
        const list = lang === 'en' ? json.en : json.ar;
        if (Array.isArray(list)) {
          setAllProducts(list);
          setLoadedFull(true);
        }
      }
    } catch {
      // Keep initialProducts on offline error
    } finally {
      setLoadingFull(false);
    }
  }, [loadedFull, loadingFull, dataEndpoint, lang]);

  const urlPrefix = lang === 'en' ? '/en' : '';
  const liveShowCat2 = liveOverrides.settings['catalog.show_catalog2_nav'];
  const showCatalog2Nav =
    liveShowCat2 !== undefined
      ? ['true', '1', 'yes', 'on', 'نعم', 'تشغيل'].includes(liveShowCat2.trim().toLowerCase())
      : isCatalog2VisibleInNav();
  const catalog2Label =
    lang === 'en'
      ? (liveOverrides.settings['catalog.catalog2_label_en']?.trim() || getCatalog2Label('en'))
      : (liveOverrides.settings['catalog.catalog2_label_ar']?.trim() || getCatalog2Label('ar'));

  const t = {
    all: allLabel,
    back: lang === 'en' ? 'Back to Home' : 'العودة للرئيسية',
    title:
      pageHeading ||
      (isCatalog2
        ? catalog2Label
        : (lang === 'en' ? 'Products — Restaurants & Cafes' : (SITE_CONFIG.ui?.products || 'المنتجات — المطاعم والكافيهات'))),
    subtitle:
      pageSubtitle ||
      (lang === 'en'
        ? 'Browse our packaging lineup, add items to your quote basket, and request pricing directly on WhatsApp.'
        : (SITE_CONFIG.ui?.catalog_subtitle || 'تصفح المنتجات، أضف الأصناف لسلة التسعيرة، واطلب عرض سعر موحد عبر واتساب مباشرة.')),
    searchPlaceholder: lang === 'en'
      ? 'Search by product name, SKU, size (e.g. 20x20)...'
      : 'ابحث باسم المنتج، الكود (SKU)، أو المقاس (مثال: 20×20)...',
    loadMore: lang === 'en' ? 'Load More Products' : 'عرض المزيد من المنتجات',
    noResults: lang === 'en' ? 'No matching products found.' : 'لا توجد منتجات مطابقة للبحث أو الفلتر.',
    clearFilters: lang === 'en' ? 'Reset filters' : 'إعادة ضبط الفلاتر',
    mainCatTab: lang === 'en' ? 'Main Catalog' : 'الكتالوج الأساسي',
    secondCatTab: catalog2Label,
    sortDefault: lang === 'en' ? 'Sort: Featured' : 'الترتيب: الافتراضي',
    sortName: lang === 'en' ? 'Sort: Name (A-Z)' : 'الترتيب: أبجدي',
    sortImages: lang === 'en' ? 'Sort: Most Variants' : 'الترتيب: الأكثر خيارات',
    quoteBasket: lang === 'en' ? 'Quote Basket' : 'سلة التسعيرة',
  };

  const mergedProducts = useMemo(() => {
    if (liveOverrides.source !== 'd1') return allProducts;
    const map = liveOverrides.products;
    const currentCatalogNum = isCatalog2 ? 2 : 1;

    // 1. Filter out unpublished items and items moved OUT to the other catalog
    const baseList = allProducts
      .filter((p) => {
        const ov = map[p.id];
        if (!ov) return true;
        if (ov.h) return false;
        if (!lockedCategorySlug && ov.cg && ov.cg !== currentCatalogNum) return false;
        return true;
      })
      .map((p) => {
        const ov = map[p.id];
        if (!ov) return p;
        return {
          ...p,
          ...(ov.p !== undefined ? { price: ov.p ?? undefined } : {}),
          ...(ov.pr === false ? { printable: false } : {}),
          ...(ov.ex ? { coupon_excluded: true } : {}),
          ...(ov.img ? { main_image: ov.img } : {}),
          ...(ov.imgs ? { additional_images: ov.imgs } : {}),
        };
      });

    // 2. Include items moved INTO this catalog via /admin/ — always append at the END (not first!),
    //    then sort by explicit sort_order (so item #1 stays #1 and moved items sit at the end unless renumbered).
    let combined: (CatalogProductSummary & { _sortOrder: number; _origIdx: number })[] = baseList.map((p, idx) => {
      const ov = map[p.id];
      return {
        ...p,
        _sortOrder: typeof ov?.so === 'number' && ov.so > 0 ? ov.so : idx + 1,
        _origIdx: idx,
      };
    });

    if (!lockedCategorySlug && liveOverrides.moved.length > 0) {
      const existingIds = new Set(baseList.map((p) => p.id));
      const incoming: (CatalogProductSummary & { _sortOrder: number; _origIdx: number })[] = [];
      let fallbackTail = baseList.length + 1000;
      for (const m of liveOverrides.moved) {
        if (m.cg !== currentCatalogNum || existingIds.has(m.id)) continue;
        const canon = getCanonicalCategory(m.category);
        incoming.push({
          id: m.id,
          name: lang === 'en' && m.name_en ? m.name_en : m.name,
          category: lang === 'en' ? canon.en : canon.ar,
          categorySlug: canon.slug,
          description: lang === 'en' && m.description_en ? m.description_en : m.description,
          main_image: m.main_image,
          additional_images: m.additional_images || [],
          ...(m.price ? { price: m.price } : {}),
          ...(m.printable === false ? { printable: false } : {}),
          ...(m.coupon_excluded ? { coupon_excluded: true } : {}),
          _sortOrder: typeof m.sort_order === 'number' && m.sort_order > 0 ? m.sort_order : fallbackTail++,
          _origIdx: fallbackTail,
        });
      }
      if (incoming.length > 0) {
        combined = [...combined, ...incoming];
      }
    }

    combined.sort((a, b) => a._sortOrder - b._sortOrder || a._origIdx - b._origIdx);
    return combined;
  }, [allProducts, liveOverrides, isCatalog2, lockedCategorySlug, lang]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = mergedProducts.filter((p) => {
      if (selectedCategorySlug !== 'all' && p.categorySlug !== selectedCategorySlug) return false;
      if (!q) return true;
      const hay = `${p.id || ''} ${p.name || ''} ${p.category || ''} ${p.dims || ''} ${p.packing || ''} ${p.description || ''}`.toLowerCase();
      return hay.includes(q);
    });

    if (sortBy === 'name_asc') {
      return [...list].sort((a, b) => (a.name || '').localeCompare(b.name || '', lang === 'en' ? 'en' : 'ar'));
    }
    if (sortBy === 'most_images') {
      return [...list].sort((a, b) => (b.additional_images?.length || 0) - (a.additional_images?.length || 0));
    }
    return list;
  }, [mergedProducts, selectedCategorySlug, searchQuery, sortBy, lang]);

  const effectiveTotal =
    !loadedFull && selectedCategorySlug === 'all' && !searchQuery.trim()
      ? totalProductCount
      : filteredProducts.length;

  const visibleProducts = filteredProducts.slice(0, visibleCount);
  const hasMore = !loadedFull || visibleCount < filteredProducts.length;
  const remainingCount = Math.max(0, effectiveTotal - visibleProducts.length);

  const handleCategoryChange = (slug: string) => {
    void ensureFullCatalogLoaded();
    setSelectedCategorySlug(slug);
    setVisibleCount(PAGE_SIZE);
  };

  const handleSearchChange = (value: string) => {
    if (value.trim()) void ensureFullCatalogLoaded();
    setSearchQuery(value);
    setVisibleCount(PAGE_SIZE);
  };

  const handleLoadMore = async () => {
    if (!loadedFull) {
      await ensureFullCatalogLoaded();
    }
    setVisibleCount((prev) => prev + PAGE_SIZE);
  };

  const resetAllFilters = () => {
    if (!lockedCategorySlug) setSelectedCategorySlug('all');
    setSearchQuery('');
    setSortBy('default');
    setVisibleCount(PAGE_SIZE);
  };

  return (
    <div className="bg-neutral-50 min-h-screen pt-28 pb-20">
      <div className="content-max-width px-5 md:px-10" dir={lang === 'en' ? 'ltr' : 'rtl'}>

        {/* Top Navigation + Catalog Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <a href={lang === 'en' ? '/en/' : '/'} className="inline-flex items-center text-sm text-neutral-500 hover:text-primary-accent transition-colors">
            {lang === 'en' ? <ChevronLeft className="w-4 h-4 mr-1" /> : <ChevronRight className="w-4 h-4 ml-1" />}
            {t.back}
          </a>

          {!lockedCategorySlug && showCatalog2Nav && (
            <div className="inline-flex rounded-xl bg-white border border-neutral-200 p-1 shadow-xs">
              <a
                href={`${urlPrefix}/catalog/`}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${!isCatalog2 ? 'bg-primary-dark text-white' : 'text-neutral-600 hover:text-primary-dark'
                  }`}
              >
                {t.mainCatTab}
              </a>
              <a
                href={`${urlPrefix}/catalog2/`}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${isCatalog2 ? 'bg-primary-accent text-white' : 'text-neutral-600 hover:text-primary-dark'
                  }`}
              >
                {t.secondCatTab}
              </a>
            </div>
          )}
        </div>

        {/* Header */}
        < div className="mb-6 flex flex-col md:flex-row md:items-end md:justify-between gap-4">
          <div>
            <h1 className="text-3xl md:text-4xl font-bold text-primary-dark">{t.title}</h1>
            <p className="text-neutral-500 mt-2 max-w-2xl leading-relaxed">{t.subtitle}</p>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs md:text-sm text-neutral-500 font-medium">
              {lang === 'en'
                ? `Showing ${visibleProducts.length} of ${effectiveTotal} products`
                : `عرض ${visibleProducts.length} من ${effectiveTotal} منتج`}
            </span>
            <button
              type="button"
              onClick={openQuoteDrawer}
              className="inline-flex items-center gap-1.5 bg-primary-dark hover:bg-primary-accent text-white px-3.5 py-2 rounded-xl text-xs font-bold transition-colors"
            >
              <ShoppingBag className="w-4 h-4" />
              {t.quoteBasket}
              {cartCount > 0 && (
                <span className="bg-primary-accent text-white px-1.5 py-0.5 rounded-full text-[11px] leading-none">
                  {cartCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Active Coupon Banner (only shown when a valid coupon is applied) */}
        {appliedCoupon && (
          <div className="mb-5 rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-emerald-900 text-xs sm:text-sm font-bold">
              <Ticket className="w-4 h-4 text-emerald-700 flex-shrink-0" />
              <span>
                {lang === 'en'
                  ? `Coupon ${appliedCoupon.code} active — ${describeCoupon(appliedCoupon, 'en')}`
                  : `كوبون ${appliedCoupon.code} مفعّل — ${describeCoupon(appliedCoupon, 'ar')}`}
              </span>
              {appliedCoupon.label && (
                <span className="text-xs font-normal text-emerald-700">({appliedCoupon.label})</span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={openQuoteDrawer}
                className="text-xs font-bold text-emerald-800 hover:underline"
              >
                {lang === 'en' ? 'View Basket' : 'عرض السلة'}
              </button>
              <button
                type="button"
                onClick={removeAppliedCoupon}
                aria-label={lang === 'en' ? 'Remove coupon' : 'إزالة الكوبون'}
                className="p-1 text-emerald-700 hover:text-red-600 rounded-md"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Pro Filter & Search Toolbar */}
        <div className="bg-white border border-neutral-200 rounded-2xl p-4 mb-6 shadow-xs space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            {/* Search */}
            <div className="relative md:col-span-9">
              <Search
                className={`w-4 h-4 text-neutral-400 absolute top-1/2 -translate-y-1/2 pointer-events-none ${lang === 'en' ? 'left-3.5' : 'right-3.5'
                  }`}
              />
              <input
                type="search"
                value={searchQuery}
                onFocus={() => void ensureFullCatalogLoaded()}
                onChange={(e) => handleSearchChange(e.target.value)}
                placeholder={t.searchPlaceholder}
                className={`w-full bg-neutral-50 border border-neutral-200 rounded-xl py-2.5 text-sm focus:outline-none focus:bg-white focus:border-primary-accent focus:ring-2 focus:ring-primary-accent/15 ${lang === 'en' ? 'pl-10 pr-9 text-left' : 'pr-10 pl-9 text-right'
                  }`}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => handleSearchChange('')}
                  aria-label="Clear search"
                  className={`absolute top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700 p-1 ${lang === 'en' ? 'right-2.5' : 'left-2.5'
                    }`}
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Sort */}
            <div className="md:col-span-3">
              <select
                aria-label="Sort products"
                value={sortBy}
                onChange={(e) => {
                  void ensureFullCatalogLoaded();
                  setSortBy(e.target.value as SortOption);
                }}
                className="w-full bg-neutral-50 border border-neutral-200 rounded-xl px-3 py-2.5 text-xs font-semibold text-primary-dark focus:outline-none focus:border-primary-accent"
              >
                <option value="default">{t.sortDefault}</option>
                <option value="name_asc">{t.sortName}</option>
                <option value="most_images">{t.sortImages}</option>
              </select>
            </div>
          </div>

          {/* Category Filter Chips with Real Counts */}
          {!lockedCategorySlug && categoryCounts.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-2 border-t border-neutral-100">
              <button
                type="button"
                onClick={() => handleCategoryChange('all')}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors ${selectedCategorySlug === 'all'
                  ? 'bg-primary-accent text-white'
                  : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200'
                  }`}
              >
                {t.all} ({totalProductCount})
              </button>
              {categoryCounts.map((cat) => (
                <button
                  type="button"
                  key={cat.slug}
                  onClick={() => handleCategoryChange(cat.slug)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors ${selectedCategorySlug === cat.slug
                    ? 'bg-primary-accent text-white'
                    : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200'
                    }`}
                >
                  {cat.label} ({cat.count})
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Loading indicator when fetching full JSON */}
        {loadingFull && (
          <div className="flex items-center justify-center gap-2 py-4 text-sm text-primary-accent font-medium">
            <Loader2 className="w-4 h-4 animate-spin" />
            {lang === 'en' ? 'Loading full catalog...' : 'جاري تحميل كامل الكتالوج...'}
          </div>
        )}

        {/* Grid */}
        {visibleProducts.length === 0 ? (
          <div className="bg-white rounded-2xl border border-neutral-200 p-10 text-center text-neutral-500">
            <p className="mb-4">{t.noResults}</p>
            <button
              type="button"
              onClick={resetAllFilters}
              className="px-5 py-2.5 rounded-xl bg-primary-accent text-white text-sm font-semibold hover:bg-primary-accent-hover transition-colors"
            >
              {t.clearFilters}
            </button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
              {visibleProducts.map((product, index) => (
                <ProductCard
                  key={product.id || index}
                  product={product}
                  lang={lang}
                  eager={index < 4}
                  deferRender={index >= 8}
                />
              ))}
            </div>

            {hasMore && remainingCount > 0 && (
              <div className="mt-10 flex justify-center">
                <button
                  type="button"
                  onClick={() => void handleLoadMore()}
                  disabled={loadingFull}
                  className="inline-flex items-center gap-2 px-8 py-3.5 rounded-xl bg-primary-dark hover:bg-primary-accent text-white font-semibold text-sm transition-colors disabled:opacity-60"
                >
                  {loadingFull && <Loader2 className="w-4 h-4 animate-spin" />}
                  {t.loadMore} ({remainingCount})
                </button>
              </div>
            )}
          </>
        )}

        {/* SEO Crawl Links to Dedicated Category Pages */}
        {!lockedCategorySlug && categoryCounts.length > 0 && (
          <section className="mt-16 pt-8 border-t border-neutral-200">
            <h2 className="text-lg font-bold text-primary-dark mb-4">
              {lang === 'en' ? 'Browse Dedicated Category Pages' : 'تصفح صفحات الأقسام المتخصصة'}
            </h2>
            <div className="flex flex-wrap gap-2">
              {categoryCounts.map((cat) => (
                <a
                  key={cat.slug}
                  href={`${urlPrefix}/category/${cat.slug}/`}
                  className="px-3.5 py-2 rounded-xl bg-white border border-neutral-200 text-xs font-medium text-neutral-700 hover:border-primary-accent hover:text-primary-accent transition-colors"
                >
                  {cat.label} ({cat.count})
                </a>
              ))}
            </div>
          </section>
        )}

      </div>
    </div>
  );
}
