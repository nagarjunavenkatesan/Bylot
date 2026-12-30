# BYLOT — ASO, SMO, Video SEO & Search Monitoring Guide

## 1. Android App Store Optimization (ASO) — Google Play (`com.bylot.android`)
- **Package / Namespace (from `android-retrofit-example/app/build.gradle.kts`):** `com.bylot.android` (`minSdk 24`, `targetSdk 35`)
- **Play Store Title (max 30 chars):** `BYLOT: Nearby Discount Deals`
- **Short Description (max 80 chars):** `Save up to 70% on near-expiry groceries, dairy, bakery & surplus food in TN.`
- **Category:** Shopping
- **Full Description Keywords:** near-expiry groceries, discounted milk, bakery surplus, fresh vegetables, hyperlocal shopping, Tamil Nadu, Chennai, Coimbatore, Madurai, Trichy, food waste reduction, direct store pickup.
- **Icon & Graphic Specs:** App icon `512x512` PNG (use `bylot/public/icon-512x512.png`), Feature graphic `1024x500`, 4–8 phone screenshots (`1080x1920`) showcasing nearby deals, discount badges, Item ID verification, and direct seller coordination.

### Website-to-Android Deep Links (`assetlinks.json` + Manifest)
For the next native Android release workstream, add `<intent-filter android:autoVerify="true">` inside `MainActivity` in `AndroidManifest.xml` for hosts `bylot.in` and `www.bylot.in` (`/product/`, `/category/`, `/location/`, `/browse`), and serve `public/.well-known/assetlinks.json` containing the release signing key SHA-256 fingerprint.

---

## 2. Social Media Optimization (SMO)
Share only authorized BYLOT channels and public deal/guide URLs:
- **Open Graph Preview:** Automatically uses `og:title`, `og:description`, and `https://bylot.in/og-image.png` (`1200x630`), or the product photo on `/product/:id`.
- **Content Pillars:** Daily grocery markdown spotlights (with Item ID & discount %), local Tamil Nadu merchant stories, evening bakery/produce waste-saving tips, and buyer how-to walkthroughs. Do not auto-post without explicit admin review.

---

## 3. Video SEO Readiness Blueprint
No video assets currently exist in the repository (`VideoObject` schema is intentionally omitted until real videos are uploaded). When launching explainer videos (*"How BYLOT Works"*, *"How Local Sellers List Surplus Stock"*):
1. Host MP4/WebM on `/videos/` or official YouTube channel and embed on `/about` / `/faq`.
2. Provide `<track kind="captions">` WebVTT subtitles and full text transcripts below the player.
3. Attach Schema.org `VideoObject` (`name`, `description`, `thumbnailUrl`, `uploadDate`, `duration`, `contentUrl`) and create `/sitemap-videos.xml`.

---

## 4. Google Search Console, Bing Webmaster Tools & GA4
1. **Google Search Console (`https://search.google.com/search-console`):**
   - Add domain property `bylot.in` (verify via cPanel DNS TXT record).
   - Submit `https://bylot.in/sitemap.xml` and inspect `/`, `/browse`, `/about`, `/faq`, `/location/chennai`, `/category/dairy`.
   - Note: Google Business Profile should only be created if BYLOT operates an eligible, staffed physical office/storefront meeting Google's address guidelines.
2. **Bing Webmaster Tools (`https://www.bing.com/webmasters`):**
   - Import verified property from Google Search Console or verify via DNS TXT + submit `https://bylot.in/sitemap.xml`.
3. **Privacy-Conscious Analytics (`bylot/src/utils/analytics.js`):**
   - Optional Google Analytics 4 can be enabled later by setting `VITE_GA4_MEASUREMENT_ID=G-...` during frontend build (`anonymize_ip: true`, Google Signals disabled). When unset, zero analytics requests or cookies are sent.
