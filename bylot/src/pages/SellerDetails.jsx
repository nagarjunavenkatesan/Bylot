import React from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import Button from '../components/Button';
import PageTransition from '../components/PageTransition';
import ProductCard from '../components/ProductCard';
import SEOHead from '../components/SEOHead';
import { sellerSEO, pageSEO } from '../utils/seo';
import { fetchProductsPage } from '../api/backendApi';
import { FIGMA_EASE } from '../utils/motionPresets';
import '../styles/SellerDetails.css';
import NotFound from './NotFound';

const SellerDetails = () => {
    const { id } = useParams();
    const navigate = useNavigate();
    const shouldReduceMotion = useReducedMotion();
    const [seller, setSeller] = React.useState(null);
    const [sellerProducts, setSellerProducts] = React.useState([]);
    const [loading, setLoading] = React.useState(true);
    const [error, setError] = React.useState(null);

    React.useEffect(() => {
        let mounted = true;
        fetchProductsPage({ sellerId: id, limit: 12 })
            .then(result => {
                if (!mounted) return;
                const list = Array.isArray(result?.items) ? result.items : [];
                const product = list[0];
                if (!product) throw new Error('Seller not found');
                setSellerProducts(list);
                setSeller({
                    displayName: product.seller_name || 'BYLOT Local Seller',
                    joined: 'BYLOT Local Storefront',
                    location: product.location || product.city || 'Tamil Nadu',
                    mapUrl: product.mapUrl || null,
                    phone: product.seller_phone || null,
                    description: `Active discounted and near-expiry product listings from ${product.seller_name || 'this local seller'} on BYLOT.`,
                    image: '/bylot-logo.png',
                });
            })
            .catch(err => {
                if (mounted) setError(err.message);
            })
            .finally(() => {
                if (mounted) setLoading(false);
            });
        return () => { mounted = false; };
    }, [id]);

    const seoProps = seller
        ? sellerSEO({ ...seller, id, store_name: seller.displayName })
        : pageSEO({ title: 'Seller Profile', path: `/seller/${id}` });

    if (loading) {
        return (
            <PageTransition>
                <SEOHead {...seoProps} />
                <div className="container" style={{ padding: '4rem', textAlign: 'center' }}><div className="loader"></div></div>
            </PageTransition>
        );
    }

    if (error || !seller) {
        return <NotFound />;
    }

    return (
        <PageTransition>
            <SEOHead {...seoProps} />
            <div className="seller-details-page container">
                <nav aria-label="Breadcrumb" style={{ marginBottom: '1rem', fontSize: '0.9rem', color: 'var(--text-muted)' }}>
                    <Link to="/" style={{ color: 'var(--primary)', textDecoration: 'none' }}>Home</Link>
                    <span style={{ margin: '0 0.5rem' }}>/</span>
                    <Link to="/browse" style={{ color: 'var(--primary)', textDecoration: 'none' }}>Stores</Link>
                    <span style={{ margin: '0 0.5rem' }}>/</span>
                    <span style={{ fontWeight: 600 }}>{seller.displayName}</span>
                </nav>
                <Button variant="secondary" onClick={() => navigate(-1)} className="back-btn">&larr; Back</Button>
                <motion.div
                    className="seller-card"
                    initial={shouldReduceMotion ? false : { opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.35, ease: FIGMA_EASE }}
                >
                    <div className="seller-header">
                        <img
                            src={seller.image}
                            alt={`${seller.displayName} storefront on BYLOT`}
                            className="seller-image"
                            width="72"
                            height="72"
                            loading="lazy"
                            decoding="async"
                        />
                        <div className="seller-info">
                            <h1>{seller.displayName}</h1>
                            <p className="location">
                                {seller.location}
                                {seller.mapUrl && /^https?:\/\//i.test(seller.mapUrl) && (
                                    <>
                                        {' · '}
                                        <a
                                            href={seller.mapUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            style={{ color: 'var(--primary)', fontWeight: 700, textDecoration: 'underline' }}
                                        >
                                            Open in Google Maps ↗
                                        </a>
                                    </>
                                )}
                            </p>
                            {seller.phone && (
                                <p style={{ margin: '0.25rem 0', fontWeight: 700 }}>
                                    Phone:{' '}
                                    <a
                                        href={`tel:${String(seller.phone).replace(/[^\d+\-()\s]/g, '')}`}
                                        style={{ color: 'var(--primary)', textDecoration: 'underline' }}
                                    >
                                        {seller.phone}
                                    </a>
                                </p>
                            )}
                            <div className="rating"><span className="star">✓</span> {seller.joined}</div>
                        </div>
                    </div>
                    <div className="seller-body">
                        <h3>About Store</h3>
                        <p>{seller.description}</p>
                        <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginTop: '0.6rem' }}>
                            Browse this store&apos;s active discounted listings below and check product details for direct pickup coordination.
                        </p>
                    </div>
                </motion.div>

                {sellerProducts.length > 0 && (
                    <section style={{ marginTop: '2rem' }} aria-label={`Active deals from ${seller.displayName}`}>
                        <h2 className="section-title" style={{ textAlign: 'left', fontSize: '1.35rem', marginBottom: '1rem' }}>
                            Active Deals from {seller.displayName} ({sellerProducts.length})
                        </h2>
                        <div className="listings-grid">
                            {sellerProducts.map(item => (
                                <ProductCard key={item.id} product={item} />
                            ))}
                        </div>
                    </section>
                )}
            </div>
        </PageTransition>
    );
};

export default SellerDetails;
