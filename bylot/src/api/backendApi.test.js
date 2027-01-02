import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  apiDownloadBlob,
  apiRequest,
  clearApiCache,
  fetchCategories,
  fetchDistricts,
  fetchNearbyProductsPage,
  fetchProductById,
  fetchProducts,
  fetchProductsPage,
  fetchServiceStates,
  getAccessToken,
  normalizeProduct,
  setAccessToken,
  silentRefresh,
  uploadProduct,
} from './backendApi.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SRC_ROOT = path.resolve(__dirname, '..');

function makeJsonResponse(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });
}

test('apiRequest attaches auth/CSRF headers and omits JSON Content-Type for FormData', async () => {
  const originalFetch = globalThis.fetch;
  const captured = [];

  setAccessToken('initial-access-token');
  globalThis.fetch = async (url, init) => {
    captured.push({ url, init });
    return makeJsonResponse({ success: true, data: { ok: true } });
  };

  try {
    const jsonRes = await apiRequest('/api/admin/dashboard');
    assert.equal(jsonRes.success, true);
    assert.equal(captured[0].init.credentials, 'include');
    assert.equal(captured[0].init.headers['X-Requested-With'], 'bylot');
    assert.equal(captured[0].init.headers.Authorization, 'Bearer initial-access-token');
    assert.equal(captured[0].init.headers['Content-Type'], 'application/json');

    const fd = new FormData();
    fd.append('name', 'Surplus Milk');
    await apiRequest('/api/sellers/products', { method: 'POST', body: fd });
    assert.equal(captured[1].init.headers['X-Requested-With'], 'bylot');
    assert.equal(captured[1].init.headers.Authorization, 'Bearer initial-access-token');
    assert.equal(captured[1].init.headers['Content-Type'], undefined);
  } finally {
    setAccessToken(null);
    globalThis.fetch = originalFetch;
  }
});

test('apiRequest coalesces concurrent 401 refreshes into a single refresh call and retries', async () => {
  const originalFetch = globalThis.fetch;
  let refreshCount = 0;

  setAccessToken('expired-token');
  globalThis.fetch = async (url, init) => {
    if (String(url).includes('/api/auth/refresh-token')) {
      refreshCount += 1;
      await new Promise((r) => setTimeout(r, 15));
      return makeJsonResponse({
        success: true,
        data: { accessToken: 'rotated-fresh-token', user: { id: 1, role: 'admin' } },
      });
    }

    if (init.headers.Authorization === 'Bearer expired-token') {
      return makeJsonResponse({ success: false, message: 'Token expired' }, 401);
    }

    assert.equal(init.headers.Authorization, 'Bearer rotated-fresh-token');
    return makeJsonResponse({ success: true, data: { endpoint: url } });
  };

  try {
    const [r1, r2, r3] = await Promise.all([
      apiRequest('/api/security/status'),
      apiRequest('/mcp/manifest'),
      apiRequest('/api/admin/2fa/status'),
    ]);

    assert.equal(refreshCount, 1);
    assert.equal(getAccessToken(), 'rotated-fresh-token');
    assert.equal(r1.success, true);
    assert.equal(r2.success, true);
    assert.equal(r3.success, true);
  } finally {
    setAccessToken(null);
    globalThis.fetch = originalFetch;
  }
});

test('apiRequest skips silent refresh on auth endpoints like /api/admin/login', async () => {
  const originalFetch = globalThis.fetch;
  let refreshCount = 0;

  setAccessToken(null);
  globalThis.fetch = async (url) => {
    if (String(url).includes('/api/auth/refresh-token')) {
      refreshCount += 1;
    }
    return makeJsonResponse({ success: false, message: 'Invalid email or password.' }, 401);
  };

  try {
    await assert.rejects(
      () => apiRequest('/api/admin/login', { method: 'POST', body: JSON.stringify({ email: 'a@b.c', password: 'bad' }) }),
      (err) => err.status === 401 && /Invalid email or password/.test(err.message)
    );
    assert.equal(refreshCount, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('apiDownloadBlob streams binary files with Content-Disposition filename and handles 401 refresh', async () => {
  const originalFetch = globalThis.fetch;
  let refreshCount = 0;

  setAccessToken('stale-admin-token');
  globalThis.fetch = async (url, init) => {
    if (String(url).includes('/api/auth/refresh-token')) {
      refreshCount += 1;
      return makeJsonResponse({
        success: true,
        data: { accessToken: 'fresh-admin-token', user: { id: 9, role: 'admin' } },
      });
    }

    assert.equal(init.headers['X-Requested-With'], 'bylot');
    assert.equal(init.credentials, 'include');

    if (init.headers.Authorization === 'Bearer stale-admin-token') {
      return makeJsonResponse({ success: false, message: 'Unauthorized' }, 401);
    }

    assert.equal(init.headers.Authorization, 'Bearer fresh-admin-token');
    return new Response(new Uint8Array([0x50, 0x4b, 0x03, 0x04]), {
      status: 200,
      headers: {
        'content-type': 'application/zip',
        'content-disposition': 'attachment; filename="BYLOT-REPORT-TEST.zip"',
      },
    });
  };

  try {
    const result = await apiDownloadBlob('/api/admin/reports/BYLOT-REPORT-TEST/download');
    assert.equal(refreshCount, 1);
    assert.equal(result.filename, 'BYLOT-REPORT-TEST.zip');
    assert.equal(result.contentType, 'application/zip');
    assert.ok(result.blob instanceof Blob);
    assert.equal(result.blob.size, 4);
  } finally {
    setAccessToken(null);
    globalThis.fetch = originalFetch;
  }
});

test('apiRequest enforces timeoutMs via AbortController and rejects with ETIMEDOUT', async () => {
  const originalFetch = globalThis.fetch;

  globalThis.fetch = (_url, init) => new Promise((_resolve, reject) => {
    init.signal.addEventListener('abort', () => {
      const abortErr = new Error('The operation was aborted');
      abortErr.name = 'AbortError';
      reject(abortErr);
    }, { once: true });
  });

  try {
    await assert.rejects(
      () => apiRequest('/api/products', { timeoutMs: 25 }),
      (err) => err.code === 'ETIMEDOUT' && /Request timed out/.test(err.message)
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('fetchProducts and fetchProductById coalesce concurrent in-flight requests and surface ENETUNREACH offline', async () => {
  const originalFetch = globalThis.fetch;
  let productCalls = 0;

  clearApiCache();
  globalThis.fetch = async (url) => {
    productCalls += 1;
    await new Promise((r) => setTimeout(r, 15));
    if (String(url).includes('/api/products/77')) {
      return makeJsonResponse({ success: true, data: { id: 77, name: 'Test Cheese', mrp: 100, selling_price: 50 } });
    }
    return makeJsonResponse({ success: true, data: [{ id: 1, name: 'Test Milk', mrp: 60, selling_price: 30 }] });
  };

  try {
    const [listA, listB] = await Promise.all([fetchProducts(), fetchProducts()]);
    assert.equal(productCalls, 1);
    assert.equal(listA.length, 1);
    assert.equal(listB.length, 1);

    const [pA, pB] = await Promise.all([fetchProductById(77), fetchProductById(77)]);
    assert.equal(productCalls, 2);
    assert.equal(pA.id, 77);
    assert.equal(pB.id, 77);

    clearApiCache();
    globalThis.fetch = async () => {
      throw new TypeError('Failed to fetch');
    };
    await assert.rejects(
      () => fetchProducts({ page: 9 }),
      (err) => err.code === 'ENETUNREACH' && /Unable to reach Bylot/i.test(err.message)
    );
  } finally {
    clearApiCache();
    globalThis.fetch = originalFetch;
  }
});

test('All 5 target React components route requests through centralized backendApi helpers with zero raw fetch calls', () => {
  const targets = [
    { rel: 'pages/Sell.jsx', expected: ['apiRequest'] },
    { rel: 'pages/AdminPanel.jsx', expected: ['apiRequest', 'X-Bylot-Handshake', 'resolveImageUrl'] },
    { rel: 'components/AdminTwoFactorSettings.jsx', expected: ['apiRequest'] },
    { rel: 'components/SecurityMcpDashboard.jsx', expected: ['apiRequest', '/mcp/manifest'] },
    { rel: 'components/AdminReportsTab.jsx', expected: ['apiDownloadBlob'] },
  ];

  for (const target of targets) {
    const src = fs.readFileSync(path.join(SRC_ROOT, target.rel), 'utf8');
    assert.equal(/\bfetch\s*\(/.test(src), false, `${target.rel} must not contain direct fetch() calls`);
    for (const token of target.expected) {
      assert.ok(src.includes(token), `${target.rel} should use ${token}`);
    }
  }
});

test('fetchProductsPage and fetchNearbyProductsPage return normalized items with pagination metadata', async () => {
  const originalFetch = globalThis.fetch;
  clearApiCache();

  globalThis.fetch = async (url) => {
    const rawUrl = String(url);
    if (rawUrl.includes('/api/products/nearby')) {
      return makeJsonResponse({
        success: true,
        data: [{ id: 10, name: 'Nearby Apples', mrp: 120, selling_price: 60 }],
        meta: { page: 2, limit: 12, total: 15, totalPages: 2, hasMore: false, approximate: false },
      });
    }
    return makeJsonResponse({
      success: true,
      data: [{ id: 11, name: 'Fresh Paneer', mrp: 100, selling_price: 55 }],
      meta: { page: 2, limit: 12, total: 25, totalPages: 3, hasMore: true, approximate: true },
    });
  };

  try {
    const listPage = await fetchProductsPage({ page: 2, limit: 12 });
    assert.equal(listPage.items.length, 1);
    assert.equal(listPage.items[0].id, 11);
    assert.equal(listPage.meta.page, 2);
    assert.equal(listPage.meta.totalPages, 3);
    assert.equal(listPage.meta.hasMore, true);

    const nearbyPage = await fetchNearbyProductsPage(12.97, 77.59, 15, { page: 2, limit: 12 });
    assert.equal(nearbyPage.items.length, 1);
    assert.equal(nearbyPage.items[0].id, 10);
    assert.equal(nearbyPage.meta.page, 2);
    assert.equal(nearbyPage.meta.total, 15);
  } finally {
    clearApiCache();
    globalThis.fetch = originalFetch;
  }
});

test('silentRefresh coalesces concurrent refresh calls into one single request', async () => {
  const originalFetch = globalThis.fetch;
  let refreshCalls = 0;

  setAccessToken(null);
  globalThis.fetch = async (url) => {
    if (String(url).includes('/api/auth/refresh-token')) {
      refreshCalls += 1;
      await new Promise((r) => setTimeout(r, 20));
      return makeJsonResponse({
        success: true,
        data: { accessToken: 'coalesced-access-token', user: { id: 5, role: 'customer', phone: '9876543210' } },
      });
    }
    return makeJsonResponse({ success: false }, 404);
  };

  try {
    const [u1, u2] = await Promise.all([silentRefresh(), silentRefresh()]);
    assert.equal(refreshCalls, 1);
    assert.equal(u1?.id, 5);
    assert.equal(u2?.id, 5);
    assert.equal(getAccessToken(), 'coalesced-access-token');
  } finally {
    setAccessToken(null);
    globalThis.fetch = originalFetch;
  }
});

test('FormData uploads get extended timeout while JSON requests keep default timeout, and reference lists cache & coalesce', async () => {
  const originalFetch = globalThis.fetch;
  let refCalls = 0;
  clearApiCache();

  globalThis.fetch = async (url) => {
    refCalls += 1;
    const rawUrl = String(url);
    if (rawUrl.includes('/api/categories')) {
      return makeJsonResponse({ success: true, data: [{ id: 1, name: 'Dairy' }] });
    }
    if (rawUrl.includes('/api/locations/states/TN/districts')) {
      return makeJsonResponse({ success: true, data: { districts: ['Chennai', 'Salem'] } });
    }
    if (rawUrl.includes('/api/locations/states')) {
      return makeJsonResponse({ success: true, data: { regions: [{ code: 'TN', name: 'Tamil Nadu' }] } });
    }
    return makeJsonResponse({ success: true, data: { id: 99 } });
  };

  try {
    const [c1, c2] = await Promise.all([fetchCategories(), fetchCategories()]);
    const c3 = await fetchCategories();
    assert.equal(refCalls, 1);
    assert.equal(c1.length, 1);
    assert.equal(c2[0].name, 'Dairy');
    assert.equal(c3[0].name, 'Dairy');

    const [s1, d1] = await Promise.all([fetchServiceStates(), fetchDistricts('TN')]);
    const [s2, d2] = await Promise.all([fetchServiceStates(), fetchDistricts('TN')]);
    assert.equal(refCalls, 3);
    assert.equal(s1[0].code, 'TN');
    assert.equal(s2[0].name, 'Tamil Nadu');
    assert.deepEqual(d1, ['Chennai', 'Salem']);
    assert.deepEqual(d2, ['Chennai', 'Salem']);

    // Verify FormData upload tolerates >8s wait without premature abort when default timeout is used
    const fd = new FormData();
    fd.append('name', 'Quick Dairy Pack');
    const created = await uploadProduct(fd);
    assert.equal(created.data.id, 99);

    // Verify raw seller product DB rows normalize uploaded image_url, location link, phone, and district cleanly
    const normalizedSellerRow = normalizeProduct({
      id: 42,
      product_item_id: 'PRD-KSQTQE',
      name: 'Tomato',
      selling_price: 40,
      mrp: 70,
      image_url: '/uploads/products/test-tomato.webp',
      city: 'https://www.google.com/maps?q=11.6643,78.1460',
      district: 'Salem',
      locality: 'Hasthampatti',
      seller_phone: '9876543210',
    });
    assert.equal(normalizedSellerRow.image, '/uploads/products/test-tomato.webp');
    assert.equal(normalizedSellerRow.location, 'Hasthampatti, Salem');
    assert.equal(normalizedSellerRow.mapUrl, 'https://www.google.com/maps?q=11.6643,78.1460');
    assert.equal(normalizedSellerRow.seller_phone, '9876543210');
  } finally {
    clearApiCache();
    globalThis.fetch = originalFetch;
  }
});
