import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  canonical,
  pageSEO,
  productSEO,
  categorySEO,
  locationSEO,
  breadcrumbSEO,
  faqSEO,
  itemListSEO,
  ORGANISATION_SD,
  WEBSITE_SD,
  TAMIL_NADU_CITIES,
  CATEGORY_GUIDES,
  CORE_FAQS,
} from './seo.js';
import { detectAiReferrer } from './analytics.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..', '..');

test('canonical strips query params, hashes, and enforces https://bylot.in', () => {
  assert.equal(canonical('/browse?q=milk&page=2#top'), 'https://bylot.in/browse');
  assert.equal(canonical('category/dairy'), 'https://bylot.in/category/dairy');
  assert.equal(canonical('/'), 'https://bylot.in/');
});

test('pageSEO builds indexable and noindex directives cleanly', () => {
  const pub = pageSEO({ title: 'Browse', path: '/browse' });
  assert.equal(pub.title, 'Browse | Bylot');
  assert.equal(pub.canonical, 'https://bylot.in/browse');
  assert.match(pub.robots, /index, follow/);

  const priv = pageSEO({ title: 'Sell', path: '/sell', noindex: true });
  assert.equal(priv.robots, 'noindex, follow');
});

test('productSEO emits Schema.org Product with ISO priceValidUntil and Tamil Nadu/INR defaults', () => {
  const seo = productSEO({
    id: 42,
    product_item_id: 'PRD-42',
    name: 'Fresh Curd 500g',
    selling_price: 25,
    mrp: 40,
    stock_quantity: 5,
    expiry_date: '2027-01-20T10:00:00.000Z',
    category_name: 'Dairy',
    seller_name: 'Madurai Dairy Hub',
    location: 'Madurai',
  });

  assert.equal(seo.type, 'product');
  assert.equal(seo.canonical, 'https://bylot.in/product/42');
  assert.equal(seo.structuredData['@type'], 'Product');
  assert.equal(seo.structuredData.category, 'Dairy');
  assert.equal(seo.structuredData.offers.priceCurrency, 'INR');
  assert.equal(seo.structuredData.offers.price, '25');
  assert.equal(seo.structuredData.offers.priceValidUntil, '2027-01-20');
  assert.equal(seo.structuredData.offers.availability, 'https://schema.org/InStock');
  assert.equal(seo.structuredData.offers.itemCondition, 'https://schema.org/NewCondition');
});

test('locationSEO, categorySEO, faqSEO, itemListSEO emit valid structured data', () => {
  const loc = locationSEO('Chennai', 'chennai');
  assert.equal(loc.canonical, 'https://bylot.in/location/chennai');
  assert.equal(loc.structuredData[1]['@type'], 'LocalBusiness');
  assert.equal(loc.structuredData[1].address.addressRegion, 'Tamil Nadu');

  const cat = categorySEO('Dairy', 'dairy', 12);
  assert.equal(cat.canonical, 'https://bylot.in/category/dairy');
  assert.equal(cat.structuredData['@type'], 'BreadcrumbList');

  const faq = faqSEO([{ question: 'Q?', answer: 'A.' }]);
  assert.equal(faq['@type'], 'FAQPage');

  const list = itemListSEO([{ id: 1, name: 'Milk' }]);
  assert.equal(list['@type'], 'ItemList');
  assert.equal(list.itemListElement[0].url, 'https://bylot.in/product/1');

  const bc = breadcrumbSEO([{ name: 'Home', path: '/' }]);
  assert.equal(bc.itemListElement[0].item, 'https://bylot.in/');

  assert.equal(ORGANISATION_SD.areaServed.name, 'Tamil Nadu');
  assert.equal(WEBSITE_SD.inLanguage, 'en-IN');
});

test('index.html and public/robots.txt include aligned SEO tags and sitemap directives', () => {
  const indexHtml = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
  assert.match(indexHtml, /data-seo-id="org"/);
  assert.match(indexHtml, /data-seo-id="website"/);
  assert.match(indexHtml, /hreflang="en-IN"/);
  assert.match(indexHtml, /geo\.region" content="IN-TN"/);

  const robotsTxt = fs.readFileSync(path.join(rootDir, 'public', 'robots.txt'), 'utf8');
  assert.match(robotsTxt, /Sitemap:\s*https:\/\/bylot\.in\/sitemap\.xml/);
  assert.match(robotsTxt, /Disallow:\s*\/admin/);
  assert.match(robotsTxt, /Allow:\s*\/uploads\//);
  assert.match(robotsTxt, /Allow:\s*\/llms\.txt/);
  assert.match(robotsTxt, /User-agent:\s*OAI-SearchBot/);

  const llmsTxt = fs.readFileSync(path.join(rootDir, 'public', 'llms.txt'), 'utf8');
  assert.match(llmsTxt, /https:\/\/bylot\.in/);
  assert.match(llmsTxt, /Tamil Nadu/);
});

test('AEO and GEO shared content lists Tamil Nadu cities, category guides, and FAQs', () => {
  assert.equal(TAMIL_NADU_CITIES.length, 10);
  assert.ok(CATEGORY_GUIDES['untouched-food']);
  assert.ok(CORE_FAQS.length >= 13);
  assert.ok(CORE_FAQS.some((f) => /discounted groceries nearby/i.test(f.question)));
  assert.ok(Array.isArray(ORGANISATION_SD.areaServed.containsPlace));
  assert.equal(ORGANISATION_SD.areaServed.containsPlace.length, 10);
});

test('productSEO marks expired products as noindex, follow and OutOfStock', () => {
  const yesterday = new Date(Date.now() - 86400000).toISOString().split('T')[0];
  const expiredSeo = productSEO({
    id: 99,
    name: 'Expired Curd',
    selling_price: 20,
    mrp: 40,
    stock_quantity: 3,
    expiry_date: yesterday,
    status: 'active',
  });
  assert.equal(expiredSeo.noindex, true);
  assert.equal(expiredSeo.robots, 'noindex, follow');
  assert.equal(expiredSeo.structuredData.offers.availability, 'https://schema.org/OutOfStock');
});

test('ORGANISATION_SD exposes verified BYLOT alternate names without unverified handles and detects AI referrers', () => {
  assert.equal(ORGANISATION_SD.name, 'BYLOT');
  assert.ok(ORGANISATION_SD.alternateName.includes('Bylot'));
  assert.ok(ORGANISATION_SD.alternateName.includes('Bylot Marketplace'));
  assert.ok(!JSON.stringify(ORGANISATION_SD).includes('twitter.com'));
  assert.equal(detectAiReferrer('https://chatgpt.com/c/abc')?.source, 'ChatGPT Search');
  assert.equal(detectAiReferrer('https://www.perplexity.ai/search/bylot')?.source, 'Perplexity');
  assert.equal(detectAiReferrer('https://www.google.com/'), null);
});
