import { useMemo, useState, useCallback } from 'react';
import { ChevronRight, ChevronLeft, Search, X, SlidersHorizontal, ShoppingBag, Loader2 } from 'lucide-react';
import { ProductCard } from '@/components/ProductCard';
import type { CatalogProductSummary } from '@/components/ProductCard';
import { SITE_CONFIG } from '@/config/site';
import { useQuoteCart } from '@/stores/quoteCart';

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
  const { totalCount: cartCount, openQuoteDrawer } = useQuoteCart();
  const allLabel = lang === 'en' ? 'All' : 'الكل';

  const [allProducts, setAllProducts] = useState<CatalogProductSummary[]>(initialProducts);
  const [loadedFull, setLoadedFull] = useState<boolean>(!dataEndpoint || initialProducts.length >= totalProductCount);
  const [loadingFull, setLoadingFull] = useState<boolean>(false);

  const [selectedCategorySlug, setSelectedCategorySlug] = useState<string>(lockedCategorySlug || 'all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [onlyWithPacking, setOnlyWithPacking] = useState<boolean>(false);
  const [onlyMultiImage, setOnlyMultiImage] = useState<boolean>(false);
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

  const t = {
    all: allLabel,
    back: lang === 'en' ? 'Back to Home' : 'العودة للرئيسية',
    title:
      pageHeading ||
      (isCatalog2
        ? (lang === 'en' ? 'Second Catalog — Wholesale & Gifts' : 'الكتالوج الثاني — الجملة والتوزيعات')
        : (lang === 'en' ? 'Main Catalog — Restaurants & Cafes' : (SITE_CONFIG.ui?.products || 'الكتالوج الأساسي — المطاعم والكافيهات'))),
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
                secondCatTab: lang === 'en' ? 'Wholesale Catalog' : 'الكتالوج الثاني',
                  sortDefault: lang === 'en' ? 'Sort: Featured' : 'الترتيب: الافتراضي',
                    sortName: lang === 'en' ? 'Sort: Name (A-Z)' : 'الترتيب: أبجدي',
                      sortImages: lang === 'en' ? 'Sort: Most Variants' : 'الترتيب: الأكثر خيارات',
                        filterPacking: lang === 'en' ? 'Carton Packing Listed' : 'موضح شد الكرتون',
                          filterMulti: lang === 'en' ? 'Multiple Variants' : 'متعدد الموديلات',
                            quoteBasket: lang === 'en' ? 'Quote Basket' : 'سلة التسعيرة',
  };

const filteredProducts = useMemo(() => {
  const q = searchQuery.trim().toLowerCase();
    const list = allProducts.filter((p) => {
      if (selectedCategorySlug !== 'all' && p.categorySlug !== selectedCategorySlug) return false;
      if (onlyWithPacking && !p.packing) return false;
      if (onlyMultiImage && (!p.additional_images || p.additional_images.length === 0)) return false;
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
}, [allProducts, selectedCategorySlug, onlyWithPacking, onlyMultiImage, searchQuery, sortBy, lang]);

const effectiveTotal =
  !loadedFull && selectedCategorySlug === 'all' && !searchQuery.trim() && !onlyWithPacking && !onlyMultiImage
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
    setOnlyWithPacking(false);
    setOnlyMultiImage(false);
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

                  {!lockedCategorySlug && (
            <div className="inline-flex rounded-xl bg-white border border-neutral-200 p-1 shadow-xs">
              <a
                href={`${urlPrefix}/catalog/`}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  !isCatalog2 ? 'bg-primary-dark text-white' : 'text-neutral-600 hover:text-primary-dark'
                }`}
              >
                {t.mainCatTab}
              </a>
              <a
                href={`${urlPrefix}/catalog2/`}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  isCatalog2 ? 'bg-primary-accent text-white' : 'text-neutral-600 hover:text-primary-dark'
                }`}
              >
                {t.secondCatTab}
              </a>
            </div>
          )}
              </div>

                  {/* Header */ }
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

                {/* Pro Filter & Search Toolbar */}
                <div className="bg-white border border-neutral-200 rounded-2xl p-4 mb-6 shadow-xs space-y-3">
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                    {/* Search */}
                    <div className="relative md:col-span-6">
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

                    {/* Quick Attribute Toggles */}
                    <div className="md:col-span-4 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          void ensureFullCatalogLoaded();
                          setOnlyWithPacking((v) => !v);
                          setVisibleCount(PAGE_SIZE);
                        }}
                        className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-colors ${onlyWithPacking
                            ? 'bg-primary-dark text-white border-primary-dark'
                            : 'bg-neutral-50 text-neutral-600 border-neutral-200 hover:border-primary-dark'
                          }`}
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                        {t.filterPacking}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void ensureFullCatalogLoaded();
                          setOnlyMultiImage((v) => !v);
                          setVisibleCount(PAGE_SIZE);
                        }}
                        className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-colors ${onlyMultiImage
                            ? 'bg-primary-dark text-white border-primary-dark'
                            : 'bg-neutral-50 text-neutral-600 border-neutral-200 hover:border-primary-dark'
                          }`}
                      >
                        {t.filterMulti}
                      </button>
                    </div>

                    {/* Sort */}
                    <div className="md:col-span-2">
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

                        { hasMore && remainingCount > 0 && (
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
