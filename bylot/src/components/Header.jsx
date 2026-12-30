import React, { useEffect, useRef } from 'react';
import { Link, NavLink } from 'react-router-dom';
import '../styles/Header.css';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../api/backendApi';
import usePwaInstall from '../hooks/usePwaInstall';
import InstallAppModal from './InstallAppModal';

const Header = ({ theme, toggleTheme }) => {
    const [isMenuOpen, setIsMenuOpen] = React.useState(false);
    const [sellerApproved, setSellerApproved] = React.useState(false);
    const { user } = useAuth();
    const { isInstalled, isIos, showGuideModal, triggerInstall, closeGuideModal } = usePwaInstall();
    const navRef = useRef(null);

    const toggleMenu = () => {
        setIsMenuOpen(!isMenuOpen);
    };

    const userId = user?.id;
    const userRole = user?.role;

    useEffect(() => {
        let cancelled = false;
        if (userId && (userRole === 'seller' || userRole === 'admin')) {
            apiRequest('/api/sellers/profile')
                .then(res => {
                    if (!cancelled) setSellerApproved(res?.data?.approval_status === 'approved');
                })
                .catch(() => {
                    if (!cancelled) setSellerApproved(false);
                });
        }
        return () => {
            cancelled = true;
            setSellerApproved(false);
        };
    }, [userId, userRole]);

    useEffect(() => {
        if (!isMenuOpen) return undefined;
        const onKey = (e) => {
            if (e.key === 'Escape') setIsMenuOpen(false);
        };
        const prevOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        document.addEventListener('keydown', onKey);
        return () => {
            document.body.style.overflow = prevOverflow;
            document.removeEventListener('keydown', onKey);
        };
    }, [isMenuOpen]);

    return (
        <header className={`header ${isMenuOpen ? 'menu-open' : ''}`}>
            {isMenuOpen && (
                <button
                    type="button"
                    className="nav-overlay"
                    aria-label="Close menu"
                    onClick={() => setIsMenuOpen(false)}
                />
            )}
            <div className="container header-content">
                <div className="logo">
                    <Link to="/" style={{ textDecoration: 'none', display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                        <img
                            src={`${import.meta.env.BASE_URL}bylot-logo.png`}
                            alt="Bylot Logo"
                            style={{ width: '34px', height: '34px', objectFit: 'contain', display: 'inline-block', flexShrink: 0 }}
                        />
                        <span className="brand-wordmark">Bylot</span>
                    </Link>
                </div>

                <button className="mobile-menu-btn" onClick={toggleMenu} aria-label="Toggle Menu">
                    <span className={`hamburger ${isMenuOpen ? 'open' : ''}`}></span>
                </button>

                <nav ref={navRef} className={`nav ${isMenuOpen ? 'nav-open' : ''}`} id="main-nav">
                    <NavLink to="/" end className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`} onClick={() => setIsMenuOpen(false)}>Home</NavLink>
                    <NavLink to={user ? "/sell" : "/login"} className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`} onClick={() => setIsMenuOpen(false)}>Sell Surplus</NavLink>
                    <NavLink to="/about" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`} onClick={() => setIsMenuOpen(false)}>About</NavLink>
                    <NavLink to="/faq" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`} onClick={() => setIsMenuOpen(false)}>FAQ</NavLink>
                    <NavLink to="/feedback" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`} onClick={() => setIsMenuOpen(false)}>Feedback</NavLink>
                    {sellerApproved && (
                        <Link to="/seller/orders" className="nav-link" onClick={() => setIsMenuOpen(false)}>Seller orders</Link>
                    )}
                    {user?.role === 'admin' && (
                        <Link to="/admin" className="nav-link" style={{ color: 'var(--primary)', fontWeight: '700' }} onClick={() => setIsMenuOpen(false)}>Admin Panel</Link>
                    )}
                    <button onClick={toggleTheme} className="theme-toggle" aria-label="Toggle Theme" title={theme === 'light' ? 'Switch to Dark Mode' : 'Switch to Light Mode'}>
                        {theme === 'light' ? '🌙' : '☀️'}
                    </button>
                    {!isInstalled && (
                        <button
                            type="button"
                            className="btn btn-secondary btn-sm mobile-install-btn"
                            onClick={() => {
                                setIsMenuOpen(false);
                                triggerInstall();
                            }}
                        >
                            Add to Home Screen
                        </button>
                    )}
                    {user ? (
                        <Link to="/profile" className="btn btn-secondary btn-sm" style={{ textDecoration: 'none' }} onClick={() => setIsMenuOpen(false)}>Profile</Link>
                    ) : (
                        <Link to="/login" className="btn btn-primary btn-sm" style={{ textDecoration: 'none' }} onClick={() => setIsMenuOpen(false)}>Sign In</Link>
                    )}
                </nav>
            </div>
            <InstallAppModal isOpen={showGuideModal} onClose={closeGuideModal} isIos={isIos} />
        </header>
    );
};

export default Header;
