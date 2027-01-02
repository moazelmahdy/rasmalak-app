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
import { useLocalSearchParams } from 'expo-router';
import {
  AlertTriangle,
  ArrowDownToLine,
  Box,
  Calculator,
  FileText,
  History,
  PackagePlus,
  Pencil,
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
import { CARD_ELEVATION, RADIUS, SPACING } from '@/config/theme';
import { useApp } from '@/context/AppContext';
import {
  archiveProduct,
  createProduct,
  getActiveCatalogCount,
  getInventorySummary,
  listProducts,
  listRecentStockMovements,
  restockProduct,
  updateProduct,
  type InventoryFilter,
} from '@/db/repositories/productsRepo';
import { exportInventoryReportAsPdf } from '@/services/invoiceExport';
import type { CatalogItemType, InventorySummary, Product, StockMovement } from '@/types/models';
import { formatDateTime, formatMoney, formatNumber, parseAmount } from '@/utils/format';
import { tr } from '@/utils/i18n';

const FILTERS: { key: InventoryFilter; label: string; labelEn: string }[] = [
  { key: 'all', label: 'الكل', labelEn: 'All' },
  { key: 'product', label: 'منتجات بمخزون', labelEn: 'Stocked Products' },
  { key: 'service', label: 'خدمات', labelEn: 'Services' },
  { key: 'low_stock', label: 'أوشك على النفاد', labelEn: 'Low Stock' },
];

const MOVEMENT_LABELS: Record<StockMovement['movementType'], { ar: string; en: string }> = {
  initial: { ar: 'رصيد افتتاحي', en: 'Opening Stock' },
  restock: { ar: 'إضافة كمية', en: 'Restock' },
  sale: { ar: 'خصم بيع', en: 'Sale Deduction' },
  return: { ar: 'مرتجع للمخزون', en: 'Return to Stock' },
  adjustment: { ar: 'تعديل مخزون', en: 'Adjustment' },
};

export default function InventoryScreen() {
  const params = useLocalSearchParams<{ filter?: string }>();
  const { settings, subscription, colors, refreshTick, triggerRefresh, language } = useApp();
  const currency = settings?.currency ?? 'EGP';

  const [filter, setFilter] = useState<InventoryFilter>('all');

  useEffect(() => {
    if (
      params.filter &&
      ['all', 'product', 'service', 'low_stock'].includes(params.filter)
    ) {
      setFilter(params.filter as InventoryFilter);
    }
  }, [params.filter]);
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
  const [itemMode, setItemMode] = useState<'product' | 'service' | 'other'>('product');
  const [customTypeLabel, setCustomTypeLabel] = useState('');
  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [costPrice, setCostPrice] = useState('');
  const [salePrice, setSalePrice] = useState('');
  const [stockQty, setStockQty] = useState('');
  const [lowThreshold, setLowThreshold] = useState('');
  const [savingAdd, setSavingAdd] = useState(false);

  // Restock form state
  const [addQty, setAddQty] = useState('');
  const [newCost, setNewCost] = useState('');
  const [restockNote, setRestockNote] = useState('');
  const [savingRestock, setSavingRestock] = useState(false);

  // Edit product form state
  const [editTarget, setEditTarget] = useState<Product | null>(null);
  const [editName, setEditName] = useState('');
  const [editSku, setEditSku] = useState('');
  const [editCost, setEditCost] = useState('');
  const [editSale, setEditSale] = useState('');
  const [editLowThreshold, setEditLowThreshold] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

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
    setItemMode('product');
    setCustomTypeLabel('');
    setName('');
    setSku('');
    setCostPrice('');
    setSalePrice('');
    setStockQty('');
    setLowThreshold('');
    setAddModalOpen(true);
  };

  const handleAddItem = async () => {
    if (!name.trim()) {
      Alert.alert(
        tr(language, 'تنبيه', 'Notice'),
        tr(language, 'اكتب اسم المنتج أو الخدمة.', 'Enter the product or service name.')
      );
      return;
    }
    if (itemMode === 'other' && !customTypeLabel.trim()) {
      Alert.alert(
        tr(language, 'تنبيه', 'Notice'),
        tr(
          language,
          'اكتب اسم التصنيف المخصص (مثال: باقة، تغليف، صيانة).',
          'Enter a custom category name (e.g. Bundle, Packaging, Maintenance).'
        )
      );
      return;
    }
    const cost = parseAmount(costPrice);
    const sale = parseAmount(salePrice);
    if (sale <= 0) {
      Alert.alert(
        tr(language, 'تنبيه', 'Notice'),
        tr(language, 'اكتب سعر بيع أكبر من صفر.', 'Enter a selling price greater than zero.')
      );
      return;
    }

    const resolvedType = itemMode === 'product' ? 'product' : 'service';
    setSavingAdd(true);
    try {
      await createProduct({
        name,
        type: resolvedType,
        customTypeLabel: itemMode === 'other' ? customTypeLabel.trim() : null,
        sku,
        costPrice: cost,
        salePrice: sale,
        stockQty: resolvedType === 'product' ? Math.max(0, Math.floor(parseAmount(stockQty))) : 0,
        lowStockThreshold:
          resolvedType === 'product' ? Math.max(0, Math.floor(parseAmount(lowThreshold))) : 0,
      });
      setAddModalOpen(false);
      triggerRefresh();
    } catch (err) {
      Alert.alert(
        tr(language, 'خطأ', 'Error'),
        err instanceof Error
          ? err.message
          : tr(language, 'تعذر إضافة الصنف.', 'Could not add item.')
      );
    } finally {
      setSavingAdd(false);
    }
  };

  const openRestockModal = (product: Product) => {
    setRestockTarget(product);
    setAddQty('');
    setNewCost(String(product.costPrice));
    setRestockNote('');
  };

  const handleRestock = async () => {
    if (!restockTarget) return;
    const qty = Math.floor(parseAmount(addQty));
    if (qty <= 0) {
      Alert.alert(
        tr(language, 'تنبيه', 'Notice'),
        tr(language, 'اكتب كمية توريد أكبر من صفر.', 'Enter a restock quantity greater than zero.')
      );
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
      Alert.alert(
        tr(language, 'خطأ', 'Error'),
        err instanceof Error
          ? err.message
          : tr(language, 'تعذر توريد الكمية.', 'Could not restock item.')
      );
    } finally {
      setSavingRestock(false);
    }
  };

  const openEditModal = (product: Product) => {
    setEditTarget(product);
    setEditName(product.name);
    setEditSku(product.sku ?? '');
    setEditCost(String(product.costPrice));
    setEditSale(String(product.salePrice));
    setEditLowThreshold(String(product.lowStockThreshold ?? 3));
  };

  const handleSaveEdit = async () => {
    if (!editTarget) return;
    if (!editName.trim()) {
      Alert.alert(
        tr(language, 'تنبيه', 'Notice'),
        tr(language, 'اكتب اسم المنتج أو الخدمة.', 'Enter the product or service name.')
      );
      return;
    }
    const saleVal = parseAmount(editSale);
    if (saleVal <= 0) {
      Alert.alert(
        tr(language, 'تنبيه', 'Notice'),
        tr(language, 'اكتب سعر بيع أكبر من صفر.', 'Enter a selling price greater than zero.')
      );
      return;
    }
    const costVal = Math.max(0, parseAmount(editCost));
    const thresholdVal = Math.max(0, Math.floor(parseAmount(editLowThreshold || '3')));

    setSavingEdit(true);
    try {
      await updateProduct({
        id: editTarget.id,
        name: editName.trim(),
        sku: editSku.trim() || undefined,
        costPrice: costVal,
        salePrice: saleVal,
        lowStockThreshold: editTarget.type === 'product' ? thresholdVal : undefined,
      });
      setEditTarget(null);
      triggerRefresh();
    } catch (err) {
      Alert.alert(
        tr(language, 'خطأ', 'Error'),
        err instanceof Error
          ? err.message
          : tr(language, 'تعذر تعديل الصنف.', 'Could not update item.')
      );
    } finally {
      setSavingEdit(false);
    }
  };

  const handleArchive = (product: Product) => {
    Alert.alert(
      tr(language, 'حذف الصنف', 'Delete Item'),
      tr(
        language,
        `هل تريد حذف "${product.name}" من المخزون؟ (الفواتير السابقة هتفضل محفوظة زي ما هي).`,
        `Delete "${product.name}" from inventory? (Previous invoices will remain saved).`
      ),
      [
        { text: tr(language, 'إلغاء', 'Cancel'), style: 'cancel' },
        {
          text: tr(language, 'حذف', 'Delete'),
          style: 'destructive',
          onPress: async () => {
            await archiveProduct(product.id);
            triggerRefresh();
          },
        },
      ]
    );
  };

  const inputStyle = [
    styles.input,
    { backgroundColor: colors.surfaceAlt, borderColor: colors.borderStrong, color: colors.text },
  ];

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.headerBg }]} edges={['top']}>
      <View style={[styles.bodyWrap, { backgroundColor: colors.bg }]}>
        <ScreenHeader
          title={tr(language, 'المخزون والخدمات', 'Inventory & Services')}
          subtitle={tr(
            language,
            `${summary?.totalProducts ?? 0} منتج • ${summary?.totalServices ?? 0} خدمة`,
            `${summary?.totalProducts ?? 0} products • ${summary?.totalServices ?? 0} services`
          )}
          rightSlot={
            <Pressable
              onPress={() => setCalcModalOpen(true)}
              style={[styles.calcHeaderBtn, { backgroundColor: colors.headerControlBg }]}
              accessibilityLabel={tr(language, 'حاسبة التسعير', 'Pricing Calculator')}
            >
              <Calculator size={15} color="#99F6E4" />
              <Text style={styles.calcHeaderText}>{tr(language, 'التسعير', 'Pricing')}</Text>
            </Pressable>
          }
        />

        <ScrollView
          contentContainerStyle={styles.scroll}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        >
          {/* كارت رأس مال المخزون — تصميم زمردي هادي */}
          <View
            style={[
              styles.capitalCard,
              CARD_ELEVATION,
              {
                backgroundColor: '#0E4439',
                borderRadius: 22,
                padding: 18,
                gap: 12,
                shadowColor: '#0E4439',
              },
            ]}
          >
            <View style={styles.capitalHeader}>
              <Text style={[styles.capitalTitle, { fontSize: 13.5, color: 'rgba(255,255,255,0.9)' }]}>
                {tr(language, 'رأس مال المخزون (بالتكلفة)', 'Inventory Value (At Cost)')}
              </Text>
              <View style={{ backgroundColor: 'rgba(255,255,255,0.16)', borderRadius: RADIUS.full, paddingHorizontal: 10, paddingVertical: 3 }}>
                <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#FFFFFF' }}>
                  {formatNumber(summary?.totalUnits ?? 0)} {tr(language, 'قطعة', 'pcs')}
                </Text>
              </View>
            </View>
            <Text style={[styles.capitalValue, { fontSize: 34, fontWeight: '900', color: '#FFFFFF' }]}>
              {formatMoney(summary?.totalCostValue ?? 0, currency)}
            </Text>

            <View style={{ height: 1, backgroundColor: 'rgba(255,255,255,0.16)' }} />

            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ fontSize: 12, fontWeight: '600', color: 'rgba(255,255,255,0.78)' }}>
                  {tr(language, 'قيمة البيع', 'Retail Value')}
                </Text>
                <Text style={{ fontSize: 18, fontWeight: '900', color: '#FFFFFF' }}>
                  {formatMoney(summary?.totalRetailValue ?? 0, currency)}
                </Text>
              </View>
              <View style={{ width: 1, height: 30, backgroundColor: 'rgba(255,255,255,0.14)', marginHorizontal: 12 }} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ fontSize: 12, fontWeight: '600', color: 'rgba(255,255,255,0.78)' }}>
                  {tr(language, 'المكسب المتوقع', 'Expected Profit')}
                </Text>
                <Text style={{ fontSize: 18, fontWeight: '900', color: '#6EE7B7' }}>
                  {formatMoney(summary?.expectedProfit ?? 0, currency)}
                </Text>
              </View>
            </View>
          </View>

          {(summary?.lowStockCount ?? 0) > 0 ? (
            <Pressable
              onPress={() => setFilter(filter === 'low_stock' ? 'all' : 'low_stock')}
              style={[
                styles.lowStockAlert,
                { backgroundColor: '#FFFBEB', borderColor: '#FDE68A', borderRadius: 14 },
              ]}
            >
              <AlertTriangle size={17} color="#B45309" />
              <Text style={[styles.lowStockText, { color: '#92400E' }]}>
                {tr(
                  language,
                  `عندك ${summary?.lowStockCount} منتج أوشك على النفاد — اضغط للعرض والإضافة`,
                  `${summary?.lowStockCount} items running low — tap to view & restock`
                )}
              </Text>
            </Pressable>
          ) : null}

          <Pressable
            onPress={openAddModal}
            style={[
              styles.addMainBtn,
              CARD_ELEVATION,
              { backgroundColor: '#0E4439', borderRadius: 14, shadowColor: '#0E4439' },
            ]}
          >
            <Plus size={19} color="#FFFFFF" strokeWidth={2.5} />
            <Text style={[styles.addMainBtnText, { color: '#FFFFFF' }]}>
              {tr(language, 'إضافة منتج أو خدمة جديدة', 'Add New Product or Service')}
            </Text>
          </Pressable>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View
              style={[
                styles.searchBox,
                { flex: 1, backgroundColor: colors.surface, borderColor: colors.border, borderRadius: 14 },
              ]}
            >
              <Search size={17} color={colors.textMuted} />
              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder={tr(language, 'ابحث باسم الصنف أو الكود...', 'Search by item name or code...')}
                placeholderTextColor={colors.textMuted}
                style={[styles.searchInput, { color: colors.text }]}
              />
            </View>
            <Pressable
              onPress={async () => {
                if (!settings || items.length === 0) {
                  Alert.alert(
                    tr(language, 'تنبيه', 'Notice'),
                    tr(language, 'لا توجد أصناف لتصديرها.', 'No items to export.')
                  );
                  return;
                }
                const found = FILTERS.find((f) => f.key === filter);
                const filterLabel = found ? (language === 'en' ? found.labelEn : found.label) : tr(language, 'الكل', 'All');
                await exportInventoryReportAsPdf({ items, filterLabel, settings });
              }}
              style={[
                styles.searchBox,
                {
                  backgroundColor: '#0E4439',
                  borderColor: '#0E4439',
                  borderRadius: 14,
                  paddingHorizontal: 14,
                },
              ]}
            >
              <FileText size={16} color="#FFFFFF" />
              <Text style={{ fontSize: 12, fontWeight: '900', color: '#FFFFFF' }}>PDF</Text>
            </Pressable>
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
                  style={[
                    styles.filterChip,
                    f.key === 'low_stock'
                      ? {
                          backgroundColor: active ? '#B45309' : '#FFFBEB',
                          borderColor: active ? '#B45309' : '#FDE68A',
                        }
                      : {
                          backgroundColor: active ? '#0E4439' : colors.surface,
                          borderColor: active ? '#0E4439' : colors.border,
                        },
                  ]}
                >
                  <Text
                    style={[
                      styles.filterText,
                      f.key === 'low_stock'
                        ? { color: active ? '#FFFFFF' : '#92400E', fontWeight: '800' }
                        : { color: active ? '#FFFFFF' : colors.textSecondary, fontWeight: '700' },
                    ]}
                  >
                    {f.key === 'low_stock' ? `⚠️ ${f.label}` : f.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {items.length === 0 ? (
            <EmptyState
              icon={<Box size={28} color={colors.primary} />}
              title={tr(language, 'المخزون فاضي حالياً', 'Inventory is empty')}
              description={tr(
                language,
                'أضف منتجاتك أو خدماتك عشان تحسب رأس مالك وتخصم الكميات تلقائياً مع كل طلب.',
                'Add your products or services to calculate capital and auto-deduct stock on each order.'
              )}
              actionLabel={tr(language, '+ إضافة أول منتج أو خدمة', '+ Add First Product or Service')}
              onAction={openAddModal}
            />
          ) : (
            <View style={styles.list}>
              {items.map((item) => {
                const isProduct = item.type === 'product';
                const isLow = isProduct && item.stockQty <= item.lowStockThreshold;
                const unitProfit = item.salePrice - item.costPrice;

                return (
                  <View
                    key={item.id}
                    style={[
                      styles.itemCard,
                      CARD_ELEVATION,
                      {
                        backgroundColor: colors.surface,
                        borderColor: colors.border,
                        shadowColor: colors.shadowColor,
                      },
                    ]}
                  >
                    <View style={styles.itemTop}>
                      <View style={{ flex: 1, gap: 4 }}>
                        <View style={styles.titleLine}>
                          <Text style={[styles.itemName, { color: colors.text }]}>{item.name}</Text>
                          <StatusBadge
                            label={
                              item.customTypeLabel ||
                              (isProduct
                                ? tr(language, 'منتج', 'Product')
                                : tr(language, 'خدمة', 'Service'))
                            }
                            tone={isProduct ? 'info' : 'purple'}
                          />
                          {isLow ? (
                            <StatusBadge
                              label={tr(language, 'أوشك على النفاد', 'Low Stock')}
                              tone="danger"
                            />
                          ) : null}
                        </View>
                        {item.sku ? (
                          <Text style={[styles.skuText, { color: colors.textMuted }]}>
                            {tr(language, 'كود:', 'Code:')} {item.sku}
                          </Text>
                        ) : null}
                      </View>

                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Pressable
                          onPress={() => openEditModal(item)}
                          style={styles.trashBtn}
                          accessibilityLabel={tr(language, 'تعديل الصنف', 'Edit Item')}
                        >
                          <Pencil size={16} color={colors.primary} />
                        </Pressable>
                        <Pressable
                          onPress={() => handleArchive(item)}
                          style={styles.trashBtn}
                          accessibilityLabel={tr(language, 'حذف', 'Delete')}
                        >
                          <Trash2 size={16} color={colors.textMuted} />
                        </Pressable>
                      </View>
                    </View>

                    <View style={[styles.metricsRow, { backgroundColor: colors.surfaceAlt }]}>
                      <View style={styles.metricCell}>
                        <Text style={[styles.metricLabel, { color: colors.textMuted }]}>
                          {tr(language, 'التكلفة', 'Cost')}
                        </Text>
                        <Text style={[styles.metricVal, { color: colors.text }]}>
                          {formatMoney(item.costPrice, currency)}
                        </Text>
                      </View>
                      <View style={styles.metricCell}>
                        <Text style={[styles.metricLabel, { color: colors.textMuted }]}>
                          {tr(language, 'سعر البيع', 'Price')}
                        </Text>
                        <Text style={[styles.metricVal, { color: colors.text }]}>
                          {formatMoney(item.salePrice, currency)}
                        </Text>
                      </View>
                      <View style={styles.metricCell}>
                        <Text style={[styles.metricLabel, { color: colors.textMuted }]}>
                          {tr(language, 'ربح القطعة', 'Profit')}
                        </Text>
                        <Text
                          style={[
                            styles.metricVal,
                            { color: unitProfit >= 0 ? colors.success : colors.danger },
                          ]}
                        >
                          {formatMoney(unitProfit, currency)}
                        </Text>
                      </View>
                      <View style={styles.metricCell}>
                        <Text style={[styles.metricLabel, { color: colors.textMuted }]}>
                          {tr(language, 'الكمية', 'Qty')}
                        </Text>
                        <Text
                          style={[
                            styles.metricVal,
                            { color: isLow ? colors.danger : colors.text },
                          ]}
                        >
                          {isProduct
                            ? tr(language, `${item.stockQty} قطعة`, `${item.stockQty} pcs`)
                            : tr(language, 'مفتوح', 'Unlimited')}
                        </Text>
                      </View>
                    </View>

                    {isProduct ? (
                      <View style={[styles.itemFooter, { borderTopColor: colors.border }]}>
                        <Text style={[styles.stockValueText, { color: colors.textSecondary }]}>
                          {tr(
                            language,
                            `قيمة المخزون: ${formatMoney(item.stockQty * item.costPrice, currency)}`,
                            `Stock value: ${formatMoney(item.stockQty * item.costPrice, currency)}`
                          )}
                        </Text>
                        <Pressable
                          onPress={() => openRestockModal(item)}
                          style={[
                            styles.restockBtn,
                            { backgroundColor: colors.primarySoft, borderColor: colors.primaryLight },
                          ]}
                        >
                          <ArrowDownToLine size={14} color={colors.primary} />
                          <Text style={[styles.restockBtnText, { color: colors.primary }]}>
                            {tr(language, '+ إضافة كمية', '+ Restock')}
                          </Text>
                        </Pressable>
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </View>
          )}
        </ScrollView>
      </View>

      {/* مودال إضافة منتج أو خدمة */}
      <AppModal
        visible={addModalOpen}
        title={tr(language, 'إضافة منتج أو خدمة جديدة', 'Add New Product or Service')}
        onClose={() => setAddModalOpen(false)}
      >
        <View style={styles.segmentRow}>
          <Pressable
            onPress={() => setItemMode('product')}
            style={[
              styles.segmentBtn,
              { backgroundColor: itemMode === 'product' ? colors.primary : colors.surfaceAlt },
            ]}
          >
            <PackagePlus
              size={15}
              color={itemMode === 'product' ? colors.textInverse : colors.textSecondary}
            />
            <Text
              style={[
                styles.segmentText,
                { color: itemMode === 'product' ? colors.textInverse : colors.textSecondary },
              ]}
            >
              {tr(language, 'منتج', 'Product')}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setItemMode('service')}
            style={[
              styles.segmentBtn,
              { backgroundColor: itemMode === 'service' ? colors.primary : colors.surfaceAlt },
            ]}
          >
            <Sparkles
              size={15}
              color={itemMode === 'service' ? colors.textInverse : colors.textSecondary}
            />
            <Text
              style={[
                styles.segmentText,
                { color: itemMode === 'service' ? colors.textInverse : colors.textSecondary },
              ]}
            >
              {tr(language, 'خدمة', 'Service')}
            </Text>
          </Pressable>
        </View>

        <View style={styles.field}>
          <Text style={[styles.label, { color: colors.textSecondary }]}>
            {tr(language, 'الاسم *', 'Name *')}
          </Text>
          <TextInput
            value={name}
            onChangeText={setName}
            style={inputStyle}
          />
        </View>

        <View style={styles.twoCol}>
          <View style={[styles.field, { flex: 1 }]}>
            <Text style={[styles.label, { color: colors.textSecondary }]}>
              {itemMode === 'product'
                ? tr(language, 'تكلفة القطعة الواحدة', 'Unit Cost')
                : tr(language, 'تكلفة الخدمة', 'Service Cost')}
            </Text>
            <TextInput
              value={costPrice}
              onChangeText={setCostPrice}
              keyboardType="decimal-pad"
              placeholder="0"
              placeholderTextColor={colors.textMuted}
              style={inputStyle}
            />
          </View>
          <View style={[styles.field, { flex: 1 }]}>
            <Text style={[styles.label, { color: colors.textSecondary }]}>
              {itemMode === 'product'
                ? tr(language, 'سعر بيع القطعة الواحدة *', 'Unit Sale Price *')
                : tr(language, 'سعر الخدمة *', 'Service Price *')}
            </Text>
            <TextInput
              value={salePrice}
              onChangeText={setSalePrice}
              keyboardType="decimal-pad"
              placeholder="0"
              placeholderTextColor={colors.textMuted}
              style={inputStyle}
            />
          </View>
        </View>

        {itemMode === 'product' ? (
          <View style={styles.twoCol}>
            <View style={[styles.field, { flex: 1 }]}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>
                {tr(language, 'الكمية المتاحة (عدد القطع)', 'Available Qty (units)')}
              </Text>
              <TextInput
                value={stockQty}
                onChangeText={setStockQty}
                keyboardType="number-pad"
                placeholder="0"
                placeholderTextColor={colors.textMuted}
                style={inputStyle}
              />
            </View>
            <View style={[styles.field, { flex: 1 }]}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>
                {tr(language, 'تنبيه النفاد عند', 'Low Stock Alert At')}
              </Text>
              <TextInput
                value={lowThreshold}
                onChangeText={setLowThreshold}
                keyboardType="number-pad"
                placeholder="0"
                placeholderTextColor={colors.textMuted}
                style={inputStyle}
              />
            </View>
          </View>
        ) : null}

        {(() => {
          const previewCost = Math.max(0, parseAmount(costPrice));
          const previewSale = Math.max(0, parseAmount(salePrice));
          const previewQty = Math.max(0, Math.floor(parseAmount(stockQty)));
          const previewCapital = previewCost * previewQty;
          const previewUnitProfit = previewSale - previewCost;
          const showPreview =
            (itemMode === 'product' && (previewCost > 0 || previewSale > 0)) ||
            (itemMode !== 'product' && previewSale > 0);
          if (!showPreview) return null;
          return (
            <View
              style={[
                styles.previewBox,
                { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
              ]}
            >
              {itemMode === 'product' ? (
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

        <View style={styles.field}>
          <Text style={[styles.label, { color: colors.textSecondary }]}>
            {tr(language, 'كود المنتج (اختياري)', 'Product Code (optional)')}
          </Text>
          <TextInput
            value={sku}
            onChangeText={setSku}
            style={inputStyle}
          />
        </View>

        <Pressable
          onPress={handleAddItem}
          disabled={savingAdd}
          style={[styles.primaryBtn, { backgroundColor: colors.primary }, savingAdd && { opacity: 0.6 }]}
        >
          <Text style={[styles.primaryBtnText, { color: colors.textInverse }]}>
            {savingAdd
              ? tr(language, 'جاري الحفظ...', 'Saving...')
              : tr(language, 'حفظ الصنف', 'Save Item')}
          </Text>
        </Pressable>
      </AppModal>

      {/* مودال تعديل منتج أو خدمة */}
      <AppModal
        visible={Boolean(editTarget)}
        title={tr(
          language,
          `تعديل — ${editTarget?.name ?? ''}`,
          `Edit — ${editTarget?.name ?? ''}`
        )}
        onClose={() => setEditTarget(null)}
      >
        <View style={styles.field}>
          <Text style={[styles.label, { color: colors.textSecondary }]}>
            {tr(language, 'الاسم *', 'Name *')}
          </Text>
          <TextInput
            value={editName}
            onChangeText={setEditName}
            style={inputStyle}
          />
        </View>

        <View style={styles.twoCol}>
          <View style={[styles.field, { flex: 1 }]}>
            <Text style={[styles.label, { color: colors.textSecondary }]}>
              {editTarget?.type === 'product'
                ? tr(language, 'تكلفة القطعة الواحدة', 'Unit Cost')
                : tr(language, 'تكلفة الخدمة', 'Service Cost')}
            </Text>
            <TextInput
              value={editCost}
              onChangeText={setEditCost}
              keyboardType="decimal-pad"
              placeholder="0"
              placeholderTextColor={colors.textMuted}
              style={inputStyle}
            />
          </View>
          <View style={[styles.field, { flex: 1 }]}>
            <Text style={[styles.label, { color: colors.textSecondary }]}>
              {editTarget?.type === 'product'
                ? tr(language, 'سعر بيع القطعة الواحدة *', 'Unit Sale Price *')
                : tr(language, 'سعر الخدمة *', 'Service Price *')}
            </Text>
            <TextInput
              value={editSale}
              onChangeText={setEditSale}
              keyboardType="decimal-pad"
              placeholder="0"
              placeholderTextColor={colors.textMuted}
              style={inputStyle}
            />
          </View>
        </View>

        {(() => {
          const eCost = Math.max(0, parseAmount(editCost));
          const eSale = Math.max(0, parseAmount(editSale));
          if (eSale <= 0) return null;
          const eProfit = eSale - eCost;
          return (
            <View
              style={[
                styles.previewBox,
                { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
              ]}
            >
              <View style={styles.previewRow}>
                <Text style={[styles.previewLabel, { color: colors.textSecondary }]}>
                  {editTarget?.type === 'product'
                    ? tr(language, 'ربح القطعة الواحدة', 'Profit per Unit')
                    : tr(language, 'صافي ربح الخدمة', 'Service Net Profit')}
                </Text>
                <Text
                  style={[
                    styles.previewValue,
                    { color: eProfit >= 0 ? colors.success : colors.danger },
                  ]}
                >
                  {formatMoney(eProfit, currency)}
                </Text>
              </View>
            </View>
          );
        })()}

        {editTarget?.type === 'product' ? (
          <View style={styles.field}>
            <Text style={[styles.label, { color: colors.textSecondary }]}>
              {tr(language, 'تنبيه النفاد عند', 'Low Stock Alert At')}
            </Text>
            <TextInput
              value={editLowThreshold}
              onChangeText={setEditLowThreshold}
              keyboardType="number-pad"
              placeholder="0"
              placeholderTextColor={colors.textMuted}
              style={inputStyle}
            />
          </View>
        ) : null}

        <View style={styles.field}>
          <Text style={[styles.label, { color: colors.textSecondary }]}>
            {tr(language, 'كود المنتج (اختياري)', 'Product Code (optional)')}
          </Text>
          <TextInput
            value={editSku}
            onChangeText={setEditSku}
            style={inputStyle}
          />
        </View>

        <Pressable
          onPress={handleSaveEdit}
          disabled={savingEdit}
          style={[styles.primaryBtn, { backgroundColor: colors.primary }, savingEdit && { opacity: 0.6 }]}
        >
          <Text style={[styles.primaryBtnText, { color: colors.textInverse }]}>
            {savingEdit
              ? tr(language, 'جاري الحفظ...', 'Saving...')
              : tr(language, 'حفظ التعديلات', 'Save Changes')}
          </Text>
        </Pressable>
      </AppModal>

      {/* مودال إضافة كمية */}
      <AppModal
        visible={Boolean(restockTarget)}
        title={tr(
          language,
          `إضافة كمية — ${restockTarget?.name ?? ''}`,
          `Restock — ${restockTarget?.name ?? ''}`
        )}
        onClose={() => setRestockTarget(null)}
      >
        <Text
          style={[
            styles.restockHint,
            { backgroundColor: colors.surfaceAlt, color: colors.textSecondary },
          ]}
        >
          {tr(
            language,
            `الرصيد الحالي: ${restockTarget?.stockQty ?? 0} قطعة • التكلفة الحالية: `,
            `Current stock: ${restockTarget?.stockQty ?? 0} units • Current cost: `
          )}
          {formatMoney(restockTarget?.costPrice ?? 0, currency)}
        </Text>

        <View style={styles.twoCol}>
          <View style={[styles.field, { flex: 1 }]}>
            <Text style={[styles.label, { color: colors.textSecondary }]}>
              {tr(language, 'الكمية المضافة *', 'Added Quantity *')}
            </Text>
            <TextInput
              value={addQty}
              onChangeText={setAddQty}
              keyboardType="number-pad"
              placeholder="0"
              placeholderTextColor={colors.textMuted}
              style={inputStyle}
            />
          </View>
          <View style={[styles.field, { flex: 1 }]}>
            <Text style={[styles.label, { color: colors.textSecondary }]}>
              {tr(language, 'تكلفة القطعة الواحدة', 'Unit Cost')}
            </Text>
            <TextInput
              value={newCost}
              onChangeText={setNewCost}
              keyboardType="decimal-pad"
              placeholder="0"
              placeholderTextColor={colors.textMuted}
              style={inputStyle}
            />
          </View>
        </View>

        {(() => {
          const batchQty = Math.max(0, Math.floor(parseAmount(addQty)));
          if (batchQty <= 0) return null;
          const unitCost =
            parseAmount(newCost) > 0 ? parseAmount(newCost) : (restockTarget?.costPrice ?? 0);
          return (
            <View
              style={[
                styles.previewBox,
                { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
              ]}
            >
              <View style={styles.previewRow}>
                <Text style={[styles.previewLabel, { color: colors.textSecondary }]}>
                  {tr(language, 'إجمالي تكلفة الدفعة', 'Total Batch Cost')}
                </Text>
                <Text style={[styles.previewValue, { color: colors.text }]}>
                  {formatMoney(unitCost * batchQty, currency)}
                </Text>
              </View>
            </View>
          );
        })()}

        <View style={styles.field}>
          <Text style={[styles.label, { color: colors.textSecondary }]}>
            {tr(language, 'ملاحظة الإضافة (اختياري)', 'Restock Note (optional)')}
          </Text>
          <TextInput
            value={restockNote}
            onChangeText={setRestockNote}
            placeholder={tr(language, 'مثال: دفعة مورد جديدة', 'e.g. New supplier batch')}
            placeholderTextColor={colors.textMuted}
            style={inputStyle}
          />
        </View>

        <Pressable
          onPress={handleRestock}
          disabled={savingRestock}
          style={[styles.primaryBtn, { backgroundColor: colors.primary }, savingRestock && { opacity: 0.6 }]}
        >
          <Text style={[styles.primaryBtnText, { color: colors.textInverse }]}>
            {savingRestock
              ? tr(language, 'جاري الإضافة...', 'Adding...')
              : tr(language, 'تأكيد الإضافة للمخزون', 'Confirm Restock')}
          </Text>
        </Pressable>
      </AppModal>

      {/* مودال سجل حركات المخزون */}
      <AppModal
        visible={historyModalOpen}
        title={tr(language, 'سجل آخر حركات المخزون', 'Recent Stock Movements')}
        onClose={() => setHistoryModalOpen(false)}
      >
        {movements.length === 0 ? (
          <Text style={{ color: colors.textMuted, fontSize: 12 }}>
            {tr(language, 'لا توجد حركات مسجلة بعد.', 'No stock movements recorded yet.')}
          </Text>
        ) : (
          movements.map((m) => (
            <View
              key={m.id}
              style={[styles.movementRow, { borderBottomColor: colors.border }]}
            >
              <View style={{ flex: 1 }}>
                <Text style={[styles.movementTitle, { color: colors.text }]}>
                  {m.productName ?? tr(language, 'منتج', 'Product')} —{' '}
                  {tr(
                    language,
                    MOVEMENT_LABELS[m.movementType].ar,
                    MOVEMENT_LABELS[m.movementType].en
                  )}
                </Text>
                <Text style={[styles.movementMeta, { color: colors.textMuted }]}>
                  {formatDateTime(m.createdAt, language)}
                  {m.note ? ` • ${m.note}` : ''}
                </Text>
              </View>
              <Text
                style={[
                  styles.movementDelta,
                  { color: m.quantityDelta >= 0 ? colors.success : colors.danger },
                ]}
              >
                {m.quantityDelta > 0 ? `+${m.quantityDelta}` : m.quantityDelta}
              </Text>
            </View>
          ))
        )}
      </AppModal>

      <PricingCalculatorModal
        visible={calcModalOpen}
        onClose={() => setCalcModalOpen(false)}
        currency={currency}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  bodyWrap: { flex: 1 },
  scroll: { padding: SPACING.lg, gap: SPACING.md, paddingBottom: 32 },
  calcHeaderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
  },
  calcHeaderText: { fontSize: 11, fontWeight: '700', color: '#99F6E4' },
  capitalCard: { borderRadius: RADIUS.xl, padding: SPACING.lg, gap: 10 },
  capitalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  capitalTitle: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  unitsBadge: {
    color: '#FFFFFF',
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
    fontSize: 11,
    fontWeight: '800',
  },
  capitalValue: { color: '#FFFFFF', fontSize: 28, fontWeight: '900' },
  capitalSubRow: { flexDirection: 'row', gap: 10 },
  capitalSubBox: {
    flex: 1,
    backgroundColor: 'rgba(9, 15, 26, 0.24)',
    borderRadius: RADIUS.md,
    padding: 10,
    gap: 4,
  },
  subLabel: { color: '#FFFFFF', fontSize: 11, fontWeight: '600' },
  subVal: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  lastMovementBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.12)',
  },
  lastMovementText: { flex: 1, color: '#E2E8F0', fontSize: 11, fontWeight: '600' },
  lowStockAlert: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
  },
  lowStockText: { flex: 1, fontSize: 12, fontWeight: '700' },
  addMainBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: RADIUS.md,
    paddingVertical: 13,
  },
  addMainBtnText: { fontSize: 14, fontWeight: '800' },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
  },
  searchInput: { flex: 1, fontSize: 14, textAlign: 'right' },
  filterStrip: { gap: 8 },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  filterText: { fontSize: 12, fontWeight: '700' },
  list: { gap: SPACING.md },
  itemCard: { borderRadius: RADIUS.lg, borderWidth: 1, padding: SPACING.md, gap: 10 },
  itemTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 },
  titleLine: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  itemName: { fontSize: 15, fontWeight: '800' },
  skuText: { fontSize: 11 },
  trashBtn: { padding: 4 },
  metricsRow: { flexDirection: 'row', borderRadius: RADIUS.md, padding: 10, gap: 6 },
  metricCell: { flex: 1, alignItems: 'center', gap: 3 },
  metricLabel: { fontSize: 10, fontWeight: '600' },
  metricVal: { fontSize: 12, fontWeight: '800' },
  itemFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
    borderTopWidth: 1,
  },
  stockValueText: { fontSize: 12, fontWeight: '700' },
  restockBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
  },
  restockBtnText: { fontSize: 12, fontWeight: '800' },
  segmentRow: { flexDirection: 'row', gap: 8 },
  segmentBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: RADIUS.md,
  },
  segmentText: { fontSize: 13, fontWeight: '700' },
  twoCol: { flexDirection: 'row', gap: 10 },
  field: { gap: 6 },
  label: { fontSize: 12, fontWeight: '700' },
  input: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: 11,
    fontSize: 15,
    textAlign: 'right',
  },
  primaryBtn: { borderRadius: RADIUS.md, paddingVertical: 14, alignItems: 'center', marginTop: 4 },
  primaryBtnText: { fontSize: 15, fontWeight: '800' },
  restockHint: { fontSize: 12, padding: 10, borderRadius: RADIUS.md },
  movementRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderBottomWidth: 1 },
  movementTitle: { fontSize: 13, fontWeight: '700' },
  movementMeta: { fontSize: 11, marginTop: 2 },
  movementDelta: { fontSize: 16, fontWeight: '900' },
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
