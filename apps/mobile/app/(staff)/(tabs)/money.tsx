import {
  ApiError,
  formatDate,
  formatINR,
  monthOf,
  todayIST,
  type Transaction,
} from '@pulikkal/shared';
import { colors, radius, space, typeScale } from '@pulikkal/shared/tokens';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import {
  Alert,
  FlatList,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { api, handleMobileApiError, IS_MOCK_MODE } from '../../../src/api';
import { formatMonthLabel, monthDateRange, shiftMonth } from '../../../src/lib/month';
import { useIsOffline } from '../../../src/lib/online';
import { METHOD_LABEL } from '../../../src/lib/receipt';
import { CountUpText } from '../../../src/motion/CountUpText';
import { hapticError } from '../../../src/motion/haptics';
import { PressScale } from '../../../src/motion/PressScale';
import { blobToDataUri } from '../../../src/screens/ClassTapScreen';
import { getCurrentBranchSlug, getCurrentToken } from '../../../src/session';
import { Badge } from '../../../src/ui/Badge';
import { Button } from '../../../src/ui/Button';
import { Card } from '../../../src/ui/Card';
import { EmptyState } from '../../../src/ui/EmptyState';
import { Field } from '../../../src/ui/Field';
import { fontFamily } from '../../../src/ui/fonts';
import { Sheet } from '../../../src/ui/Sheet';
import { Skeleton } from '../../../src/ui/Skeleton';
import { toast } from '../../../src/ui/Toast';

type FilterChip = 'all' | 'expense' | 'income' | 'petrol';
const PAGE_LIMIT = '50';
const MIN_REASON = 5;

const CHIPS: { key: FilterChip; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'expense', label: 'Expenses' },
  { key: 'income', label: 'Income' },
  { key: 'petrol', label: 'Petrol' },
];

function ClipIcon() {
  return (
    <Svg
      width={16}
      height={16}
      viewBox="0 0 24 24"
      fill="none"
      accessibilityLabel="Bill attached"
    >
      <Path
        d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"
        stroke={colors.textMuted}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function BillPreview({ billKey, branchSlug }: { billKey: string; branchSlug: string }) {
  const token = getCurrentToken();
  const baseUrl = (process.env.EXPO_PUBLIC_API_BASE_URL ?? '').replace(/\/$/, '');

  const mockImg = useQuery({
    queryKey: ['b', branchSlug, 'bill-file', billKey],
    queryFn: async () => blobToDataUri(await api.epFile02(billKey)),
    enabled: IS_MOCK_MODE,
  });

  if (IS_MOCK_MODE) {
    if (mockImg.isLoading) return <Skeleton height={180} />;
    if (!mockImg.data) return null;
    return (
      <Image
        source={{ uri: mockImg.data }}
        style={styles.billImage}
        resizeMode="contain"
        accessibilityLabel="Bill photo"
      />
    );
  }

  const headers: Record<string, string> = { 'X-Client': 'android' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (branchSlug) headers['X-Branch'] = branchSlug;

  return (
    <Image
      source={{ uri: `${baseUrl}/api/files/${billKey}`, headers }}
      style={styles.billImage}
      resizeMode="contain"
      accessibilityLabel="Bill photo"
    />
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.detailRow}>
      <Text style={styles.detailLabel} maxFontSizeMultiplier={1.3}>
        {label}
      </Text>
      <Text style={styles.detailValue} maxFontSizeMultiplier={1.3}>
        {value}
      </Text>
    </View>
  );
}

// MOB-MONEY: Expenses and other income of the month (docs/10 §6, BR-TXN-01 to BR-TXN-06).
export default function MoneyTabScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const branchSlug = getCurrentBranchSlug() ?? '';
  const offline = useIsOffline();
  const currentMonth = monthOf(todayIST());

  const [month, setMonth] = useState(currentMonth);
  const [chip, setChip] = useState<FilterChip>('all');
  const [selected, setSelected] = useState<Transaction | null>(null);
  const [cancelStep, setCancelStep] = useState(false);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string>();
  const [voiding, setVoiding] = useState(false);
  const inFlight = useRef(false);

  const range = monthDateRange(month);
  const animateKey = `${branchSlug}:${month}`;

  const categoriesQuery = useQuery({
    queryKey: ['b', branchSlug, 'expense-categories'],
    queryFn: () => api.epTxn05(),
    enabled: Boolean(branchSlug),
  });

  const petrolCategoryId = categoriesQuery.data?.items.find((c) => c.system_key === 'petrol')?.id;

  const listQuery = useInfiniteQuery({
    queryKey: ['b', branchSlug, 'transactions', month, chip, petrolCategoryId ?? null],
    queryFn: ({ pageParam }) =>
      api.epTxn01({
        from: range.from,
        to: range.to,
        type: chip === 'income' ? 'income' : chip === 'expense' || chip === 'petrol' ? 'expense' : undefined,
        category_id: chip === 'petrol' && petrolCategoryId ? String(petrolCategoryId) : undefined,
        voided: 'no',
        limit: PAGE_LIMIT,
        cursor: pageParam,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.next_cursor ?? undefined,
    enabled: Boolean(branchSlug) && (chip !== 'petrol' || petrolCategoryId !== undefined),
  });

  const items: Transaction[] = [];
  for (const page of listQuery.data?.pages ?? []) {
    items.push(...page.items);
  }
  const totals = listQuery.data?.pages[0]?.totals ?? {
    expense_paise: 0,
    income_paise: 0,
    count: 0,
  };

  function closeSheet() {
    if (voiding) return;
    if (cancelStep && reason.trim() !== '') {
      Alert.alert('Discard changes?', undefined, [
        { text: 'Go back', style: 'cancel' },
        {
          text: 'Discard',
          style: 'destructive',
          onPress: () => {
            setSelected(null);
            setCancelStep(false);
            setReason('');
            setReasonError(undefined);
          },
        },
      ]);
      return;
    }
    setSelected(null);
    setCancelStep(false);
    setReason('');
    setReasonError(undefined);
  }

  async function handleVoid() {
    if (!selected || inFlight.current || voiding || offline) return;
    const trimmed = reason.trim();
    if (trimmed.length < MIN_REASON) {
      setReasonError('Give a reason of at least 5 characters.');
      return;
    }
    inFlight.current = true;
    setVoiding(true);
    setReasonError(undefined);
    try {
      await api.epTxn04(selected.id, { reason: trimmed });
      setSelected(null);
      setCancelStep(false);
      setReason('');
      toast.success('Entry cancelled.');
      void queryClient.invalidateQueries({ queryKey: ['b', branchSlug, 'transactions'] });
      void queryClient.invalidateQueries({ queryKey: ['b', branchSlug, 'dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['b', branchSlug, 'salary'] });
    } catch (err) {
      hapticError();
      handleMobileApiError(err, {
        onFieldErrors: (fields) => setReasonError(fields.reason),
        onRuleError: (message) => toast.error(message),
      });
    } finally {
      inFlight.current = false;
      setVoiding(false);
    }
  }

  const header = (
    <View style={styles.headerBlock}>
      <View style={styles.monthBar}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Previous month"
          onPress={() => setMonth((m) => shiftMonth(m, -1))}
          style={styles.stepBtn}
        >
          <Text style={styles.stepGlyph} maxFontSizeMultiplier={1.3}>
            ‹
          </Text>
        </Pressable>
        <Text style={styles.monthTitle} maxFontSizeMultiplier={1.3}>
          {formatMonthLabel(month)}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Next month"
          disabled={month >= currentMonth}
          onPress={() => setMonth((m) => shiftMonth(m, 1))}
          style={[styles.stepBtn, month >= currentMonth && styles.stepDisabled]}
        >
          <Text style={styles.stepGlyph} maxFontSizeMultiplier={1.3}>
            ›
          </Text>
        </Pressable>
      </View>

      <View style={styles.totalsRow}>
        <Card style={styles.totalCard}>
          <Text style={styles.totalLabel} maxFontSizeMultiplier={1.3}>
            Expenses
          </Text>
          <CountUpText
            value={totals.expense_paise}
            animateKey={animateKey}
            formatter={(v) => formatINR(v)}
            style={styles.totalValue}
          />
        </Card>
        <Card style={styles.totalCard}>
          <Text style={styles.totalLabel} maxFontSizeMultiplier={1.3}>
            Other income
          </Text>
          <CountUpText
            value={totals.income_paise}
            animateKey={animateKey}
            formatter={(v) => formatINR(v)}
            style={[styles.totalValue, styles.incomeVal]}
          />
        </Card>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chips}
      >
        {CHIPS.map((c) => {
          const active = chip === c.key;
          return (
            <Pressable
              key={c.key}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => setChip(c.key)}
              style={styles.chipHit}
            >
              <View style={[styles.chip, active ? styles.chipOn : styles.chipOff]}>
                <Text
                  style={[styles.chipText, active ? styles.chipTextOn : styles.chipTextOff]}
                  maxFontSizeMultiplier={1.3}
                >
                  {c.label}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );

  return (
    <View style={styles.screen}>
      <FlatList
        contentContainerStyle={styles.content}
        data={items}
        keyExtractor={(item) => String(item.id)}
        refreshControl={
          <RefreshControl
            refreshing={listQuery.isRefetching && !listQuery.isFetchingNextPage}
            onRefresh={() => void listQuery.refetch()}
            tintColor={colors.red}
          />
        }
        onEndReached={() => {
          if (listQuery.hasNextPage && !listQuery.isFetchingNextPage) {
            void listQuery.fetchNextPage();
          }
        }}
        onEndReachedThreshold={0.5}
        ListHeaderComponent={header}
        ListEmptyComponent={
          listQuery.isLoading ? (
            <View style={styles.loadingList}>
              {Array.from({ length: 5 }, (_, i) => (
                <Skeleton key={i} height={72} />
              ))}
            </View>
          ) : listQuery.isError ? (
            <EmptyState
              message={
                listQuery.error instanceof ApiError
                  ? listQuery.error.message
                  : 'Could not load entries.'
              }
              actionLabel="Retry"
              onAction={() => void listQuery.refetch()}
            />
          ) : (
            <EmptyState message="No entries this month" />
          )
        }
        ListFooterComponent={listQuery.isFetchingNextPage ? <Skeleton height={72} /> : undefined}
        renderItem={({ item }) => (
          <PressScale
            accessibilityRole="button"
            onPress={() => {
              setSelected(item);
              setCancelStep(false);
              setReason('');
              setReasonError(undefined);
            }}
            style={styles.row}
          >
            <View style={styles.rowInfo}>
              <View style={styles.titleRow}>
                <Text style={styles.rowTitle} maxFontSizeMultiplier={1.3}>
                  {item.category.name}
                </Text>
                {item.bill_key ? <ClipIcon /> : null}
                {item.category.system_key === 'salary' ? (
                  <Badge label="Salary" tone="info" />
                ) : null}
              </View>
              {item.note ? (
                <Text style={styles.rowMeta} maxFontSizeMultiplier={1.3} numberOfLines={1}>
                  {item.note}
                </Text>
              ) : null}
              <Text style={styles.rowMeta} maxFontSizeMultiplier={1.3}>
                {formatDate(item.txn_date)} · {METHOD_LABEL[item.method]}
                {item.vehicle_no ? ` · ${item.vehicle_no}` : ''}
              </Text>
            </View>
            <Text
              style={[styles.amount, item.type === 'income' && styles.incomeVal]}
              maxFontSizeMultiplier={1.3}
            >
              {item.type === 'income' ? `+${formatINR(item.amount_paise)}` : formatINR(item.amount_paise)}
            </Text>
          </PressScale>
        )}
      />

      <PressScale
        accessibilityRole="button"
        accessibilityLabel="Add entry"
        onPress={() => router.push('/(staff)/money/new')}
        style={styles.fab}
      >
        <Text style={styles.fabText} importantForAccessibility="no" maxFontSizeMultiplier={1.3}>
          +
        </Text>
      </PressScale>

      <Sheet
        visible={selected !== null}
        onClose={closeSheet}
        title={cancelStep ? 'Cancel entry' : (selected?.category.name ?? 'Entry')}
        footer={
          selected ? (
            cancelStep ? (
              <>
                <Button
                  label="Cancel entry"
                  variant="primary"
                  fullWidth
                  loading={voiding}
                  disabled={offline || voiding || reason.trim().length < MIN_REASON}
                  onPress={() => void handleVoid()}
                />
                <Button
                  label="Go back"
                  variant="secondary"
                  fullWidth
                  disabled={voiding}
                  onPress={() => setCancelStep(false)}
                />
              </>
            ) : (
              <>
                <Button
                  label="Cancel entry"
                  variant="danger-outline"
                  fullWidth
                  disabled={offline}
                  onPress={() => setCancelStep(true)}
                />
                <Button label="Close" variant="secondary" fullWidth onPress={closeSheet} />
              </>
            )
          ) : null
        }
      >
        {selected ? (
          cancelStep ? (
            <View style={styles.sheetStack}>
              <Text style={styles.sheetText} maxFontSizeMultiplier={1.3}>
                Cancel this entry of {formatINR(selected.amount_paise)}? It stays in the record as
                cancelled and leaves all totals.
              </Text>
              <Field
                label="Reason"
                required
                placeholder="Give a reason (at least 5 characters)"
                value={reason}
                onChangeText={(text) => {
                  setReason(text);
                  setReasonError(undefined);
                }}
                error={reasonError}
                multiline
                numberOfLines={3}
                maxLength={500}
              />
            </View>
          ) : (
            <View style={styles.sheetStack}>
              <DetailRow
                label="Type"
                value={selected.type === 'income' ? 'Other income' : 'Expense'}
              />
              <DetailRow label="Category" value={selected.category.name} />
              <DetailRow label="Amount" value={formatINR(selected.amount_paise)} />
              <DetailRow label="Date" value={formatDate(selected.txn_date)} />
              <DetailRow label="Method" value={METHOD_LABEL[selected.method]} />
              {selected.note ? <DetailRow label="Note" value={selected.note} /> : null}
              {selected.vehicle_no ? (
                <DetailRow label="Vehicle" value={selected.vehicle_no} />
              ) : null}
              {selected.litres_milli !== null ? (
                <DetailRow label="Litres" value={`${(selected.litres_milli / 1000).toFixed(2)} L`} />
              ) : null}
              {selected.odometer_km !== null ? (
                <DetailRow label="Odometer" value={`${selected.odometer_km} km`} />
              ) : null}
              {selected.station ? <DetailRow label="Station" value={selected.station} /> : null}
              {selected.staff ? <DetailRow label="Staff" value={selected.staff.name} /> : null}
              {selected.salary_month ? (
                <DetailRow label="Salary month" value={formatMonthLabel(selected.salary_month)} />
              ) : null}
              <DetailRow label="Entered by" value={selected.created_by_name} />
              {selected.bill_key ? (
                <BillPreview billKey={selected.bill_key} branchSlug={branchSlug} />
              ) : null}
            </View>
          )
        ) : null}
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    padding: space[4],
    gap: space[2],
    paddingBottom: space[16] + space[4],
  },
  headerBlock: {
    gap: space[3],
    marginBottom: space[1],
  },
  monthBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: space[2],
  },
  stepBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepDisabled: {
    opacity: 0.35,
  },
  stepGlyph: {
    fontSize: 26,
    color: colors.text,
  },
  monthTitle: {
    fontFamily: fontFamily.display,
    fontSize: typeScale.sectionTitle.sizePhone,
    fontWeight: '700',
    color: colors.text,
  },
  totalsRow: {
    flexDirection: 'row',
    gap: space[3],
  },
  totalCard: {
    flex: 1,
    gap: 2,
  },
  totalLabel: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.caption.sizePhone,
    fontWeight: '600',
    color: colors.textMuted,
    textTransform: 'uppercase',
  },
  totalValue: {
    fontFamily: fontFamily.display,
    fontSize: typeScale.kpi.sizePhone,
    fontWeight: '700',
    color: colors.text,
  },
  incomeVal: {
    color: colors.successText,
  },
  chips: {
    gap: space[2],
  },
  chipHit: {
    minHeight: 44,
    justifyContent: 'center',
  },
  chip: {
    height: 30,
    borderRadius: radius.full,
    paddingHorizontal: space[3],
    justifyContent: 'center',
  },
  chipOn: {
    backgroundColor: colors.black,
  },
  chipOff: {
    backgroundColor: colors.muted,
  },
  chipText: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.label.sizePhone,
    fontWeight: '600',
  },
  chipTextOn: {
    color: colors.white,
  },
  chipTextOff: {
    color: colors.textMuted,
  },
  loadingList: {
    gap: space[2],
  },
  row: {
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[3],
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: space[3],
    paddingVertical: space[3],
  },
  rowInfo: {
    flex: 1,
    gap: 2,
  },
  titleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: space[2],
  },
  rowTitle: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: 16,
    fontWeight: '600',
    color: colors.text,
  },
  rowMeta: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.caption.sizePhone,
    color: colors.textMuted,
  },
  amount: {
    fontFamily: fontFamily.sansBold,
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
  },
  fab: {
    position: 'absolute',
    right: space[4],
    bottom: space[4],
    width: 56,
    height: 56,
    borderRadius: radius.full,
    backgroundColor: colors.red,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fabText: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: 28,
    lineHeight: 32,
    fontWeight: '600',
    color: colors.white,
  },
  sheetStack: {
    gap: space[3],
  },
  sheetText: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.body.sizePhone,
    color: colors.textSecondary,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: space[3],
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingBottom: space[2],
  },
  detailLabel: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.label.sizePhone,
    fontWeight: '600',
    color: colors.textMuted,
  },
  detailValue: {
    flex: 1,
    textAlign: 'right',
    fontFamily: fontFamily.sans,
    fontSize: typeScale.body.sizePhone,
    color: colors.text,
  },
  billImage: {
    width: '100%',
    height: 220,
    borderRadius: radius.sm,
    backgroundColor: colors.subtle,
  },
});
