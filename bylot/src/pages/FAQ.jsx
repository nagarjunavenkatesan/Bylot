import React from 'react';
import { Link } from 'react-router-dom';
import PageTransition from '../components/PageTransition';
import SEOHead from '../components/SEOHead';
import { pageSEO, breadcrumbSEO, faqSEO, CORE_FAQS } from '../utils/seo';

const FAQ = () => {
    const seoProps = pageSEO({
        title: 'Frequently Asked Questions (FAQ) – Bylot Tamil Nadu Deals',
        description: 'Direct answers about buying near-expiry groceries, untouched food, safety standards, GPS search, seller onboarding, and saving up to 70% on Bylot.',
        path: '/faq',
        keywords: 'Bylot FAQ, near expiry food safety, discounted groceries Tamil Nadu FAQ, untouched food Bylot',
        structuredData: [
            breadcrumbSEO([
                { name: 'Home', path: '/' },
                { name: 'FAQ', path: '/faq' }
            ]),
            faqSEO(CORE_FAQS)
        ]
    });

    return (
        <PageTransition>
            <SEOHead {...seoProps} />
            <div className="container" style={{ padding: '2.5rem 1rem', maxWidth: '880px', minHeight: '80vh' }}>
                <nav aria-label="Breadcrumb" style={{ marginBottom: '1.25rem', fontSize: '0.9rem', color: 'var(--text-muted)' }}>
                    <Link to="/" style={{ color: 'var(--primary)', textDecoration: 'none' }}>Home</Link>
                    <span style={{ margin: '0 0.5rem' }}>/</span>
                    <span style={{ fontWeight: 600 }}>FAQ</span>
                </nav>

                <h1 className="section-title" style={{ fontSize: '2.25rem', marginBottom: '0.5rem' }}>
                    Frequently Asked Questions
                </h1>
                <p style={{ color: 'var(--text-muted)', fontSize: '1.02rem', marginBottom: '1.75rem', lineHeight: '1.6' }}>
                    Direct answers for shoppers and local sellers using Bylot across Tamil Nadu.
                </p>

                <div style={{ display: 'grid', gap: '1rem' }}>
                    {CORE_FAQS.map((faq, index) => (
                        <article key={index} className="card" style={{ padding: '1.35rem 1.5rem', borderRadius: '12px' }}>
                            <h2 style={{ fontSize: '1.1rem', color: 'var(--primary)', marginBottom: '0.45rem' }}>
                                {faq.question}
                            </h2>
                            <p style={{ color: 'var(--text-main)', lineHeight: '1.62', fontSize: '0.95rem', margin: 0 }}>
                                {faq.answer}
                            </p>
                        </article>
                    ))}
                </div>

                <div style={{ marginTop: '2rem', textAlign: 'center', padding: '1.75rem', backgroundColor: 'var(--primary-soft)', borderRadius: '12px' }}>
                    <h3>Still have questions or spotted an issue?</h3>
                    <p style={{ color: 'var(--text-muted)', marginTop: '0.5rem', marginBottom: '1rem' }}>
                        Our team is ready to help buyers and local Tamil Nadu store owners.
                    </p>
                    <div style={{ display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
                        <Link to="/contact" className="btn btn-primary">Contact Support</Link>
                        <Link to="/feedback" className="btn btn-outline">Send Feedback</Link>
                    </div>
                </div>
            </div>
        </PageTransition>
    );
};

export default FAQ;
