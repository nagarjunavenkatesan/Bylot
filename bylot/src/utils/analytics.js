/**
 * Privacy-conscious Core Web Vitals & AI search referral observer.
 * Zero cookies, zero PII, zero network requests unless VITE_GA4_MEASUREMENT_ID is configured.
 */

const AI_REFERRER_PATTERNS = [
  { name: 'ChatGPT Search', match: /(^|\.)chatgpt\.com$|(^|\.)chat\.openai\.com$/i },
  { name: 'Perplexity', match: /(^|\.)perplexity\.ai$/i },
  { name: 'Google Gemini', match: /(^|\.)gemini\.google\.com$/i },
  { name: 'Microsoft Copilot', match: /(^|\.)copilot\.microsoft\.com$/i },
  { name: 'Claude', match: /(^|\.)claude\.ai$/i },
  { name: 'You.com', match: /(^|\.)you\.com$/i },
];

export function detectAiReferrer(referrerUrl = '') {
  if (!referrerUrl || typeof referrerUrl !== 'string') return null;
  try {
    const parsed = new URL(referrerUrl);
    const host = parsed.hostname.toLowerCase();
    const matched = AI_REFERRER_PATTERNS.find((entry) => entry.match.test(host));
    return matched ? { source: matched.name, host } : null;
  } catch {
    return null;
  }
}

export function initPrivacySafeAnalytics(measurementId = '') {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const gaId = typeof measurementId === 'string' ? measurementId.trim() : '';

  const aiRef = detectAiReferrer(document.referrer || '');
  if (gaId && /^G-[A-Z0-9]+$/i.test(gaId) && !window.__bylotGaLoaded) {
    window.__bylotGaLoaded = true;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function gtag() { window.dataLayer.push(arguments); };
    window.gtag('js', new Date());
    window.gtag('config', gaId, { anonymize_ip: true, allow_google_signals: false });
    if (aiRef) {
      window.gtag('event', 'ai_search_referral', { ai_source: aiRef.source, ai_host: aiRef.host });
    }
    const script = document.createElement('script');
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaId)}`;
    document.head.appendChild(script);
  }

  if (typeof PerformanceObserver !== 'undefined') {
    const reportVital = (name, value) => {
      if (typeof window.gtag === 'function' && gaId) {
        window.gtag('event', name, { value: Math.round(name === 'CLS' ? value * 1000 : value), non_interaction: true });
      }
    };
    try {
      const lcpObserver = new PerformanceObserver((list) => {
        const entries = list.getEntries();
        const last = entries[entries.length - 1];
        if (last) reportVital('LCP', last.startTime);
      });
      lcpObserver.observe({ type: 'largest-contentful-paint', buffered: true });
    } catch {
      // Unsupported browser metric
    }
    try {
      let clsScore = 0;
      const clsObserver = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (!entry.hadRecentInput) clsScore += entry.value;
        }
        reportVital('CLS', clsScore);
      });
      clsObserver.observe({ type: 'layout-shift', buffered: true });
    } catch {
      // Unsupported browser metric
    }
  }
}
