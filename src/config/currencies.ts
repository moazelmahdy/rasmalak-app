export type CurrencyCode = 'SAR' | 'EGP' | 'AED' | 'KWD' | 'QAR' | 'BHD' | 'OMR' | 'JOD';

export interface CurrencyConfig {
  code: CurrencyCode;
  symbol: string;
  nameAr: string;
  countryCode: string; // Default dial code for WhatsApp formatting
  decimals: number;
}

export const CURRENCIES: Record<CurrencyCode, CurrencyConfig> = {
  SAR: {
    code: 'SAR',
    symbol: 'ر.س',
    nameAr: 'ريال سعودي',
    countryCode: '966',
    decimals: 2,
  },
  EGP: {
    code: 'EGP',
    symbol: 'ج.م',
    nameAr: 'جنيه مصري',
    countryCode: '20',
    decimals: 2,
  },
  AED: {
    code: 'AED',
    symbol: 'د.إ',
    nameAr: 'درهم إماراتي',
    countryCode: '971',
    decimals: 2,
  },
  KWD: {
    code: 'KWD',
    symbol: 'د.ك',
    nameAr: 'دينار كويتي',
    countryCode: '965',
    decimals: 3,
  },
  QAR: {
    code: 'QAR',
    symbol: 'ر.ق',
    nameAr: 'ريال قطري',
    countryCode: '974',
    decimals: 2,
  },
  BHD: {
    code: 'BHD',
    symbol: 'د.ب',
    nameAr: 'دينار بحريني',
    countryCode: '973',
    decimals: 3,
  },
  OMR: {
    code: 'OMR',
    symbol: 'ر.ع',
    nameAr: 'ريال عماني',
    countryCode: '968',
    decimals: 3,
  },
  JOD: {
    code: 'JOD',
    symbol: 'د.أ',
    nameAr: 'دينار أردني',
    countryCode: '962',
    decimals: 3,
  },
};

export const CURRENCY_LIST: CurrencyConfig[] = Object.values(CURRENCIES);

export const DEFAULT_CURRENCY: CurrencyCode = 'SAR';
