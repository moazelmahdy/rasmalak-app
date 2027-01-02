import type { CurrencyCode } from '@/config/currencies';
import type { InvoiceTemplateId } from '@/config/plans';
import type { ThemeMode } from '@/config/theme';
import { getDb } from '@/db/client';
import type { StoreSettings } from '@/types/models';

const DEFAULT_QR_LABEL = 'امسح للتواصل مع المتجر';

interface StoreSettingsRow {
  id: number;
  store_name: string;
  phone: string;
  currency: string;
  brand_color: string;
  logo_uri: string | null;
  store_link: string;
  qr_image_uri: string | null;
  qr_label: string | null;
  return_policy: string;
  return_policy_enabled: number | null;
  default_template: string;
  opening_cash: number;
  trial_started_at: string;
  is_pro_subscribed: number;
  account_email: string | null;
  account_user_id: string | null;
  last_backup_at: string | null;
  theme_mode: string | null;
  loyalty_enabled: number | null;
  loyalty_earn_amount: number | null;
  loyalty_redeem_points: number | null;
  loyalty_redeem_value: number | null;
  loyalty_voucher_days: number | null;
  vip_min_orders: number | null;
  dormant_days: number | null;
  created_at: string;
  updated_at: string;
}

function mapSettings(row: StoreSettingsRow): StoreSettings {
  return {
    id: row.id,
    storeName: row.store_name,
    phone: row.phone,
    currency: row.currency as CurrencyCode,
    brandColor: row.brand_color,
    logoUri: row.logo_uri,
    storeLink: row.store_link ?? '',
    qrImageUri: row.qr_image_uri ?? null,
    qrLabel: row.qr_label?.trim() || DEFAULT_QR_LABEL,
    returnPolicy: row.return_policy,
    returnPolicyEnabled: row.return_policy_enabled === null ? true : Boolean(row.return_policy_enabled),
    defaultTemplate: row.default_template as InvoiceTemplateId,
    openingCash: row.opening_cash,
    trialStartedAt: row.trial_started_at,
    isProSubscribed: Boolean(row.is_pro_subscribed),
    accountEmail: row.account_email ?? null,
    accountUserId: row.account_user_id ?? null,
    lastBackupAt: row.last_backup_at ?? null,
    themeMode: row.theme_mode === 'dark' ? 'dark' : 'light',
    loyaltyEnabled: Boolean(row.loyalty_enabled),
    loyaltyEarnAmount: row.loyalty_earn_amount && row.loyalty_earn_amount > 0 ? row.loyalty_earn_amount : 10,
    loyaltyRedeemPoints: row.loyalty_redeem_points && row.loyalty_redeem_points > 0 ? row.loyalty_redeem_points : 100,
    loyaltyRedeemValue: row.loyalty_redeem_value && row.loyalty_redeem_value > 0 ? row.loyalty_redeem_value : 20,
    loyaltyVoucherDays: row.loyalty_voucher_days && row.loyalty_voucher_days > 0 ? row.loyalty_voucher_days : 30,
    vipMinOrders: row.vip_min_orders && row.vip_min_orders >= 2 ? Math.floor(row.vip_min_orders) : 2,
    dormantDays: row.dormant_days && row.dormant_days >= 1 ? Math.floor(row.dormant_days) : 45,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function getStoreSettings(): Promise<StoreSettings> {
  const db = await getDb();
  const row = await db.getFirstAsync<StoreSettingsRow>(
    'SELECT * FROM store_settings WHERE id = 1'
  );
  if (!row) {
    throw new Error('لم يتم العثور على إعدادات المتجر.');
  }
  return mapSettings(row);
}

export interface UpdateStoreSettingsInput {
  storeName?: string;
  phone?: string;
  currency?: CurrencyCode;
  brandColor?: string;
  logoUri?: string | null;
  storeLink?: string;
  qrImageUri?: string | null;
  qrLabel?: string;
  returnPolicy?: string;
  returnPolicyEnabled?: boolean;
  defaultTemplate?: InvoiceTemplateId;
  openingCash?: number;
  isProSubscribed?: boolean;
  accountEmail?: string | null;
  accountUserId?: string | null;
  lastBackupAt?: string | null;
  themeMode?: ThemeMode;
  loyaltyEnabled?: boolean;
  loyaltyEarnAmount?: number;
  loyaltyRedeemPoints?: number;
  loyaltyRedeemValue?: number;
  loyaltyVoucherDays?: number;
  vipMinOrders?: number;
  dormantDays?: number;
}

export async function updateStoreSettings(input: UpdateStoreSettingsInput): Promise<StoreSettings> {
  const db = await getDb();
  const current = await getStoreSettings();
  const now = new Date().toISOString();

  await db.runAsync(
    `UPDATE store_settings SET
      store_name = ?,
      phone = ?,
      currency = ?,
      brand_color = ?,
      logo_uri = ?,
      store_link = ?,
      qr_image_uri = ?,
      qr_label = ?,
      return_policy = ?,
      return_policy_enabled = ?,
      default_template = ?,
      opening_cash = ?,
      is_pro_subscribed = ?,
      account_email = ?,
      account_user_id = ?,
      last_backup_at = ?,
      theme_mode = ?,
      loyalty_enabled = ?,
      loyalty_earn_amount = ?,
      loyalty_redeem_points = ?,
      loyalty_redeem_value = ?,
      loyalty_voucher_days = ?,
      vip_min_orders = ?,
      dormant_days = ?,
      updated_at = ?
    WHERE id = 1`,
    [
      input.storeName !== undefined ? input.storeName.trim() || current.storeName : current.storeName,
      input.phone !== undefined ? input.phone.trim() : current.phone,
      input.currency ?? current.currency,
      input.brandColor ?? current.brandColor,
      input.logoUri !== undefined ? input.logoUri : current.logoUri,
      input.storeLink !== undefined ? input.storeLink.trim() : current.storeLink,
      input.qrImageUri !== undefined ? input.qrImageUri : current.qrImageUri,
      input.qrLabel !== undefined ? input.qrLabel.trim() || DEFAULT_QR_LABEL : current.qrLabel,
      input.returnPolicy !== undefined ? input.returnPolicy.trim() : current.returnPolicy,
      input.returnPolicyEnabled !== undefined
        ? input.returnPolicyEnabled
          ? 1
          : 0
        : current.returnPolicyEnabled
          ? 1
          : 0,
      input.defaultTemplate ?? current.defaultTemplate,
      input.openingCash !== undefined ? input.openingCash : current.openingCash,
      input.isProSubscribed !== undefined
        ? input.isProSubscribed
          ? 1
          : 0
        : current.isProSubscribed
          ? 1
          : 0,
      input.accountEmail !== undefined ? input.accountEmail : current.accountEmail,
      input.accountUserId !== undefined ? input.accountUserId : current.accountUserId,
      input.lastBackupAt !== undefined ? input.lastBackupAt : current.lastBackupAt,
      input.themeMode ?? current.themeMode,
      input.loyaltyEnabled !== undefined
        ? input.loyaltyEnabled
          ? 1
          : 0
        : current.loyaltyEnabled
          ? 1
          : 0,
      input.loyaltyEarnAmount !== undefined && input.loyaltyEarnAmount > 0
        ? input.loyaltyEarnAmount
        : current.loyaltyEarnAmount,
      input.loyaltyRedeemPoints !== undefined && input.loyaltyRedeemPoints > 0
        ? Math.floor(input.loyaltyRedeemPoints)
        : current.loyaltyRedeemPoints,
      input.loyaltyRedeemValue !== undefined && input.loyaltyRedeemValue > 0
        ? input.loyaltyRedeemValue
        : current.loyaltyRedeemValue,
      input.loyaltyVoucherDays !== undefined && input.loyaltyVoucherDays > 0
        ? Math.floor(input.loyaltyVoucherDays)
        : current.loyaltyVoucherDays,
      input.vipMinOrders !== undefined && input.vipMinOrders >= 2
        ? Math.floor(input.vipMinOrders)
        : current.vipMinOrders,
      input.dormantDays !== undefined && input.dormantDays >= 1
        ? Math.floor(input.dormantDays)
        : current.dormantDays,
      now,
    ]
  );

  return getStoreSettings();
}
