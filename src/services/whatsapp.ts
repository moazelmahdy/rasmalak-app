import { Alert, Linking } from 'react-native';
import { CURRENCIES, type CurrencyCode } from '@/config/currencies';
import { formatMoney } from '@/utils/format';

/**
 * ينظّف رقم الهاتف ويحوّله لصيغة دولية مناسبة لرابط wa.me بناءً على عملة المتجر.
 */
export function normalizeWhatsAppPhone(rawPhone: string, currency: CurrencyCode): string {
  const digits = rawPhone
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[^\d]/g, '');

  if (!digits) return '';
  if (digits.startsWith('00')) return digits.slice(2);

  const countryCode = CURRENCIES[currency]?.countryCode ?? '20';
  if (digits.startsWith(countryCode)) return digits;
  if (digits.startsWith('0')) return `${countryCode}${digits.slice(1)}`;
  return `${countryCode}${digits}`;
}

export function buildBalanceReminderMessage(params: {
  customerName: string;
  storeName: string;
  orderNumber: string;
  remainingAmount: number;
  currency: CurrencyCode;
}): string {
  const amountText = formatMoney(params.remainingAmount, params.currency);
  const storePart = params.storeName.trim() ? ` من ${params.storeName.trim()}` : '';
  return [
    `أهلاً ${params.customerName}،`,
    `تذكير بسيط بخصوص طلبك رقم #${params.orderNumber}${storePart}.`,
    `المبلغ المتبقي: ${amountText}.`,
    `شكراً لتعاملك معانا!`,
  ].join('\n');
}

export async function openWhatsAppMessage(params: {
  phone: string;
  message: string;
  currency: CurrencyCode;
}): Promise<boolean> {
  const normalized = normalizeWhatsAppPhone(params.phone, params.currency);
  if (!normalized) {
    Alert.alert('رقم غير صالح', 'تأكد من وجود رقم تليفون صحيح للعميل.');
    return false;
  }

  const encoded = encodeURIComponent(params.message);
  const url = `https://wa.me/${normalized}?text=${encoded}`;

  try {
    const canOpen = await Linking.canOpenURL(url);
    if (!canOpen) {
      Alert.alert('واتساب غير متاح', 'تأكد من تثبيت تطبيق واتساب على الجهاز.');
      return false;
    }
    await Linking.openURL(url);
    return true;
  } catch {
    Alert.alert('تعذر فتح واتساب', 'حصل خطأ أثناء محاولة فتح تطبيق واتساب.');
    return false;
  }
}
