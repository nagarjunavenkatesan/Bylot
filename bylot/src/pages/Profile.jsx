import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import ProductCard from '../components/ProductCard';
import PageTransition from '../components/PageTransition';
import SEOHead from '../components/SEOHead';
import { pageSEO } from '../utils/seo';
import { useAuth } from '../context/AuthContext';
import { useDialog } from '../context/DialogContext';
import { deleteProduct, fetchProducts, apiRequest, normalizeProduct } from '../api/backendApi';

const profileSEO = pageSEO({
    title: 'My Profile & Account',
    description: 'Manage your Bylot user profile and account details.',
    path: '/profile',
    noindex: true,
});


const Profile = () => {
    const navigate = useNavigate();
    const { user, logout, loading: authLoading } = useAuth();
    const { showAlert } = useDialog();
    const [myItems, setMyItems] = useState([]);
    const [loadingItems, setLoadingItems] = useState(true);

    const fetchMyItems = useCallback(async () => {
        if (!user || (user.role !== 'seller' && user.role !== 'admin')) {
            setLoadingItems(false);
            return;
        }
        try {
            // First attempt to fetch via authenticated seller products endpoint
            try {
                const sellerProductsRes = await apiRequest('/api/sellers/products');
                const products = sellerProductsRes?.data || sellerProductsRes;
                if (Array.isArray(products)) {
                    setMyItems(products.map(normalizeProduct).filter(Boolean));
                    return;
                }
            } catch {
                // fall back to public query by sellerId
            }

            // Fallback: get seller profile to query products
            let sellerId = null;
            try {
                const sellerRes = await apiRequest('/api/sellers/profile');
                sellerId = sellerRes?.data?.id || null;
            } catch {
                // user is not a seller — no products to show
            }
            if (sellerId) {
                const products = await fetchProducts({ sellerId });
                setMyItems(Array.isArray(products) ? products : []);
            }
        } catch (error) {
            console.error('Error fetching my items:', error);
        } finally {
            setLoadingItems(false);
        }
    }, [user]);

    useEffect(() => {
        if (authLoading) return;
        if (!user) {
            navigate('/login');
            return;
        }
        fetchMyItems();
    }, [user, authLoading, navigate, fetchMyItems]);

    const handleDelete = async (id) => {
        try {
            await deleteProduct(id);
            setMyItems(prev => prev.filter(item => item.id !== id));
            await showAlert('Item deleted successfully.', { title: 'Item Deleted', variant: 'success' });
        } catch (error) {
            console.error('Error deleting item:', error);
            await showAlert(`Error deleting item: ${error.message}`, { title: 'Could Not Delete Item', variant: 'danger' });
        }
    };

    const handleLogout = async () => {
        await logout();
        navigate('/login');
    };

    if (!user) return null;

    return (
        <PageTransition>
            <SEOHead {...profileSEO} />
            <div className="container" style={{ padding: '2rem 1rem' }}>
                <div
                    className="profile-header"
                    style={{
                        background: 'var(--card-bg)',
                        padding: '2rem',
                        borderRadius: '1rem',
                        marginBottom: '2rem',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: '1rem',
                        boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)'
                    }}
                >
                    <div>
                        <h1 style={{ marginBottom: '0.5rem' }}>Hello, {user.name}</h1>
                        <p style={{ color: 'var(--text-muted)' }}>{user.email}</p>
                        <p style={{ color: 'var(--text-muted)' }}>{user.phone}</p>
                    </div>
                    <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', flexWrap: 'wrap' }}>
                        {user.role === 'admin' && (
                            <button
                                onClick={() => navigate('/admin')}
                                className="btn btn-primary"
                                style={{ height: 'fit-content' }}
                            >
                                🛡️ Admin Control Panel
                            </button>
                        )}
                        <button 
                            onClick={handleLogout} 
                            className="btn btn-secondary"
                            style={{ height: 'fit-content' }}
                        >
                            Logout
                        </button>
                    </div>
                </div>

                <h2 className="section-title">My Listings ({myItems.length})</h2>
                
                {loadingItems ? (
                    <p>Loading your items...</p>
                ) : myItems.length > 0 ? (
                    <div className="grid">
                        {myItems.map(item => (
                            <ProductCard 
                                key={item.id} 
                                product={item} 
                                isOwner={true}
                                onDelete={handleDelete}
                            />
                        ))}
                    </div>
                ) : (
                    <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-muted)' }}>
                        <p>You haven't listed any items yet.</p>
                        <button 
                            className="btn btn-primary" 
                            style={{ marginTop: '1rem' }}
                            onClick={() => navigate('/sell')}
                        >
                            Start Selling
                        </button>
                    </div>
                )}
            </div>
        </PageTransition>
    );
};

export default Profile;
