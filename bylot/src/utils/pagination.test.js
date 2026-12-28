import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPaginationMeta, getPaginationItems } from './pagination.js';

test('buildPaginationMeta normalizes complete server metadata and computes fallbacks', () => {
  const serverMeta = buildPaginationMeta(
    { page: 2, limit: 12, total: 35, totalPages: 3, hasMore: true, approximate: false },
    12
  );
  assert.deepEqual(serverMeta, {
    page: 2,
    limit: 12,
    total: 35,
    totalPages: 3,
    hasMore: true,
    approximate: false,
  });

  const approxMeta = buildPaginationMeta(
    { page: 1, limit: 12, total: 13, totalPages: 2, hasMore: true, approximate: true },
    12
  );
  assert.equal(approxMeta.hasMore, true);
  assert.equal(approxMeta.approximate, true);
  assert.equal(approxMeta.totalPages, 2);

  const fallbackMeta = buildPaginationMeta(null, 2, 1, 12);
  assert.deepEqual(fallbackMeta, {
    page: 1,
    limit: 12,
    total: 2,
    totalPages: 1,
    hasMore: false,
    approximate: false,
  });
});

test('getPaginationItems renders full range for small counts and compact ellipses for large counts', () => {
  assert.deepEqual(getPaginationItems(1, 1), [1]);
  assert.deepEqual(getPaginationItems(2, 5), [1, 2, 3, 4, 5]);
  assert.deepEqual(getPaginationItems(1, 10), [1, 2, 'ellipsis-right', 10]);
  assert.deepEqual(getPaginationItems(5, 10), [1, 'ellipsis-left', 4, 5, 6, 'ellipsis-right', 10]);
  assert.deepEqual(getPaginationItems(10, 10), [1, 'ellipsis-left', 9, 10]);
  assert.deepEqual(getPaginationItems(2, 2, true), [1, 2, 3]);
});
