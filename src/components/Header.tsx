import { useState, useEffect } from 'react';
import { Menu, X, ShoppingBag } from 'lucide-react';
import { SITE_CONFIG, SECTION_IDS, isCatalog2VisibleInNav, getCatalog2Label } from '@/config/site';
import { useModal } from '@/hooks/useModal';
import { useQuoteCart } from '@/stores/quoteCart';
import { useLiveOverrides } from '@/stores/liveOverrides';

export function Header({ currentPath = '/', lang = 'ar' }: { currentPath?: string, lang?: 'ar' | 'en' }) {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeSection, setActiveSection] = useState('');
  const { openModal } = useModal();
  const { totalCount: cartCount, openQuoteDrawer, hydrateQuoteCart } = useQuoteCart();
  const liveOverrides = useLiveOverrides();
  const isHome = currentPath === '/' || currentPath === '/en' || currentPath === '/en/';

  useEffect(() => {
    hydrateQuoteCart();
  }, [hydrateQuoteCart]);

  const navLinks = lang === 'en' ? [
    { label: 'Services', target: SECTION_IDS.services },
    { label: 'Packages', target: SECTION_IDS.packages },
    { label: 'Process', target: SECTION_IDS.process },
    { label: 'FAQ', target: SECTION_IDS.faq },
  ] : [
    { label: 'الخدمات', target: SECTION_IDS.services },
    { label: 'الباقات', target: SECTION_IDS.packages },
    { label: 'طريقة العمل', target: SECTION_IDS.process },
    { label: 'الأسئلة', target: SECTION_IDS.faq },
  ];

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
  const homeText = lang === 'en' ? (SITE_CONFIG.ui_en?.home || 'Home') : (SITE_CONFIG.ui?.home || 'الرئيسية');
  const productsText = lang === 'en' ? (SITE_CONFIG.ui_en?.products || 'Products') : (SITE_CONFIG.ui?.products || 'المنتجات');
  const quoteText = lang === 'en' ? (SITE_CONFIG.ui_en?.request_quote || 'Request Quote') : (SITE_CONFIG.ui?.request_quote || 'اطلب تسعيرة');

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 60);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    const observers: IntersectionObserver[] = [];
    Object.values(SECTION_IDS).forEach((id) => {
      const el = document.getElementById(id);
      if (!el) return;
      const observer = new IntersectionObserver(
        ([entry]) => {
          if (entry.isIntersecting) setActiveSection(id);
        },
        { threshold: 0.3 }
      );
      observer.observe(el);
      observers.push(observer);
    });
    return () => observers.forEach((o) => o.disconnect());
  }, []);

  const scrollTo = (id: string) => {
    if (!isHome) {
      window.location.assign(`${urlPrefix || '/'}#${id}`);
      setMenuOpen(false);
      return;
    }
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
    setMenuOpen(false);
  };

  const toggleLanguage = () => {
    let newPath = currentPath;
    if (lang === 'ar') {
      newPath = `/en${currentPath === '/' ? '' : currentPath}`;
    } else {
      newPath = currentPath.replace(/^\/en/, '') || '/';
    }
    const search = typeof window !== 'undefined' ? window.location.search : '';
    window.location.assign(`${newPath}${search}`);
  };

  return (
    <>
      <header
        className={`fixed top-0 left-0 right-0 z-[1000] h-[72px] transition-all duration-300 ${scrolled ? 'shadow-header' : ''
          }`}
        style={{ backgroundColor: '#FFFFFF' }}
      >
        <div className="content-max-width h-full flex items-center justify-between px-5 md:px-10">
          {/* Logo */}
          <a href={urlPrefix || "/"} className="flex items-center gap-3">
            <img src="/logo.png" alt={SITE_CONFIG.brand.name} className="h-12 w-auto object-contain" />
          </a>

          {/* Desktop Nav - center */}
          <nav className="hidden md:flex items-center gap-8">
            {!isHome && (
              <a
                href={urlPrefix || "/"}
                className="text-sm font-medium transition-colors duration-300 pb-1 border-b-2 text-muted-text border-transparent hover:text-primary-dark"
              >
                {homeText}
              </a>
            )}

            {isHome && navLinks.map((link) => (
              <button
                key={link.target}
                onClick={() => scrollTo(link.target)}
                className={`text-sm font-medium transition-colors duration-300 pb-1 border-b-2 ${activeSection === link.target
                    ? 'text-primary-accent border-primary-accent'
                    : 'text-muted-text border-transparent hover:text-primary-dark'
                  }`}
              >
                {link.label}
              </button>
            ))}

            <a
              href={`${urlPrefix}/catalog/`}
              className={`text-sm font-medium transition-colors duration-300 pb-1 border-b-2 ${
                currentPath.startsWith(`${urlPrefix}/catalog`) && !currentPath.startsWith(`${urlPrefix}/catalog2`)
                  ? 'text-primary-accent border-primary-accent'
                  : 'text-muted-text border-transparent hover:text-primary-dark'
              }`}
            >
              {productsText}
            </a>

            {showCatalog2Nav && (
              <a
                href={`${urlPrefix}/catalog2/`}
                className={`text-sm font-medium transition-colors duration-300 pb-1 border-b-2 ${
                  currentPath.startsWith(`${urlPrefix}/catalog2`)
                    ? 'text-primary-accent border-primary-accent'
                    : 'text-muted-text border-transparent hover:text-primary-dark'
                }`}
              >
                {catalog2Label}
              </a>
            )}
          </nav>

          {/* Desktop CTA */}
          <div className="hidden md:flex items-center gap-2.5">
            <button
              type="button"
              onClick={openQuoteDrawer}
              aria-label={lang === 'en' ? 'Quote Basket' : 'سلة التسعيرة'}
              className="relative p-2.5 rounded-xl border border-neutral-200 text-primary-dark hover:border-primary-accent hover:text-primary-accent transition-colors"
            >
              <ShoppingBag className="w-5 h-5" />
              {cartCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1 rounded-full bg-primary-accent text-white text-[11px] font-bold flex items-center justify-center">
                  {cartCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={toggleLanguage}
              className="px-4 py-2 border border-warm-dark text-warm-dark rounded-pill text-sm font-medium transition-all duration-300 hover:bg-warm-dark hover:text-white"
            >
              {lang === 'ar' ? 'EN' : 'عربي'}
            </button>
            <button
              type="button"
              onClick={openModal}
              className="px-5 py-2.5 bg-primary-accent text-white rounded-button text-sm font-semibold transition-all duration-300 hover:bg-primary-accent-hover hover:shadow-button-hover"
            >
              {quoteText}
            </button>
          </div>

          {/* Mobile actions */}
          <div className="md:hidden flex items-center gap-2">
            <button
              type="button"
              onClick={openQuoteDrawer}
              aria-label={lang === 'en' ? 'Quote Basket' : 'سلة التسعيرة'}
              className="relative p-2 rounded-lg text-primary-dark"
            >
              <ShoppingBag className="w-6 h-6" />
              {cartCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-primary-accent text-white text-[10px] font-bold flex items-center justify-center">
                  {cartCount}
                </span>
              )}
            </button>
            <button
              type="button"
              className="p-2"
              onClick={() => setMenuOpen(true)}
              aria-label="Open menu"
            >
              <Menu className="w-6 h-6 text-primary-dark" />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile menu overlay */}
      {menuOpen && (
        <div className="fixed inset-0 z-[998] bg-sand flex flex-col items-center justify-center gap-8 md:hidden">
          <button
            type="button"
            className="absolute top-5 left-5 p-2"
            onClick={() => setMenuOpen(false)}
            aria-label="Close menu"
          >
            <X className="w-8 h-8 text-primary-dark" />
          </button>
          {/* Mobile Nav */}
          {!isHome && (
            <a
              href={urlPrefix || "/"}
              onClick={() => setMenuOpen(false)}
              className="text-h3 text-primary-dark hover:text-primary-accent transition-colors"
            >
              {homeText}
            </a>
          )}

          {isHome && navLinks.map((link) => (
            <button
              type="button"
              key={link.target}
              onClick={() => scrollTo(link.target)}
              className="text-h3 text-primary-dark hover:text-primary-accent transition-colors"
            >
              {link.label}
            </button>
          ))}

          <a
            href={`${urlPrefix}/catalog/`}
            onClick={() => setMenuOpen(false)}
            className="text-h3 text-primary-dark hover:text-primary-accent transition-colors"
          >
            {productsText}
          </a>

          {showCatalog2Nav && (
            <a
              href={`${urlPrefix}/catalog2/`}
              onClick={() => setMenuOpen(false)}
              className="text-h3 text-primary-dark hover:text-primary-accent transition-colors"
            >
              {catalog2Label}
            </a>
          )}

          <button
            type="button"
            onClick={toggleLanguage}
            className="text-h4 text-neutral-500 hover:text-primary-dark transition-colors mt-4"
          >
            {lang === 'ar' ? 'English Version' : 'النسخة العربية'}
          </button>

          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              openModal();
            }}
            className="btn-primary mt-2"
          >
            {quoteText}
          </button>
        </div>
      )}
    </>
  );
}
