import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { captureRef } from 'react-native-view-shot';
import type { ComponentRef, RefObject } from 'react';
import type { View } from 'react-native';
import { buildQrSvgString, resolveStoreQrValue } from '@/components/StoreQrCode';
import { LEGAL_RECEIPT_NOTICE, type InvoiceTemplateId } from '@/config/plans';
import type { Order, Product, StoreSettings } from '@/types/models';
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
  allowCustomBranding?: boolean;
}): string {
  const { order, settings, template, showWatermark, allowCustomBranding = true } = params;
  const currency = settings.currency;
  const brand = allowCustomBranding && settings.brandColor ? settings.brandColor : '#0F766E';
  const showLogo = allowCustomBranding && Boolean(settings.logoUri);
  const title = order.status === 'quote' ? 'عرض سعر تجاري' : 'إيصال طلب تجاري';
  const qrValue = resolveStoreQrValue(settings);
  const qrContent = settings.qrImageUri
    ? `<img src="${escapeHtml(settings.qrImageUri)}" alt="QR" style="width:78px;height:78px;object-fit:contain;border-radius:6px;display:block;" />`
    : qrValue
      ? buildQrSvgString(qrValue, 78)
      : '';
  const qrCaption = settings.qrLabel?.trim() || 'امسح للتواصل مع المتجر';

  const itemsRows = (order.items ?? [])
    .map(
      (item, index) => `
      <tr>
        <td>${index + 1}</td>
        <td><strong>${escapeHtml(item.itemName)}</strong></td>
        <td style="text-align:center;">${item.quantity}</td>
        <td>${escapeHtml(formatMoney(item.unitPrice, currency))}</td>
        <td style="text-align:left;"><strong>${escapeHtml(formatMoney(item.unitPrice * item.quantity, currency))}</strong></td>
      </tr>
    `
    )
    .join('');

  const isExecutive = true;
  const logoHtml = showLogo && settings.logoUri
    ? `<img src="${escapeHtml(settings.logoUri)}" alt="logo" style="width:42px;height:42px;border-radius:999px;object-fit:cover;border:1.5px solid #C9A96E;" />`
    : `<div style="width:40px;height:40px;border-radius:999px;background:rgba(201,169,110,0.16);border:1.5px solid #C9A96E;color:#E3C78A;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:17px;">${escapeHtml((settings.storeName || 'ر').trim().charAt(0))}</div>`;

  const statusMeta =
    order.status === 'returned'
      ? { label: 'مرتجع', bg: '#FEF2F2', color: '#B91C1C' }
      : order.status === 'quote'
        ? { label: 'عرض سعر', bg: '#F5F3FF', color: '#7C3AED' }
        : order.remainingAmount <= 0
          ? { label: 'مدفوع بالكامل', bg: '#DCFCE7', color: '#15803D' }
          : order.paidAmount > 0
            ? { label: 'مدفوع جزئياً', bg: '#FEF3C7', color: '#B45309' }
            : { label: 'آجل', bg: '#FEF3C7', color: '#B45309' };

  const headerHtml = isExecutive
    ? `
      <div style="background:#0E4439;color:#FFFFFF;padding:22px 26px;text-align:center;">
        <div style="display:flex;align-items:center;justify-content:center;gap:10px;">
          ${logoHtml}
          <p style="font-size:21px;font-weight:900;margin:0;color:#E3C78A;">${escapeHtml(settings.storeName)}</p>
        </div>
        <p style="font-size:13px;font-weight:700;color:#FFFFFF;margin:8px 0 6px 0;">${order.status === 'quote' ? 'عرض سعر' : 'إيصال طلب'}</p>
        <div style="display:inline-block;padding:3px 14px;border-radius:999px;background:rgba(255,255,255,0.12);border:1px solid rgba(227,199,138,0.28);font-size:11px;font-weight:800;color:#E2E8F0;direction:ltr;">#${escapeHtml(order.orderNumber)}</div>
        <div style="margin-top:8px;">
          <span style="display:inline-block;padding:3px 12px;border-radius:999px;background:${statusMeta.bg};color:${statusMeta.color};font-weight:800;font-size:10px;">✓ ${escapeHtml(statusMeta.label)}</span>
        </div>
      </div>
      <div style="position:relative;height:18px;display:flex;align-items:center;">
        <div style="position:absolute;right:-9px;width:18px;height:18px;border-radius:999px;background:#EEF2F6;border:1px solid #E5DDD0;"></div>
        <div style="flex:1;margin:0 18px;border-top:1.5px dashed #D6CCB8;"></div>
        <div style="position:absolute;left:-9px;width:18px;height:18px;border-radius:999px;background:#EEF2F6;border:1px solid #E5DDD0;"></div>
      </div>
    `
    : `
      <div style="border-top:7px solid ${brand};padding:22px 26px 18px;display:flex;justify-content:space-between;align-items:center;">
        <div style="display:flex;align-items:center;gap:12px;">
          ${logoHtml}
          <div>
            <p style="font-size:21px;font-weight:900;margin:0;color:#0F172A;">${escapeHtml(settings.storeName)}</p>
            <p style="font-size:12px;color:#64748B;margin:3px 0 0 0;font-weight:600;">${title}</p>
          </div>
        </div>
        <div style="text-align:left;">
          <p style="font-size:14px;font-weight:800;margin:0;color:#475569;direction:ltr;">#${escapeHtml(order.orderNumber)}</p>
          <span style="display:inline-block;margin-top:6px;padding:4px 12px;border-radius:999px;background:${statusMeta.bg};color:${statusMeta.color};font-weight:800;font-size:11px;">${escapeHtml(statusMeta.label)}</span>
        </div>
      </div>
      <div style="position:relative;height:18px;display:flex;align-items:center;">
        <div style="position:absolute;right:-9px;width:18px;height:18px;border-radius:999px;background:#EEF2F6;border:1px solid #E2E8F0;"></div>
        <div style="flex:1;margin:0 18px;border-top:1.5px dashed #CBD5E1;"></div>
        <div style="position:absolute;left:-9px;width:18px;height:18px;border-radius:999px;background:#EEF2F6;border:1px solid #E2E8F0;"></div>
      </div>
    `;

  const thBg = isExecutive ? '#F6F2EA' : 'transparent';
  const metaBg = isExecutive ? '#FBF9F5' : '#F8FAFC';
  const metaBorder = isExecutive ? '#E8DFCE' : '#E2E8F0';
  const iconCol = isExecutive ? '#8C7344' : brand;

  return `
<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <style>
    * { box-sizing: border-box; font-family: 'IBM Plex Sans Arabic', -apple-system, BlinkMacSystemFont, 'Segoe UI', Tahoma, Arial, sans-serif; }
    body { margin: 0; padding: 24px; background: #EEF2F6; color: #0F172A; direction: rtl; }
    .card { background: #FFFFFF; border: 1px solid ${isExecutive ? '#E5DDD0' : '#E2E8F0'}; border-radius: 22px; overflow: hidden; max-width: 680px; margin: 0 auto; box-shadow: 0 12px 32px rgba(15,23,42,0.06); }
    .body { padding: 12px 26px 24px; }
    .meta { display: grid; grid-template-columns: 1fr 1fr; gap: 10px 18px; background: ${metaBg}; border: 1px solid ${metaBorder}; border-radius: 12px; padding: 13px 16px; margin-bottom: 18px; font-size: 13px; }
    .meta-item { display: flex; align-items: center; gap: 6px; color: #334155; }
    .meta-icon { width: 14px; height: 14px; flex-shrink: 0; color: ${iconCol}; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 14px; font-size: 13px; }
    th { background: ${thBg}; color: #475569; padding: 10px 8px; text-align: right; font-size: 12px; font-weight: 800; border-bottom: ${isExecutive ? '1px solid #E8DFCE' : '1px dashed #CBD5E1'}; }
    td { padding: 11px 8px; border-bottom: ${isExecutive ? '1px solid #F1ECE2' : '1px dashed #E2E8F0'}; text-align: right; }
    .notch-sep { position: relative; height: 18px; display: flex; align-items: center; margin: 6px -26px 10px; }
    .notch-sep .hole { position: absolute; width: 18px; height: 18px; border-radius: 999px; background: #EEF2F6; border: 1px solid #E5DDD0; }
    .notch-sep .line { flex: 1; margin: 0 18px; border-top: 1.5px dashed #D6CCB8; }
    .summary-grid { display: flex; justify-content: space-between; align-items: flex-end; gap: 18px; margin-top: 8px; }
    .qr-box { text-align: center; padding: 8px; border: 1px solid #E2E8F0; border-radius: 12px; background: #FFFFFF; }
    .qr-cap { font-size: 10px; color: #475569; margin: 5px 0 0 0; font-weight: 700; }
    .totals { flex: 1; max-width: 340px; }
    .row { display: flex; justify-content: space-between; padding: 5px 6px; font-size: 13px; color: #334155; }
    .row.grand { margin: 8px 0; padding: 11px 14px; border-radius: 12px; font-size: 17px; font-weight: 900; background: #E6F7F5; color: ${brand}; }
    .row.due { color: #B91C1C; font-weight: 800; }
    .lux-total { background: #0E4439; border-radius: 14px; padding: 14px 18px; color: #FFFFFF; margin: 10px 0 14px; }
    .lux-total-top { display: flex; justify-content: space-between; align-items: center; font-size: 19px; font-weight: 900; }
    .lux-total-sub { border-top: 1px solid rgba(255,255,255,0.16); margin-top: 8px; padding-top: 8px; display: flex; justify-content: space-between; font-size: 12px; font-weight: 700; }
    .policy { margin-top: 14px; padding: 11px 14px; background: ${isExecutive ? '#FBF9F5' : '#FFFBEB'}; border: 1px solid ${isExecutive ? '#E8DFCE' : '#FDE68A'}; border-radius: 10px; font-size: 12px; color: ${isExecutive ? '#57534E' : '#92400E'}; }
    .thanks { margin-top: 14px; text-align: center; font-size: 12px; font-weight: 800; color: #0F172A; }
    .legal { margin-top: 8px; text-align: center; font-size: 11px; color: #64748B; }
    .lux-foot { display: flex; justify-content: space-between; align-items: center; margin-top: 14px; padding-top: 8px; }
    .watermark { margin-top: 8px; text-align: center; font-size: 11px; font-weight: 800; color: #94A3B8; }
  </style>
</head>
<body>
  <div class="card">
    ${headerHtml}
    <div class="body">
      <div class="meta">
        <div class="meta-item">
          <svg class="meta-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
          <span><strong>العميل:</strong> ${escapeHtml(order.customerName)}</span>
        </div>
        <div class="meta-item">
          <svg class="meta-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="5" y="2" width="14" height="20" rx="2" ry="2"/><line x1="12" y1="18" x2="12.01" y2="18"/></svg>
          <span><strong>رقم الجوال:</strong> <span dir="ltr">${escapeHtml(order.customerPhone || '—')}</span></span>
        </div>
        <div class="meta-item">
          <svg class="meta-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
          <span><strong>التاريخ:</strong> ${escapeHtml(formatShortDate(order.createdAt))}</span>
        </div>
        <div class="meta-item">
          <svg class="meta-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="1" y="4" width="22" height="16" rx="2" ry="2"/><line x1="1" y1="10" x2="23" y2="10"/></svg>
          <span><strong>الدفع:</strong> ${escapeHtml(PAYMENT_METHOD_LABELS[order.paymentMethod])}</span>
        </div>
        ${order.status === 'quote' && order.quoteValidDays && order.quoteValidDays > 0
          ? `<div style="grid-column:1 / -1;color:#7C3AED;font-weight:700;font-size:12px;"><strong>العرض ساري إلى:</strong> ${escapeHtml(formatShortDate(new Date(new Date(order.createdAt).getTime() + order.quoteValidDays * 86400000).toISOString()))} (${order.quoteValidDays} أيام)</div>`
          : ''}
      </div>

      <table>
        <thead>
          <tr>
            <th>#</th>
            <th>الصنف</th>
            <th style="text-align:center;">الكمية</th>
            <th>السعر</th>
            <th style="text-align:left;">الإجمالي</th>
          </tr>
        </thead>
        <tbody>
          ${itemsRows}
        </tbody>
      </table>

      ${isExecutive ? `
        <div class="notch-sep">
          <div class="hole" style="right:-9px;"></div>
          <div class="line"></div>
          <div class="hole" style="left:-9px;"></div>
        </div>
        <div class="row"><span>المجموع الفرعي</span><strong>${escapeHtml(formatMoney(order.subtotal, currency))}</strong></div>
        ${order.discount > 0 ? `<div class="row"><span>الخصم</span><strong>- ${escapeHtml(formatMoney(order.discount, currency))}</strong></div>` : ''}
        ${order.shippingFee > 0 ? `<div class="row"><span>الشحن والتوصيل</span><strong>${escapeHtml(formatMoney(order.shippingFee, currency))}</strong></div>` : ''}
        <div class="lux-total">
          <div class="lux-total-top">
            <span>الإجمالي:</span>
            <span>${escapeHtml(formatMoney(order.totalAmount, currency))}</span>
          </div>
          <div class="lux-total-sub">
            <span style="color:#D1FAE5;">المدفوع: ${escapeHtml(formatMoney(order.paidAmount, currency))}</span>
            <span style="color:${order.remainingAmount > 0 ? '#FDE68A' : '#E2E8F0'};">المتبقي: ${escapeHtml(formatMoney(order.remainingAmount, currency))}</span>
          </div>
        </div>
        ${order.refundPolicyText || (settings.returnPolicyEnabled && settings.returnPolicy) ? `<div class="policy"><strong>سياسة الاستبدال والاسترجاع:</strong> ${escapeHtml(order.refundPolicyText || settings.returnPolicy)}</div>` : ''}
        <div class="legal">${escapeHtml(LEGAL_RECEIPT_NOTICE)}</div>
        <div class="lux-foot">
          ${qrContent ? `<div style="display:flex;align-items:center;gap:10px;">
            <div class="qr-box" style="padding:5px;">${qrContent}</div>
            <span style="font-size:11px;font-weight:700;color:#64748B;max-width:110px;">${escapeHtml(qrCaption)}</span>
          </div>` : '<div></div>'}
          <div style="font-size:14px;font-weight:900;color:#0E4439;">شكراً لثقتكم بنا ✨</div>
        </div>
      ` : `
        <div class="summary-grid">
          ${qrContent ? `<div class="qr-box">
            ${qrContent}
            <p class="qr-cap">${escapeHtml(qrCaption)}</p>
          </div>` : ''}

          <div class="totals">
            <div class="row"><span>المجموع الفرعي</span><span>${escapeHtml(formatMoney(order.subtotal, currency))}</span></div>
            ${order.discount > 0 ? `<div class="row"><span>الخصم</span><span>- ${escapeHtml(formatMoney(order.discount, currency))}</span></div>` : ''}
            ${order.shippingFee > 0 ? `<div class="row"><span>الشحن</span><span>${escapeHtml(formatMoney(order.shippingFee, currency))}</span></div>` : ''}
            <div class="row grand"><span>الإجمالي</span><span>${escapeHtml(formatMoney(order.totalAmount, currency))}</span></div>
            <div class="row"><span>المدفوع</span><span style="color:#15803D;font-weight:700;">${escapeHtml(formatMoney(order.paidAmount, currency))}</span></div>
            <div class="row due"><span>المتبقي</span><span>${escapeHtml(formatMoney(order.remainingAmount, currency))}</span></div>
          </div>
        </div>

        ${order.refundPolicyText || (settings.returnPolicyEnabled && settings.returnPolicy) ? `<div class="policy"><strong>سياسة الاستبدال والاسترجاع:</strong> ${escapeHtml(order.refundPolicyText || settings.returnPolicy)}</div>` : ''}
        <div class="thanks">شكراً لتسوقكم معنا! • ${escapeHtml(settings.storeName)}</div>
        <div class="legal">${escapeHtml(LEGAL_RECEIPT_NOTICE)}</div>
      `}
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
  allowCustomBranding?: boolean;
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

export async function exportExpensesReportAsPdf(params: {
  expenses: Array<{
    id: number;
    category: string;
    customCategory?: string | null;
    amount: number;
    note?: string | null;
    expenseDate: string;
  }>;
  periodLabel: string;
  settings: StoreSettings;
  categoryLabels: Record<string, string>;
}): Promise<string> {
  const { expenses, periodLabel, settings, categoryLabels } = params;
  const currency = settings.currency;
  const total = expenses.reduce((sum, e) => sum + e.amount, 0);
  const rows = expenses
    .map((exp, idx) => {
      const cat = exp.customCategory || categoryLabels[exp.category] || exp.category;
      const dateStr = formatShortDate(exp.expenseDate);
      return `
        <tr>
          <td>${idx + 1}</td>
          <td><strong>${escapeHtml(cat)}</strong>${exp.note ? `<div style="color:#64748B;font-size:11px;">${escapeHtml(exp.note)}</div>` : ''}</td>
          <td>${escapeHtml(dateStr)}</td>
          <td style="text-align:left;color:#B91C1C;font-weight:700;">- ${escapeHtml(formatMoney(exp.amount, currency))}</td>
        </tr>`;
    })
    .join('');

  const html = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8" />
  <style>
    body { font-family: 'IBM Plex Sans Arabic', 'Arial', sans-serif; color: #0F172A; margin: 0; padding: 24px; background: #fff; }
    .box { max-width: 720px; margin: 0 auto; border: 1.5px solid #CBD5E1; border-radius: 14px; overflow: hidden; }
    .head { background: #0F172A; color: #fff; padding: 18px 22px; display: flex; justify-content: space-between; align-items: center; }
    .head h1 { margin: 0; font-size: 18px; }
    .head p { margin: 4px 0 0; font-size: 12px; color: #CBD5E1; }
    table { width: 100%; border-collapse: collapse; }
    th { background: #F1F5F9; padding: 10px 14px; font-size: 12px; color: #475569; text-align: right; border-bottom: 1px solid #CBD5E1; }
    td { padding: 10px 14px; font-size: 13px; border-bottom: 1px solid #E2E8F0; }
    .foot { padding: 14px 22px; background: #FEF2F2; display: flex; justify-content: space-between; align-items: center; font-weight: 800; font-size: 15px; color: #B91C1C; }
  </style>
</head>
<body>
  <div class="box">
    <div class="head">
      <div>
        <h1>كشف مصاريف الفترة — ${escapeHtml(periodLabel)}</h1>
        <p>${escapeHtml(settings.storeName)} • ${expenses.length} مصروف</p>
      </div>
      <div style="font-size:12px;color:#CBD5E1;">راس مالك</div>
    </div>
    <table>
      <thead>
        <tr>
          <th style="width:40px;">#</th>
          <th>البند والوصف</th>
          <th>التاريخ</th>
          <th style="text-align:left;">المبلغ</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
    <div class="foot">
      <span>إجمالي مصاريف الفترة</span>
      <span>${escapeHtml(formatMoney(total, currency))}</span>
    </div>
  </div>
</body>
</html>`.trim();

  const { uri } = await Print.printToFileAsync({ html });
  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(uri, {
      mimeType: 'application/pdf',
      dialogTitle: `مصاريف ${periodLabel}`,
      UTI: 'com.adobe.pdf',
    });
  }
  return uri;
}

export async function exportYearlyComparisonAsPdf(params: {
  year: number;
  rows: Array<{
    month: number;
    ordersCount: number;
    collectedSales: number;
    expenses: number;
    netProfit: number;
  }>;
  settings: StoreSettings;
  monthNames: readonly string[];
  sortLabel?: string;
}): Promise<string> {
  const { year, rows, settings, monthNames, sortLabel = 'ترتيب الشهور' } = params;
  const currency = settings.currency;
  const totalOrders = rows.reduce((s, r) => s + r.ordersCount, 0);
  const totalSales = rows.reduce((s, r) => s + r.collectedSales, 0);
  const totalExpenses = rows.reduce((s, r) => s + r.expenses, 0);
  const totalProfit = rows.reduce((s, r) => s + r.netProfit, 0);

  const bySalesDesc = [...rows].sort((a, b) => b.collectedSales - a.collectedSales || b.ordersCount - a.ordersCount);
  const bySalesAsc = [...rows].sort((a, b) => a.collectedSales - b.collectedSales || a.ordersCount - b.ordersCount);
  const byProfitDesc = [...rows].sort((a, b) => b.netProfit - a.netProfit);
  const byProfitAsc = [...rows].sort((a, b) => a.netProfit - b.netProfit);

  const topSales = bySalesDesc[0];
  const lowSales = bySalesAsc[0];
  const topProfit = byProfitDesc[0];
  const lowProfit = byProfitAsc[0];

  const tableRows = rows
    .map((r) => `
      <tr>
        <td style="text-align:center;"><strong>${escapeHtml(monthNames[r.month - 1] ?? String(r.month))}</strong></td>
        <td style="text-align:center;">${r.ordersCount}</td>
        <td style="text-align:center;">${escapeHtml(formatMoney(r.collectedSales, currency))}</td>
        <td style="text-align:center;color:#B91C1C;">${escapeHtml(formatMoney(r.expenses, currency))}</td>
        <td style="text-align:center;font-weight:800;color:${r.netProfit >= 0 ? '#15803D' : '#B91C1C'};">${escapeHtml(formatMoney(r.netProfit, currency))}</td>
      </tr>`)
    .join('');

  const html = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8" />
  <style>
    body { font-family: 'IBM Plex Sans Arabic', 'Arial', sans-serif; color: #0F172A; margin: 0; padding: 24px; background: #fff; }
    .box { max-width: 720px; margin: 0 auto; border: 1.5px solid #CBD5E1; border-radius: 14px; overflow: hidden; }
    .head { background: #0E4439; color: #fff; padding: 18px 22px; display: flex; justify-content: space-between; align-items: center; }
    .head h1 { margin: 0; font-size: 18px; }
    .head p { margin: 4px 0 0; font-size: 12px; color: #D1FAE5; }
    .insights { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; padding: 14px 18px; background: #F8FAFC; border-bottom: 1px solid #E2E8F0; }
    .insight { background: #fff; border: 1px solid #E2E8F0; border-radius: 10px; padding: 10px 12px; font-size: 12px; text-align: center; }
    .insight span { color: #64748B; display: block; font-size: 11px; margin-bottom: 3px; }
    table { width: 100%; border-collapse: collapse; }
    th { background: #F1F5F9; padding: 10px 12px; font-size: 12px; color: #475569; text-align: center; border-bottom: 1px solid #CBD5E1; }
    td { padding: 9px 12px; font-size: 13px; border-bottom: 1px solid #E2E8F0; text-align: center; }
    .total-row td { background: #F0FDF4; font-weight: 900; border-top: 2px solid #86EFAC; border-bottom: none; text-align: center; }
  </style>
</head>
<body>
  <div class="box">
    <div class="head">
      <div>
        <h1>تقرير السنة كاملة — ${year}</h1>
        <p>${escapeHtml(settings.storeName)} • الترتيب: ${escapeHtml(sortLabel)}</p>
      </div>
      <div style="font-size:12px;color:#D1FAE5;">راس مالك</div>
    </div>
    ${rows.length > 0 ? `
    <div class="insights">
      <div class="insight"><span>🏆 أكثر شهر مبيعاً</span><strong>${escapeHtml(monthNames[topSales.month - 1] ?? '')}</strong> (${escapeHtml(formatMoney(topSales.collectedSales, currency))})</div>
      <div class="insight"><span>📉 أقل شهر مبيعاً</span><strong>${escapeHtml(monthNames[lowSales.month - 1] ?? '')}</strong> (${escapeHtml(formatMoney(lowSales.collectedSales, currency))})</div>
      <div class="insight"><span>📈 أعلى شهر ربحاً</span><strong>${escapeHtml(monthNames[topProfit.month - 1] ?? '')}</strong> (${escapeHtml(formatMoney(topProfit.netProfit, currency))})</div>
      <div class="insight"><span>⚠️ أقل شهر ربحاً</span><strong>${escapeHtml(monthNames[lowProfit.month - 1] ?? '')}</strong> (${escapeHtml(formatMoney(lowProfit.netProfit, currency))})</div>
    </div>` : ''}
    <table>
      <thead>
        <tr>
          <th style="text-align:center;">الشهر</th>
          <th style="text-align:center;">الطلبات</th>
          <th style="text-align:center;">المبيعات المحصلة</th>
          <th style="text-align:center;">المصاريف</th>
          <th style="text-align:center;">صافي الربح</th>
        </tr>
      </thead>
      <tbody>
        ${tableRows}
        <tr class="total-row">
          <td style="text-align:center;">المجموع</td>
          <td style="text-align:center;">${totalOrders}</td>
          <td style="text-align:center;">${escapeHtml(formatMoney(totalSales, currency))}</td>
          <td style="text-align:center;color:#B91C1C;">${escapeHtml(formatMoney(totalExpenses, currency))}</td>
          <td style="text-align:center;color:${totalProfit >= 0 ? '#15803D' : '#B91C1C'};">${escapeHtml(formatMoney(totalProfit, currency))}</td>
        </tr>
      </tbody>
    </table>
  </div>
</body>
</html>`.trim();

  const { uri } = await Print.printToFileAsync({ html });
  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(uri, {
      mimeType: 'application/pdf',
      dialogTitle: `تقرير السنة ${year}`,
      UTI: 'com.adobe.pdf',
    });
  }
  return uri;
}

export async function exportProductPerformanceAsPdf(params: {
  rows: Array<{
    name: string;
    unitsSold: number;
    grossProfit: number;
    revenue: number;
    marginPercent: number;
  }>;
  periodLabel: string;
  sortLabel: string;
  settings: StoreSettings;
}): Promise<string> {
  const { rows, periodLabel, sortLabel, settings } = params;
  const currency = settings.currency;
  const totalUnits = rows.reduce((s, r) => s + r.unitsSold, 0);
  const totalRevenue = rows.reduce((s, r) => s + r.revenue, 0);
  const totalProfit = rows.reduce((s, r) => s + r.grossProfit, 0);
  const totalMargin = totalRevenue > 0 ? (totalProfit / totalRevenue) * 100 : 0;

  const byUnitsDesc = [...rows].sort((a, b) => b.unitsSold - a.unitsSold || b.revenue - a.revenue);
  const byUnitsAsc = [...rows].sort((a, b) => a.unitsSold - b.unitsSold || a.revenue - b.revenue);
  const byMarginDesc = [...rows].sort((a, b) => b.marginPercent - a.marginPercent || b.grossProfit - a.grossProfit);
  const byMarginAsc = [...rows].sort((a, b) => a.marginPercent - b.marginPercent || a.grossProfit - b.grossProfit);

  const mostSold = byUnitsDesc[0];
  const leastSold = byUnitsAsc[0];
  const bestMargin = byMarginDesc[0];
  const worstMargin = byMarginAsc[0];

  const tableRows = rows
    .map((r, idx) => `
      <tr>
        <td>${idx + 1}</td>
        <td><strong>${escapeHtml(r.name)}</strong></td>
        <td style="text-align:center;">${r.unitsSold}</td>
        <td>${escapeHtml(formatMoney(r.revenue, currency))}</td>
        <td style="color:${r.grossProfit >= 0 ? '#15803D' : '#B91C1C'};font-weight:700;">${escapeHtml(formatMoney(r.grossProfit, currency))}</td>
        <td style="text-align:left;font-weight:800;">${r.marginPercent.toFixed(1)}%</td>
      </tr>`)
    .join('');

  const html = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8" />
  <style>
    body { font-family: 'IBM Plex Sans Arabic', 'Arial', sans-serif; color: #0F172A; margin: 0; padding: 24px; background: #fff; }
    .box { max-width: 720px; margin: 0 auto; border: 1.5px solid #CBD5E1; border-radius: 14px; overflow: hidden; }
    .head { background: #0F172A; color: #fff; padding: 18px 22px; display: flex; justify-content: space-between; align-items: center; }
    .head h1 { margin: 0; font-size: 18px; }
    .head p { margin: 4px 0 0; font-size: 12px; color: #CBD5E1; }
    .insights { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; padding: 14px 18px; background: #F8FAFC; border-bottom: 1px solid #E2E8F0; }
    .insight { background: #fff; border: 1px solid #E2E8F0; border-radius: 10px; padding: 8px 12px; font-size: 12px; }
    .insight span { color: #64748B; display: block; font-size: 11px; margin-bottom: 2px; }
    table { width: 100%; border-collapse: collapse; }
    th { background: #F1F5F9; padding: 10px 12px; font-size: 12px; color: #475569; text-align: right; border-bottom: 1px solid #CBD5E1; }
    td { padding: 9px 12px; font-size: 13px; border-bottom: 1px solid #E2E8F0; }
    .total-row td { background: #F0FDF4; font-weight: 900; border-top: 2px solid #86EFAC; border-bottom: none; }
  </style>
</head>
<body>
  <div class="box">
    <div class="head">
      <div>
        <h1>تحليل أداء المنتجات — ${escapeHtml(periodLabel)}</h1>
        <p>${escapeHtml(settings.storeName)} • الترتيب: ${escapeHtml(sortLabel)}</p>
      </div>
      <div style="font-size:12px;color:#CBD5E1;">راس مالك</div>
    </div>
    ${rows.length > 0 ? `
    <div class="insights">
      <div class="insight"><span>🏆 الأكثر مبيعاً</span><strong>${escapeHtml(mostSold.name)}</strong> (${mostSold.unitsSold} قطعة)</div>
      <div class="insight"><span>📉 الأقل مبيعاً</span><strong>${escapeHtml(leastSold.name)}</strong> (${leastSold.unitsSold} قطعة)</div>
      <div class="insight"><span>📈 أكثر هامش ربح</span><strong>${escapeHtml(bestMargin.name)}</strong> (${bestMargin.marginPercent.toFixed(1)}%)</div>
      <div class="insight"><span>⚠️ أقل هامش ربح</span><strong>${escapeHtml(worstMargin.name)}</strong> (${worstMargin.marginPercent.toFixed(1)}%)</div>
    </div>` : ''}
    <table>
      <thead>
        <tr>
          <th style="width:36px;">#</th>
          <th>المنتج / الخدمة</th>
          <th style="text-align:center;">المباع</th>
          <th>المبيعات</th>
          <th>الربح</th>
          <th style="text-align:left;">الهامش</th>
        </tr>
      </thead>
      <tbody>
        ${tableRows}
        <tr class="total-row">
          <td colspan="2">المجموع (التوتال)</td>
          <td style="text-align:center;">${totalUnits}</td>
          <td>${escapeHtml(formatMoney(totalRevenue, currency))}</td>
          <td style="color:${totalProfit >= 0 ? '#15803D' : '#B91C1C'};">${escapeHtml(formatMoney(totalProfit, currency))}</td>
          <td style="text-align:left;">${totalMargin.toFixed(1)}%</td>
        </tr>
      </tbody>
    </table>
  </div>
</body>
</html>`.trim();

  const { uri } = await Print.printToFileAsync({ html });
  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(uri, {
      mimeType: 'application/pdf',
      dialogTitle: `أداء المنتجات — ${periodLabel}`,
      UTI: 'com.adobe.pdf',
    });
  }
  return uri;
}

export async function exportInventoryReportAsPdf(params: {
  items: Product[];
  filterLabel: string;
  settings: StoreSettings;
}): Promise<string> {
  const { items, filterLabel, settings } = params;
  const currency = settings.currency;
  const totalQty = items.reduce((s, p) => s + (p.type === 'product' ? p.stockQty : 0), 0);
  const totalCostVal = items.reduce(
    (s, p) => s + p.costPrice * (p.type === 'product' ? p.stockQty : 1),
    0
  );
  const totalSaleVal = items.reduce(
    (s, p) => s + p.salePrice * (p.type === 'product' ? p.stockQty : 1),
    0
  );
  const totalExpectedProfit = totalSaleVal - totalCostVal;

  const tableRows = items
    .map((p, idx) => {
      const isProd = p.type === 'product';
      const qtyMult = isProd ? p.stockQty : 1;
      const unitProfit = p.salePrice - p.costPrice;
      const rowProfit = unitProfit * qtyMult;
      return `
      <tr>
        <td>${idx + 1}</td>
        <td><strong>${escapeHtml(p.name)}</strong>${p.sku ? `<div style="font-size:10px;color:#64748B;">${escapeHtml(p.sku)}</div>` : ''}</td>
        <td style="text-align:center;">${isProd ? p.stockQty : 'خدمة'}</td>
        <td>${escapeHtml(formatMoney(p.costPrice, currency))}</td>
        <td>${escapeHtml(formatMoney(p.salePrice, currency))}</td>
        <td style="color:${unitProfit >= 0 ? '#15803D' : '#B91C1C'};font-weight:700;">${escapeHtml(formatMoney(unitProfit, currency))}</td>
        <td style="color:${rowProfit >= 0 ? '#0F766E' : '#B91C1C'};font-weight:800;">${escapeHtml(formatMoney(rowProfit, currency))}</td>
      </tr>`;
    })
    .join('');

  const html = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8" />
  <style>
    body { font-family: 'IBM Plex Sans Arabic', 'Arial', sans-serif; color: #0F172A; margin: 0; padding: 24px; background: #fff; }
    .box { max-width: 760px; margin: 0 auto; border: 1.5px solid #CBD5E1; border-radius: 14px; overflow: hidden; }
    .head { background: #0F172A; color: #fff; padding: 18px 22px; display: flex; justify-content: space-between; align-items: center; }
    .head h1 { margin: 0; font-size: 18px; }
    .head p { margin: 4px 0 0; font-size: 12px; color: #CBD5E1; }
    .kpis { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; padding: 14px 18px; background: #F8FAFC; border-bottom: 1px solid #E2E8F0; }
    .kpi { background: #fff; border: 1px solid #E2E8F0; border-radius: 10px; padding: 8px 12px; text-align: center; }
    .kpi span { display: block; font-size: 11px; color: #64748B; }
    .kpi strong { font-size: 14px; }
    table { width: 100%; border-collapse: collapse; }
    th { background: #F1F5F9; padding: 9px 10px; font-size: 11px; color: #475569; text-align: right; border-bottom: 1px solid #CBD5E1; }
    td { padding: 8px 10px; font-size: 12px; border-bottom: 1px solid #E2E8F0; }
    .total-row td { background: #F0FDF4; font-weight: 900; border-top: 2px solid #86EFAC; border-bottom: none; }
  </style>
</head>
<body>
  <div class="box">
    <div class="head">
      <div>
        <h1>تقرير المخزون والأسعار — ${escapeHtml(filterLabel)}</h1>
        <p>${escapeHtml(settings.storeName)} • عدد الأصناف: ${items.length}</p>
      </div>
      <div style="font-size:12px;color:#CBD5E1;">راس مالك</div>
    </div>
    <div class="kpis">
      <div class="kpi"><span>إجمالي التكلفة</span><strong>${escapeHtml(formatMoney(totalCostVal, currency))}</strong></div>
      <div class="kpi"><span>إجمالي قيمة البيع</span><strong>${escapeHtml(formatMoney(totalSaleVal, currency))}</strong></div>
      <div class="kpi"><span>صافي الربح المتوقع</span><strong style="color:#0F766E;">${escapeHtml(formatMoney(totalExpectedProfit, currency))}</strong></div>
    </div>
    <table>
      <thead>
        <tr>
          <th style="width:30px;">#</th>
          <th>اسم الصنف</th>
          <th style="text-align:center;">الكمية</th>
          <th>التكلفة</th>
          <th>سعر البيع</th>
          <th>ربح القطعة</th>
          <th>صافي الربح المتوقع</th>
        </tr>
      </thead>
      <tbody>
        ${tableRows}
        <tr class="total-row">
          <td colspan="2">المجموع (التوتال)</td>
          <td style="text-align:center;">${totalQty}</td>
          <td>${escapeHtml(formatMoney(totalCostVal, currency))}</td>
          <td>${escapeHtml(formatMoney(totalSaleVal, currency))}</td>
          <td>—</td>
          <td style="color:${totalExpectedProfit >= 0 ? '#0F766E' : '#B91C1C'};">${escapeHtml(formatMoney(totalExpectedProfit, currency))}</td>
        </tr>
      </tbody>
    </table>
  </div>
</body>
</html>`.trim();

  const { uri } = await Print.printToFileAsync({ html });
  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(uri, {
      mimeType: 'application/pdf',
      dialogTitle: `تقرير المخزون — ${filterLabel}`,
      UTI: 'com.adobe.pdf',
    });
  }
  return uri;
}

export async function exportFullProfitSummaryAsPdf(params: {
  periodLabel: string;
  collectedSales: number;
  totalOrderValue: number;
  cogs: number;
  expenses: number;
  netProfit: number;
  accrualProfit: number;
  marginPercent: number;
  ordersCount: number;
  returnedCount: number;
  totalCapital: number;
  netCash: number;
  inventoryCostValue: number;
  customerReceivables: number;
  settings: StoreSettings;
}): Promise<string> {
  const {
    periodLabel,
    collectedSales,
    totalOrderValue,
    cogs,
    expenses,
    netProfit,
    accrualProfit,
    marginPercent,
    ordersCount,
    returnedCount,
    totalCapital,
    netCash,
    inventoryCostValue,
    customerReceivables,
    settings,
  } = params;
  const currency = settings.currency;
  const avgOrder = ordersCount > 0 ? totalOrderValue / ordersCount : 0;

  const html = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8" />
  <style>
    body { font-family: 'IBM Plex Sans Arabic', 'Arial', sans-serif; color: #0F172A; margin: 0; padding: 24px; background: #fff; }
    .box { max-width: 720px; margin: 0 auto; border: 1.5px solid #CBD5E1; border-radius: 14px; overflow: hidden; }
    .head { background: #0E222E; color: #fff; padding: 20px 22px; display: flex; justify-content: space-between; align-items: center; }
    .head h1 { margin: 0; font-size: 18px; }
    .head p { margin: 4px 0 0; font-size: 12px; color: #CBD5E1; }
    .hero { background: ${netProfit >= 0 ? '#0D6B63' : '#991B1B'}; color: #fff; padding: 18px 22px; display: flex; justify-content: space-between; align-items: center; }
    .hero .val { font-size: 26px; font-weight: 900; }
    .hero .lbl { font-size: 12px; opacity: 0.9; }
    .section { padding: 16px 22px; border-bottom: 1px solid #E2E8F0; }
    .section h2 { margin: 0 0 10px; font-size: 14px; color: #0E222E; }
    .row { display: flex; justify-content: space-between; padding: 6px 0; font-size: 13px; border-bottom: 1px dashed #E2E8F0; }
    .row:last-child { border-bottom: none; }
    .grid { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 10px; }
    .tile { background: #F1F5F9; border-radius: 10px; padding: 10px; text-align: center; }
    .tile span { display: block; font-size: 11px; color: #64748B; }
    .tile strong { display: block; font-size: 15px; margin-top: 3px; }
    .foot { padding: 12px 22px; text-align: center; font-size: 11px; color: #64748B; background: #F8FAFC; }
  </style>
</head>
<body>
  <div class="box">
    <div class="head">
      <div>
        <h1>تقرير الأرباح والخسائر الشامل</h1>
        <p>${escapeHtml(settings.storeName)} • ${escapeHtml(periodLabel)}</p>
      </div>
      <div style="font-size:12px;color:#99F6E4;font-weight:700;">راس مالك</div>
    </div>
    <div class="hero">
      <div>
        <div class="lbl">صافي الربح (كاش فعلي)</div>
        <div class="val">${escapeHtml(formatMoney(netProfit, currency))}</div>
      </div>
      <div style="text-align:left;">
        <div class="lbl">هامش الربح</div>
        <div style="font-size:18px;font-weight:800;">${marginPercent.toFixed(1)}%</div>
      </div>
    </div>
    <div class="section">
      <h2>تفاصيل قائمة الدخل</h2>
      <div class="row"><span>المبيعات المحصّلة (كاش)</span><strong>${escapeHtml(formatMoney(collectedSales, currency))}</strong></div>
      <div class="row"><span>إجمالي المبيعات (شامل الآجل)</span><strong>${escapeHtml(formatMoney(totalOrderValue, currency))}</strong></div>
      <div class="row"><span>تكلفة البضاعة المباعة</span><strong style="color:#B91C1C;">- ${escapeHtml(formatMoney(cogs, currency))}</strong></div>
      <div class="row"><span>المصاريف المسجلة</span><strong style="color:#B91C1C;">- ${escapeHtml(formatMoney(expenses, currency))}</strong></div>
      <div class="row"><strong>الربح المتوقع شامل الآجل</strong><strong style="color:${accrualProfit >= 0 ? '#15803D' : '#B91C1C'};">${escapeHtml(formatMoney(accrualProfit, currency))}</strong></div>
    </div>
    <div class="section">
      <h2>مؤشرات الأداء</h2>
      <div class="grid">
        <div class="tile"><span>عدد الطلبات</span><strong>${ordersCount}</strong></div>
        <div class="tile"><span>متوسط قيمة الطلب</span><strong>${escapeHtml(formatMoney(avgOrder, currency))}</strong></div>
        <div class="tile"><span>المرتجعات</span><strong>${returnedCount}</strong></div>
      </div>
    </div>
    <div class="section" style="border-bottom:none;">
      <h2>ملخص رأس المال الحالي</h2>
      <div class="row"><strong>إجمالي راس مالك</strong><strong>${escapeHtml(formatMoney(totalCapital, currency))}</strong></div>
      <div class="row"><span>صافي الكاش</span><strong>${escapeHtml(formatMoney(netCash, currency))}</strong></div>
      <div class="row"><span>قيمة المخزون بالتكلفة</span><strong>${escapeHtml(formatMoney(inventoryCostValue, currency))}</strong></div>
      <div class="row"><span>آجل عند العملاء</span><strong style="color:#B45309;">${escapeHtml(formatMoney(customerReceivables, currency))}</strong></div>
    </div>
    <div class="foot">تم إنشاء التقرير بواسطة تطبيق راس مالك</div>
  </div>
</body>
</html>`.trim();

  const { uri } = await Print.printToFileAsync({ html });
  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(uri, {
      mimeType: 'application/pdf',
      dialogTitle: `تقرير أرباح وخسائر — ${periodLabel}`,
      UTI: 'com.adobe.pdf',
    });
  }
  return uri;
}

