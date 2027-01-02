import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import '../styles/BylotDialog.css';

const DialogContext = createContext(null);

function defaultTitleFor(type, variant) {
    if (type === 'confirm' && variant === 'danger') return 'Confirm Delete';
    if (type === 'confirm') return 'Confirm Action';
    if (variant === 'success') return 'Success';
    if (variant === 'danger') return 'Action Failed';
    if (variant === 'warning') return 'Notice';
    return 'Bylot';
}

export function DialogProvider({ children }) {
    const [queue, setQueue] = useState([]);
    const primaryBtnRef = useRef(null);
    const activeDialog = queue[0] || null;

    const enqueue = useCallback((item) => {
        return new Promise((resolve) => {
            setQueue((prev) => [
                ...prev,
                {
                    id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
                    ...item,
                    resolve,
                },
            ]);
        });
    }, []);

    const showAlert = useCallback((message, options = {}) => {
        const variant = options.variant || (/^(error|failed|unable|could not)/i.test(String(message)) ? 'danger' : 'info');
        return enqueue({
            type: 'alert',
            variant,
            title: options.title || defaultTitleFor('alert', variant),
            message: String(message ?? ''),
            confirmText: options.confirmText || 'OK',
        });
    }, [enqueue]);

    const showConfirm = useCallback((message, options = {}) => {
        const variant = options.variant || 'danger';
        return enqueue({
            type: 'confirm',
            variant,
            title: options.title || defaultTitleFor('confirm', variant),
            message: String(message ?? ''),
            confirmText: options.confirmText || (variant === 'danger' ? 'Delete' : 'Confirm'),
            cancelText: options.cancelText || 'Cancel',
        });
    }, [enqueue]);

    const closeActive = useCallback((result) => {
        setQueue((prev) => {
            if (prev.length === 0) return prev;
            const [head, ...rest] = prev;
            head.resolve(result);
            return rest;
        });
    }, []);

    useEffect(() => {
        if (!activeDialog) return undefined;
        const timer = setTimeout(() => {
            primaryBtnRef.current?.focus();
        }, 20);
        const onKeyDown = (e) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                closeActive(activeDialog.type === 'confirm' ? false : undefined);
            }
        };
        document.addEventListener('keydown', onKeyDown);
        return () => {
            clearTimeout(timer);
            document.removeEventListener('keydown', onKeyDown);
        };
    }, [activeDialog, closeActive]);

    const value = useMemo(() => ({ showAlert, showConfirm }), [showAlert, showConfirm]);

    return (
        <DialogContext.Provider value={value}>
            {children}
            {activeDialog && typeof document !== 'undefined' && createPortal(
                <div
                    className="bylot-dialog-overlay"
                    role="presentation"
                    onClick={(e) => {
                        e.stopPropagation();
                        closeActive(activeDialog.type === 'confirm' ? false : undefined);
                    }}
                >
                    <div
                        className={`bylot-dialog-card bylot-dialog-card--${activeDialog.variant}`}
                        role={activeDialog.type === 'confirm' ? 'alertdialog' : 'dialog'}
                        aria-modal="true"
                        aria-labelledby="bylot-dialog-title"
                        aria-describedby="bylot-dialog-desc"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="bylot-dialog-header">
                            <div className="bylot-dialog-brand">
                                <img
                                    src={`${import.meta.env.BASE_URL}bylot-logo.png`}
                                    alt="Bylot"
                                    width="28"
                                    height="28"
                                    className="bylot-dialog-logo"
                                />
                                <div>
                                    <span className="bylot-dialog-badge">Bylot</span>
                                    <h3 id="bylot-dialog-title" className="bylot-dialog-title">
                                        {activeDialog.title}
                                    </h3>
                                </div>
                            </div>
                            <button
                                type="button"
                                className="bylot-dialog-close"
                                aria-label="Close popup"
                                onClick={() => closeActive(activeDialog.type === 'confirm' ? false : undefined)}
                            >
                                ✕
                            </button>
                        </div>

                        <p id="bylot-dialog-desc" className="bylot-dialog-message">
                            {activeDialog.message}
                        </p>

                        <div className="bylot-dialog-actions">
                            {activeDialog.type === 'confirm' && (
                                <button
                                    type="button"
                                    className="btn btn-secondary"
                                    onClick={() => closeActive(false)}
                                >
                                    {activeDialog.cancelText}
                                </button>
                            )}
                            <button
                                ref={primaryBtnRef}
                                type="button"
                                className={`btn ${activeDialog.variant === 'danger' ? 'btn-danger' : 'btn-primary'}`}
                                onClick={() => closeActive(activeDialog.type === 'confirm' ? true : undefined)}
                            >
                                {activeDialog.confirmText}
                            </button>
                        </div>
                    </div>
                </div>,
                document.body
            )}
        </DialogContext.Provider>
    );
}

export function useDialog() {
    const ctx = useContext(DialogContext);
    if (!ctx) {
        return {
            showAlert: async () => {},
            showConfirm: async () => false,
        };
    }
    return ctx;
}
