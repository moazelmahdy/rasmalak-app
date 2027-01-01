import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  AlertTriangle,
  Check,
  Minus,
  PackagePlus,
  Plus,
  Search,
  ShoppingBag,
  Sparkles,
  UserPlus,
} from 'lucide-react-native';
import { AppModal } from '@/components/AppModal';
import { ScreenHeader } from '@/components/ScreenHeader';
import { CARD_ELEVATION, RADIUS, SPACING } from '@/config/theme';
import { useApp } from '@/context/AppContext';
import { listCustomers, listCustomerVouchers } from '@/db/repositories/customersRepo';
import { countMonthlyOrders, createOrder } from '@/db/repositories/ordersRepo';
import {
  createProduct,
  getActiveCatalogCount,
  listProducts,
} from '@/db/repositories/productsRepo';
import type {
  CatalogItemType,
  Customer,
  CustomerVoucher,
  PaymentMethod,
  PaymentType,
  Product,
} from '@/types/models';
import {
  formatMoney,
  getPaymentMethodLabel,
  getPaymentTypeLabel,
  PAYMENT_METHOD_LABELS,
  PAYMENT_TYPE_LABELS,
  parseAmount,
} from '@/utils/format';
import { tr } from '@/utils/i18n';

interface CartLine {
  product: Product;
  quantity: number;
}

const PAYMENT_TYPES: PaymentType[] = ['full', 'deposit', 'cod'];
const PAYMENT_METHODS: PaymentMethod[] = [
  'cash',
  'bank_transfer',
  'instapay',
  'stc_pay',
  'wallet',
  'card',
];

export default function CreateOrderScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ customerId?: string }>();
  const { settings, subscription, colors, refreshTick, triggerRefresh, language } = useApp();
  const currency = settings?.currency ?? 'EGP';

  const [isQuote, setIsQuote] = useState(false);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);

  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerPickerOpen, setCustomerPickerOpen] = useState(false);

  const [cart, setCart] = useState<CartLine[]>([]);
  const [paymentType, setPaymentType] = useState<PaymentType>('full');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [depositInput, setDepositInput] = useState('');
  const [shippingInput, setShippingInput] = useState('');
  const [discountInput, setDiscountInput] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [quoteValidityEnabled, setQuoteValidityEnabled] = useState(false);
  const [quoteValidDaysInput, setQuoteValidDaysInput] = useState('');
  const [paymentDueDate, setPaymentDueDate] = useState('');
  const [refundPolicyType, setRefundPolicyType] = useState<
    'store' | 'refundable' | 'until_date' | 'exchange_only' | 'non_refundable' | 'deposit_non_refundable' | 'custom'
  >('store');
  const [refundUntilDate, setRefundUntilDate] = useState('');
  const [refundCustomText, setRefundCustomText] = useState('');
  const [activeVouchers, setActiveVouchers] = useState<CustomerVoucher[]>([]);
  const [selectedVoucher, setSelectedVoucher] = useState<CustomerVoucher | null>(null);

  // Quick Add Product/Service modal inside Create screen
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [qaType, setQaType] = useState<CatalogItemType>('product');
  const [qaName, setQaName] = useState('');
  const [qaCost, setQaCost] = useState('');
  const [qaSale, setQaSale] = useState('');
  const [qaStock, setQaStock] = useState('');
  const [qaSaving, setQaSaving] = useState(false);
  const [customerSearch, setCustomerSearch] = useState('');
  const [productSearch, setProductSearch] = useState('');
  const [showAllProducts, setShowAllProducts] = useState(false);

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) => c.name.toLowerCase().includes(q) || c.phone.includes(q)
    );
  }, [customers, customerSearch]);

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) => p.name.toLowerCase().includes(q) || (p.sku ?? '').toLowerCase().includes(q)
    );
  }, [products, productSearch]);

  const loadRefs = useCallback(async () => {
    const [cList, pList] = await Promise.all([listCustomers(), listProducts()]);
    setCustomers(cList);
    setProducts(pList);
  }, []);

  useEffect(() => {
    void loadRefs();
  }, [loadRefs, refreshTick]);

  useEffect(() => {
    setSelectedVoucher(null);
    if (!selectedCustomer || !settings?.loyaltyEnabled) {
      setActiveVouchers([]);
      return;
    }
    void listCustomerVouchers(selectedCustomer.id, true).then(setActiveVouchers);
  }, [selectedCustomer, settings?.loyaltyEnabled]);

  useEffect(() => {
    const cid = Number(params.customerId);
    if (!cid || customers.length === 0) return;
    const found = customers.find((c) => c.id === cid);
    if (found) {
      setSelectedCustomer(found);
      setCustomerName(found.name);
      setCustomerPhone(found.phone);
    }
  }, [params.customerId, customers]);

  const addToCart = (product: Product) => {
    setCart((prev) => {
      const idx = prev.findIndex((l) => l.product.id === product.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: next[idx].quantity + 1 };
        return next;
      }
      return [...prev, { product, quantity: 1 }];
    });
  };

  const changeQty = (productId: number, delta: number) => {
    setCart((prev) =>
      prev
        .map((line) =>
          line.product.id === productId
            ? { ...line, quantity: line.quantity + delta }
            : line
        )
        .filter((line) => line.quantity > 0)
    );
  };

  const openQuickAdd = async () => {
    const limit = subscription?.limits.maxCatalogItems ?? null;
    if (limit !== null) {
      const count = await getActiveCatalogCount();
      if (count >= limit) {
        Alert.alert(
          tr(language, 'وصلت للحد المجاني', 'Free Limit Reached'),
          tr(
            language,
            `الباقة المجانية تسمح بـ ${limit} منتجات/خدمات. فعّل باقة Pro لإضافة عدد غير محدود.`,
            `The free plan allows ${limit} products/services. Upgrade to Pro for unlimited items.`
          )
        );
        return;
      }
    }
    setQaType('product');
    setQaName('');
    setQaCost('');
    setQaSale('');
    setQaStock('');
    setQuickAddOpen(true);
  };

  const handleQuickAddSave = async () => {
    if (!qaName.trim()) {
      Alert.alert(
        tr(language, 'تنبيه', 'Notice'),
        tr(language, 'اكتب اسم المنتج أو الخدمة.', 'Enter the product or service name.')
      );
      return;
    }
    const sale = parseAmount(qaSale);
    if (sale <= 0) {
      Alert.alert(
        tr(language, 'تنبيه', 'Notice'),
        tr(language, 'اكتب سعر بيع أكبر من صفر.', 'Enter a selling price greater than zero.')
      );
      return;
    }

    setQaSaving(true);
    try {
      const created = await createProduct({
        name: qaName,
        type: qaType,
        costPrice: Math.max(0, parseAmount(qaCost)),
        salePrice: sale,
        stockQty: qaType === 'product' ? Math.max(0, Math.floor(parseAmount(qaStock))) : 0,
        lowStockThreshold: qaType === 'product' ? 3 : 0,
      });
      await loadRefs();
      addToCart(created);
      triggerRefresh();
      setQuickAddOpen(false);
    } catch (err) {
      Alert.alert(
        tr(language, 'خطأ', 'Error'),
        err instanceof Error
          ? err.message
          : tr(language, 'تعذر إضافة الصنف.', 'Could not add item.')
      );
    } finally {
      setQaSaving(false);
    }
  };

  const totals = useMemo(() => {
    const subtotal = cart.reduce((s, l) => s + l.product.salePrice * l.quantity, 0);
    const totalCost = cart.reduce((s, l) => s + l.product.costPrice * l.quantity, 0);
    const discount = Math.max(0, parseAmount(discountInput));
    const voucherDiscount = selectedVoucher ? Math.max(0, selectedVoucher.discountAmount) : 0;
    const shipping = Math.max(0, parseAmount(shippingInput));
    const totalAmount = Math.max(0, subtotal - discount - voucherDiscount + shipping);
    const paidAmount =
      paymentType === 'full'
        ? totalAmount
        : paymentType === 'deposit'
          ? Math.min(totalAmount, Math.max(0, parseAmount(depositInput)))
          : 0;
    const remainingAmount = Math.max(0, totalAmount - paidAmount);
    const expectedProfit = subtotal - discount - voucherDiscount - totalCost;
    return {
      subtotal,
      totalCost,
      discount,
      voucherDiscount,
      shipping,
      totalAmount,
      paidAmount,
      remainingAmount,
      expectedProfit,
    };
  }, [cart, discountInput, selectedVoucher, shippingInput, paymentType, depositInput]);

  const handleSave = async () => {
    if (!customerName.trim()) {
      Alert.alert(
        tr(language, 'تنبيه', 'Notice'),
        tr(language, 'اكتب اسم العميل أو اختره من القائمة.', 'Enter customer name or pick one from the list.')
      );
      return;
    }
    if (cart.length === 0) {
      Alert.alert(
        tr(language, 'تنبيه', 'Notice'),
        tr(language, 'اختر منتج أو خدمة واحدة على الأقل.', 'Select at least one product or service.')
      );
      return;
    }

    const monthlyLimit = subscription?.limits.maxMonthlyInvoices ?? null;
    if (monthlyLimit !== null) {
      const now = new Date();
      const used = await countMonthlyOrders(now.getFullYear(), now.getMonth() + 1);
      if (used >= monthlyLimit) {
        Alert.alert(
          tr(language, 'وصلت للحد الشهري المجاني', 'Monthly Free Limit Reached'),
          tr(
            language,
            `الباقة المجانية تشمل ${monthlyLimit} فواتير شهرياً (الفواتير المحذوفة لا تُخصم). فعّل Pro لفواتير غير محدودة.`,
            `The free plan includes ${monthlyLimit} invoices/month (deleted ones do not count). Upgrade to Pro for unlimited invoices.`
          )
        );
        return;
      }
    }

    const resolvedRefundPolicy =
      refundPolicyType === 'refundable'
        ? tr(language, 'مسترد بالكامل حسب حالة المنتج.', 'Fully refundable depending on item condition.')
        : refundPolicyType === 'until_date'
          ? refundUntilDate.trim()
            ? tr(
                language,
                `مسترد حتى تاريخ ${refundUntilDate.trim()}.`,
                `Refundable until ${refundUntilDate.trim()}.`
              )
            : tr(language, 'مسترد خلال مدة محددة.', 'Refundable within a specified period.')
          : refundPolicyType === 'exchange_only'
            ? tr(language, 'استبدال فقط بدون استرداد نقدي.', 'Exchange only, no cash refund.')
            : refundPolicyType === 'non_refundable'
              ? tr(language, 'هذا الطلب غير قابل للاسترداد أو الاستبدال.', 'This order is non-refundable and non-exchangeable.')
              : refundPolicyType === 'deposit_non_refundable'
                ? tr(language, 'العربون غير مسترد في حالة الإلغاء.', 'Deposit is non-refundable upon cancellation.')
                : refundPolicyType === 'custom'
                  ? refundCustomText.trim() || null
                  : null;

    setSaving(true);
    try {
      const created = await createOrder({
        isQuote,
        customerId: selectedCustomer?.id ?? null,
        customerName,
        customerPhone,
        paymentType,
        paymentMethod,
        paidAmount: totals.paidAmount,
        discount: totals.discount,
        shippingFee: totals.shipping,
        notes,
        quoteValidDays:
          isQuote && quoteValidityEnabled
            ? Math.max(1, Math.floor(parseAmount(quoteValidDaysInput) || 7))
            : null,
        paymentDueDate:
          !isQuote && paymentType === 'deposit' && paymentDueDate.trim()
            ? paymentDueDate.trim()
            : null,
        refundPolicyText: resolvedRefundPolicy,
        voucherId: selectedVoucher?.id ?? null,
        voucherDiscount: totals.voucherDiscount,
        loyaltySettings: settings
          ? { enabled: settings.loyaltyEnabled, earnAmount: settings.loyaltyEarnAmount }
          : undefined,
        items: cart.map((line) => ({
          productId: line.product.id,
          itemName: line.product.name,
          itemType: line.product.type,
          quantity: line.quantity,
          unitPrice: line.product.salePrice,
          unitCost: line.product.costPrice,
        })),
      });

      setCart([]);
      setSelectedCustomer(null);
      setSelectedVoucher(null);
      setCustomerName('');
      setCustomerPhone('');
      setPaymentDueDate('');
      setRefundPolicyType('store');
      setRefundUntilDate('');
      setRefundCustomText('');
      setDepositInput('');
      setDiscountInput('');
      setShippingInput('');
      setNotes('');
      triggerRefresh();

      Alert.alert(
        isQuote
          ? tr(language, 'تم حفظ عرض السعر', 'Quote Saved')
          : tr(language, 'تم تسجيل الطلب بنجاح', 'Order Created Successfully'),
        tr(language, `رقم السجل #${created.orderNumber}`, `Record #${created.orderNumber}`),
        [
          {
            text: tr(language, 'معاينة الإيصال', 'View Receipt'),
            onPress: () => router.push(`/order/${created.id}`),
          },
          { text: tr(language, 'تمام', 'OK'), style: 'cancel' },
        ]
      );
    } catch (err) {
      Alert.alert(
        tr(language, 'تنبيه', 'Notice'),
        err instanceof Error
          ? err.message
          : tr(language, 'تعذر حفظ الطلب.', 'Could not save order.')
      );
    } finally {
      setSaving(false);
    }
  };

  const cardStyle = [
    styles.card,
    CARD_ELEVATION,
    { backgroundColor: colors.surface, borderColor: colors.border, shadowColor: colors.shadowColor },
  ];
  const inputStyle = [
    styles.input,
    { backgroundColor: colors.surfaceAlt, borderColor: colors.borderStrong, color: colors.text },
  ];

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.headerBg }]} edges={['top']}>
      <KeyboardAvoidingView
        style={{ flex: 1, backgroundColor: colors.bg }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScreenHeader
          title={tr(language, 'طلب أو عرض سعر جديد', 'New Order or Quote')}
          subtitle={tr(language, 'خصم تلقائي من المخزون للمنتجات فقط', 'Auto stock deduction for products')}
        />

        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          {/* نوع المستند */}
          <View style={styles.segmentRow}>
            <Pressable
              onPress={() => setIsQuote(false)}
              style={[
                styles.segmentBtn,
                {
                  backgroundColor: !isQuote ? colors.primary : colors.surface,
                  borderColor: !isQuote ? colors.primary : colors.border,
                },
              ]}
            >
              <Text
                style={[
                  styles.segmentText,
                  { color: !isQuote ? colors.textInverse : colors.textSecondary },
                ]}
              >
                {tr(language, 'طلب جديد', 'New Order')}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setIsQuote(true)}
              style={[
                styles.segmentBtn,
                {
                  backgroundColor: isQuote ? colors.primary : colors.surface,
                  borderColor: isQuote ? colors.primary : colors.border,
                },
              ]}
            >
              <Text
                style={[
                  styles.segmentText,
                  { color: isQuote ? colors.textInverse : colors.textSecondary },
                ]}
              >
                {tr(language, 'عرض سعر', 'Price Quote')}
              </Text>
            </Pressable>
          </View>

          {/* بيانات العميل */}
          <View style={cardStyle}>
            <View style={styles.cardHeader}>
              <Text style={[styles.cardTitle, { color: colors.text }]}>
                {tr(language, 'بيانات العميل', 'Customer Details')}
              </Text>
              {customers.length > 0 ? (
                <Pressable
                  onPress={() => setCustomerPickerOpen(true)}
                  style={[styles.pickBtn, { backgroundColor: colors.primarySoft }]}
                >
                  <UserPlus size={14} color={colors.primary} />
                  <Text style={[styles.pickBtnText, { color: colors.primary }]}>
                    {tr(language, 'اختر من عملائك', 'Pick Customer')}
                  </Text>
                </Pressable>
              ) : null}
            </View>

            {selectedCustomer && selectedCustomer.returnCount >= 2 ? (
              <View style={[styles.returnWarning, { backgroundColor: colors.dangerBg }]}>
                <AlertTriangle size={16} color={colors.danger} />
                <Text style={[styles.returnWarningText, { color: colors.danger }]}>
                  {tr(
                    language,
                    `تنبيه: العميل ده عنده ${selectedCustomer.returnCount} مرتجعات سابقة! يُنصح بأخذ عربون قبل الشحن.`,
                    `Alert: This customer has ${selectedCustomer.returnCount} previous returns. Consider taking a deposit.`
                  )}
                </Text>
              </View>
            ) : null}

            <TextInput
              value={customerName}
              onChangeText={(v) => {
                setCustomerName(v);
                if (selectedCustomer && v !== selectedCustomer.name) {
                  setSelectedCustomer(null);
                }
              }}
              placeholder={tr(language, 'اسم العميل *', 'Customer Name *')}
              placeholderTextColor={colors.textMuted}
              style={inputStyle}
            />
            <TextInput
              value={customerPhone}
              onChangeText={setCustomerPhone}
              placeholder={tr(language, 'رقم التليفون / الواتساب', 'Phone / WhatsApp')}
              placeholderTextColor={colors.textMuted}
              keyboardType="phone-pad"
              style={inputStyle}
            />
          </View>

          {/* اختيار المنتجات والخدمات + إضافة سريعة */}
          <View style={cardStyle}>
            <View style={styles.cardHeader}>
              <Text style={[styles.cardTitle, { color: colors.text }]}>
                {tr(language, `اختر الأصناف (${products.length})`, `Select Items (${products.length})`)}
              </Text>
              <Pressable
                onPress={openQuickAdd}
                style={[styles.pickBtn, { backgroundColor: colors.primarySoft }]}
              >
                <Plus size={14} color={colors.primary} />
                <Text style={[styles.pickBtnText, { color: colors.primary }]}>
                  {tr(language, 'منتج/خدمة سريعة', 'Quick Add')}
                </Text>
              </Pressable>
            </View>

            {products.length === 0 ? (
              <Text style={{ color: colors.textMuted, fontSize: 12 }}>
                {tr(
                  language,
                  'اضغط «+ منتج/خدمة سريعة» عشان تضيف صنف فوراً وتكمل الطلب.',
                  'Tap "+ Quick Add" to add a product or service and continue your order.'
                )}
              </Text>
            ) : (
              <>
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 8,
                    borderWidth: 1,
                    borderColor: colors.border,
                    backgroundColor: colors.surfaceAlt,
                    borderRadius: RADIUS.md,
                    paddingHorizontal: 10,
                    paddingVertical: 7,
                  }}
                >
                  <Search size={15} color={colors.textMuted} />
                  <TextInput
                    value={productSearch}
                    onChangeText={setProductSearch}
                    placeholder={tr(
                      language,
                      'ابحث باسم المنتج أو الخدمة الموجودة...',
                      'Search products or services...'
                    )}
                    placeholderTextColor={colors.textMuted}
                    style={{
                      flex: 1,
                      fontSize: 12,
                      color: colors.text,
                      textAlign: language === 'en' ? 'left' : 'right',
                    }}
                  />
                </View>

                {!productSearch.trim() && !showAllProducts ? (
                  <Pressable
                    onPress={() => setShowAllProducts(true)}
                    style={{
                      paddingVertical: 8,
                      borderRadius: RADIUS.md,
                      backgroundColor: colors.surfaceAlt,
                      borderWidth: 1,
                      borderColor: colors.border,
                      alignItems: 'center',
                    }}
                  >
                    <Text style={{ fontSize: 12, fontWeight: '700', color: colors.primary }}>
                      {tr(
                        language,
                        `عرض كل الأصناف (${products.length})`,
                        `Show all items (${products.length})`
                      )}
                    </Text>
                  </Pressable>
                ) : filteredProducts.length === 0 ? (
                  <Text style={{ color: colors.textMuted, fontSize: 12, textAlign: 'center', paddingVertical: 8 }}>
                    {tr(language, 'لا يوجد صنف مطابق للبحث.', 'No matching items found.')}
                  </Text>
                ) : (
                  <View style={{ gap: 8 }}>
                    <View style={styles.productsWrap}>
                      {filteredProducts.map((p) => {
                        const inCart = cart.find((l) => l.product.id === p.id);
                        return (
                          <Pressable
                            key={p.id}
                            onPress={() => addToCart(p)}
                            style={[
                              styles.prodChip,
                              {
                                backgroundColor: inCart ? colors.primarySoft : colors.surfaceAlt,
                                borderColor: inCart ? colors.primary : colors.border,
                              },
                            ]}
                          >
                            <Text style={[styles.prodChipName, { color: colors.text }]} numberOfLines={1}>
                              {p.name}
                            </Text>
                            <Text style={[styles.prodChipPrice, { color: colors.textMuted }]}>
                              {formatMoney(p.salePrice, currency)}
                              {p.type === 'product'
                                ? tr(language, ` • متاح ${p.stockQty}`, ` • ${p.stockQty} left`)
                                : tr(language, ' • خدمة', ' • Service')}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                    {!productSearch.trim() && showAllProducts ? (
                      <Pressable onPress={() => setShowAllProducts(false)} style={{ alignItems: 'center', paddingVertical: 4 }}>
                        <Text style={{ fontSize: 11, fontWeight: '700', color: colors.textMuted }}>
                          {tr(language, 'إخفاء القائمة ▲', 'Hide list ▲')}
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>
                )}
              </>
            )}

            {cart.length > 0 ? (
              <View style={[styles.cartBox, { borderTopColor: colors.border }]}>
                {cart.map((line) => (
                  <View key={line.product.id} style={styles.cartRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.cartName, { color: colors.text }]}>{line.product.name}</Text>
                      <Text style={{ fontSize: 12, color: colors.textMuted }}>
                        {formatMoney(line.product.salePrice, currency)} × {line.quantity} ={' '}
                        {formatMoney(line.product.salePrice * line.quantity, currency)}
                      </Text>
                    </View>
                    <View style={styles.qtyControls}>
                      <Pressable
                        onPress={() => changeQty(line.product.id, -1)}
                        style={[styles.qtyBtn, { backgroundColor: colors.surfaceAlt }]}
                      >
                        <Minus size={14} color={colors.text} />
                      </Pressable>
                      <Text style={[styles.qtyVal, { color: colors.text }]}>{line.quantity}</Text>
                      <Pressable
                        onPress={() => changeQty(line.product.id, 1)}
                        style={[styles.qtyBtn, { backgroundColor: colors.surfaceAlt }]}
                      >
                        <Plus size={14} color={colors.text} />
                      </Pressable>
                    </View>
                  </View>
                ))}
              </View>
            ) : null}
          </View>

          {/* الدفع والشحن والخصم */}
          <View style={cardStyle}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>
              {tr(language, 'حالة وطريقة الدفع', 'Payment Status & Method')}
            </Text>
            <View style={styles.chipRow}>
              {PAYMENT_TYPES.map((pt) => {
                const active = paymentType === pt;
                return (
                  <Pressable
                    key={pt}
                    onPress={() => setPaymentType(pt)}
                    style={[
                      styles.choiceChip,
                      { backgroundColor: active ? colors.primary : colors.surfaceAlt },
                    ]}
                  >
                    <Text
                      style={[
                        styles.choiceText,
                        { color: active ? colors.textInverse : colors.textSecondary },
                      ]}
                    >
                      {getPaymentTypeLabel(pt, language)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {paymentType === 'deposit' ? (
              <View style={styles.field}>
                <Text style={[styles.label, { color: colors.textSecondary }]}>
                  {tr(language, 'مبلغ العربون المدفوع', 'Deposit Paid')}
                </Text>
                <TextInput
                  value={depositInput}
                  onChangeText={setDepositInput}
                  keyboardType="decimal-pad"
                  placeholder="0"
                  placeholderTextColor={colors.textMuted}
                  style={inputStyle}
                />
              </View>
            ) : null}

            <Text style={[styles.label, { color: colors.textSecondary }]}>
              {tr(language, 'طريقة الدفع', 'Payment Method')}
            </Text>
            <View style={styles.chipRow}>
              {PAYMENT_METHODS.map((pm) => {
                const active = paymentMethod === pm;
                return (
                  <Pressable
                    key={pm}
                    onPress={() => setPaymentMethod(pm)}
                    style={[
                      styles.choiceChip,
                      { backgroundColor: active ? colors.primary : colors.surfaceAlt },
                    ]}
                  >
                    <Text
                      style={[
                        styles.choiceText,
                        { color: active ? colors.textInverse : colors.textSecondary },
                      ]}
                    >
                      {getPaymentMethodLabel(pm, language)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {!isQuote && paymentType === 'deposit' ? (
              <View
                style={{
                  borderWidth: 1,
                  borderColor: paymentDueDate ? colors.primary : colors.border,
                  backgroundColor: paymentDueDate ? colors.primarySoft : colors.surfaceAlt,
                  borderRadius: RADIUS.md,
                  padding: 10,
                  gap: 8,
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <Text style={{ fontSize: 12, fontWeight: '800', color: colors.text }}>
                    {tr(
                      language,
                      '🔔 تذكير موعد سداد المتبقي (اختياري)',
                      '🔔 Payment Due Reminder (optional)'
                    )}
                  </Text>
                  {paymentDueDate ? (
                    <Pressable
                      onPress={() => setPaymentDueDate('')}
                      style={{
                        paddingHorizontal: 8,
                        paddingVertical: 3,
                        borderRadius: RADIUS.full,
                        backgroundColor: colors.dangerBg,
                      }}
                    >
                      <Text style={{ fontSize: 11, fontWeight: '800', color: colors.danger }}>
                        {tr(language, '✕ إلغاء التذكير', '✕ Clear')}
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                  {[
                    { label: tr(language, 'اليوم', 'Today'), days: 0 },
                    { label: tr(language, 'بعد 3 أيام', 'In 3 days'), days: 3 },
                    { label: tr(language, 'بعد أسبوع', 'In 1 week'), days: 7 },
                    { label: tr(language, 'بعد أسبوعين', 'In 2 weeks'), days: 14 },
                    { label: tr(language, 'بعد شهر', 'In 1 month'), days: 30 },
                  ].map((opt) => {
                    const target = new Date(Date.now() + opt.days * 86400000)
                      .toISOString()
                      .slice(0, 10);
                    const active = paymentDueDate === target;
                    return (
                      <Pressable
                        key={opt.days}
                        onPress={() => setPaymentDueDate(active ? '' : target)}
                        style={{
                          paddingHorizontal: 10,
                          paddingVertical: 5,
                          borderRadius: RADIUS.full,
                          backgroundColor: active ? colors.primary : colors.surface,
                          borderWidth: 1,
                          borderColor: active ? colors.primary : colors.border,
                        }}
                      >
                        <Text
                          style={{
                            fontSize: 11,
                            fontWeight: '700',
                            color: active ? colors.textInverse : colors.textSecondary,
                          }}
                        >
                          {opt.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
                <TextInput
                  value={paymentDueDate}
                  onChangeText={setPaymentDueDate}
                  placeholder={tr(
                    language,
                    '📅 اضغط هنا لاختيار تاريخ مخصص (YYYY-MM-DD)',
                    '📅 Enter custom date (YYYY-MM-DD)'
                  )}
                  placeholderTextColor={colors.textMuted}
                  style={[inputStyle, { paddingVertical: 8, textAlign: 'center', width: '90%', alignSelf: 'center' }]}
                />
              </View>
            ) : null}

            <View style={styles.twoCol}>
              <View style={[styles.field, { flex: 1 }]}>
                <Text style={[styles.label, { color: colors.textSecondary }]}>
                  {tr(language, 'مصاريف الشحن', 'Shipping Fee')}
                </Text>
                <TextInput
                  value={shippingInput}
                  onChangeText={setShippingInput}
                  keyboardType="decimal-pad"
                  placeholder="0"
                  placeholderTextColor={colors.textMuted}
                  style={inputStyle}
                />
              </View>
              <View style={[styles.field, { flex: 1 }]}>
                <Text style={[styles.label, { color: colors.textSecondary }]}>
                  {tr(language, 'خصم للعميل', 'Discount')}
                </Text>
                <TextInput
                  value={discountInput}
                  onChangeText={setDiscountInput}
                  keyboardType="decimal-pad"
                  placeholder="0"
                  placeholderTextColor={colors.textMuted}
                  style={inputStyle}
                />
              </View>
            </View>

            {settings?.loyaltyEnabled && activeVouchers.length > 0 ? (
              <View
                style={{
                  borderWidth: 1,
                  borderColor: selectedVoucher ? colors.primary : colors.border,
                  backgroundColor: selectedVoucher ? colors.primarySoft : colors.surfaceAlt,
                  borderRadius: RADIUS.md,
                  padding: 10,
                  gap: 6,
                }}
              >
                <Text style={{ fontSize: 12, fontWeight: '800', color: colors.text }}>
                  {tr(language, '🎁 فاوتشر ولاء متاح للعميل', '🎁 Loyalty Voucher Available')}
                </Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                  {activeVouchers.map((v) => {
                    const active = selectedVoucher?.id === v.id;
                    return (
                      <Pressable
                        key={v.id}
                        onPress={() => setSelectedVoucher(active ? null : v)}
                        style={{
                          paddingHorizontal: 10,
                          paddingVertical: 5,
                          borderRadius: RADIUS.full,
                          backgroundColor: active ? colors.primary : colors.surface,
                          borderWidth: 1,
                          borderColor: active ? colors.primary : colors.border,
                        }}
                      >
                        <Text
                          style={{
                            fontSize: 11,
                            fontWeight: '700',
                            color: active ? colors.textInverse : colors.textSecondary,
                          }}
                        >
                          {v.code} (-{formatMoney(v.discountAmount, currency)})
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>
            ) : null}

            {isQuote ? (
              <View
                style={{
                  borderWidth: 1,
                  borderColor: quoteValidityEnabled ? colors.primary : colors.border,
                  backgroundColor: quoteValidityEnabled ? colors.primarySoft : colors.surfaceAlt,
                  borderRadius: RADIUS.md,
                  padding: 12,
                  gap: 8,
                }}
              >
                <Pressable
                  onPress={() => setQuoteValidityEnabled((v) => !v)}
                  style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
                >
                  <Text style={{ fontSize: 13, fontWeight: '800', color: colors.text }}>
                    {tr(
                      language,
                      'إضافة مدة صلاحية للعرض (العرض ساري إلى)',
                      'Add quote validity period'
                    )}
                  </Text>
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '800',
                      color: quoteValidityEnabled ? colors.primary : colors.textMuted,
                    }}
                  >
                    {quoteValidityEnabled
                      ? tr(language, 'مفعل ✓', 'On ✓')
                      : tr(language, 'إلغاء / غير مفعل', 'Off')}
                  </Text>
                </Pressable>
                {quoteValidityEnabled ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Text style={{ fontSize: 12, fontWeight: '700', color: colors.textSecondary }}>
                      {tr(language, 'عدد الأيام:', 'Days:')}
                    </Text>
                    <TextInput
                      value={quoteValidDaysInput}
                      onChangeText={setQuoteValidDaysInput}
                      keyboardType="number-pad"
                      placeholder="0"
                      placeholderTextColor={colors.textMuted}
                      style={[inputStyle, { flex: 1, paddingVertical: 8 }]}
                    />
                  </View>
                ) : null}
              </View>
            ) : null}

            <TextInput
              value={notes}
              onChangeText={setNotes}
              placeholder={tr(language, 'ملاحظات على الطلب (اختياري)', 'Order notes (optional)')}
              placeholderTextColor={colors.textMuted}
              style={inputStyle}
            />
          </View>

          {/* ملخص الطلب وصافي الربح المتوقع قبل الحفظ */}
          <View
            style={[
              styles.summaryCard,
              { backgroundColor: colors.primarySoft, borderColor: colors.primaryLight },
            ]}
          >
            <View style={styles.sumRow}>
              <Text style={[styles.sumLabel, { color: colors.textSecondary }]}>
                {tr(language, 'الإجمالي النهائي', 'Final Total')}
              </Text>
              <Text style={[styles.sumGrand, { color: colors.primary }]}>
                {formatMoney(totals.totalAmount, currency)}
              </Text>
            </View>
            <View style={styles.sumRow}>
              <Text style={[styles.sumLabel, { color: colors.textSecondary }]}>
                {tr(language, 'المدفوع الآن', 'Paid Now')}
              </Text>
              <Text style={[styles.sumVal, { color: colors.text }]}>
                {formatMoney(totals.paidAmount, currency)}
              </Text>
            </View>
            <View style={styles.sumRow}>
              <Text style={[styles.sumLabel, { color: colors.textSecondary }]}>
                {tr(language, 'المتبقي على العميل', 'Remaining Balance')}
              </Text>
              <Text style={[styles.sumVal, { color: colors.warning }]}>
                {formatMoney(totals.remainingAmount, currency)}
              </Text>
            </View>
            <View style={[styles.sumDivider, { backgroundColor: colors.border }]} />
            <View style={styles.sumRow}>
              <Text style={[styles.sumProfitLabel, { color: colors.text }]}>
                {tr(language, 'صافي الربح المتوقع من الطلب', 'Expected Net Profit')}
              </Text>
              <Text
                style={[
                  styles.sumProfitVal,
                  { color: totals.expectedProfit >= 0 ? colors.success : colors.danger },
                ]}
              >
                {formatMoney(totals.expectedProfit, currency)}
              </Text>
            </View>
          </View>

          <Pressable
            onPress={handleSave}
            disabled={saving}
            style={[styles.submitBtn, { backgroundColor: colors.primary }, saving && { opacity: 0.6 }]}
          >
            <ShoppingBag size={18} color={colors.textInverse} />
            <Text style={[styles.submitBtnText, { color: colors.textInverse }]}>
              {saving
                ? tr(language, 'جاري الحفظ...', 'Saving...')
                : isQuote
                  ? tr(language, 'حفظ عرض السعر', 'Save Price Quote')
                  : tr(language, 'تأكيد الطلب وخصم المخزون', 'Confirm Order & Deduct Stock')}
            </Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* مودال اختيار عميل */}
      <AppModal
        visible={customerPickerOpen}
        title={tr(language, 'اختر عميل', 'Select Customer')}
        onClose={() => {
          setCustomerPickerOpen(false);
          setCustomerSearch('');
        }}
      >
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            borderWidth: 1,
            borderRadius: RADIUS.md,
            paddingHorizontal: SPACING.md,
            paddingVertical: 8,
            backgroundColor: colors.surfaceAlt,
            borderColor: colors.borderStrong,
            marginBottom: 8,
          }}
        >
          <Search size={16} color={colors.textMuted} />
          <TextInput
            value={customerSearch}
            onChangeText={setCustomerSearch}
            placeholder={tr(
              language,
              'ابحث باسم العميل أو رقم الجوال...',
              'Search by name or phone...'
            )}
            placeholderTextColor={colors.textMuted}
            style={{
              flex: 1,
              fontSize: 14,
              color: colors.text,
              textAlign: language === 'en' ? 'left' : 'right',
            }}
          />
        </View>
        {filteredCustomers.length === 0 ? (
          <Text style={{ textAlign: 'center', color: colors.textMuted, paddingVertical: 16, fontSize: 13 }}>
            {tr(language, 'لا يوجد عميل مطابق للبحث.', 'No matching customer found.')}
          </Text>
        ) : (
          filteredCustomers.map((c) => (
            <Pressable
              key={c.id}
              onPress={() => {
                setSelectedCustomer(c);
                setCustomerName(c.name);
                setCustomerPhone(c.phone);
                setCustomerPickerOpen(false);
                setCustomerSearch('');
              }}
              style={[styles.customerPickRow, { borderBottomColor: colors.border }]}
            >
              <View style={{ flex: 1 }}>
                <Text style={[styles.cartName, { color: colors.text }]}>{c.name}</Text>
                <Text style={{ fontSize: 12, color: colors.textMuted }}>
                  {c.phone || tr(language, 'بدون رقم', 'No phone')}
                  {c.returnCount >= 2
                    ? tr(language, ` • ⚠️ ${c.returnCount} مرتجعات`, ` • ⚠️ ${c.returnCount} returns`)
                    : ''}
                </Text>
              </View>
              {selectedCustomer?.id === c.id ? <Check size={18} color={colors.primary} /> : null}
            </Pressable>
          ))
        )}
      </AppModal>

      {/* مودال إضافة منتج/خدمة سريعة من نفس الشاشة */}
      <AppModal
        visible={quickAddOpen}
        title={tr(language, 'إضافة منتج أو خدمة سريعة', 'Quick Add Product / Service')}
        onClose={() => setQuickAddOpen(false)}
      >
        <View style={styles.segmentRow}>
          <Pressable
            onPress={() => setQaType('product')}
            style={[
              styles.qaSegBtn,
              { backgroundColor: qaType === 'product' ? colors.primary : colors.surfaceAlt },
            ]}
          >
            <PackagePlus
              size={15}
              color={qaType === 'product' ? colors.textInverse : colors.textSecondary}
            />
            <Text
              style={[
                styles.segmentText,
                { color: qaType === 'product' ? colors.textInverse : colors.textSecondary },
              ]}
            >
              {tr(language, 'منتج بمخزون', 'Stocked Product')}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setQaType('service')}
            style={[
              styles.qaSegBtn,
              { backgroundColor: qaType === 'service' ? colors.primary : colors.surfaceAlt },
            ]}
          >
            <Sparkles
              size={15}
              color={qaType === 'service' ? colors.textInverse : colors.textSecondary}
            />
            <Text
              style={[
                styles.segmentText,
                { color: qaType === 'service' ? colors.textInverse : colors.textSecondary },
              ]}
            >
              {tr(language, 'خدمة بدون مخزون', 'Service (no stock)')}
            </Text>
          </Pressable>
        </View>

        <View style={styles.field}>
          <Text style={[styles.label, { color: colors.textSecondary }]}>
            {tr(language, 'الاسم *', 'Name *')}
          </Text>
          <TextInput
            value={qaName}
            onChangeText={setQaName}
            style={inputStyle}
          />
        </View>

        <View style={styles.twoCol}>
          <View style={[styles.field, { flex: 1 }]}>
            <Text style={[styles.label, { color: colors.textSecondary }]}>
              {qaType === 'product'
                ? tr(language, 'تكلفة القطعة الواحدة', 'Unit Cost')
                : tr(language, 'تكلفة الخدمة', 'Service Cost')}
            </Text>
            <TextInput
              value={qaCost}
              onChangeText={setQaCost}
              keyboardType="decimal-pad"
              placeholder="0"
              placeholderTextColor={colors.textMuted}
              style={inputStyle}
            />
          </View>
          <View style={[styles.field, { flex: 1 }]}>
            <Text style={[styles.label, { color: colors.textSecondary }]}>
              {qaType === 'product'
                ? tr(language, 'سعر بيع القطعة الواحدة *', 'Unit Sale Price *')
                : tr(language, 'سعر الخدمة *', 'Service Price *')}
            </Text>
            <TextInput
              value={qaSale}
              onChangeText={setQaSale}
              keyboardType="decimal-pad"
              placeholder="0"
              placeholderTextColor={colors.textMuted}
              style={inputStyle}
            />
          </View>
        </View>

        {qaType === 'product' ? (
          <View style={styles.field}>
            <Text style={[styles.label, { color: colors.textSecondary }]}>
              {tr(language, 'الكمية المتاحة (عدد القطع)', 'Available Qty (units)')}
            </Text>
            <TextInput
              value={qaStock}
              onChangeText={setQaStock}
              keyboardType="number-pad"
              placeholder="0"
              placeholderTextColor={colors.textMuted}
              style={inputStyle}
            />
          </View>
        ) : null}

        {(() => {
          const previewCost = Math.max(0, parseAmount(qaCost));
          const previewSale = Math.max(0, parseAmount(qaSale));
          const previewQty = Math.max(0, Math.floor(parseAmount(qaStock)));
          const previewCapital = previewCost * previewQty;
          const previewUnitProfit = previewSale - previewCost;
          const showPreview =
            (qaType === 'product' && (previewCost > 0 || previewSale > 0)) ||
            (qaType !== 'product' && previewSale > 0);
          if (!showPreview) return null;
          return (
            <View
              style={[
                styles.previewBox,
                { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
              ]}
            >
              {qaType === 'product' ? (
                <>
                  <View style={styles.previewRow}>
                    <Text style={[styles.previewLabel, { color: colors.textSecondary }]}>
                      {tr(language, 'إجمالي رأس المال (التكلفة × العدد)', 'Total Capital (cost × qty)')}
                    </Text>
                    <Text style={[styles.previewValue, { color: colors.text }]}>
                      {formatMoney(previewCapital, currency)}
                      {previewCost > 0 && previewQty > 0
                        ? ` (${formatMoney(previewCost, currency)} × ${previewQty})`
                        : ''}
                    </Text>
                  </View>
                  {previewSale > 0 ? (
                    <View style={styles.previewRow}>
                      <Text style={[styles.previewLabel, { color: colors.textSecondary }]}>
                        {tr(language, 'ربح القطعة الواحدة', 'Profit per Unit')}
                      </Text>
                      <Text
                        style={[
                          styles.previewValue,
                          { color: previewUnitProfit >= 0 ? colors.success : colors.danger },
                        ]}
                      >
                        {formatMoney(previewUnitProfit, currency)}
                      </Text>
                    </View>
                  ) : null}
                </>
              ) : (
                <View style={styles.previewRow}>
                  <Text style={[styles.previewLabel, { color: colors.textSecondary }]}>
                    {tr(language, 'صافي ربح الخدمة', 'Service Net Profit')}
                  </Text>
                  <Text
                    style={[
                      styles.previewValue,
                      { color: previewUnitProfit >= 0 ? colors.success : colors.danger },
                    ]}
                  >
                    {formatMoney(previewUnitProfit, currency)}
                  </Text>
                </View>
              )}
            </View>
          );
        })()}

        <Pressable
          onPress={handleQuickAddSave}
          disabled={qaSaving}
          style={[styles.submitBtn, { backgroundColor: colors.primary }, qaSaving && { opacity: 0.6 }]}
        >
          <Text style={[styles.submitBtnText, { color: colors.textInverse }]}>
            {qaSaving
              ? tr(language, 'جاري الحفظ...', 'Saving...')
              : tr(language, 'حفظ في المخزون وإضافة للطلب مباشرة', 'Save to Inventory & Add to Order')}
          </Text>
        </Pressable>
      </AppModal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: SPACING.lg, gap: SPACING.md, paddingBottom: 40 },
  segmentRow: { flexDirection: 'row', gap: 8 },
  segmentBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    alignItems: 'center',
  },
  qaSegBtn: {
    flex: 1,
    flexDirection: 'row',
    gap: 6,
    paddingVertical: 11,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentText: { fontSize: 12, fontWeight: '700' },
  card: { borderRadius: RADIUS.lg, borderWidth: 1, padding: SPACING.md, gap: 10 },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { fontSize: 15, fontWeight: '800' },
  pickBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
  },
  pickBtnText: { fontSize: 12, fontWeight: '700' },
  returnWarning: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: RADIUS.md,
  },
  returnWarningText: { flex: 1, fontSize: 12, fontWeight: '700' },
  input: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    fontSize: 14,
    textAlign: 'right',
  },
  productsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  prodChip: { width: '48%', borderWidth: 1, borderRadius: RADIUS.md, padding: 10, gap: 4 },
  prodChipName: { fontSize: 13, fontWeight: '800' },
  prodChipPrice: { fontSize: 11, fontWeight: '600' },
  cartBox: { marginTop: 6, borderTopWidth: 1, paddingTop: 8, gap: 8 },
  cartRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cartName: { fontSize: 13, fontWeight: '700' },
  qtyControls: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  qtyBtn: { width: 28, height: 28, borderRadius: RADIUS.full, alignItems: 'center', justifyContent: 'center' },
  qtyVal: { fontSize: 14, fontWeight: '800', minWidth: 20, textAlign: 'center' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choiceChip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: RADIUS.full },
  choiceText: { fontSize: 12, fontWeight: '700' },
  twoCol: { flexDirection: 'row', gap: 10 },
  field: { gap: 5 },
  label: { fontSize: 12, fontWeight: '700' },
  summaryCard: { borderWidth: 1, borderRadius: RADIUS.lg, padding: SPACING.md, gap: 8 },
  sumRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sumLabel: { fontSize: 13 },
  sumVal: { fontSize: 14, fontWeight: '800' },
  sumGrand: { fontSize: 18, fontWeight: '900' },
  sumDivider: { height: 1, marginVertical: 2 },
  sumProfitLabel: { fontSize: 13, fontWeight: '800' },
  sumProfitVal: { fontSize: 16, fontWeight: '900' },
  submitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: RADIUS.md,
    paddingVertical: 15,
  },
  submitBtnText: { fontSize: 15, fontWeight: '800' },
  customerPickRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1 },
  previewBox: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    gap: 6,
  },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  previewLabel: { fontSize: 12, fontWeight: '600', flexShrink: 1 },
  previewValue: { fontSize: 12, fontWeight: '800' },
});
