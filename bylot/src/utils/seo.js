/**
 * seo.js — Centralized SEO system, constants, and Schema.org generators for Bylot
 *
 * Usage:
 *   import { SITE, pageSEO, productSEO, categorySEO, locationSEO, sellerSEO, breadcrumbSEO, faqSEO, itemListSEO } from '../utils/seo';
 */

export const SITE = {
  name:          'Bylot',
  brandName:     'BYLOT',
  tagline:       'Tamil Nadu Hyperlocal Discount & Near-Expiry Marketplace',
  url:           (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SITE_URL) || 'https://bylot.in',
  description:   "BYLOT connects buyers and sellers through a location-based platform across Tamil Nadu. Discover discounted groceries, milk, eggs, bread, bakery, vegetables, and near-expiry essentials nearby.",
  twitterHandle: '',
  locale:        'en_IN',
  currency:      'INR',
  logoUrl:       '/bylot-logo.png',
  ogImage:       '/og-image.png',
  themeColor:    '#0F766E',
  email:         'nagarjunavenkatesan@gmail.com',
  founder:       'Nagarjuna B V',
};

/**
 * Build a canonical absolute URL.
 * Strips tracking parameters, query strings, and ensures https://bylot.in.
 * @param {string} path  e.g. '/browse' or '/category/dairy'
 */
export function canonical(path = '/') {
  let clean = String(path).split('?')[0].split('#')[0];
  if (!clean.startsWith('/')) clean = `/${clean}`;
  const domain = (SITE.url || 'https://bylot.in').replace(/^http:\/\//, 'https://').replace(/\/+$/, '');
  return `${domain}${clean}`;
}

/**
 * Helper to clean and format text for titles and meta descriptions.
 */
export function slugToTitle(slug = '') {
  return slug
    .split('-')
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

/**
 * Return a complete, standardized SEO configuration object.
 */
export function pageSEO({
  title,
  description,
  path = '/',
  image,
  type = 'website',
  noindex = false,
  robots = null,
  structuredData = null,
} = {}) {
  const fullTitle = title
    ? (/^bylot\b|\|\s*bylot\s*$/i.test(title) ? title : `${title} | ${SITE.name}`)
    : `${SITE.brandName} – ${SITE.tagline}`;

  const cleanDescription = description || SITE.description;
  const canonicalUrl = canonical(path);
  const ogImageUrl = image
    ? (image.startsWith('http') ? image : `${SITE.url}${image.startsWith('/') ? '' : '/'}${image}`)
    : `${SITE.url}${SITE.ogImage}`;

  const robotsDirective = robots || (noindex ? 'noindex, follow' : 'index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1');

  return {
    title: fullTitle,
    description: cleanDescription,
    canonical: canonicalUrl,
    image: ogImageUrl,
    type,
    noindex,
    robots: robotsDirective,
    structuredData,
  };
}

function formatIsoDate(rawDate, fallbackDays = 30) {
  if (rawDate) {
    const parsed = new Date(rawDate);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString().split('T')[0];
    }
  }
  const future = new Date(Date.now() + fallbackDays * 24 * 60 * 60 * 1000);
  return future.toISOString().split('T')[0];
}

/**
 * Build rich SEO configuration for a single product.
 */
export function productSEO(product) {
  if (!product) return pageSEO({ title: 'Product Details', path: '/browse' });

  const price = product.selling_price || product.price || 0;
  const mrp = product.mrp || 0;
  const savingsPercent = (mrp > price && mrp > 0)
    ? Math.round(((mrp - price) / mrp) * 100)
    : 0;

  const savingsText = savingsPercent > 0 ? ` (Flat ${savingsPercent}% OFF)` : '';
  const locationText = product.location ? ` in ${product.location}` : '';

  const title = `${product.name} – ₹${price}${savingsText}${locationText}`;
  const description = `Buy ${product.name} at ₹${price}${mrp ? ` (MRP ₹${mrp})` : ''}${locationText}. ${product.description ? product.description.slice(0, 140) : 'Fresh surplus and near-expiry deals verified on Bylot.'}`;
  const image = product.image_url || product.image || `${SITE.url}${SITE.ogImage}`;
  const path = `/product/${product.id}`;
  const rawExpiry = product.expiry_date || product.expiry;
  const parsedExpiry = rawExpiry ? new Date(rawExpiry) : null;
  const isExpired = Boolean(
    product.isExpired ||
    product.status === 'expired' ||
    product.status === 'deleted' ||
    product.status === 'inactive' ||
    (parsedExpiry && !Number.isNaN(parsedExpiry.getTime()) && parsedExpiry < new Date())
  );
  const isPublicStatus = !product.status || product.status === 'active' || product.status === 'available';
  const hasStock = product.stock_quantity === undefined || Number(product.stock_quantity) > 0;
  const isIndexable = isPublicStatus && !isExpired;

  const offer = {
    '@type': 'Offer',
    url: canonical(path),
    priceCurrency: 'INR',
    price: String(price),
    priceValidUntil: formatIsoDate(rawExpiry, 30),
    itemCondition: 'https://schema.org/NewCondition',
    availability: (!isExpired && isPublicStatus && hasStock)
      ? 'https://schema.org/InStock'
      : 'https://schema.org/OutOfStock',
    seller: {
      '@type': 'LocalBusiness',
      name: product.seller_name || 'Bylot Local Seller',
    },
  };

  const structuredData = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    description: product.description || description,
    image: Array.isArray(image) ? image : [image],
    sku: String(product.product_item_id || product.id),
    category: product.category_name || product.category || 'Groceries',
    offers: offer,
  };

  if (product.seller_name) {
    structuredData.brand = {
      '@type': 'Brand',
      name: product.seller_name,
    };
  }

  return pageSEO({
    title,
    description,
    path,
    image,
    type: 'product',
    noindex: !isIndexable,
    robots: isIndexable ? undefined : 'noindex, follow',
    structuredData,
  });
}

/**
 * Build rich SEO configuration for a Category page.
 */
export function categorySEO(categoryName, slug, count = 0) {
  const formattedTitle = `${categoryName} Deals & Near-Expiry Items | Save Up to 70%`;
  const description = `Find discounted ${categoryName.toLowerCase()}, surplus stock, and near-expiry essentials from local stores on Bylot.${count ? ` Explore ${count}+ items available now.` : ''}`;
  const path = `/category/${slug}`;
  const image = `${SITE.url}${SITE.ogImage}`;

  const breadcrumbs = breadcrumbSEO([
    { name: 'Home', path: '/' },
    { name: 'Categories', path: '/browse' },
    { name: categoryName, path },
  ]);

  return pageSEO({
    title: formattedTitle,
    description,
    path,
    image,
    structuredData: breadcrumbs,
  });
}

/**
 * Build rich SEO configuration for a Hyperlocal Location page.
 */
export function locationSEO(cityName, citySlug, categoryName = '') {
  const cleanCity = slugToTitle(cityName || citySlug);
  const cleanCat = categoryName ? slugToTitle(categoryName) : '';

  const path = categoryName ? `/location/${citySlug}/${categoryName.toLowerCase()}` : `/location/${citySlug}`;
  const title = cleanCat
    ? `Discounted ${cleanCat} in ${cleanCity} | Near-Expiry Store Deals`
    : `Discounted Groceries & Near-Expiry Stores in ${cleanCity} | Bylot`;

  const description = cleanCat
    ? `Shop discounted ${cleanCat.toLowerCase()} and surplus food items near you in ${cleanCity}. Save up to 70% off MRP from local sellers on BYLOT.`
    : `Discover local products, near-expiry food items, bakery, and everyday essentials at attractive discounts from nearby shops in ${cleanCity} on BYLOT.`;

  const breadcrumbItems = [
    { name: 'Home', path: '/' },
    { name: 'Locations', path: '/browse' },
    { name: cleanCity, path: `/location/${citySlug}` },
  ];
  if (cleanCat) {
    breadcrumbItems.push({ name: cleanCat, path });
  }

  const structuredData = [
    breadcrumbSEO(breadcrumbItems),
    {
      '@context': 'https://schema.org',
      '@type': 'LocalBusiness',
      name: `Bylot ${cleanCity} Hyperlocal Marketplace`,
      description: `Hyperlocal discount and near-expiry marketplace connecting local stores and consumers in ${cleanCity}.`,
      url: canonical(path),
      address: {
        '@type': 'PostalAddress',
        addressLocality: cleanCity,
        addressRegion: 'Tamil Nadu',
        addressCountry: 'IN',
      },
    }
  ];

  return pageSEO({
    title,
    description,
    path,
    structuredData,
  });
}

/**
 * Build rich SEO configuration for a Seller storefront.
 */
export function sellerSEO(seller) {
  if (!seller) return pageSEO({ title: 'Seller Profile', path: '/browse' });

  const name = seller.store_name || seller.name || 'Local Seller';
  const city = seller.city || seller.address || 'India';
  const title = `${name} – Store Deals & Near-Expiry Goods in ${city}`;
  const description = `Shop near-expiry products, fresh produce, and discounted groceries directly from ${name} in ${city} on Bylot.`;
  const path = `/seller/${seller.id}`;
  const image = seller.avatar_url || seller.image || `${SITE.url}${SITE.ogImage}`;

  const structuredData = [
    breadcrumbSEO([
      { name: 'Home', path: '/' },
      { name: 'Sellers', path: '/browse' },
      { name, path },
    ]),
    {
      '@context': 'https://schema.org',
      '@type': 'LocalBusiness',
      name,
      description: seller.description || description,
      image,
      url: canonical(path),
      address: {
        '@type': 'PostalAddress',
        addressLocality: city,
        addressRegion: 'Tamil Nadu',
        addressCountry: 'IN',
      },
    }
  ];

  return pageSEO({ title, description, path, image, structuredData });
}

export const TAMIL_NADU_CITIES = [
  { name: 'Chennai', slug: 'chennai', areaHint: 'T. Nagar, Anna Nagar, Velachery, Adyar & Tambaram neighborhood stores' },
  { name: 'Coimbatore', slug: 'coimbatore', areaHint: 'RS Puram, Gandhipuram, Peelamedu & Saravanampatti bakeries and marts' },
  { name: 'Madurai', slug: 'madurai', areaHint: 'Anna Nagar, KK Nagar, Simmakkal & Tirupparankundram local shops' },
  { name: 'Trichy', slug: 'trichy', areaHint: 'Thillai Nagar, Srirangam, Cantonment & K.K. Nagar grocery sellers' },
  { name: 'Salem', slug: 'salem', areaHint: 'Fairlands, Hasthampatti, Suramangalam & Ammapet daily essentials' },
  { name: 'Tirunelveli', slug: 'tirunelveli', areaHint: 'Palayamkottai, Junction & Vannarpettai local produce and dairy' },
  { name: 'Erode', slug: 'erode', areaHint: 'Perundurai Road, Brough Road & Sampath Nagar surplus groceries' },
  { name: 'Vellore', slug: 'vellore', areaHint: 'Katpadi, Gandhi Nagar, Sathuvachari & Bagayam food deals' },
  { name: 'Thanjavur', slug: 'thanjavur', areaHint: 'Medical College Road, Membalam & Srinivasapuram neighborhood deals' },
  { name: 'Thoothukudi', slug: 'thoothukudi', areaHint: 'Bryant Nagar, Millerpuram & Palayamkottai Road discount markets' },
];

export const CATEGORY_GUIDES = {
  'groceries': {
    summary: 'Save on packaged staples, cooking oils, grains, condiments, and household daily essentials listed directly by Tamil Nadu neighborhood kirana stores and supermarkets.',
    tip: 'Always check pack seals, MRP vs. selling price, and remaining best-before dates before pickup.',
  },
  'daily-essentials': {
    summary: 'Everyday kitchen staples, beverages, snacks, and household goods at 30%–70% off from local stores clearing excess shelf stock.',
    tip: 'Great for immediate home consumption or bulk pantry restocking at reduced retail cost.',
  },
  'near-expiry': {
    summary: 'Items approaching their best-before or use-by window that remain safe for timely consumption, priced steeply below MRP to prevent avoidable retail waste.',
    tip: 'Look at the colour-coded expiry card on each product to plan same-day or same-week use.',
  },
  'discount-products': {
    summary: 'Promotional surplus, seasonal overstock, and store-wide clearance deals across packaged foods, drinks, and everyday necessities.',
    tip: 'Use the Highest Discount sort filter to surface the largest verified percentage savings first.',
  },
  'dairy': {
    summary: 'Short-shelf-life milk, curd, paneer, butter, cheese, and yogurt released daily by local dairies and chill-chain shops in Tamil Nadu.',
    tip: 'Pick up refrigerated dairy items promptly and verify cold storage condition with the seller.',
  },
  'vegetables': {
    summary: 'Farm-fresh greens, tomatoes, onions, potatoes, and seasonal harvest surplus sold by neighborhood vendors and vegetable markets before end of day.',
    tip: 'Filter within 1–10 km GPS radius to find crisp evening vegetable clearances close to home.',
  },
  'fruits': {
    summary: 'Ripe mangoes, bananas, apples, citrus, and seasonal fruit boxes offered at clearance rates when ready to eat immediately.',
    tip: 'Ideal for fresh smoothies, desserts, and family fruit bowls at a fraction of market price.',
  },
  'bakery': {
    summary: 'Fresh artisan breads, buns, cakes, pastries, biscuits, and savoury bakes cleared daily by neighborhood bakeries to avoid overnight leftovers.',
    tip: 'Afternoon and evening visits often yield the widest selection of freshly discounted baked goods.',
  },
  'untouched-food': {
    summary: 'Hygienically prepared, unserved surplus meals and packaged catering portions shared safely while still fresh, reducing edible food waste across Tamil Nadu.',
    tip: 'Check exact listing timestamps and coordinate quick direct pickup with the listed verified host or store.',
  },
  'corporate-clearance': {
    summary: 'Bulk cartons, distributor overstock, and brand clearance lots listed directly by wholesalers and institutional suppliers.',
    tip: 'Ideal for community groups, hostels, small cafes, and families sharing multi-pack savings.',
  },
};

export const CORE_FAQS = [
  {
    question: 'What is Bylot and how does it work?',
    answer: 'Bylot (https://bylot.in) is a hyperlocal marketplace in Tamil Nadu connecting local grocery stores, bakeries, dairies, and farmers with nearby shoppers. Sellers list surplus, untouched food, and near-expiry products at 30% to 70% off MRP, and buyers discover deals within a 1–35 km GPS radius.'
  },
  {
    question: 'Are near-expiry products on Bylot safe to consume?',
    answer: 'Yes. Legitimate near-expiry items are still within their legal consumption window and are safe when used before the listed expiry date. Every Bylot card highlights the Item ID, formatted expiry date, and Fresh, Near Expiry, or Expired badge, plus a Report Fraud option if a listing ever looks inaccurate.'
  },
  {
    question: 'How much money can buyers save on Bylot?',
    answer: 'Shoppers typically save 30% to 70% below standard retail MRP across groceries, dairy, fresh fruits, vegetables, bakery surplus, untouched food, and corporate clearance stock.'
  },
  {
    question: 'Does Bylot charge delivery fees or online payment commissions?',
    answer: 'No. Bylot operates as a direct buyer-to-seller discovery platform without forcing an extra delivery surcharge or mandatory online checkout gateway. Buyers contact or visit the local seller directly to confirm availability and complete the purchase.'
  },
  {
    question: 'Where is Bylot service currently available?',
    answer: 'Bylot currently operates across Tamil Nadu, including Chennai, Coimbatore, Madurai, Trichy, Salem, Tirunelveli, Erode, Vellore, Thanjavur, and Thoothukudi, with GPS proximity filtering from 1 km up to 35 km.'
  },
  {
    question: 'What is the Untouched Food category on Bylot?',
    answer: 'Untouched Food features hygienically prepared, unserved surplus food and sealed meal packs offered while still fresh so good food reaches local people at unbeatable prices instead of going to waste.'
  },
  {
    question: 'How do local shops and sellers list items on Bylot?',
    answer: 'Local shopkeepers, bakeries, and distributors sign up via email or Google Sign-In, verify their seller profile with a phone number, and publish products on the Sell page with photos, MRP, discounted selling price, stock count, expiry date, and shop location.'
  },
  {
    question: 'What is the difference between Best Before and Expiry / Use-By dates?',
    answer: 'Use-By (Expiry) dates indicate food safety deadlines for perishables like dairy or baked items, while Best-Before dates refer to peak taste or texture in shelf-stable goods. Bylot displays explicit date labels so buyers can make informed choices.'
  },
  {
    question: 'Can I use the same Bylot account on mobile web and Android?',
    answer: 'Yes. Both the Bylot website (https://bylot.in) and the Bylot Android app share one unified account, authentication, seller inventory, and real-time product database.'
  },
  {
    question: 'How can I report an inaccurate listing, expired item, or bug?',
    answer: 'Click Report Fraud directly on any product card to flag a suspicious or expired item, submit suggestions quickly on the Feedback page (/feedback), or write to nagarjunavenkatesan@gmail.com.'
  },
  {
    question: 'Where can I find discounted groceries nearby?',
    answer: 'Open BYLOT (/browse) and tap Enable GPS or select a city in Tamil Nadu such as Chennai, Coimbatore, Madurai, Trichy, or Salem to find active grocery and daily-essential markdowns within 1 to 35 km.'
  },
  {
    question: 'Which shops sell discounted vegetables, milk, and bakery items on BYLOT?',
    answer: 'Independent neighborhood vegetable vendors, local dairies, kirana stores, supermarkets, and bakeries across Tamil Nadu list surplus vegetables, fresh dairy, eggs, and baked loaves at 30% to 70% off under /category/vegetables, /category/dairy, and /category/bakery.'
  },
  {
    question: 'How can I buy from BYLOT and pick up items directly?',
    answer: 'Choose any discounted item on BYLOT, check its Item ID, MRP savings, and best-before date, then open the seller storefront to coordinate direct shop pickup with zero extra delivery markup.'
  }
];

/**
 * Organization structured data (injected once globally).
 */
export const ORGANISATION_SD = {
  '@context': 'https://schema.org',
  '@type': 'Organization',
  '@id': `${SITE.url}/#organization`,
  name: SITE.brandName,
  alternateName: ['Bylot', 'Bylot Marketplace', 'Bylot India', 'Bylot Tamil Nadu'],
  url: SITE.url,
  logo: {
    '@type': 'ImageObject',
    url: `${SITE.url}${SITE.logoUrl}`,
  },
  description: SITE.description,
  email: SITE.email,
  founder: { '@type': 'Person', name: SITE.founder },
  areaServed: {
    '@type': 'State',
    name: 'Tamil Nadu',
    containsPlace: TAMIL_NADU_CITIES.map(city => ({
      '@type': 'City',
      name: city.name,
    })),
  },
  knowsAbout: [
    'Near-expiry grocery discounts',
    'Surplus food marketplace',
    'Food waste reduction in Tamil Nadu',
    'Untouched food redistribution',
    'Hyperlocal neighborhood shopping',
  ],
  contactPoint: {
    '@type': 'ContactPoint',
    contactType: 'customer support',
    email: SITE.email,
    areaServed: 'IN-TN',
    availableLanguage: ['English', 'Tamil'],
  },
  sameAs: [
    'https://github.com/nagarjunavenkatesan/Bylot'
  ],
};

/**
 * WebSite structured data with SearchAction.
 */
export const WEBSITE_SD = {
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  '@id': `${SITE.url}/#website`,
  name: SITE.brandName,
  alternateName: ['Bylot', 'Bylot Marketplace'],
  url: SITE.url,
  inLanguage: 'en-IN',
  publisher: { '@id': `${SITE.url}/#organization` },
  potentialAction: {
    '@type': 'SearchAction',
    target: {
      '@type': 'EntryPoint',
      urlTemplate: `${SITE.url}/browse?q={search_term_string}`,
    },
    'query-input': 'required name=search_term_string',
  },
};

/**
 * Generate BreadcrumbList structured data schema.
 */
export function breadcrumbSEO(items = []) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: canonical(item.path),
    })),
  };
}

/**
 * Generate FAQPage structured data schema.
 */
export function faqSEO(faqs = []) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map(faq => ({
      '@type': 'Question',
      name: faq.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: faq.answer,
      },
    })),
  };
}

/**
 * Generate ItemList structured data schema for product lists.
 */
export function itemListSEO(items = [], title = 'Featured Products') {
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: title,
    itemListElement: items.slice(0, 15).map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      url: canonical(`/product/${item.id}`),
      name: item.name,
    })),
  };
}
