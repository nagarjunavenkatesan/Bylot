import React from 'react';
import { Link } from 'react-router-dom';
import PageTransition from '../components/PageTransition';
import SEOHead from '../components/SEOHead';
import { pageSEO, breadcrumbSEO, ORGANISATION_SD, TAMIL_NADU_CITIES } from '../utils/seo';

const About = () => {
    const seoProps = pageSEO({
        title: 'About Bylot – Tamil Nadu Hyperlocal Surplus & Near-Expiry Marketplace',
        description: 'Learn how Bylot connects local stores across Chennai, Coimbatore, Madurai, Trichy, and Tamil Nadu with nearby shoppers to save up to 70% while cutting food waste.',
        path: '/about',
        keywords: 'about Bylot, food waste reduction Tamil Nadu, hyperlocal marketplace mission, near-expiry groceries, untouched food India',
        structuredData: [
            breadcrumbSEO([
                { name: 'Home', path: '/' },
                { name: 'About Us', path: '/about' }
            ]),
            ORGANISATION_SD
        ]
    });

    return (
        <PageTransition>
            <SEOHead {...seoProps} />
            <div className="container" style={{ padding: '2.5rem 1rem', maxWidth: '920px', minHeight: '80vh' }}>
                <nav aria-label="Breadcrumb" style={{ marginBottom: '1.25rem', fontSize: '0.9rem', color: 'var(--text-muted)' }}>
                    <Link to="/" style={{ color: 'var(--primary)', textDecoration: 'none' }}>Home</Link>
                    <span style={{ margin: '0 0.5rem' }}>/</span>
                    <span style={{ fontWeight: 600 }}>About Us</span>
                </nav>

                <h1 className="section-title" style={{ fontSize: '2.25rem', marginBottom: '0.75rem' }}>
                    About Bylot
                </h1>
                <p style={{ fontSize: '1.1rem', color: 'var(--text-muted)', marginBottom: '1.75rem', lineHeight: '1.6' }}>
                    Tamil Nadu&apos;s hyperlocal marketplace connecting neighborhood retailers with nearby shoppers to prevent edible food waste and unlock 30% to 70% savings on daily essentials.
                </p>

                <div className="card" style={{ padding: '1.75rem', marginBottom: '1.25rem', borderRadius: '12px' }}>
                    <h2 style={{ fontSize: '1.35rem', marginBottom: '0.75rem', color: 'var(--primary)' }}>Our Mission</h2>
                    <p style={{ lineHeight: '1.7', color: 'var(--text-main)', marginBottom: '0.85rem' }}>
                        Every day across cities and towns, safe groceries, dairy packs, bakery loaves, fruits, vegetables, and untouched surplus food risk going unsold simply because they are approaching their best-before dates or come from overstock batches.
                    </p>
                    <p style={{ lineHeight: '1.7', color: 'var(--text-main)' }}>
                        <strong>Bylot</strong> solves both sides of this problem with one fast web and Android marketplace: verified neighborhood stores recover revenue on surplus stock instead of throwing it away, while local households buy fresh essentials at steep discounts within 1–35 km.
                    </p>
                </div>

                <div className="card" style={{ padding: '1.75rem', marginBottom: '1.25rem', borderRadius: '12px' }}>
                    <h2 style={{ fontSize: '1.35rem', marginBottom: '0.75rem', color: 'var(--primary)' }}>How Bylot Works</h2>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1.15rem', marginTop: '0.75rem' }}>
                        <div>
                            <h3>1. Hyperlocal GPS Discovery</h3>
                            <p style={{ fontSize: '0.92rem', color: 'var(--text-muted)', marginTop: '0.4rem', lineHeight: '1.55' }}>
                                Browse live deals sorted by distance (1–35 km), category, or percentage discount in Chennai, Coimbatore, Madurai, Trichy, and nearby cities.
                            </p>
                        </div>
                        <div>
                            <h3>2. Direct Store Coordination</h3>
                            <p style={{ fontSize: '0.92rem', color: 'var(--text-muted)', marginTop: '0.4rem', lineHeight: '1.55' }}>
                                Bylot connects buyers and local sellers directly without adding forced online checkout commissions or extra delivery markups.
                            </p>
                        </div>
                        <div>
                            <h3>3. Transparent Expiry &amp; Safety</h3>
                            <p style={{ fontSize: '0.92rem', color: 'var(--text-muted)', marginTop: '0.4rem', lineHeight: '1.55' }}>
                                Every product card displays its unique Item ID, exact MRP vs. selling price, explicit expiry date label, stock count, and one-tap fraud reporting.
                            </p>
                        </div>
                    </div>
                </div>

                <div className="card" style={{ padding: '1.75rem', marginBottom: '1.25rem', borderRadius: '12px' }}>
                    <h2 style={{ fontSize: '1.35rem', marginBottom: '0.75rem', color: 'var(--primary)' }}>Where Bylot Operates</h2>
                    <p style={{ lineHeight: '1.65', color: 'var(--text-main)', marginBottom: '0.9rem' }}>
                        Bylot currently serves buyers and verified merchants exclusively across Tamil Nadu, India:
                    </p>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                        {TAMIL_NADU_CITIES.map(city => (
                            <Link
                                key={city.slug}
                                to={`/location/${city.slug}`}
                                style={{
                                    padding: '0.35rem 0.75rem',
                                    borderRadius: '999px',
                                    background: 'var(--primary-soft)',
                                    color: 'var(--primary)',
                                    fontWeight: 700,
                                    fontSize: '0.84rem',
                                    textDecoration: 'none',
                                }}
                            >
                                {city.name}
                            </Link>
                        ))}
                    </div>
                </div>

                <div className="card" style={{ padding: '1.75rem', borderRadius: '12px' }}>
                    <h2 style={{ fontSize: '1.35rem', marginBottom: '0.75rem', color: 'var(--primary)' }}>Leadership &amp; Identity</h2>
                    <p style={{ lineHeight: '1.7', color: 'var(--text-main)', marginBottom: '1rem' }}>
                        Founded by <strong>Nagarjuna B V</strong>, Bylot operates as an independent platform headquartered in India, built to support sustainable local retail and affordable neighborhood shopping.
                    </p>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem' }}>
                        <Link to="/browse" className="btn btn-primary">Explore Live Deals</Link>
                        <Link to="/faq" className="btn btn-outline">Read FAQ</Link>
                        <Link to="/contact" className="btn btn-outline">Contact Support</Link>
                    </div>
                </div>
            </div>
        </PageTransition>
    );
};

export default About;
