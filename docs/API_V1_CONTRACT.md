# BYLOT API v1 Contract Specification

**Canonical Base Path:** `/api/v1/*`  
**Backward-Compatible Aliases:** `/api/*` (identical handlers, validation, authentication, and MySQL persistence)  
**Shared Clients:** React Web App (`bylot`) and Android Application (`android-retrofit-example`)

---

## 1. Common Conventions

### 1.1 Request Headers

| Header | Required | Values / Notes |
|---|---|---|
| `Content-Type` | On JSON writes | `application/json` (or `multipart/form-data` for file uploads) |
| `Authorization` | Protected routes | `Bearer <accessToken>` |
| `X-Requested-With` | Cookie CSRF routes (`logout`, `refresh-token`) on Web | `bylot` |
| `x-client-platform` | Mobile clients | `android` or `ios` (causes `refreshToken` to be returned in JSON body and exempts native requests from browser `Origin`/`Referer` CSRF checks) |
| `x-api-key` | Optional / MCP routes | App or MCP API key |
| `X-Request-Id` | Optional | Correlation ID (`[a-zA-Z0-9._-]`, max 64 chars); returned on every response |

### 1.2 Standard Response Envelopes

**Success (`2xx`):**
```json
{
  "success": true,
  "message": "Human-readable status message",
  "data": {},
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 100,
    "totalPages": 5,
    "hasMore": true,
    "approximate": false
  }
}
```
(`meta` is omitted on non-paginated endpoints.)

**Error (`4xx` / `5xx`):**
```json
{
  "success": false,
  "message": "Validation failed",
  "errors": [
    {
      "field": "email",
      "message": "Valid email is required"
    }
  ]
}
```

### 1.3 Common HTTP Error Codes

| Status | Meaning |
|---|---|
| `400` | Bad request, malformed JSON, invalid business state, or invalid file type |
| `401` | Missing, expired, revoked, or invalid access/refresh token, or invalid login credentials |
| `403` | Authenticated user lacks required role (`customer`/`seller`/`admin`), admin lacks mandatory 2FA, CSRF validation failed, or email unverified on login |
| `404` | Resource not found |
| `409` | Duplicate / conflicting state |
| `413` | Uploaded file exceeds allowed size limit |
| `422` | `express-validator` validation failure with `errors[]` array |
| `429` | Rate limit exceeded (`RATE_LIMIT_EXCEEDED`) or account lockout |
| `500` | Unexpected server error |
| `503` | Database unavailable (`/health`, `/ready`, `/health/db`) |

### 1.4 Roles & Cookie Behavior

- **Roles:** `customer`, `seller`, `admin`.
- **Web Clients:** Receive `HttpOnly`, `SameSite=<env>`, `Secure` (in production) `refreshToken` cookie with `path: "/api"` (valid across both `/api/auth/*` and `/api/v1/auth/*`). Access tokens remain in memory; `refreshToken` is withheld from JSON responses when browser fetch headers (`sec-fetch-*` or `origin` without `x-client-platform`) are detected.
- **Android / iOS Clients:** Send `x-client-platform: android` (or `ios`). Login and refresh responses include `data.refreshToken` in JSON for storage in Android Keystore-backed encrypted storage, and `/api/v1/auth/refresh-token` accepts `{ "refreshToken": "..." }` in the JSON body.

---

## 2. Health & Config (`/api/v1/health*`, `/api/v1/config`)

| Method | Endpoint | Legacy Alias | Auth | Description |
|---|---|---|---|---|
| `GET` | `/api/v1/health/live` | `/health/live`, `/api/health/live` | Public | Liveness probe (no DB check). |
| `GET` | `/api/v1/health` | `/health`, `/api/health`, `/ready`, `/api/v1/ready`, `/health/ready`, `/api/v1/health/ready` | Public | Readiness probe verifying MySQL pool `ping()`, circuit breakers, and cache stats (`200` up / `503` down). |
| `GET` | `/api/v1/health/db` | `/health/db`, `/api/health/db` | Public | Database connectivity ping (`200` / `503`). |
| `GET` | `/api/v1/config` | `/api/config` | Public | Public runtime config (`{ success: true, data: { googleClientId } }`). |

---

## 3. Authentication & 2FA (`/api/v1/auth/*`)

### 3.1 `POST /api/v1/auth/register` (Alias: `POST /api/v1/register`, `POST /api/auth/register`, `POST /api/register`)
- **Auth:** Public (`authLimiter`)
- **Request Body:**
  ```json
  {
    "name": "Ravi Kumar",
    "email": "ravi@example.com",
    "phone": "+919876543210",
    "password": "StrongPassword!123",
    "role": "customer"
  }
  ```
  - `role` optional: `"customer"` (default) or `"seller"`.
- **Success (`201`):**
  ```json
  {
    "success": true,
    "message": "Registration successful. Please check your email to verify your account.",
    "data": { "userId": 42 }
  }
  ```
  *(On duplicate email, returns generic `201` with `data: null` to prevent user enumeration.)*

### 3.2 `POST /api/v1/auth/verify-email` & `GET /api/v1/auth/verify-email`
- **Auth:** Public (`authLimiter`)
- **Request:** `{ "token": "<hex>" }` in body or `?token=<hex>` query param.
- **Success (`200`):** `{ "success": true, "message": "Email verified successfully. You may now log in.", "data": null }`
- **Errors:** `400` invalid/expired/missing token.

### 3.3 `POST /api/v1/auth/resend-verification`
- **Auth:** Public (`authLimiter`)
- **Request:** `{ "email": "ravi@example.com" }`
- **Success (`200`):** Generic enumeration-safe confirmation message.

### 3.4 `POST /api/v1/auth/login` (Alias: `POST /api/v1/login`, `POST /api/auth/login`, `POST /api/login`)
- **Auth:** Public (`authLimiter` + account lockout)
- **Request Body:** `{ "email": "ravi@example.com", "password": "..." }`
- **Success (`200` — Customer/Seller):**
  ```json
  {
    "success": true,
    "message": "Login successful",
    "data": {
      "user": { "id": 42, "name": "Ravi Kumar", "email": "ravi@example.com", "role": "customer" },
      "accessToken": "<jwt>",
      "refreshToken": "<jwt-omitted-for-browser-cookies>"
    }
  }
  ```
- **Success (`200` — Admin 2FA Required / Setup):**
  - Enrolled admin: `{ requires2FA: true, challengeId, expiresIn }`
  - Unenrolled admin: `{ requires2FASetup: true, challengeId, qrCodeUrl, manualKey, provisioningUri, expiresIn }`
- **Errors:** `401` invalid credentials or inactive account, `403` email unverified, `422` validation failure, `429` lockout/rate limit.

### 3.5 `POST /api/v1/auth/google-login`
- **Auth:** Public (`authLimiter`)
- **Request Body:** `{ "idToken": "<google-id-token>" }`
- **Success (`200`):** Same token/user or admin 2FA challenge envelope as `/login`.

### 3.6 `POST /api/v1/auth/refresh-token`
- **Auth:** `cookieCsrfProtection` (`X-Requested-With: bylot` + Origin on Web; `x-client-platform: android|ios` on mobile)
- **Request Body:** Optional `{ "refreshToken": "<jwt>" }` (for mobile/programmatic clients; Web uses `HttpOnly` cookie `path=/api`).
- **Success (`200`):** Rotates refresh token within family and returns new `accessToken` (+ `refreshToken` for mobile).
- **Errors:** `401` missing/expired/invalid/reused refresh token (reuse revokes entire token family and increments `token_version`).

### 3.7 `POST /api/v1/auth/logout`
- **Auth:** `cookieCsrfProtection` + `authenticate` (`Bearer <accessToken>`)
- **Request Body:** Optional `{ "refreshToken": "<jwt>" }`
- **Success (`200`):** Revokes refresh token, blacklists access token, clears `refreshToken` cookie on `/api` and `/api/auth`.

### 3.8 `POST /api/v1/auth/forgot-password` & `POST /api/v1/auth/reset-password`
- **Auth:** Public (`authLimiter`)
- `forgot-password` body: `{ "email": "..." }` -> `200` enumeration-safe response.
- `reset-password` body: `{ "token": "...", "password": "..." }` -> `200`, revokes all refresh tokens & increments `token_version`.

### 3.9 Admin 2FA Challenge Endpoints (`/api/v1/auth/2fa/*` and `/api/v1/admin/2fa/*`)
- `POST /api/v1/auth/2fa/verify-login` — Body `{ "challengeId", "code" }` (or `totpCode`) -> issues admin session tokens.
- `POST /api/v1/auth/2fa/verify-setup` — Body `{ "challengeId", "code" }` -> completes enrollment, returns recovery codes + admin session tokens.
- `POST /api/v1/auth/2fa/verify-recovery` (alias `/2fa/recovery`) — Body `{ "challengeId", "recoveryCode" }` -> single-use recovery login.

---

## 4. Users (`/api/v1/users/*`)

All endpoints require `authenticate` (`Bearer <accessToken>`).

| Method | Endpoint | Request | Success Response (`200`) |
|---|---|---|---|
| `GET` | `/api/v1/users/profile` | — | Authenticated user object (`id`, `name`, `email`, `phone`, `role`, `status`, `profile_image`, ...) |
| `PUT` / `POST` / `PATCH` | `/api/v1/users/profile` | `{ "name"?: string, "phone"?: string\|null }` | Updated user object |
| `POST` | `/api/v1/users/profile/image` | `multipart/form-data` field `profileImage` | `{ "profileImage": "/uploads/..." }` |

---

## 5. Products (`/api/v1/products/*`, alias `/api/v1/items/*`)

| Method | Endpoint | Auth | Query / Body | Notes |
|---|---|---|---|---|
| `GET` | `/api/v1/products` | Public | `page`, `limit` (`1..50`), `categoryId`, `sellerId`, `minPrice`, `maxPrice`, `type`, `q`, `sort` (`newest`, `price_asc`, `price_desc`, `discount_desc`, `expiry_asc`), `cursor`, `afterId` | Returns `{ data: Product[], meta }` using covering/indexed query + cached approximate count. |
| `GET` | `/api/v1/products/search` | Public | Same query params + `q` | Product search (`searchLimiter`). |
| `GET` | `/api/v1/products/filter` | Public | Same query params | Filtered product listing. |
| `GET` | `/api/v1/products/discounts` | Public | Same query params | Highest discounted active products. |
| `GET` | `/api/v1/products/near-expiry` | Public | `days` + pagination/sort params | Expiring soon deals. |
| `GET` | `/api/v1/products/nearby` | Public | Required `latitude`, `longitude`; optional `radiusKm` or `radius` (`0.1..200`), `page`, `limit` | Geolocation Haversine query (`422` if lat/lng missing). |
| `GET` | `/api/v1/products/:id` | Public | Param `id` (`int >= 1`) | Single active product details (`404` if missing/unavailable). |
| `POST` | `/api/v1/products/:id/report` | `authenticate` | `{ "reason": "fake_product\|wrong_expiry\|misleading_price\|poor_quality\|already_expired\|other", "description"?: string }` | Submits fraud/expiry report. |
| `DELETE` | `/api/v1/products/:id` | `authenticate` | Param `id` | Owner seller or `admin` soft-deletes product (`403` otherwise). |

---

## 6. Sellers (`/api/v1/sellers/*`)

All endpoints require `authenticate`.

| Method | Endpoint | Role | Request | Notes |
|---|---|---|---|---|
| `GET` | `/api/v1/sellers/profile` | Any auth user | — | Returns seller profile (`404` if user has no seller profile yet). |
| `POST` | `/api/v1/sellers/profile` | Any auth user | `{ businessName, businessType?, gstNumber?, licenseNumber?, contactEmail?, contactPhone?, addressLine1?, addressLine2?, city?, state?, postalCode?, country?, latitude?, longitude? }` | Creates/updates seller profile & application. |
| `POST` | `/api/v1/sellers/uploads/product-image` | `seller`, `admin` | `multipart/form-data` field `productImage` | Returns `{ imageUrl }`. |
| `GET` | `/api/v1/sellers/dashboard` | `seller`, `admin` | — | Seller analytics summary. |
| `GET` | `/api/v1/sellers/products` | Any auth user | `page`, `limit` | Lists authenticated seller's products. |
| `POST` | `/api/v1/sellers/products` | `seller`, `admin` | `multipart/form-data` or JSON (`name`, `mrp`, `sellingPrice`, `categoryId`/`category`, `stockQuantity`, `expiryDate`, `productType`, optional `image` file or `imageUrl`, location fields) | Creates product (`201`). |
| `PUT` | `/api/v1/sellers/products/:id` | `seller`, `admin` | Same editable fields + optional `image` file | Owner-checked product update (`200`). |
| `DELETE` | `/api/v1/sellers/products/:id` | `seller`, `admin` | Param `id` | Owner-checked soft delete (`200`). |
| `GET` | `/api/v1/sellers/orders` | `seller`, `admin` | `page`, `limit`, `status` | Seller's incoming orders. |
| `PATCH` / `PUT` | `/api/v1/sellers/orders/:id/status` | `seller`, `admin` | `{ "status": "..." }` | Updates order status for seller's order. |

---

## 7. Orders (`/api/v1/orders/*`)

All endpoints require `authenticate`.

| Method | Endpoint | Request | Notes |
|---|---|---|---|
| `POST` | `/api/v1/orders` | `{ "sellerId": number, "locationId"?: number\|null, "items": [{ "productId": number, "quantity": number }], "notes"?: string }` | Transactional order creation with row lock (`FOR UPDATE`), server-side price recalculation, stock deduction (`201`). *(No payment processing.)* |
| `GET` | `/api/v1/orders` | `page`, `limit` | Authenticated buyer's order history (`200`). |
| `PATCH` / `POST` | `/api/v1/orders/:id/cancel` | `{ "reason"?: string }` | Cancels buyer's own cancellable order & restores stock. |
| `GET` | `/api/v1/orders/:id/track` | Param `id` | Returns order tracking state for buyer/seller/admin (`403`/`404` on IDOR). |

---

## 8. Categories & Locations (`/api/v1/categories/*`, `/api/v1/locations/*`)

| Method | Endpoint | Auth | Response Data |
|---|---|---|---|
| `GET` | `/api/v1/categories` | Public | Array of active categories (`Cache-Control: public, max-age=60`). |
| `GET` | `/api/v1/categories/:id/products` | Public | Paginated active products in category `:id`. |
| `GET` | `/api/v1/locations/states` | Public | `{ country: "India", totalStates: 28, totalUnionTerritories: 8, totalRegions: 36, regions: [{ code, name, type }] }` |
| `GET` | `/api/v1/locations/states/:codeOrState/districts` | Public | `{ country: "India", state, code, type, districts: string[] }` |
| `GET` | `/api/v1/locations/verify?state=...` | Public | Verifies Indian State or UT name/code (`200` / `400`). |

---

## 9. Notifications (`/api/v1/notifications/*`)

| Method | Endpoint | Auth / Role | Request / Query | Notes |
|---|---|---|---|---|
| `GET` | `/api/v1/notifications` | `authenticate` | `page`, `limit` | Returns user-targeted or broadcast (`user_id IS NULL`) notifications. |
| `POST` | `/api/v1/notifications` | `authenticate`, `admin` | `{ userId?, title, message, type?, channel?, data? }` | Dispatches notification (`201`). |

---

## 10. Admin & Security (`/api/v1/admin/*`, `/api/v1/security/*`)

### 10.1 Public Admin Auth Entry
- `POST /api/v1/admin/login` — Email/password login returning `requires2FA` or `requires2FASetup`.
- `POST /api/v1/admin/2fa/verify-login`
- `POST /api/v1/admin/2fa/verify-setup`
- `POST /api/v1/admin/2fa/verify-recovery` (alias `/api/v1/admin/2fa/recovery`)

### 10.2 Protected Admin Endpoints (`authenticate` + `authorize("admin")` + mandatory active 2FA)
- **2FA Self-Management:**
  - `GET /api/v1/admin/2fa/status` *(allowed during setup)*
  - `POST /api/v1/admin/2fa/setup` *(allowed during setup)*
  - `POST /api/v1/admin/2fa/regenerate-recovery-codes` — Body `{ currentTotp }`
  - `POST /api/v1/admin/2fa/disable` — Body `{ currentTotp, password }`
- **Users & Sellers:**
  - `GET /api/v1/admin/users`
  - `GET /api/v1/admin/sellers`
  - `PATCH /api/v1/admin/sellers/:id/approve` — `{ approvalStatus: "approved" | "rejected" }`
  - `PATCH /api/v1/admin/users/:id/status` — `{ status: "active" | "blocked" }`
- **Analytics & Products:**
  - `GET /api/v1/admin/dashboard`
  - `GET /api/v1/admin/district-analytics`
  - `GET /api/v1/admin/products`
  - `GET /api/v1/admin/products/expired`
  - `GET /api/v1/admin/products/expired/count`
  - `DELETE /api/v1/admin/products/expired`
  - `DELETE /api/v1/admin/products/expired/selected` — `{ productIds: number[] }`
  - `DELETE /api/v1/admin/products/expired/:id`
  - `GET /api/v1/admin/products/by-id`
  - `GET /api/v1/admin/products/deleted`
  - `PATCH /api/v1/admin/products/:id/status` — `{ status: "draft"|"active"|"inactive"|"out_of_stock"|"blocked" }`
  - `DELETE /api/v1/admin/products/:id`
- **Complaints & Encrypted Report Archives (AES-256-GCM):**
  - `GET /api/v1/admin/reports`
  - `PATCH /api/v1/admin/reports/:id/resolve` — `{ status: "reviewed"|"resolved"|"dismissed", adminNote? }`
  - `GET /api/v1/admin/archives` (alias `/report-archives`)
  - `POST /api/v1/admin/archives/generate` (alias `/reports/generate`)
  - `GET /api/v1/admin/archives/:id/status` (alias `/reports/:reportId/status`)
  - `GET /api/v1/admin/archives/:id/download` (alias `/reports/:reportId/download`) — Streams decrypted binary archive (ZIP/PDF/CSV)
  - `DELETE /api/v1/admin/archives/:id` (alias `/reports/:reportId`) — Deletes archive record only; preserves live user/seller/product/order data
  - `POST /api/v1/admin/archives/cleanup`
- **Security Telemetry (`/api/v1/security/*`, `admin` only):**
  - `GET /api/v1/security/status`
  - `GET /api/v1/security/events` (`limit`, `type`, `severity`)
  - `POST /api/v1/security/clear-lockout` — `{ identifier?, email?, ip? }`

---

## 11. Android Synchronization Alignment Notes (for Phase 5)

During Phase 1 inspection of `android-retrofit-example/`:
1. `BuildConfig.API_BASE_URL` currently targets `/api/`. In Phase 5 it can be updated cleanly to `/api/v1/` (both remain compatible).
2. `ApiService.getStates()` currently declares `ApiResponse<List<StateDto>>`, whereas `GET /api/v1/locations/states` returns `data: { totalStates, totalUnionTerritories, totalRegions, regions: [...] }`. Android DTO parsing must match `{ regions }` without changing backend contracts used by React.
3. Android currently implements only 5 endpoints and in-memory `authToken`; Phase 5 will wire `/api/v1/auth/*`, Keystore-backed encrypted token persistence, OkHttp `Authenticator` refresh rotation, and full seller/product/order/notification endpoints against these exact `/api/v1/*` contracts.
