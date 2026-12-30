export type PlanTier = 'free' | 'trial' | 'pro';
export type InvoiceTemplateId = 'whatsapp_card' | 'boutique' | 'corporate';

export interface PlanLimits {
  maxMonthlyInvoices: number | null; // null = unlimited; deleted orders do not count
  maxCatalogItems: number | null; // products + services combined
  allowedTemplates: InvoiceTemplateId[];
  showWatermark: boolean;
  customBranding: boolean; // store logo + custom brand color
  fullHistoryProfits: boolean; // false = current month only
  whatsappCampaigns: boolean;
  cloudBackup: boolean;
}

/**
 * إعدادات الباقات والتجربة المجانية — مكان واحد سهل التعديل.
 */
export const PLAN_CONFIG = {
  trialDays: 3,
  revenueCat: {
    entitlementId: 'pro',
    iosApiKey: process.env.EXPO_PUBLIC_RC_IOS_KEY ?? '',
    androidApiKey: process.env.EXPO_PUBLIC_RC_ANDROID_KEY ?? '',
  },
  limits: {
    free: {
      maxMonthlyInvoices: 10,
      maxCatalogItems: 10,
      allowedTemplates: ['whatsapp_card'],
      showWatermark: true,
      customBranding: false,
      fullHistoryProfits: false,
      whatsappCampaigns: false,
      cloudBackup: false,
    },
    trial: {
      maxMonthlyInvoices: null,
      maxCatalogItems: null,
      allowedTemplates: ['whatsapp_card', 'boutique', 'corporate'],
      showWatermark: false,
      customBranding: true,
      fullHistoryProfits: true,
      whatsappCampaigns: true,
      cloudBackup: true,
    },
    pro: {
      maxMonthlyInvoices: null,
      maxCatalogItems: null,
      allowedTemplates: ['whatsapp_card', 'boutique', 'corporate'],
      showWatermark: false,
      customBranding: true,
      fullHistoryProfits: true,
      whatsappCampaigns: true,
      cloudBackup: true,
    },
  } satisfies Record<PlanTier, PlanLimits>,
} as const;

export const LEGAL_RECEIPT_NOTICE =
  'إيصال طلب تجاري / عرض سعر غير ضريبي مخصص للمشاريع الصغيرة والعمل الحر فقط.';
