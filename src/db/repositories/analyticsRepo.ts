import { getDb } from '@/db/client';
import type {
  Expense,
  ExpenseCategory,
  MonthlyBreakdownRow,
  PeriodProfitSummary,
  TotalCapitalSummary,
} from '@/types/models';
import { toYearMonthPrefix } from '@/utils/format';

interface ExpenseRow {
  id: number;
  category: ExpenseCategory;
  custom_category: string | null;
  amount: number;
  note: string | null;
  order_id: number | null;
  expense_date: string;
  created_at: string;
}

function mapExpense(row: ExpenseRow): Expense {
  return {
    id: row.id,
    category: row.category,
    customCategory: row.custom_category ?? null,
    amount: row.amount,
    note: row.note,
    orderId: row.order_id,
    expenseDate: row.expense_date,
    createdAt: row.created_at,
  };
}

function getDateFilterSql(
  column: string,
  year: number,
  month: number | null,
  months?: number[]
): {
  clause: string;
  params: (string | number)[];
} {
  if (months && months.length > 0) {
    const prefixes = months.map((m) => toYearMonthPrefix(year, m));
    return {
      clause: `substr(${column}, 1, 7) IN (${prefixes.map(() => '?').join(',')})`,
      params: prefixes,
    };
  }
  if (month !== null) {
    return {
      clause: `substr(${column}, 1, 7) = ?`,
      params: [toYearMonthPrefix(year, month)],
    };
  }
  return {
    clause: `substr(${column}, 1, 4) = ?`,
    params: [String(year)],
  };
}

async function computeRawPeriodNumbers(year: number, month: number | null, months?: number[]) {
  const db = await getDb();
  const orderFilter = getDateFilterSql('created_at', year, month, months);
  const expFilter = getDateFilterSql('expense_date', year, month, months);

  const salesRow = await db.getFirstAsync<{
    collected_sales: number;
    total_order_value: number;
    cogs: number;
    orders_count: number;
    delivered_count: number;
    returned_count: number;
  }>(
    `SELECT
      COALESCE(SUM(CASE WHEN status IN ('shipping', 'delivered') THEN paid_amount ELSE 0 END), 0) AS collected_sales,
      COALESCE(SUM(CASE WHEN status IN ('shipping', 'delivered') THEN total_amount ELSE 0 END), 0) AS total_order_value,
      COALESCE(SUM(CASE WHEN status IN ('shipping', 'delivered') THEN total_cost ELSE 0 END), 0) AS cogs,
      SUM(CASE WHEN status IN ('shipping', 'delivered') THEN 1 ELSE 0 END) AS orders_count,
      SUM(CASE WHEN status = 'delivered' THEN 1 ELSE 0 END) AS delivered_count,
      SUM(CASE WHEN status = 'returned' THEN 1 ELSE 0 END) AS returned_count
    FROM orders
    WHERE is_deleted = 0 AND ${orderFilter.clause}`,
    orderFilter.params
  );

  const expRow = await db.getFirstAsync<{ total_expenses: number }>(
    `SELECT COALESCE(SUM(amount), 0) AS total_expenses FROM expenses WHERE ${expFilter.clause}`,
    expFilter.params
  );

  const collectedSales = salesRow?.collected_sales ?? 0;
  const totalOrderValue = salesRow?.total_order_value ?? 0;
  const cogs = salesRow?.cogs ?? 0;
  const expenses = expRow?.total_expenses ?? 0;
  const netProfit = collectedSales - cogs - expenses;

  return {
    collectedSales,
    totalOrderValue,
    cogs,
    expenses,
    netProfit,
    ordersCount: salesRow?.orders_count ?? 0,
    deliveredCount: salesRow?.delivered_count ?? 0,
    returnedCount: salesRow?.returned_count ?? 0,
  };
}

export async function getPeriodProfitSummary(params: {
  year: number;
  month: number | null;
  months?: number[];
}): Promise<PeriodProfitSummary> {
  const db = await getDb();
  const activeMonths = params.months && params.months.length > 0 ? params.months : undefined;
  const current = await computeRawPeriodNumbers(params.year, params.month, activeMonths);

  let prevNetProfit: number | null = null;
  let profitDelta: number | null = null;
  let profitDeltaPercent: number | null = null;

  if (!activeMonths) {
    if (params.month !== null) {
      const prevYear = params.month === 1 ? params.year - 1 : params.year;
      const prevMonth = params.month === 1 ? 12 : params.month - 1;
      const prev = await computeRawPeriodNumbers(prevYear, prevMonth);
      prevNetProfit = prev.netProfit;
      profitDelta = current.netProfit - prev.netProfit;
      profitDeltaPercent =
        Math.abs(prev.netProfit) > 0.01 ? (profitDelta / Math.abs(prev.netProfit)) * 100 : null;
    } else {
      const prev = await computeRawPeriodNumbers(params.year - 1, null);
      prevNetProfit = prev.netProfit;
      profitDelta = current.netProfit - prev.netProfit;
      profitDeltaPercent =
        Math.abs(prev.netProfit) > 0.01 ? (profitDelta / Math.abs(prev.netProfit)) * 100 : null;
    }
  }

  const orderFilter = getDateFilterSql('o.created_at', params.year, params.month, activeMonths);
  const topProdRow = await db.getFirstAsync<{
    item_name: string;
    units_sold: number;
    gross_profit: number;
    revenue: number;
  }>(
    `SELECT
      oi.item_name,
      SUM(oi.quantity) AS units_sold,
      SUM((oi.unit_price - oi.unit_cost) * oi.quantity) AS gross_profit,
      SUM(oi.unit_price * oi.quantity) AS revenue
    FROM order_items oi
    INNER JOIN orders o ON o.id = oi.order_id
    WHERE o.is_deleted = 0
      AND o.status IN ('shipping', 'delivered')
      AND ${orderFilter.clause}
    GROUP BY oi.item_name
    ORDER BY gross_profit DESC, units_sold DESC
    LIMIT 1`,
    orderFilter.params
  );

  const expFilter = getDateFilterSql('expense_date', params.year, params.month, activeMonths);
  const expCatRows = await db.getAllAsync<{ category: ExpenseCategory; total: number }>(
    `SELECT category, COALESCE(SUM(amount), 0) AS total
     FROM expenses
     WHERE ${expFilter.clause}
     GROUP BY category`,
    expFilter.params
  );

  const expensesByCategory: Record<ExpenseCategory, number> = {
    ads: 0,
    packaging: 0,
    shipping: 0,
    returns: 0,
    other: 0,
  };
  for (const r of expCatRows) {
    expensesByCategory[r.category] = r.total;
  }

  const marginPercent =
    current.collectedSales > 0 ? (current.netProfit / current.collectedSales) * 100 : 0;

  return {
    ...current,
    marginPercent,
    prevNetProfit,
    profitDelta,
    profitDeltaPercent,
    topProduct: topProdRow
      ? {
          name: topProdRow.item_name,
          unitsSold: topProdRow.units_sold,
          grossProfit: topProdRow.gross_profit,
          revenue: topProdRow.revenue,
        }
      : null,
    expensesByCategory,
  };
}

export async function getYearlyMonthlyBreakdown(year: number): Promise<MonthlyBreakdownRow[]> {
  const results: MonthlyBreakdownRow[] = [];
  for (let m = 1; m <= 12; m += 1) {
    const raw = await computeRawPeriodNumbers(year, m);
    results.push({
      month: m,
      year,
      collectedSales: raw.collectedSales,
      cogs: raw.cogs,
      expenses: raw.expenses,
      netProfit: raw.netProfit,
      ordersCount: raw.ordersCount,
    });
  }
  return results;
}

/**
 * إجمالي رأس المال والفلوس (التوتال) = صافي الكاش + قيمة المخزون بالتكلفة + الآجل/المتبقي عند العملاء.
 */
export async function getTotalCapitalSummary(): Promise<TotalCapitalSummary> {
  const db = await getDb();

  const settingsRow = await db.getFirstAsync<{ opening_cash: number }>(
    'SELECT opening_cash FROM store_settings WHERE id = 1'
  );
  const openingCash = settingsRow?.opening_cash ?? 0;

  const ordersRow = await db.getFirstAsync<{
    all_collected: number;
    all_receivables: number;
  }>(`
    SELECT
      COALESCE(SUM(CASE WHEN status IN ('shipping', 'delivered') THEN paid_amount ELSE 0 END), 0) AS all_collected,
      COALESCE(SUM(CASE WHEN status IN ('shipping', 'delivered') THEN remaining_amount ELSE 0 END), 0) AS all_receivables
    FROM orders
    WHERE is_deleted = 0
  `);

  const expRow = await db.getFirstAsync<{ all_expenses: number }>(
    'SELECT COALESCE(SUM(amount), 0) AS all_expenses FROM expenses'
  );

  const invRow = await db.getFirstAsync<{ inv_cost: number }>(`
    SELECT COALESCE(SUM(stock_qty * cost_price), 0) AS inv_cost
    FROM products
    WHERE is_active = 1 AND type = 'product'
  `);

  const netCash =
    openingCash + (ordersRow?.all_collected ?? 0) - (expRow?.all_expenses ?? 0);
  const inventoryCostValue = invRow?.inv_cost ?? 0;
  const customerReceivables = ordersRow?.all_receivables ?? 0;

  return {
    netCash,
    inventoryCostValue,
    customerReceivables,
    totalCapital: netCash + inventoryCostValue + customerReceivables,
  };
}

export async function listExpenses(params: {
  year: number;
  month: number | null;
  months?: number[];
  limit?: number;
}): Promise<Expense[]> {
  const db = await getDb();
  const activeMonths = params.months && params.months.length > 0 ? params.months : undefined;
  const expFilter = getDateFilterSql('expense_date', params.year, params.month, activeMonths);
  const rows = await db.getAllAsync<ExpenseRow>(
    `SELECT * FROM expenses WHERE ${expFilter.clause} ORDER BY expense_date DESC, id DESC LIMIT ?`,
    [...expFilter.params, params.limit ?? 50]
  );
  return rows.map(mapExpense);
}

export async function listCustomExpenseCategories(): Promise<string[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ custom_category: string }>(
    `SELECT custom_category FROM expenses
     WHERE custom_category IS NOT NULL AND trim(custom_category) != ''
     GROUP BY custom_category
     ORDER BY MAX(id) DESC
     LIMIT 20`
  );
  return rows.map((r) => r.custom_category.trim()).filter(Boolean);
}

export async function createExpense(input: {
  category: ExpenseCategory;
  customCategory?: string;
  amount: number;
  note?: string;
  expenseDate?: string;
}): Promise<Expense> {
  if (input.amount <= 0) {
    throw new Error('اكتب مبلغ مصروف أكبر من صفر.');
  }
  const db = await getDb();
  const now = new Date().toISOString();
  const expDate = input.expenseDate ?? now;
  const customCat =
    input.category === 'other' ? input.customCategory?.trim() || null : null;

  const res = await db.runAsync(
    `INSERT INTO expenses (category, custom_category, amount, note, expense_date, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [input.category, customCat, input.amount, input.note?.trim() || null, expDate, now]
  );

  const row = await db.getFirstAsync<ExpenseRow>('SELECT * FROM expenses WHERE id = ?', [
    res.lastInsertRowId,
  ]);
  if (!row) throw new Error('تعذر تسجيل المصروف.');
  return mapExpense(row);
}

export async function deleteExpense(expenseId: number): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM expenses WHERE id = ?', [expenseId]);
}

export interface ProductPerformanceRow {
  name: string;
  unitsSold: number;
  grossProfit: number;
  revenue: number;
  marginPercent: number;
}

export async function getPeriodProductPerformance(params: {
  year: number;
  month: number | null;
  months?: number[];
}): Promise<ProductPerformanceRow[]> {
  const db = await getDb();
  const activeMonths = params.months && params.months.length > 0 ? params.months : undefined;
  const orderFilter = getDateFilterSql('o.created_at', params.year, params.month, activeMonths);
  const rows = await db.getAllAsync<{
    item_name: string;
    units_sold: number;
    gross_profit: number;
    revenue: number;
  }>(
    `SELECT
      oi.item_name,
      SUM(oi.quantity) AS units_sold,
      SUM((oi.unit_price - oi.unit_cost) * oi.quantity) AS gross_profit,
      SUM(oi.unit_price * oi.quantity) AS revenue
    FROM order_items oi
    INNER JOIN orders o ON o.id = oi.order_id
    WHERE o.is_deleted = 0
      AND o.status IN ('shipping', 'delivered')
      AND ${orderFilter.clause}
    GROUP BY oi.item_name`,
    orderFilter.params
  );

  return rows.map((r) => ({
    name: r.item_name,
    unitsSold: r.units_sold,
    grossProfit: r.gross_profit,
    revenue: r.revenue,
    marginPercent: r.revenue > 0 ? (r.gross_profit / r.revenue) * 100 : 0,
  }));
}
