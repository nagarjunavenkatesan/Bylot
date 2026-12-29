import React, { useState, useEffect, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import PageTransition from '../components/PageTransition';
import SEOHead from '../components/SEOHead';
import ProductCard from '../components/ProductCard';
import Pagination from '../components/Pagination';
import Loader from '../components/Loader';
import { fetchProductsPage } from '../api/backendApi';
import { locationSEO, slugToTitle, itemListSEO } from '../utils/seo';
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
    const [currentPage, setCurrentPage] = useState(1);
    const [pageSize, setPageSize] = useState(12);
    const [loading, setLoading] = useState(true);
    const [fetchError, setFetchError] = useState(null);

    const loadLocationProducts = useCallback(async () => {
        setLoading(true);
        setFetchError(null);
        try {
            const result = await fetchProductsPage({ page: 1, limit: 50 });
            const allProducts = Array.isArray(result?.items) ? result.items : [];
            const filtered = allProducts.filter(p => {
                if (!p) return false;
                const locMatch = !p.location || p.location.toLowerCase().includes(citySlug) || citySlug.includes((p.location || '').toLowerCase());
                const catMatch = !categoryName || (p.category && p.category.toLowerCase() === categoryName.toLowerCase());
                return locMatch && catMatch;
            });
            setProducts(filtered);
        } catch (err) {
            console.error('Error fetching location products:', err);
            setFetchError(err.message || 'Unable to load location deals.');
            setProducts([]);
        } finally {
            setLoading(false);
        }
    }, [citySlug, categoryName]);

    useEffect(() => {
        setCurrentPage(1);
        loadLocationProducts();
    }, [loadLocationProducts]);

    const totalPages = Math.max(1, Math.ceil(products.length / pageSize));
    const pagedProducts = products.slice((currentPage - 1) * pageSize, currentPage * pageSize);

    const seoProps = locationSEO(cityName, citySlug, categoryName);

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
                        Browse hyperlocal deals, near-expiry food items, bakery surplus, and discounted provisions from verified local vendors in {cityName}.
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
                            page={currentPage}
                            totalPages={totalPages}
                            totalItems={products.length}
                            pageSize={pageSize}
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
            </div>
        </PageTransition>
    );
};

export default Location;
