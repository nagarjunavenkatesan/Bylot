/**
 * useSEO.js — Custom React Hook for Imperative Head & Schema Management
 *
 * Dynamically updates document title, meta tags, Open Graph tags,
 * Twitter Cards, canonical & hreflang links, and JSON-LD structured data.
 */
import { useEffect } from 'react';
import { SITE, ORGANISATION_SD, WEBSITE_SD } from '../utils/seo';

function setMeta(name, content, attr = 'name') {
  if (!content) return;
  let el = document.head.querySelector(`meta[${attr}="${name}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, name);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function setLinkBySelector(selector, attrs) {
  let el = document.head.querySelector(selector);
  if (!el) {
    el = document.createElement('link');
    document.head.appendChild(el);
  }
  Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
}

function setJsonLd(id, data) {
  if (!data) {
    const stale = document.head.querySelector(`script[data-seo-id="${id}"]`);
    if (stale) stale.remove();
    return;
  }
  let el = document.head.querySelector(`script[data-seo-id="${id}"]`);
  if (!el) {
    el = document.createElement('script');
    el.setAttribute('type', 'application/ld+json');
    el.setAttribute('data-seo-id', id);
    document.head.appendChild(el);
  }
  el.textContent = JSON.stringify(data);
}

export function useSEO(seoConfig = {}) {
  const {
    title,
    description,
    canonical: canonicalUrl,
    image,
    type = 'website',
    noindex = false,
    robots,
    structuredData = null,
  } = seoConfig;

  useEffect(() => {
    if (title) {
      document.title = title;
    }

    setMeta('description', description);
    // Remove stale keywords meta tag if present
    const staleKeywords = document.head.querySelector('meta[name="keywords"]');
    if (staleKeywords) staleKeywords.remove();

    const robotsContent = robots || (noindex ? 'noindex, follow' : 'index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1');
    setMeta('robots', robotsContent);
    setMeta('googlebot', robotsContent);
    setMeta('author', SITE.founder);
    setMeta('theme-color', SITE.themeColor);
    setMeta('application-name', SITE.name);

    // Open Graph
    setMeta('og:site_name', SITE.name, 'property');
    setMeta('og:title', title, 'property');
    setMeta('og:description', description, 'property');
    setMeta('og:type', type, 'property');
    setMeta('og:url', canonicalUrl, 'property');
    setMeta('og:image', image, 'property');
    setMeta('og:image:width', '1200', 'property');
    setMeta('og:image:height', '630', 'property');
    setMeta('og:image:alt', title, 'property');
    setMeta('og:locale', SITE.locale, 'property');

    // Twitter Card
    setMeta('twitter:card', 'summary_large_image');
    if (SITE.twitterHandle) {
      setMeta('twitter:site', SITE.twitterHandle);
      setMeta('twitter:creator', SITE.twitterHandle);
    } else {
      document.head.querySelectorAll('meta[name="twitter:site"], meta[name="twitter:creator"]').forEach((el) => el.remove());
    }
    setMeta('twitter:title', title);
    setMeta('twitter:description', description);
    setMeta('twitter:image', image);
    setMeta('twitter:image:alt', title);

    // Canonical & Hreflang links
    if (canonicalUrl) {
      setLinkBySelector('link[rel="canonical"]', { rel: 'canonical', href: canonicalUrl });
      setLinkBySelector('link[rel="alternate"][hreflang="en-IN"]', {
        rel: 'alternate',
        hreflang: 'en-IN',
        href: canonicalUrl,
      });
      setLinkBySelector('link[rel="alternate"][hreflang="x-default"]', {
        rel: 'alternate',
        hreflang: 'x-default',
        href: canonicalUrl,
      });
    }

    // Global structured data (updates baseline script tags cleanly in place)
    setJsonLd('org', ORGANISATION_SD);
    setJsonLd('website', WEBSITE_SD);

    // Clear SSR-injected page JSON-LD and stale dynamic page-* schemas before setting fresh ones
    const ssrJsonLd = document.getElementById('ssr-jsonld');
    if (ssrJsonLd) ssrJsonLd.remove();
    const stalePage = document.head.querySelector('script[data-seo-id="page"]');
    if (stalePage) stalePage.remove();
    document.head.querySelectorAll('script[data-seo-id^="page-"]').forEach(el => el.remove());

    if (structuredData) {
      if (Array.isArray(structuredData)) {
        structuredData.forEach((sd, idx) => {
          if (sd) setJsonLd(`page-${idx}`, sd);
        });
      } else {
        setJsonLd('page', structuredData);
      }
    }
  }, [title, description, canonicalUrl, image, type, noindex, robots, structuredData]);
}

export default useSEO;
