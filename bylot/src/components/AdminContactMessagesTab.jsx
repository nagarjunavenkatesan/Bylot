import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    FaCheckSquare,
    FaEnvelope,
    FaEnvelopeOpenText,
    FaExclamationTriangle,
    FaEye,
    FaSearch,
    FaSyncAlt,
    FaTrash,
} from 'react-icons/fa';

function formatMessageDate(iso) {
    if (!iso) return 'N/A';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return 'N/A';
    return d.toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });
}

export default function AdminContactMessagesTab({ adminRequest, onUnreadCountChange }) {
    const [messages, setMessages] = useState([]);
    const [totalCount, setTotalCount] = useState(0);
    const [unreadCount, setUnreadCount] = useState(0);
    const [loading, setLoading] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState('all');
    const [selectedIds, setSelectedIds] = useState(new Set());
    const [viewingMessage, setViewingMessage] = useState(null);
    const [confirmModal, setConfirmModal] = useState({ open: false, type: null, item: null });

    const syncUnreadCount = useCallback((count) => {
        setUnreadCount(count);
        if (typeof onUnreadCountChange === 'function') {
            onUnreadCountChange(count);
        }
    }, [onUnreadCountChange]);

    const fetchMessages = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const res = await adminRequest('/api/admin/contact-messages?limit=300');
            const payload = res?.data || {};
            const list = Array.isArray(payload.messages) ? payload.messages : [];
            setMessages(list);
            setTotalCount(Number(payload.total ?? list.length));
            syncUnreadCount(Number(payload.unreadCount ?? list.filter(m => m.status !== 'read').length));
        } catch (err) {
            setError(err.message || 'Unable to load contact messages.');
        } finally {
            setLoading(false);
        }
    }, [adminRequest, syncUnreadCount]);

    useEffect(() => {
        fetchMessages();
    }, [fetchMessages]);

    const filteredMessages = useMemo(() => {
        const q = search.trim().toLowerCase();
        return messages.filter((m) => {
            const normalizedStatus = m.status === 'read' ? 'read' : 'unread';
            if (statusFilter !== 'all' && normalizedStatus !== statusFilter) return false;
            if (!q) return true;
            return [m.id, m.name, m.email, m.subject, m.message].some((field) =>
                String(field || '').toLowerCase().includes(q)
            );
        });
    }, [messages, search, statusFilter]);

    const visibleIds = useMemo(() => filteredMessages.map(m => m.id), [filteredMessages]);
    const allVisibleSelected = visibleIds.length > 0 && visibleIds.every(id => selectedIds.has(id));
    const someVisibleSelected = visibleIds.some(id => selectedIds.has(id));

    const toggleSelectAll = () => {
        setSelectedIds((prev) => {
            const next = new Set(prev);
            if (allVisibleSelected) {
                visibleIds.forEach(id => next.delete(id));
            } else {
                visibleIds.forEach(id => next.add(id));
            }
            return next;
        });
    };

    const toggleSelectOne = (id) => {
        setSelectedIds((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    };

    const handleViewMessage = async (item) => {
        setViewingMessage(item);
        setNotice('');
        if (item.status !== 'read') {
            try {
                const res = await adminRequest(`/api/admin/contact-messages/${encodeURIComponent(item.id)}/read`, {
                    method: 'PATCH',
                });
                const updated = res?.data?.record;
                const nextUnread = res?.data?.unreadCount;
                if (updated) {
                    setMessages(prev => prev.map(m => (m.id === item.id ? updated : m)));
                    setViewingMessage(updated);
                }
                if (typeof nextUnread === 'number') {
                    syncUnreadCount(nextUnread);
                }
            } catch {
                // Keep modal open even if read-status update fails silently
            }
        }
    };

    const handleDeleteConfirmed = async () => {
        setDeleting(true);
        setError('');
        setNotice('');
        try {
            if (confirmModal.type === 'single' && confirmModal.item) {
                const id = confirmModal.item.id;
                const res = await adminRequest(`/api/admin/contact-messages/${encodeURIComponent(id)}`, {
                    method: 'DELETE',
                });
                setMessages(prev => prev.filter(m => m.id !== id));
                setTotalCount(Number(res?.data?.remainingTotal ?? Math.max(0, totalCount - 1)));
                if (typeof res?.data?.unreadCount === 'number') {
                    syncUnreadCount(res.data.unreadCount);
                }
                setSelectedIds((prev) => {
                    const next = new Set(prev);
                    next.delete(id);
                    return next;
                });
                if (viewingMessage?.id === id) setViewingMessage(null);
                setNotice('Message deleted.');
            } else if (confirmModal.type === 'selected') {
                const idsToDelete = Array.from(selectedIds);
                if (idsToDelete.length > 0) {
                    const res = await adminRequest('/api/admin/contact-messages/selected', {
                        method: 'DELETE',
                        body: JSON.stringify({ ids: idsToDelete }),
                    });
                    const deletedSet = new Set(idsToDelete);
                    setMessages(prev => prev.filter(m => !deletedSet.has(m.id)));
                    setTotalCount(Number(res?.data?.remainingTotal ?? 0));
                    if (typeof res?.data?.unreadCount === 'number') {
                        syncUnreadCount(res.data.unreadCount);
                    }
                    setSelectedIds(new Set());
                    if (viewingMessage && deletedSet.has(viewingMessage.id)) {
                        setViewingMessage(null);
                    }
                    setNotice(`Deleted ${res?.data?.deletedCount ?? idsToDelete.length} selected message(s).`);
                }
            }
            setConfirmModal({ open: false, type: null, item: null });
        } catch (err) {
            setError(err.message || 'Delete operation failed.');
        } finally {
            setDeleting(false);
        }
    };

    return (
        <div className="contact-messages-section">
            <div className="expired-banner">
                <div className="expired-banner-left">
                    <div className="expired-banner-icon" style={{ background: 'rgba(79, 70, 229, 0.12)', color: 'var(--primary)' }}>
                        <FaEnvelopeOpenText />
                    </div>
                    <div className="expired-banner-text">
                        <h3>Contact Us Messages ({totalCount})</h3>
                        <p>
                            All inquiries submitted through the Contact Us page appear here.
                            {unreadCount > 0 && (
                                <strong style={{ color: 'var(--primary)', marginLeft: '0.4rem' }}>
                                    {unreadCount} unread
                                </strong>
                            )}
                        </p>
                    </div>
                </div>
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                    {['all', 'unread', 'read'].map((filterKey) => (
                        <button
                            key={filterKey}
                            type="button"
                            className={`btn btn-sm ${statusFilter === filterKey ? 'btn-primary' : 'btn-secondary'}`}
                            onClick={() => setStatusFilter(filterKey)}
                        >
                            {filterKey === 'all' ? `All (${totalCount})` : filterKey === 'unread' ? `Unread (${unreadCount})` : `Read (${Math.max(0, totalCount - unreadCount)})`}
                        </button>
                    ))}
                </div>
            </div>

            {notice && <p className="admin-alert success">{notice}</p>}
            {error && <p className="admin-alert error">{error}</p>}

            <div className="expired-toolbar" style={{ marginBottom: '1rem' }}>
                <div className="expired-search-wrap">
                    <FaSearch />
                    <input
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search messages by name, email, subject, or message…"
                        aria-label="Search contact messages"
                    />
                </div>

                <div className="expired-actions-group">
                    <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={toggleSelectAll}
                        disabled={filteredMessages.length === 0 || deleting}
                    >
                        <FaCheckSquare /> {allVisibleSelected ? 'Deselect All' : `Select All (${filteredMessages.length})`}
                    </button>

                    {selectedIds.size > 0 && (
                        <span className="selection-counter">
                            <strong>{selectedIds.size}</strong> selected
                        </span>
                    )}

                    <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        disabled={selectedIds.size === 0 || deleting}
                        onClick={() => setConfirmModal({ open: true, type: 'selected', item: null })}
                    >
                        <FaTrash /> Delete Selected ({selectedIds.size})
                    </button>

                    <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={fetchMessages}
                        disabled={loading}
                    >
                        <FaSyncAlt /> Refresh
                    </button>
                </div>
            </div>

            {loading && messages.length === 0 ? (
                <div className="admin-empty">Loading contact messages…</div>
            ) : filteredMessages.length === 0 ? (
                <div className="admin-empty">
                    {messages.length === 0
                        ? 'No Contact Us messages received yet.'
                        : 'No messages match your search or filter.'}
                </div>
            ) : (
                <div className="admin-table-wrap">
                    <table className="admin-table">
                        <thead>
                            <tr>
                                <th style={{ width: '40px' }}>
                                    <input
                                        type="checkbox"
                                        checked={allVisibleSelected}
                                        ref={(el) => {
                                            if (el) el.indeterminate = someVisibleSelected && !allVisibleSelected;
                                        }}
                                        onChange={toggleSelectAll}
                                        aria-label="Select all contact messages"
                                    />
                                </th>
                                <th>Status</th>
                                <th>Sender</th>
                                <th>Subject &amp; Message</th>
                                <th>Received</th>
                                <th>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredMessages.map((item) => {
                                const isSelected = selectedIds.has(item.id);
                                const isUnread = item.status !== 'read';
                                return (
                                    <tr key={item.id} className={`${isSelected ? 'row-selected' : ''} ${isUnread ? 'contact-row-unread' : ''}`.trim()}>
                                        <td>
                                            <input
                                                type="checkbox"
                                                checked={isSelected}
                                                onChange={() => toggleSelectOne(item.id)}
                                                aria-label={`Select message from ${item.name}`}
                                            />
                                        </td>
                                        <td>
                                            <span className={`admin-status ${isUnread ? 'unread' : 'read'}`}>
                                                {isUnread ? 'unread' : 'read'}
                                            </span>
                                        </td>
                                        <td>
                                            <div><strong>{item.name}</strong></div>
                                            <div className="contact-msg-email">{item.email}</div>
                                        </td>
                                        <td>
                                            <div style={{ fontWeight: isUnread ? 700 : 600 }}>{item.subject}</div>
                                            <div className="contact-msg-preview">{item.message}</div>
                                        </td>
                                        <td style={{ whiteSpace: 'nowrap', fontSize: '0.84rem' }}>
                                            {formatMessageDate(item.createdAt)}
                                        </td>
                                        <td>
                                            <div className="contact-row-actions">
                                                <button
                                                    type="button"
                                                    className="btn btn-secondary btn-sm"
                                                    onClick={() => handleViewMessage(item)}
                                                >
                                                    <FaEye /> View
                                                </button>
                                                <button
                                                    type="button"
                                                    className="btn btn-danger btn-sm"
                                                    disabled={deleting}
                                                    onClick={() => setConfirmModal({ open: true, type: 'single', item })}
                                                >
                                                    <FaTrash /> Delete
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            )}

            {/* View Message Detail Modal */}
            {viewingMessage && (
                <div
                    className="admin-modal-backdrop"
                    onClick={() => setViewingMessage(null)}
                    role="presentation"
                >
                    <div
                        className="admin-modal contact-detail-modal"
                        onClick={(e) => e.stopPropagation()}
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="contact-view-modal-title"
                    >
                        <div className="admin-modal-header">
                            <div className="admin-modal-icon" style={{ background: 'rgba(79, 70, 229, 0.14)', color: 'var(--primary)' }}>
                                <FaEnvelope />
                            </div>
                            <div>
                                <h3 id="contact-view-modal-title" style={{ margin: 0 }}>{viewingMessage.subject}</h3>
                                <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
                                    Ref: <code>{viewingMessage.id}</code> • {formatMessageDate(viewingMessage.createdAt)}
                                </div>
                            </div>
                        </div>

                        <div className="contact-msg-meta">
                            <div><strong>From:</strong> {viewingMessage.name}</div>
                            <div>
                                <strong>Email:</strong>{' '}
                                <a href={`mailto:${viewingMessage.email}`} style={{ color: 'var(--primary)', fontWeight: 600 }}>
                                    {viewingMessage.email}
                                </a>
                            </div>
                        </div>

                        <div className="contact-msg-body">{viewingMessage.message}</div>

                        <div className="admin-modal-footer">
                            <a
                                href={`mailto:${viewingMessage.email}?subject=${encodeURIComponent(`Re: ${viewingMessage.subject}`)}`}
                                className="btn btn-secondary btn-sm"
                            >
                                <FaEnvelope /> Reply by Email
                            </a>
                            <button
                                type="button"
                                className="btn btn-danger btn-sm"
                                disabled={deleting}
                                onClick={() => setConfirmModal({ open: true, type: 'single', item: viewingMessage })}
                            >
                                <FaTrash /> Delete
                            </button>
                            <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                onClick={() => setViewingMessage(null)}
                            >
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Delete Confirmation Modal */}
            {confirmModal.open && (
                <div
                    className="admin-modal-backdrop"
                    onClick={() => !deleting && setConfirmModal({ open: false, type: null, item: null })}
                    role="presentation"
                >
                    <div
                        className="admin-modal"
                        onClick={(e) => e.stopPropagation()}
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="contact-delete-modal-title"
                    >
                        <div className="admin-modal-header">
                            <div className="admin-modal-icon danger">
                                <FaExclamationTriangle />
                            </div>
                            <h3 id="contact-delete-modal-title">
                                {confirmModal.type === 'selected'
                                    ? `Delete ${selectedIds.size} Selected Message(s)?`
                                    : 'Delete Contact Message?'}
                            </h3>
                        </div>
                        <div className="admin-modal-body">
                            {confirmModal.type === 'selected' ? (
                                <p>
                                    Are you sure you want to delete <strong>{selectedIds.size}</strong> selected contact message(s)?
                                    <br /><br />
                                    <span className="admin-modal-warning">⚠ This action cannot be undone.</span>
                                </p>
                            ) : (
                                <p>
                                    Are you sure you want to delete the message from <strong>{confirmModal.item?.name}</strong>?
                                    <br /><br />
                                    <span className="admin-modal-warning">⚠ This action cannot be undone.</span>
                                </p>
                            )}
                        </div>
                        <div className="admin-modal-footer">
                            <button
                                type="button"
                                className="btn btn-secondary"
                                disabled={deleting}
                                onClick={() => setConfirmModal({ open: false, type: null, item: null })}
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                className="btn btn-danger"
                                disabled={deleting}
                                onClick={handleDeleteConfirmed}
                            >
                                {deleting ? 'Deleting…' : confirmModal.type === 'selected' ? `Delete (${selectedIds.size})` : 'Delete Message'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
