import React, { useState, useEffect, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import PageTransition from '../components/PageTransition';
import SEOHead from '../components/SEOHead';
import ProductCard from '../components/ProductCard';
import Pagination from '../components/Pagination';
import Loader from '../components/Loader';
import { fetchProductsPage } from '../api/backendApi';
import { categorySEO, slugToTitle, itemListSEO, CATEGORY_GUIDES, TAMIL_NADU_CITIES } from '../utils/seo';
import NotFound from './NotFound';
import '../styles/Browse.css';

const CATEGORY_SLUG_MAP = {
    'groceries': 'Daily Essentials',
    'daily-essentials': 'Daily Essentials',
    'near-expiry': 'Near Expiry',
    'discount-products': 'Discount Products',
    'dairy': 'Dairy',
    'vegetables': 'Vegetables',
    'fruits': 'Fruits',
    'bakery': 'Bakery',
    'untouched-food': 'Untouched Food',
    'corporate-clearance': 'Corporate Clearance'
};

const VALID_CATEGORY_SLUGS = [
    'groceries',
    'daily-essentials',
    'near-expiry',
    'discount-products',
    'dairy',
    'vegetables',
    'fruits',
    'bakery',
    'untouched-food',
    'corporate-clearance'
];

const Category = () => {
    const { slug } = useParams();
    const formattedSlug = (slug || '').toLowerCase();
    const isValidCategory = Boolean(CATEGORY_SLUG_MAP[formattedSlug] || VALID_CATEGORY_SLUGS.includes(formattedSlug));
    const categoryName = CATEGORY_SLUG_MAP[formattedSlug] || slugToTitle(formattedSlug);

    const [products, setProducts] = useState([]);
    const [paginationMeta, setPaginationMeta] = useState({ page: 1, totalPages: 1, total: 0, hasMore: false, approximate: false });
    const [currentPage, setCurrentPage] = useState(1);
    const [pageSize, setPageSize] = useState(12);
    const [loading, setLoading] = useState(true);
    const [fetchError, setFetchError] = useState(null);

    const loadCategoryProducts = useCallback(async () => {
        setLoading(true);
        setFetchError(null);
        try {
            const result = await fetchProductsPage({
                page: currentPage,
                limit: pageSize,
                category: formattedSlug,
            });
            const items = Array.isArray(result?.items) ? result.items : [];
            setProducts(items);
            setPaginationMeta(result?.meta || { page: currentPage, totalPages: 1, total: items.length, hasMore: false, approximate: false });
        } catch (err) {
            console.error('Error fetching category products:', err);
            setFetchError(err.message || 'Unable to load category deals.');
            setProducts([]);
        } finally {
            setLoading(false);
        }
    }, [formattedSlug, currentPage, pageSize]);

    useEffect(() => {
        setCurrentPage(1);
    }, [formattedSlug]);

    useEffect(() => {
        loadCategoryProducts();
    }, [loadCategoryProducts]);

    const totalPages = Math.max(1, Number(paginationMeta.totalPages) || 1);
    const pagedProducts = products;

    const seoProps = categorySEO(categoryName, formattedSlug, products.length);

    if (!isValidCategory) {
        return <NotFound />;
    }

    if (products.length > 0) {
        seoProps.structuredData = [
            seoProps.structuredData,
            itemListSEO(products, `${categoryName} Products on Bylot`)
        ];
    }

    return (
        <PageTransition>
            <SEOHead {...seoProps} />
            <div className="container" style={{ padding: '2rem 1rem', minHeight: '80vh' }}>
                <nav aria-label="Breadcrumb" style={{ marginBottom: '1.5rem', fontSize: '0.9rem', color: 'var(--text-muted)' }}>
                    <Link to="/" style={{ color: 'var(--primary)', textDecoration: 'none' }}>Home</Link>
                    <span style={{ margin: '0 0.5rem' }}>/</span>
                    <Link to="/browse" style={{ color: 'var(--primary)', textDecoration: 'none' }}>Categories</Link>
                    <span style={{ margin: '0 0.5rem' }}>/</span>
                    <span style={{ fontWeight: 600 }}>{categoryName}</span>
                </nav>

                <header style={{ marginBottom: '2rem' }}>
                    <h1 className="section-title" style={{ fontSize: '2.25rem', marginBottom: '0.5rem' }}>
                        {categoryName} Deals &amp; Near-Expiry Items
                    </h1>
                    <p style={{ color: 'var(--text-muted)', fontSize: '1.05rem', maxWidth: '800px', lineHeight: '1.6' }}>
                        Explore verified surplus stock, discounted {categoryName.toLowerCase()}, and near-expiry essentials from local sellers. Save up to 70% off MRP while preventing food waste in your community.
                    </p>
                </header>

                {loading ? (
                    <Loader />
                ) : fetchError ? (
                    <div className="fetch-error-banner" role="alert">
                        <span className="fetch-error-icon" aria-hidden="true">⚠️</span>
                        <div className="fetch-error-body">
                            <strong>Couldn't load {categoryName} deals</strong>
                            <p>{fetchError}</p>
                        </div>
                        <button className="btn btn-primary" type="button" onClick={loadCategoryProducts}>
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
                        <h3>No items listed in {categoryName} right now.</h3>
                        <p style={{ color: 'var(--text-muted)', marginTop: '0.5rem' }}>
                            Check back soon or browse all deals across other categories.
                        </p>
                        <div style={{ marginTop: '1.5rem' }}>
                            <Link to="/browse" className="btn btn-primary">Browse All Deals</Link>
                        </div>
                    </div>
                )}

                <section className="card" style={{ padding: '1.5rem', marginTop: '2rem', borderRadius: '12px' }} aria-label={`${categoryName} buying guide`}>
                    <h2 style={{ fontSize: '1.2rem', color: 'var(--primary)', marginBottom: '0.5rem' }}>
                        About {categoryName} Deals on Bylot Tamil Nadu
                    </h2>
                    <p style={{ color: 'var(--text-main)', lineHeight: '1.62', fontSize: '0.94rem', marginBottom: '0.6rem' }}>
                        {CATEGORY_GUIDES[formattedSlug]?.summary || `Shop verified discounted ${categoryName.toLowerCase()} listed directly by neighborhood merchants across Tamil Nadu.`}
                    </p>
                    <p style={{ color: 'var(--text-muted)', lineHeight: '1.55', fontSize: '0.88rem', marginBottom: '0.9rem' }}>
                        <strong>Buyer tip:</strong> {CATEGORY_GUIDES[formattedSlug]?.tip || 'Review each listing’s Item ID, MRP comparison, and expiry date before pickup.'}
                    </p>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                        {TAMIL_NADU_CITIES.slice(0, 6).map(city => (
                            <Link
                                key={city.slug}
                                to={`/location/${city.slug}`}
                                style={{
                                    padding: '0.28rem 0.65rem',
                                    borderRadius: '999px',
                                    background: 'var(--primary-soft)',
                                    color: 'var(--primary)',
                                    fontWeight: 700,
                                    fontSize: '0.78rem',
                                    textDecoration: 'none',
                                }}
                            >
                                {city.name} {categoryName}
                            </Link>
                        ))}
                    </div>
                </section>
            </div>
        </PageTransition>
    );
};

export default Category;
