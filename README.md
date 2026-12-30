# راس مالك (RasMalak)

تطبيق موبايل عربي بالكامل (**RTL**) لإدارة المشاريع الصغيرة والمتاجر المنزلية والعمل الحر في مصر والسعودية والخليج — مبني بـ **React Native + Expo (TypeScript)** وشغال أوفلاين 100% بقاعدة بيانات **SQLite** محلية.

> **ملاحظة قانونية:** الفواتير داخل التطبيق هي **«إيصالات طلب تجارية وعروض أسعار»** مخصصة للمشاريع الصغيرة والعمل الحر فقط، وليست فواتير ضريبية مربوطة بهيئة الزكاة والضريبة والجمارك (ZATCA) أو مصلحة الضرائب المصرية.

## المميزات المبنية (المرحلة الأولى + المرحلة الثانية)

- **هوية بصرية احترافية + الوضع النهاري والليلي (`src/config/theme.ts`, `src/context/AppContext.tsx`):**
  - وضع نهاري بتباين عالٍ (هيدر داكن `#0E222E` + خلفية رمادية مائلة للأزرق `#EAEFF5` + كروت بارزة) ووضع ليلي كامل (`#090F1A` / `#111C2E`).
  - زر تبديل سريع (شمس/قمر) في الهيدر + اختيار داخل الإعدادات، ومحفوظ في SQLite (`theme_mode`).
- **دعم RTL كامل + تحسينات الكيبورد:**
  - `tabBarHideOnKeyboard: true` في شريط التبويبات السفلي + `KeyboardAvoidingView` في شاشات الإدخال.
- **تبويب الأرباح ورأس المال (`app/(tabs)/index.tsx`):**
  - فلتر شهر/سنة + عرض السنة بالكامل مع مقارنة شهر بشهر.
  - كارت صافي الربح والخسارة + نسبة الهامش + مقارنة بالشهر السابق.
  - كارت إجمالي رأس المال والفلوس (`صافي الكاش + المخزون بالتكلفة + الآجل عند العملاء`).
  - أكثر منتج مربح + زر واحد موحّد **«تسجيل مصروف سريع»** مع تصنيفات مخصصة تحت **«+ أخرى (تخصيص)»** تُحفظ وتظهر كخيارات جاهزة لاحقاً (`expenses.custom_category`).
- **تبويب الطلبات ومعاينة الإيصال (`app/(tabs)/orders.tsx`, `app/order/[id].tsx`, `src/services/invoiceExport.ts`):**
  - بحث فوري + 6 فلاتر حالة + تحويل عرض السعر لطلب + تسليم وتحصيل + مرتجع تلقائي + تذكير واتساب.
  - 3 قوالب احترافية مميزة (`بطاقة واتساب` / `فاخر بوتيك` / `رسمي شركات`) + **لوجو المتجر** + **باركود QR أوفلاين** (`src/components/StoreQrCode.tsx`) يفتح رابط المتجر أو واتساب تلقائياً.
  - تصدير **PDF** (`expo-print`) وصورة **PNG** (`react-native-view-shot` + `expo-sharing`).
- **تبويب جديد (`app/(tabs)/create.tsx`):**
  - إنشاء طلب أو عرض سعر + تنبيه مرتجعات العميل + 3 حالات دفع + معاينة الربح المتوقع قبل الحفظ.
  - زر **`+ منتج/خدمة سريعة`** لإضافة صنف جديد من نفس الشاشة وإدراجه مباشرة في السلة.
- **تبويب المخزون (`app/(tabs)/inventory.tsx`):**
  - توتال رأس المال في المخزون + سجل الحركات + توريد كمية + تنبيه النفاد + **حاسبة التسعير ونقطة التعادل**.
- **تبويب العملاء وحملات واتساب السريعة (`app/(tabs)/customers.tsx`, `src/components/WhatsAppCampaignModal.tsx`):**
  - مؤشرات الاحتفاظ وشرائح العملاء + **حملة واتساب سريعة** بمتغير `{الاسم}` ومعاينة حية وشريط تقدم واحد ورا التاني (بدون اشتراك ميتا).
- **حساب التاجر الاختياري (Local-First) والنسخ الاحتياطي السحابي (`app/account.tsx`, `src/services/supabase.ts`, `src/services/authService.ts`, `src/services/backupService.ts`):**
  - التطبيق يشتغل أوفلاين فوراً بدون إجبار التاجر على التسجيل.
  - ربط اختياري بـ Google / Apple / Email عبر **Supabase Auth** + حفظ الجلسة بـ chunked `expo-secure-store`.
  - رفع/استرجاع نسخة احتياطية سحابية (Pro / تجربة) + تصدير نسخة احتياطية محلية **JSON** أوفلاين (`expo-file-system` + `expo-sharing`).

## التشغيل المحلي

```bash
npm install --legacy-peer-deps
npm run typecheck
npx expo start
```

### تفعيل Supabase للحسابات والنسخ الاحتياطي السحابي

1. أنشئ مشروعاً جديداً على [Supabase](https://supabase.com).
2. شغّل محتوى ملف [supabase/schema.sql](./supabase/schema.sql) داخل **SQL Editor** (ينشئ جدولي `merchant_profiles` و `merchant_backups` مع عزل تام بـ RLS).
3. أضف المتغيرات التالية في ملف `.env`:
   ```env
   EXPO_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
   EXPO_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
   ```
4. فعّل مزودي الدخول (Email، Google، Apple) في إعدادات **Authentication → Providers** مع redirect URL: `rasmalak://auth/callback`.

### تفعيل RevenueCat لاحقاً (في Development Build / EAS Build)

1. ثبّت الحزمة `react-native-purchases`.
2. أضف `EXPO_PUBLIC_RC_IOS_KEY` و `EXPO_PUBLIC_RC_ANDROID_KEY`.
3. أنشئ Entitlement باسم `pro` داخل لوحة تحكم RevenueCat.
