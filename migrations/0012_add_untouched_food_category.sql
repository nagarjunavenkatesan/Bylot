-- Migration: 0012_add_untouched_food_category.sql
-- Description: Add Untouched Food category for fresh untouched surplus food at unbeatable prices
-- Safe to re-run (uses INSERT IGNORE without forcing primary keys)

INSERT IGNORE INTO categories (name, slug, description, is_active) VALUES
  ('Untouched Food', 'untouched-food', 'Fresh untouched surplus food at unbeatable prices', TRUE);
