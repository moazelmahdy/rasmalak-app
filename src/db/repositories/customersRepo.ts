import { getDb } from '@/db/client';
import type { Customer, CustomerWithMetrics } from '@/types/models';

interface CustomerRow {
  id: number;
  name: string;
  phone: string;
  address: string | null;
  notes: string | null;
  return_count: number;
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
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function listCustomers(search?: string): Promise<Customer[]> {
  const db = await getDb();
  if (search?.trim()) {
    const q = `%${search.trim()}%`;
    const rows = await db.getAllAsync<CustomerRow>(
      'SELECT * FROM customers WHERE name LIKE ? OR phone LIKE ? ORDER BY updated_at DESC',
      [q, q]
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
}): Promise<CustomerWithMetrics[]> {
  const db = await getDb();
  const customers = await listCustomers(params?.search);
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
    return enriched.filter((c) => c.orderCount >= 2);
  }
  if (filter === 'dormant') {
    return enriched.filter((c) => c.daysSinceLastOrder !== null && c.daysSinceLastOrder >= 45);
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

export async function getRetentionSummary(): Promise<RetentionSummary> {
  const customers = await listCustomersWithMetrics();
  const activeBuyers = customers.filter((c) => c.orderCount > 0);
  const repeatBuyersCount = activeBuyers.filter((c) => c.orderCount >= 2).length;
  const repeatRatePercent =
    activeBuyers.length > 0 ? (repeatBuyersCount / activeBuyers.length) * 100 : 0;

  const totalSpent = activeBuyers.reduce((sum, c) => sum + c.totalSpent, 0);
  const totalOrders = activeBuyers.reduce((sum, c) => sum + c.orderCount, 0);
  const avgOrderValue = totalOrders > 0 ? totalSpent / totalOrders : 0;
  const dormantCount = activeBuyers.filter(
    (c) => c.daysSinceLastOrder !== null && c.daysSinceLastOrder >= 45
  ).length;

  return {
    totalCustomers: customers.length,
    repeatBuyersCount,
    repeatRatePercent,
    avgOrderValue,
    dormantCount,
  };
}
