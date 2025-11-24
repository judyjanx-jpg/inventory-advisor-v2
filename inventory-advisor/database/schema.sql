-- INVENTORY ADVISOR DATABASE SCHEMA

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Business Profile
CREATE TABLE IF NOT EXISTS business_profile (
  id SERIAL PRIMARY KEY,
  business_name VARCHAR(200),
  business_type VARCHAR(100) DEFAULT 'amazon_fba',
  product_category VARCHAR(200),
  seller_id VARCHAR(50),
  primary_marketplace VARCHAR(20) DEFAULT 'amazon_us',
  timezone VARCHAR(50) DEFAULT 'America/New_York',
  currency VARCHAR(3) DEFAULT 'USD',
  target_fba_days INTEGER DEFAULT 45,
  target_total_days INTEGER DEFAULT 180,
  safety_stock_days INTEGER DEFAULT 14,
  peak_months JSONB DEFAULT '[]',
  slow_months JSONB DEFAULT '[]',
  min_profit_margin DECIMAL(5,2) DEFAULT 20.0,
  alert_style VARCHAR(20) DEFAULT 'gentle',
  interview_completed BOOLEAN DEFAULT false,
  interview_completed_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Users
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  email VARCHAR(200) UNIQUE NOT NULL,
  password_hash VARCHAR(255),
  name VARCHAR(100),
  role VARCHAR(50) DEFAULT 'owner',
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP DEFAULT NOW()
);

-- Suppliers
CREATE TABLE IF NOT EXISTS suppliers (
  id SERIAL PRIMARY KEY,
  name VARCHAR(200) NOT NULL,
  email VARCHAR(200),
  phone VARCHAR(50),
  lead_time_days INTEGER DEFAULT 21,
  minimum_order_value DECIMAL(10,2),
  minimum_order_quantity INTEGER,
  payment_terms VARCHAR(100),
  status VARCHAR(20) DEFAULT 'active',
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Products
CREATE TABLE IF NOT EXISTS products (
  id SERIAL PRIMARY KEY,
  sku VARCHAR(100) UNIQUE NOT NULL,
  title VARCHAR(500) NOT NULL,
  description TEXT,
  brand VARCHAR(100),
  category VARCHAR(200),
  asin VARCHAR(20),
  fnsku VARCHAR(20),
  upc VARCHAR(20),
  cost DECIMAL(10,2),
  price DECIMAL(10,2),
  supplier_id INTEGER REFERENCES suppliers(id),
  supplier_sku VARCHAR(100),
  weight_oz DECIMAL(8,2),
  length_in DECIMAL(8,2),
  width_in DECIMAL(8,2),
  height_in DECIMAL(8,2),
  prep_type VARCHAR(50) DEFAULT 'none',
  labeling_required BOOLEAN DEFAULT true,
  status VARCHAR(20) DEFAULT 'active',
  launch_date DATE,
  image_url VARCHAR(500),
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- SKU Mappings
CREATE TABLE IF NOT EXISTS sku_mappings (
  id SERIAL PRIMARY KEY,
  master_sku VARCHAR(100) NOT NULL REFERENCES products(sku) ON DELETE CASCADE,
  channel VARCHAR(50) NOT NULL,
  channel_sku VARCHAR(100) NOT NULL,
  channel_product_id VARCHAR(100),
  channel_fnsku VARCHAR(50),
  channel_price DECIMAL(10,2),
  channel_currency VARCHAR(3) DEFAULT 'USD',
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(channel, channel_sku)
);

-- Warehouse Inventory
CREATE TABLE IF NOT EXISTS warehouse_inventory (
  id SERIAL PRIMARY KEY,
  master_sku VARCHAR(100) NOT NULL REFERENCES products(sku) ON DELETE CASCADE,
  available INTEGER DEFAULT 0,
  reserved INTEGER DEFAULT 0,
  updated_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(master_sku)
);

-- Channel Inventory
CREATE TABLE IF NOT EXISTS channel_inventory (
  id SERIAL PRIMARY KEY,
  master_sku VARCHAR(100) NOT NULL REFERENCES products(sku) ON DELETE CASCADE,
  channel VARCHAR(50) NOT NULL,
  channel_sku VARCHAR(100),
  fba_available INTEGER DEFAULT 0,
  fba_inbound_working INTEGER DEFAULT 0,
  fba_inbound_shipped INTEGER DEFAULT 0,
  fba_inbound_receiving INTEGER DEFAULT 0,
  fba_reserved INTEGER DEFAULT 0,
  fba_unfulfillable INTEGER DEFAULT 0,
  restock_limit INTEGER,
  velocity_7d DECIMAL(8,2) DEFAULT 0,
  velocity_30d DECIMAL(8,2) DEFAULT 0,
  velocity_90d DECIMAL(8,2) DEFAULT 0,
  days_of_stock DECIMAL(8,1),
  stockout_date DATE,
  seasonality_factor DECIMAL(3,2) DEFAULT 1.0,
  last_synced TIMESTAMP,
  updated_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(master_sku, channel)
);

-- Orders
CREATE TABLE IF NOT EXISTS orders (
  id SERIAL PRIMARY KEY,
  order_id VARCHAR(100) UNIQUE NOT NULL,
  channel VARCHAR(50) NOT NULL,
  purchase_date TIMESTAMP,
  ship_date TIMESTAMP,
  status VARCHAR(50),
  fulfillment_channel VARCHAR(20),
  order_total DECIMAL(10,2),
  currency VARCHAR(3) DEFAULT 'USD',
  created_at TIMESTAMP DEFAULT NOW()
);

-- Order Items
CREATE TABLE IF NOT EXISTS order_items (
  id SERIAL PRIMARY KEY,
  order_id VARCHAR(100) REFERENCES orders(order_id) ON DELETE CASCADE,
  product_id INTEGER REFERENCES products(id),
  channel_sku VARCHAR(100),
  quantity INTEGER,
  item_price DECIMAL(10,2),
  amazon_fees DECIMAL(10,2) DEFAULT 0,
  promo_discount DECIMAL(10,2) DEFAULT 0,
  created_at TIMESTAMP DEFAULT NOW()
);

-- Sales Velocity
CREATE TABLE IF NOT EXISTS sales_velocity (
  id SERIAL PRIMARY KEY,
  product_id INTEGER REFERENCES products(id) ON DELETE CASCADE,
  velocity_7d DECIMAL(8,2) DEFAULT 0,
  velocity_30d DECIMAL(8,2) DEFAULT 0,
  velocity_90d DECIMAL(8,2) DEFAULT 0,
  trend VARCHAR(20) DEFAULT 'stable',
  last_calculated TIMESTAMP DEFAULT NOW(),
  UNIQUE(product_id)
);

-- Daily Profit
CREATE TABLE IF NOT EXISTS daily_profit (
  id SERIAL PRIMARY KEY,
  date DATE NOT NULL,
  product_id INTEGER REFERENCES products(id),
  channel VARCHAR(50),
  units_sold INTEGER DEFAULT 0,
  revenue DECIMAL(10,2) DEFAULT 0,
  amazon_fees DECIMAL(10,2) DEFAULT 0,
  cogs DECIMAL(10,2) DEFAULT 0,
  net_profit DECIMAL(10,2) DEFAULT 0,
  profit_margin DECIMAL(5,2) DEFAULT 0,
  roi DECIMAL(8,2) DEFAULT 0,
  created_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(date, product_id, channel)
);

-- Purchase Orders
CREATE TABLE IF NOT EXISTS purchase_orders (
  id SERIAL PRIMARY KEY,
  po_number VARCHAR(50) UNIQUE NOT NULL,
  supplier_id INTEGER REFERENCES suppliers(id),
  status VARCHAR(30) DEFAULT 'draft',
  created_date DATE DEFAULT CURRENT_DATE,
  expected_arrival_date DATE,
  subtotal DECIMAL(10,2) DEFAULT 0,
  total DECIMAL(10,2) DEFAULT 0,
  payment_status VARCHAR(30) DEFAULT 'unpaid',
  notes TEXT,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- PO Items
CREATE TABLE IF NOT EXISTS purchase_order_items (
  id SERIAL PRIMARY KEY,
  po_id INTEGER REFERENCES purchase_orders(id) ON DELETE CASCADE,
  product_id INTEGER REFERENCES products(id),
  quantity_ordered INTEGER NOT NULL,
  unit_cost DECIMAL(10,2),
  line_total DECIMAL(10,2),
  quantity_received INTEGER DEFAULT 0
);

-- FBA Shipments
CREATE TABLE IF NOT EXISTS fba_shipments (
  id SERIAL PRIMARY KEY,
  shipment_id VARCHAR(100) UNIQUE,
  internal_reference VARCHAR(50),
  channel VARCHAR(50) NOT NULL,
  status VARCHAR(30) DEFAULT 'draft',
  destination_fc VARCHAR(20),
  created_date DATE DEFAULT CURRENT_DATE,
  ship_date DATE,
  total_units INTEGER DEFAULT 0,
  units_shipped INTEGER DEFAULT 0,
  units_received INTEGER DEFAULT 0,
  notes TEXT,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- FBA Shipment Items
CREATE TABLE IF NOT EXISTS fba_shipment_items (
  id SERIAL PRIMARY KEY,
  shipment_id INTEGER REFERENCES fba_shipments(id) ON DELETE CASCADE,
  product_id INTEGER REFERENCES products(id),
  channel_sku VARCHAR(100),
  channel_fnsku VARCHAR(50),
  quantity_shipped INTEGER NOT NULL,
  quantity_received INTEGER DEFAULT 0
);

-- Alerts
CREATE TABLE IF NOT EXISTS alert_configs (
  id SERIAL PRIMARY KEY,
  alert_type VARCHAR(100) NOT NULL UNIQUE,
  name VARCHAR(200),
  enabled BOOLEAN DEFAULT true,
  threshold JSONB DEFAULT '{}',
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS alerts (
  id SERIAL PRIMARY KEY,
  alert_type VARCHAR(100) NOT NULL,
  severity VARCHAR(20) DEFAULT 'warning',
  product_id INTEGER REFERENCES products(id),
  channel VARCHAR(50),
  title VARCHAR(200),
  message TEXT,
  data JSONB DEFAULT '{}',
  is_read BOOLEAN DEFAULT false,
  is_resolved BOOLEAN DEFAULT false,
  created_at TIMESTAMP DEFAULT NOW()
);

-- API Connections
CREATE TABLE IF NOT EXISTS api_connections (
  id SERIAL PRIMARY KEY,
  platform VARCHAR(50) UNIQUE NOT NULL,
  name VARCHAR(100),
  is_connected BOOLEAN DEFAULT false,
  is_primary BOOLEAN DEFAULT false,
  credentials_encrypted TEXT,
  sync_enabled BOOLEAN DEFAULT true,
  last_sync_at TIMESTAMP,
  last_sync_status VARCHAR(50),
  created_at TIMESTAMP DEFAULT NOW()
);

-- API Logs
CREATE TABLE IF NOT EXISTS api_logs (
  id SERIAL PRIMARY KEY,
  platform VARCHAR(50),
  endpoint VARCHAR(200),
  method VARCHAR(10),
  request_params JSONB,
  response_status INTEGER,
  success BOOLEAN,
  error_message TEXT,
  started_at TIMESTAMP,
  completed_at TIMESTAMP
);

-- Pending Actions
CREATE TABLE IF NOT EXISTS pending_actions (
  id SERIAL PRIMARY KEY,
  action_type VARCHAR(100) NOT NULL,
  action_data JSONB NOT NULL,
  preview_text TEXT,
  preview_data JSONB,
  status VARCHAR(30) DEFAULT 'pending',
  created_at TIMESTAMP DEFAULT NOW(),
  expires_at TIMESTAMP,
  approved_at TIMESTAMP,
  execution_result JSONB
);

-- Action History
CREATE TABLE IF NOT EXISTS action_history (
  id SERIAL PRIMARY KEY,
  action_type VARCHAR(100) NOT NULL,
  action_data JSONB,
  preview_text TEXT,
  approved_by INTEGER,
  approved_at TIMESTAMP,
  result VARCHAR(30),
  result_data JSONB
);

-- Interview State
CREATE TABLE IF NOT EXISTS interview_state (
  id SERIAL PRIMARY KEY,
  session_id VARCHAR(100) UNIQUE,
  user_id INTEGER,
  current_stage VARCHAR(50),
  completed_stages JSONB DEFAULT '[]',
  collected_data JSONB DEFAULT '{}',
  messages JSONB DEFAULT '[]',
  status VARCHAR(20) DEFAULT 'in_progress',
  started_at TIMESTAMP DEFAULT NOW(),
  completed_at TIMESTAMP
);

-- Inventory Adjustments
CREATE TABLE IF NOT EXISTS inventory_adjustments (
  id SERIAL PRIMARY KEY,
  product_id INTEGER REFERENCES products(id),
  master_sku VARCHAR(100),
  location VARCHAR(50) DEFAULT 'warehouse',
  adjustment_type VARCHAR(50) NOT NULL,
  quantity_change INTEGER NOT NULL,
  quantity_before INTEGER,
  quantity_after INTEGER,
  reason TEXT NOT NULL,
  adjusted_at TIMESTAMP DEFAULT NOW()
);

-- Views
CREATE OR REPLACE VIEW unified_product_velocity AS
SELECT p.sku as master_sku, p.title, p.supplier_id, p.cost,
  COALESCE(SUM(ci.velocity_30d), 0) as total_velocity_daily,
  COALESCE(SUM(ci.fba_available), 0) as total_fba_stock,
  COALESCE(wi.available, 0) as warehouse_stock
FROM products p
LEFT JOIN channel_inventory ci ON p.sku = ci.master_sku
LEFT JOIN warehouse_inventory wi ON p.sku = wi.master_sku
WHERE p.status = 'active'
GROUP BY p.sku, p.title, p.supplier_id, p.cost, wi.available;

CREATE OR REPLACE VIEW channel_replenishment_needed AS
SELECT ci.master_sku, ci.channel, ci.channel_sku, p.title,
  ci.fba_available, ci.velocity_30d, ci.days_of_stock, ci.stockout_date, ci.restock_limit,
  GREATEST(0, CEIL(ci.velocity_30d * 45) - ci.fba_available - ci.fba_inbound_shipped) as recommended_qty,
  wi.available as warehouse_available
FROM channel_inventory ci
JOIN products p ON ci.master_sku = p.sku
LEFT JOIN warehouse_inventory wi ON ci.master_sku = wi.master_sku
WHERE ci.days_of_stock < 45 OR ci.days_of_stock IS NULL
ORDER BY ci.stockout_date ASC NULLS LAST;

-- Default data
INSERT INTO business_profile (id) VALUES (1) ON CONFLICT DO NOTHING;
INSERT INTO alert_configs (alert_type, name, threshold) VALUES 
  ('low_stock', 'Low Stock Warning', '{"days": 14}'),
  ('stockout', 'Stockout Alert', '{}'),
  ('overstock', 'Overstock Warning', '{"days": 180}')
ON CONFLICT DO NOTHING;

