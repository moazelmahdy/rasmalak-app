import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  AlertTriangle,
  ArrowDownToLine,
  Box,
  Calculator,
  History,
  PackagePlus,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react-native';
import { AppModal } from '@/components/AppModal';
import { EmptyState } from '@/components/EmptyState';
import { PricingCalculatorModal } from '@/components/PricingCalculatorModal';
import { ScreenHeader } from '@/components/ScreenHeader';
import { StatusBadge } from '@/components/StatusBadge';
import { COLORS, RADIUS, SPACING } from '@/config/theme';
import { useApp } from '@/context/AppContext';
import {
  archiveProduct,
  createProduct,
  getActiveCatalogCount,
  getInventorySummary,
  listProducts,
  listRecentStockMovements,
  restockProduct,
  type InventoryFilter,
} from '@/db/repositories/productsRepo';
import type { CatalogItemType, InventorySummary, Product, StockMovement } from '@/types/models';
import { formatDateTime, formatMoney, formatNumber, parseAmount } from '@/utils/format';

const FILTERS: { key: InventoryFilter; label: string }[] = [
  { key: 'all', label: 'الكل' },
  { key: 'product', label: 'منتجات بمخزون' },
  { key: 'service', label: 'خدمات' },
  { key: 'low_stock', label: 'قارب على النفاد' },
];

const MOVEMENT_LABELS: Record<StockMovement['movementType'], string> = {
  initial: 'رصيد افتتاحي',
  restock: 'توريد كمية',
  sale: 'خصم بيع',
  return: 'مرتجع للمخزون',
  adjustment: 'تعديل مخزون',
};

export default function InventoryScreen() {
  const { settings, subscription, refreshTick, triggerRefresh } = useApp();
  const currency = settings?.currency ?? 'SAR';

  const [filter, setFilter] = useState<InventoryFilter>('all');
  const [search, setSearch] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const [summary, setSummary] = useState<InventorySummary | null>(null);
  const [items, setItems] = useState<Product[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);

  // Modals
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [calcModalOpen, setCalcModalOpen] = useState(false);
  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [restockTarget, setRestockTarget] = useState<Product | null>(null);

  // Add form state
  const [itemType, setItemType] = useState<CatalogItemType>('product');
  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [costPrice, setCostPrice] = useState('');
  const [salePrice, setSalePrice] = useState('');
  const [stockQty, setStockQty] = useState('1');
  const [lowThreshold, setLowThreshold] = useState('3');
  const [savingAdd, setSavingAdd] = useState(false);

  // Restock form state
  const [addQty, setAddQty] = useState('10');
  const [newCost, setNewCost] = useState('');
  const [restockNote, setRestockNote] = useState('');
  const [savingRestock, setSavingRestock] = useState(false);

  const loadData = useCallback(async () => {
    const [sum, list, mov] = await Promise.all([
      getInventorySummary(),
      listProducts({ filter, search }),
      listRecentStockMovements(20),
    ]);
    setSummary(sum);
    setItems(list);
    setMovements(mov);
  }, [filter, search]);

  useEffect(() => {
    void loadData();
  }, [loadData, refreshTick]);

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await loadData();
    } finally {
      setRefreshing(false);
    }
  };

  const openAddModal = async () => {
    const limit = subscription?.limits.maxCatalogItems ?? null;
    if (limit !== null) {
      const currentCount = await getActiveCatalogCount();
      if (currentCount >= limit) {
        Alert.alert(
          'وصلت للحد المجاني',
          `الباقة المجانية تسمح بـ ${limit} منتجات/خدمات. فعّل باقة Pro لإضافة عدد غير محدود.`
        );
        return;
      }
    }
    setItemType('product');
    setName('');
    setSku('');
    setCostPrice('');
    setSalePrice('');
    setStockQty('1');
    setLowThreshold('3');
    setAddModalOpen(true);
  };

  const handleAddItem = async () => {
    if (!name.trim()) {
      Alert.alert('تنبيه', 'اكتب اسم المنتج أو الخدمة.');
      return;
    }
    const cost = parseAmount(costPrice);
    const sale = parseAmount(salePrice);
    if (sale <= 0) {
      Alert.alert('تنبيه', 'اكتب سعر بيع أكبر من صفر.');
      return;
    }

    setSavingAdd(true);
    try {
      await createProduct({
        name,
        type: itemType,
        sku,
        costPrice: cost,
        salePrice: sale,
        stockQty: itemType === 'product' ? Math.max(0, Math.floor(parseAmount(stockQty))) : 0,
        lowStockThreshold:
          itemType === 'product' ? Math.max(0, Math.floor(parseAmount(lowThreshold))) : 0,
      });
      setAddModalOpen(false);
      triggerRefresh();
    } catch (err) {
      Alert.alert('خطأ', err instanceof Error ? err.message : 'تعذر إضافة الصنف.');
    } finally {
      setSavingAdd(false);
    }
  };

  const openRestockModal = (product: Product) => {
    setRestockTarget(product);
    setAddQty('10');
    setNewCost(String(product.costPrice));
    setRestockNote('');
  };

  const handleRestock = async () => {
    if (!restockTarget) return;
    const qty = Math.floor(parseAmount(addQty));
    if (qty <= 0) {
      Alert.alert('تنبيه', 'اكتب كمية توريد أكبر من صفر.');
      return;
    }
    const parsedCost = newCost.trim() ? parseAmount(newCost) : undefined;

    setSavingRestock(true);
    try {
      await restockProduct({
        productId: restockTarget.id,
        addQuantity: qty,
        newCostPrice: parsedCost,
        note: restockNote,
      });
      setRestockTarget(null);
      triggerRefresh();
    } catch (err) {
      Alert.alert('خطأ', err instanceof Error ? err.message : 'تعذر توريد الكمية.');
    } finally {
      setSavingRestock(false);
    }
  };

  const handleArchive = (product: Product) => {
    Alert.alert(
      'حذف الصنف',
      `هل تريد حذف "${product.name}" من المخزون؟ (الفواتير السابقة هتفضل محفوظة زي ما هي).`,
      [
        { text: 'إلغاء', style: 'cancel' },
        {
          text: 'حذف',
          style: 'destructive',
          onPress: async () => {
            await archiveProduct(product.id);
            triggerRefresh();
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScreenHeader
        title="المخزون والخدمات"
        subtitle={`${summary?.totalProducts ?? 0} منتج • ${summary?.totalServices ?? 0} خدمة`}
        rightSlot={
          <Pressable
            onPress={() => setCalcModalOpen(true)}
            style={styles.calcHeaderBtn}
            accessibilityLabel="حاسبة التسعير"
          >
            <Calculator size={16} color={COLORS.primary} />
            <Text style={styles.calcHeaderText}>التسعير</Text>
          </Pressable>
        }
      />

      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {/* كارت توتال رأس المال في المخزون */}
        <View style={styles.capitalCard}>
          <View style={styles.capitalHeader}>
            <Text style={styles.capitalTitle}>توتال رأس المال في المخزون (بالتكلفة)</Text>
            <Text style={styles.unitsBadge}>{formatNumber(summary?.totalUnits ?? 0)} قطعة</Text>
          </View>
          <Text style={styles.capitalValue}>
            {formatMoney(summary?.totalCostValue ?? 0, currency)}
          </Text>

          <View style={styles.capitalSubRow}>
            <View style={styles.capitalSubBox}>
              <Text style={styles.subLabel}>إجمالي قيمة البيع</Text>
              <Text style={styles.subVal}>
                {formatMoney(summary?.totalRetailValue ?? 0, currency)}
              </Text>
            </View>
            <View style={styles.capitalSubBox}>
              <Text style={styles.subLabel}>المكسب المتوقع</Text>
              <Text style={[styles.subVal, { color: COLORS.primaryLight }]}>
                {formatMoney(summary?.expectedProfit ?? 0, currency)}
              </Text>
            </View>
          </View>

          {summary?.lastMovement ? (
            <Pressable
              onPress={() => setHistoryModalOpen(true)}
              style={styles.lastMovementBar}
            >
              <History size={14} color={COLORS.primaryLight} />
              <Text style={styles.lastMovementText} numberOfLines={1}>
                آخر حركة: {MOVEMENT_LABELS[summary.lastMovement.movementType]} (
                {summary.lastMovement.quantityDelta > 0
                  ? `+${summary.lastMovement.quantityDelta}`
                  : summary.lastMovement.quantityDelta}
                ) • {summary.lastMovement.productName ?? 'منتج'}
              </Text>
            </Pressable>
          ) : null}
        </View>

        {/* تنبيه المخزون القارب على النفاد */}
        {(summary?.lowStockCount ?? 0) > 0 ? (
          <Pressable
            onPress={() => setFilter(filter === 'low_stock' ? 'all' : 'low_stock')}
            style={styles.lowStockAlert}
          >
            <AlertTriangle size={18} color={COLORS.warning} />
            <Text style={styles.lowStockText}>
              عندك {summary?.lowStockCount} منتج قارب على النفاد — اضغط للعرض والتوريد
            </Text>
          </Pressable>
        ) : null}

        {/* زر إضافة منتج أو خدمة + زر حاسبة التسعير */}
        <View style={styles.actionRow}>
          <Pressable onPress={openAddModal} style={styles.addMainBtn}>
            <Plus size={18} color={COLORS.textInverse} />
            <Text style={styles.addMainBtnText}>إضافة منتج أو خدمة جديدة</Text>
          </Pressable>
        </View>

        {/* بحث وفلاتر */}
        <View style={styles.searchBox}>
          <Search size={17} color={COLORS.textMuted} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="ابحث باسم المنتج أو الكود..."
            placeholderTextColor={COLORS.textMuted}
            style={styles.searchInput}
          />
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterStrip}
        >
          {FILTERS.map((f) => {
            const active = filter === f.key;
            return (
              <Pressable
                key={f.key}
                onPress={() => setFilter(f.key)}
                style={[styles.filterChip, active && styles.filterChipActive]}
              >
                <Text style={[styles.filterText, active && styles.filterTextActive]}>
                  {f.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* قائمة المنتجات والخدمات */}
        {items.length === 0 ? (
          <EmptyState
            icon={<Box size={28} color={COLORS.primary} />}
            title="المخزون فاضي حالياً"
            description="أضف منتجاتك أو خدماتك عشان تحسب رأس مالك وتخصم الكميات تلقائياً مع كل طلب."
            actionLabel="+ إضافة أول منتج أو خدمة"
            onAction={openAddModal}
          />
        ) : (
          <View style={styles.list}>
            {items.map((item) => {
              const isProduct = item.type === 'product';
              const isLow = isProduct && item.stockQty <= item.lowStockThreshold;
              const unitProfit = item.salePrice - item.costPrice;

              return (
                <View key={item.id} style={styles.itemCard}>
                  <View style={styles.itemTop}>
                    <View style={{ flex: 1, gap: 4 }}>
                      <View style={styles.titleLine}>
                        <Text style={styles.itemName}>{item.name}</Text>
                        <StatusBadge
                          label={isProduct ? 'منتج' : 'خدمة'}
                          tone={isProduct ? 'info' : 'purple'}
                        />
                        {isLow ? <StatusBadge label="قارب ينفد" tone="warning" /> : null}
                      </View>
                      {item.sku ? <Text style={styles.skuText}>كود: {item.sku}</Text> : null}
                    </View>

                    <Pressable
                      onPress={() => handleArchive(item)}
                      style={styles.trashBtn}
                      accessibilityLabel="حذف"
                    >
                      <Trash2 size={16} color={COLORS.textMuted} />
                    </Pressable>
                  </View>

                  <View style={styles.metricsRow}>
                    <View style={styles.metricCell}>
                      <Text style={styles.metricLabel}>التكلفة</Text>
                      <Text style={styles.metricVal}>
                        {formatMoney(item.costPrice, currency)}
                      </Text>
                    </View>
                    <View style={styles.metricCell}>
                      <Text style={styles.metricLabel}>سعر البيع</Text>
                      <Text style={styles.metricVal}>
                        {formatMoney(item.salePrice, currency)}
                      </Text>
                    </View>
                    <View style={styles.metricCell}>
                      <Text style={styles.metricLabel}>ربح القطعة</Text>
                      <Text
                        style={[
                          styles.metricVal,
                          { color: unitProfit >= 0 ? COLORS.success : COLORS.danger },
                        ]}
                      >
                        {formatMoney(unitProfit, currency)}
                      </Text>
                    </View>
                    <View style={styles.metricCell}>
                      <Text style={styles.metricLabel}>الرصيد</Text>
                      <Text
                        style={[
                          styles.metricVal,
                          isLow && { color: COLORS.danger },
                        ]}
                      >
                        {isProduct ? `${item.stockQty} قطعة` : 'مفتوح'}
                      </Text>
                    </View>
                  </View>

                  {isProduct ? (
                    <View style={styles.itemFooter}>
                      <Text style={styles.stockValueText}>
                        قيمة المخزون: {formatMoney(item.stockQty * item.costPrice, currency)}
                      </Text>
                      <Pressable
                        onPress={() => openRestockModal(item)}
                        style={styles.restockBtn}
                      >
                        <ArrowDownToLine size={14} color={COLORS.primary} />
                        <Text style={styles.restockBtnText}>+ توريد كمية</Text>
                      </Pressable>
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>

      {/* مودال إضافة منتج أو خدمة */}
      <AppModal
        visible={addModalOpen}
        title="إضافة منتج أو خدمة جديدة"
        onClose={() => setAddModalOpen(false)}
      >
        <View style={styles.segmentRow}>
          <Pressable
            onPress={() => setItemType('product')}
            style={[styles.segmentBtn, itemType === 'product' && styles.segmentBtnActive]}
          >
            <PackagePlus
              size={16}
              color={itemType === 'product' ? COLORS.textInverse : COLORS.textSecondary}
            />
            <Text
              style={[
                styles.segmentText,
                itemType === 'product' && styles.segmentTextActive,
              ]}
            >
              منتج بمخزون
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setItemType('service')}
            style={[styles.segmentBtn, itemType === 'service' && styles.segmentBtnActive]}
          >
            <Sparkles
              size={16}
              color={itemType === 'service' ? COLORS.textInverse : COLORS.textSecondary}
            />
            <Text
              style={[
                styles.segmentText,
                itemType === 'service' && styles.segmentTextActive,
              ]}
            >
              خدمة بدون مخزون
            </Text>
          </Pressable>
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>الاسم *</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder={itemType === 'product' ? 'مثال: عطر عود 100مل' : 'مثال: تصميم شعار أو تغليف'}
            style={styles.input}
          />
        </View>

        <View style={styles.twoCol}>
          <View style={[styles.field, { flex: 1 }]}>
            <Text style={styles.label}>سعر التكلفة</Text>
            <TextInput
              value={costPrice}
              onChangeText={setCostPrice}
              keyboardType="decimal-pad"
              placeholder="0"
              style={styles.input}
            />
          </View>
          <View style={[styles.field, { flex: 1 }]}>
            <Text style={styles.label}>سعر البيع *</Text>
            <TextInput
              value={salePrice}
              onChangeText={setSalePrice}
              keyboardType="decimal-pad"
              placeholder="0"
              style={styles.input}
            />
          </View>
        </View>

        {itemType === 'product' ? (
          <View style={styles.twoCol}>
            <View style={[styles.field, { flex: 1 }]}>
              <Text style={styles.label}>الكمية الحالية</Text>
              <TextInput
                value={stockQty}
                onChangeText={setStockQty}
                keyboardType="number-pad"
                placeholder="1"
                style={styles.input}
              />
            </View>
            <View style={[styles.field, { flex: 1 }]}>
              <Text style={styles.label}>تنبيه النفاد عند</Text>
              <TextInput
                value={lowThreshold}
                onChangeText={setLowThreshold}
                keyboardType="number-pad"
                placeholder="3"
                style={styles.input}
              />
            </View>
          </View>
        ) : null}

        <View style={styles.field}>
          <Text style={styles.label}>كود / SKU (اختياري)</Text>
          <TextInput
            value={sku}
            onChangeText={setSku}
            placeholder="مثال: OUD-100"
            style={styles.input}
          />
        </View>

        <Pressable
          onPress={handleAddItem}
          disabled={savingAdd}
          style={[styles.primaryBtn, savingAdd && { opacity: 0.6 }]}
        >
          <Text style={styles.primaryBtnText}>
            {savingAdd ? 'جاري الحفظ...' : 'حفظ الصنف'}
          </Text>
        </Pressable>
      </AppModal>

      {/* مودال توريد كمية */}
      <AppModal
        visible={Boolean(restockTarget)}
        title={`توريد كمية — ${restockTarget?.name ?? ''}`}
        onClose={() => setRestockTarget(null)}
      >
        <Text style={styles.restockHint}>
          الرصيد الحالي: {restockTarget?.stockQty ?? 0} قطعة • التكلفة الحالية:{' '}
          {formatMoney(restockTarget?.costPrice ?? 0, currency)}
        </Text>

        <View style={styles.twoCol}>
          <View style={[styles.field, { flex: 1 }]}>
            <Text style={styles.label}>الكمية المضافة *</Text>
            <TextInput
              value={addQty}
              onChangeText={setAddQty}
              keyboardType="number-pad"
              placeholder="10"
              style={styles.input}
            />
          </View>
          <View style={[styles.field, { flex: 1 }]}>
            <Text style={styles.label}>تحديث سعر التكلفة</Text>
            <TextInput
              value={newCost}
              onChangeText={setNewCost}
              keyboardType="decimal-pad"
              placeholder="0"
              style={styles.input}
            />
          </View>
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>ملاحظة التوريد (اختياري)</Text>
          <TextInput
            value={restockNote}
            onChangeText={setRestockNote}
            placeholder="مثال: دفعة مورد جديدة"
            style={styles.input}
          />
        </View>

        <Pressable
          onPress={handleRestock}
          disabled={savingRestock}
          style={[styles.primaryBtn, savingRestock && { opacity: 0.6 }]}
        >
          <Text style={styles.primaryBtnText}>
            {savingRestock ? 'جاري التوريد...' : 'تأكيد التوريد وإضافة للمخزون'}
          </Text>
        </Pressable>
      </AppModal>

      {/* مودال سجل حركات المخزون */}
      <AppModal
        visible={historyModalOpen}
        title="سجل آخر حركات المخزون"
        onClose={() => setHistoryModalOpen(false)}
      >
        {movements.length === 0 ? (
          <Text style={styles.restockHint}>لا توجد حركات مسجلة بعد.</Text>
        ) : (
          movements.map((m) => (
            <View key={m.id} style={styles.movementRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.movementTitle}>
                  {m.productName ?? 'منتج'} — {MOVEMENT_LABELS[m.movementType]}
                </Text>
                <Text style={styles.movementMeta}>
                  {formatDateTime(m.createdAt)}
                  {m.note ? ` • ${m.note}` : ''}
                </Text>
              </View>
              <Text
                style={[
                  styles.movementDelta,
                  { color: m.quantityDelta >= 0 ? COLORS.success : COLORS.danger },
                ]}
              >
                {m.quantityDelta > 0 ? `+${m.quantityDelta}` : m.quantityDelta}
              </Text>
            </View>
          ))
        )}
      </AppModal>

      {/* حاسبة التسعير ونقطة التعادل */}
      <PricingCalculatorModal
        visible={calcModalOpen}
        onClose={() => setCalcModalOpen(false)}
        currency={currency}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  scroll: {
    padding: SPACING.lg,
    gap: SPACING.md,
    paddingBottom: 32,
  },
  calcHeaderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: COLORS.primaryLight,
  },
  calcHeaderText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
  },
  capitalCard: {
    backgroundColor: COLORS.secondary,
    borderRadius: RADIUS.xl,
    padding: SPACING.lg,
    gap: 10,
  },
  capitalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  capitalTitle: {
    color: '#CBD5E1',
    fontSize: 12,
    fontWeight: '700',
  },
  unitsBadge: {
    color: COLORS.primaryLight,
    backgroundColor: 'rgba(20, 184, 166, 0.18)',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
    fontSize: 11,
    fontWeight: '700',
  },
  capitalValue: {
    color: COLORS.textInverse,
    fontSize: 28,
    fontWeight: '900',
  },
  capitalSubRow: {
    flexDirection: 'row',
    gap: 10,
  },
  capitalSubBox: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: RADIUS.md,
    padding: 10,
    gap: 4,
  },
  subLabel: {
    color: '#94A3B8',
    fontSize: 11,
  },
  subVal: {
    color: COLORS.textInverse,
    fontSize: 14,
    fontWeight: '800',
  },
  lastMovementBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.1)',
  },
  lastMovementText: {
    flex: 1,
    color: '#E2E8F0',
    fontSize: 11,
    fontWeight: '600',
  },
  lowStockAlert: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.warningBg,
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: RADIUS.md,
    padding: SPACING.md,
  },
  lowStockText: {
    flex: 1,
    color: COLORS.warning,
    fontSize: 12,
    fontWeight: '700',
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
  },
  addMainBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.md,
    paddingVertical: 13,
  },
  addMainBtnText: {
    color: COLORS.textInverse,
    fontSize: 14,
    fontWeight: '800',
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: COLORS.text,
    textAlign: 'right',
  },
  filterStrip: {
    gap: 8,
  },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  filterChipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  filterText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  filterTextActive: {
    color: COLORS.textInverse,
  },
  list: {
    gap: SPACING.md,
  },
  itemCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
    gap: 10,
  },
  itemTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  titleLine: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  itemName: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.text,
  },
  skuText: {
    fontSize: 11,
    color: COLORS.textMuted,
  },
  trashBtn: {
    padding: 4,
  },
  metricsRow: {
    flexDirection: 'row',
    backgroundColor: COLORS.bg,
    borderRadius: RADIUS.md,
    padding: 10,
    gap: 6,
  },
  metricCell: {
    flex: 1,
    alignItems: 'center',
    gap: 3,
  },
  metricLabel: {
    fontSize: 10,
    color: COLORS.textMuted,
    fontWeight: '600',
  },
  metricVal: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.text,
  },
  itemFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceAlt,
  },
  stockValueText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  restockBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: COLORS.primaryLight,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
  },
  restockBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.primary,
  },
  segmentRow: {
    flexDirection: 'row',
    gap: 8,
  },
  segmentBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surfaceAlt,
  },
  segmentBtnActive: {
    backgroundColor: COLORS.primary,
  },
  segmentText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  segmentTextActive: {
    color: COLORS.textInverse,
  },
  twoCol: {
    flexDirection: 'row',
    gap: 10,
  },
  field: {
    gap: 6,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  input: {
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: 11,
    fontSize: 15,
    color: COLORS.text,
    textAlign: 'right',
  },
  primaryBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.md,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 4,
  },
  primaryBtnText: {
    color: COLORS.textInverse,
    fontSize: 15,
    fontWeight: '800',
  },
  restockHint: {
    fontSize: 12,
    color: COLORS.textSecondary,
    backgroundColor: COLORS.surfaceAlt,
    padding: 10,
    borderRadius: RADIUS.md,
  },
  movementRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.surfaceAlt,
  },
  movementTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.text,
  },
  movementMeta: {
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  movementDelta: {
    fontSize: 16,
    fontWeight: '900',
  },
});
