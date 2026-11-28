import { useMemo, useState } from 'react';
import { ChevronRight, ChevronLeft, Search, X } from 'lucide-react';
import { ProductCard } from '@/components/ProductCard';
import type { CatalogProductSummary } from '@/components/ProductCard';
import { SITE_CONFIG } from '@/config/site';

const PAGE_SIZE = 24;

export function CatalogPage({
  products,
  lang = 'ar',
  isCatalog2 = false,
}: {
  products: CatalogProductSummary[];
  lang?: 'ar' | 'en';
  isCatalog2?: boolean;
}) {
  const allLabel = lang === 'en' ? 'All' : 'الكل';
  const t = {
    all: allLabel,
    back: lang === 'en' ? 'Back to Home' : 'العودة للرئيسية',
    title: isCatalog2
      ? (lang === 'en' ? 'Second Catalog' : 'الكتالوج الثاني')
      : (lang === 'en' ? 'Products' : (SITE_CONFIG.ui?.products || 'المنتجات')),
    subtitle: lang === 'en'
      ? 'Browse our diverse product collection and request a quote directly'
      : (SITE_CONFIG.ui?.catalog_subtitle || 'تصفح مجموعة منتجاتنا المتنوعة واطلب تسعيرة مباشرة'),
    searchPlaceholder: lang === 'en'
      ? 'Search by product name, SKU, or category...'
      : 'ابحث باسم المنتج، الكود (SKU)، أو التصنيف...',
    loadMore: lang === 'en' ? 'Load More Products' : 'عرض المزيد من المنتجات',
    noResults: lang === 'en' ? 'No matching products found.' : 'لا توجد منتجات مطابقة لبحثك.',
    clearSearch: lang === 'en' ? 'Clear search' : 'مسح البحث',
  };

  const [selectedCategory, setSelectedCategory] = useState<string>(allLabel);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [visibleCount, setVisibleCount] = useState<number>(PAGE_SIZE);

  const categories = useMemo(
    () => [
      allLabel,
      ...Array.from(
        new Set(
          products
            .map((p) => (lang === 'en' ? (p.category_en || p.category) : p.category))
            .filter(Boolean)
        )
      ),
    ],
    [products, lang, allLabel]
  );

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      const cat = lang === 'en' ? (p.category_en || p.category) : p.category;
      if (selectedCategory !== allLabel && cat !== selectedCategory) return false;
      if (!q) return true;
      const hay = `${p.id || ''} ${p.name || ''} ${p.name_en || ''} ${cat || ''} ${p.description || ''} ${p.description_en || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [products, lang, selectedCategory, allLabel, searchQuery]);

  const visibleProducts = filteredProducts.slice(0, visibleCount);
  const hasMore = visibleCount < filteredProducts.length;

  const handleCategoryChange = (category: string) => {
    setSelectedCategory(category);
    setVisibleCount(PAGE_SIZE);
  };

  const handleSearchChange = (value: string) => {
    setSearchQuery(value);
    setVisibleCount(PAGE_SIZE);
  };

  return (
    <div className="bg-neutral-50 min-h-screen pt-28 pb-20">
      <div className="content-max-width px-5 md:px-10" dir={lang === 'en' ? 'ltr' : 'rtl'}>

        {/* Header */}
        <div className="mb-6">
          <a href={lang === 'en' ? '/en/' : '/'} className="inline-flex items-center text-sm text-neutral-500 hover:text-primary-accent transition-colors mb-4">
            {lang === 'en' ? <ChevronLeft className="w-4 h-4 mr-1" /> : <ChevronRight className="w-4 h-4 ml-1" />}
            {t.back}
          </a>
          <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
            <div>
              <h1 className="text-3xl md:text-4xl font-bold text-primary-dark">{t.title}</h1>
              <p className="text-neutral-500 mt-2">{t.subtitle}</p>
            </div>
            <p className="text-sm text-neutral-500 font-medium">
              {lang === 'en'
                ? `Showing ${visibleProducts.length} of ${filteredProducts.length} products`
                : `عرض ${visibleProducts.length} من ${filteredProducts.length} منتج`}
            </p>
          </div>
        </div>

        {/* Search Input */}
        <div className="relative max-w-xl mb-6">
          <Search
            className={`w-4 h-4 text-neutral-400 absolute top-1/2 -translate-y-1/2 pointer-events-none ${
              lang === 'en' ? 'left-4' : 'right-4'
            }`}
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => handleSearchChange(e.target.value)}
            placeholder={t.searchPlaceholder}
            className={`w-full bg-white border border-neutral-200 rounded-xl py-3 text-sm focus:outline-none focus:border-primary-accent focus:ring-2 focus:ring-primary-accent/15 ${
              lang === 'en' ? 'pl-11 pr-10 text-left' : 'pr-11 pl-10 text-right'
            }`}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => handleSearchChange('')}
              aria-label={t.clearSearch}
              className={`absolute top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700 p-1 ${
                lang === 'en' ? 'right-3' : 'left-3'
              }`}
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Category Filter */}
        <div className="flex flex-wrap gap-2 mb-8">
          {categories.map((category) => (
            <button
              type="button"
              key={category}
              onClick={() => handleCategoryChange(category)}
              className={`px-4 py-2 rounded-full text-sm font-medium transition-colors ${
                selectedCategory === category
                  ? 'bg-primary-accent text-white'
                  : 'bg-white text-neutral-600 border border-neutral-200 hover:border-primary-accent hover:text-primary-accent'
              }`}
            >
              {category}
            </button>
          ))}
        </div>

        {/* Grid */}
        {visibleProducts.length === 0 ? (
          <div className="bg-white rounded-2xl border border-neutral-200 p-10 text-center text-neutral-500">
            <p className="mb-4">{t.noResults}</p>
            {searchQuery && (
              <button
                type="button"
                onClick={() => handleSearchChange('')}
                className="px-5 py-2 rounded-xl bg-primary-accent text-white text-sm font-semibold hover:bg-primary-accent-hover transition-colors"
              >
                {t.clearSearch}
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
              {visibleProducts.map((product, index) => (
                <ProductCard key={product.id || index} product={product} lang={lang} />
              ))}
            </div>

            {hasMore && (
              <div className="mt-10 flex justify-center">
                <button
                  type="button"
                  onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                  className="px-8 py-3.5 rounded-xl bg-primary-dark hover:bg-primary-accent text-white font-semibold text-sm transition-colors"
                >
                  {t.loadMore} ({filteredProducts.length - visibleProducts.length})
                </button>
              </div>
            )}
          </>
        )}

      </div>
    </div>
  );
}
