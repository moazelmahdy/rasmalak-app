import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  AlertTriangle,
  Check,
  Minus,
  Plus,
  ShoppingBag,
  UserPlus,
} from 'lucide-react-native';
import { AppModal } from '@/components/AppModal';
import { ScreenHeader } from '@/components/ScreenHeader';
import { COLORS, RADIUS, SPACING } from '@/config/theme';
import { useApp } from '@/context/AppContext';
import { listCustomers } from '@/db/repositories/customersRepo';
import { countMonthlyOrders, createOrder } from '@/db/repositories/ordersRepo';
import { listProducts } from '@/db/repositories/productsRepo';
import type { Customer, PaymentMethod, PaymentType, Product } from '@/types/models';
import {
  formatMoney,
  PAYMENT_METHOD_LABELS,
  PAYMENT_TYPE_LABELS,
  parseAmount,
} from '@/utils/format';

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
  const { settings, subscription, refreshTick, triggerRefresh } = useApp();
  const currency = settings?.currency ?? 'SAR';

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
  const [shippingInput, setShippingInput] = useState('0');
  const [discountInput, setDiscountInput] = useState('0');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const loadRefs = useCallback(async () => {
    const [cList, pList] = await Promise.all([listCustomers(), listProducts()]);
    setCustomers(cList);
    setProducts(pList);
  }, []);

  useEffect(() => {
    void loadRefs();
  }, [loadRefs, refreshTick]);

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

  const totals = useMemo(() => {
    const subtotal = cart.reduce((s, l) => s + l.product.salePrice * l.quantity, 0);
    const totalCost = cart.reduce((s, l) => s + l.product.costPrice * l.quantity, 0);
    const discount = Math.max(0, parseAmount(discountInput));
    const shipping = Math.max(0, parseAmount(shippingInput));
    const totalAmount = Math.max(0, subtotal - discount + shipping);
    const paidAmount =
      paymentType === 'full'
        ? totalAmount
        : paymentType === 'deposit'
          ? Math.min(totalAmount, Math.max(0, parseAmount(depositInput)))
          : 0;
    const remainingAmount = Math.max(0, totalAmount - paidAmount);
    const expectedProfit = subtotal - discount - totalCost;
    return {
      subtotal,
      totalCost,
      discount,
      shipping,
      totalAmount,
      paidAmount,
      remainingAmount,
      expectedProfit,
    };
  }, [cart, discountInput, shippingInput, paymentType, depositInput]);

  const handleSave = async () => {
    if (!customerName.trim()) {
      Alert.alert('تنبيه', 'اكتب اسم العميل أو اختره من القائمة.');
      return;
    }
    if (cart.length === 0) {
      Alert.alert('تنبيه', 'اختر منتج أو خدمة واحدة على الأقل.');
      return;
    }

    const monthlyLimit = subscription?.limits.maxMonthlyInvoices ?? null;
    if (monthlyLimit !== null) {
      const now = new Date();
      const used = await countMonthlyOrders(now.getFullYear(), now.getMonth() + 1);
      if (used >= monthlyLimit) {
        Alert.alert(
          'وصلت للحد الشهري المجاني',
          `الباقة المجانية تشمل ${monthlyLimit} فواتير شهرياً (الفواتير المحذوفة لا تُخصم). فعّل Pro لفواتير غير محدودة.`
        );
        return;
      }
    }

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
        items: cart.map((line) => ({
          productId: line.product.id,
          itemName: line.product.name,
          itemType: line.product.type,
          quantity: line.quantity,
          unitPrice: line.product.salePrice,
          unitCost: line.product.costPrice,
        })),
      });

      // Reset form
      setCart([]);
      setSelectedCustomer(null);
      setCustomerName('');
      setCustomerPhone('');
      setDepositInput('');
      setDiscountInput('0');
      setShippingInput('0');
      setNotes('');
      triggerRefresh();

      Alert.alert(
        isQuote ? 'تم حفظ عرض السعر' : 'تم تسجيل الطلب بنجاح',
        `رقم السجل #${created.orderNumber}`,
        [
          { text: 'معاينة الإيصال', onPress: () => router.push(`/order/${created.id}`) },
          { text: 'تمام', style: 'cancel' },
        ]
      );
    } catch (err) {
      Alert.alert('تنبيه', err instanceof Error ? err.message : 'تعذر حفظ الطلب.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScreenHeader
        title="طلب أو عرض سعر جديد"
        subtitle="خصم تلقائي من المخزون للمنتجات فقط"
      />

      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        {/* نوع المستند */}
        <View style={styles.segmentRow}>
          <Pressable
            onPress={() => setIsQuote(false)}
            style={[styles.segmentBtn, !isQuote && styles.segmentBtnActive]}
          >
            <Text style={[styles.segmentText, !isQuote && styles.segmentTextActive]}>
              طلب جديد
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setIsQuote(true)}
            style={[styles.segmentBtn, isQuote && styles.segmentBtnActive]}
          >
            <Text style={[styles.segmentText, isQuote && styles.segmentTextActive]}>
              عرض سعر (بدون خصم مخزون)
            </Text>
          </Pressable>
        </View>

        {/* بيانات العميل */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Text style={styles.cardTitle}>بيانات العميل</Text>
            {customers.length > 0 ? (
              <Pressable
                onPress={() => setCustomerPickerOpen(true)}
                style={styles.pickBtn}
              >
                <UserPlus size={14} color={COLORS.primary} />
                <Text style={styles.pickBtnText}>اختر من عملائك</Text>
              </Pressable>
            ) : null}
          </View>

          {selectedCustomer && selectedCustomer.returnCount >= 2 ? (
            <View style={styles.returnWarning}>
              <AlertTriangle size={16} color={COLORS.danger} />
              <Text style={styles.returnWarningText}>
                تنبيه: العميل ده عنده {selectedCustomer.returnCount} مرتجعات سابقة! يُنصح بأخذ عربون قبل الشحن.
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
            placeholder="اسم العميل *"
            style={styles.input}
          />
          <TextInput
            value={customerPhone}
            onChangeText={setCustomerPhone}
            placeholder="رقم التليفون / الواتساب"
            keyboardType="phone-pad"
            style={styles.input}
          />
        </View>

        {/* اختيار المنتجات والخدمات */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Text style={styles.cardTitle}>اختر الأصناف ({products.length})</Text>
            <Pressable onPress={() => router.push('/(tabs)/inventory')}>
              <Text style={styles.linkText}>+ أضف للمخزون</Text>
            </Pressable>
          </View>

          {products.length === 0 ? (
            <Text style={styles.muted}>
              أضف منتجاتك أو خدماتك من تبويب «المخزون» الأول عشان تظهر هنا.
            </Text>
          ) : (
            <View style={styles.productsWrap}>
              {products.map((p) => {
                const inCart = cart.find((l) => l.product.id === p.id);
                return (
                  <Pressable
                    key={p.id}
                    onPress={() => addToCart(p)}
                    style={[styles.prodChip, inCart && styles.prodChipSelected]}
                  >
                    <Text style={styles.prodChipName} numberOfLines={1}>
                      {p.name}
                    </Text>
                    <Text style={styles.prodChipPrice}>
                      {formatMoney(p.salePrice, currency)}
                      {p.type === 'product' ? ` • متاح ${p.stockQty}` : ' • خدمة'}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          )}

          {cart.length > 0 ? (
            <View style={styles.cartBox}>
              {cart.map((line) => (
                <View key={line.product.id} style={styles.cartRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cartName}>{line.product.name}</Text>
                    <Text style={styles.muted}>
                      {formatMoney(line.product.salePrice, currency)} × {line.quantity} ={' '}
                      {formatMoney(line.product.salePrice * line.quantity, currency)}
                    </Text>
                  </View>
                  <View style={styles.qtyControls}>
                    <Pressable
                      onPress={() => changeQty(line.product.id, -1)}
                      style={styles.qtyBtn}
                    >
                      <Minus size={14} color={COLORS.secondary} />
                    </Pressable>
                    <Text style={styles.qtyVal}>{line.quantity}</Text>
                    <Pressable
                      onPress={() => changeQty(line.product.id, 1)}
                      style={styles.qtyBtn}
                    >
                      <Plus size={14} color={COLORS.secondary} />
                    </Pressable>
                  </View>
                </View>
              ))}
            </View>
          ) : null}
        </View>

        {/* الدفع والشحن والخصم */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>حالة وطريقة الدفع</Text>
          <View style={styles.chipRow}>
            {PAYMENT_TYPES.map((pt) => {
              const active = paymentType === pt;
              return (
                <Pressable
                  key={pt}
                  onPress={() => setPaymentType(pt)}
                  style={[styles.choiceChip, active && styles.choiceChipActive]}
                >
                  <Text style={[styles.choiceText, active && styles.choiceTextActive]}>
                    {PAYMENT_TYPE_LABELS[pt]}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {paymentType === 'deposit' ? (
            <View style={styles.field}>
              <Text style={styles.label}>مبلغ العربون المدفوع</Text>
              <TextInput
                value={depositInput}
                onChangeText={setDepositInput}
                keyboardType="decimal-pad"
                placeholder="0"
                style={styles.input}
              />
            </View>
          ) : null}

          <Text style={styles.label}>طريقة الدفع</Text>
          <View style={styles.chipRow}>
            {PAYMENT_METHODS.map((pm) => {
              const active = paymentMethod === pm;
              return (
                <Pressable
                  key={pm}
                  onPress={() => setPaymentMethod(pm)}
                  style={[styles.choiceChip, active && styles.choiceChipActive]}
                >
                  <Text style={[styles.choiceText, active && styles.choiceTextActive]}>
                    {PAYMENT_METHOD_LABELS[pm]}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.twoCol}>
            <View style={[styles.field, { flex: 1 }]}>
              <Text style={styles.label}>مصاريف الشحن</Text>
              <TextInput
                value={shippingInput}
                onChangeText={setShippingInput}
                keyboardType="decimal-pad"
                placeholder="0"
                style={styles.input}
              />
            </View>
            <View style={[styles.field, { flex: 1 }]}>
              <Text style={styles.label}>خصم للعميل</Text>
              <TextInput
                value={discountInput}
                onChangeText={setDiscountInput}
                keyboardType="decimal-pad"
                placeholder="0"
                style={styles.input}
              />
            </View>
          </View>

          <TextInput
            value={notes}
            onChangeText={setNotes}
            placeholder="ملاحظات على الطلب (اختياري)"
            style={styles.input}
          />
        </View>

        {/* ملخص الطلب وصافي الربح المتوقع قبل الحفظ */}
        <View style={styles.summaryCard}>
          <View style={styles.sumRow}>
            <Text style={styles.sumLabel}>الإجمالي النهائي</Text>
            <Text style={styles.sumGrand}>{formatMoney(totals.totalAmount, currency)}</Text>
          </View>
          <View style={styles.sumRow}>
            <Text style={styles.sumLabel}>المدفوع الآن</Text>
            <Text style={styles.sumVal}>{formatMoney(totals.paidAmount, currency)}</Text>
          </View>
          <View style={styles.sumRow}>
            <Text style={styles.sumLabel}>المتبقي على العميل</Text>
            <Text style={[styles.sumVal, { color: COLORS.warning }]}>
              {formatMoney(totals.remainingAmount, currency)}
            </Text>
          </View>
          <View style={styles.sumDivider} />
          <View style={styles.sumRow}>
            <Text style={styles.sumProfitLabel}>صافي الربح المتوقع من الطلب</Text>
            <Text
              style={[
                styles.sumProfitVal,
                { color: totals.expectedProfit >= 0 ? COLORS.success : COLORS.danger },
              ]}
            >
              {formatMoney(totals.expectedProfit, currency)}
            </Text>
          </View>
        </View>

        <Pressable
          onPress={handleSave}
          disabled={saving}
          style={[styles.submitBtn, saving && { opacity: 0.6 }]}
        >
          <ShoppingBag size={18} color={COLORS.textInverse} />
          <Text style={styles.submitBtnText}>
            {saving
              ? 'جاري الحفظ...'
              : isQuote
                ? 'حفظ عرض السعر'
                : 'تأكيد الطلب وخصم المخزون'}
          </Text>
        </Pressable>
      </ScrollView>

      {/* مودال اختيار عميل */}
      <AppModal
        visible={customerPickerOpen}
        title="اختر عميل"
        onClose={() => setCustomerPickerOpen(false)}
      >
        {customers.map((c) => (
          <Pressable
            key={c.id}
            onPress={() => {
              setSelectedCustomer(c);
              setCustomerName(c.name);
              setCustomerPhone(c.phone);
              setCustomerPickerOpen(false);
            }}
            style={styles.customerPickRow}
          >
            <View style={{ flex: 1 }}>
              <Text style={styles.cartName}>{c.name}</Text>
              <Text style={styles.muted}>
                {c.phone || 'بدون رقم'}
                {c.returnCount >= 2 ? ` • ⚠️ ${c.returnCount} مرتجعات` : ''}
              </Text>
            </View>
            {selectedCustomer?.id === c.id ? <Check size={18} color={COLORS.primary} /> : null}
          </Pressable>
        ))}
      </AppModal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  scroll: { padding: SPACING.lg, gap: SPACING.md, paddingBottom: 40 },
  segmentRow: { flexDirection: 'row', gap: 8 },
  segmentBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  segmentBtnActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  segmentText: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary },
  segmentTextActive: { color: COLORS.textInverse },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
    gap: 10,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardTitle: { fontSize: 15, fontWeight: '800', color: COLORS.text },
  pickBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.primarySoft,
  },
  pickBtnText: { fontSize: 12, fontWeight: '700', color: COLORS.primary },
  linkText: { fontSize: 12, fontWeight: '700', color: COLORS.primary },
  returnWarning: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.dangerBg,
    padding: 10,
    borderRadius: RADIUS.md,
  },
  returnWarningText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.danger,
  },
  input: {
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    fontSize: 14,
    color: COLORS.text,
    textAlign: 'right',
  },
  productsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  prodChip: {
    width: '48%',
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    padding: 10,
    gap: 4,
  },
  prodChipSelected: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primarySoft,
  },
  prodChipName: { fontSize: 13, fontWeight: '800', color: COLORS.text },
  prodChipPrice: { fontSize: 11, color: COLORS.textMuted, fontWeight: '600' },
  cartBox: {
    marginTop: 6,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingTop: 8,
    gap: 8,
  },
  cartRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  cartName: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  qtyControls: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  qtyBtn: {
    width: 28,
    height: 28,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyVal: { fontSize: 14, fontWeight: '800', color: COLORS.text, minWidth: 20, textAlign: 'center' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choiceChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.surfaceAlt,
  },
  choiceChipActive: { backgroundColor: COLORS.primary },
  choiceText: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary },
  choiceTextActive: { color: COLORS.textInverse },
  twoCol: { flexDirection: 'row', gap: 10 },
  field: { gap: 5 },
  label: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary },
  muted: { fontSize: 12, color: COLORS.textMuted },
  summaryCard: {
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: COLORS.primaryLight,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    gap: 8,
  },
  sumRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sumLabel: { fontSize: 13, color: COLORS.textSecondary },
  sumVal: { fontSize: 14, fontWeight: '800', color: COLORS.text },
  sumGrand: { fontSize: 18, fontWeight: '900', color: COLORS.primary },
  sumDivider: { height: 1, backgroundColor: COLORS.primaryLight, marginVertical: 2 },
  sumProfitLabel: { fontSize: 13, fontWeight: '800', color: COLORS.text },
  sumProfitVal: { fontSize: 16, fontWeight: '900' },
  submitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.md,
    paddingVertical: 15,
  },
  submitBtnText: { color: COLORS.textInverse, fontSize: 15, fontWeight: '800' },
  customerPickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.surfaceAlt,
  },
});
