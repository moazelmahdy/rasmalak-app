import { getDb } from '@/db/client';
import { createExpense } from '@/db/repositories/analyticsRepo';
import { createCustomer } from '@/db/repositories/customersRepo';
import { createOrder, deliverAndCollectOrder } from '@/db/repositories/ordersRepo';
import { createProduct } from '@/db/repositories/productsRepo';
import { updateStoreSettings } from '@/db/repositories/settingsRepo';

/**
 * يضيف بيانات تجريبية واقعية للسوق المصري (جنيه مصري، إنستاباي، فودافون كاش، كاش).
 */
export async function seedDemoData(): Promise<void> {
  const db = await getDb();
  const existing = await db.getFirstAsync<{ cnt: number }>('SELECT COUNT(*) as cnt FROM products');
  if ((existing?.cnt ?? 0) > 0) {
    throw new Error('قاعدة البيانات فيها بيانات بالفعل. امسح البيانات الأول لو عايز تعيد التحميل.');
  }

  await updateStoreSettings({
    storeName: 'متجر ليان للهدايا والعطور',
    phone: '01012345678',
    currency: 'EGP',
    openingCash: 5000,
    qrLabel: 'امسح للتواصل أو للدفع',
  });

  const p1 = await createProduct({
    name: 'عطر عود ملكي 100مل',
    type: 'product',
    sku: 'OUD-100',
    costPrice: 180,
    salePrice: 390,
    stockQty: 18,
    lowStockThreshold: 5,
  });

  const p2 = await createProduct({
    name: 'بوكس هدية فاخر مع تغليف',
    type: 'product',
    sku: 'BOX-VIP',
    costPrice: 95,
    salePrice: 240,
    stockQty: 4,
    lowStockThreshold: 5,
  });

  const p3 = await createProduct({
    name: 'شمعة صويا فانيليا',
    type: 'product',
    sku: 'CND-01',
    costPrice: 45,
    salePrice: 130,
    stockQty: 2,
    lowStockThreshold: 4,
  });

  const s1 = await createProduct({
    name: 'تغليف خاص + كارت إهداء مكتوب',
    type: 'service',
    costPrice: 15,
    salePrice: 60,
  });

  const c1 = await createCustomer({ name: 'سارة محمد', phone: '01011122334' });
  const c2 = await createCustomer({ name: 'أحمد منصور', phone: '01144455667' });
  const c3 = await createCustomer({ name: 'نورهان علي', phone: '01277788990' });

  const now = new Date();
  const prevMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 15).toISOString();

  // طلب الشهر السابق (للمقارنة في الأرباح)
  const prevOrder = await createOrder({
    isQuote: false,
    customerId: c1.id,
    customerName: c1.name,
    customerPhone: c1.phone,
    paymentType: 'full',
    paymentMethod: 'instapay',
    paidAmount: 780,
    shippingFee: 50,
    createdAt: prevMonthDate,
    items: [
      {
        productId: p1.id,
        itemName: p1.name,
        itemType: 'product',
        quantity: 2,
        unitPrice: p1.salePrice,
        unitCost: p1.costPrice,
      },
    ],
  });
  await deliverAndCollectOrder(prevOrder.id);

  // طلب مدفوع ومسلّم الشهر الحالي
  const o1 = await createOrder({
    isQuote: false,
    customerId: c1.id,
    customerName: c1.name,
    customerPhone: c1.phone,
    paymentType: 'full',
    paymentMethod: 'instapay',
    paidAmount: 690,
    shippingFee: 50,
    items: [
      {
        productId: p1.id,
        itemName: p1.name,
        itemType: 'product',
        quantity: 1,
        unitPrice: p1.salePrice,
        unitCost: p1.costPrice,
      },
      {
        productId: p2.id,
        itemName: p2.name,
        itemType: 'product',
        quantity: 1,
        unitPrice: p2.salePrice,
        unitCost: p2.costPrice,
      },
      {
        productId: s1.id,
        itemName: s1.name,
        itemType: 'service',
        quantity: 1,
        unitPrice: s1.salePrice,
        unitCost: s1.costPrice,
      },
    ],
  });
  await deliverAndCollectOrder(o1.id);

  // طلب بعربون فودافون كاش مع الشحن (عليه متبقي)
  await createOrder({
    isQuote: false,
    customerId: c2.id,
    customerName: c2.name,
    customerPhone: c2.phone,
    paymentType: 'deposit',
    paymentMethod: 'wallet',
    paidAmount: 200,
    shippingFee: 60,
    items: [
      {
        productId: p1.id,
        itemName: p1.name,
        itemType: 'product',
        quantity: 1,
        unitPrice: p1.salePrice,
        unitCost: p1.costPrice,
      },
      {
        productId: p3.id,
        itemName: p3.name,
        itemType: 'product',
        quantity: 1,
        unitPrice: p3.salePrice,
        unitCost: p3.costPrice,
      },
    ],
  });

  // عرض سعر جاهز للتحويل
  await createOrder({
    isQuote: true,
    customerId: c3.id,
    customerName: c3.name,
    customerPhone: c3.phone,
    paymentType: 'cod',
    paymentMethod: 'cash',
    paidAmount: 0,
    items: [
      {
        productId: p2.id,
        itemName: p2.name,
        itemType: 'product',
        quantity: 2,
        unitPrice: p2.salePrice,
        unitCost: p2.costPrice,
      },
    ],
  });

  await createExpense({
    category: 'ads',
    amount: 250,
    note: 'إعلان فيسبوك وانستجرام',
  });
  await createExpense({
    category: 'packaging',
    amount: 120,
    note: 'علب وأكياس تغليف',
  });
  await createExpense({
    category: 'ads',
    amount: 200,
    note: 'إعلان الشهر اللي فات',
    expenseDate: prevMonthDate,
  });
}

export async function clearAllBusinessData(): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    await db.execAsync(`
      DELETE FROM order_items;
      DELETE FROM expenses;
      DELETE FROM stock_movements;
      DELETE FROM orders;
      DELETE FROM products;
      DELETE FROM customers;
    `);
  });
}
