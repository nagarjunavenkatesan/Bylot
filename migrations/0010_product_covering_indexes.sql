-- Migration: 0010_product_covering_indexes.sql
-- Description: Composite covering indexes for two-phase product ID scans across newest, price, discount, and category filters
-- Safe to re-run on existing databases

SET @idx10_1 = (
  SELECT COUNT(*)
  FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'products'
    AND INDEX_NAME = 'idx_products_status_created_id'
);
SET @s10_1 = IF(
  @idx10_1 = 0,
  'CREATE INDEX idx_products_status_created_id ON products (status, created_at DESC, id DESC)',
  'SELECT 1'
);
PREPARE stmt10_1 FROM @s10_1;
EXECUTE stmt10_1;
DEALLOCATE PREPARE stmt10_1;

SET @idx10_2 = (
  SELECT COUNT(*)
  FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'products'
    AND INDEX_NAME = 'idx_products_status_price_id'
);
SET @s10_2 = IF(
  @idx10_2 = 0,
  'CREATE INDEX idx_products_status_price_id ON products (status, selling_price ASC, id DESC)',
  'SELECT 1'
);
PREPARE stmt10_2 FROM @s10_2;
EXECUTE stmt10_2;
DEALLOCATE PREPARE stmt10_2;

SET @idx10_3 = (
  SELECT COUNT(*)
  FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'products'
    AND INDEX_NAME = 'idx_products_status_discount_id'
);
SET @s10_3 = IF(
  @idx10_3 = 0,
  'CREATE INDEX idx_products_status_discount_id ON products (status, discount_percent DESC, id DESC)',
  'SELECT 1'
);
PREPARE stmt10_3 FROM @s10_3;
EXECUTE stmt10_3;
DEALLOCATE PREPARE stmt10_3;

SET @idx10_4 = (
  SELECT COUNT(*)
  FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'products'
    AND INDEX_NAME = 'idx_products_status_cat_created_id'
);
SET @s10_4 = IF(
  @idx10_4 = 0,
  'CREATE INDEX idx_products_status_cat_created_id ON products (status, category_id, created_at DESC, id DESC)',
  'SELECT 1'
);
PREPARE stmt10_4 FROM @s10_4;
EXECUTE stmt10_4;
DEALLOCATE PREPARE stmt10_4;
