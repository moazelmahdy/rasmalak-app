import { I18nManager, Platform } from 'react-native';

/**
 * يفعّل اتجاه RTL للعربية بالكامل عند تشغيل التطبيق.
 * في أندرويد وآيفون لو تم التغيير لأول مرة قد يحتاج إعادة فتح واحدة للتطبيق.
 */
export function ensureRTL(): boolean {
  if (Platform.OS === 'web') {
    if (typeof document !== 'undefined') {
      document.documentElement.dir = 'rtl';
      document.documentElement.lang = 'ar';
    }
    return false;
  }

  I18nManager.allowRTL(true);
  if (!I18nManager.isRTL) {
    I18nManager.forceRTL(true);
    return true;
  }
  return false;
}
