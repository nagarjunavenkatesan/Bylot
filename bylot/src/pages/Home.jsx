import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import Button from '../components/Button';
import Card from '../components/Card';
import ProductCard from '../components/ProductCard';
import Pagination from '../components/Pagination';
import PageTransition from '../components/PageTransition';
import Loader from '../components/Loader';
import { apiRequest, fetchProductsPage, fetchNearbyProductsPage, adminDeleteProduct } from '../api/backendApi';
import { useAuth } from '../context/AuthContext';
import { useDialog } from '../context/DialogContext';
import { useLocation, PRESET_CITIES } from '../context/LocationContext';
import SEOHead from '../components/SEOHead';
import { pageSEO, itemListSEO, breadcrumbSEO, faqSEO, CORE_FAQS, TAMIL_NADU_CITIES } from '../utils/seo';
import {
    FIGMA_SPRING,
    heroContainerVariants,
    heroItemVariants,
    heroVisualVariants,
    gridContainerVariants,
    gridItemVariants,
} from '../utils/motionPresets';
import usePwaInstall from '../hooks/usePwaInstall';
import InstallAppModal from '../components/InstallAppModal';
import '../styles/Home.css';
import '../styles/Browse.css';


const CATEGORIES = [
    'All',
    'Daily Essentials',
    'Near Expiry',
    'Discount Products',
    'Dairy',
    'Vegetables',
    'Fruits',
    'Bakery',
    'Untouched Food',
    'Corporate Clearance',
];

const SORT_OPTIONS = [
    { value: 'recommended', label: '⭐ Recommended' },
    { value: 'price_low', label: '💵 Cheapest (Low to High)' },
    { value: 'discount', label: '🔥 Highest Discount' },
    { value: 'expiry_asc', label: '⏰ Expiring Soon' },
    { value: 'nearest', label: '📍 Nearest First' },
    { value: 'price_high', label: '💎 Price: High to Low' },
];

const SORT_TO_API = {
    recommended: 'newest',
    price_low: 'price_asc',
    price_high: 'price_desc',
    discount: 'discount_desc',
    expiry_asc: 'expiry_asc',
};

const Home = ({ isBrowse = false }) => {
    const { user } = useAuth();
    const { showAlert } = useDialog();
    const isAdmin = user?.role === 'admin';
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();

    const { coords, loading: locationLoading, requestLocation, setManualLocation } = useLocation();
    const { isInstalled, isIos, showGuideModal, triggerInstall, closeGuideModal } = usePwaInstall();

    const [searchQuery, setSearchQuery] = useState('');
    const [debouncedSearchQuery, setDebouncedSearchQuery] = useState('');

    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedSearchQuery(searchQuery);
        }, 200);
        return () => clearTimeout(timer);
    }, [searchQuery]);

    const [selectedCategory, setSelectedCategory] = useState('All');
    const [maxDistance, setMaxDistance] = useState(15);
    const [debouncedMaxDistance, setDebouncedMaxDistance] = useState(15);
    const requestIdRef = useRef(0);

    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedMaxDistance(maxDistance);
        }, 220);
        return () => clearTimeout(timer);
    }, [maxDistance]);
    const [sortBy, setSortBy] = useState('recommended');
    const [currentPage, setCurrentPage] = useState(() => {
        const raw = parseInt(searchParams.get('page') || '1', 10);
        return Number.isFinite(raw) && raw >= 1 ? raw : 1;
    });
    const [pageSize, setPageSize] = useState(12);
    const [categoryIdMap, setCategoryIdMap] = useState({});
    const [paginationMeta, setPaginationMeta] = useState({
        page: 1,
        limit: 12,
        total: 0,
        totalPages: 1,
        hasMore: false,
        approximate: false,
    });
    const [products, setProducts] = useState([]);
    const [loadingProducts, setLoadingProducts] = useState(true);
    const [fetchError, setFetchError] = useState(null);
    const [isOffline, setIsOffline] = useState(typeof navigator !== 'undefined' ? !navigator.onLine : false);
    const [showCityPicker, setShowCityPicker] = useState(false);

    useEffect(() => {
        apiRequest('/api/categories')
            .then(res => {
                const rows = Array.isArray(res?.data) ? res.data : [];
                const map = {};
                rows.forEach(c => {
                    if (c?.name && c?.id) {
                        map[c.name] = c.id;
                    }
                });
                setCategoryIdMap(map);
            })
            .catch(() => {});
    }, []);

    const updatePageQueryParam = useCallback((nextPage) => {
        setCurrentPage(nextPage);
        setSearchParams(prev => {
            const next = new URLSearchParams(prev);
            if (nextPage <= 1) {
                next.delete('page');
            } else {
                next.set('page', String(nextPage));
            }
            return next;
        }, { replace: true });
    }, [setSearchParams]);

    // Load paginated products from backend
    const effectiveDistance = coords ? debouncedMaxDistance : null;

    const loadProducts = useCallback(async () => {
        const reqId = ++requestIdRef.current;
        setLoadingProducts(true);
        setFetchError(null);
        try {
            let result;
            if (coords) {
                result = await fetchNearbyProductsPage(coords.latitude, coords.longitude, effectiveDistance, {
                    page: currentPage,
                    limit: pageSize,
                });
            } else {
                const queryParams = {
                    page: currentPage,
                    limit: pageSize,
                    sort: SORT_TO_API[sortBy] || 'newest',
                };
                if (debouncedSearchQuery.trim()) {
                    queryParams.q = debouncedSearchQuery.trim();
                }
                // Pass exact categoryId for single categories; multi-category virtual filters stay client-evaluated
                if (
                    selectedCategory !== 'All' &&
                    selectedCategory !== 'Daily Essentials' &&
                    selectedCategory !== 'Near Expiry' &&
                    selectedCategory !== 'Discount Products' &&
                    categoryIdMap[selectedCategory]
                ) {
                    queryParams.categoryId = categoryIdMap[selectedCategory];
                }
                result = await fetchProductsPage(queryParams);
            }
            if (reqId !== requestIdRef.current) return;
            setProducts(Array.isArray(result?.items) ? result.items : []);
            if (result?.meta) {
                setPaginationMeta(result.meta);
            }
        } catch (err) {
            if (reqId !== requestIdRef.current) return;
            console.error('Error fetching products:', err);
            setFetchError({
                message: err.message || 'Unable to fetch products from backend',
                code: err.code || null,
            });
            setProducts([]);
        } finally {
            if (reqId === requestIdRef.current) {
                setLoadingProducts(false);
            }
        }
    }, [coords, effectiveDistance, currentPage, pageSize, sortBy, debouncedSearchQuery, selectedCategory, categoryIdMap]);

    useEffect(() => {
        if (!locationLoading) {
            loadProducts();
        }
    }, [locationLoading, loadProducts]);

    useEffect(() => {
        const handleOnline = () => {
            setIsOffline(false);
            if (fetchError) loadProducts();
        };
        const handleOffline = () => setIsOffline(true);
        window.addEventListener('online', handleOnline);
        window.addEventListener('offline', handleOffline);
        return () => {
            window.removeEventListener('online', handleOnline);
            window.removeEventListener('offline', handleOffline);
        };
    }, [fetchError, loadProducts]);

    const handleAdminDelete = async (productId) => {
        try {
            await adminDeleteProduct(productId);
            setProducts(prev => (Array.isArray(prev) ? prev : []).filter(p => p && p.id !== productId));
        } catch (err) {
            await showAlert(`Failed to delete: ${err.message}`, { title: 'Could Not Delete Item', variant: 'danger' });
        }
    };

    const handleStartSelling = () => {
        if (user) {
            navigate('/sell');
        } else {
            navigate('/login', { state: { from: '/sell' } });
        }
    };

    // Filter & Sort Products
    const filteredProducts = useMemo(() => {
        const list = Array.isArray(products) ? products : [];
        let result = list.filter(product => {
            if (!product) return false;
            const query = debouncedSearchQuery.trim().toLowerCase();
            const matchesSearch = !query ||
                (product.name && String(product.name).toLowerCase().includes(query)) ||
                (product.category && String(product.category).toLowerCase().includes(query)) ||
                (product.location && String(product.location).toLowerCase().includes(query)) ||
                (product.description && String(product.description).toLowerCase().includes(query));

            let matchesCategory = true;
            if (selectedCategory === 'Daily Essentials') {
                matchesCategory = product.category === 'Daily Essentials' || product.category === 'Dairy' || product.category === 'Bakery';
            } else if (selectedCategory === 'Near Expiry') {
                matchesCategory = true;
            } else if (selectedCategory === 'Discount Products') {
                matchesCategory = Boolean(product.originalPrice && Number(product.originalPrice) > Number(product.price));
            } else if (selectedCategory !== 'All') {
                matchesCategory = product.category === selectedCategory;
            }

            const matchesDistance = !coords || product.distance == null || (Number(product.distance) <= maxDistance);
            return matchesSearch && matchesCategory && matchesDistance;
        });

        // Apply Sorting
        return result.sort((a, b) => {
            if (!a || !b) return 0;
            if (sortBy === 'nearest') {
                return (a.distance ?? 999) - (b.distance ?? 999);
            }
            if (sortBy === 'discount') {
                const origA = Number(a.originalPrice) || 0;
                const priceA = Number(a.price) || 0;
                const discA = origA ? ((origA - priceA) / origA) : 0;

                const origB = Number(b.originalPrice) || 0;
                const priceB = Number(b.price) || 0;
                const discB = origB ? ((origB - priceB) / origB) : 0;
                return discB - discA;
            }
            if (sortBy === 'expiry_asc') {
                const timeA = a.expiry_date ? new Date(a.expiry_date).getTime() : 9999999999999;
                const timeB = b.expiry_date ? new Date(b.expiry_date).getTime() : 9999999999999;
                return (isNaN(timeA) ? 9999999999999 : timeA) - (isNaN(timeB) ? 9999999999999 : timeB);
            }
            if (sortBy === 'price_low') {
                return (Number(a.price) || 0) - (Number(b.price) || 0);
            }
            if (sortBy === 'price_high') {
                return (Number(b.price) || 0) - (Number(a.price) || 0);
            }
            return 0;
        });
    }, [products, debouncedSearchQuery, selectedCategory, maxDistance, coords, sortBy]);

    const shouldReduceMotion = useReducedMotion();
    const containerVariants = gridContainerVariants;
    const itemVariants = gridItemVariants;

    const itemListSchema = filteredProducts.length > 0
        ? itemListSEO(filteredProducts, isBrowse ? 'Discounted & Near-Expiry Products' : 'Featured Surplus Products')
        : null;
    const hasFilterQuery = Boolean(searchParams.get('q') || searchParams.get('category') || searchParams.get('page'));
    const homeFaqItems = CORE_FAQS.slice(0, 5);
    const homeSEO = isBrowse
        ? pageSEO({
            title: 'Browse Discounted Groceries & Near-Expiry Deals in Tamil Nadu | BYLOT',
            description: "Explore local discounts on groceries, milk, eggs, bread, bakery, vegetables, untouched food, and daily essentials from sellers near you on BYLOT.",
            path: '/browse',
            noindex: hasFilterQuery,
            structuredData: [
                breadcrumbSEO([{ name: 'Home', path: '/' }, { name: 'Browse', path: '/browse' }]),
                ...(itemListSchema ? [itemListSchema] : []),
            ],
        })
        : pageSEO({
            title: 'BYLOT – Discover Local Products, Exclusive Deals & Everyday Discounts',
            description: "BYLOT connects buyers and sellers through a location-based platform in Tamil Nadu. Discover discounted groceries, milk, eggs, bread, bakery, vegetables, and near-expiry deals nearby.",
            path: '/',
            structuredData: [
                ...(itemListSchema ? [itemListSchema] : []),
                faqSEO(homeFaqItems),
            ],
        });

        return (
        <PageTransition>
            <SEOHead {...homeSEO} />
            <div className="home-browsing-page">
                {/* ── Commercial Editorial Hero Banner (Figma Page 3 + Motion) ── */}
                <section className="hero commerce-hero">
                    <div className="container">
                        <div className="commerce-banner">
                            <motion.div
                                className="hero-text"
                                variants={heroContainerVariants}
                                initial={shouldReduceMotion ? false : 'hidden'}
                                animate="visible"
                            >
                                <motion.span className="commerce-kicker" variants={heroItemVariants}>
                                    TAMIL NADU&apos;S HYPERLOCAL CLEARANCE MARKET ·{' '}
                                    <span style={{ whiteSpace: 'nowrap' }}>1–35 KM PICKUP</span>
                                </motion.span>
                                <motion.h1 variants={heroItemVariants}>
                                    Discover Local Products,{' '}
                                    <span className="highlight">Exclusive Deals and Everyday Discounts.</span>
                                </motion.h1>
                                <motion.p variants={heroItemVariants}>
                                    <strong>BYLOT</strong> connects buyers and sellers through a location-based platform.
                                    Discover products at attractive prices, explore special offers and discounts, or list
                                    your own products to reach customers nearby.
                                </motion.p>

                                {/* Integrated Search Input */}
                                <motion.div className="hero-search-box hero-search-pill" variants={heroItemVariants}>
                                    <input
                                        type="text"
                                        aria-label="Search deals by product or store"
                                        placeholder="Search milk, bread, tomatoes, untouched food..."
                                        value={searchQuery}
                                        onChange={e => {
                                            setSearchQuery(e.target.value);
                                            if (currentPage !== 1) updatePageQueryParam(1);
                                        }}
                                        className="hero-search-input"
                                    />
                                    {searchQuery && (
                                        <button
                                            type="button"
                                            aria-label="Clear search"
                                            onClick={() => {
                                                setSearchQuery('');
                                                if (currentPage !== 1) updatePageQueryParam(1);
                                            }}
                                            className="hero-search-clear"
                                        >
                                            ✕
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        className="hero-search-go"
                                        onClick={() => {
                                            const el = document.getElementById('deals-results-heading');
                                            if (el) el.scrollIntoView({ behavior: 'smooth' });
                                        }}
                                    >
                                        Search Deals
                                    </button>
                                </motion.div>

                                <motion.div className="hero-buttons" variants={heroItemVariants}>
                                    <Button variant="primary" size="md" onClick={handleStartSelling}>
                                        Sell Surplus Stock
                                    </Button>
                                    <button
                                        type="button"
                                        className="btn btn-secondary"
                                        onClick={() => {
                                            const el = document.getElementById('how-it-works-section');
                                            if (el) el.scrollIntoView({ behavior: 'smooth' });
                                        }}
                                    >
                                        How Bylot Works
                                    </button>
                                    {!isInstalled && (
                                        <button
                                            type="button"
                                            className="btn btn-secondary"
                                            onClick={triggerInstall}
                                            aria-label="Add BYLOT web app to home screen"
                                        >
                                            Add to Home Screen
                                        </button>
                                    )}
                                </motion.div>

                                <motion.div className="commerce-trust-strip" variants={heroItemVariants}>
                                    <span className="commerce-trust-item">
                                        <span className="commerce-trust-check" aria-hidden="true">✓</span>
                                        Fresh Within Date &amp; Item ID
                                    </span>
                                    <span className="commerce-trust-item">
                                        <span className="commerce-trust-check" aria-hidden="true">✓</span>
                                        Direct Store Pickup
                                    </span>
                                    <span className="commerce-trust-item">
                                        <span className="commerce-trust-check" aria-hidden="true">✓</span>
                                        Zero Middleman Markup
                                    </span>
                                </motion.div>
                            </motion.div>

                            <motion.div
                                className="commerce-visual-card"
                                variants={heroVisualVariants}
                                initial={shouldReduceMotion ? false : 'hidden'}
                                animate="visible"
                                whileHover={shouldReduceMotion ? undefined : { y: -3, transition: FIGMA_SPRING }}
                            >
                                <img
                                    src="/hero-market.jpg"
                                    alt="Fresh near-expiry groceries, vegetables, bakery, and dairy discounts from local Tamil Nadu stores on Bylot"
                                    width="560"
                                    height="340"
                                    fetchPriority="high"
                                    decoding="async"
                                    onError={e => {
                                        e.currentTarget.onerror = null;
                                        e.currentTarget.src = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="560" height="340" viewBox="0 0 560 340"%3E%3Crect width="560" height="340" rx="12" fill="%23f2ece1"/%3E%3Ctext x="50%25" y="50%25" dominant-baseline="middle" text-anchor="middle" fill="%230f766e" font-family="sans-serif" font-size="22" font-weight="bold"%3EBylot Fresh Local Deals%3C/text%3E%3C/svg%3E';
                                    }}
                                />
                                <div className="commerce-visual-caption">
                                    <span className="commerce-live-label">
                                        <span className="commerce-live-dot" aria-hidden="true" />
                                        Live Deals · Fresh Within Best-Before Date
                                    </span>
                                    <span className="commerce-visual-tag">Up to 70% Off</span>
                                </div>
                            </motion.div>
                        </div>
                    </div>
                </section>

                {/* ── Main Browsing Area ───────────────────────────────────── */}
                <section className="browse-page container" style={{ paddingTop: '1rem' }}>
                    {/* Location bar (shown only when GPS is loading or not yet detected) */}
                    {!coords && (
                        <div className="location-bar">
                            {locationLoading ? (
                                <span className="loc-chip loc-chip--loading">🔄 Detecting your GPS location…</span>
                            ) : (
                                <span className="loc-chip loc-chip--off">
                                    📍 No Location Detected
                                    <button className="loc-chip-btn" onClick={requestLocation}>Enable GPS</button>
                                    <button className="loc-chip-btn" onClick={() => setShowCityPicker(p => !p)}>
                                        {showCityPicker ? 'Close Cities' : 'Select City'}
                                    </button>
                                </span>
                            )}
                        </div>
                    )}

                    {/* City picker dropdown */}
                    <AnimatePresence>
                        {showCityPicker && (
                            <motion.div
                                className="city-picker"
                                initial={{ opacity: 0, height: 0 }}
                                animate={{ opacity: 1, height: 'auto' }}
                                exit={{ opacity: 0, height: 0 }}
                            >
                                <span style={{ width: '100%', fontSize: '0.85rem', fontWeight: 'bold', color: 'var(--text-muted)' }}>
                                    Select a city in Tamil Nadu to surface local deals:
                                </span>
                                {PRESET_CITIES.map(city => (
                                    <button
                                        key={city.name}
                                        className="city-pill"
                                        onClick={() => {
                                            setManualLocation(city);
                                            setShowCityPicker(false);
                                        }}
                                    >
                                        {city.name}
                                    </button>
                                ))}
                            </motion.div>
                        )}
                    </AnimatePresence>

                    {/* Category Pills Bar (Figma Smart-Animate Tabs) */}
                    <div className="category-rail" role="tablist" aria-label="Filter deals by category">
                        {CATEGORIES.map(cat => {
                            const isActive = selectedCategory === cat;
                            return (
                                <motion.button
                                    key={cat}
                                    type="button"
                                    role="tab"
                                    aria-selected={isActive}
                                    whileTap={shouldReduceMotion ? undefined : { scale: 0.97 }}
                                    className={`category-pill${isActive ? ' active' : ''}`}
                                    onClick={() => {
                                        setSelectedCategory(cat);
                                        if (currentPage !== 1) updatePageQueryParam(1);
                                    }}
                                >
                                    {isActive && (
                                        <motion.span
                                            layoutId="homeCategoryActivePill"
                                            className="category-pill-bg"
                                            transition={shouldReduceMotion ? { duration: 0 } : FIGMA_SPRING}
                                        />
                                    )}
                                    <span className="category-pill-label">
                                        {cat === 'All' ? 'All Deals' : cat === 'Near Expiry' ? 'Expiring Soon' : cat}
                                    </span>
                                </motion.button>
                            );
                        })}
                    </div>

                    {/* Filter & Control Bar */}
                    <div className="browse-header">
                        {isAdmin && (
                            <div className="admin-mode-badge">🛡️ Admin Mode Enabled — Delete any listing directly</div>
                        )}

                        <div className="filter-bar">
                            <div className="filter-item search-container">
                                <span className="search-icon">🔍</span>
                                <input
                                    type="text"
                                    placeholder="Filter by keyword or store…"
                                    value={searchQuery}
                                    onChange={e => {
                                        setSearchQuery(e.target.value);
                                        if (currentPage !== 1) updatePageQueryParam(1);
                                    }}
                                    className="search-input"
                                />
                            </div>

                            <div className="filter-item category-container">
                                <span className="filter-icon">⚡</span>
                                <select
                                    value={selectedCategory}
                                    onChange={e => {
                                        setSelectedCategory(e.target.value);
                                        if (currentPage !== 1) updatePageQueryParam(1);
                                    }}
                                    className="category-select"
                                >
                                    {CATEGORIES.map(cat => (
                                        <option key={cat} value={cat}>
                                            {cat === 'Untouched Food' ? 'Untouched Food — Unbeatable Price' : cat}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div className="filter-item category-container">
                                <span className="filter-icon">🔃</span>
                                <select
                                    value={sortBy}
                                    onChange={e => {
                                        setSortBy(e.target.value);
                                        if (currentPage !== 1) updatePageQueryParam(1);
                                    }}
                                    className="category-select"
                                >
                                    {SORT_OPTIONS.map(opt => (
                                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                                    ))}
                                </select>
                            </div>

                            <div className="filter-item distance-container" style={{ minWidth: '200px' }}>
                                <div className="distance-label" style={{ display: 'flex', gap: '6px', alignItems: 'center', marginBottom: '4px' }}>
                                    <span className="location-icon">📍</span>
                                    <span style={{ fontSize: '0.85rem', fontWeight: 'bold' }}>Max Distance</span>
                                </div>
                                <div className="slider-wrapper" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <input
                                        type="range"
                                        min="1"
                                        max="35"
                                        value={maxDistance}
                                        onChange={e => {
                                            setMaxDistance(Number(e.target.value));
                                            if (currentPage !== 1) updatePageQueryParam(1);
                                        }}
                                        className="distance-slider"
                                        style={{
                                            background: `linear-gradient(to right,#0f766e 0%,#d97706 ${(maxDistance/35)*100}%,rgba(150,150,150,0.22) ${(maxDistance/35)*100}%,rgba(150,150,150,0.22) 100%)`
                                        }}
                                    />
                                    <span className="distance-value">{maxDistance} km</span>
                                </div>
                            </div>

                            <button
                                className="location-btn"
                                onClick={requestLocation}
                                disabled={locationLoading}
                                title="Locate deals near me"
                            >
                                <span className="target-icon">⌖</span>
                                {locationLoading ? 'Locating…' : 'GPS'}
                            </button>
                        </div>
                    </div>

                    {/* Results Counter */}
                    <div id="deals-results-heading" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                        <h3 style={{ fontSize: '1.4rem', fontWeight: '800' }}>
                            {selectedCategory === 'All'
                                ? 'All Live Deals'
                                : selectedCategory === 'Untouched Food'
                                    ? 'Untouched Food — Food at Unbeatable Price'
                                    : selectedCategory} ({filteredProducts.length})
                        </h3>
                        {(searchQuery || selectedCategory !== 'All' || sortBy !== 'recommended' || currentPage > 1) && (
                            <button
                                onClick={() => {
                                    setSearchQuery('');
                                    setSelectedCategory('All');
                                    setSortBy('recommended');
                                    if (currentPage !== 1) updatePageQueryParam(1);
                                }}
                                style={{ background: 'none', border: 'none', color: 'var(--primary)', cursor: 'pointer', fontWeight: 'bold', fontSize: '0.9rem' }}
                            >
                                Reset Filters ↺
                            </button>
                        )}
                    </div>

                    {/* Product Grid */}
                    {loadingProducts && products.length === 0 ? (
                        <div style={{ display: 'flex', justifyContent: 'center', padding: '4rem' }}>
                            <Loader />
                        </div>
                    ) : fetchError ? (
                        <div className="fetch-error-banner" role="alert" title={fetchError.message || ''}>
                            <span className="fetch-error-icon" aria-hidden="true">⚠️</span>
                            <div className="fetch-error-body">
                                <strong>
                                    {isOffline || fetchError.code === 'ENETUNREACH'
                                        ? 'You are currently offline'
                                        : fetchError.code === 'ETIMEDOUT'
                                            ? 'Request timed out'
                                            : "We can't reach Bylot right now"}
                                </strong>
                                <p>
                                    {isOffline || fetchError.code === 'ENETUNREACH'
                                        ? 'Check your internet connection. Deals will reload automatically when you reconnect.'
                                        : fetchError.code === 'ETIMEDOUT'
                                            ? 'The server took too long to respond. Please try again shortly.'
                                            : 'Check your internet connection and try again. If you are online, the Bylot service may be temporarily unavailable.'}
                                </p>
                            </div>
                            <button className="btn btn-primary" type="button" onClick={loadProducts}>
                                Try again
                            </button>
                        </div>
                    ) : (
                        <motion.div
                            className="listings-grid"
                            variants={containerVariants}
                            initial={shouldReduceMotion ? false : 'hidden'}
                            animate="visible"
                            style={{
                                opacity: loadingProducts ? 0.72 : 1,
                                transition: 'opacity 140ms ease',
                            }}
                        >
                            {filteredProducts.length > 0 ? (
                                filteredProducts.map(item => (
                                    <motion.div key={item.id} variants={itemVariants}>
                                        <ProductCard
                                            product={item}
                                            isAdmin={isAdmin}
                                            onAdminDelete={handleAdminDelete}
                                        />
                                    </motion.div>
                                ))
                            ) : (
                                <div style={{ width: '100%', gridColumn: '1 / -1', textAlign: 'center', padding: '4rem', background: 'var(--bg-glass)', borderRadius: 'var(--radius-lg)' }}>
                                    <p style={{ fontSize: '1.3rem', color: 'var(--text-muted)', marginBottom: '1rem' }}>
                                        No matching deals found for your current filters.
                                    </p>
                                    <button
                                        className="btn btn-primary"
                                        onClick={() => {
                                            setSearchQuery('');
                                            setSelectedCategory('All');
                                            setMaxDistance(35);
                                            if (currentPage !== 1) updatePageQueryParam(1);
                                        }}
                                    >
                                        Clear Filters & Show All Deals
                                    </button>
                                </div>
                            )}
                        </motion.div>
                    )}

                    {!(loadingProducts && products.length === 0) && !fetchError && (filteredProducts.length > 0 || currentPage > 1) && (
                        <Pagination
                            page={paginationMeta.page || currentPage}
                            totalPages={filteredProducts.length === 0 && currentPage === 1 ? 1 : (paginationMeta.totalPages || 1)}
                            totalItems={filteredProducts.length === 0 && currentPage === 1 ? 0 : Math.max(filteredProducts.length, Number(paginationMeta.total) || 0)}
                            pageSize={pageSize}
                            hasMore={filteredProducts.length === 0 && currentPage === 1 ? false : Boolean(paginationMeta.hasMore)}
                            approximate={Boolean(paginationMeta.approximate)}
                            loading={loadingProducts}
                            onPageChange={(nextPage) => {
                                updatePageQueryParam(nextPage);
                                const heading = document.getElementById('deals-results-heading');
                                if (heading) {
                                    heading.scrollIntoView({ behavior: 'smooth', block: 'start' });
                                }
                            }}
                            onPageSizeChange={(nextLimit) => {
                                setPageSize(nextLimit);
                                updatePageQueryParam(1);
                            }}
                        />
                    )}
                </section>

                {/* ── How Bylot Works Section ────────────────────────────── */}
                <section id="how-it-works-section" className="section how-it-works" style={{ paddingTop: '1.75rem', paddingBottom: '1.5rem' }}>
                    <div className="container">
                        <h2 className="section-title">How Bylot Works</h2>
                        <motion.div
                            className="steps-grid"
                            variants={containerVariants}
                            initial={shouldReduceMotion ? false : 'hidden'}
                            animate="visible"
                        >
                            <motion.div variants={itemVariants} style={{ height: '100%' }}>
                                <Card className="step-card" style={{ height: '100%' }}>
                                    <div className="step-icon">01</div>
                                    <div className="step-card-body">
                                        <h3>Sellers List Items</h3>
                                        <p>Local grocery stores, bakeries, dairies, and farms in Tamil Nadu publish near-expiry or surplus goods at discounted prices.</p>
                                    </div>
                                </Card>
                            </motion.div>
                            <motion.div variants={itemVariants} style={{ height: '100%' }}>
                                <Card className="step-card" style={{ height: '100%' }}>
                                    <div className="step-icon">02</div>
                                    <div className="step-card-body">
                                        <h3>Buyers Discover Nearby</h3>
                                        <p>Shoppers filter live deals by GPS radius (1–35 km), category, expiry window, and percentage discount.</p>
                                    </div>
                                </Card>
                            </motion.div>
                            <motion.div variants={itemVariants} style={{ height: '100%' }}>
                                <Card className="step-card" style={{ height: '100%' }}>
                                    <div className="step-icon">03</div>
                                    <div className="step-card-body">
                                        <h3>Direct Pickup &amp; Zero Markup</h3>
                                        <p>Coordinate pickup directly with local stores—discover attractive prices while cutting neighborhood food waste.</p>
                                    </div>
                                </Card>
                            </motion.div>
                        </motion.div>
                    </div>
                </section>

                {/* ── SEO / AEO / GEO Knowledge & Local Directory Hub ────── */}
                <section className="section seo-content-hub" aria-labelledby="bylot-guide-heading">
                    <div className="container">
                        <h2 id="bylot-guide-heading" className="section-title" style={{ marginBottom: '0.85rem' }}>
                            Bylot Tamil Nadu Marketplace Guide
                        </h2>
                        <div className="seo-hub-grid">
                            <article className="seo-info-card">
                                <h3>Why Bylot Connects Buyers &amp; Local Stores Directly</h3>
                                <p>
                                    <strong>Bylot</strong> is Tamil Nadu&apos;s hyperlocal surplus and near-expiry marketplace founded by <strong>Nagarjuna B V</strong>. Every day, trusted neighborhood supermarkets, dairies, bakeries, and caterers mark down safe, consumable stock before its best-before date.
                                </p>
                                <p>
                                    Instead of adding delivery commissions or middleman markups, Bylot highlights active, time-valid products still within their best-before date alongside each item&apos;s unique <strong>Item ID</strong>, original MRP, and store distance (1–35 km) so buyers save up to 70% directly with nearby merchants.
                                </p>
                                <div className="seo-inline-links">
                                    <Link to="/about" className="seo-pill-link">About Bylot</Link>
                                    <Link to="/sell" className="seo-pill-link">Sell Surplus Stock</Link>
                                    <Link to="/faq" className="seo-pill-link">Buyer &amp; Safety FAQ</Link>
                                    <Link to="/feedback" className="seo-pill-link">Share Feedback</Link>
                                </div>
                            </article>

                            <article className="seo-info-card">
                                <h3>Explore Local Deals Across Tamil Nadu Cities &amp; Categories</h3>
                                <p className="seo-sublead">
                                    Jump directly to hyperlocal discount hubs in your city or browse top surplus categories:
                                </p>
                                <div className="seo-link-group" aria-label="Tamil Nadu city deal pages">
                                    {TAMIL_NADU_CITIES.map(city => (
                                        <Link
                                            key={city.slug}
                                            to={`/location/${city.slug}`}
                                            className="seo-pill-link"
                                            title={`Near-expiry and surplus store deals in ${city.name}, Tamil Nadu`}
                                        >
                                            📍 {city.name}
                                        </Link>
                                    ))}
                                </div>
                                <div className="seo-link-group" style={{ marginTop: '0.6rem' }} aria-label="Bylot category deal pages">
                                    <Link to="/category/dairy" className="seo-pill-link">🥛 Dairy</Link>
                                    <Link to="/category/vegetables" className="seo-pill-link">🥦 Vegetables</Link>
                                    <Link to="/category/fruits" className="seo-pill-link">🍎 Fruits</Link>
                                    <Link to="/category/bakery" className="seo-pill-link">🍞 Bakery</Link>
                                    <Link to="/category/daily-essentials" className="seo-pill-link">⚡ Daily Essentials</Link>
                                    <Link to="/category/untouched-food" className="seo-pill-link">🍱 Untouched Food</Link>
                                    <Link to="/category/near-expiry" className="seo-pill-link">⏰ Near Expiry</Link>
                                    <Link to="/category/corporate-clearance" className="seo-pill-link">🏢 Corporate Clearance</Link>
                                </div>
                            </article>
                        </div>

                        <div className="seo-faq-box">
                            <div className="seo-faq-header">
                                <h3>Quick Answers About Bylot</h3>
                                <Link to="/faq" className="seo-faq-more">View all FAQs &rarr;</Link>
                            </div>
                            <div className="seo-faq-list">
                                {homeFaqItems.map((faq, idx) => (
                                    <details key={idx} className="faq-accordion-item" open={idx === 0}>
                                        <summary>{faq.question}</summary>
                                        <p>{faq.answer}</p>
                                    </details>
                                ))}
                            </div>
                        </div>
                    </div>
                </section>
            </div>
            <InstallAppModal isOpen={showGuideModal} onClose={closeGuideModal} isIos={isIos} />
        </PageTransition>
    );
};

export default Home;
