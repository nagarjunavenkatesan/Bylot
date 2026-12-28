-- Migration: 0011_seed_marketplace_categories.sql
-- Description: Seed all active marketplace categories used across Sell, Edit, Category, and Browse flows
-- Safe to re-run (uses INSERT IGNORE without forcing primary keys so existing databases never collide)

INSERT IGNORE INTO categories (name, slug, description, is_active) VALUES
  ('Daily Essentials', 'daily-essentials', 'Groceries, household products, and everyday essentials', TRUE),
  ('Near Expiry', 'near-expiry', 'Safe products close to expiry at better prices', TRUE),
  ('Discount Products', 'discount-products', 'Marked-down products and deal stock', TRUE),
  ('Corporate Clearance', 'corporate-clearance', 'Bulk and clearance inventory from businesses', TRUE),
  ('Vegetables', 'vegetables', 'Fresh farm and surplus vegetables', TRUE),
  ('Fruits', 'fruits', 'Fresh and surplus seasonal fruits', TRUE),
  ('Dairy', 'dairy', 'Milk, curd, paneer, cheese, and dairy products', TRUE),
  ('Bakery', 'bakery', 'Bread, buns, cakes, and freshly baked goods', TRUE),
  ('Snacks', 'snacks', 'Packaged snacks and savory items', TRUE),
  ('Beverages', 'beverages', 'Juices, soft drinks, tea, coffee, and beverages', TRUE),
  ('Meat & Seafood', 'meat-seafood', 'Chilled meat, poultry, and seafood', TRUE),
  ('Frozen Foods', 'frozen-foods', 'Frozen vegetables, meals, and desserts', TRUE),
  ('Other', 'other', 'Other eligible surplus and discounted goods', TRUE);
