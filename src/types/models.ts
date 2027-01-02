import type { CurrencyCode } from '@/config/currencies';
import type { InvoiceTemplateId } from '@/config/plans';
import type { ThemeMode } from '@/config/theme';

export type CatalogItemType = 'product' | 'service';
export type StockMovementType = 'initial' | 'restock' | 'sale' | 'return' | 'adjustment';

export type OrderStatus = 'quote' | 'shipping' | 'delivered' | 'returned';
export type PaymentType = 'full' | 'deposit' | 'cod'; // مدفوع بالكامل | عربون | آجل/عند الاستلام
export type PaymentMethod = 'cash' | 'bank_transfer' | 'instapay' | 'stc_pay' | 'wallet' | 'card';

export type ExpenseCategory = 'ads' | 'packaging' | 'shipping' | 'returns' | 'other';

export interface StoreSettings {
  id: number;
  storeName: string;
  phone: string;
  currency: CurrencyCode;
  brandColor: string;
  logoUri: string | null;
  storeLink: string;
  qrImageUri: string | null;
  qrLabel: string;
  returnPolicy: string;
  returnPolicyEnabled: boolean;
  defaultTemplate: InvoiceTemplateId;
  openingCash: number;
  trialStartedAt: string; // ISO string
  isProSubscribed: boolean;
  accountEmail: string | null;
  accountUserId: string | null;
  lastBackupAt: string | null;
  themeMode: ThemeMode;
  loyaltyEnabled: boolean;
  loyaltyEarnAmount: number;
  loyaltyRedeemPoints: number;
  loyaltyRedeemValue: number;
  loyaltyVoucherDays: number;
  vipMinOrders: number;
  dormantDays: number;
  createdAt: string;
  updatedAt: string;
}

export interface Product {
  id: number;
  name: string;
  type: CatalogItemType;
  sku: string | null;
  costPrice: number;
  salePrice: number;
  stockQty: number; // Always 0/ignored for service
  lowStockThreshold: number;
  customTypeLabel?: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface StockMovement {
  id: number;
  productId: number;
  productName?: string;
  movementType: StockMovementType;
  quantityDelta: number; // + for restock/return, - for sale
  unitCost: number;
  note: string | null;
  orderId: number | null;
  createdAt: string;
}

export interface Customer {
  id: number;
  name: string;
  phone: string;
  address: string | null;
  notes: string | null;
  returnCount: number;
  pointsBalance: number;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerVoucher {
  id: number;
  customerId: number;
  code: string;
  pointsUsed: number;
  discountAmount: number;
  expiresAt: string;
  usedAt: string | null;
  orderId: number | null;
  createdAt: string;
}

export interface CustomerWithMetrics extends Customer {
  orderCount: number;
  totalSpent: number;
  totalDue: number;
  lastOrderDate: string | null;
  daysSinceLastOrder: number | null;
  avgCycleDays: number | null;
}

export interface OrderItem {
  id: number;
  orderId: number;
  productId: number | null;
  itemName: string;
  itemType: CatalogItemType;
  quantity: number;
  unitPrice: number;
  unitCost: number;
}

export interface Order {
  id: number;
  orderNumber: string;
  customerId: number | null;
  customerName: string;
  customerPhone: string;
  status: OrderStatus;
  paymentType: PaymentType;
  paymentMethod: PaymentMethod;
  subtotal: number;
  discount: number;
  shippingFee: number;
  totalAmount: number;
  paidAmount: number;
  remainingAmount: number;
  totalCost: number;
  notes: string | null;
  quoteValidDays?: number | null;
  paymentDueDate?: string | null;
  refundPolicyText?: string | null;
  pointsEarned?: number;
  voucherId?: number | null;
  voucherDiscount?: number;
  isDeleted: boolean;
  createdAt: string;
  updatedAt: string;
  deliveredAt: string | null;
  items?: OrderItem[];
}

export interface Expense {
  id: number;
  category: ExpenseCategory;
  customCategory: string | null;
  amount: number;
  note: string | null;
  orderId: number | null;
  expenseDate: string; // ISO string
  createdAt: string;
}

export interface InventorySummary {
  totalProducts: number;
  totalServices: number;
  totalUnits: number;
  totalCostValue: number;
  totalRetailValue: number;
  expectedProfit: number;
  lowStockCount: number;
  lastMovement: StockMovement | null;
}

export interface PeriodProfitSummary {
  collectedSales: number;
  totalOrderValue: number;
  cogs: number;
  expenses: number;
  netProfit: number;
  marginPercent: number;
  ordersCount: number;
  deliveredCount: number;
  returnedCount: number;
  prevNetProfit: number | null;
  profitDelta: number | null;
  profitDeltaPercent: number | null;
  topProduct: {
    name: string;
    unitsSold: number;
    grossProfit: number;
    revenue: number;
  } | null;
  expensesByCategory: Record<ExpenseCategory, number>;
}

export interface MonthlyBreakdownRow {
  month: number; // 1..12
  year: number;
  collectedSales: number;
  cogs: number;
  expenses: number;
  netProfit: number;
  ordersCount: number;
}

export interface TotalCapitalSummary {
  netCash: number;
  inventoryCostValue: number;
  customerReceivables: number;
  totalCapital: number;
}
