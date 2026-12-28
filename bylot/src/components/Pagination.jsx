import React from 'react';
import { getPaginationItems } from '../utils/pagination';
import '../styles/Pagination.css';

const PAGE_SIZE_OPTIONS = [12, 24, 48];

const Pagination = ({
    page = 1,
    totalPages = 1,
    totalItems = 0,
    pageSize = 12,
    hasMore = false,
    approximate = false,
    loading = false,
    onPageChange,
    onPageSizeChange,
    className = '',
}) => {
    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.max(1, Number(pageSize) || 12);
    const effectiveTotalPages = Math.max(safePage + (hasMore ? 1 : 0), Number(totalPages) || 1);
    const canGoPrev = safePage > 1 && !loading;
    const canGoNext = (hasMore || safePage < effectiveTotalPages) && !loading;

    if (totalItems <= 0 && safePage <= 1) {
        return null;
    }

    const items = getPaginationItems(safePage, effectiveTotalPages, hasMore, 1);

    const handleSelectPage = (nextPage) => {
        if (loading || !onPageChange) return;
        const clamped = Math.max(1, nextPage);
        if (clamped === safePage) return;
        onPageChange(clamped);
    };

    return (
        <nav
            className={`bylot-pagination ${className}`.trim()}
            aria-label="Product pagination"
        >
            <div className="bylot-pagination-meta">
                <span className="bylot-pagination-summary">
                    {totalItems > 0 ? (
                        <>
                            Page <strong>{safePage}</strong> of{' '}
                            <strong>{approximate && hasMore ? `${effectiveTotalPages}+` : effectiveTotalPages}</strong>
                            {' '}•{' '}
                            <span>
                                {approximate && hasMore ? `~${totalItems}+` : totalItems}{' '}
                                {totalItems === 1 ? 'deal' : 'deals'}
                            </span>
                        </>
                    ) : (
                        <>Page <strong>{safePage}</strong></>
                    )}
                </span>

                {onPageSizeChange && (
                    <label className="bylot-page-size-label">
                        <span>Per page</span>
                        <select
                            className="bylot-page-size-select"
                            aria-label="Items per page"
                            value={safeLimit}
                            disabled={loading}
                            onChange={(e) => onPageSizeChange(Number(e.target.value))}
                        >
                            {PAGE_SIZE_OPTIONS.map((size) => (
                                <option key={size} value={size}>{size}</option>
                            ))}
                        </select>
                    </label>
                )}
            </div>

            <div className="bylot-pagination-controls">
                <button
                    type="button"
                    className="bylot-page-btn bylot-page-nav"
                    disabled={!canGoPrev}
                    onClick={() => handleSelectPage(safePage - 1)}
                    aria-label="Previous page"
                >
                    ‹ Prev
                </button>

                <div className="bylot-page-numbers">
                    {items.map((item) => {
                        if (typeof item !== 'number') {
                            return (
                                <span key={item} className="bylot-page-ellipsis" aria-hidden="true">
                                    …
                                </span>
                            );
                        }
                        const isActive = item === safePage;
                        return (
                            <button
                                key={item}
                                type="button"
                                className={`bylot-page-btn ${isActive ? 'is-active' : ''}`}
                                disabled={loading || isActive}
                                aria-current={isActive ? 'page' : undefined}
                                aria-label={`Page ${item}`}
                                onClick={() => handleSelectPage(item)}
                            >
                                {item}
                            </button>
                        );
                    })}
                </div>

                <button
                    type="button"
                    className="bylot-page-btn bylot-page-nav"
                    disabled={!canGoNext}
                    onClick={() => handleSelectPage(safePage + 1)}
                    aria-label="Next page"
                >
                    Next ›
                </button>
            </div>
        </nav>
    );
};

export default Pagination;
