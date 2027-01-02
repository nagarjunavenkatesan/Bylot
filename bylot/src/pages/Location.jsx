import React, { useState, useEffect, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import PageTransition from '../components/PageTransition';
import SEOHead from '../components/SEOHead';
import ProductCard from '../components/ProductCard';
import Pagination from '../components/Pagination';
import Loader from '../components/Loader';
import { fetchProductsPage } from '../api/backendApi';
import { locationSEO, slugToTitle, itemListSEO, TAMIL_NADU_CITIES } from '../utils/seo';
import NotFound from './NotFound';
import '../styles/Browse.css';

const VALID_CITIES = [
    'chennai',
    'coimbatore',
    'madurai',
    'trichy',
    'salem',
    'tirunelveli',
    'erode',
    'vellore',
    'thanjavur',
    'thoothukudi',
];

const Location = () => {
    const { city, category } = useParams();
    const citySlug = (city || 'chennai').toLowerCase();
    const isValidCity = VALID_CITIES.includes(citySlug);
    const cityName = slugToTitle(citySlug);
    const categoryName = category ? slugToTitle(category) : '';

    const [products, setProducts] = useState([]);
    const [paginationMeta, setPaginationMeta] = useState({ page: 1, totalPages: 1, total: 0, hasMore: false, approximate: false });
    const [currentPage, setCurrentPage] = useState(1);
    const [pageSize, setPageSize] = useState(12);
    const [loading, setLoading] = useState(true);
    const [fetchError, setFetchError] = useState(null);

    const loadLocationProducts = useCallback(async () => {
        setLoading(true);
        setFetchError(null);
        try {
            const result = await fetchProductsPage({
                page: currentPage,
                limit: pageSize,
                city: citySlug,
                ...(category ? { category: category.toLowerCase() } : {}),
            });
            const items = Array.isArray(result?.items) ? result.items : [];
            setProducts(items);
            setPaginationMeta(result?.meta || { page: currentPage, totalPages: 1, total: items.length, hasMore: false, approximate: false });
        } catch (err) {
            console.error('Error fetching location products:', err);
            setFetchError(err.message || 'Unable to load location deals.');
            setProducts([]);
        } finally {
            setLoading(false);
        }
    }, [citySlug, category, currentPage, pageSize]);

    useEffect(() => {
        setCurrentPage(1);
    }, [citySlug, category]);

    useEffect(() => {
        loadLocationProducts();
    }, [loadLocationProducts]);

    const totalPages = Math.max(1, Number(paginationMeta.totalPages) || 1);
    const pagedProducts = products;

    const seoProps = locationSEO(cityName, citySlug, categoryName);
    if (category && !loading && !fetchError && products.length === 0) {
        seoProps.noindex = true;
        seoProps.robots = 'noindex, follow';
    }

    if (!isValidCity) {
        return <NotFound />;
    }

    if (products.length > 0) {
        const itemSchema = itemListSEO(products, `Discounted Items in ${cityName}`);
        if (Array.isArray(seoProps.structuredData)) {
            seoProps.structuredData.push(itemSchema);
        } else if (seoProps.structuredData) {
            seoProps.structuredData = [seoProps.structuredData, itemSchema];
        }
    }

    return (
        <PageTransition>
            <SEOHead {...seoProps} />
            <div className="container" style={{ padding: '2rem 1rem', minHeight: '80vh' }}>
                <nav aria-label="Breadcrumb" style={{ marginBottom: '1.5rem', fontSize: '0.9rem', color: 'var(--text-muted)' }}>
                    <Link to="/" style={{ color: 'var(--primary)', textDecoration: 'none' }}>Home</Link>
                    <span style={{ margin: '0 0.5rem' }}>/</span>
                    <Link to="/browse" style={{ color: 'var(--primary)', textDecoration: 'none' }}>Locations</Link>
                    <span style={{ margin: '0 0.5rem' }}>/</span>
                    <Link to={`/location/${citySlug}`} style={{ color: 'var(--primary)', textDecoration: 'none' }}>{cityName}</Link>
                    {categoryName && (
                        <>
                            <span style={{ margin: '0 0.5rem' }}>/</span>
                            <span style={{ fontWeight: 600 }}>{categoryName}</span>
                        </>
                    )}
                </nav>

                <header style={{ marginBottom: '2rem' }}>
                    <h1 className="section-title" style={{ fontSize: '2.25rem', marginBottom: '0.5rem' }}>
                        {categoryName ? `${categoryName} in ${cityName}` : `Near-Expiry & Discount Stores in ${cityName}`}
                    </h1>
                    <p style={{ color: 'var(--text-muted)', fontSize: '1.05rem', maxWidth: '800px', lineHeight: '1.6' }}>
                        Browse local deals, near-expiry groceries, milk, bakery surplus, and everyday discounts from sellers in {cityName}.
                    </p>
                </header>

                {loading ? (
                    <Loader />
                ) : fetchError ? (
                    <div className="fetch-error-banner" role="alert">
                        <span className="fetch-error-icon" aria-hidden="true">⚠️</span>
                        <div className="fetch-error-body">
                            <strong>Couldn't load deals for {cityName}</strong>
                            <p>{fetchError}</p>
                        </div>
                        <button className="btn btn-primary" type="button" onClick={loadLocationProducts}>
                            Try again
                        </button>
                    </div>
                ) : products.length > 0 ? (
                    <>
                        <div className="listings-grid">
                            {pagedProducts.map(product => (
                                <ProductCard key={product.id} product={product} />
                            ))}
                        </div>
                        <Pagination
                            page={paginationMeta.page || currentPage}
                            totalPages={totalPages}
                            totalItems={Math.max(products.length, Number(paginationMeta.total) || 0)}
                            pageSize={pageSize}
                            hasMore={Boolean(paginationMeta.hasMore)}
                            approximate={Boolean(paginationMeta.approximate)}
                            onPageChange={(nextPage) => {
                                setCurrentPage(nextPage);
                                window.scrollTo({ top: 0, behavior: 'smooth' });
                            }}
                            onPageSizeChange={(nextLimit) => {
                                setPageSize(nextLimit);
                                setCurrentPage(1);
                            }}
                        />
                    </>
                ) : (
                    <div className="card" style={{ padding: '3rem', textAlign: 'center' }}>
                        <h3>No active listings found for {cityName}{categoryName ? ` (${categoryName})` : ''}.</h3>
                        <p style={{ color: 'var(--text-muted)', marginTop: '0.5rem' }}>
                            Browse nearby deals across all available locations on Bylot.
                        </p>
                        <div style={{ marginTop: '1.5rem' }}>
                            <Link to="/browse" className="btn btn-primary">Explore All Locations</Link>
                        </div>
                    </div>
                )}

                <section className="card" style={{ padding: '1.5rem', marginTop: '2rem', borderRadius: '12px' }} aria-label={`${cityName} marketplace overview`}>
                    <h2 style={{ fontSize: '1.2rem', color: 'var(--primary)', marginBottom: '0.5rem' }}>
                        Near-Expiry &amp; Surplus Store Deals in {cityName}, Tamil Nadu
                    </h2>
                    <p style={{ color: 'var(--text-main)', lineHeight: '1.62', fontSize: '0.94rem', marginBottom: '0.75rem' }}>
                        Shoppers in {cityName} ({TAMIL_NADU_CITIES.find(c => c.slug === citySlug)?.areaHint || `${cityName} local neighborhoods`}) can save 30% to 70% off MRP on groceries, dairy, fresh fruits, vegetables, bakery surplus, and untouched food directly from nearby shops without delivery markups.
                    </p>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', marginBottom: '0.65rem' }}>
                        <Link to={`/location/${citySlug}/dairy`} style={{ padding: '0.28rem 0.65rem', borderRadius: '999px', background: 'var(--primary-soft)', color: 'var(--primary)', fontWeight: 700, fontSize: '0.78rem', textDecoration: 'none' }}>{cityName} Dairy</Link>
                        <Link to={`/location/${citySlug}/bakery`} style={{ padding: '0.28rem 0.65rem', borderRadius: '999px', background: 'var(--primary-soft)', color: 'var(--primary)', fontWeight: 700, fontSize: '0.78rem', textDecoration: 'none' }}>{cityName} Bakery</Link>
                        <Link to={`/location/${citySlug}/vegetables`} style={{ padding: '0.28rem 0.65rem', borderRadius: '999px', background: 'var(--primary-soft)', color: 'var(--primary)', fontWeight: 700, fontSize: '0.78rem', textDecoration: 'none' }}>{cityName} Vegetables</Link>
                        <Link to={`/location/${citySlug}/untouched-food`} style={{ padding: '0.28rem 0.65rem', borderRadius: '999px', background: 'var(--primary-soft)', color: 'var(--primary)', fontWeight: 700, fontSize: '0.78rem', textDecoration: 'none' }}>{cityName} Untouched Food</Link>
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                        {TAMIL_NADU_CITIES.filter(c => c.slug !== citySlug).slice(0, 6).map(other => (
                            <Link key={other.slug} to={`/location/${other.slug}`} style={{ fontSize: '0.8rem', color: 'var(--text-muted)', textDecoration: 'underline' }}>
                                {other.name}
                            </Link>
                        ))}
                    </div>
                </section>
            </div>
        </PageTransition>
    );
};

export default Location;
