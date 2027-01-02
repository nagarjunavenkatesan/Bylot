import React, { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import PageTransition from '../components/PageTransition';
import SEOHead from '../components/SEOHead';
import { pageSEO } from '../utils/seo';
import Loader from '../components/Loader';
import { apiRequest, clearApiCache, fetchCategories } from '../api/backendApi';
import { useDialog } from '../context/DialogContext';


const EditItem = () => {
    const { id } = useParams();
    const navigate = useNavigate();
    const { showAlert } = useDialog();
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [formData, setFormData] = useState({
        name: '', description: '', price: '', originalPrice: '', stockQuantity: '1',
        category: 'Vegetables', expiryDate: '', location: ''
    });

    const [categoriesList, setCategoriesList] = useState(
        ['Vegetables', 'Fruits', 'Dairy', 'Bakery', 'Untouched Food', 'Daily Essentials', 'Other'].map(name => ({ id: null, name }))
    );

    useEffect(() => {
        fetchCategories()
            .then(rows => {
                if (Array.isArray(rows) && rows.length > 0) {
                    setCategoriesList(rows);
                }
            })
            .catch(() => { });
    }, []);

    useEffect(() => {
        apiRequest(`/api/products/${id}`)
            .then(res => {
                const d = res?.data || res;
                let formattedExpiryDate = '';
                if (d.expiry_date) {
                    try {
                        const dateObj = new Date(d.expiry_date);
                        if (!isNaN(dateObj.getTime())) {
                            formattedExpiryDate = dateObj.toISOString().split('T')[0];
                        }
                    } catch {
                        formattedExpiryDate = '';
                    }
                }
                setFormData({
                    name: d.name || '',
                    description: d.description || '',
                    price: d.selling_price || d.price || '',
                    originalPrice: d.mrp || d.original_price || '',
                    stockQuantity: d.stock_quantity !== undefined && d.stock_quantity !== null ? String(d.stock_quantity) : '0',
                    category: d.category_name || d.category || 'Vegetables',
                    expiryDate: formattedExpiryDate,
                    location: d.city || d.location || d.seller_address || d.district || '',
                });
            })
            .catch(async err => {
                console.error('Error fetching item:', err);
                await showAlert('Could not load item details', { title: 'Load Failed', variant: 'danger' });
                navigate('/profile');
            })
            .finally(() => setLoading(false));
    }, [id, navigate, showAlert]);

    const handleChange = e => setFormData(prev => ({ ...prev, [e.target.name]: e.target.value }));

    const handleSubmit = async e => {
        e.preventDefault();
        if (saving) return;
        setSaving(true);
        try {
            const matchedCategory = categoriesList.find(
                c => c.name && c.name.toLowerCase() === String(formData.category).toLowerCase()
            );
            await apiRequest(`/api/sellers/products/${id}`, {
                method: 'PUT',
                timeoutMs: 30000,
                body: JSON.stringify({
                    name: formData.name,
                    description: formData.description,
                    price: Number(formData.price),
                    originalPrice: Number(formData.originalPrice || formData.price),
                    expiryDate: formData.expiryDate || undefined,
                    stockQuantity: Number(formData.stockQuantity),
                    category: formData.category,
                    ...(matchedCategory?.id ? { categoryId: matchedCategory.id } : {}),
                    location: formData.location,
                }),
            });
            clearApiCache();
            await showAlert('Item updated successfully!', { title: 'Listing Updated', variant: 'success' });
            navigate('/profile');
        } catch (err) {
            await showAlert(err.message || 'Failed to update item', { title: 'Update Failed', variant: 'danger' });
        } finally {
            setSaving(false);
        }
    };

    if (loading) return <Loader />;

    const editSEO = pageSEO({
        title: 'Edit Listing',
        path: `/edit-item/${id}`,
        noindex: true,
    });

    return (
        <PageTransition>
            <SEOHead {...editSEO} />
            <div className="container" style={{ padding: '2rem 1rem', maxWidth: '600px', margin: '0 auto' }}>
                <h2 className="section-title">Edit Listing</h2>
                <form onSubmit={handleSubmit}
                    className="sell-form" style={{ background: 'var(--card-bg)', padding: '2rem', borderRadius: '1rem', boxShadow: '0 4px 6px -1px rgba(0,0,0,0.1)' }}>
                    <div className="form-group">
                        <label className="form-label">Product Name</label>
                        <input type="text" name="name" className="form-input" value={formData.name} onChange={handleChange} required />
                    </div>
                    <div className="form-row" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                        <div className="form-group">
                            <label className="form-label">Sale Price (₹)</label>
                            <input type="number" name="price" min="0.01" step="0.01" className="form-input" value={formData.price} onChange={handleChange} required />
                        </div>
                        <div className="form-group">
                            <label className="form-label">Original Price (₹)</label>
                            <input type="number" name="originalPrice" min="0.01" step="0.01" className="form-input" value={formData.originalPrice} onChange={handleChange} />
                        </div>
                    </div>
                    <div className="form-group">
                        <label className="form-label">Category</label>
                        <select name="category" className="form-input" value={formData.category} onChange={handleChange}>
                            {categoriesList.map(c => <option key={c.id ?? c.name} value={c.name}>{c.name}</option>)}
                            {formData.category && !categoriesList.some(c => c.name === formData.category) && (
                                <option value={formData.category}>{formData.category}</option>
                            )}
                        </select>
                    </div>
                    <div className="form-group">
                        <label className="form-label">Stock Quantity</label>
                        <input type="number" name="stockQuantity" min="0" step="1" className="form-input" value={formData.stockQuantity} onChange={handleChange} required />
                    </div>
                    <div className="form-group">
                        <label className="form-label">Expiry Date</label>
                        <input type="date" name="expiryDate" className="form-input" value={formData.expiryDate} onChange={handleChange} />
                    </div>
                    <div className="form-group">
                        <label className="form-label">Description</label>
                        <textarea name="description" className="form-input" value={formData.description} onChange={handleChange} rows="3" />
                    </div>
                    <div className="form-group">
                        <label className="form-label">Shop/Stall Address</label>
                        <input type="text" name="location" className="form-input" value={formData.location} onChange={handleChange} />
                    </div>
                    <button type="submit" className="btn btn-primary w-full" style={{ marginTop: '1rem' }} disabled={saving}>{saving ? 'Updating…' : 'Update Listing'}</button>
                    <button type="button" className="btn btn-secondary w-full" style={{ marginTop: '0.5rem' }} onClick={() => navigate('/profile')}>Cancel</button>
                </form>
            </div>
        </PageTransition>
    );
};

export default EditItem;
