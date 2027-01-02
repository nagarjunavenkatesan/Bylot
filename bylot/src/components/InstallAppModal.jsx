import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';

export default function InstallAppModal({ isOpen, onClose, isIos }) {
  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="bylot-install-title"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        backgroundColor: 'rgba(11, 12, 14, 0.6)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1rem',
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '420px',
          background: 'var(--bg-solid)',
          color: 'var(--text-main)',
          border: '1px solid var(--border)',
          borderRadius: '14px',
          padding: '1.35rem 1.5rem',
          boxShadow: 'var(--shadow-lg)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <img
              src={`${import.meta.env.BASE_URL}bylot-logo.png`}
              alt="BYLOT app icon"
              width="34"
              height="34"
              style={{ borderRadius: '8px', objectFit: 'contain' }}
            />
            <h2 id="bylot-install-title" style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800 }}>
              Add BYLOT to Home Screen
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close install instructions"
            style={{
              background: 'var(--bg-subtle)',
              border: '1px solid var(--border)',
              color: 'var(--text-main)',
              borderRadius: '8px',
              width: '32px',
              height: '32px',
              cursor: 'pointer',
              fontWeight: 700,
            }}
          >
            ✕
          </button>
        </div>

        <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', lineHeight: 1.55, marginBottom: '1rem' }}>
          Open BYLOT directly from your home screen or desktop like an app for fast local deal browsing:
        </p>

        {isIos ? (
          <ol style={{ paddingLeft: '1.2rem', margin: '0 0 1rem', display: 'grid', gap: '0.5rem', fontSize: '0.9rem', lineHeight: 1.5 }}>
            <li>Tap the <strong>Share</strong> icon in Safari&apos;s toolbar.</li>
            <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
            <li>Tap <strong>Add</strong> in the top-right corner.</li>
          </ol>
        ) : (
          <ol style={{ paddingLeft: '1.2rem', margin: '0 0 1rem', display: 'grid', gap: '0.5rem', fontSize: '0.9rem', lineHeight: 1.5 }}>
            <li>Open your browser menu (<strong>⋮</strong> on Android Chrome, or the <strong>Install</strong> icon in the desktop address bar).</li>
            <li>Select <strong>Add to Home screen</strong> or <strong>Install BYLOT</strong>.</li>
            <li>Confirm to place the BYLOT icon on your home screen.</li>
          </ol>
        )}

        <button
          type="button"
          className="btn btn-primary"
          style={{ width: '100%' }}
          onClick={onClose}
        >
          Got it
        </button>
      </div>
    </div>,
    document.body
  );
}
