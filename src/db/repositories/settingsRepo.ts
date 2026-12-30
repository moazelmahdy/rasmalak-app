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
  default_template: string;
  opening_cash: number;
  trial_started_at: string;
  is_pro_subscribed: number;
  account_email: string | null;
  account_user_id: string | null;
  last_backup_at: string | null;
  theme_mode: string | null;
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
    defaultTemplate: row.default_template as InvoiceTemplateId,
    openingCash: row.opening_cash,
    trialStartedAt: row.trial_started_at,
    isProSubscribed: Boolean(row.is_pro_subscribed),
    accountEmail: row.account_email ?? null,
    accountUserId: row.account_user_id ?? null,
    lastBackupAt: row.last_backup_at ?? null,
    themeMode: row.theme_mode === 'dark' ? 'dark' : 'light',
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
  defaultTemplate?: InvoiceTemplateId;
  openingCash?: number;
  isProSubscribed?: boolean;
  accountEmail?: string | null;
  accountUserId?: string | null;
  lastBackupAt?: string | null;
  themeMode?: ThemeMode;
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
      default_template = ?,
      opening_cash = ?,
      is_pro_subscribed = ?,
      account_email = ?,
      account_user_id = ?,
      last_backup_at = ?,
      theme_mode = ?,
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
      now,
    ]
  );

  return getStoreSettings();
}
