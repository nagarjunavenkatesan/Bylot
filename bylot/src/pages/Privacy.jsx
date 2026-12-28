import React from 'react';
import { Link } from 'react-router-dom';
import PageTransition from '../components/PageTransition';
import SEOHead from '../components/SEOHead';
import { pageSEO, breadcrumbSEO } from '../utils/seo';

const sectionHeadingStyle = {
    fontSize: '1.3rem',
    color: 'var(--primary)',
    marginBottom: '0.65rem',
    marginTop: '1.6rem'
};

const listStyle = {
    paddingLeft: '1.35rem',
    marginBottom: '1.25rem',
    display: 'grid',
    gap: '0.45rem'
};

const Privacy = () => {
    const seoProps = pageSEO({
        title: 'Privacy Policy – Data Protection & Security',
        description: 'Read BYLOT Privacy Policy to understand how we collect, use, and protect your personal information.',
        path: '/privacy',
        keywords: 'Bylot privacy policy, data protection, user security',
        structuredData: breadcrumbSEO([
            { name: 'Home', path: '/' },
            { name: 'Privacy Policy', path: '/privacy' }
        ])
    });

    return (
        <PageTransition>
            <SEOHead {...seoProps} />
            <div className="container" style={{ padding: '3rem 1rem', maxWidth: '850px', minHeight: '80vh' }}>
                <nav aria-label="Breadcrumb" style={{ marginBottom: '1.5rem', fontSize: '0.9rem', color: 'var(--text-muted)' }}>
                    <Link to="/" style={{ color: 'var(--primary)', textDecoration: 'none' }}>Home</Link>
                    <span style={{ margin: '0 0.5rem' }}>/</span>
                    <span style={{ fontWeight: 600 }}>Privacy Policy</span>
                </nav>

                <h1 className="section-title" style={{ fontSize: '2.5rem', marginBottom: '0.4rem' }}>
                    BYLOT &ndash; Privacy Policy
                </h1>
                <p style={{ color: 'var(--text-muted)', marginBottom: '2rem', fontWeight: 600 }}>
                    Website:{' '}
                    <a href="https://bylot.in" style={{ color: 'var(--primary)', textDecoration: 'underline' }}>
                        https://bylot.in
                    </a>
                </p>

                <div
                    className="card"
                    style={{
                        padding: 'clamp(1.5rem, 4vw, 2.5rem)',
                        borderRadius: '12px',
                        lineHeight: '1.7',
                        background: 'var(--bg-surface)',
                        border: '1px solid var(--border)'
                    }}
                >
                    <h2 style={{ ...sectionHeadingStyle, marginTop: 0 }}>1. Introduction</h2>
                    <p style={{ marginBottom: '1.25rem' }}>
                        BYLOT respects your privacy and is committed to protecting your personal information. This policy explains how we collect, use and protect your data when you use our platform.
                    </p>

                    <h2 style={sectionHeadingStyle}>2. Information We Collect</h2>
                    <p style={{ marginBottom: '0.55rem' }}>We may collect:</p>
                    <ul style={listStyle}>
                        <li>Name and account details.</li>
                        <li>Email address and mobile number.</li>
                        <li>Information received through Google Sign-In.</li>
                        <li>Location information, with your permission.</li>
                        <li>Product, price, shop and listing details provided by sellers.</li>
                        <li>Basic technical information, such as device and usage details.</li>
                    </ul>

                    <h2 style={sectionHeadingStyle}>3. How We Use Your Information</h2>
                    <p style={{ marginBottom: '0.55rem' }}>We use your information to:</p>
                    <ul style={listStyle}>
                        <li>Create and manage user accounts.</li>
                        <li>Verify users and provide platform services.</li>
                        <li>Display nearby products and shops.</li>
                        <li>Maintain platform security and improve user experience.</li>
                    </ul>

                    <h2 style={sectionHeadingStyle}>4. Location Information</h2>
                    <p style={{ marginBottom: '1.25rem' }}>
                        BYLOT may use your location, with your permission, to show nearby products and sellers. You can manage or disable location access through your device settings.
                    </p>

                    <h2 style={sectionHeadingStyle}>5. Third-Party Services</h2>
                    <p style={{ marginBottom: '1.25rem' }}>
                        BYLOT may use services such as Google Sign-In and map services. These services may process information according to their own privacy policies. BYLOT does not collect or store your Google account password.
                    </p>

                    <h2 style={sectionHeadingStyle}>6. Sharing of Information</h2>
                    <p style={{ marginBottom: '1.25rem' }}>
                        We do not sell your personal information. Information may be shared with service providers when necessary to operate BYLOT or disclosed when required by law.
                    </p>

                    <h2 style={sectionHeadingStyle}>7. Data Security</h2>
                    <p style={{ marginBottom: '1.25rem' }}>
                        We take reasonable technical and security measures to protect your information. However, no online platform can guarantee complete data security.
                    </p>

                    <h2 style={sectionHeadingStyle}>8. Data Retention and Account Deletion</h2>
                    <p style={{ marginBottom: '1.25rem' }}>
                        We retain information only as long as necessary for platform operations or legal requirements. You may request account deletion, subject to applicable legal obligations.
                    </p>

                    <h2 style={sectionHeadingStyle}>9. Your Rights</h2>
                    <p style={{ marginBottom: '1.25rem' }}>
                        You may request access to, correction or deletion of your personal information. You may also withdraw your consent, subject to applicable laws.
                    </p>

                    <h2 style={sectionHeadingStyle}>10. Cookies</h2>
                    <p style={{ marginBottom: '1.25rem' }}>
                        BYLOT may use cookies or similar technologies to improve website functionality, security and user experience.
                    </p>

                    <h2 style={sectionHeadingStyle}>11. Policy Updates</h2>
                    <p style={{ marginBottom: '1.25rem' }}>
                        We may update this Privacy Policy when necessary. Changes will be published on the BYLOT platform.
                    </p>

                    <h2 style={sectionHeadingStyle}>12. Contact Us</h2>
                    <p style={{ marginBottom: '0.85rem' }}>
                        For privacy-related questions or requests, contact us through our official support channel.
                    </p>
                    <p style={{ marginBottom: '1.5rem' }}>
                        <strong>Website:</strong>{' '}
                        <a href="https://bylot.in" style={{ color: 'var(--primary)', textDecoration: 'underline' }}>
                            https://bylot.in
                        </a><br />
                        <strong>Email:</strong>{' '}
                        <a href="mailto:nagarjunavenkatesan@gmail.com" style={{ color: 'var(--primary)', textDecoration: 'underline' }}>
                            nagarjunavenkatesan@gmail.com
                        </a>
                    </p>

                    <div style={{ paddingTop: '1.5rem', borderTop: '1px solid var(--border)' }}>
                        <p style={{ marginBottom: '0.75rem' }}>
                            By using BYLOT, you acknowledge that you have read and understood this Privacy Policy.
                        </p>
                        <p style={{ fontWeight: 700, color: 'var(--primary)', marginBottom: '0.5rem' }}>
                            BYLOT &ndash; Your Privacy, Our Priority!
                        </p>
                        <p style={{ color: 'var(--text-muted)', fontSize: '0.92rem', fontWeight: 600 }}>
                            &copy; {Math.max(2027, new Date().getFullYear())} BYLOT. All rights reserved.
                        </p>
                    </div>
                </div>
            </div>
        </PageTransition>
    );
};

export default Privacy;
