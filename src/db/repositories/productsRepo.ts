import { getDb } from '@/db/client';
import type {
  CatalogItemType,
  InventorySummary,
  Product,
  StockMovement,
  StockMovementType,
} from '@/types/models';

interface ProductRow {
  id: number;
  name: string;
  type: CatalogItemType;
  sku: string | null;
  cost_price: number;
  sale_price: number;
  stock_qty: number;
  low_stock_threshold: number;
  custom_type_label?: string | null;
  is_active: number;
  created_at: string;
  updated_at: string;
}

interface StockMovementRow {
  id: number;
  product_id: number;
  product_name?: string;
  movement_type: StockMovementType;
  quantity_delta: number;
  unit_cost: number;
  note: string | null;
  order_id: number | null;
  created_at: string;
}

function mapProduct(row: ProductRow): Product {
  return {
    id: row.id,
    name: row.name,
    type: row.type,
    sku: row.sku,
    costPrice: row.cost_price,
    salePrice: row.sale_price,
    stockQty: row.stock_qty,
    lowStockThreshold: row.low_stock_threshold,
    customTypeLabel: row.custom_type_label ?? null,
    isActive: Boolean(row.is_active),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapMovement(row: StockMovementRow): StockMovement {
  return {
    id: row.id,
    productId: row.product_id,
    productName: row.product_name,
    movementType: row.movement_type,
    quantityDelta: row.quantity_delta,
    unitCost: row.unit_cost,
    note: row.note,
    orderId: row.order_id,
    createdAt: row.created_at,
  };
}

export type InventoryFilter = 'all' | 'product' | 'service' | 'low_stock' | 'other';

export async function listProducts(params?: {
  filter?: InventoryFilter;
  search?: string;
}): Promise<Product[]> {
  const db = await getDb();
  const clauses: string[] = ['is_active = 1'];
  const args: (string | number)[] = [];

  if (params?.filter === 'product') {
    clauses.push("type = 'product'");
  } else if (params?.filter === 'service') {
    clauses.push("type = 'service' AND COALESCE(custom_type_label, '') = ''");
  } else if (params?.filter === 'low_stock') {
    clauses.push("type = 'product' AND stock_qty <= low_stock_threshold");
  } else if (params?.filter === 'other') {
    clauses.push("COALESCE(custom_type_label, '') <> ''");
  }

  if (params?.search?.trim()) {
    const q = `%${params.search.trim()}%`;
    clauses.push('(name LIKE ? OR COALESCE(sku, \'\') LIKE ? OR COALESCE(custom_type_label, \'\') LIKE ?)');
    args.push(q, q, q);
  }

  const rows = await db.getAllAsync<ProductRow>(
    `SELECT * FROM products WHERE ${clauses.join(' AND ')} ORDER BY updated_at DESC, id DESC`,
    args
  );
  return rows.map(mapProduct);
}

export async function getActiveCatalogCount(): Promise<number> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ cnt: number }>(
    'SELECT COUNT(*) as cnt FROM products WHERE is_active = 1'
  );
  return row?.cnt ?? 0;
}

export interface CreateProductInput {
  name: string;
  type: CatalogItemType;
  customTypeLabel?: string | null;
  sku?: string;
  costPrice: number;
  salePrice: number;
  stockQty?: number;
  lowStockThreshold?: number;
}

export async function createProduct(input: CreateProductInput): Promise<Product> {
  const db = await getDb();
  const now = new Date().toISOString();
  const isProduct = input.type === 'product';
  const initialQty = isProduct ? Math.max(0, Math.floor(input.stockQty ?? 0)) : 0;
  const threshold = isProduct ? Math.max(0, Math.floor(input.lowStockThreshold ?? 3)) : 0;
  const cost = Math.max(0, input.costPrice);
  const sale = Math.max(0, input.salePrice);
  const customTypeLabel = input.customTypeLabel?.trim() || null;

  let createdId = 0;

  await db.withTransactionAsync(async () => {
    const res = await db.runAsync(
      `INSERT INTO products (
        name, type, custom_type_label, sku, cost_price, sale_price, stock_qty,
        low_stock_threshold, is_active, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
      [
        input.name.trim(),
        input.type,
        customTypeLabel,
        input.sku?.trim() || null,
        cost,
        sale,
        initialQty,
        threshold,
        now,
        now,
      ]
    );
    createdId = res.lastInsertRowId;

    if (isProduct && initialQty > 0) {
      await db.runAsync(
        `INSERT INTO stock_movements (
          product_id, movement_type, quantity_delta, unit_cost, note, created_at
        ) VALUES (?, 'initial', ?, ?, ?, ?)`,
        [createdId, initialQty, cost, 'رصيد افتتاحي', now]
      );
    }
  });

  const row = await db.getFirstAsync<ProductRow>('SELECT * FROM products WHERE id = ?', [createdId]);
  if (!row) throw new Error('تعذر حفظ الصنف.');
  return mapProduct(row);
}

export interface UpdateProductInput {
  id: number;
  name: string;
  sku?: string;
  costPrice: number;
  salePrice: number;
  lowStockThreshold?: number;
}

export async function updateProduct(input: UpdateProductInput): Promise<Product> {
  const db = await getDb();
  const now = new Date().toISOString();

  await db.runAsync(
    `UPDATE products SET
      name = ?,
      sku = ?,
      cost_price = ?,
      sale_price = ?,
      low_stock_threshold = COALESCE(?, low_stock_threshold),
      updated_at = ?
    WHERE id = ?`,
    [
      input.name.trim(),
      input.sku?.trim() || null,
      Math.max(0, input.costPrice),
      Math.max(0, input.salePrice),
      input.lowStockThreshold !== undefined ? Math.max(0, Math.floor(input.lowStockThreshold)) : null,
      now,
      input.id,
    ]
  );

  const row = await db.getFirstAsync<ProductRow>('SELECT * FROM products WHERE id = ?', [input.id]);
  if (!row) throw new Error('الصنف غير موجود.');
  return mapProduct(row);
}

export async function restockProduct(params: {
  productId: number;
  addQuantity: number;
  newCostPrice?: number;
  note?: string;
}): Promise<Product> {
  const db = await getDb();
  const qty = Math.floor(params.addQuantity);
  if (qty <= 0) {
    throw new Error('أدخل كمية توريد أكبر من صفر.');
  }

  const now = new Date().toISOString();

  await db.withTransactionAsync(async () => {
    const existing = await db.getFirstAsync<ProductRow>(
      'SELECT * FROM products WHERE id = ? AND is_active = 1',
      [params.productId]
    );
    if (!existing) throw new Error('المنتج غير موجود.');
    if (existing.type !== 'product') {
      throw new Error('لا يمكن توريد كمية لخدمة بدون مخزون.');
    }

    const updatedCost =
      params.newCostPrice !== undefined && params.newCostPrice >= 0
        ? params.newCostPrice
        : existing.cost_price;

    await db.runAsync(
      `UPDATE products SET
        stock_qty = stock_qty + ?,
        cost_price = ?,
        updated_at = ?
      WHERE id = ?`,
      [qty, updatedCost, now, params.productId]
    );

    await db.runAsync(
      `INSERT INTO stock_movements (
        product_id, movement_type, quantity_delta, unit_cost, note, created_at
      ) VALUES (?, 'restock', ?, ?, ?, ?)`,
      [params.productId, qty, updatedCost, params.note?.trim() || 'توريد كمية جديدة', now]
    );
  });

  const updated = await db.getFirstAsync<ProductRow>('SELECT * FROM products WHERE id = ?', [
    params.productId,
  ]);
  if (!updated) throw new Error('تعذر تحديث المخزون.');
  return mapProduct(updated);
}

export async function archiveProduct(productId: number): Promise<void> {
  const db = await getDb();
  await db.runAsync('UPDATE products SET is_active = 0, updated_at = ? WHERE id = ?', [
    new Date().toISOString(),
    productId,
  ]);
}

export async function getInventorySummary(): Promise<InventorySummary> {
  const db = await getDb();

  const stats = await db.getFirstAsync<{
    total_products: number;
    total_services: number;
    total_units: number;
    total_cost: number;
    total_retail: number;
    low_stock_count: number;
  }>(`
    SELECT
      SUM(CASE WHEN type = 'product' THEN 1 ELSE 0 END) AS total_products,
      SUM(CASE WHEN type = 'service' THEN 1 ELSE 0 END) AS total_services,
      COALESCE(SUM(CASE WHEN type = 'product' THEN stock_qty ELSE 0 END), 0) AS total_units,
      COALESCE(SUM(CASE WHEN type = 'product' THEN stock_qty * cost_price ELSE 0 END), 0) AS total_cost,
      COALESCE(SUM(CASE WHEN type = 'product' THEN stock_qty * sale_price ELSE 0 END), 0) AS total_retail,
      SUM(CASE WHEN type = 'product' AND stock_qty <= low_stock_threshold THEN 1 ELSE 0 END) AS low_stock_count
    FROM products
    WHERE is_active = 1
  `);

  const lastRow = await db.getFirstAsync<StockMovementRow>(`
    SELECT sm.*, p.name AS product_name
    FROM stock_movements sm
    LEFT JOIN products p ON p.id = sm.product_id
    ORDER BY sm.created_at DESC, sm.id DESC
    LIMIT 1
  `);

  const totalCost = stats?.total_cost ?? 0;
  const totalRetail = stats?.total_retail ?? 0;

  return {
    totalProducts: stats?.total_products ?? 0,
    totalServices: stats?.total_services ?? 0,
    totalUnits: stats?.total_units ?? 0,
    totalCostValue: totalCost,
    totalRetailValue: totalRetail,
    expectedProfit: totalRetail - totalCost,
    lowStockCount: stats?.low_stock_count ?? 0,
    lastMovement: lastRow ? mapMovement(lastRow) : null,
  };
}

export async function listRecentStockMovements(limit = 15): Promise<StockMovement[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<StockMovementRow>(
    `SELECT sm.*, p.name AS product_name
     FROM stock_movements sm
     LEFT JOIN products p ON p.id = sm.product_id
     ORDER BY sm.created_at DESC, sm.id DESC
     LIMIT ?`,
    [limit]
  );
  return rows.map(mapMovement);
}
