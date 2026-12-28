import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import PageTransition from '../components/PageTransition';
import SEOHead from '../components/SEOHead';
import { pageSEO, breadcrumbSEO } from '../utils/seo';
import { apiRequest } from '../api/backendApi';
import { useAuth } from '../context/AuthContext';

const Contact = () => {
    const { user } = useAuth();
    const [submittedEntry, setSubmittedEntry] = useState(null);
    const [sending, setSending] = useState(false);
    const [error, setError] = useState('');
    const [formData, setFormData] = useState({
        name: user?.name || '',
        email: user?.email || '',
        subject: '',
        message: '',
    });

    useEffect(() => {
        if (user) {
            setFormData(prev => ({
                ...prev,
                name: prev.name || user.name || '',
                email: prev.email || user.email || '',
            }));
        }
    }, [user]);

    const seoProps = pageSEO({
        title: 'Contact Bylot – Support & Seller Inquiries',
        description: 'Get in touch with the Bylot support team. Have questions about buying near-expiry goods or listing surplus stock as a seller? We are here to help.',
        path: '/contact',
        keywords: 'contact Bylot, Bylot support, seller onboarding, food waste marketplace help',
        structuredData: breadcrumbSEO([
            { name: 'Home', path: '/' },
            { name: 'Contact Us', path: '/contact' },
        ]),
    });

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');

        if (formData.name.trim().length < 2) {
            setError('Please enter your name (at least 2 characters).');
            return;
        }
        if (formData.subject.trim().length < 2) {
            setError('Please enter a subject (at least 2 characters).');
            return;
        }
        if (formData.message.trim().length < 5) {
            setError('Please write a message of at least 5 characters.');
            return;
        }

        setSending(true);
        try {
            const res = await apiRequest('/api/contact', {
                method: 'POST',
                body: JSON.stringify({
                    name: formData.name.trim(),
                    email: formData.email.trim(),
                    subject: formData.subject.trim(),
                    message: formData.message.trim(),
                }),
            });
            setSubmittedEntry(res?.data || { id: 'SENT', email: formData.email.trim() });
            setFormData(prev => ({ ...prev, subject: '', message: '' }));
        } catch (err) {
            setError(err.message || 'Unable to send your message right now. Please try again.');
        } finally {
            setSending(false);
        }
    };

    return (
        <PageTransition>
            <SEOHead {...seoProps} />
            <div className="container" style={{ padding: 'clamp(1.75rem, 4vw, 3rem) 1rem', maxWidth: '800px', minHeight: '80vh' }}>
                <nav aria-label="Breadcrumb" style={{ marginBottom: '1.25rem', fontSize: '0.9rem', color: 'var(--text-muted)' }}>
                    <Link to="/" style={{ color: 'var(--primary)', textDecoration: 'none' }}>Home</Link>
                    <span style={{ margin: '0 0.5rem' }}>/</span>
                    <span style={{ fontWeight: 600 }}>Contact Us</span>
                </nav>

                <h1 className="section-title" style={{ fontSize: 'clamp(1.85rem, 4vw, 2.5rem)', marginBottom: '0.5rem' }}>
                    Contact Us
                </h1>
                <p style={{ color: 'var(--text-muted)', fontSize: '1.02rem', marginBottom: '2rem', lineHeight: 1.55 }}>
                    Have a question, feedback, or interest in onboarding your store to Bylot? Send us a message and our team will review it in the admin inbox.
                </p>

                <div className="card" style={{ padding: 'clamp(1.25rem, 4vw, 2.5rem)', borderRadius: '14px' }}>
                    {submittedEntry ? (
                        <div style={{ textAlign: 'center', padding: '1.75rem 0' }}>
                            <div style={{ fontSize: '2.75rem', marginBottom: '0.6rem' }} aria-hidden="true">✅</div>
                            <h2 style={{ color: 'var(--primary)', marginBottom: '0.75rem' }}>Thank You!</h2>
                            <p style={{ color: 'var(--text-muted)', marginBottom: '0.85rem' }}>
                                Your message has been sent to the Bylot admin team. We will reply to <strong>{submittedEntry.email}</strong> shortly.
                            </p>
                            {submittedEntry.id && (
                                <p style={{ fontWeight: 600, marginBottom: '1.5rem', color: 'var(--text-main)' }}>
                                    Reference ID: <code style={{ color: 'var(--primary)' }}>{submittedEntry.id}</code>
                                </p>
                            )}
                            <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', flexWrap: 'wrap' }}>
                                <button
                                    type="button"
                                    className="btn btn-primary"
                                    onClick={() => setSubmittedEntry(null)}
                                >
                                    Send Another Message
                                </button>
                                <Link to="/" className="btn btn-outline">
                                    Return to Home
                                </Link>
                            </div>
                        </div>
                    ) : (
                        <form onSubmit={handleSubmit} style={{ display: 'grid', gap: '1.25rem' }}>
                            {error && (
                                <div
                                    role="alert"
                                    style={{
                                        padding: '0.8rem 1rem',
                                        borderRadius: '10px',
                                        background: 'rgba(239, 68, 68, 0.1)',
                                        border: '1px solid rgba(239, 68, 68, 0.35)',
                                        color: '#ef4444',
                                        fontWeight: 600,
                                        fontSize: '0.9rem',
                                    }}
                                >
                                    {error}
                                </div>
                            )}
                            <div>
                                <label htmlFor="contact-name" style={{ display: 'block', marginBottom: '0.4rem', fontWeight: 600 }}>Full Name</label>
                                <input
                                    id="contact-name"
                                    type="text"
                                    required
                                    maxLength={100}
                                    className="form-input"
                                    placeholder="Enter your name"
                                    value={formData.name}
                                    onChange={e => setFormData({ ...formData, name: e.target.value })}
                                />
                            </div>
                            <div>
                                <label htmlFor="contact-email" style={{ display: 'block', marginBottom: '0.4rem', fontWeight: 600 }}>Email Address</label>
                                <input
                                    id="contact-email"
                                    type="email"
                                    required
                                    className="form-input"
                                    placeholder="name@example.com"
                                    value={formData.email}
                                    onChange={e => setFormData({ ...formData, email: e.target.value })}
                                />
                            </div>
                            <div>
                                <label htmlFor="contact-subject" style={{ display: 'block', marginBottom: '0.4rem', fontWeight: 600 }}>Subject</label>
                                <input
                                    id="contact-subject"
                                    type="text"
                                    required
                                    maxLength={150}
                                    className="form-input"
                                    placeholder="Order inquiry, Seller onboarding, etc."
                                    value={formData.subject}
                                    onChange={e => setFormData({ ...formData, subject: e.target.value })}
                                />
                            </div>
                            <div>
                                <label htmlFor="contact-message" style={{ display: 'block', marginBottom: '0.4rem', fontWeight: 600 }}>Message</label>
                                <textarea
                                    id="contact-message"
                                    required
                                    rows="5"
                                    maxLength={2000}
                                    className="form-input"
                                    placeholder="Write your message here..."
                                    value={formData.message}
                                    onChange={e => setFormData({ ...formData, message: e.target.value })}
                                />
                            </div>
                            <button type="submit" className="btn btn-primary" disabled={sending} style={{ padding: '0.85rem', fontWeight: 700 }}>
                                {sending ? 'Sending Message...' : 'Send Message'}
                            </button>
                        </form>
                    )}
                </div>

                <div style={{ marginTop: '2rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.95rem' }}>
                    <p>
                        Direct Email Support:{' '}
                        <a href="mailto:nagarjunavenkatesan@gmail.com" style={{ color: 'var(--primary)', fontWeight: 700, textDecoration: 'none' }}>
                            nagarjunavenkatesan@gmail.com
                        </a>
                    </p>
                </div>
            </div>
        </PageTransition>
    );
};

export default Contact;
