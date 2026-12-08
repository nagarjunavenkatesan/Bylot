/**
 * Centralized bounded in-memory TTL cache with Stale-While-Revalidate (SWR),
 * namespace invalidation, and hit/miss telemetry.
 * Swap cleanly with a Redis adapter when scaling horizontally across multiple nodes.
 */
class TtlCache {
  constructor(maxEntries = 2000) {
    this.maxEntries = maxEntries;
    this.store = new Map();
    this.stats = {
      hits: 0,
      staleHits: 0,
      misses: 0,
      sets: 0,
      invalidations: 0
    };
  }

  _buildKey(namespace, key) {
    return `${namespace}:${key}`;
  }

  get(namespace, key) {
    const res = this.getSWR(namespace, key);
    if (res.status === "MISS") return null;
    return res.value;
  }

  getSWR(namespace, key) {
    const fullKey = this._buildKey(namespace, key);
    const entry = this.store.get(fullKey);
    if (!entry) {
      this.stats.misses += 1;
      return { status: "MISS", value: null, stale: false };
    }
    const now = Date.now();
    if (now > entry.expiresAt) {
      this.store.delete(fullKey);
      this.stats.misses += 1;
      return { status: "MISS", value: null, stale: false };
    }
    // Refresh insertion order for lightweight LRU behavior
    this.store.delete(fullKey);
    this.store.set(fullKey, entry);

    if (now > entry.freshUntil) {
      this.stats.staleHits += 1;
      return { status: "STALE", value: entry.value, stale: true };
    }

    this.stats.hits += 1;
    return { status: "HIT", value: entry.value, stale: false };
  }

  set(namespace, key, value, ttlMs = 45000) {
    return this.setSWR(namespace, key, value, ttlMs, ttlMs);
  }

  setSWR(namespace, key, value, freshTtlMs = 45000, staleWindowMs = 90000) {
    const fullKey = this._buildKey(namespace, key);
    if (this.store.has(fullKey)) {
      this.store.delete(fullKey);
    } else if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey);
      }
    }
    const now = Date.now();
    const safeFresh = Math.max(100, Number(freshTtlMs) || 45000);
    const safeTotal = Math.max(safeFresh, Number(staleWindowMs) || safeFresh);
    this.store.set(fullKey, {
      value,
      freshUntil: now + safeFresh,
      expiresAt: now + safeTotal
    });
    this.stats.sets += 1;
  }

  invalidateNamespace(namespace) {
    const prefix = `${namespace}:`;
    let removed = 0;
    for (const key of this.store.keys()) {
      if (key.startsWith(prefix)) {
        this.store.delete(key);
        removed += 1;
      }
    }
    if (removed > 0) {
      this.stats.invalidations += removed;
    }
    return removed;
  }

  clear() {
    const size = this.store.size;
    this.store.clear();
    this.stats.invalidations += size;
  }

  getStats() {
    return {
      ...this.stats,
      entries: this.store.size,
      maxEntries: this.maxEntries
    };
  }
}

const appCache = new TtlCache(Number(process.env.CACHE_MAX_ENTRIES || 2000));

function invalidateProductCaches() {
  appCache.invalidateNamespace("products");
  appCache.invalidateNamespace("product_detail");
  appCache.invalidateNamespace("product_counts");
  appCache.invalidateNamespace("nearby");
  appCache.invalidateNamespace("category_products");
  appCache.invalidateNamespace("admin_analytics");
}

function invalidateCategoryCaches() {
  appCache.invalidateNamespace("categories");
  appCache.invalidateNamespace("category_products");
}

function invalidateAdminCaches() {
  appCache.invalidateNamespace("admin_analytics");
}

module.exports = {
  TtlCache,
  appCache,
  invalidateProductCaches,
  invalidateCategoryCaches,
  invalidateAdminCaches
};
