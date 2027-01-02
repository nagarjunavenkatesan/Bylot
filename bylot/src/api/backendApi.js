import { buildPaginationMeta } from '../utils/pagination.js';

// API_BASE_URL resolves all backend requests and image URLs.
// In development, it falls back to empty string for Vite proxy (/api -> backend).
// In production behind Nginx, requests use relative /api paths on the same domain.
const DEFAULT_BACKEND_URL = '';

export const API_BASE_URL = (
    import.meta.env?.VITE_API_BASE_URL ||
    DEFAULT_BACKEND_URL
).replace(/\/$/, '').replace(/\/api$/, '');

export const IS_DEMO_MODE = import.meta.env?.VITE_DEMO_MODE === 'true';

// Sample fallback mock products for explicit demo/mock mode
export const SAMPLE_PRODUCTS = [
    {
        id: 1,
        name: 'Organic Fresh Farm Milk (1L)',
        category: 'Dairy',
        price: 32,
        originalPrice: 65,
        mrp: 65,
        selling_price: 32,
        expiry: 'Tomorrow (Fresh)',
        expiry_date: '2026-10-02',
        location: 'Anna Nagar, Chennai',
        city: 'Chennai',
        distance: 1.4,
        seller_id: 101,
        seller_name: 'Green Dairy Farm & Supermarket',
        image: 'https://images.unsplash.com/photo-1550583724-b2692b85b150?auto=format&fit=crop&w=600&q=80',
        description: 'Fresh pasteurized farm whole milk, 50% discount due to upcoming date. Sealed & chilled.',
        stock_quantity: 12,
    },
    {
        id: 2,
        name: 'Artisanal Whole Wheat Bread',
        category: 'Bakery',
        price: 25,
        originalPrice: 50,
        mrp: 50,
        selling_price: 25,
        expiry: 'In 2 days',
        expiry_date: '2026-10-03',
        location: 'Indiranagar, Bangalore',
        city: 'Bangalore',
        distance: 2.8,
        seller_id: 102,
        seller_name: 'Bakers Delight Oven',
        image: 'https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=600&q=80',
        description: 'Freshly baked whole wheat sliced loaf. Perfect for sandwiches and morning toast.',
        stock_quantity: 8,
    },
    {
        id: 3,
        name: 'Fresh Red Tomatoes (1kg Bag)',
        category: 'Vegetables',
        price: 18,
        originalPrice: 40,
        mrp: 40,
        selling_price: 18,
        expiry: 'In 3 days',
        expiry_date: '2026-10-04',
        location: 'T. Nagar, Chennai',
        city: 'Chennai',
        distance: 3.5,
        seller_id: 103,
        seller_name: 'Organic Valley Veggies',
        image: 'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=600&q=80',
        description: 'Ripe juicy vine tomatoes, ideal for curries, salads, and sauces. Surplus stock markdown.',
        stock_quantity: 25,
    },
    {
        id: 4,
        name: 'Sweet Alphonso Mangoes (1kg)',
        category: 'Fruits',
        price: 120,
        originalPrice: 220,
        mrp: 220,
        selling_price: 120,
        expiry: 'In 2 days',
        expiry_date: '2026-10-03',
        location: 'Bandra, Mumbai',
        city: 'Mumbai',
        distance: 4.2,
        seller_id: 104,
        seller_name: 'Ratnagiri Fresh Mart',
        image: 'https://images.unsplash.com/photo-1553279768-865429fa0078?auto=format&fit=crop&w=600&q=80',
        description: 'Sweet juicy mangoes ready for immediate consumption. Direct orchard surplus deal.',
        stock_quantity: 15,
    },
    {
        id: 5,
        name: 'Greek Yogurt Blueberry Cup (200g)',
        category: 'Dairy',
        price: 45,
        originalPrice: 90,
        mrp: 90,
        selling_price: 45,
        expiry: 'In 3 days',
        expiry_date: '2026-10-04',
        location: 'Connaught Place, Delhi',
        city: 'Delhi',
        distance: 5.1,
        seller_id: 105,
        seller_name: 'Delhi Gourmet Provisions',
        image: 'https://images.unsplash.com/photo-1488477181946-6428a0291777?auto=format&fit=crop&w=600&q=80',
        description: 'High-protein real blueberry Greek yogurt. Refrigerated and sealed.',
        stock_quantity: 20,
    },
    {
        id: 6,
        name: 'Butter Croissants (Pack of 4)',
        category: 'Bakery',
        price: 70,
        originalPrice: 150,
        mrp: 150,
        selling_price: 70,
        expiry: 'Tomorrow',
        expiry_date: '2026-10-02',
        location: 'Jubilee Hills, Hyderabad',
        city: 'Hyderabad',
        distance: 6.0,
        seller_id: 106,
        seller_name: 'French Patisserie & Cafe',
        image: 'https://images.unsplash.com/photo-1555507036-ab1f4038808a?auto=format&fit=crop&w=600&q=80',
        description: 'Flaky buttery french croissants baked daily. End-of-day flash clearance sale.',
        stock_quantity: 6,
    },
    {
        id: 7,
        name: 'Cold-Pressed Sunflower Oil (1L)',
        category: 'Daily Essentials',
        price: 95,
        originalPrice: 180,
        mrp: 180,
        selling_price: 95,
        expiry: 'In 15 days',
        expiry_date: '2026-10-16',
        location: 'Kothrud, Pune',
        city: 'Pune',
        distance: 2.1,
        seller_id: 107,
        seller_name: 'Pure Harvest Organics',
        image: 'https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5?auto=format&fit=crop&w=600&q=80',
        description: 'Pure cold-pressed cooking oil bottle. Near-expiry inventory markdown.',
        stock_quantity: 30,
    },
    {
        id: 8,
        name: 'Corporate Pantry Surplus Snack Crate',
        category: 'Corporate Clearance',
        price: 150,
        originalPrice: 450,
        mrp: 450,
        selling_price: 150,
        expiry: 'In 7 days',
        expiry_date: '2026-10-08',
        location: 'Salt Lake Sector V, Kolkata',
        city: 'Kolkata',
        distance: 3.8,
        seller_id: 108,
        seller_name: 'TechPark Snack Hub',
        image: 'https://images.unsplash.com/photo-1563729784474-d77dbb933a9e?auto=format&fit=crop&w=600&q=80',
        description: 'Assorted healthy snack bars, nuts, and fruit crisps from corporate event surplus.',
        stock_quantity: 18,
    }
];

// ---------- in-memory token management & 401 refresh queue ----------
let inMemoryAccessToken = null;
let inFlightSilentRefresh = null;

export function setAccessToken(token) {
    inMemoryAccessToken = token || null;
}

export function getAccessToken() {
    return inMemoryAccessToken;
}

const DEFAULT_REQUEST_TIMEOUT_MS = Number(import.meta.env?.VITE_API_TIMEOUT_MS || 8000);
const DEFAULT_UPLOAD_TIMEOUT_MS = Number(import.meta.env?.VITE_UPLOAD_TIMEOUT_MS || 45000);

async function fetchWithTimeout(url, options = {}, timeoutMs = DEFAULT_REQUEST_TIMEOUT_MS) {
    const controller = new AbortController();
    const externalSignal = options.signal;
    let timedOut = false;

    const onExternalAbort = () => controller.abort();
    if (externalSignal) {
        if (externalSignal.aborted) controller.abort();
        else externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }

    const timer = setTimeout(() => {
        timedOut = true;
        controller.abort();
    }, timeoutMs);

    try {
        return await fetch(url, {
            ...options,
            signal: controller.signal,
        });
    } catch (err) {
        if (timedOut) {
            const timeoutErr = new Error('Request timed out. Please check your connection and try again.');
            timeoutErr.code = 'ETIMEDOUT';
            throw timeoutErr;
        }
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
            const offlineErr = new Error('You appear to be offline. Please check your internet connection and try again.');
            offlineErr.code = 'ENETUNREACH';
            throw offlineErr;
        }
        if (err?.name === 'TypeError') {
            const networkErr = new Error('Unable to reach Bylot right now. Please check your connection and try again.');
            networkErr.code = 'ENETUNREACH';
            throw networkErr;
        }
        throw err;
    } finally {
        clearTimeout(timer);
        if (externalSignal) {
            externalSignal.removeEventListener('abort', onExternalAbort);
        }
    }
}

async function performSingleRefreshRequest() {
    try {
        const response = await fetchWithTimeout(`${API_BASE_URL}/api/auth/refresh-token`, {
            method: 'POST',
            credentials: 'include',
            headers: {
                'Content-Type': 'application/json',
                'X-Requested-With': 'bylot',
                'Accept': 'application/json'
            }
        }, 8000);
        if (!response.ok) {
            if (response.status === 401 || response.status === 403) {
                setAccessToken(null);
            }
            return null;
        }
        const result = await response.json();
        const data = result?.data || result;
        if (data?.accessToken) {
            setAccessToken(data.accessToken);
            return data.user || null;
        }
        return null;
    } catch {
        return null;
    }
}

export async function silentRefresh() {
    // Coalesce concurrent refresh calls (StrictMode double-mount, simultaneous 401s)
    // so rotating refresh tokens are never submitted twice in parallel.
    if (inFlightSilentRefresh) {
        return inFlightSilentRefresh;
    }

    const executeRefresh = () => {
        if (typeof navigator !== 'undefined' && navigator.locks?.request) {
            // Serialize refresh-token cookie rotation across open browser tabs on the same origin
            return navigator.locks.request('bylot_refresh_lock', performSingleRefreshRequest);
        }
        return performSingleRefreshRequest();
    };

    inFlightSilentRefresh = Promise.resolve()
        .then(executeRefresh)
        .finally(() => {
            inFlightSilentRefresh = null;
        });

    return inFlightSilentRefresh;
}

function extractFilenameFromDisposition(disposition) {
    if (!disposition || typeof disposition !== 'string') return null;
    const utf8Match = disposition.match(/filename\*=UTF-8''([^;\n]+)/i);
    if (utf8Match?.[1]) {
        try { return decodeURIComponent(utf8Match[1].trim().replace(/^["']|["']$/g, '')); } catch { /* ignore */ }
    }
    const simpleMatch = disposition.match(/filename="?([^";\n]+)"?/i);
    return simpleMatch?.[1] ? simpleMatch[1].trim() : null;
}

// ---------- core fetch helper (JSON + binary downloads share 401 refresh & CSRF) ----------
async function rawApiFetch(path, options = {}, isRetry = false) {
    const normalizedPath = path.startsWith('/') ? path : `/${path}`;
    const requestUrl = `${API_BASE_URL}${normalizedPath}`;
    const { timeoutMs, ...fetchOptions } = options;

    const isFormData = typeof FormData !== 'undefined' && fetchOptions.body instanceof FormData;
    const effectiveTimeoutMs = timeoutMs ?? (isFormData ? DEFAULT_UPLOAD_TIMEOUT_MS : DEFAULT_REQUEST_TIMEOUT_MS);

    const headers = {
        Accept: 'application/json',
        'X-Requested-With': 'bylot',
        ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
        ...fetchOptions.headers,
    };

    if (inMemoryAccessToken && !headers['Authorization']) {
        headers['Authorization'] = `Bearer ${inMemoryAccessToken}`;
    }

    const response = await fetchWithTimeout(requestUrl, {
        ...fetchOptions,
        credentials: 'include',
        headers,
    }, effectiveTimeoutMs);

    // Handle 401 session expiry with single-flight automatic refresh token rotation & retry
    const isAuthEndpoint =
        normalizedPath.includes('/auth/login') ||
        normalizedPath.includes('/auth/register') ||
        normalizedPath.includes('/auth/google-login') ||
        normalizedPath.includes('/auth/refresh-token') ||
        normalizedPath.includes('/auth/2fa/') ||
        normalizedPath.includes('/admin/login') ||
        normalizedPath.includes('/admin/2fa/verify-') ||
        normalizedPath === '/api/login' ||
        normalizedPath === '/api/register' ||
        normalizedPath === '/api/v1/login' ||
        normalizedPath === '/api/v1/register';

    if (response.status === 401 && !isRetry && !isAuthEndpoint) {
        const refreshedUser = await silentRefresh();
        if (refreshedUser && inMemoryAccessToken) {
            return rawApiFetch(path, options, true);
        }
        if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('auth:expired'));
        }
    }

    if (!response.ok) {
        let message = `Request failed (${response.status})`;
        try {
            const errorBody = await response.json();
            message = errorBody.message || message;
            const list = Array.isArray(errorBody.errors)
                ? errorBody.errors
                : (Array.isArray(errorBody.details) ? errorBody.details : null);
            if (list && list.length > 0) {
                const detailMsgs = list.map(d => (d.field ? `${d.field}: ${d.message}` : d.message)).join(' | ');
                message = `${message} — ${detailMsgs}`;
            }
        } catch { /* keep http status message */ }
        const httpErr = new Error(message);
        httpErr.status = response.status;
        throw httpErr;
    }

    return response;
}

// ---------- core JSON request helper ----------
export async function apiRequest(path, options = {}, isRetry = false) {
    const response = await rawApiFetch(path, options, isRetry);
    if (response.status === 204) return null;
    return response.json();
}

// ---------- binary download helper (ZIP, PDF, CSV reports with auth + refresh) ----------
export async function apiDownloadBlob(path, options = {}) {
    const response = await rawApiFetch(path, {
        timeoutMs: options.timeoutMs || 30000,
        ...options,
        headers: {
            Accept: '*/*',
            ...options.headers,
        },
    });
    const blob = await response.blob();
    const contentType = response.headers?.get?.('content-type') || '';
    const filename = extractFilenameFromDisposition(response.headers?.get?.('content-disposition'));
    return { blob, filename, contentType, response };
}

// ---------- image URL resolver ----------
export function resolveImageUrl(image) {
    if (!image) return 'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=600&q=80';
    if (image.startsWith('http://') || image.startsWith('https://')) return image;
    return `${API_BASE_URL}/${image.replace(/^\/+/, '')}`;
}

// ---------- calculate robust expiry metadata ----------
export function calculateExpiryInfo(expiryDateStr, fallbackLabel) {
    if (!expiryDateStr && fallbackLabel) {
        return {
            formattedDate: fallbackLabel,
            status: fallbackLabel.toLowerCase().includes('fresh') ? 'Fresh' : 'Expiring Soon',
            badgeClass: fallbackLabel.toLowerCase().includes('fresh') ? 'fresh' : 'expiring-soon',
            daysRemaining: null,
            isExpired: false
        };
    }

    if (!expiryDateStr) {
        return {
            formattedDate: 'Date not specified',
            status: 'Unknown',
            badgeClass: 'unknown',
            daysRemaining: null,
            isExpired: false
        };
    }

    try {
        const expDate = new Date(expiryDateStr);
        if (isNaN(expDate.getTime())) {
            return {
                formattedDate: String(expiryDateStr),
                status: 'Unknown',
                badgeClass: 'unknown',
                daysRemaining: null,
                isExpired: false
            };
        }

        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const target = new Date(expDate);
        target.setHours(0, 0, 0, 0);

        const diffTime = target.getTime() - today.getTime();
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
        const formattedDate = expDate.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });

        if (diffDays < 0) {
            return {
                formattedDate,
                status: 'Expired',
                badgeClass: 'expired',
                daysRemaining: diffDays,
                isExpired: true
            };
        } else if (diffDays === 0) {
            return {
                formattedDate: 'Expires Today',
                status: 'Near Expiry',
                badgeClass: 'near-expiry',
                daysRemaining: 0,
                isExpired: false
            };
        } else if (diffDays <= 3) {
            return {
                formattedDate: `In ${diffDays} day${diffDays > 1 ? 's' : ''}`,
                status: 'Near Expiry',
                badgeClass: 'near-expiry',
                daysRemaining: diffDays,
                isExpired: false
            };
        } else if (diffDays <= 7) {
            return {
                formattedDate: `In ${diffDays} days`,
                status: 'Expiring Soon',
                badgeClass: 'expiring-soon',
                daysRemaining: diffDays,
                isExpired: false
            };
        } else {
            return {
                formattedDate,
                status: 'Fresh',
                badgeClass: 'fresh',
                daysRemaining: diffDays,
                isExpired: false
            };
        }
    } catch {
        return {
            formattedDate: String(expiryDateStr),
            status: 'Unknown',
            badgeClass: 'unknown',
            daysRemaining: null,
            isExpired: false
        };
    }
}

// ---------- product normalizer ----------
export function normalizeProduct(product) {
    if (!product || typeof product !== 'object') return null;
    const product_item_id = product.product_item_id
        || product.productItemId
        || (product.id ? `PRD-${String(product.id).padStart(6, '0')}` : 'PRD-000000');

    const expiryInfo = calculateExpiryInfo(product.expiry_date, product.expiry);
    const rawLocation = String(product.location || product.city || product.seller_address || product.address_line1 || '').trim();
    const isMapUrl = /^https?:\/\/(www\.)?(google\.[^/]+\/maps|maps\.google\.|maps\.app\.goo\.gl|goo\.gl\/maps)/i.test(rawLocation);
    const isSafeHttpUrl = /^https?:\/\//i.test(rawLocation);
    const areaLabel = [product.locality, product.district, product.state].filter(Boolean).join(', ');
    const latNum = product.seller_latitude != null ? Number(product.seller_latitude) : (product.latitude != null ? Number(product.latitude) : null);
    const lngNum = product.seller_longitude != null ? Number(product.seller_longitude) : (product.longitude != null ? Number(product.longitude) : null);
    const hasCoords = latNum != null && lngNum != null && !Number.isNaN(latNum) && !Number.isNaN(lngNum);
    const mapUrl = isMapUrl
        ? rawLocation
        : (hasCoords
            ? `https://www.google.com/maps?q=${latNum},${lngNum}`
            : (!isSafeHttpUrl && (rawLocation || areaLabel)
                ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(rawLocation || areaLabel)}`
                : null));
    const displayLocation = isMapUrl
        ? (areaLabel || 'Shop location on Google Maps')
        : (rawLocation || areaLabel || 'Available from Bylot seller');

    return {
        ...product,
        id: product.id ?? Math.floor(Math.random() * 100000),
        product_item_id,
        name: product.name || 'Unnamed product',
        price: Number(product.price ?? product.selling_price ?? 0),
        originalPrice: product.originalPrice ?? product.original_price ?? product.mrp ?? null,
        image: resolveImageUrl(product.image ?? product.image_url),
        expiry: expiryInfo.formattedDate,
        expiryStatus: expiryInfo.status,
        expiryBadgeClass: expiryInfo.badgeClass,
        isExpired: expiryInfo.isExpired,
        daysRemaining: expiryInfo.daysRemaining,
        location: displayLocation,
        mapUrl,
        distance: product.distance != null ? Number(product.distance) : (product.distance_km != null ? Number(product.distance_km) : null),
        category: product.category ?? product.category_name ?? 'All',
        seller_id: product.seller_id || product.sellerId || 1,
        seller_user_id: product.seller_user_id || product.sellerUserId || null,
        seller_name: product.seller_name || product.business_name || 'Bylot Verified Seller',
        seller_phone: product.seller_phone || product.contact_phone || product.phone || null,
        seller_address: product.seller_address || product.address_line1 || null,
        description: product.description || 'Quality near-expiry product available at discounted rates.'
    };
}

// ---------- high-performance memory cache & request coalescing ----------
const apiCache = new Map();
const inFlightRequests = new Map();
const CACHE_TTL_MS = 45 * 1000; // 45s TTL for snappy navigation
const REFERENCE_CACHE_TTL_MS = 5 * 60 * 1000; // 5m TTL for static reference lists

export function clearApiCache() {
    apiCache.clear();
}

function coalesceRequest(key, asyncFn) {
    if (inFlightRequests.has(key)) {
        return inFlightRequests.get(key);
    }
    const promise = Promise.resolve()
        .then(asyncFn)
        .finally(() => {
            inFlightRequests.delete(key);
        });
    inFlightRequests.set(key, promise);
    return promise;
}

function getCached(key, ttlMs = CACHE_TTL_MS) {
    const entry = apiCache.get(key);
    if (!entry) return null;
    if (Date.now() - entry.time > ttlMs) {
        apiCache.delete(key);
        return null;
    }
    return entry.data;
}

function setCached(key, data) {
    if (apiCache.size >= 80) {
        const oldest = apiCache.keys().next().value;
        apiCache.delete(oldest);
    }
    apiCache.set(key, { time: Date.now(), data });
}

// ---------- products ----------
export async function fetchProductsPage(params = {}) {
    const searchParams = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== '') {
            searchParams.set(key, value);
        }
    });
    const query = searchParams.toString();
    const cacheKey = `products_page_${query}`;
    const cached = getCached(cacheKey);
    if (cached) return cached;

    const requestedPage = Math.max(1, Number(params.page) || 1);
    const requestedLimit = Math.max(1, Number(params.limit) || 20);

    return coalesceRequest(cacheKey, async () => {
        try {
            const response = await apiRequest(`/api/products${query ? `?${query}` : ''}`);
            const data = response?.data ?? response;
            if (Array.isArray(data)) {
                const normalized = data.map(normalizeProduct).filter(Boolean);
                const meta = buildPaginationMeta(response?.meta, normalized.length, requestedPage, requestedLimit);
                const result = { items: normalized, meta };
                setCached(cacheKey, result);
                return result;
            }
        } catch (err) {
            if (IS_DEMO_MODE) {
                console.warn('Backend API request failed, using sample product dataset fallback (demo mode):', err.message);
                const fallbackItems = SAMPLE_PRODUCTS.map(normalizeProduct).filter(Boolean);
                return {
                    items: fallbackItems,
                    meta: buildPaginationMeta(null, fallbackItems.length, requestedPage, requestedLimit),
                };
            }
            throw err;
        }

        if (IS_DEMO_MODE) {
            const fallbackItems = SAMPLE_PRODUCTS.map(normalizeProduct).filter(Boolean);
            return {
                items: fallbackItems,
                meta: buildPaginationMeta(null, fallbackItems.length, requestedPage, requestedLimit),
            };
        }
        return {
            items: [],
            meta: buildPaginationMeta(null, 0, requestedPage, requestedLimit),
        };
    });
}

export async function fetchProducts(params = {}) {
    const { items } = await fetchProductsPage(params);
    return items;
}

export async function fetchNearbyProductsPage(lat, lng, radius = 10, extraParams = {}) {
    const requestedPage = Math.max(1, Number(extraParams.page) || 1);
    const requestedLimit = Math.max(1, Number(extraParams.limit) || 20);
    const hasCustomPage = extraParams.page !== undefined || extraParams.limit !== undefined;
    const cacheKey = `nearby_page_${Number(lat).toFixed(3)}_${Number(lng).toFixed(3)}_${radius}_${requestedPage}_${requestedLimit}`;
    const cached = getCached(cacheKey);
    if (cached) return cached;

    return coalesceRequest(cacheKey, async () => {
        try {
            const params = new URLSearchParams({
                latitude: lat,
                longitude: lng,
                radiusKm: radius,
            });
            if (hasCustomPage) {
                params.set('page', requestedPage);
                params.set('limit', requestedLimit);
            }

            const response = await apiRequest(`/api/products/nearby?${params}`);
            const data = response?.data ?? response;
            if (Array.isArray(data) && (data.length > 0 || requestedPage > 1)) {
                const normalized = data.map(normalizeProduct).filter(Boolean);
                const meta = buildPaginationMeta(response?.meta, normalized.length, requestedPage, requestedLimit);
                const result = { items: normalized, meta };
                setCached(cacheKey, result);
                return result;
            }
        } catch (err) {
            if (IS_DEMO_MODE) {
                console.warn('Nearby products request failed, calculating fallback distances (demo mode):', err.message);
                return fetchProductsPage({ ...extraParams, latitude: lat, longitude: lng });
            }
            throw err;
        }

        return fetchProductsPage({ ...extraParams, latitude: lat, longitude: lng });
    });
}

export async function fetchNearbyProducts(lat, lng, radius = 10, params = {}) {
    const { items } = await fetchNearbyProductsPage(lat, lng, radius, params);
    return items;
}

export async function fetchProductById(id) {
    const cacheKey = `product_${id}`;
    const cached = getCached(cacheKey);
    if (cached) return cached;

    return coalesceRequest(cacheKey, async () => {
        try {
            const response = await apiRequest(`/api/products/${id}`);
            const product = response?.data ?? response;
            if (product && product.id) {
                const normalized = normalizeProduct(product);
                setCached(cacheKey, normalized);
                return normalized;
            }
        } catch (err) {
            if (IS_DEMO_MODE) {
                console.warn(`Product ID ${id} request failed, looking up fallback:`, err.message);
                const found = SAMPLE_PRODUCTS.find(p => String(p.id) === String(id));
                return normalizeProduct(found || SAMPLE_PRODUCTS[0]);
            }
            throw err;
        }

        throw new Error('Product not found');
    });
}

// ---------- reference metadata (cached 5m + coalesced) ----------
export async function fetchCategories() {
    const cacheKey = 'ref_categories';
    const cached = getCached(cacheKey, REFERENCE_CACHE_TTL_MS);
    if (cached) return cached;

    return coalesceRequest(cacheKey, async () => {
        const res = await apiRequest('/api/categories');
        const rows = Array.isArray(res?.data) ? res.data : [];
        if (rows.length > 0) setCached(cacheKey, rows);
        return rows;
    });
}

export async function fetchServiceStates() {
    const cacheKey = 'ref_service_states';
    const cached = getCached(cacheKey, REFERENCE_CACHE_TTL_MS);
    if (cached) return cached;

    return coalesceRequest(cacheKey, async () => {
        const res = await apiRequest('/api/locations/states');
        const regions = Array.isArray(res?.data?.regions) ? res.data.regions : [];
        if (regions.length > 0) setCached(cacheKey, regions);
        return regions;
    });
}

export async function fetchDistricts(stateCode = 'TN') {
    const key = String(stateCode || 'TN').trim();
    const cacheKey = `ref_districts_${key}`;
    const cached = getCached(cacheKey, REFERENCE_CACHE_TTL_MS);
    if (cached) return cached;

    return coalesceRequest(cacheKey, async () => {
        const res = await apiRequest(`/api/locations/states/${encodeURIComponent(key)}/districts`);
        const districts = Array.isArray(res?.data?.districts) ? res.data.districts : [];
        if (districts.length > 0) setCached(cacheKey, districts);
        return districts;
    });
}

// ---------- admin ----------
export async function adminDeleteProduct(id) {
    clearApiCache();
    return apiRequest(`/api/admin/products/${id}`, { method: 'DELETE' });
}

// ---------- seller ----------
export async function deleteProduct(id) {
    clearApiCache();
    return apiRequest(`/api/sellers/products/${id}`, { method: 'DELETE' });
}

export async function uploadProduct(formData) {
    clearApiCache();
    return apiRequest('/api/sellers/products', {
        method: 'POST',
        body: formData,
        timeoutMs: DEFAULT_UPLOAD_TIMEOUT_MS,
    });
}
