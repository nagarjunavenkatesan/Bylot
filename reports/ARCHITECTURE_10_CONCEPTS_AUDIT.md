# BYLOT — 10 PRODUCTION ARCHITECTURE CONCEPTS AUDIT & IMPLEMENTATION

**Reference Guide:** *10 Things Every Vibe Coder Should Know*  
**Codebase:** Bylot Hyperlocal Marketplace (`backend/`, `bylot/`, `deploy/`, `.github/`)  
**Status:** Audited, Implemented & Verified via Automated Tests  

---

## Summary Table

| # | Concept | Stage | Status in Bylot | Key Implementation / Fix |
|---|---|---|---|---|
| **01** | **Rate Limiting** | Day one | **IMPLEMENTED & TESTED** | Added `mcpAiLimiter` (20 req/min/user, HTTP 429 `RATE_LIMIT_EXCEEDED`), `searchLimiter` (60 req/min), alongside `authLimiter`, `twoFactorLimiter`, `uploadLimiter`, `writeLimiter`, `publicGetLimiter`. |
| **02** | **Caching** | First users | **IMPLEMENTED & TESTED** | Centralized bounded TTL cache (`backend/utils/cache.js`) covering slowest reads: `GET /api/products` (30s), `GET /api/products/nearby` (30s grid cache), `GET /api/products/:id` (30s), `GET /api/products/search` & `/filter` (20s), `GET /api/categories` (60s), `GET /api/categories/:id/products` (30s), `GET /api/admin/dashboard` (15s), plus `Cache-Control` headers. Fixed missing invalidations on `approveSeller`, `blockUser`, and `updateProductStatus`. |
| **03** | **Load Balancing** | Growing | **READY (UPSTREAM CONFIGURED)** | Configured `upstream bylot_backend` (`least_conn`, `keepalive 32`, `proxy_next_upstream`) in `bylot/nginx.conf` and `upstream bylot_frontend_pool` in `deploy/nginx/bylot.in.conf`. |
| **04** | **Reverse Proxy** | First users | **HARDENED** | Host Nginx (`deploy/nginx/bylot.in.conf`) handles TLS 1.2/1.3, HSTS, CSP, gzip, and `/private/` denial; fixed missing `client_max_body_size 10M;` in `bylot/nginx.conf` (previously blocked 1MB–5MB product image uploads) and added edge `/private/` block + `X-Request-Id`. |
| **05** | **API Gateway** | Growing | **IMPLEMENTED & TESTED** | Created unified `backend/middleware/apiGateway.js` applied across all `/api` and `/mcp` routes enforcing correlation ID (`X-Request-Id`), timing (`X-Response-Time`), default `Cache-Control: no-store` on private/auth responses, and unified rate-limit dispatch. |
| **06** | **CI/CD** | Day one | **HARDENED** | Enhanced `.github/workflows/ci.yml` with `concurrency` PR cancellation and a `docker-and-proxy-check` job validating `docker-compose.yml` + `docker-compose.prod.yml` and Nginx proxy directives alongside backend Jest, frontend unit tests, lint, security audit, and Vite build. |
| **07** | **Docker** | First users | **HARDENED** | Converted `backend/Dockerfile` to a 2-stage multi-stage build (removes `python3`, `make`, `g++` from final runtime image, runs as non-root `USER node`) and added `bylot/.dockerignore` alongside existing multi-stage `bylot/Dockerfile`. |
| **08** | **Kubernetes** | At scale | **EVALUATED (NOT NEEDED TODAY)** | Added `/health/live` and `/health/ready` probes + graceful DB pool shutdown (`SIGTERM`/`SIGINT`). Single-VPS Docker Compose is the right fit today; K8s migration thresholds documented below. |
| **09** | **Service Discovery** | At scale | **IMPLEMENTED & TESTED** | Moved hardcoded `https://bylot.in` constants in `backend/routes/seoRoutes.js` and `backend/services/seoRenderer.js` to `env.siteUrl` (`SITE_URL` / `APP_URL`), and documented all discovery vars in `.env.example`. |
| **10** | **Circuit Breaker** | Growing | **IMPLEMENTED & TESTED** | Built `backend/utils/circuitBreaker.js` (`CLOSED`, `OPEN`, `HALF_OPEN`) with per-call timeouts & fallbacks wrapping `emailService.js` (SMTP timeouts + graceful non-blocking fallback) and `googleAuthService.js` (distinguishes 401 bad tokens from 503 Google outages), plus `AbortController` timeouts in `bylot/src/api/backendApi.js`. |

---

## Cache Invalidation Matrix (Concept 02)

1. **`products`, `product_detail`, `nearby`, `category_products`** (TTL 20s–30s)
   - *Invalidated by:* `clearHotCache()` / `invalidateProductCaches()` whenever a seller adds/edits/deletes a product, an order is created/cancelled/updated, an admin deletes/updates product status, cleans up expired products, approves/unapproves a seller, or blocks/unblocks a user.
2. **`categories`** (TTL 60s)
   - *Invalidated by:* `invalidateCategoryCaches()` or TTL expiration (60s).
3. **`admin_analytics`** (TTL 15s)
   - *Invalidated by:* `invalidateProductCaches()` or `invalidateAdminCaches()` on user, seller, product, or order mutations.
4. **Private/Authenticated APIs (`/api/auth/*`, `/api/orders/*`, `/api/users/*`, `/api/admin/*`)**
   - *Policy:* Strictly `Cache-Control: no-store` enforced by `apiGateway.js`.

---

## How to Run 3 Instances / Load Balancing (Concept 03)

Currently, Bylot deploys on one Ubuntu 24.04 VPS with host Nginx (`deploy/nginx/bylot.in.conf`) -> container Nginx (`bylot/nginx.conf`, `upstream bylot_backend` with `least_conn` and `proxy_next_upstream`) -> Express API -> MySQL 8.0.

To scale `backend` to **3 horizontal instances**:
1. Remove the static `container_name: bylot-backend` property when scaling (`docker compose up -d --scale backend=3`, with `ports` removed from `backend` so containers don't collide on host port `5000`; `bylot-frontend` Nginx reaches all 3 via Docker internal DNS name `backend:5000`).
2. Move in-memory `TtlCache` (`backend/utils/cache.js`) and `express-rate-limit` / `accountLockout` stores to a shared **Redis** service (`rate-limit-redis` + Redis cache adapter) so all 3 API instances share identical rate-limit counters, lockouts, and cache invalidations (`tokenBlacklist` and `twoFactorService` challenges are already MySQL-backed!).
3. Ensure `/app/uploads` uses a shared volume (`uploads_data` on one host, or S3/object storage across multiple VPS nodes).

---

## Does Bylot Need Kubernetes Today? (Concept 08)

**No — Bylot does not need Kubernetes today.**
- On a single Ubuntu 24.04 VPS running 3 services (MySQL, Express API, Nginx/React SPA), Kubernetes (`k8s`/`k3s`) consumes significant RAM for control-plane daemons (`etcd`, `kube-apiserver`, `kubelet`) and adds YAML/Ingress/CNI operational complexity without solving a real bottleneck.
- **Simpler setup that serves Bylot well:** `docker-compose.yml` + `docker-compose.prod.yml` + Host Nginx + `scripts/deploy.sh` + `scripts/backup.sh`.
- **When to reconsider Kubernetes (or `k3s`):** Only when one vertical VPS cannot handle traffic/DB load (>1 node required), when zero-downtime multi-node rolling deployments across availability zones become mandatory, or when microservices expand beyond 4–5 independently scaled services. Bylot is already prepared with `/health/live`, `/health/ready`, non-root containers, env-based discovery, and `SIGTERM` graceful pool shutdown.
