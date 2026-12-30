import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { captureRef } from 'react-native-view-shot';
import type { ComponentRef, RefObject } from 'react';
import type { View } from 'react-native';
import { LEGAL_RECEIPT_NOTICE, type InvoiceTemplateId } from '@/config/plans';
import type { Order, StoreSettings } from '@/types/models';
import {
  formatMoney,
  formatShortDate,
  ORDER_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_TYPE_LABELS,
} from '@/utils/format';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildReceiptHtml(params: {
  order: Order;
  settings: StoreSettings;
  template: InvoiceTemplateId;
  showWatermark: boolean;
}): string {
  const { order, settings, template, showWatermark } = params;
  const currency = settings.currency;
  const brand = settings.brandColor || '#0F766E';
  const title = order.status === 'quote' ? 'عرض سعر تجاري' : 'إيصال طلب تجاري';

  const itemsRows = (order.items ?? [])
    .map(
      (item, index) => `
      <tr>
        <td>${index + 1}</td>
        <td>${escapeHtml(item.itemName)}</td>
        <td>${item.quantity}</td>
        <td>${escapeHtml(formatMoney(item.unitPrice, currency))}</td>
        <td><strong>${escapeHtml(formatMoney(item.unitPrice * item.quantity, currency))}</strong></td>
      </tr>
    `
    )
    .join('');

  const headerBg = template === 'boutique' ? '#1E293B' : template === 'corporate' ? brand : '#F0FDFA';
  const headerColor = template === 'whatsapp_card' ? '#0F172A' : '#FFFFFF';

  return `
<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <style>
    * { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Tahoma, Arial, sans-serif; }
    body { margin: 0; padding: 24px; background: #ffffff; color: #0F172A; direction: rtl; }
    .card { border: 1px solid #E2E8F0; border-radius: 16px; overflow: hidden; max-width: 720px; margin: 0 auto; }
    .header { background: ${headerBg}; color: ${headerColor}; padding: 22px 24px; display: flex; justify-content: space-between; align-items: center; }
    .store-name { font-size: 22px; font-weight: 800; margin: 0 0 4px 0; }
    .doc-title { font-size: 13px; opacity: 0.9; margin: 0; }
    .badge { display: inline-block; padding: 6px 12px; border-radius: 999px; background: rgba(255,255,255,0.18); font-weight: 700; font-size: 12px; border: 1px solid rgba(255,255,255,0.3); }
    .body { padding: 20px 24px; }
    .meta { display: flex; justify-content: space-between; gap: 16px; background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 12px; padding: 14px; margin-bottom: 18px; font-size: 13px; }
    .meta-col p { margin: 4px 0; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 18px; font-size: 13px; }
    th { background: #F1F5F9; color: #334155; padding: 10px 8px; text-align: right; border-bottom: 2px solid #E2E8F0; }
    td { padding: 10px 8px; border-bottom: 1px solid #E2E8F0; text-align: right; }
    .totals { width: 100%; max-width: 320px; margin-right: auto; background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 12px; padding: 12px 16px; font-size: 13px; }
    .row { display: flex; justify-content: space-between; padding: 5px 0; }
    .row.grand { border-top: 1px solid #CBD5E1; margin-top: 6px; padding-top: 10px; font-size: 16px; font-weight: 800; color: ${brand}; }
    .row.due { color: #B91C1C; font-weight: 700; }
    .policy { margin-top: 18px; padding: 12px; background: #FFFBEB; border: 1px solid #FDE68A; border-radius: 10px; font-size: 12px; color: #92400E; }
    .legal { margin-top: 14px; text-align: center; font-size: 11px; color: #64748B; }
    .watermark { margin-top: 10px; text-align: center; font-size: 12px; font-weight: 700; color: #94A3B8; }
  </style>
</head>
<body>
  <div class="card">
    <div class="header">
      <div>
        <p class="store-name">${escapeHtml(settings.storeName)}</p>
        <p class="doc-title">${title} • #${escapeHtml(order.orderNumber)}</p>
      </div>
      <div class="badge">${escapeHtml(ORDER_STATUS_LABELS[order.status])}</div>
    </div>
    <div class="body">
      <div class="meta">
        <div class="meta-col">
          <p><strong>العميل:</strong> ${escapeHtml(order.customerName)}</p>
          <p><strong>الهاتف:</strong> ${escapeHtml(order.customerPhone || '—')}</p>
        </div>
        <div class="meta-col">
          <p><strong>التاريخ:</strong> ${escapeHtml(formatShortDate(order.createdAt))}</p>
          <p><strong>الدفع:</strong> ${escapeHtml(PAYMENT_TYPE_LABELS[order.paymentType])} (${escapeHtml(PAYMENT_METHOD_LABELS[order.paymentMethod])})</p>
        </div>
      </div>

      <table>
        <thead>
          <tr>
            <th>#</th>
            <th>الصنف</th>
            <th>الكمية</th>
            <th>السعر</th>
            <th>الإجمالي</th>
          </tr>
        </thead>
        <tbody>
          ${itemsRows}
        </tbody>
      </table>

      <div class="totals">
        <div class="row"><span>المجموع الفرعي</span><span>${escapeHtml(formatMoney(order.subtotal, currency))}</span></div>
        ${order.discount > 0 ? `<div class="row"><span>الخصم</span><span>- ${escapeHtml(formatMoney(order.discount, currency))}</span></div>` : ''}
        ${order.shippingFee > 0 ? `<div class="row"><span>الشحن</span><span>${escapeHtml(formatMoney(order.shippingFee, currency))}</span></div>` : ''}
        <div class="row grand"><span>الإجمالي</span><span>${escapeHtml(formatMoney(order.totalAmount, currency))}</span></div>
        <div class="row"><span>المدفوع / العربون</span><span>${escapeHtml(formatMoney(order.paidAmount, currency))}</span></div>
        <div class="row due"><span>المتبقي</span><span>${escapeHtml(formatMoney(order.remainingAmount, currency))}</span></div>
      </div>

      ${settings.returnPolicy ? `<div class="policy"><strong>سياسة الاستبدال والاسترجاع:</strong> ${escapeHtml(settings.returnPolicy)}</div>` : ''}
      <div class="legal">${escapeHtml(LEGAL_RECEIPT_NOTICE)}</div>
      ${showWatermark ? '<div class="watermark">تم الإنشاء بواسطة تطبيق راس مالك (RasMalak)</div>' : ''}
    </div>
  </div>
</body>
</html>
  `.trim();
}

export async function exportReceiptAsPdf(params: {
  order: Order;
  settings: StoreSettings;
  template: InvoiceTemplateId;
  showWatermark: boolean;
}): Promise<string> {
  const html = buildReceiptHtml(params);
  const { uri } = await Print.printToFileAsync({ html });
  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(uri, {
      mimeType: 'application/pdf',
      dialogTitle: `مشاركة إيصال #${params.order.orderNumber}`,
      UTI: 'com.adobe.pdf',
    });
  }
  return uri;
}

export async function shareReceiptViewAsPng(
  viewRef: RefObject<ComponentRef<typeof View> | null>,
  orderNumber: string
): Promise<string | null> {
  if (!viewRef.current) return null;
  const uri = await captureRef(viewRef, {
    format: 'png',
    quality: 1,
    result: 'tmpfile',
  });
  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(uri, {
      mimeType: 'image/png',
      dialogTitle: `إرسال إيصال #${orderNumber} على واتساب`,
      UTI: 'public.png',
    });
  }
  return uri;
}
