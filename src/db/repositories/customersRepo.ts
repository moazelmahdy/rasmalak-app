import { getDb } from '@/db/client';
import type { Customer, CustomerVoucher, CustomerWithMetrics, StoreSettings } from '@/types/models';

interface CustomerRow {
  id: number;
  name: string;
  phone: string;
  address: string | null;
  notes: string | null;
  return_count: number;
  points_balance: number | null;
  created_at: string;
  updated_at: string;
}

function mapCustomer(row: CustomerRow): Customer {
  return {
    id: row.id,
    name: row.name,
    phone: row.phone,
    address: row.address,
    notes: row.notes,
    returnCount: row.return_count,
    pointsBalance: row.points_balance ?? 0,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function listCustomers(search?: string): Promise<Customer[]> {
  const db = await getDb();
  if (search?.trim()) {
    const q = `%${search.trim()}%`;
    const rows = await db.getAllAsync<CustomerRow>(
      `SELECT * FROM customers c
       WHERE c.name LIKE ? OR c.phone LIKE ?
          OR EXISTS (
            SELECT 1 FROM customer_vouchers v
            WHERE v.customer_id = c.id AND UPPER(v.code) LIKE UPPER(?)
          )
       ORDER BY c.updated_at DESC`,
      [q, q, q]
    );
    return rows.map(mapCustomer);
  }
  const rows = await db.getAllAsync<CustomerRow>(
    'SELECT * FROM customers ORDER BY updated_at DESC'
  );
  return rows.map(mapCustomer);
}

export async function createCustomer(input: {
  name: string;
  phone: string;
  address?: string;
  notes?: string;
}): Promise<Customer> {
  const db = await getDb();
  const now = new Date().toISOString();
  const res = await db.runAsync(
    `INSERT INTO customers (name, phone, address, notes, return_count, created_at, updated_at)
     VALUES (?, ?, ?, ?, 0, ?, ?)`,
    [
      input.name.trim(),
      input.phone.trim(),
      input.address?.trim() || null,
      input.notes?.trim() || null,
      now,
      now,
    ]
  );
  const row = await db.getFirstAsync<CustomerRow>('SELECT * FROM customers WHERE id = ?', [
    res.lastInsertRowId,
  ]);
  if (!row) throw new Error('تعذر إضافة العميل.');
  return mapCustomer(row);
}

export async function findOrCreateCustomer(name: string, phone: string): Promise<Customer> {
  const db = await getDb();
  const cleanPhone = phone.trim();
  const cleanName = name.trim();

  if (cleanPhone) {
    const byPhone = await db.getFirstAsync<CustomerRow>(
      'SELECT * FROM customers WHERE phone = ? LIMIT 1',
      [cleanPhone]
    );
    if (byPhone) return mapCustomer(byPhone);
  }

  const byName = await db.getFirstAsync<CustomerRow>(
    'SELECT * FROM customers WHERE name = ? LIMIT 1',
    [cleanName]
  );
  if (byName) return mapCustomer(byName);

  return createCustomer({ name: cleanName, phone: cleanPhone });
}

export type CustomerSegmentFilter = 'all' | 'vip' | 'dormant' | 'returns' | 'credit';

export async function listCustomersWithMetrics(params?: {
  search?: string;
  filter?: CustomerSegmentFilter;
  vipMinOrders?: number;
  dormantDays?: number;
}): Promise<CustomerWithMetrics[]> {
  const db = await getDb();
  const customers = await listCustomers(params?.search);
  const vipMin = params?.vipMinOrders && params.vipMinOrders >= 2 ? Math.floor(params.vipMinOrders) : 2;
  const dormantMin = params?.dormantDays && params.dormantDays >= 1 ? Math.floor(params.dormantDays) : 45;
  const nowMs = Date.now();
  const msPerDay = 24 * 60 * 60 * 1000;

  const orderRows = await db.getAllAsync<{
    customer_id: number;
    total_amount: number;
    remaining_amount: number;
    status: string;
    created_at: string;
  }>(`
    SELECT customer_id, total_amount, remaining_amount, status, created_at
    FROM orders
    WHERE is_deleted = 0 AND customer_id IS NOT NULL AND status IN ('shipping', 'delivered')
    ORDER BY created_at ASC
  `);

  const grouped = new Map<
    number,
    { dates: number[]; spent: number; due: number; count: number; lastIso: string | null }
  >();

  for (const o of orderRows) {
    const entry = grouped.get(o.customer_id) ?? {
      dates: [],
      spent: 0,
      due: 0,
      count: 0,
      lastIso: null,
    };
    entry.count += 1;
    entry.spent += o.total_amount;
    entry.due += o.remaining_amount;
    const t = new Date(o.created_at).getTime();
    if (!Number.isNaN(t)) entry.dates.push(t);
    entry.lastIso = o.created_at;
    grouped.set(o.customer_id, entry);
  }

  const enriched: CustomerWithMetrics[] = customers.map((c) => {
    const g = grouped.get(c.id);
    if (!g || g.count === 0) {
      return {
        ...c,
        orderCount: 0,
        totalSpent: 0,
        totalDue: 0,
        lastOrderDate: null,
        daysSinceLastOrder: null,
        avgCycleDays: null,
      };
    }

    const lastMs = g.dates[g.dates.length - 1];
    const daysSinceLastOrder = Math.max(0, Math.floor((nowMs - lastMs) / msPerDay));
    let avgCycleDays: number | null = null;
    if (g.dates.length >= 2) {
      const spanDays = (g.dates[g.dates.length - 1] - g.dates[0]) / msPerDay;
      avgCycleDays = Math.max(1, Math.round(spanDays / (g.dates.length - 1)));
    }

    return {
      ...c,
      orderCount: g.count,
      totalSpent: g.spent,
      totalDue: g.due,
      lastOrderDate: g.lastIso,
      daysSinceLastOrder,
      avgCycleDays,
    };
  });

  const filter = params?.filter ?? 'all';
  if (filter === 'vip') {
    return enriched.filter((c) => c.orderCount >= vipMin);
  }
  if (filter === 'dormant') {
    return enriched.filter((c) => c.daysSinceLastOrder !== null && c.daysSinceLastOrder >= dormantMin);
  }
  if (filter === 'returns') {
    return enriched.filter((c) => c.returnCount >= 1);
  }
  if (filter === 'credit') {
    return enriched.filter((c) => c.totalDue > 0);
  }
  return enriched;
}

export interface RetentionSummary {
  totalCustomers: number;
  repeatBuyersCount: number;
  repeatRatePercent: number;
  avgOrderValue: number;
  dormantCount: number;
}

export async function getRetentionSummary(params?: {
  vipMinOrders?: number;
  dormantDays?: number;
}): Promise<RetentionSummary> {
  const vipMin = params?.vipMinOrders && params.vipMinOrders >= 2 ? Math.floor(params.vipMinOrders) : 2;
  const dormantMin = params?.dormantDays && params.dormantDays >= 1 ? Math.floor(params.dormantDays) : 45;
  const customers = await listCustomersWithMetrics({ vipMinOrders: vipMin, dormantDays: dormantMin });
  const activeBuyers = customers.filter((c) => c.orderCount > 0);
  const repeatBuyersCount = activeBuyers.filter((c) => c.orderCount >= vipMin).length;
  const repeatRatePercent =
    activeBuyers.length > 0 ? (repeatBuyersCount / activeBuyers.length) * 100 : 0;

  const totalSpent = activeBuyers.reduce((sum, c) => sum + c.totalSpent, 0);
  const totalOrders = activeBuyers.reduce((sum, c) => sum + c.orderCount, 0);
  const avgOrderValue = totalOrders > 0 ? totalSpent / totalOrders : 0;
  const dormantCount = activeBuyers.filter(
    (c) => c.daysSinceLastOrder !== null && c.daysSinceLastOrder >= dormantMin
  ).length;

  return {
    totalCustomers: customers.length,
    repeatBuyersCount,
    repeatRatePercent,
    avgOrderValue,
    dormantCount,
  };
}

interface VoucherRow {
  id: number;
  customer_id: number;
  code: string;
  points_used: number;
  discount_amount: number;
  expires_at: string;
  used_at: string | null;
  order_id: number | null;
  created_at: string;
}

function mapVoucher(row: VoucherRow): CustomerVoucher {
  return {
    id: row.id,
    customerId: row.customer_id,
    code: row.code,
    pointsUsed: row.points_used,
    discountAmount: row.discount_amount,
    expiresAt: row.expires_at,
    usedAt: row.used_at,
    orderId: row.order_id,
    createdAt: row.created_at,
  };
}

export async function listCustomerVouchers(
  customerId: number,
  activeOnly = false
): Promise<CustomerVoucher[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<VoucherRow>(
    'SELECT * FROM customer_vouchers WHERE customer_id = ? ORDER BY created_at DESC, id DESC',
    [customerId]
  );
  const mapped = rows.map(mapVoucher);
  if (!activeOnly) return mapped;
  const today = new Date().toISOString().slice(0, 10);
  return mapped.filter((v) => !v.usedAt && v.expiresAt.slice(0, 10) >= today);
}

export async function issueCustomerVoucher(params: {
  customerId: number;
  pointsToRedeem: number;
  settings: StoreSettings;
}): Promise<CustomerVoucher> {
  const db = await getDb();
  const { customerId, pointsToRedeem, settings } = params;
  const pts = Math.floor(pointsToRedeem);
  if (pts <= 0) throw new Error('عدد النقاط غير صالح.');

  const cust = await db.getFirstAsync<CustomerRow>('SELECT * FROM customers WHERE id = ?', [
    customerId,
  ]);
  if (!cust) throw new Error('العميل غير موجود.');
  const currentPts = cust.points_balance ?? 0;
  if (currentPts < pts) {
    throw new Error('رصيد نقاط العميل لا يكفي.');
  }

  const ratePts = Math.max(1, settings.loyaltyRedeemPoints);
  const rateVal = Math.max(0.01, settings.loyaltyRedeemValue);
  const discountAmount = Math.round(((pts / ratePts) * rateVal) * 100) / 100;
  if (discountAmount <= 0) throw new Error('قيمة الفاوتشر لا يمكن أن تكون صفراً.');

  const now = new Date();
  const expires = new Date(now.getTime() + Math.max(1, settings.loyaltyVoucherDays) * 86400000);
  const code = `RMV-${customerId}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

  await db.withTransactionAsync(async () => {
    await db.runAsync(
      'UPDATE customers SET points_balance = MAX(0, COALESCE(points_balance, 0) - ?), updated_at = ? WHERE id = ?',
      [pts, now.toISOString(), customerId]
    );
    await db.runAsync(
      `INSERT INTO customer_vouchers (customer_id, code, points_used, discount_amount, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [customerId, code, pts, discountAmount, expires.toISOString().slice(0, 10), now.toISOString()]
    );
  });

  const created = await db.getFirstAsync<VoucherRow>(
    'SELECT * FROM customer_vouchers WHERE code = ?',
    [code]
  );
  if (!created) throw new Error('تعذر إنشاء الفاوتشر.');
  return mapVoucher(created);
}
