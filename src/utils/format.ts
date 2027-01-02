import { CURRENCIES, type CurrencyCode } from '@/config/currencies';
import type { ExpenseCategory, OrderStatus, PaymentMethod, PaymentType } from '@/types/models';

export const ARABIC_MONTHS = [
  'يناير',
  'فبراير',
  'مارس',
  'أبريل',
  'مايو',
  'يونيو',
  'يوليو',
  'أغسطس',
  'سبتمبر',
  'أكتوبر',
  'نوفمبر',
  'ديسمبر',
] as const;

export const ENGLISH_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

export function getMonthNames(lang: 'ar' | 'en' = 'ar') {
  return lang === 'en' ? ENGLISH_MONTHS : ARABIC_MONTHS;
}

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  quote: 'عرض سعر',
  shipping: 'قيد الشحن',
  delivered: 'مُسلّم',
  returned: 'مرتجع',
};

export const ORDER_STATUS_LABELS_EN: Record<OrderStatus, string> = {
  quote: 'Quote',
  shipping: 'Shipping',
  delivered: 'Delivered',
  returned: 'Returned',
};

export function getOrderStatusLabel(status: OrderStatus, lang: 'ar' | 'en' = 'ar'): string {
  return lang === 'en' ? ORDER_STATUS_LABELS_EN[status] : ORDER_STATUS_LABELS[status];
}

export const PAYMENT_TYPE_LABELS: Record<PaymentType, string> = {
  full: 'مدفوع بالكامل',
  deposit: 'عربون جزئي',
  cod: 'آجل / عند الاستلام',
};

export const PAYMENT_TYPE_LABELS_EN: Record<PaymentType, string> = {
  full: 'Paid in Full',
  deposit: 'Partial Deposit',
  cod: 'Credit / COD',
};

export function getPaymentTypeLabel(type: PaymentType, lang: 'ar' | 'en' = 'ar'): string {
  return lang === 'en' ? PAYMENT_TYPE_LABELS_EN[type] : PAYMENT_TYPE_LABELS[type];
}

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: 'كاش',
  bank_transfer: 'تحويل بنكي',
  instapay: 'إنستاباي',
  stc_pay: 'STC Pay',
  wallet: 'فودافون كاش / محفظة',
  card: 'بطاقة',
};

export const PAYMENT_METHOD_LABELS_EN: Record<PaymentMethod, string> = {
  cash: 'Cash',
  bank_transfer: 'Bank Transfer',
  instapay: 'InstaPay',
  stc_pay: 'STC Pay',
  wallet: 'Wallet',
  card: 'Card',
};

export function getPaymentMethodLabel(method: PaymentMethod, lang: 'ar' | 'en' = 'ar'): string {
  return lang === 'en' ? PAYMENT_METHOD_LABELS_EN[method] : PAYMENT_METHOD_LABELS[method];
}

export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  ads: 'إعلانات',
  packaging: 'تغليف',
  shipping: 'شحن',
  returns: 'مرتجعات',
  other: 'أخرى',
};

export const EXPENSE_CATEGORY_LABELS_EN: Record<ExpenseCategory, string> = {
  ads: 'Ads',
  packaging: 'Packaging',
  shipping: 'Shipping',
  returns: 'Returns',
  other: 'Other',
};

export function getExpenseCategoryLabel(category: ExpenseCategory, lang: 'ar' | 'en' = 'ar'): string {
  return lang === 'en' ? EXPENSE_CATEGORY_LABELS_EN[category] : EXPENSE_CATEGORY_LABELS[category];
}

export function formatMoney(amount: number, currency: CurrencyCode): string {
  const cfg = CURRENCIES[currency] ?? CURRENCIES.EGP;
  const safe = Number.isFinite(amount) ? amount : 0;
  const hasFraction = Math.abs(safe % 1) > 0.001;
  return safe.toLocaleString('en-US', {
    minimumFractionDigits: hasFraction ? Math.min(cfg.decimals, 2) : 0,
    maximumFractionDigits: cfg.decimals,
  });
}

export function formatNumber(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return safe.toLocaleString('en-US', { maximumFractionDigits: 2 });
}

export function formatPercent(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return `${safe.toFixed(1)}%`;
}

export function formatShortDate(iso: string, lang: 'ar' | 'en' = 'ar'): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const day = d.getDate();
  const months = lang === 'en' ? ENGLISH_MONTHS : ARABIC_MONTHS;
  const month = months[d.getMonth()] ?? '';
  const year = d.getFullYear();
  return `${day} ${month} ${year}`;
}

export function formatDateTime(iso: string, lang: 'ar' | 'en' = 'ar'): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const day = d.getDate();
  const months = lang === 'en' ? ENGLISH_MONTHS : ARABIC_MONTHS;
  const month = months[d.getMonth()] ?? '';
  const hours = d.getHours();
  const mins = String(d.getMinutes()).padStart(2, '0');
  const period = lang === 'en' ? (hours >= 12 ? 'PM' : 'AM') : (hours >= 12 ? 'م' : 'ص');
  const h12 = hours % 12 === 0 ? 12 : hours % 12;
  return `${day} ${month} • ${h12}:${mins} ${period}`;
}

/**
 * Converts Arabic-Indic numerals (٠١٢٣٤٥٦٧٨٩) and commas to a clean JS number.
 */
export function parseAmount(input: string): number {
  if (!input) return 0;
  const normalized = input
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[٫،]/g, '.')
    .replace(/,/g, '')
    .trim();
  const parsed = Number.parseFloat(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function toYearMonthPrefix(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, '0')}`;
}
