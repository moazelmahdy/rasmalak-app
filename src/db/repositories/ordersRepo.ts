import { getDb } from '@/db/client';
import { findOrCreateCustomer } from '@/db/repositories/customersRepo';
import type {
  CatalogItemType,
  Order,
  OrderItem,
  OrderStatus,
  PaymentMethod,
  PaymentType,
} from '@/types/models';
import { toYearMonthPrefix } from '@/utils/format';

interface OrderRow {
  id: number;
  order_number: string;
  customer_id: number | null;
  customer_name: string;
  customer_phone: string;
  status: OrderStatus;
  payment_type: PaymentType;
  payment_method: PaymentMethod;
  subtotal: number;
  discount: number;
  shipping_fee: number;
  total_amount: number;
  paid_amount: number;
  remaining_amount: number;
  total_cost: number;
  notes: string | null;
  quote_valid_days?: number | null;
  payment_due_date?: string | null;
  refund_policy_text?: string | null;
  points_earned?: number | null;
  voucher_id?: number | null;
  voucher_discount?: number | null;
  is_deleted: number;
  created_at: string;
  updated_at: string;
  delivered_at: string | null;
}

interface OrderItemRow {
  id: number;
  order_id: number;
  product_id: number | null;
  item_name: string;
  item_type: CatalogItemType;
  quantity: number;
  unit_price: number;
  unit_cost: number;
}

function mapOrder(row: OrderRow, items?: OrderItem[]): Order {
  return {
    id: row.id,
    orderNumber: row.order_number,
    customerId: row.customer_id,
    customerName: row.customer_name,
    customerPhone: row.customer_phone,
    status: row.status,
    paymentType: row.payment_type,
    paymentMethod: row.payment_method,
    subtotal: row.subtotal,
    discount: row.discount,
    shippingFee: row.shipping_fee,
    totalAmount: row.total_amount,
    paidAmount: row.paid_amount,
    remainingAmount: row.remaining_amount,
    totalCost: row.total_cost,
    notes: row.notes,
    quoteValidDays: row.quote_valid_days ?? null,
    paymentDueDate: row.payment_due_date ?? null,
    refundPolicyText: row.refund_policy_text ?? null,
    pointsEarned: row.points_earned ?? 0,
    voucherId: row.voucher_id ?? null,
    voucherDiscount: row.voucher_discount ?? 0,
    isDeleted: Boolean(row.is_deleted),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deliveredAt: row.delivered_at,
    items,
  };
}

function mapOrderItem(row: OrderItemRow): OrderItem {
  return {
    id: row.id,
    orderId: row.order_id,
    productId: row.product_id,
    itemName: row.item_name,
    itemType: row.item_type,
    quantity: row.quantity,
    unitPrice: row.unit_price,
    unitCost: row.unit_cost,
  };
}

export type OrderListFilter = 'all' | 'shipping' | 'credit_deposit' | 'delivered' | 'returned' | 'quote';

export async function countMonthlyOrders(year: number, month: number): Promise<number> {
  const db = await getDb();
  const prefix = toYearMonthPrefix(year, month);
  const row = await db.getFirstAsync<{ cnt: number }>(
    `SELECT COUNT(*) AS cnt FROM orders
     WHERE is_deleted = 0 AND substr(created_at, 1, 7) = ?`,
    [prefix]
  );
  return row?.cnt ?? 0;
}

export async function listOrders(params: {
  year: number;
  month: number | null; // null = full year
  months?: number[];
  filter?: OrderListFilter;
  search?: string;
  customerId?: number;
}): Promise<Order[]> {
  const db = await getDb();
  const clauses: string[] = ['is_deleted = 0'];
  const args: (string | number)[] = [];

  if (params.customerId) {
    clauses.push('customer_id = ?');
    args.push(params.customerId);
  }

  if (params.months && params.months.length > 0) {
    const prefixes = params.months.map((m) => toYearMonthPrefix(params.year, m));
    clauses.push(`substr(created_at, 1, 7) IN (${prefixes.map(() => '?').join(',')})`);
    args.push(...prefixes);
  } else if (params.month !== null) {
    clauses.push('substr(created_at, 1, 7) = ?');
    args.push(toYearMonthPrefix(params.year, params.month));
  } else {
    clauses.push('substr(created_at, 1, 4) = ?');
    args.push(String(params.year));
  }

  switch (params.filter) {
    case 'shipping':
      clauses.push("status = 'shipping'");
      break;
    case 'credit_deposit':
      clauses.push("status IN ('shipping', 'delivered') AND remaining_amount > 0");
      break;
    case 'delivered':
      clauses.push("status = 'delivered'");
      break;
    case 'returned':
      clauses.push("status = 'returned'");
      break;
    case 'quote':
      clauses.push("status = 'quote'");
      break;
    default:
      break;
  }

  if (params.search?.trim()) {
    const q = `%${params.search.trim()}%`;
    clauses.push('(customer_name LIKE ? OR customer_phone LIKE ? OR order_number LIKE ?)');
    args.push(q, q, q);
  }

  const rows = await db.getAllAsync<OrderRow>(
    `SELECT * FROM orders WHERE ${clauses.join(' AND ')} ORDER BY created_at DESC, id DESC`,
    args
  );

  return rows.map((row) => mapOrder(row));
}

export async function listOrdersByCustomer(customerId: number): Promise<Order[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<OrderRow>(
    `SELECT * FROM orders WHERE is_deleted = 0 AND customer_id = ? ORDER BY created_at DESC, id DESC`,
    [customerId]
  );
  return rows.map((row) => mapOrder(row));
}

export async function getOrderById(orderId: number): Promise<Order | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<OrderRow>('SELECT * FROM orders WHERE id = ?', [orderId]);
  if (!row) return null;
  const itemsRows = await db.getAllAsync<OrderItemRow>(
    'SELECT * FROM order_items WHERE order_id = ? ORDER BY id ASC',
    [orderId]
  );
  return mapOrder(row, itemsRows.map(mapOrderItem));
}

export interface CreateOrderItemInput {
  productId: number | null;
  itemName: string;
  itemType: CatalogItemType;
  quantity: number;
  unitPrice: number;
  unitCost: number;
}

export interface CreateOrderInput {
  isQuote: boolean;
  customerId?: number | null;
  customerName: string;
  customerPhone: string;
  paymentType: PaymentType;
  paymentMethod: PaymentMethod;
  paidAmount: number;
  discount?: number;
  shippingFee?: number;
  notes?: string;
  quoteValidDays?: number | null;
  paymentDueDate?: string | null;
  refundPolicyText?: string | null;
  voucherId?: number | null;
  voucherDiscount?: number;
  loyaltySettings?: { enabled: boolean; earnAmount: number };
  items: CreateOrderItemInput[];
  createdAt?: string;
}

async function generateOrderNumber(isoDate: string): Promise<string> {
  const db = await getDb();
  const d = new Date(isoDate);
  const yy = String(d.getFullYear()).slice(-2);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const prefix = `RM-${yy}${mm}-`;
  const row = await db.getFirstAsync<{ cnt: number }>(
    'SELECT COUNT(*) AS cnt FROM orders WHERE order_number LIKE ?',
    [`${prefix}%`]
  );
  const nextSeq = (row?.cnt ?? 0) + 1;
  return `${prefix}${String(nextSeq).padStart(3, '0')}`;
}

export async function createOrder(input: CreateOrderInput): Promise<Order> {
  if (!input.customerName.trim()) {
    throw new Error('اكتب اسم العميل الأول.');
  }
  if (input.items.length === 0) {
    throw new Error('أضف صنف واحد على الأقل للطلب.');
  }

  const db = await getDb();
  const now = input.createdAt ?? new Date().toISOString();

  let customerId = input.customerId ?? null;
  if (!customerId) {
    const customer = await findOrCreateCustomer(input.customerName, input.customerPhone);
    customerId = customer.id;
  }

  const subtotal = input.items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
  const totalCost = input.items.reduce((sum, item) => sum + item.unitCost * item.quantity, 0);
  const voucherDiscount = Math.max(0, input.voucherDiscount ?? 0);
  const discount = Math.max(0, input.discount ?? 0) + voucherDiscount;
  const shippingFee = Math.max(0, input.shippingFee ?? 0);
  const totalAmount = Math.max(0, subtotal - discount + shippingFee);
  const pointsEarned =
    !input.isQuote && input.loyaltySettings?.enabled
      ? Math.floor(totalAmount / Math.max(1, input.loyaltySettings.earnAmount))
      : 0;

  let paidAmount = 0;
  if (input.paymentType === 'full') {
    paidAmount = totalAmount;
  } else if (input.paymentType === 'deposit') {
    paidAmount = Math.min(totalAmount, Math.max(0, input.paidAmount));
  } else {
    paidAmount = 0;
  }

  const remainingAmount = Math.max(0, totalAmount - paidAmount);
  const status: OrderStatus = input.isQuote ? 'quote' : 'shipping';
  const orderNumber = await generateOrderNumber(now);

  let createdOrderId = 0;

  await db.withTransactionAsync(async () => {
    // Validate & deduct stock ONLY for confirmed orders (not quotes) and ONLY for products (not services).
    if (!input.isQuote) {
      for (const item of input.items) {
        if (item.itemType === 'product' && item.productId) {
          const prod = await db.getFirstAsync<{ name: string; stock_qty: number }>(
            'SELECT name, stock_qty FROM products WHERE id = ?',
            [item.productId]
          );
          if (prod && prod.stock_qty < item.quantity) {
            throw new Error(
              `الكمية المتاحة من "${prod.name}" هي ${prod.stock_qty} فقط (المطلوب ${item.quantity}).`
            );
          }
        }
      }
    }

    const quoteValidDays =
      input.isQuote && input.quoteValidDays && input.quoteValidDays > 0
        ? Math.floor(input.quoteValidDays)
        : null;
    const paymentDueDate =
      !input.isQuote && remainingAmount > 0 && input.paymentDueDate?.trim()
        ? input.paymentDueDate.trim()
        : null;

    const res = await db.runAsync(
      `INSERT INTO orders (
        order_number, customer_id, customer_name, customer_phone,
        status, payment_type, payment_method,
        subtotal, discount, shipping_fee, total_amount, paid_amount, remaining_amount, total_cost,
        notes, quote_valid_days, payment_due_date, refund_policy_text, points_earned, voucher_id, voucher_discount,
        is_deleted, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
      [
        orderNumber,
        customerId,
        input.customerName.trim(),
        input.customerPhone.trim(),
        status,
        input.paymentType,
        input.paymentMethod,
        subtotal,
        discount,
        shippingFee,
        totalAmount,
        paidAmount,
        remainingAmount,
        totalCost,
        input.notes?.trim() || null,
        quoteValidDays,
        paymentDueDate,
        input.refundPolicyText?.trim() || null,
        pointsEarned,
        input.voucherId ?? null,
        voucherDiscount,
        now,
        now,
      ]
    );
    createdOrderId = res.lastInsertRowId;

    if (customerId && pointsEarned > 0) {
      await db.runAsync(
        'UPDATE customers SET points_balance = COALESCE(points_balance, 0) + ?, updated_at = ? WHERE id = ?',
        [pointsEarned, now, customerId]
      );
    }
    if (input.voucherId) {
      await db.runAsync(
        'UPDATE customer_vouchers SET used_at = ?, order_id = ? WHERE id = ?',
        [now, createdOrderId, input.voucherId]
      );
    }

    for (const item of input.items) {
      await db.runAsync(
        `INSERT INTO order_items (
          order_id, product_id, item_name, item_type, quantity, unit_price, unit_cost
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          createdOrderId,
          item.productId,
          item.itemName,
          item.itemType,
          item.quantity,
          item.unitPrice,
          item.unitCost,
        ]
      );

      if (!input.isQuote && item.itemType === 'product' && item.productId) {
        await db.runAsync(
          'UPDATE products SET stock_qty = MAX(0, stock_qty - ?), updated_at = ? WHERE id = ?',
          [item.quantity, now, item.productId]
        );
        await db.runAsync(
          `INSERT INTO stock_movements (
            product_id, movement_type, quantity_delta, unit_cost, note, order_id, created_at
          ) VALUES (?, 'sale', ?, ?, ?, ?, ?)`,
          [
            item.productId,
            -item.quantity,
            item.unitCost,
            `خصم بيع طلب #${orderNumber}`,
            createdOrderId,
            now,
          ]
        );
      }
    }
  });

  const created = await getOrderById(createdOrderId);
  if (!created) throw new Error('تعذر حفظ الطلب.');
  return created;
}

/**
 * تحويل عرض السعر إلى طلب فعلي بضغطة واحدة مع خصم المخزون للمنتجات فقط.
 */
export async function convertQuoteToOrder(orderId: number): Promise<Order> {
  const db = await getDb();
  const now = new Date().toISOString();

  await db.withTransactionAsync(async () => {
    const order = await db.getFirstAsync<OrderRow>(
      'SELECT * FROM orders WHERE id = ? AND is_deleted = 0',
      [orderId]
    );
    if (!order) throw new Error('الطلب غير موجود.');
    if (order.status !== 'quote') throw new Error('هذا الطلب ليس عرض سعر.');

    const items = await db.getAllAsync<OrderItemRow>(
      'SELECT * FROM order_items WHERE order_id = ?',
      [orderId]
    );

    for (const item of items) {
      if (item.item_type === 'product' && item.product_id) {
        const prod = await db.getFirstAsync<{ name: string; stock_qty: number }>(
          'SELECT name, stock_qty FROM products WHERE id = ?',
          [item.product_id]
        );
        if (prod && prod.stock_qty < item.quantity) {
          throw new Error(
            `الكمية المتاحة من "${prod.name}" هي ${prod.stock_qty} فقط، ورّد كمية الأول قبل التحويل.`
          );
        }
      }
    }

    for (const item of items) {
      if (item.item_type === 'product' && item.product_id) {
        await db.runAsync(
          'UPDATE products SET stock_qty = MAX(0, stock_qty - ?), updated_at = ? WHERE id = ?',
          [item.quantity, now, item.product_id]
        );
        await db.runAsync(
          `INSERT INTO stock_movements (
            product_id, movement_type, quantity_delta, unit_cost, note, order_id, created_at
          ) VALUES (?, 'sale', ?, ?, ?, ?, ?)`,
          [
            item.product_id,
            -item.quantity,
            item.unit_cost,
            `تحويل عرض سعر #${order.order_number} لطلب`,
            orderId,
            now,
          ]
        );
      }
    }

    await db.runAsync(
      "UPDATE orders SET status = 'shipping', updated_at = ? WHERE id = ?",
      [now, orderId]
    );
  });

  const updated = await getOrderById(orderId);
  if (!updated) throw new Error('تعذر تحديث الطلب.');
  return updated;
}

/**
 * تسليم وتحصيل كامل المتبقي من الطلب بضغطة واحدة.
 */
export async function deliverAndCollectOrder(orderId: number): Promise<Order> {
  const db = await getDb();
  const now = new Date().toISOString();

  await db.runAsync(
    `UPDATE orders SET
      status = 'delivered',
      paid_amount = total_amount,
      remaining_amount = 0,
      delivered_at = COALESCE(delivered_at, ?),
      updated_at = ?
    WHERE id = ? AND is_deleted = 0`,
    [now, now, orderId]
  );

  const updated = await getOrderById(orderId);
  if (!updated) throw new Error('الطلب غير موجود.');
  return updated;
}

/**
 * تسجيل مرتجع: يرجّع كميات المنتجات للمخزون + يسجّل خسارة الشحن كمصروف + يزوّد تحذير المرتجعات على العميل.
 */
export async function markOrderReturned(params: {
  orderId: number;
  shippingLoss: number;
  note?: string;
}): Promise<Order> {
  const db = await getDb();
  const now = new Date().toISOString();
  const loss = Math.max(0, params.shippingLoss);

  await db.withTransactionAsync(async () => {
    const order = await db.getFirstAsync<OrderRow>(
      'SELECT * FROM orders WHERE id = ? AND is_deleted = 0',
      [params.orderId]
    );
    if (!order) throw new Error('الطلب غير موجود.');
    if (order.status === 'returned') throw new Error('الطلب مسجل مرتجع بالفعل.');
    if (order.status === 'quote') throw new Error('لا يمكن إرجاع عرض سعر.');

    const items = await db.getAllAsync<OrderItemRow>(
      'SELECT * FROM order_items WHERE order_id = ?',
      [params.orderId]
    );

    // 1. Return product quantities to stock automatically (services skipped).
    for (const item of items) {
      if (item.item_type === 'product' && item.product_id) {
        await db.runAsync(
          'UPDATE products SET stock_qty = stock_qty + ?, updated_at = ? WHERE id = ?',
          [item.quantity, now, item.product_id]
        );
        await db.runAsync(
          `INSERT INTO stock_movements (
            product_id, movement_type, quantity_delta, unit_cost, note, order_id, created_at
          ) VALUES (?, 'return', ?, ?, ?, ?, ?)`,
          [
            item.product_id,
            item.quantity,
            item.unit_cost,
            `مرتجع طلب #${order.order_number}`,
            params.orderId,
            now,
          ]
        );
      }
    }

    // 2. Mark order returned & zero collected/remaining cash.
    await db.runAsync(
      `UPDATE orders SET
        status = 'returned',
        paid_amount = 0,
        remaining_amount = 0,
        updated_at = ?
      WHERE id = ?`,
      [now, params.orderId]
    );

    // 3. Log shipping loss as an expense under 'returns'.
    if (loss > 0) {
      await db.runAsync(
        `INSERT INTO expenses (category, amount, note, order_id, expense_date, created_at)
         VALUES ('returns', ?, ?, ?, ?, ?)`,
        [
          loss,
          params.note?.trim() || `خسارة شحن مرتجع طلب #${order.order_number}`,
          params.orderId,
          now,
          now,
        ]
      );
    }

    // 4. Increment customer return warning counter and deduct earned points.
    if (order.customer_id) {
      await db.runAsync(
        'UPDATE customers SET return_count = return_count + 1, points_balance = MAX(0, COALESCE(points_balance, 0) - ?), updated_at = ? WHERE id = ?',
        [order.points_earned ?? 0, now, order.customer_id]
      );
    }
  });

  const updated = await getOrderById(params.orderId);
  if (!updated) throw new Error('تعذر تسجيل المرتجع.');
  return updated;
}

/**
 * حذف ناعم للطلب — الفواتير المحذوفة لا تُخصم من الحد الشهري للباقة المجانية.
 */
export async function softDeleteOrder(orderId: number): Promise<void> {
  const db = await getDb();
  await db.runAsync('UPDATE orders SET is_deleted = 1, updated_at = ? WHERE id = ?', [
    new Date().toISOString(),
    orderId,
  ]);
}

export async function listPaymentReminders(): Promise<Order[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<OrderRow>(
    `SELECT * FROM orders
     WHERE is_deleted = 0
       AND status IN ('shipping', 'delivered')
       AND remaining_amount > 0
       AND payment_due_date IS NOT NULL
       AND trim(payment_due_date) != ''
     ORDER BY payment_due_date ASC, id DESC`
  );
  return rows.map((row) => mapOrder(row));
}
