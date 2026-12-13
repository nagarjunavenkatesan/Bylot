# BYLOT — Final Master Audit, Integration & Release-Readiness Report

**Date:** 2026-12-14  
**Scope:** Complete Phases 1–12 across React Frontend (`bylot/`), Node.js/Express Backend (`backend/`), MySQL 8 Schema & Migrations (`backend/migrations/`), File/Report Storage, Android Reference Source (`android-retrofit-example/`), Docker/Nginx/Vercel Deployment Configuration.

---

## A. Executive Summary & Release Decision

**RELEASE READINESS DECISION: `READY FOR CONTROLLED STAGING / PRE-PRODUCTION DEPLOYMENT (WITH DOCUMENTED LIMITATIONS)`**

- **Web Application & Backend API:** Production-hardened across authentication (email/password, refresh rotation + reuse detection, Google Web + Android ID-token verification, mandatory admin TOTP 2FA), centralized React API client (`backendApi.js`), atomic orders, soft-delete audit/archives (AES-256-GCM encrypted ZIP reports), non-auto-approved seller workflow, reference-safe image + `_thumb.webp` cleanup, and zero active Telegram or payment gateway integrations.
- **Documented Blockers / Incomplete Items Preventing Full Unconditional Multi-Platform GA:**
  1. **Android Application (`android/` & `android-retrofit-example/`):** `android/` has only Gradle wrapper files with no app module, while recovered `android-retrofit-example/` covers only public product listing/deletion and location lookups (missing login, Google auth, token refresh, seller upload, and orders). Gradle build failed locally (`JAVA_HOME` points to missing JDK directory `C:\Program Files\Java\jdk-27.0.1.0.3`).
  2. **Runtime Container & Live Domain Checks (`NOT RUN` / `NEEDS MANUAL TESTING`):** Docker Desktop Linux Engine daemon was not running on the Windows host and `nginx` CLI is unavailable locally, so full container build/up and live TLS/DNS/Google OAuth origin/real SMTP checks on `https://bylot.in` and `https://api.bylot.in` remain unexecuted until staging/production provisioning.
  3. **Production Secret Rotation:** Local `.env` files were preserved untouched; all credentials listed in [ROTATE_SECRETS_CHECKLIST.md](../reports/ROTATE_SECRETS_CHECKLIST.md) must be freshly generated with `scripts/generate-secrets.sh` before deploying.

---

## B. Architecture Summary

```text
React Web App (bylot/) [Vercel: https://bylot.in]
        │
        │  HTTPS REST API (/api/* & /api/v1/*)
        │  HttpOnly Refresh Cookie + Bearer JWT + X-Requested-With
        ▼
Android Client (android-retrofit-example/) ──► Nginx TLS Reverse Proxy ──► Node.js + Express (backend/)
                                                                                    │
                                                             ┌──────────────────────┼──────────────────────┐
                                                             ▼                      ▼                      ▼
                                                        MySQL 8 DB          Local/Volume Uploads    Private AES-256-GCM
                                                      (19 tables,           (.webp + _thumb.webp)   Report Archives (.zip.enc)
                                                     10 migrations)
```

- Single central Node.js/Express backend serving both `/api/*` and canonical `/api/v1/*` routes from the same controllers, validators, and MySQL pool.
- Zero direct database access from either React or Android.
- Zero active Telegram or payment gateway code (enforced in CI `.github/workflows/ci.yml`).

---

## C. Summary of Issues Found & Fixed (Phases 1–12)

| Phase | Issue / Finding | Root Cause | Resolution | Status |
|---|---|---|---|---|
| 1 | Tracked test scripts & docs contained literal password strings; missing `.dockerignore` & `scratch/` ignore | Dev secrets left in tracked scripts and compose fallback | Redacted credentials, added `.dockerignore` & `scratch/`, removed hardcoded OAuth client ID fallback, updated `generate-secrets.sh` & checklist | Fixed |
| 2 | Single Google Client ID config rejected Android audience & allowed unverified email conflicts | Backend verified single audience; client lacked normalized token checks | Added `GOOGLE_CLIENT_IDS` / `GOOGLE_ANDROID_CLIENT_ID` multi-audience verification, signature/issuer/expiry/verified-email checks, account linking & `google_auth.test.js` | Fixed |
| 3 | Five React components bypassed `backendApi.js` with raw `fetch()` calls | Direct `fetch()` lacked unified timeout, CSRF, and 401 refresh coalescing | Added `rawApiFetch` & `apiDownloadBlob` to `backendApi.js`; migrated `Sell.jsx`, `AdminPanel.jsx`, `AdminTwoFactorSettings.jsx`, `SecurityMcpDashboard.jsx`, `AdminReportsTab.jsx` | Fixed |
| 4 | Duplicate product requests, slow hero/font load, unmemoized cards | Missing request coalescing & heavy initial bundle | Added in-flight request coalescing, `React.memo`, lazy `AIAssistant`, self-hosted WOFF2 fonts, improved offline/timeout UX | Fixed |
| 5 | `/api/v1/*` compatibility & admin/order/CORS gaps | Missing versioned alias, null seller handling in `getSellerOrders`, raw URL check | Mounted `/api/v1/*` parity routes, fixed `getSellerOrders` null `seller` (`400`), validated safe image URLs, fixed admin cache invalidation, added `api_v1_contract.test.js` | Fixed |
| 6 | `pingDatabase()` executed runtime `ALTER TABLE` / `CREATE TABLE` DDL on startup | Legacy startup fallback DDL in `config/db.js` | Replaced startup DDL with read-only schema checks (`SHOW COLUMNS` / `SHOW TABLES`) logging migration reminders | Fixed |
| 6 | Non-admin users with `role='seller'` were auto-approved in `requireApprovedSeller()` | `ensureSellerProfile()` inserted `approval_status='approved'` for any user without a `sellers` row | Restricted auto-creation to `ensureAdminSellerProfile()` for `admin` role only; missing or pending seller rows now return `403` | Fixed |
| 6 | Product & profile image replacement leaked `_thumb.webp` files and didn't guard shared URLs; `cleanupOrphanUploads.js` omitted `_thumb.webp`, deleted `.gitkeep`, and triggered `env.js` defaults before `.env` loaded | `deleteUploadedFile()` unlinked only primary file without checking references; `dotenv` loaded after `uploadMiddleware` | Added `resolveSafeUploadPath()`, `getThumbUrlOrPath()`, `deleteUploadedImagePair()`, DB reference-count checks in `sellerController.js`/`userController.js`/`adminController.js`, and fixed import/`.gitkeep` handling in `cleanupOrphanUploads.js` | Fixed |
| 9 | `SellerOrders.jsx` queried `/api/sellers/profile` for non-seller/non-admin users; `expiry.test.js` failed between 00:00–05:30 IST | Missing role guard before seller check; `.toISOString().slice(0, 10)` compared UTC date with local midnight | Added role guard in `SellerOrders.jsx`; replaced UTC date slice with `toLocalYmd()` in `expiry.test.js` | Fixed |
| 11 | `bylot/vercel.json` CSP `connect-src` lacked `https://api.bylot.in` | Split Vercel frontend + separate backend domain blocked by `'self'`-only `connect-src` | Added `https://api.bylot.in` to `connect-src` in `bylot/vercel.json` | Fixed |

---

## D. Files Modified & Created (Across Phases 1–12)

### Modified Files
- Config / Infra / Scripts / CI-Docs:
  - `.env.example`, `.gitignore`, `docker-compose.yml`, `BYLOT_LOGIN_AUTH_AUDIT.md`
  - `reports/ROTATE_SECRETS_CHECKLIST.md`, `scripts/generate-secrets.sh`
  - `scratch/test_auth_flows_detail.js`, `scratch/test_auth_matrix.js`
  - `bylot/vercel.json`
- Backend (`backend/`):
  - `.env.example`, `app.js`, `config/db.js`, `config/env.js`
  - `services/googleAuthService.js`, `middleware/authMiddleware.js`, `middleware/uploadMiddleware.js`
  - `validators/productValidators.js`, `scripts/cleanupOrphanUploads.js`
  - `controllers/authController.js`, `controllers/orderController.js`, `controllers/adminController.js`, `controllers/sellerController.js`, `controllers/userController.js`
  - `tests/seller_product.test.js`, `tests/uploads.test.js`
- Frontend (`bylot/`):
  - `index.html`, `package.json`, `e2e/marketplace.spec.js`
  - `src/App.jsx`, `src/index.css`, `src/api/backendApi.js`
  - `src/context/AuthContext.jsx`, `src/context/LocationContext.jsx`
  - `src/components/Card.jsx`, `src/components/GoogleProvider.jsx`, `src/components/Header.jsx`, `src/components/ProductCard.jsx`, `src/components/AdminReportsTab.jsx`, `src/components/AdminTwoFactorSettings.jsx`, `src/components/SecurityMcpDashboard.jsx`
  - `src/pages/AdminPanel.jsx`, `src/pages/Category.jsx`, `src/pages/Home.jsx`, `src/pages/Location.jsx`, `src/pages/Login.jsx`, `src/pages/ProductDetails.jsx`, `src/pages/Register.jsx`, `src/pages/Sell.jsx`, `src/pages/SellerOrders.jsx`
  - `src/utils/expiry.test.js`

### Created Files
- `.dockerignore`
- `docs/API_V1_CONTRACT.md`
- `docs/FINAL_PRODUCTION_READINESS_REPORT.md`
- `reports/UNIFIED_ARCHITECTURE_AUDIT_PHASE1_2.md`
- `backend/tests/api_v1_contract.test.js`
- `backend/tests/google_auth.test.js`
- `bylot/src/api/backendApi.test.js`
- `bylot/src/styles/fonts.css` and `bylot/src/fonts/*`
- `android/` (Gradle wrapper skeleton) & `android-retrofit-example/` (21 recovered Kotlin/Compose/Gradle files)

---

## E. Test & Verification Results Matrix

| Check / Suite | Command | Result | Exact Measured Output |
|---|---|---|---|
| Backend ESLint | `npm --prefix backend run lint` | **PASS** | Exit `0`, `0` errors, `0` warnings |
| Backend Security Audit | `npm --prefix backend run security-audit` | **PASS** | All checks satisfied (secrets length/distinctness, `.gitignore`, 10 migrations) |
| Backend Prod Dependency Audit | `npm --prefix backend audit --omit=dev` | **PASS** | `0` vulnerabilities |
| Backend Jest Integration Suite | `$env:DB_NAME="bylot_test"; npm --prefix backend test` | **PASS** | `15 passed, 15 total` suites; `178 passed, 178 total` tests (`bylot_test` MySQL 8) |
| DB Migration Dry-Run | `$env:DB_NAME="bylot_test"; node backend/scripts/migrate.js --db bylot_test --dry-run` | **PASS** | Database up to date (10/10 migrations applied) |
| DB Backup & Restore Test | `$env:DB_NAME="bylot_test"; npm --prefix backend run backup-test` | **PASS** | `BACKUP_RESTORE_RESULT: PASS` (19/19 tables dumped to `.sql.gz`, restored into `bylot_restore_test`, row counts verified, temp DB cleaned) |
| Report Encryption & Archive Test | `$env:DB_NAME="bylot_test"; npm --prefix backend run encryption-test` | **PASS** | `REPORT ARCHIVE, ENCRYPTION & DELETION TEST: PASS` (238.43 ms gen / 4.70 ms decrypt; AES-256-GCM wrong-key & tamper rejection verified; live DB untouched) |
| Orphan Upload Scan Dry-Run | `$env:DB_NAME="bylot_test"; node backend/scripts/cleanupOrphanUploads.js --dry-run` | **PASS** | Scanned 242 physical files cleanly, respects 1-hour grace window, skips `.gitkeep` |
| Backend Load / Stress Benchmark | `$env:DB_NAME="bylot_test"; npm --prefix backend run stress-test` | **PASS (WITH CAPACITY LIMITS)** | 9 tiers (10–500 concurrency): `safeZeroErrorCapacity: 50` (`p95: 64.7 ms`, 0 errors); `429` rate limit starts at `100` concurrent users (`273` 429s); at `500` concurrent (`1500` reqs): `631` 2xx, `845` 429, `24` 5xx (`1.60%` socket/overload errors) |
| Frontend ESLint | `npm --prefix bylot run lint` | **PASS** | Exit `0`, `0` errors, `0` warnings |
| Frontend Unit Tests | `npm --prefix bylot test` | **PASS** | `60 passed`, `0 failed` across `9` suites |
| Frontend Prod Dependency Audit | `npm --prefix bylot audit --omit=dev` | **PASS** | `0` vulnerabilities |
| Frontend Production Build | `npm --prefix bylot run build` | **PASS** | `✓ 498 modules transformed`, `dist/` built cleanly |
| Full-Stack Playwright E2E | `$env:DB_NAME="bylot_test"; npm --prefix bylot run test:e2e` | **PASS** | `6 passed (37.0s)` against live backend + Vite + `bylot_test` + mock SMTP + Chrome (registration/verify, login/logout, forgot/reset password, approved seller product+image upload/browse/details, admin 2FA+ZIP archive download, 404 & `390x844` mobile layout) |
| CI Zero-Telegram / Zero-Payment Guards | `git grep` parity checks | **PASS** | Verified in final pass (`0` unauthorized matches) |
| Docker Compose Prod Validation | `docker compose -f docker-compose.yml -f docker-compose.prod.yml config -q` | **PASS** | Exit `0` with required secrets set; fails closed (exit `1`) when secrets omitted |
| Android Gradle Build | `.\gradlew.bat assembleDebug --no-daemon --offline` (`android-retrofit-example/`) | **FAIL** | Exit `1`: invalid `JAVA_HOME` (`C:\Program Files\Java\jdk-27.0.1.0.3` not present); plus full mobile app screens/auth missing |
| Live Docker Stack (`compose up --build`) & Nginx Runtime | `docker info`, `nginx -v` | **NOT RUN** | Docker Desktop Linux Engine daemon not running locally; `nginx` CLI not installed on Windows |
| Live Production Domain (`https://bylot.in`, `https://api.bylot.in`), Prod Google OAuth & Real SMTP | — | **NEEDS MANUAL TESTING** | Live deploy, DNS edits, and secret rotation restricted by policy |

---

## F. Web & Android Compatibility Verification

- **Shared Backend Contract:** Web (`backendApi.js`) and Android (`RetrofitClient.kt` / `ApiService.kt`) both target the central Express server (`/api/*` and `/api/v1/*`) using unified JSON envelopes (`{ success, message, data, meta }`), `Authorization: Bearer <token>`, `X-Requested-With: bylot`, and `x-client-platform: android`.
- **Google OAuth:** `googleAuthService.js` verifies cryptographic signature, `iss`, `exp`, `email_verified`, and multi-audience (`GOOGLE_CLIENT_ID`, `GOOGLE_WEB_CLIENT_ID`, `GOOGLE_ANDROID_CLIENT_ID`, `GOOGLE_CLIENT_IDS`) for both Web and Android ID tokens.
- **Compatibility Gaps in Current Android Source:** `android-retrofit-example/` implements only `GET products`, `DELETE products/{id}`, `DELETE sellers/products/{id}`, `GET locations/states`, and `GET locations/states/{codeOrState}/districts`. Before Android store release, implement Android client screens/services for `/api/v1/auth/*` (login, register, Google One-Tap/Credential Manager, Keystore refresh rotation, logout), `/api/v1/sellers/profile`, multipart `/api/v1/sellers/products`, and `/api/v1/orders`.

---

## G. Production Hosting & Deployment Readiness

- **Recommended Topology:**
  - **Frontend (`https://bylot.in`, `https://www.bylot.in`):** Vercel (`bylot/` + `bylot/vercel.json`, `VITE_API_BASE_URL=https://api.bylot.in`, `VITE_DEMO_MODE=false`, `VITE_GOOGLE_CLIENT_ID=<web-client-id>`). Note: update `vercel.json` `connect-src` if backend subdomain differs from `https://api.bylot.in`.
  - **Backend + MySQL (`https://api.bylot.in`):** Managed VPS or container host running `docker-compose.yml` + `docker-compose.prod.yml` behind Nginx (`deploy/nginx/bylot.in.conf` with TLS, `limit_req` zones, `TRUST_PROXY_HOPS`), binding MySQL `3306` and backend `5000` only to internal/loopback interfaces, with persistent Docker volumes for `uploads/` and `private/reports/`.
- **Exact Deployment Checklist (Requires Owner Approval):**
  1. Generate fresh production secrets using `scripts/generate-secrets.sh` into `.env` / hosting secrets store (rotating every item in `reports/ROTATE_SECRETS_CHECKLIST.md`).
  2. Configure Google Cloud Console OAuth authorized JavaScript origins (`https://bylot.in`, `https://www.bylot.in`) and Android SHA-1 package credentials.
  3. Configure SPF/DKIM/DMARC DNS records for the sending domain and production SMTP credentials.
  4. Provision database and run `node scripts/migrate.js` once against production DB after taking a baseline snapshot.
  5. Deploy backend + Nginx stack (`docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build`) and verify `/health`, `/ready`, HTTPS, and rate limits.
  6. Deploy Vercel frontend (`bylot/`) with production `VITE_*` variables and verify login, Google Sign-In, seller image uploads, and admin 2FA on live URLs.
