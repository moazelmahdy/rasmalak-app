import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { getDb } from '@/db/client';
import { getStoreSettings, updateStoreSettings } from '@/db/repositories/settingsRepo';
import { getSupabaseClient } from '@/services/supabase';

export interface BackupSnapshot {
  version: number;
  exportedAt: string;
  data: {
    store_settings: Record<string, unknown>[];
    products: Record<string, unknown>[];
    stock_movements: Record<string, unknown>[];
    customers: Record<string, unknown>[];
    customer_vouchers?: Record<string, unknown>[];
    orders: Record<string, unknown>[];
    order_items: Record<string, unknown>[];
    expenses: Record<string, unknown>[];
  };
}

export async function buildLocalSnapshot(): Promise<BackupSnapshot> {
  const db = await getDb();

  const [
    store_settings,
    products,
    stock_movements,
    customers,
    customer_vouchers,
    orders,
    order_items,
    expenses,
  ] = await Promise.all([
    db.getAllAsync<Record<string, unknown>>('SELECT * FROM store_settings WHERE id = 1'),
    db.getAllAsync<Record<string, unknown>>('SELECT * FROM products ORDER BY id ASC'),
    db.getAllAsync<Record<string, unknown>>('SELECT * FROM stock_movements ORDER BY id ASC'),
    db.getAllAsync<Record<string, unknown>>('SELECT * FROM customers ORDER BY id ASC'),
    db.getAllAsync<Record<string, unknown>>('SELECT * FROM customer_vouchers ORDER BY id ASC'),
    db.getAllAsync<Record<string, unknown>>('SELECT * FROM orders ORDER BY id ASC'),
    db.getAllAsync<Record<string, unknown>>('SELECT * FROM order_items ORDER BY id ASC'),
    db.getAllAsync<Record<string, unknown>>('SELECT * FROM expenses ORDER BY id ASC'),
  ]);

  return {
    version: 2,
    exportedAt: new Date().toISOString(),
    data: {
      store_settings,
      products,
      stock_movements,
      customers,
      customer_vouchers,
      orders,
      order_items,
      expenses,
    },
  };
}

function asStr(v: unknown, fallback = ''): string {
  return typeof v === 'string' ? v : fallback;
}

function asNullableStr(v: unknown): string | null {
  return typeof v === 'string' ? v : null;
}

function asNum(v: unknown, fallback = 0): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

function asNullableNum(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

export async function restoreFromSnapshot(snapshot: BackupSnapshot): Promise<void> {
  if (!snapshot?.data) {
    throw new Error('ملف النسخة الاحتياطية غير صالح.');
  }

  const db = await getDb();
  const current = await getStoreSettings();
  const d = snapshot.data;

  await db.withTransactionAsync(async () => {
    await db.execAsync(`
      DELETE FROM order_items;
      DELETE FROM expenses;
      DELETE FROM stock_movements;
      DELETE FROM orders;
      DELETE FROM customer_vouchers;
      DELETE FROM products;
      DELETE FROM customers;
    `);

    const s = d.store_settings?.[0];
    if (s) {
      await db.runAsync(
        `UPDATE store_settings SET
          store_name = ?,
          phone = ?,
          currency = ?,
          brand_color = ?,
          logo_uri = ?,
          store_link = ?,
          qr_image_uri = ?,
          qr_label = ?,
          return_policy = ?,
          return_policy_enabled = ?,
          default_template = ?,
          opening_cash = ?,
          theme_mode = ?,
          loyalty_enabled = ?,
          loyalty_earn_amount = ?,
          loyalty_redeem_points = ?,
          loyalty_redeem_value = ?,
          loyalty_voucher_days = ?,
          updated_at = ?
        WHERE id = 1`,
        [
          asStr(s.store_name, current.storeName),
          asStr(s.phone, ''),
          asStr(s.currency, 'EGP'),
          asStr(s.brand_color, '#0F766E'),
          asNullableStr(s.logo_uri),
          asStr(s.store_link, ''),
          asNullableStr(s.qr_image_uri),
          asStr(s.qr_label, 'امسح للتواصل مع المتجر'),
          asStr(s.return_policy, current.returnPolicy),
          asNum(s.return_policy_enabled, 1),
          asStr(s.default_template, 'whatsapp_card'),
          asNum(s.opening_cash, 0),
          s.theme_mode === 'dark' ? 'dark' : 'light',
          asNum(s.loyalty_enabled, 0),
          asNum(s.loyalty_earn_amount, 10),
          asNum(s.loyalty_redeem_points, 100),
          asNum(s.loyalty_redeem_value, 20),
          asNum(s.loyalty_voucher_days, 30),
          new Date().toISOString(),
        ]
      );
    }

    for (const p of d.products ?? []) {
      await db.runAsync(
        `INSERT INTO products (
          id, name, type, sku, cost_price, sale_price, stock_qty,
          low_stock_threshold, custom_type_label, is_active, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          asNum(p.id),
          asStr(p.name),
          asStr(p.type, 'product'),
          asNullableStr(p.sku),
          asNum(p.cost_price),
          asNum(p.sale_price),
          asNum(p.stock_qty),
          asNum(p.low_stock_threshold, 3),
          asNullableStr(p.custom_type_label),
          asNum(p.is_active, 1),
          asStr(p.created_at, new Date().toISOString()),
          asStr(p.updated_at, new Date().toISOString()),
        ]
      );
    }

    for (const c of d.customers ?? []) {
      await db.runAsync(
        `INSERT INTO customers (
          id, name, phone, address, notes, return_count, points_balance, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          asNum(c.id),
          asStr(c.name),
          asStr(c.phone),
          asNullableStr(c.address),
          asNullableStr(c.notes),
          asNum(c.return_count),
          asNum(c.points_balance, 0),
          asStr(c.created_at, new Date().toISOString()),
          asStr(c.updated_at, new Date().toISOString()),
        ]
      );
    }

    for (const v of d.customer_vouchers ?? []) {
      await db.runAsync(
        `INSERT INTO customer_vouchers (
          id, customer_id, code, points_used, discount_amount, expires_at, used_at, order_id, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          asNum(v.id),
          asNum(v.customer_id),
          asStr(v.code),
          asNum(v.points_used),
          asNum(v.discount_amount),
          asStr(v.expires_at, new Date().toISOString()),
          asNullableStr(v.used_at),
          asNullableNum(v.order_id),
          asStr(v.created_at, new Date().toISOString()),
        ]
      );
    }

    for (const o of d.orders ?? []) {
      await db.runAsync(
        `INSERT INTO orders (
          id, order_number, customer_id, customer_name, customer_phone,
          status, payment_type, payment_method,
          subtotal, discount, shipping_fee, total_amount, paid_amount, remaining_amount, total_cost,
          notes, quote_valid_days, payment_due_date, refund_policy_text,
          points_earned, voucher_id, voucher_discount,
          is_deleted, created_at, updated_at, delivered_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          asNum(o.id),
          asStr(o.order_number),
          asNullableNum(o.customer_id),
          asStr(o.customer_name),
          asStr(o.customer_phone),
          asStr(o.status, 'shipping'),
          asStr(o.payment_type, 'cod'),
          asStr(o.payment_method, 'cash'),
          asNum(o.subtotal),
          asNum(o.discount),
          asNum(o.shipping_fee),
          asNum(o.total_amount),
          asNum(o.paid_amount),
          asNum(o.remaining_amount),
          asNum(o.total_cost),
          asNullableStr(o.notes),
          asNullableNum(o.quote_valid_days),
          asNullableStr(o.payment_due_date),
          asNullableStr(o.refund_policy_text),
          asNum(o.points_earned, 0),
          asNullableNum(o.voucher_id),
          asNum(o.voucher_discount, 0),
          asNum(o.is_deleted, 0),
          asStr(o.created_at, new Date().toISOString()),
          asStr(o.updated_at, new Date().toISOString()),
          asNullableStr(o.delivered_at),
        ]
      );
    }

    for (const oi of d.order_items ?? []) {
      await db.runAsync(
        `INSERT INTO order_items (
          id, order_id, product_id, item_name, item_type, quantity, unit_price, unit_cost
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          asNum(oi.id),
          asNum(oi.order_id),
          typeof oi.product_id === 'number' ? oi.product_id : null,
          asStr(oi.item_name),
          asStr(oi.item_type, 'product'),
          asNum(oi.quantity, 1),
          asNum(oi.unit_price),
          asNum(oi.unit_cost),
        ]
      );
    }

    for (const sm of d.stock_movements ?? []) {
      await db.runAsync(
        `INSERT INTO stock_movements (
          id, product_id, movement_type, quantity_delta, unit_cost, note, order_id, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          asNum(sm.id),
          asNum(sm.product_id),
          asStr(sm.movement_type, 'adjustment'),
          asNum(sm.quantity_delta),
          asNum(sm.unit_cost),
          asNullableStr(sm.note),
          typeof sm.order_id === 'number' ? sm.order_id : null,
          asStr(sm.created_at, new Date().toISOString()),
        ]
      );
    }

    for (const e of d.expenses ?? []) {
      await db.runAsync(
        `INSERT INTO expenses (
          id, category, custom_category, amount, note, order_id, expense_date, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          asNum(e.id),
          asStr(e.category, 'other'),
          asNullableStr(e.custom_category),
          asNum(e.amount),
          asNullableStr(e.note),
          typeof e.order_id === 'number' ? e.order_id : null,
          asStr(e.expense_date, new Date().toISOString()),
          asStr(e.created_at, new Date().toISOString()),
        ]
      );
    }
  });
}

export async function uploadCloudBackup(): Promise<{ backupAt: string }> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    throw new Error('خدمة النسخ السحابي (Supabase) غير مربوطة بعد في هذه النسخة.');
  }

  const { data: sessionData } = await supabase.auth.getSession();
  const userId = sessionData.session?.user?.id;
  if (!userId) {
    throw new Error('سجّل دخول الأول عشان ترفع النسخة الاحتياطية على السحابة.');
  }

  const snapshot = await buildLocalSnapshot();
  const now = new Date().toISOString();

  const { error } = await supabase.from('merchant_backups').upsert(
    {
      user_id: userId,
      payload: snapshot,
      app_version: '1.0.0',
      updated_at: now,
    },
    { onConflict: 'user_id' }
  );

  if (error) {
    throw new Error(error.message || 'تعذر رفع النسخة الاحتياطية.');
  }

  await updateStoreSettings({ lastBackupAt: now });
  return { backupAt: now };
}

export async function restoreCloudBackup(): Promise<{ backupAt: string }> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    throw new Error('خدمة النسخ السحابي (Supabase) غير مربوطة بعد في هذه النسخة.');
  }

  const { data: sessionData } = await supabase.auth.getSession();
  const userId = sessionData.session?.user?.id;
  if (!userId) {
    throw new Error('سجّل دخول الأول عشان تسترجع نسختك الاحتياطية.');
  }

  const { data, error } = await supabase
    .from('merchant_backups')
    .select('payload, updated_at')
    .eq('user_id', userId)
    .single();

  if (error || !data?.payload) {
    throw new Error('لا توجد نسخة احتياطية محفوظة لهذا الحساب بعد.');
  }

  await restoreFromSnapshot(data.payload as BackupSnapshot);
  const restoredAt = typeof data.updated_at === 'string' ? data.updated_at : new Date().toISOString();
  await updateStoreSettings({ lastBackupAt: restoredAt });
  return { backupAt: restoredAt };
}

export async function shareLocalBackupJson(): Promise<string> {
  const snapshot = await buildLocalSnapshot();
  const jsonText = JSON.stringify(snapshot, null, 2);
  const stamp = new Date().toISOString().slice(0, 10);
  const file = new File(Paths.cache, `rasmalak-backup-${stamp}.json`);
  if (file.exists) {
    file.delete();
  }
  file.create({ overwrite: true });
  await file.write(jsonText);

  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(file.uri, {
      mimeType: 'application/json',
      dialogTitle: 'حفظ نسخة احتياطية من بيانات راس مالك',
      UTI: 'public.json',
    });
  }
  return file.uri;
}
