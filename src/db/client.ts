import * as SQLite from 'expo-sqlite';
import { SCHEMA_SQL } from './schema';

const DB_NAME = 'rasmalak.db';

let dbInstance: SQLite.SQLiteDatabase | null = null;
let initPromise: Promise<SQLite.SQLiteDatabase> | null = null;

async function ensureStoreSettingsColumns(db: SQLite.SQLiteDatabase): Promise<void> {
  const columns = await db.getAllAsync<{ name: string }>('PRAGMA table_info(store_settings)');
  const names = new Set(columns.map((c) => c.name));

  const additions: { name: string; ddl: string }[] = [
    { name: 'store_link', ddl: "TEXT NOT NULL DEFAULT ''" },
    { name: 'qr_image_uri', ddl: 'TEXT' },
    { name: 'qr_label', ddl: "TEXT NOT NULL DEFAULT 'امسح للتواصل مع المتجر'" },
    { name: 'account_email', ddl: 'TEXT' },
    { name: 'account_user_id', ddl: 'TEXT' },
    { name: 'last_backup_at', ddl: 'TEXT' },
    { name: 'theme_mode', ddl: "TEXT NOT NULL DEFAULT 'light'" },
    { name: 'return_policy_enabled', ddl: 'INTEGER NOT NULL DEFAULT 1' },
    { name: 'loyalty_enabled', ddl: 'INTEGER NOT NULL DEFAULT 0' },
    { name: 'loyalty_earn_amount', ddl: 'REAL NOT NULL DEFAULT 10' },
    { name: 'loyalty_redeem_points', ddl: 'INTEGER NOT NULL DEFAULT 100' },
    { name: 'loyalty_redeem_value', ddl: 'REAL NOT NULL DEFAULT 20' },
    { name: 'loyalty_voucher_days', ddl: 'INTEGER NOT NULL DEFAULT 30' },
    { name: 'vip_min_orders', ddl: 'INTEGER NOT NULL DEFAULT 2' },
    { name: 'dormant_days', ddl: 'INTEGER NOT NULL DEFAULT 45' },
  ];

  for (const col of additions) {
    if (!names.has(col.name)) {
      await db.execAsync(`ALTER TABLE store_settings ADD COLUMN ${col.name} ${col.ddl};`);
    }
  }
}

async function ensureExpensesColumns(db: SQLite.SQLiteDatabase): Promise<void> {
  const columns = await db.getAllAsync<{ name: string }>('PRAGMA table_info(expenses)');
  const names = new Set(columns.map((c) => c.name));
  if (!names.has('custom_category')) {
    await db.execAsync('ALTER TABLE expenses ADD COLUMN custom_category TEXT;');
  }
}

async function ensureOrdersColumns(db: SQLite.SQLiteDatabase): Promise<void> {
  const columns = await db.getAllAsync<{ name: string }>('PRAGMA table_info(orders)');
  const names = new Set(columns.map((c) => c.name));
  if (!names.has('quote_valid_days')) {
    await db.execAsync('ALTER TABLE orders ADD COLUMN quote_valid_days INTEGER;');
  }
  if (!names.has('payment_due_date')) {
    await db.execAsync('ALTER TABLE orders ADD COLUMN payment_due_date TEXT;');
  }
  if (!names.has('refund_policy_text')) {
    await db.execAsync('ALTER TABLE orders ADD COLUMN refund_policy_text TEXT;');
  }
  if (!names.has('points_earned')) {
    await db.execAsync('ALTER TABLE orders ADD COLUMN points_earned INTEGER NOT NULL DEFAULT 0;');
  }
  if (!names.has('voucher_id')) {
    await db.execAsync('ALTER TABLE orders ADD COLUMN voucher_id INTEGER;');
  }
  if (!names.has('voucher_discount')) {
    await db.execAsync('ALTER TABLE orders ADD COLUMN voucher_discount REAL NOT NULL DEFAULT 0;');
  }
}

async function ensureCustomersColumns(db: SQLite.SQLiteDatabase): Promise<void> {
  const columns = await db.getAllAsync<{ name: string }>('PRAGMA table_info(customers)');
  const names = new Set(columns.map((c) => c.name));
  if (!names.has('points_balance')) {
    await db.execAsync('ALTER TABLE customers ADD COLUMN points_balance INTEGER NOT NULL DEFAULT 0;');
  }
}

async function ensureProductsColumns(db: SQLite.SQLiteDatabase): Promise<void> {
  const columns = await db.getAllAsync<{ name: string }>('PRAGMA table_info(products)');
  const names = new Set(columns.map((c) => c.name));
  if (!names.has('custom_type_label')) {
    await db.execAsync('ALTER TABLE products ADD COLUMN custom_type_label TEXT;');
  }
}

async function initializeDatabase(): Promise<SQLite.SQLiteDatabase> {
  const db = await SQLite.openDatabaseAsync(DB_NAME);
  await db.execAsync('PRAGMA journal_mode = WAL;');
  await db.execAsync(SCHEMA_SQL);
  await ensureStoreSettingsColumns(db);
  await ensureExpensesColumns(db);
  await ensureOrdersColumns(db);
  await ensureCustomersColumns(db);
  await ensureProductsColumns(db);

  // Ensure singleton store_settings row exists (starts 3-day free Pro trial on first launch).
  const existing = await db.getFirstAsync<{ id: number }>(
    'SELECT id FROM store_settings WHERE id = 1'
  );
  if (!existing) {
    const now = new Date().toISOString();
    await db.runAsync(
      `INSERT INTO store_settings (
        id, store_name, phone, currency, brand_color, return_policy,
        default_template, opening_cash, trial_started_at, is_pro_subscribed,
        created_at, updated_at
      ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        'متجر راس مالك',
        '',
        'EGP',
        '#0F766E',
        '',
        'whatsapp_card',
        0,
        now,
        0,
        now,
        now,
      ]
    );
  }

  dbInstance = db;
  return db;
}

export async function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (dbInstance) return dbInstance;
  if (!initPromise) {
    initPromise = initializeDatabase().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}
