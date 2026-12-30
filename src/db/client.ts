import * as SQLite from 'expo-sqlite';
import { SCHEMA_SQL } from './schema';

const DB_NAME = 'rasmalak.db';

let dbInstance: SQLite.SQLiteDatabase | null = null;
let initPromise: Promise<SQLite.SQLiteDatabase> | null = null;

async function initializeDatabase(): Promise<SQLite.SQLiteDatabase> {
  const db = await SQLite.openDatabaseAsync(DB_NAME);
  await db.execAsync('PRAGMA journal_mode = WAL;');
  await db.execAsync(SCHEMA_SQL);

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
        'SAR',
        '#0F766E',
        'الاستبدال خلال 3 أيام من الاستلام بشرط بقاء المنتج بحالته الأصلية.',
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
