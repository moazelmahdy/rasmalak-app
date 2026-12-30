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

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  quote: 'عرض سعر',
  shipping: 'مع الشحن',
  delivered: 'مُسلّم',
  returned: 'مرتجع',
};

export const PAYMENT_TYPE_LABELS: Record<PaymentType, string> = {
  full: 'مدفوع بالكامل',
  deposit: 'عربون جزئي',
  cod: 'آجل / عند الاستلام',
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: 'كاش',
  bank_transfer: 'تحويل بنكي',
  instapay: 'إنستاباي',
  stc_pay: 'STC Pay',
  wallet: 'فودافون كاش / محفظة',
  card: 'بطاقة',
};

export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  ads: 'إعلانات',
  packaging: 'تغليف',
  shipping: 'شحن',
  returns: 'مرتجعات',
  other: 'أخرى',
};

export function formatMoney(amount: number, currency: CurrencyCode): string {
  const cfg = CURRENCIES[currency] ?? CURRENCIES.EGP;
  const safe = Number.isFinite(amount) ? amount : 0;
  const hasFraction = Math.abs(safe % 1) > 0.001;
  const formatted = safe.toLocaleString('en-US', {
    minimumFractionDigits: hasFraction ? Math.min(cfg.decimals, 2) : 0,
    maximumFractionDigits: cfg.decimals,
  });
  return `${formatted} ${cfg.symbol}`;
}

export function formatNumber(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return safe.toLocaleString('en-US', { maximumFractionDigits: 2 });
}

export function formatPercent(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return `${safe.toFixed(1)}%`;
}

export function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const day = d.getDate();
  const month = ARABIC_MONTHS[d.getMonth()] ?? '';
  const year = d.getFullYear();
  return `${day} ${month} ${year}`;
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const day = d.getDate();
  const month = ARABIC_MONTHS[d.getMonth()] ?? '';
  const hours = d.getHours();
  const mins = String(d.getMinutes()).padStart(2, '0');
  const period = hours >= 12 ? 'م' : 'ص';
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
