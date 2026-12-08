-- Migration: 0009_product_list_perf_index.sql
-- Description: Composite descending index (status, created_at DESC, id DESC) for zero-filesort deterministic product listings
-- Safe to re-run on existing databases

SET @idx9 = (
  SELECT COUNT(*)
  FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'products'
    AND INDEX_NAME = 'idx_products_status_created_id'
);
SET @s9 = IF(
  @idx9 = 0,
  'CREATE INDEX idx_products_status_created_id ON products (status, created_at DESC, id DESC)',
  'SELECT 1'
);
PREPARE stmt9 FROM @s9;
EXECUTE stmt9;
DEALLOCATE PREPARE stmt9;
