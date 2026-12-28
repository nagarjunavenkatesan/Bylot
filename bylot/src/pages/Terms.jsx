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

const Terms = () => {
    const seoProps = pageSEO({
        title: 'Terms & Conditions',
        description: 'Read the Terms & Conditions governing the use of BYLOT (https://bylot.in), connecting local sellers and customers.',
        path: '/terms',
        structuredData: breadcrumbSEO([
            { name: 'Home', path: '/' },
            { name: 'Terms & Conditions', path: '/terms' }
        ])
    });

    return (
        <PageTransition>
            <SEOHead {...seoProps} />
            <div className="container" style={{ padding: '3rem 1rem', maxWidth: '850px', minHeight: '80vh' }}>
                <nav aria-label="Breadcrumb" style={{ marginBottom: '1.5rem', fontSize: '0.9rem', color: 'var(--text-muted)' }}>
                    <Link to="/" style={{ color: 'var(--primary)', textDecoration: 'none' }}>Home</Link>
                    <span style={{ margin: '0 0.5rem' }}>/</span>
                    <span style={{ fontWeight: 600 }}>Terms &amp; Conditions</span>
                </nav>

                <h1 className="section-title" style={{ fontSize: '2.5rem', marginBottom: '0.4rem' }}>
                    BYLOT &mdash; Terms and Conditions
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
                        BYLOT is a digital platform that connects local sellers and customers. It allows sellers to list their products and enables customers to discover nearby products and available discounts.
                    </p>

                    <h2 style={sectionHeadingStyle}>2. User Accounts</h2>
                    <ul style={listStyle}>
                        <li>Users must provide accurate personal information.</li>
                        <li>Users are responsible for maintaining the security of their accounts.</li>
                        <li>Users must be at least 18 years old to create an account independently.</li>
                        <li>Fake accounts and misleading information are strictly prohibited.</li>
                    </ul>

                    <h2 style={sectionHeadingStyle}>3. Seller Responsibilities</h2>
                    <ul style={listStyle}>
                        <li>Sellers must provide accurate product photographs, prices, discounts, locations and descriptions.</li>
                        <li>Sellers are solely responsible for the quality, safety, authenticity and expiry information of their products.</li>
                        <li>Sellers must not list expired, spoiled, counterfeit or illegal products.</li>
                        <li>Sellers must keep product availability and listing information up to date.</li>
                        <li>Sellers must comply with all applicable laws and regulations governing the sale of their products.</li>
                    </ul>

                    <h2 style={sectionHeadingStyle}>4. Buyer Responsibilities</h2>
                    <ul style={listStyle}>
                        <li>Buyers must verify the product price, quality, expiry date and availability before making a purchase.</li>
                        <li>The decision to purchase a product rests entirely with the buyer.</li>
                        <li>Buyers must communicate respectfully with sellers.</li>
                    </ul>

                    <h2 style={sectionHeadingStyle}>5. BYLOT Services and Limitation of Liability</h2>
                    <ul style={listStyle}>
                        <li>BYLOT is solely a digital platform for listing and displaying product information.</li>
                        <li>BYLOT does not manufacture, directly sell or certify the quality of listed products.</li>
                        <li>Sellers are solely responsible for the accuracy of product information, product quality, safety, expiry status and legal compliance of their listings.</li>
                        <li>Sellers shall be responsible for the consequences and legal liabilities arising from listing expired, unsafe or otherwise unlawful products.</li>
                        <li>The display of any product on BYLOT does not constitute an endorsement, approval or quality guarantee by BYLOT.</li>
                        <li>BYLOT does not guarantee the accuracy, availability or condition of products listed by sellers.</li>
                        <li>Nothing in these Terms and Conditions shall exclude any mandatory legal responsibility imposed on BYLOT under applicable law.</li>
                    </ul>

                    <h2 style={sectionHeadingStyle}>6. Payments and Delivery</h2>
                    <ul style={listStyle}>
                        <li>BYLOT does not currently provide payment processing or delivery services.</li>
                        <li>Product purchases, payments and collection arrangements are made directly between buyers and sellers.</li>
                        <li>Both parties are responsible for independently arranging and completing their transactions.</li>
                    </ul>

                    <h2 style={sectionHeadingStyle}>7. Prohibited Activities</h2>
                    <p style={{ marginBottom: '0.65rem' }}>
                        The following activities are strictly prohibited:
                    </p>
                    <ul style={listStyle}>
                        <li>Listing counterfeit or illegal products.</li>
                        <li>Providing false product information or misleading discounts.</li>
                        <li>Engaging in fraudulent activities.</li>
                        <li>Uploading prohibited products.</li>
                        <li>Misusing other users&rsquo; personal information.</li>
                        <li>Attempting to disrupt or compromise the security of the BYLOT platform.</li>
                    </ul>

                    <h2 style={sectionHeadingStyle}>8. Privacy and Data Protection</h2>
                    <p style={{ marginBottom: '0.9rem' }}>
                        BYLOT may collect account information, email addresses, mobile numbers and location information with the user&rsquo;s permission. Such information may be used for providing services, account verification and security purposes.
                    </p>
                    <p style={{ marginBottom: '1.25rem' }}>
                        All personal information will be handled in accordance with BYLOT&rsquo;s{' '}
                        <Link to="/privacy" style={{ color: 'var(--primary)', fontWeight: 600, textDecoration: 'underline' }}>
                            Privacy Policy
                        </Link>{' '}
                        and applicable Indian data protection laws.
                    </p>

                    <h2 style={sectionHeadingStyle}>9. Account Suspension and Termination</h2>
                    <p style={{ marginBottom: '1.25rem' }}>
                        BYLOT reserves the right to restrict, temporarily suspend or permanently terminate user accounts in cases involving fraudulent activities, illegal listings, misuse of the platform or violations of these Terms and Conditions.
                    </p>

                    <h2 style={sectionHeadingStyle}>10. Intellectual Property</h2>
                    <p style={{ marginBottom: '0.9rem' }}>
                        The BYLOT name, logo, design, software and other original platform materials are the intellectual property of BYLOT. They must not be used, copied or reproduced without prior permission.
                    </p>
                    <p style={{ marginBottom: '1.25rem' }}>
                        Sellers grant BYLOT permission to use their uploaded product content for operating and promoting the platform.
                    </p>

                    <h2 style={sectionHeadingStyle}>11. Third-Party Services</h2>
                    <p style={{ marginBottom: '1.25rem' }}>
                        BYLOT may use third-party services such as Google Sign-In, mapping services and other external services. The respective terms and privacy policies of those service providers may also apply.
                    </p>

                    <h2 style={sectionHeadingStyle}>12. Changes to Terms and Conditions</h2>
                    <p style={{ marginBottom: '1.25rem' }}>
                        BYLOT reserves the right to modify or update these Terms and Conditions whenever necessary. Any updated version will be published on the BYLOT website.
                    </p>

                    <h2 style={sectionHeadingStyle}>13. Governing Law and Jurisdiction</h2>
                    <p style={{ marginBottom: '1.25rem' }}>
                        These Terms and Conditions are governed by the laws of India. Any legal disputes shall be subject to the jurisdiction of the competent courts in accordance with applicable Indian laws.
                    </p>

                    <h2 style={sectionHeadingStyle}>14. Contact Information</h2>
                    <p style={{ marginBottom: '1.5rem' }}>
                        <strong>Platform:</strong> BYLOT<br />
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
                        <h3 style={{ fontSize: '1.15rem', marginBottom: '0.6rem', color: 'var(--text-main)' }}>
                            Acceptance of Terms
                        </h3>
                        <p style={{ marginBottom: '0.85rem' }}>
                            By registering for or using the BYLOT platform, users acknowledge that they have read, understood and agreed to these Terms and Conditions.
                        </p>
                        <p style={{ fontWeight: 700, color: 'var(--primary)', marginBottom: '0.5rem' }}>
                            BYLOT &ndash; Discover Nearby Products. Enjoy Better Discounts!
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

export default Terms;
