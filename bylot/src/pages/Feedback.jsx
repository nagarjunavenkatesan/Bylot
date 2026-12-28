import React, { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import PageTransition from '../components/PageTransition';
import SEOHead from '../components/SEOHead';
import { pageSEO, breadcrumbSEO } from '../utils/seo';
import { apiRequest } from '../api/backendApi';
import { useAuth } from '../context/AuthContext';

const QUICK_TYPES = [
    { value: 'problem', icon: '🐛', label: 'Bug / Problem' },
    { value: 'improvement', icon: '💡', label: 'Idea / Improve' },
    { value: 'other', icon: '💬', label: 'General' },
];

const RATING_LABELS = {
    1: 'Poor',
    2: 'Fair',
    3: 'Okay',
    4: 'Good',
    5: 'Great!',
};

const Feedback = () => {
    const { user } = useAuth();
    const [searchParams] = useSearchParams();
    const initialFrom = searchParams.get('from') || '';

    const [category, setCategory] = useState('problem');
    const [description, setDescription] = useState('');
    const [rating, setRating] = useState(null);
    const [showOptional, setShowOptional] = useState(Boolean(initialFrom));
    const [pageUrl, setPageUrl] = useState(initialFrom);
    const [name, setName] = useState(user?.name || '');
    const [email, setEmail] = useState(user?.email || '');

    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');
    const [submittedEntry, setSubmittedEntry] = useState(null);

    useEffect(() => {
        if (user) {
            setName(prev => prev || user.name || '');
            setEmail(prev => prev || user.email || '');
        }
    }, [user]);

    const seoProps = pageSEO({
        title: 'Quick Feedback',
        description: 'Report an issue or share an idea to improve Bylot in seconds.',
        path: '/feedback',
        keywords: 'Bylot feedback, report bug, suggest improvement',
        structuredData: breadcrumbSEO([
            { name: 'Home', path: '/' },
            { name: 'Feedback', path: '/feedback' },
        ]),
    });

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');

        const trimmed = description.trim();
        if (trimmed.length < 5) {
            setError('Please write a few words (at least 5 characters) before sending.');
            return;
        }

        setSubmitting(true);
        try {
            const payload = {
                category,
                description: trimmed,
                pageUrl: pageUrl.trim() || undefined,
                rating: rating || undefined,
                name: name.trim() || undefined,
                email: email.trim() || undefined,
            };
            const res = await apiRequest('/api/feedback', {
                method: 'POST',
                body: JSON.stringify(payload),
            });
            setSubmittedEntry(res?.data || { id: 'SUBMITTED' });
            setDescription('');
            setRating(null);
        } catch (err) {
            setError(err.message || 'Could not send feedback right now. Please try again.');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <PageTransition>
            <SEOHead {...seoProps} />
            <div className="container" style={{ padding: 'clamp(1.5rem, 4vw, 3rem) 1rem', maxWidth: '640px', minHeight: '78vh' }}>
                <nav aria-label="Breadcrumb" style={{ marginBottom: '1rem', fontSize: '0.88rem', color: 'var(--text-muted)' }}>
                    <Link to="/" style={{ color: 'var(--primary)', textDecoration: 'none' }}>Home</Link>
                    <span style={{ margin: '0 0.45rem' }}>/</span>
                    <span style={{ fontWeight: 600 }}>Feedback</span>
                </nav>

                <h1 className="section-title" style={{ fontSize: 'clamp(1.75rem, 4vw, 2.2rem)', marginBottom: '0.4rem' }}>
                    Send Quick Feedback
                </h1>
                <p style={{ color: 'var(--text-muted)', fontSize: '0.96rem', marginBottom: '1.5rem', lineHeight: 1.55 }}>
                    Spot a bug or have an idea? Tell us in one quick message — takes 10 seconds.
                </p>

                <div className="card" style={{ padding: 'clamp(1.25rem, 3.5vw, 2rem)', borderRadius: '16px' }}>
                    {submittedEntry ? (
                        <div style={{ textAlign: 'center', padding: '1.25rem 0.5rem' }}>
                            <div style={{ fontSize: '2.75rem', marginBottom: '0.6rem' }} aria-hidden="true">✅</div>
                            <h2 style={{ color: 'var(--primary)', marginBottom: '0.5rem', fontSize: '1.35rem' }}>
                                Thanks! Feedback Received
                            </h2>
                            <p style={{ color: 'var(--text-muted)', marginBottom: '0.85rem', fontSize: '0.95rem' }}>
                                We&apos;ve saved your message for the Bylot team.
                            </p>
                            {submittedEntry.id && (
                                <p style={{ fontWeight: 600, marginBottom: '1.35rem', fontSize: '0.9rem', color: 'var(--text-main)' }}>
                                    Ref: <code style={{ color: 'var(--primary)' }}>{submittedEntry.id}</code>
                                </p>
                            )}
                            <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', flexWrap: 'wrap' }}>
                                <button
                                    type="button"
                                    className="btn btn-primary"
                                    onClick={() => setSubmittedEntry(null)}
                                >
                                    Send Another
                                </button>
                                <Link to="/" className="btn btn-outline">
                                    Back to Home
                                </Link>
                            </div>
                        </div>
                    ) : (
                        <form onSubmit={handleSubmit} style={{ display: 'grid', gap: '1.15rem' }}>
                            {error && (
                                <div
                                    role="alert"
                                    style={{
                                        padding: '0.75rem 0.95rem',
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

                            {/* 1. One-tap feedback type */}
                            <div>
                                <span style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-main)' }}>
                                    1. What&apos;s this about?
                                </span>
                                <div
                                    role="radiogroup"
                                    aria-label="Feedback type"
                                    style={{
                                        display: 'grid',
                                        gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                                        gap: '0.55rem',
                                    }}
                                >
                                    {QUICK_TYPES.map((item) => {
                                        const active = category === item.value;
                                        return (
                                            <button
                                                key={item.value}
                                                type="button"
                                                role="radio"
                                                aria-checked={active}
                                                onClick={() => setCategory(item.value)}
                                                style={{
                                                    display: 'flex',
                                                    flexDirection: 'column',
                                                    alignItems: 'center',
                                                    justifyContent: 'center',
                                                    gap: '0.25rem',
                                                    padding: '0.7rem 0.4rem',
                                                    borderRadius: '12px',
                                                    border: active ? '2px solid var(--primary)' : '1px solid var(--border)',
                                                    background: active ? 'rgba(37, 99, 235, 0.1)' : 'var(--bg-body)',
                                                    color: active ? 'var(--primary)' : 'var(--text-main)',
                                                    fontWeight: active ? 700 : 600,
                                                    fontSize: '0.84rem',
                                                    cursor: 'pointer',
                                                    transition: 'all 0.15s ease',
                                                    textAlign: 'center',
                                                }}
                                            >
                                                <span style={{ fontSize: '1.25rem', lineHeight: 1 }} aria-hidden="true">{item.icon}</span>
                                                <span>{item.label}</span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            {/* 2. Single clear message box */}
                            <div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '0.45rem' }}>
                                    <label htmlFor="feedback-description" style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-main)' }}>
                                        2. Your message *
                                    </label>
                                    {description.length > 0 && (
                                        <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                                            {description.length}/2000
                                        </span>
                                    )}
                                </div>
                                <textarea
                                    id="feedback-description"
                                    required
                                    rows={4}
                                    maxLength={2000}
                                    className="form-input"
                                    placeholder={
                                        category === 'problem'
                                            ? 'Tell us what went wrong (e.g. button not opening on phone)...'
                                            : category === 'improvement'
                                                ? 'Share your idea to make Bylot better...'
                                                : 'Write your feedback here...'
                                    }
                                    value={description}
                                    onChange={(e) => setDescription(e.target.value)}
                                    style={{ resize: 'vertical', minHeight: '110px' }}
                                />
                            </div>

                            {/* 3. Optional 1-tap star rating */}
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
                                <span style={{ fontWeight: 600, fontSize: '0.9rem', color: 'var(--text-main)' }}>
                                    Rate experience <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>(optional)</span>
                                </span>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }} role="group" aria-label="Star rating">
                                    {[1, 2, 3, 4, 5].map((star) => {
                                        const filled = rating !== null && star <= rating;
                                        return (
                                            <button
                                                key={star}
                                                type="button"
                                                aria-label={`Rate ${star} out of 5`}
                                                aria-pressed={rating === star}
                                                onClick={() => setRating(prev => (prev === star ? null : star))}
                                                style={{
                                                    background: 'transparent',
                                                    border: 'none',
                                                    padding: '0.25rem 0.3rem',
                                                    fontSize: '1.45rem',
                                                    lineHeight: 1,
                                                    cursor: 'pointer',
                                                    color: filled ? '#f59e0b' : 'var(--text-muted)',
                                                    opacity: filled ? 1 : 0.45,
                                                    transition: 'transform 0.12s ease',
                                                }}
                                            >
                                                ★
                                            </button>
                                        );
                                    })}
                                    {rating && (
                                        <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--primary)', marginLeft: '0.35rem' }}>
                                            {RATING_LABELS[rating]}
                                        </span>
                                    )}
                                </div>
                            </div>

                            {/* 4. Optional collapsed contact / page toggle */}
                            <div>
                                <button
                                    type="button"
                                    onClick={() => setShowOptional(prev => !prev)}
                                    aria-expanded={showOptional}
                                    style={{
                                        background: 'transparent',
                                        border: 'none',
                                        padding: 0,
                                        color: 'var(--primary)',
                                        fontWeight: 600,
                                        fontSize: '0.88rem',
                                        cursor: 'pointer',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '0.35rem',
                                    }}
                                >
                                    <span>{showOptional ? '− Hide optional details' : '+ Add email or page details (optional)'}</span>
                                </button>

                                {showOptional && (
                                    <div style={{ display: 'grid', gap: '0.85rem', marginTop: '0.85rem', paddingTop: '0.85rem', borderTop: '1px solid var(--border)' }}>
                                        <div>
                                            <label htmlFor="feedback-page" style={{ display: 'block', marginBottom: '0.35rem', fontWeight: 600, fontSize: '0.88rem' }}>
                                                Page / Feature
                                            </label>
                                            <input
                                                id="feedback-page"
                                                type="text"
                                                maxLength={300}
                                                className="form-input"
                                                placeholder="e.g. /browse, /login, Search"
                                                value={pageUrl}
                                                onChange={(e) => setPageUrl(e.target.value)}
                                            />
                                        </div>
                                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.75rem' }}>
                                            <div>
                                                <label htmlFor="feedback-name" style={{ display: 'block', marginBottom: '0.35rem', fontWeight: 600, fontSize: '0.88rem' }}>
                                                    Your Name
                                                </label>
                                                <input
                                                    id="feedback-name"
                                                    type="text"
                                                    maxLength={100}
                                                    className="form-input"
                                                    placeholder="Optional"
                                                    value={name}
                                                    onChange={(e) => setName(e.target.value)}
                                                />
                                            </div>
                                            <div>
                                                <label htmlFor="feedback-email" style={{ display: 'block', marginBottom: '0.35rem', fontWeight: 600, fontSize: '0.88rem' }}>
                                                    Email for Reply
                                                </label>
                                                <input
                                                    id="feedback-email"
                                                    type="email"
                                                    className="form-input"
                                                    placeholder="Optional"
                                                    value={email}
                                                    onChange={(e) => setEmail(e.target.value)}
                                                />
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>

                            <button
                                type="submit"
                                className="btn btn-primary"
                                disabled={submitting}
                                style={{ padding: '0.85rem', fontWeight: 700, fontSize: '1rem', borderRadius: '12px' }}
                            >
                                {submitting ? 'Sending...' : 'Send Feedback'}
                            </button>
                        </form>
                    )}
                </div>
            </div>
        </PageTransition>
    );
};

export default Feedback;
