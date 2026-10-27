-- ============================================================
-- TechShop PostgreSQL Schema for Supabase
-- ============================================================

-- 1. Users Table
CREATE TABLE IF NOT EXISTS users (
  id BIGINT PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  username VARCHAR(191) NOT NULL UNIQUE,
  email VARCHAR(191) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role VARCHAR(50) NOT NULL DEFAULT 'team',
  permissions TEXT,
  active BOOLEAN DEFAULT TRUE,
  token_version INT DEFAULT 1,
  reset_token_hash VARCHAR(255) DEFAULT '',
  reset_expires VARCHAR(100) DEFAULT '',
  created_at VARCHAR(100) DEFAULT '',
  updated_at VARCHAR(100) DEFAULT '',
  last_login VARCHAR(100) DEFAULT ''
);

-- 2. Categories Table
CREATE TABLE IF NOT EXISTS categories (
  id BIGINT PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  parent_id BIGINT DEFAULT 0,
  description TEXT,
  image VARCHAR(255) DEFAULT '',
  active BOOLEAN DEFAULT TRUE,
  created_at VARCHAR(100) DEFAULT '',
  updated_at VARCHAR(100) DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_categories_parent ON categories(parent_id);

-- 3. Products Table
CREATE TABLE IF NOT EXISTS products (
  id BIGINT PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  sku VARCHAR(191) NOT NULL UNIQUE,
  category_id BIGINT DEFAULT 0,
  subcategory_id BIGINT DEFAULT 0,
  brand VARCHAR(255) DEFAULT '',
  description TEXT,
  purchase_price NUMERIC(12,2) DEFAULT 0.00,
  selling_price NUMERIC(12,2) DEFAULT 0.00,
  discount_type VARCHAR(50) DEFAULT 'none',
  discount_value NUMERIC(12,2) DEFAULT 0.00,
  quantity_tiers TEXT,
  final_price NUMERIC(12,2) DEFAULT 0.00,
  stock_qty INT DEFAULT 0,
  min_stock INT DEFAULT 0,
  images TEXT,
  active BOOLEAN DEFAULT TRUE,
  created_at VARCHAR(100) DEFAULT '',
  updated_at VARCHAR(100) DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_products_category ON products(category_id);
CREATE INDEX IF NOT EXISTS idx_products_sku ON products(sku);

-- 4. Stock Movements (Inventory History) Table
CREATE TABLE IF NOT EXISTS stock_movements (
  id BIGINT PRIMARY KEY,
  created_at VARCHAR(100) DEFAULT '',
  product_id BIGINT NOT NULL,
  sku VARCHAR(191) DEFAULT '',
  product_name VARCHAR(255) DEFAULT '',
  type VARCHAR(50) DEFAULT '',
  qty INT DEFAULT 0,
  balance_after INT DEFAULT 0,
  reference VARCHAR(255) DEFAULT '',
  note TEXT,
  user_id BIGINT DEFAULT 0,
  user_name VARCHAR(255) DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_stock_movements_product ON stock_movements(product_id);

-- 5. Shopkeepers / Customers Table
CREATE TABLE IF NOT EXISTS shopkeepers (
  id BIGINT PRIMARY KEY,
  code VARCHAR(100) DEFAULT '',
  name VARCHAR(255) NOT NULL,
  shop_name VARCHAR(255) DEFAULT '',
  mobile VARCHAR(50) DEFAULT '',
  whatsapp VARCHAR(50) DEFAULT '',
  address TEXT,
  city VARCHAR(100) DEFAULT '',
  area VARCHAR(100) DEFAULT '',
  email VARCHAR(191) DEFAULT '',
  tax_info VARCHAR(255) DEFAULT '',
  notes TEXT,
  active BOOLEAN DEFAULT TRUE,
  created_by VARCHAR(255) DEFAULT '',
  created_at VARCHAR(100) DEFAULT '',
  updated_at VARCHAR(100) DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_shopkeepers_code ON shopkeepers(code);

-- 6. Orders Table
CREATE TABLE IF NOT EXISTS orders (
  id BIGINT PRIMARY KEY,
  order_no VARCHAR(100) NOT NULL UNIQUE,
  created_at VARCHAR(100) DEFAULT '',
  updated_at VARCHAR(100) DEFAULT '',
  user_id BIGINT DEFAULT 0,
  user_name VARCHAR(255) DEFAULT '',
  shopkeeper_id BIGINT DEFAULT 0,
  shopkeeper_name VARCHAR(255) DEFAULT '',
  shop_name VARCHAR(255) DEFAULT '',
  subtotal NUMERIC(12,2) DEFAULT 0.00,
  total_discount NUMERIC(12,2) DEFAULT 0.00,
  tax_percent NUMERIC(5,2) DEFAULT 0.00,
  tax_amount NUMERIC(12,2) DEFAULT 0.00,
  grand_total NUMERIC(12,2) DEFAULT 0.00,
  status VARCHAR(50) DEFAULT 'confirmed',
  payment_status VARCHAR(50) DEFAULT 'unpaid',
  paid_amount NUMERIC(12,2) DEFAULT 0.00,
  notes TEXT,
  invoice_id BIGINT DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_orders_order_no ON orders(order_no);
CREATE INDEX IF NOT EXISTS idx_orders_shopkeeper ON orders(shopkeeper_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);

-- 7. Order Items Table
CREATE TABLE IF NOT EXISTS order_items (
  id BIGINT PRIMARY KEY,
  order_id BIGINT NOT NULL,
  product_id BIGINT NOT NULL,
  sku VARCHAR(191) DEFAULT '',
  name VARCHAR(255) NOT NULL,
  category VARCHAR(255) DEFAULT '',
  qty INT DEFAULT 1,
  unit_price NUMERIC(12,2) DEFAULT 0.00,
  discount NUMERIC(12,2) DEFAULT 0.00,
  line_total NUMERIC(12,2) DEFAULT 0.00
);
CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);

-- 8. Invoices Table
CREATE TABLE IF NOT EXISTS invoices (
  id BIGINT PRIMARY KEY,
  invoice_no VARCHAR(100) NOT NULL UNIQUE,
  order_id BIGINT NOT NULL,
  order_no VARCHAR(100) DEFAULT '',
  created_at VARCHAR(100) DEFAULT '',
  whatsapp_status VARCHAR(50) DEFAULT 'not_sent',
  whatsapp_sent_at VARCHAR(100) DEFAULT '',
  whatsapp_message_id VARCHAR(255) DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_invoices_no ON invoices(invoice_no);
CREATE INDEX IF NOT EXISTS idx_invoices_order ON invoices(order_id);

-- 9. Settings Table (Key-Value configuration)
CREATE TABLE IF NOT EXISTS settings (
  key VARCHAR(191) PRIMARY KEY,
  value TEXT
);

-- 10. Audit Log Table
CREATE TABLE IF NOT EXISTS audit_log (
  id BIGINT PRIMARY KEY,
  created_at VARCHAR(100) DEFAULT '',
  user_id BIGINT DEFAULT 0,
  user_name VARCHAR(255) DEFAULT '',
  action VARCHAR(100) NOT NULL,
  entity VARCHAR(100) DEFAULT '',
  entity_id VARCHAR(100) DEFAULT '',
  details TEXT,
  old_value TEXT,
  new_value TEXT
);
CREATE INDEX IF NOT EXISTS idx_audit_log_created ON audit_log(created_at);
CREATE INDEX IF NOT EXISTS idx_audit_log_user ON audit_log(user_id);
