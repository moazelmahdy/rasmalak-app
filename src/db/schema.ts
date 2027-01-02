export const SCHEMA_SQL = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS store_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  store_name TEXT NOT NULL DEFAULT 'متجري',
  phone TEXT NOT NULL DEFAULT '',
  currency TEXT NOT NULL DEFAULT 'EGP',
  brand_color TEXT NOT NULL DEFAULT '#0F766E',
  logo_uri TEXT,
  store_link TEXT NOT NULL DEFAULT '',
  qr_image_uri TEXT,
  qr_label TEXT NOT NULL DEFAULT 'امسح للتواصل مع المتجر',
  return_policy TEXT NOT NULL DEFAULT '',
  return_policy_enabled INTEGER NOT NULL DEFAULT 1,
  default_template TEXT NOT NULL DEFAULT 'whatsapp_card',
  opening_cash REAL NOT NULL DEFAULT 0,
  trial_started_at TEXT NOT NULL,
  is_pro_subscribed INTEGER NOT NULL DEFAULT 0,
  account_email TEXT,
  account_user_id TEXT,
  last_backup_at TEXT,
  theme_mode TEXT NOT NULL DEFAULT 'light',
  loyalty_enabled INTEGER NOT NULL DEFAULT 0,
  loyalty_earn_amount REAL NOT NULL DEFAULT 10,
  loyalty_redeem_points INTEGER NOT NULL DEFAULT 100,
  loyalty_redeem_value REAL NOT NULL DEFAULT 20,
  loyalty_voucher_days INTEGER NOT NULL DEFAULT 30,
  vip_min_orders INTEGER NOT NULL DEFAULT 2,
  dormant_days INTEGER NOT NULL DEFAULT 45,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('product', 'service')) DEFAULT 'product',
  sku TEXT,
  cost_price REAL NOT NULL DEFAULT 0,
  sale_price REAL NOT NULL DEFAULT 0,
  stock_qty INTEGER NOT NULL DEFAULT 0,
  low_stock_threshold INTEGER NOT NULL DEFAULT 3,
  custom_type_label TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS stock_movements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL,
  movement_type TEXT NOT NULL CHECK (movement_type IN ('initial', 'restock', 'sale', 'return', 'adjustment')),
  quantity_delta INTEGER NOT NULL,
  unit_cost REAL NOT NULL DEFAULT 0,
  note TEXT,
  order_id INTEGER,
  created_at TEXT NOT NULL,
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS customers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  address TEXT,
  notes TEXT,
  return_count INTEGER NOT NULL DEFAULT 0,
  points_balance INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS customer_vouchers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_id INTEGER NOT NULL,
  code TEXT NOT NULL UNIQUE,
  points_used INTEGER NOT NULL,
  discount_amount REAL NOT NULL,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  order_id INTEGER,
  created_at TEXT NOT NULL,
  FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_number TEXT NOT NULL UNIQUE,
  customer_id INTEGER,
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL CHECK (status IN ('quote', 'shipping', 'delivered', 'returned')) DEFAULT 'shipping',
  payment_type TEXT NOT NULL CHECK (payment_type IN ('full', 'deposit', 'cod')) DEFAULT 'cod',
  payment_method TEXT NOT NULL CHECK (payment_method IN ('cash', 'bank_transfer', 'instapay', 'stc_pay', 'wallet', 'card')) DEFAULT 'cash',
  subtotal REAL NOT NULL DEFAULT 0,
  discount REAL NOT NULL DEFAULT 0,
  shipping_fee REAL NOT NULL DEFAULT 0,
  total_amount REAL NOT NULL DEFAULT 0,
  paid_amount REAL NOT NULL DEFAULT 0,
  remaining_amount REAL NOT NULL DEFAULT 0,
  total_cost REAL NOT NULL DEFAULT 0,
  notes TEXT,
  quote_valid_days INTEGER,
  payment_due_date TEXT,
  refund_policy_text TEXT,
  points_earned INTEGER NOT NULL DEFAULT 0,
  voucher_id INTEGER,
  voucher_discount REAL NOT NULL DEFAULT 0,
  is_deleted INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  delivered_at TEXT,
  FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS order_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL,
  product_id INTEGER,
  item_name TEXT NOT NULL,
  item_type TEXT NOT NULL CHECK (item_type IN ('product', 'service')) DEFAULT 'product',
  quantity INTEGER NOT NULL DEFAULT 1,
  unit_price REAL NOT NULL DEFAULT 0,
  unit_cost REAL NOT NULL DEFAULT 0,
  FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS expenses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  category TEXT NOT NULL CHECK (category IN ('ads', 'packaging', 'shipping', 'returns', 'other')) DEFAULT 'other',
  custom_category TEXT,
  amount REAL NOT NULL,
  note TEXT,
  order_id INTEGER,
  expense_date TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_products_active_type ON products(is_active, type);
CREATE INDEX IF NOT EXISTS idx_stock_movements_created ON stock_movements(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_customers_phone ON customers(phone);
CREATE INDEX IF NOT EXISTS idx_orders_created_status ON orders(is_deleted, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses(expense_date DESC);
`;
