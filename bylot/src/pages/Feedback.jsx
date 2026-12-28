import React, { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import PageTransition from '../components/PageTransition';
import SEOHead from '../components/SEOHead';
import { pageSEO, breadcrumbSEO } from '../utils/seo';
import { apiRequest } from '../api/backendApi';
import { useAuth } from '../context/AuthContext';

const FEEDBACK_CATEGORIES = [
    { value: 'problem', label: '🐛 Report a Problem / Bug' },
    { value: 'improvement', label: '💡 Improvement / Feature Idea' },
    { value: 'ui_ux', label: '🎨 Design / Mobile Layout' },
    { value: 'performance', label: '⚡ Speed / Loading Issue' },
    { value: 'account_login', label: '🔐 Login / Account Issue' },
    { value: 'other', label: '💬 General Feedback' },
];

const SEVERITY_LEVELS = [
    { value: 'low', label: 'Low — Minor annoyance' },
    { value: 'medium', label: 'Medium — Affects usage' },
    { value: 'high', label: 'High — Blocks feature / broken' },
];

const Feedback = () => {
    const { user } = useAuth();
    const [searchParams] = useSearchParams();

    const [form, setForm] = useState({
        category: 'problem',
        severity: 'medium',
        subject: '',
        description: '',
        pageUrl: searchParams.get('from') || '',
        rating: 5,
        name: user?.name || '',
        email: user?.email || '',
    });

    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');
    const [submittedEntry, setSubmittedEntry] = useState(null);

    useEffect(() => {
        if (user) {
            setForm(prev => ({
                ...prev,
                name: prev.name || user.name || '',
                email: prev.email || user.email || '',
            }));
        }
    }, [user]);

    const seoProps = pageSEO({
        title: 'Feedback & Report a Problem',
        description: 'Report bugs, website issues, or suggest improvements for the Bylot marketplace web app.',
        path: '/feedback',
        keywords: 'Bylot feedback, report bug, suggest feature, web app problem report',
        structuredData: breadcrumbSEO([
            { name: 'Home', path: '/' },
            { name: 'Feedback', path: '/feedback' },
        ]),
    });

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');

        if (form.subject.trim().length < 3) {
            setError('Please enter a short summary (at least 3 characters).');
            return;
        }
        if (form.description.trim().length < 10) {
            setError('Please describe the problem or improvement in at least 10 characters.');
            return;
        }

        setSubmitting(true);
        try {
            const payload = {
                category: form.category,
                severity: form.severity,
                subject: form.subject.trim(),
                description: form.description.trim(),
                pageUrl: form.pageUrl.trim() || undefined,
                rating: Number(form.rating) || undefined,
                name: form.name.trim() || undefined,
                email: form.email.trim() || undefined,
            };
            const res = await apiRequest('/api/feedback', {
                method: 'POST',
                body: JSON.stringify(payload),
            });
            setSubmittedEntry(res?.data || { id: 'SUBMITTED' });
            setForm(prev => ({
                ...prev,
                subject: '',
                description: '',
                pageUrl: '',
            }));
        } catch (err) {
            setError(err.message || 'Could not submit feedback right now. Please try again.');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <PageTransition>
            <SEOHead {...seoProps} />
            <div className="container" style={{ padding: '3rem 1rem', maxWidth: '820px', minHeight: '80vh' }}>
                <nav aria-label="Breadcrumb" style={{ marginBottom: '1.5rem', fontSize: '0.9rem', color: 'var(--text-muted)' }}>
                    <Link to="/" style={{ color: 'var(--primary)', textDecoration: 'none' }}>Home</Link>
                    <span style={{ margin: '0 0.5rem' }}>/</span>
                    <span style={{ fontWeight: 600 }}>Feedback &amp; Problem Report</span>
                </nav>

                <h1 className="section-title" style={{ fontSize: '2.35rem', marginBottom: '0.5rem' }}>
                    Feedback &amp; Problem Report
                </h1>
                <p style={{ color: 'var(--text-muted)', fontSize: '1.02rem', marginBottom: '2rem', lineHeight: '1.6' }}>
                    Found a bug in the web app or have an idea to improve BYLOT? Send your report directly to our engineering team.
                </p>

                <div className="card" style={{ padding: 'clamp(1.5rem, 4vw, 2.5rem)', borderRadius: '14px' }}>
                    {submittedEntry ? (
                        <div style={{ textAlign: 'center', padding: '1.5rem 0' }}>
                            <div style={{ fontSize: '3rem', marginBottom: '0.75rem' }}>✅</div>
                            <h2 style={{ color: 'var(--primary)', marginBottom: '0.6rem' }}>
                                Thank You for Your Feedback!
                            </h2>
                            <p style={{ color: 'var(--text-muted)', marginBottom: '1rem' }}>
                                Your report has been saved safely to our backend log.
                            </p>
                            {submittedEntry.id && (
                                <p style={{ fontWeight: 700, marginBottom: '1.5rem', color: 'var(--text-main)' }}>
                                    Reference ID: <code style={{ color: 'var(--primary)' }}>{submittedEntry.id}</code>
                                </p>
                            )}
                            <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', flexWrap: 'wrap' }}>
                                <button
                                    type="button"
                                    className="btn btn-primary"
                                    onClick={() => setSubmittedEntry(null)}
                                >
                                    Submit Another Report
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
                                        padding: '0.85rem 1rem',
                                        borderRadius: '10px',
                                        background: 'rgba(239, 68, 68, 0.1)',
                                        border: '1px solid rgba(239, 68, 68, 0.3)',
                                        color: '#dc2626',
                                        fontWeight: 600,
                                        fontSize: '0.92rem',
                                    }}
                                >
                                    {error}
                                </div>
                            )}

                            <div>
                                <label htmlFor="feedback-category" style={{ display: 'block', marginBottom: '0.45rem', fontWeight: 700 }}>
                                    Feedback Type *
                                </label>
                                <select
                                    id="feedback-category"
                                    className="form-input"
                                    value={form.category}
                                    onChange={(e) => setForm(prev => ({ ...prev, category: e.target.value }))}
                                >
                                    {FEEDBACK_CATEGORIES.map(item => (
                                        <option key={item.value} value={item.value}>{item.label}</option>
                                    ))}
                                </select>
                            </div>

                            {form.category === 'problem' && (
                                <div>
                                    <label htmlFor="feedback-severity" style={{ display: 'block', marginBottom: '0.45rem', fontWeight: 700 }}>
                                        Problem Severity
                                    </label>
                                    <select
                                        id="feedback-severity"
                                        className="form-input"
                                        value={form.severity}
                                        onChange={(e) => setForm(prev => ({ ...prev, severity: e.target.value }))}
                                    >
                                        {SEVERITY_LEVELS.map(item => (
                                            <option key={item.value} value={item.value}>{item.label}</option>
                                        ))}
                                    </select>
                                </div>
                            )}

                            <div>
                                <label htmlFor="feedback-subject" style={{ display: 'block', marginBottom: '0.45rem', fontWeight: 700 }}>
                                    Summary *
                                </label>
                                <input
                                    id="feedback-subject"
                                    type="text"
                                    required
                                    maxLength={140}
                                    className="form-input"
                                    placeholder="e.g. Filter bar issue on mobile, or suggestion for nearby deals"
                                    value={form.subject}
                                    onChange={(e) => setForm(prev => ({ ...prev, subject: e.target.value }))}
                                />
                            </div>

                            <div>
                                <label htmlFor="feedback-page" style={{ display: 'block', marginBottom: '0.45rem', fontWeight: 700 }}>
                                    Affected Page / Feature (Optional)
                                </label>
                                <input
                                    id="feedback-page"
                                    type="text"
                                    maxLength={300}
                                    className="form-input"
                                    placeholder="e.g. /browse, /login, /sell, Search bar"
                                    value={form.pageUrl}
                                    onChange={(e) => setForm(prev => ({ ...prev, pageUrl: e.target.value }))}
                                />
                            </div>

                            <div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '0.45rem' }}>
                                    <label htmlFor="feedback-description" style={{ fontWeight: 700 }}>
                                        Details (Problem steps or Improvement details) *
                                    </label>
                                    <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                                        {form.description.length} / 2000
                                    </span>
                                </div>
                                <textarea
                                    id="feedback-description"
                                    required
                                    rows={5}
                                    maxLength={2000}
                                    className="form-input"
                                    placeholder="Describe what happened, what you expected, or what improvement would help..."
                                    value={form.description}
                                    onChange={(e) => setForm(prev => ({ ...prev, description: e.target.value }))}
                                />
                            </div>

                            <div>
                                <label htmlFor="feedback-rating" style={{ display: 'block', marginBottom: '0.45rem', fontWeight: 700 }}>
                                    Overall Experience Rating
                                </label>
                                <select
                                    id="feedback-rating"
                                    className="form-input"
                                    value={form.rating}
                                    onChange={(e) => setForm(prev => ({ ...prev, rating: Number(e.target.value) }))}
                                >
                                    <option value={5}>⭐⭐⭐⭐⭐ Excellent (5/5)</option>
                                    <option value={4}>⭐⭐⭐⭐ Good (4/5)</option>
                                    <option value={3}>⭐⭐⭐ Okay (3/5)</option>
                                    <option value={2}>⭐⭐ Needs Work (2/5)</option>
                                    <option value={1}>⭐ Poor (1/5)</option>
                                </select>
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
                                <div>
                                    <label htmlFor="feedback-name" style={{ display: 'block', marginBottom: '0.45rem', fontWeight: 700 }}>
                                        Your Name (Optional)
                                    </label>
                                    <input
                                        id="feedback-name"
                                        type="text"
                                        maxLength={100}
                                        className="form-input"
                                        placeholder="Your name"
                                        value={form.name}
                                        onChange={(e) => setForm(prev => ({ ...prev, name: e.target.value }))}
                                    />
                                </div>
                                <div>
                                    <label htmlFor="feedback-email" style={{ display: 'block', marginBottom: '0.45rem', fontWeight: 700 }}>
                                        Email for Follow-up (Optional)
                                    </label>
                                    <input
                                        id="feedback-email"
                                        type="email"
                                        className="form-input"
                                        placeholder="name@example.com"
                                        value={form.email}
                                        onChange={(e) => setForm(prev => ({ ...prev, email: e.target.value }))}
                                    />
                                </div>
                            </div>

                            <button
                                type="submit"
                                className="btn btn-primary"
                                disabled={submitting}
                                style={{ padding: '0.9rem', fontWeight: 700, fontSize: '1rem' }}
                            >
                                {submitting ? 'Submitting Report...' : 'Submit Feedback'}
                            </button>
                        </form>
                    )}
                </div>
            </div>
        </PageTransition>
    );
};

export default Feedback;
