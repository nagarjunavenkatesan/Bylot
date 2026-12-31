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

const BUSINESS_TYPES = [
    { value: 'mixed', label: 'Mixed / Supermarket / General Store' },
    { value: 'near_expiry', label: 'Near-Expiry Surplus Store' },
    { value: 'daily_essentials', label: 'Daily Essentials & Groceries' },
    { value: 'discount', label: 'Discount Outlet / Bakery / Dairy' },
    { value: 'corporate_clearance', label: 'Corporate / Wholesale Clearance' },
];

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
    const [sellerCheckLoading, setSellerCheckLoading] = useState(true);
    const [sellerProfile, setSellerProfile] = useState(null);
    const [applySubmitting, setApplySubmitting] = useState(false);
    const [applyError, setApplyError] = useState('');
    const [applySuccess, setApplySuccess] = useState('');
    const [sellerForm, setSellerForm] = useState({
        businessName: '',
        businessType: 'mixed',
        contactPhone: '',
        contactEmail: '',
        city: 'Chennai',
        addressLine1: '',
        postalCode: '',
    });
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

    const loadSellerStatus = async () => {
        if (!user) return;
        if (user.role === 'admin') {
            setSellerProfile({ approval_status: 'approved', status: 'active' });
            setSellerCheckLoading(false);
            return;
        }
        setSellerCheckLoading(true);
        try {
            const res = await apiRequest('/api/sellers/profile');
            const profile = res?.data || null;
            setSellerProfile(profile);
            if (profile?.contact_phone) {
                setForm(prev => (prev.phone ? prev : { ...prev, phone: profile.contact_phone }));
            }
            if (profile?.city) {
                setForm(prev => ({ ...prev, district: profile.city }));
            }
        } catch {
            setSellerProfile(null);
        } finally {
            setSellerCheckLoading(false);
        }
    };

    useEffect(() => {
        if (authLoading) return;
        if (!user) { navigate('/login', { state: { from: '/sell' } }); return; }
        if (user.phone) {
            setForm(prev => (prev.phone ? prev : { ...prev, phone: user.phone }));
        }
        setSellerForm(prev => ({
            ...prev,
            businessName: prev.businessName || (user.name ? `${user.name} Store` : ''),
            contactPhone: prev.contactPhone || user.phone || '',
            contactEmail: prev.contactEmail || user.email || '',
        }));
        loadSellerStatus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user?.id, user?.role, authLoading, navigate]);

    const handleSellerSetupSubmit = async (e) => {
        e.preventDefault();
        if (applySubmitting) return;
        setApplyError('');
        setApplySuccess('');

        const businessName = sellerForm.businessName.trim();
        const contactPhone = sellerForm.contactPhone.trim();
        if (businessName.length < 2) {
            return setApplyError('Shop or business name must be at least 2 characters.');
        }
        if (contactPhone && contactPhone.replace(/\D/g, '').length < 7) {
            return setApplyError('Please enter a valid contact phone number.');
        }

        setApplySubmitting(true);
        try {
            const res = await apiRequest('/api/sellers/profile', {
                method: 'POST',
                body: JSON.stringify({
                    businessName,
                    businessType: sellerForm.businessType || 'mixed',
                    contactPhone: contactPhone || undefined,
                    contactEmail: sellerForm.contactEmail.trim() || undefined,
                    city: sellerForm.city || 'Chennai',
                    state: 'Tamil Nadu',
                    country: 'India',
                    addressLine1: sellerForm.addressLine1.trim() || undefined,
                    postalCode: sellerForm.postalCode.trim() || undefined,
                }),
            });
            const profile = res?.data || null;
            setSellerProfile(profile);
            if (user && user.role === 'customer') {
                login({ ...user, role: 'seller', ...(contactPhone ? { phone: contactPhone } : {}) });
            }
            setApplySuccess(res?.message || 'Seller application submitted! An admin will review and approve your shop shortly.');
        } catch (err) {
            setApplyError(err.message || 'Could not submit seller application. Please try again.');
        } finally {
            setApplySubmitting(false);
        }
    };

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
        if (!form.name.trim()) return setError('Product name is required.');
        if (!cleanPhone || phoneDigits.length < 7 || cleanPhone.length > 30) {
            return setError('Please enter a valid phone number.');
        }
        if (!price || price <= 0) return setError('Sale price must be greater than 0.');
        if (original < price) return setError('Original price must be ≥ sale price.');
        if (!form.expiryDate) return setError('Expiry date is required.');
        if (!form.location.trim()) return setError('Location is required.');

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
            if (uploadFile) {
                data.append('image', uploadFile);
            } else {
                data.append('imageUrl', 'https://images.unsplash.com/photo-1563636619-e9143da7973b?auto=format&fit=crop&w=800&q=80');
            }

            const response = await apiRequest('/api/sellers/products', {
                method: 'POST',
                body: data,
                timeoutMs: 45000,
            });
            clearApiCache();

            if (user && cleanPhone !== user.phone) {
                login({ ...user, phone: cleanPhone });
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

    const isApprovedSeller = user.role === 'admin'
        || (sellerProfile?.approval_status === 'approved' && sellerProfile?.status === 'active');

    if (sellerCheckLoading) {
        return (
            <PageTransition>
                <SEOHead {...sellSEO} />
                <div className="sell-page container">
                    <div className="sell-container">
                        <div className="sell-form" style={{ textAlign: 'center', padding: '2.5rem 1.5rem' }}>
                            <p className="sell-subtitle">Checking your seller account status…</p>
                        </div>
                    </div>
                </div>
            </PageTransition>
        );
    }

    if (!isApprovedSeller && sellerProfile?.approval_status === 'pending') {
        return (
            <PageTransition>
                <SEOHead {...sellSEO} />
                <div className="sell-page container">
                    <div className="sell-container">
                        <div className="sell-toolbar">
                            <div>
                                <h2 className="sell-title">Seller Approval Pending</h2>
                                <p className="sell-subtitle">Only approved seller accounts can publish marketplace listings.</p>
                            </div>
                        </div>

                        {applySuccess && <div className="sell-alert sell-alert--success" role="status">{applySuccess}</div>}

                        <div className="sell-form">
                            <p style={{ margin: 0, lineHeight: 1.6 }}>
                                Your shop <strong>{sellerProfile.business_name}</strong> is currently{' '}
                                <strong>pending administrator review</strong>. Once an admin approves your seller profile,
                                you can list discounted items immediately.
                            </p>
                            <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                                <button
                                    type="button"
                                    className="sell-btn-primary"
                                    onClick={loadSellerStatus}
                                >
                                    Refresh Approval Status
                                </button>
                                <Link to="/profile" className="btn btn-secondary sell-orders-link">
                                    Go to Profile
                                </Link>
                            </div>
                        </div>
                    </div>
                </div>
            </PageTransition>
        );
    }

    if (!isApprovedSeller) {
        const isRejectedOrInactive = Boolean(sellerProfile);
        return (
            <PageTransition>
                <SEOHead {...sellSEO} />
                <div className="sell-page container">
                    <div className="sell-container">
                        <div className="sell-toolbar">
                            <div>
                                <h2 className="sell-title">Complete Seller Setup</h2>
                                <p className="sell-subtitle">
                                    {isRejectedOrInactive
                                        ? 'Your seller profile is not currently approved/active for listing products.'
                                        : 'Your account is currently registered as a buyer. Apply below to start selling on Bylot.'}
                                </p>
                            </div>
                        </div>

                        {applyError && <div className="sell-alert sell-alert--error" role="alert">{applyError}</div>}
                        {isRejectedOrInactive && (
                            <div className="sell-alert sell-alert--error" role="status">
                                Account status: <strong>{sellerProfile.approval_status}</strong> ({sellerProfile.status}).{' '}
                                Need help? <Link to="/contact" style={{ color: 'inherit', textDecoration: 'underline' }}>Contact Support</Link>
                            </div>
                        )}

                        {!isRejectedOrInactive && (
                            <form onSubmit={handleSellerSetupSubmit} className="sell-form" noValidate>
                                <div className="sell-field">
                                    <label className="sell-label" htmlFor="businessName">Shop / Business Name <span className="sell-required">*</span></label>
                                    <input
                                        id="businessName"
                                        type="text"
                                        className="sell-input"
                                        value={sellerForm.businessName}
                                        onChange={e => setSellerForm(prev => ({ ...prev, businessName: e.target.value }))}
                                        placeholder="e.g., Sri Lakshmi Fresh Mart"
                                        required
                                    />
                                </div>

                                <div className="sell-row">
                                    <div className="sell-field">
                                        <label className="sell-label" htmlFor="businessType">Store Category</label>
                                        <select
                                            id="businessType"
                                            className="sell-input sell-select"
                                            value={sellerForm.businessType}
                                            onChange={e => setSellerForm(prev => ({ ...prev, businessType: e.target.value }))}
                                        >
                                            {BUSINESS_TYPES.map(bt => (
                                                <option key={bt.value} value={bt.value}>{bt.label}</option>
                                            ))}
                                        </select>
                                    </div>
                                    <div className="sell-field">
                                        <label className="sell-label" htmlFor="sellerCity">District / City <span className="sell-required">*</span></label>
                                        <select
                                            id="sellerCity"
                                            className="sell-input sell-select"
                                            value={sellerForm.city}
                                            onChange={e => setSellerForm(prev => ({ ...prev, city: e.target.value }))}
                                        >
                                            {districtsList.map(d => <option key={d} value={d}>{d}</option>)}
                                        </select>
                                    </div>
                                </div>

                                <div className="sell-row">
                                    <div className="sell-field">
                                        <label className="sell-label" htmlFor="contactPhone">Contact Phone <span className="sell-required">*</span></label>
                                        <input
                                            id="contactPhone"
                                            type="tel"
                                            className="sell-input"
                                            value={sellerForm.contactPhone}
                                            onChange={e => setSellerForm(prev => ({ ...prev, contactPhone: e.target.value }))}
                                            placeholder="+91 98765 43210"
                                            inputMode="tel"
                                            maxLength={30}
                                            required
                                        />
                                    </div>
                                    <div className="sell-field">
                                        <label className="sell-label" htmlFor="contactEmail">Shop Email</label>
                                        <input
                                            id="contactEmail"
                                            type="email"
                                            className="sell-input"
                                            value={sellerForm.contactEmail}
                                            onChange={e => setSellerForm(prev => ({ ...prev, contactEmail: e.target.value }))}
                                            placeholder="shop@example.com"
                                        />
                                    </div>
                                </div>

                                <div className="sell-row">
                                    <div className="sell-field">
                                        <label className="sell-label" htmlFor="addressLine1">Shop Address</label>
                                        <input
                                            id="addressLine1"
                                            type="text"
                                            className="sell-input"
                                            value={sellerForm.addressLine1}
                                            onChange={e => setSellerForm(prev => ({ ...prev, addressLine1: e.target.value }))}
                                            placeholder="Street address, area"
                                        />
                                    </div>
                                    <div className="sell-field">
                                        <label className="sell-label" htmlFor="postalCode">PIN Code</label>
                                        <input
                                            id="postalCode"
                                            type="text"
                                            className="sell-input"
                                            value={sellerForm.postalCode}
                                            onChange={e => setSellerForm(prev => ({ ...prev, postalCode: e.target.value }))}
                                            placeholder="600001"
                                            maxLength={20}
                                        />
                                    </div>
                                </div>

                                <button
                                    type="submit"
                                    className="sell-btn-primary sell-btn-submit"
                                    disabled={applySubmitting}
                                >
                                    {applySubmitting ? 'Submitting Application…' : 'Submit Seller Application'}
                                </button>
                            </form>
                        )}
                    </div>
                </div>
            </PageTransition>
        );
    }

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
                            <label className="sell-label">Product Image</label>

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
                                Optional — a default image will be used if none is uploaded.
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
