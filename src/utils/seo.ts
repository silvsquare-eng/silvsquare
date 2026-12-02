export const SITE_URL = 'https://catalog.silvsquare.com';

interface SchemaProduct {
  id: string;
  name: string;
  name_en?: string;
}

export function buildCollectionSchema({
  name,
  description,
  url,
  lang,
  products,
  basePath,
}: {
  name: string;
  description: string;
  url: string;
  lang: 'ar' | 'en';
  products: SchemaProduct[];
  basePath: string;
}) {
  return {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name,
    description,
    url,
    inLanguage: lang === 'en' ? 'en-US' : 'ar-SA',
    isPartOf: {
      '@type': 'WebSite',
      name: lang === 'en' ? 'Silver Square Packaging' : 'المربع الفضي للتعبئة والتغليف',
      url: SITE_URL,
    },
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: products.length,
      itemListElement: products.slice(0, 24).map((product, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        url: `${SITE_URL}${basePath}/${encodeURIComponent(product.id)}/`,
        name: lang === 'en' ? product.name_en || product.name : product.name,
      })),
    },
  };
}

export function buildProductSchema({
  id,
  name,
  description,
  category,
  images,
  url,
  lang,
  dims,
  packing,
  price,
  printable = true,
}: {
  id: string;
  name: string;
  description: string;
  category: string;
  images: string[];
  url: string;
  lang: 'ar' | 'en';
  dims?: string;
  packing?: string;
  price?: number | null;
  printable?: boolean;
}) {
  const additionalProperty: Record<string, string>[] = [];
  if (dims) {
    additionalProperty.push({
      '@type': 'PropertyValue',
      name: lang === 'en' ? 'Dimensions' : 'المقاس',
      value: dims,
    });
  }
  if (packing) {
    additionalProperty.push({
      '@type': 'PropertyValue',
      name: lang === 'en' ? 'Pack Size' : 'الشدّة',
      value: packing,
    });
  }
  if (printable !== false) {
    additionalProperty.push({
      '@type': 'PropertyValue',
      name: lang === 'en' ? 'Custom Printing' : 'الطباعة الخاصة',
      value: lang === 'en' ? 'Available with brand logo' : 'متوفرة بطباعة شعارك',
    });
  }

  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name,
    description,
    sku: id,
    mpn: id,
    url,
    category,
    inLanguage: lang === 'en' ? 'en-US' : 'ar-SA',
    image: images.length > 0 ? images : [`${SITE_URL}/logo.jpg`],
    brand: {
      '@type': 'Brand',
      name: lang === 'en' ? 'Silver Square' : 'المربع الفضي | Silver Square',
    },
    manufacturer: {
      '@type': 'Organization',
      name: lang === 'en' ? 'Silver Square Packaging Factory' : 'مصنع المربع الفضي للتعبئة والتغليف',
      url: SITE_URL,
    },
    additionalProperty,
    offers: {
      '@type': 'Offer',
      url,
      ...(typeof price === 'number' && Number.isFinite(price) && price > 0
        ? { price: String(price), priceCurrency: 'SAR' }
        : {}),
      availability: 'https://schema.org/InStock',
      itemCondition: 'https://schema.org/NewCondition',
      businessFunction: 'http://purl.org/goodrelations/v1#Sell',
      eligibleCustomerType: 'http://purl.org/goodrelations/v1#Business',
      areaServed: {
        '@type': 'Country',
        name: 'Saudi Arabia',
      },
      seller: {
        '@type': 'Organization',
        name: lang === 'en' ? 'Silver Square Packaging' : 'المربع الفضي للتعبئة والتغليف',
      },
    },
  };
}

export function buildProductBreadcrumbSchema({
  lang,
  isCatalog2,
  productId,
  productName,
  categorySlug,
  categoryName,
}: {
  lang: 'ar' | 'en';
  isCatalog2: boolean;
  productId: string;
  productName: string;
  categorySlug?: string;
  categoryName?: string;
}) {
  const prefix = lang === 'en' ? '/en' : '';
  const homeLabel = lang === 'en' ? 'Home' : 'الرئيسية';
  const catalogLabel = lang === 'en'
    ?(isCatalog2 ? 'Wholesale Catalog' : 'Main Catalog')
    : (isCatalog2 ? 'الكتالوج الثاني' : 'الكتالوج الأساسي');
  const catalogPath = isCatalog2 ? `${prefix}/catalog2/` : `${prefix}/catalog/`;

  const items: Record<string, unknown>[] = [
    {
      '@type': 'ListItem',
      position: 1,
      name: homeLabel,
      item: `${SITE_URL}${prefix}/`,
    },
    {
      '@type': 'ListItem',
      position: 2,
      name: catalogLabel,
      item: `${SITE_URL}${catalogPath}`,
    },
  ];

  if (categorySlug && categoryName) {
    items.push({
      '@type': 'ListItem',
      position: 3,
      name: categoryName,
      item: `${SITE_URL}${prefix}/category/${categorySlug}/`,
    });
  }

  items.push({
    '@type': 'ListItem',
    position: items.length + 1,
    name: productName,
    item: `${SITE_URL}${prefix}/catalog/${encodeURIComponent(productId)}/`,
  });

  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items,
  };
}

export function buildCategoryBreadcrumbSchema({
  lang,
  categorySlug,
  categoryName,
}: {
  lang: 'ar' | 'en';
  categorySlug: string;
  categoryName: string;
}) {
  const prefix = lang === 'en' ? '/en' : '';
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      {
        '@type': 'ListItem',
        position: 1,
        name: lang === 'en' ? 'Home' : 'الرئيسية',
        item: `${SITE_URL}${prefix}/`,
      },
      {
        '@type': 'ListItem',
        position: 2,
        name: lang === 'en' ? 'Catalog' : 'الكتالوج',
        item: `${SITE_URL}${prefix}/catalog/`,
      },
      {
        '@type': 'ListItem',
        position: 3,
        name: categoryName,
        item: `${SITE_URL}${prefix}/category/${categorySlug}/`,
      },
    ],
  };
}

export function buildFaqSchema(faqs: { q: string; a: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((faq) => ({
      '@type': 'Question',
      name: faq.q,
      acceptedAnswer: {
        '@type': 'Answer',
        text: faq.a,
      },
    })),
  };
}

export function buildCitySolutionSchema({
  lang,
  slug,
  name,
  description,
  cityName,
}: {
  lang: 'ar' | 'en';
  slug: string;
  name: string;
  description: string;
  cityName: string;
}) {
  const prefix = lang === 'en' ? '/en' : '';
  const url = `${SITE_URL}${prefix}/solutions/${slug}/`;
  return [
    {
      '@context': 'https://schema.org',
      '@type': 'Service',
      name,
      description,
      url,
      serviceType: lang === 'en' ? 'Custom Restaurant & Cafe Packaging Supply' : 'تصميم وطباعة وتوريد تغليف المطاعم والكافيهات',
      areaServed: {
        '@type': 'City',
        name: cityName,
      },
      provider: {
        '@type': 'LocalBusiness',
        name: lang === 'en' ? 'Silver Square Packaging' : 'المربع الفضي للتعبئة والتغليف',
        url: SITE_URL,
      },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: lang === 'en' ? 'Home' : 'الرئيسية',
          item: `${SITE_URL}${prefix}/`,
        },
        {
          '@type': 'ListItem',
          position: 2,
          name: cityName,
          item: url,
        },
      ],
    },
  ];
}
