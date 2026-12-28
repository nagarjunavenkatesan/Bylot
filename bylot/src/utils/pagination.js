/**
 * Normalizes pagination metadata from API responses or local arrays.
 */
export function buildPaginationMeta(rawMeta, itemsCount = 0, fallbackPage = 1, fallbackLimit = 12) {
  const safeLimit = Math.max(1, Number(rawMeta?.limit) || Number(fallbackLimit) || 12);
  const safePage = Math.max(1, Number(rawMeta?.page) || Number(fallbackPage) || 1);
  const count = Math.max(0, Number(itemsCount) || 0);
  const hasMore = Boolean(rawMeta?.hasMore);
  const approximate = Boolean(rawMeta?.approximate);

  const rawTotal = Number(rawMeta?.total);
  const total = Number.isFinite(rawTotal) && rawTotal >= 0
    ? rawTotal
    : (safePage - 1) * safeLimit + count + (hasMore ? 1 : 0);

  const rawTotalPages = Number(rawMeta?.totalPages);
  const computedPages = Math.max(1, Math.ceil(total / safeLimit));
  const totalPages = Math.max(
    safePage + (hasMore ? 1 : 0),
    Number.isFinite(rawTotalPages) && rawTotalPages >= 1 ? rawTotalPages : computedPages
  );

  return {
    page: safePage,
    limit: safeLimit,
    total,
    totalPages,
    hasMore,
    approximate,
  };
}

/**
 * Generates compact page-button tokens (numbers + ellipses) around the active page.
 */
export function getPaginationItems(currentPage, totalPages, hasMore = false, siblingCount = 1) {
  const safeCurrent = Math.max(1, Number(currentPage) || 1);
  const effectiveTotal = Math.max(safeCurrent + (hasMore ? 1 : 0), Number(totalPages) || 1);

  const maxDirectButtons = siblingCount * 2 + 5;
  if (effectiveTotal <= maxDirectButtons) {
    return Array.from({ length: effectiveTotal }, (_, idx) => idx + 1);
  }

  const leftSibling = Math.max(safeCurrent - siblingCount, 1);
  const rightSibling = Math.min(safeCurrent + siblingCount, effectiveTotal);

  const showLeftEllipsis = leftSibling > 2;
  const showRightEllipsis = rightSibling < effectiveTotal - 1;

  const items = [1];

  if (showLeftEllipsis) {
    items.push('ellipsis-left');
  } else {
    for (let p = 2; p < leftSibling; p += 1) {
      items.push(p);
    }
  }

  for (let p = Math.max(2, leftSibling); p <= Math.min(effectiveTotal - 1, rightSibling); p += 1) {
    items.push(p);
  }

  if (showRightEllipsis) {
    items.push('ellipsis-right');
  } else {
    for (let p = rightSibling + 1; p < effectiveTotal; p += 1) {
      items.push(p);
    }
  }

  if (effectiveTotal > 1) {
    items.push(effectiveTotal);
  }

  return items;
}
