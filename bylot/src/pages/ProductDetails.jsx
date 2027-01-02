import React from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import Button from '../components/Button';
import PageTransition from '../components/PageTransition';
import { fetchProductById, deleteProduct, adminDeleteProduct, apiRequest } from '../api/backendApi';
import SEOHead from '../components/SEOHead';
import { productSEO, pageSEO, breadcrumbSEO } from '../utils/seo';
import '../styles/ProductDetails.css';
import { getProductPricing } from '../utils/pricing';
import { useAuth } from '../context/AuthContext';
import { useDialog } from '../context/DialogContext';
import NotFound from './NotFound';

const ProductDetails = () => {
    const { id } = useParams();
    const navigate = useNavigate();
    const { user: currentUser } = useAuth();
    const { showAlert, showConfirm } = useDialog();
    const [product, setProduct] = React.useState(null);
    const [loading, setLoading] = React.useState(true);
    const [deleting, setDeleting] = React.useState(false);
    const [errorInfo, setErrorInfo] = React.useState(null);
    const [retryTick, setRetryTick] = React.useState(0);

    React.useEffect(() => {
        let isMounted = true;
        setLoading(true);
        setErrorInfo(null);
        fetchProductById(id)
            .then(data => {
                if (isMounted) {
                    if (!data) setErrorInfo({ message: 'Product not found', retryable: false });
                    else setProduct(data);
                }
            })
            .catch(err => {
                if (isMounted) {
                    const retryable = Boolean(
                        err?.code === 'ETIMEDOUT' ||
                        err?.code === 'ENETUNREACH' ||
                        (typeof err?.status === 'number' && err.status >= 500)
                    );
                    setErrorInfo({
                        message: err.message || 'Product not found',
                        retryable,
                    });
                }
            })
            .finally(() => {
                if (isMounted) setLoading(false);
            });
        return () => { isMounted = false; };
    }, [id, retryTick]);

    const seoProps = product ? productSEO(product) : pageSEO({ title: 'Product Details', path: `/product/${id}` });

    if (product) {
        const catName = product.category || 'Daily Essentials';
        const catSlug = catName.toLowerCase().replace(/\s+/g, '-');
        const bSEO = breadcrumbSEO([
            { name: 'Home', path: '/' },
            { name: catName, path: `/category/${catSlug}` },
            { name: product.name, path: `/product/${product.id}` }
        ]);
        seoProps.structuredData = [seoProps.structuredData, bSEO];
    }

    if (loading) {
        return (
            <PageTransition>
                <SEOHead title="Loading Product | Bylot" />
                <div style={{ padding: '4rem', textAlign: 'center' }}><div className="loader"></div></div>
            </PageTransition>
        );
    }

    if (errorInfo?.retryable) {
        return (
            <PageTransition>
                <SEOHead title="Connection Issue | Bylot" noindex />
                <div className="container" style={{ padding: '3rem 1rem', minHeight: '60vh' }}>
                    <div className="fetch-error-banner" role="alert">
                        <span className="fetch-error-icon" aria-hidden="true">⚠️</span>
                        <div className="fetch-error-body">
                            <strong>Unable to load product details</strong>
                            <p>{errorInfo.message}</p>
                        </div>
                        <button className="btn btn-primary" type="button" onClick={() => setRetryTick((t) => t + 1)}>
                            Try again
                        </button>
                    </div>
                </div>
            </PageTransition>
        );
    }

    if (errorInfo || !product) {
        return <NotFound />;
    }

    const pricing = getProductPricing(product);
    const isAdmin = currentUser?.role === 'admin';
    const isOwner = Boolean(
        currentUser &&
        (currentUser.role === 'seller' || currentUser.role === 'admin') &&
        (
            Number(currentUser.id) === Number(product.seller_user_id) ||
            Number(currentUser.id) === Number(product.seller_id) ||
            (currentUser.seller_id != null && Number(currentUser.seller_id) === Number(product.seller_id))
        )
    );

    const handleDelete = async () => {
        if (deleting) return;
        const confirmed = await showConfirm('Are you sure you want to delete this item?', {
            title: 'Delete Item',
            variant: 'danger',
            confirmText: 'Delete',
            cancelText: 'Cancel',
        });
        if (!confirmed) return;
        setDeleting(true);
        try {
            if (isAdmin) await adminDeleteProduct(id);
            else await deleteProduct(id);
            await showAlert('Item deleted successfully.', { title: 'Item Deleted', variant: 'success' });
            navigate('/');
        } catch (err) {
            await showAlert(`Error deleting item: ${err.message}`, { title: 'Could Not Delete Item', variant: 'danger' });
        } finally {
            setDeleting(false);
        }
    };

    const handleShare = async () => {
        if (navigator.share) {
            try { await navigator.share({ title: product.name, text: `Check out ${product.name} on Bylot!`, url: window.location.href }); }
            catch (err) {
                console.error('Share failed:', err);
            }
        } else {
            try {
                await navigator.clipboard.writeText(window.location.href);
                await showAlert('Link copied to clipboard!', { title: 'Link Copied', variant: 'success' });
            } catch (err) {
                console.error('Clipboard write failed:', err);
            }
        }
    };

    return (
        <PageTransition>
            <SEOHead {...seoProps} />
            <div className="product-details-page container">
                <nav aria-label="Breadcrumb" style={{ marginBottom: '1.25rem', fontSize: '0.9rem', color: 'var(--text-muted)' }}>
                    <Link to="/" style={{ color: 'var(--primary)', textDecoration: 'none' }}>Home</Link>
                    <span style={{ margin: '0 0.5rem' }}>/</span>
                    <Link to={`/category/${(product.category || 'daily-essentials').toLowerCase().replace(/\s+/g, '-')}`} style={{ color: 'var(--primary)', textDecoration: 'none' }}>
                        {product.category || 'Daily Essentials'}
                    </Link>
                    <span style={{ margin: '0 0.5rem' }}>/</span>
                    <span style={{ fontWeight: 600 }}>{product.name}</span>
                </nav>
                <div className="details-grid">
                    <div className="product-image-section">
                        <img
                            src={product.image || '/hero-market.jpg'}
                            alt={product.name ? `${product.name} - Near-Expiry Product Deal on BYLOT` : 'Product Image'}
                            className="main-image"
                            width="500"
                            height="400"
                            loading="eager"
                            fetchPriority="high"
                            decoding="async"
                            onError={e => { e.currentTarget.onerror = null; e.currentTarget.src = '/hero-market.jpg'; }}
                        />
                    </div>
                    <div className="product-info-section">
                        <div className="product-header">
                            <div>
                                <span style={{ fontSize: '0.85rem', fontWeight: '800', color: 'var(--primary)', background: 'var(--primary-soft)', padding: '3px 10px', borderRadius: '8px', display: 'inline-block', marginBottom: '0.5rem' }}>
                                    Item ID: {product.product_item_id || `#${product.id}`}
                                </span>
                                <h1>{product.name}</h1>
                            </div>
                            <span className="expiry-badge">Expires: {product.expiry}</span>
                        </div>
                        <div className="price-block">
                            <span className="current-price-lg">{pricing.formattedSelling || `₹${product.price}`}</span>
                            {pricing.hasSavings && (
                                <span className="original-price-lg">{pricing.formattedMrp}</span>
                            )}
                        </div>
                        {pricing.hasSavings && (
                            <p className="savings-badge savings-badge-lg" aria-label={pricing.ariaLabel}>
                                {pricing.savingsLabel}
                            </p>
                        )}
                        <div className="info-row">
                            <span className="label">Item ID:</span>
                            <span className="value" style={{ fontWeight: '800', color: 'var(--primary)' }}>{product.product_item_id || `#${product.id}`}</span>
                        </div>
                        <div className="info-row">
                            <span className="label">Location:</span>
                            <span className="value" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.5rem' }}>
                                <span>{product.location || 'Not specified'}</span>
                                {product.mapUrl && /^https?:\/\//i.test(product.mapUrl) && (
                                    <a
                                        href={product.mapUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        style={{ color: 'var(--primary)', fontWeight: 700, textDecoration: 'underline' }}
                                    >
                                        Open in Google Maps ↗
                                    </a>
                                )}
                            </span>
                        </div>
                        {product.seller_phone && (
                            <div className="info-row">
                                <span className="label">Phone:</span>
                                <span className="value">
                                    <a
                                        href={`tel:${String(product.seller_phone).replace(/[^\d+\-()\s]/g, '')}`}
                                        style={{ color: 'var(--primary)', fontWeight: 700, textDecoration: 'underline' }}
                                    >
                                        {product.seller_phone}
                                    </a>
                                </span>
                            </div>
                        )}
                        <div className="info-row">
                            <span className="label">Seller:</span>
                            <span className="value">
                                {product.seller_id ? (
                                    <Link to={`/seller/${product.seller_id}`} style={{ color: 'var(--primary)', fontWeight: 700, textDecoration: 'underline' }}>
                                        {product.seller_name || 'View Seller Storefront'}
                                    </Link>
                                ) : (
                                    product.seller_name || 'Local Seller'
                                )}
                            </span>
                        </div>
                        <div className="description-block">
                            <h3>Description</h3>
                            <p>{product.description || 'No description provided.'}</p>
                        </div>
                        <div className="action-buttons">
                            {(isOwner || isAdmin) ? (
                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', width: '100%' }}>
                                    <Button variant="outline" onClick={() => navigate(`/edit-item/${id}`)}>Edit Item</Button>
                                    <Button variant="danger" onClick={handleDelete} disabled={deleting}>{deleting ? 'Deleting...' : 'Delete Item'}</Button>
                                </div>
                            ) : (
                                <div style={{ display: 'grid', gridTemplateColumns: product.seller_phone ? '1fr 1fr' : '1fr', gap: '0.75rem', width: '100%' }}>
                                    {product.seller_phone && (
                                        <a
                                            href={`tel:${String(product.seller_phone).replace(/[^\d+\-()\s]/g, '')}`}
                                            className="btn btn-primary btn-lg w-full"
                                            style={{ textDecoration: 'none' }}
                                        >
                                            Call Seller
                                        </a>
                                    )}
                                    <Button variant={product.seller_phone ? 'outline' : 'primary'} size="lg" className="w-full" onClick={() => product.seller_id && navigate(`/seller/${product.seller_id}`)}>Contact Seller</Button>
                                </div>
                            )}
                            <Button variant="outline" size="lg" className="w-full" onClick={handleShare}>Share</Button>
                        </div>
                    </div>
                </div>
                <nav aria-label="Explore related deals" style={{ marginTop: '2rem', paddingTop: '1.25rem', borderTop: '1px solid var(--border)', display: 'flex', flexWrap: 'wrap', gap: '0.65rem', fontSize: '0.9rem' }}>
                    <Link to={`/category/${(product.category || 'daily-essentials').toLowerCase().replace(/\s+/g, '-')}`} className="btn btn-outline btn-sm">
                        More {product.category || 'Daily Essentials'} Deals
                    </Link>
                    <Link to="/browse" className="btn btn-outline btn-sm">Browse All Tamil Nadu Deals</Link>
                    <Link to="/faq" className="btn btn-outline btn-sm">Buyer &amp; Expiry Safety FAQ</Link>
                </nav>
            </div>
        </PageTransition>
    );
};

export default ProductDetails;
