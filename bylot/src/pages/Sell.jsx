import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { FaCamera, FaFolderOpen, FaTimes, FaMapMarkerAlt, FaStore } from 'react-icons/fa';
import PageTransition from '../components/PageTransition';
import SEOHead from '../components/SEOHead';
import { pageSEO } from '../utils/seo';
import { apiRequest, clearApiCache, fetchCategories, fetchDistricts, fetchServiceStates } from '../api/backendApi';
import { optimizeProductImage } from '../utils/imageOptimize';
import { useAuth } from '../context/AuthContext';
import '../styles/Sell.css';

const sellSEO = pageSEO({
    title: 'Sell Near-Expiry & Surplus Products',
    description: 'List your near-expiry food and surplus items on Bylot to reduce food waste, recover costs, and reach local buyers.',
    path: '/sell',
    noindex: true,
});

const SERVICE_STATES_FALLBACK = [
    { code: 'TN', name: 'Tamil Nadu' }
];

const TAMIL_NADU_DISTRICTS = [
    'Chennai', 'Coimbatore', 'Madurai', 'Tiruchirappalli', 'Salem', 'Tirunelveli',
    'Erode', 'Vellore', 'Thanjavur', 'Dindigul', 'Thoothukudi', 'Kanchipuram',
    'Cuddalore', 'Karur', 'Namakkal', 'Tiruppur', 'Krishnagiri', 'Kanyakumari',
    'Virudhunagar', 'Sivaganga', 'Ramanathapuram', 'Nagapattinam', 'Villupuram',
    'Pudukkottai', 'Theni', 'Chengalpattu', 'Tiruvallur', 'Tiruvannamalai',
    'Ranipet', 'Dharmapuri', 'Other',
];

const CATEGORY_NAMES_FALLBACK = [
    'Vegetables', 'Fruits', 'Dairy', 'Bakery', 'Untouched Food', 'Daily Essentials',
    'Snacks', 'Beverages', 'Meat & Seafood', 'Frozen Foods', 'Other'
];

const initialForm = {
    name: '', phone: '', description: '', price: '', originalPrice: '',
    expiryDate: '', location: '', latitude: null, longitude: null,
    category: 'Vegetables', country: 'India', state: 'Tamil Nadu', district: 'Chennai', locality: '',
    stockQuantity: '1', image: null, imagePreview: null,
};

export default function Sell() {
    const navigate = useNavigate();
    const { user, login, loading: authLoading } = useAuth();
    const cameraInputRef = useRef(null);
    const galleryInputRef = useRef(null);
    const imageOptimizeRef = useRef(null);

    const [form, setForm] = useState(initialForm);
    const [submitting, setSubmitting] = useState(false);
    const [gpsLoading, setGpsLoading] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');
    const [createdProductId, setCreatedProductId] = useState(null);
    const [showImagePicker, setShowImagePicker] = useState(false);
    const [statesList, setStatesList] = useState(SERVICE_STATES_FALLBACK);
    const [districtsList, setDistrictsList] = useState(TAMIL_NADU_DISTRICTS);
    const [categoriesList, setCategoriesList] = useState(
        CATEGORY_NAMES_FALLBACK.map(name => ({ id: null, name }))
    );

    useEffect(() => {
        let active = true;
        Promise.allSettled([
            fetchServiceStates(),
            fetchDistricts('TN'),
            fetchCategories(),
        ]).then(([statesRes, districtsRes, catsRes]) => {
            if (!active) return;
            if (statesRes.status === 'fulfilled' && Array.isArray(statesRes.value) && statesRes.value.length > 0) {
                setStatesList(statesRes.value);
            }
            if (districtsRes.status === 'fulfilled' && Array.isArray(districtsRes.value) && districtsRes.value.length > 0) {
                setDistrictsList(districtsRes.value);
            }
            if (catsRes.status === 'fulfilled' && Array.isArray(catsRes.value) && catsRes.value.length > 0) {
                setCategoriesList(catsRes.value);
            }
        });
        return () => { active = false; };
    }, []);

    const handleStateChange = async (e) => {
        const selectedState = e.target.value;
        set('state', selectedState);
        const found = statesList.find(s => s.name === selectedState);
        const code = found?.code || selectedState;
        try {
            const districts = await fetchDistricts(code);
            if (Array.isArray(districts) && districts.length > 0) {
                setDistrictsList(districts);
                set('district', districts[0]);
            }
        } catch {
            // keep current districts fallback
        }
    };

    useEffect(() => {
        if (authLoading) return;
        if (!user) { navigate('/login', { state: { from: '/sell' } }); return; }
        if (user.phone) {
            setForm(prev => (prev.phone ? prev : { ...prev, phone: user.phone }));
        }
    }, [user, authLoading, navigate]);

    const set = (field, value) => setForm(prev => ({ ...prev, [field]: value }));

    const handleChange = e => set(e.target.name, e.target.value);

    const handleImage = (file) => {
        if (!file) return;
        setError('');
        setForm(prev => {
            if (prev.imagePreview) URL.revokeObjectURL(prev.imagePreview);
            return { ...prev, image: file, imagePreview: URL.createObjectURL(file) };
        });
        setShowImagePicker(false);

        // Pre-compress & downscale in the background while user fills the rest of the form
        const optimizationPromise = optimizeProductImage(file)
            .then((result) => {
                const optimizedFile = result?.file || file;
                if (result?.optimized) {
                    setForm(prev => (prev.image === file ? { ...prev, image: optimizedFile } : prev));
                }
                return optimizedFile;
            })
            .catch(() => file);

        imageOptimizeRef.current = { sourceFile: file, promise: optimizationPromise };
    };

    const removeImage = () => {
        imageOptimizeRef.current = null;
        if (form.imagePreview) URL.revokeObjectURL(form.imagePreview);
        setForm(prev => ({ ...prev, image: null, imagePreview: null }));
    };

    const handleGPS = () => {
        if (!navigator.geolocation) { setError('Geolocation not supported by this browser'); return; }
        if (gpsLoading) return;
        setGpsLoading(true);
        setError('');
        navigator.geolocation.getCurrentPosition(
            pos => {
                const { latitude, longitude } = pos.coords;
                const link = `https://www.google.com/maps?q=${latitude},${longitude}`;
                setForm(prev => ({ ...prev, latitude, longitude, location: link }));
                setGpsLoading(false);
            },
            () => {
                setGpsLoading(false);
                setError('Unable to get location. Please enter address manually.');
            },
            { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 }
        );
    };

    const handleSubmit = async e => {
        e.preventDefault();
        if (submitting) return;
        setError(''); setSuccess(''); setCreatedProductId(null);

        const price = Number(form.price);
        const original = Number(form.originalPrice || form.price);
        const cleanPhone = form.phone.trim();
        const phoneDigits = cleanPhone.replace(/\D/g, '');
        const normalizedPhoneDigits = (phoneDigits.length === 12 && phoneDigits.startsWith('91'))
            ? phoneDigits.slice(2)
            : phoneDigits;
        const failValidation = (msg) => {
            setError(msg);
            if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
                window.scrollTo({ top: 0, behavior: 'smooth' });
            }
        };
        if (!form.name.trim()) return failValidation('Product name is required.');
        if (!cleanPhone || cleanPhone.length > 30 || normalizedPhoneDigits.length !== 10) {
            return failValidation('Phone number must be 10 digits (e.g., 9876543210 or +91 98765 43210).');
        }
        if (!price || price <= 0) return failValidation('Sale price must be greater than 0.');
        if (original < price) return failValidation('Original price must be ≥ sale price.');
        if (!form.expiryDate) return failValidation('Expiry date is required.');
        if (!form.location.trim()) return failValidation('Location is required.');
        if (!form.image) return failValidation('Product image is required.');

        setSubmitting(true);
        try {
            let uploadFile = form.image;
            if (uploadFile && imageOptimizeRef.current?.sourceFile === uploadFile) {
                uploadFile = await imageOptimizeRef.current.promise;
            }

            const data = new FormData();
            data.append('name', form.name.trim());
            data.append('phone', cleanPhone);
            data.append('description', form.description.trim());
            data.append('price', price);
            data.append('sellingPrice', price);
            data.append('originalPrice', original);
            data.append('mrp', original);
            data.append('expiryDate', form.expiryDate);
            data.append('category', form.category);
            const matchedCategory = categoriesList.find(
                c => c.name && c.name.toLowerCase() === String(form.category).toLowerCase()
            );
            if (matchedCategory?.id) {
                data.append('categoryId', matchedCategory.id);
            }
            data.append('country', 'India');
            data.append('state', form.state || 'Tamil Nadu');
            data.append('district', form.district || 'Chennai');
            if (form.locality) data.append('locality', form.locality.trim());
            data.append('stockQuantity', form.stockQuantity || '1');
            data.append('location', form.location.trim());
            if (form.latitude) data.append('latitude', form.latitude);
            if (form.longitude) data.append('longitude', form.longitude);
            data.append('image', uploadFile);

            const response = await apiRequest('/api/sellers/products', {
                method: 'POST',
                body: data,
                timeoutMs: 45000,
            });
            clearApiCache();

            if (user && (user.role === 'customer' || cleanPhone !== user.phone)) {
                login({
                    ...user,
                    role: user.role === 'admin' ? 'admin' : 'seller',
                    phone: cleanPhone,
                });
            }

            imageOptimizeRef.current = null;
            setForm(prev => {
                if (prev.imagePreview) URL.revokeObjectURL(prev.imagePreview);
                return {
                    ...initialForm,
                    phone: cleanPhone,
                    state: prev.state,
                    district: prev.district,
                    locality: prev.locality,
                    location: prev.location,
                    latitude: prev.latitude,
                    longitude: prev.longitude,
                };
            });
            setCreatedProductId(response?.data?.id || null);
            setSuccess('Listing created successfully!');
        } catch (err) {
            setError(err.message || 'Failed to create listing. Please try again.');
        } finally {
            setSubmitting(false);
        }
    };

    if (!user) return null;

    return (
        <PageTransition>
            <SEOHead {...sellSEO} />
            <div className="sell-page container">
                <div className="sell-container">
                    {/* ── Header ── */}
                    <div className="sell-toolbar">
                        <div>
                            <h2 className="sell-title">List Your Item</h2>
                            <p className="sell-subtitle">Help reduce waste and recover your investment.</p>
                        </div>
                        <Link to="/seller/orders" className="btn btn-secondary sell-orders-link">
                            <FaStore style={{ marginRight: '0.4rem' }} /> Seller Orders
                        </Link>
                    </div>

                    {/* ── Alerts ── */}
                    {error && <div className="sell-alert sell-alert--error" role="alert">{error}</div>}
                    {success && (
                        <div className="sell-alert sell-alert--success" role="status">
                            <span>{success} </span>
                            {createdProductId && (
                                <Link to={`/product/${createdProductId}`} style={{ fontWeight: 700, marginLeft: '0.35rem', color: 'inherit', textDecoration: 'underline' }}>
                                    View listing
                                </Link>
                            )}
                            <Link to="/profile" style={{ fontWeight: 700, marginLeft: '0.6rem', color: 'inherit', textDecoration: 'underline' }}>
                                My listings
                            </Link>
                        </div>
                    )}

                    <form onSubmit={handleSubmit} className="sell-form" noValidate>
                        {/* Product Name & Seller Phone Number */}
                        <div className="sell-row">
                            <div className="sell-field">
                                <label className="sell-label" htmlFor="name">Product Name <span className="sell-required">*</span></label>
                                <input
                                    id="name" name="name" type="text"
                                    className="sell-input"
                                    value={form.name} onChange={handleChange}
                                    placeholder="e.g., Fresh Tomatoes (1kg)"
                                    required autoComplete="off"
                                />
                            </div>
                            <div className="sell-field">
                                <label className="sell-label" htmlFor="phone">Phone Number <span className="sell-required">*</span></label>
                                <input
                                    id="phone" name="phone" type="tel"
                                    className="sell-input"
                                    value={form.phone} onChange={handleChange}
                                    placeholder="+91 98765 43210"
                                    inputMode="tel" autoComplete="tel"
                                    maxLength={30} required
                                />
                            </div>
                        </div>

                        {/* Canonical India Location Hierarchy */}
                        <div className="sell-row">
                            <div className="sell-field">
                                <label className="sell-label" htmlFor="country">Country</label>
                                <input
                                    id="country"
                                    name="country"
                                    type="text"
                                    className="sell-input"
                                    value="India"
                                    readOnly
                                    disabled
                                />
                            </div>
                            <div className="sell-field">
                                <label className="sell-label" htmlFor="state">State (Tamil Nadu Only) <span className="sell-required">*</span></label>
                                <select
                                    id="state"
                                    name="state"
                                    className="sell-input sell-select"
                                    value={form.state}
                                    onChange={handleStateChange}
                                    required
                                >
                                    {statesList.map(s => <option key={s.code || s.name} value={s.name}>{s.name}</option>)}
                                </select>
                            </div>
                        </div>

                        <div className="sell-row">
                            <div className="sell-field">
                                <label className="sell-label" htmlFor="district">District / City <span className="sell-required">*</span></label>
                                <select
                                    id="district"
                                    name="district"
                                    className="sell-input sell-select"
                                    value={form.district}
                                    onChange={handleChange}
                                    required
                                >
                                    {districtsList.map(d => <option key={d} value={d}>{d}</option>)}
                                </select>
                            </div>
                            <div className="sell-field">
                                <label className="sell-label" htmlFor="locality">Locality / Area</label>
                                <input
                                    id="locality"
                                    name="locality"
                                    type="text"
                                    className="sell-input"
                                    value={form.locality}
                                    onChange={handleChange}
                                    placeholder="e.g. T Nagar, Indiranagar, Connaught Place"
                                />
                            </div>
                        </div>

                        {/* Category */}
                        <div className="sell-field">
                            <label className="sell-label" htmlFor="category">Category <span className="sell-required">*</span></label>
                            <select
                                id="category"
                                name="category"
                                className="sell-input sell-select"
                                value={form.category}
                                onChange={handleChange}
                            >
                                {categoriesList.map(c => (
                                    <option key={c.id ?? c.name} value={c.name}>{c.name}</option>
                                ))}
                            </select>
                        </div>

                        {/* Prices */}
                        <div className="sell-row">
                            <div className="sell-field">
                                <label className="sell-label" htmlFor="price">Sale Price (₹) <span className="sell-required">*</span></label>
                                <input
                                    id="price" name="price" type="number"
                                    className="sell-input"
                                    value={form.price} onChange={handleChange}
                                    placeholder="40" min="0.01" step="0.01" required
                                    inputMode="decimal"
                                />
                            </div>
                            <div className="sell-field">
                                <label className="sell-label" htmlFor="originalPrice">Original / MRP (₹) <span className="sell-required">*</span></label>
                                <input
                                    id="originalPrice" name="originalPrice" type="number"
                                    className="sell-input"
                                    value={form.originalPrice} onChange={handleChange}
                                    placeholder="70" min="0.01" step="0.01" required
                                    inputMode="decimal"
                                />
                            </div>
                        </div>

                        {/* Expiry + Stock */}
                        <div className="sell-row">
                            <div className="sell-field">
                                <label className="sell-label" htmlFor="expiryDate">Expiry Date <span className="sell-required">*</span></label>
                                <input
                                    id="expiryDate" name="expiryDate" type="date"
                                    className="sell-input sell-input--date"
                                    value={form.expiryDate} onChange={handleChange}
                                    required
                                />
                            </div>
                            <div className="sell-field">
                                <label className="sell-label" htmlFor="stockQuantity">Stock Quantity <span className="sell-required">*</span></label>
                                <input
                                    id="stockQuantity" name="stockQuantity" type="number"
                                    className="sell-input"
                                    value={form.stockQuantity} onChange={handleChange}
                                    placeholder="1" min="0" required
                                    inputMode="numeric"
                                />
                            </div>
                        </div>

                        {/* Location */}
                        <div className="sell-field">
                            <label className="sell-label" htmlFor="location">Shop Address / Location <span className="sell-required">*</span></label>
                            <div className="sell-location-row">
                                <input
                                    id="location" name="location" type="text"
                                    className="sell-input"
                                    value={form.location} onChange={handleChange}
                                    placeholder="Street address or paste Google Maps link"
                                    required
                                />
                                <button type="button" className="sell-gps-btn" onClick={handleGPS} disabled={gpsLoading}>
                                    <FaMapMarkerAlt /> {gpsLoading ? 'Locating…' : 'GPS'}
                                </button>
                            </div>
                        </div>

                        {/* Description */}
                        <div className="sell-field">
                            <label className="sell-label" htmlFor="description">Description</label>
                            <textarea
                                id="description" name="description"
                                className="sell-input sell-textarea"
                                value={form.description} onChange={handleChange}
                                placeholder="Describe the condition, quantity and any special notes…"
                                rows={4}
                            />
                        </div>

                        {/* ── Image upload ── */}
                        <div className="sell-field">
                            <label className="sell-label">Product Image <span className="sell-required">*</span></label>

                            {form.imagePreview ? (
                                <div className="sell-image-preview">
                                    <img src={form.imagePreview} alt="Preview" />
                                    <button
                                        type="button" className="sell-image-remove"
                                        onClick={removeImage} aria-label="Remove image"
                                    >
                                        <FaTimes />
                                    </button>
                                    <span className="sell-image-name">{form.image?.name}</span>
                                </div>
                            ) : (
                                <>
                                    <button
                                        type="button"
                                        className="sell-upload-zone"
                                        onClick={() => setShowImagePicker(p => !p)}
                                        aria-expanded={showImagePicker}
                                    >
                                        <div className="sell-upload-icon">📷</div>
                                        <span className="sell-upload-label">Add Photo</span>
                                        <span className="sell-upload-hint">Tap to choose from camera or gallery</span>
                                    </button>

                                    {showImagePicker && (
                                        <div className="sell-image-options">
                                            {/* Camera capture */}
                                            <label className="sell-img-option" htmlFor="imgCamera">
                                                <FaCamera className="sell-img-option-icon" />
                                                <span>Take Photo</span>
                                                <input
                                                    ref={cameraInputRef}
                                                    id="imgCamera" type="file"
                                                    accept="image/*" capture="environment"
                                                    style={{ display: 'none' }}
                                                    onChange={e => handleImage(e.target.files?.[0])}
                                                />
                                            </label>

                                            {/* Gallery / file picker */}
                                            <label className="sell-img-option" htmlFor="imgGallery">
                                                <FaFolderOpen className="sell-img-option-icon" />
                                                <span>Choose File</span>
                                                <input
                                                    ref={galleryInputRef}
                                                    id="imgGallery" type="file"
                                                    accept="image/*"
                                                    style={{ display: 'none' }}
                                                    onChange={e => handleImage(e.target.files?.[0])}
                                                />
                                            </label>
                                        </div>
                                    )}
                                </>
                            )}
                            <p className="sell-upload-footnote">
                                Required — upload a clear product photo from camera or gallery.
                            </p>
                        </div>

                        <button
                            type="submit"
                            className="sell-btn-primary sell-btn-submit"
                            disabled={submitting}
                        >
                            {submitting ? 'Creating…' : '✓ Create Listing'}
                        </button>
                    </form>
                </div>
            </div>
        </PageTransition>
    );
}
