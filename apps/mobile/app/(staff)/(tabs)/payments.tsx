import {
  ApiError,
  formatDate,
  formatINR,
  monthOf,
  todayIST,
  type DuesItem,
  type EpPay07Response,
  type Estimate,
  type Payment,
  type Queued,
  type SkipReason,
} from '@pulikkal/shared';
import { colors, radius, space, typeScale } from '@pulikkal/shared/tokens';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { api, handleMobileApiError } from '../../../src/api';
import { sendWithActionKey, type ActionKeyMap } from '../../../src/lib/action-key';
import { useIsOffline } from '../../../src/lib/online';
import { METHOD_LABEL } from '../../../src/lib/receipt';
import { hapticError } from '../../../src/motion/haptics';
import { ListStagger } from '../../../src/motion/ListStagger';
import { PressScale } from '../../../src/motion/PressScale';
import { getCurrentBranchSlug } from '../../../src/session';
import { Badge } from '../../../src/ui/Badge';
import { Button } from '../../../src/ui/Button';
import { Card } from '../../../src/ui/Card';
import { DateField } from '../../../src/ui/DateField';
import { EmptyState } from '../../../src/ui/EmptyState';
import { Field } from '../../../src/ui/Field';
import { fontFamily } from '../../../src/ui/fonts';
import { Sheet } from '../../../src/ui/Sheet';
import { Skeleton } from '../../../src/ui/Skeleton';
import { toast } from '../../../src/ui/Toast';

type Segment = 'dues' | 'received';
const PAGE_LIMIT = '50';
const NO_FADE_INDEX = 8;

const SKIP_REASON_LABEL: Record<SkipReason, string> = {
  already_today: 'Already reminded today',
  blocked: 'Do not message',
  invalid_number: 'Not on WhatsApp',
  archived: 'Archived',
  no_balance: 'No balance',
};

function reminderToast(message: EpPay07Response['message'], name: string): string {
  switch (message) {
    case 'queued':
      return `Reminder queued for ${name}.`;
    case 'already_today':
      return `${name} was already reminded today.`;
    case 'blocked':
      return `${name} is marked Do not message.`;
    case 'invalid_number':
      return `${name}'s number is not on WhatsApp.`;
    case 'off':
      return 'Balance reminders are switched off.';
    case 'no_sender':
      return 'No WhatsApp number is linked to this branch.';
  }
}

function diffDays(fromIso: string, toIso: string): number {
  const a = Date.parse(`${fromIso}T00:00:00Z`);
  const b = Date.parse(`${toIso}T00:00:00Z`);
  return Math.round((b - a) / 86_400_000);
}

function formatDurationMinutes(minutes: number): string {
  if (minutes < 1) return 'less than 1 min';
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hrs === 0) return `${mins} min`;
  if (mins === 0) return `${hrs} h`;
  return `${hrs} h ${mins} min`;
}

function formatFinishClock(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  // Convert UTC timestamp to IST (+330 min) cleanly without relying on host TZ.
  const ist = new Date(parsed.getTime() + 330 * 60 * 1000);
  const h24 = ist.getUTCHours();
  const min = String(ist.getUTCMinutes()).padStart(2, '0');
  const ampm = h24 >= 12 ? 'pm' : 'am';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${min} ${ampm}`;
}

function formatEstimateLine(est: Estimate): string {
  if (est.minutes === -1) {
    return 'Sending is paused. The messages will wait.';
  }
  const timeText = formatFinishClock(est.finishes_at);
  if (est.spills_to_next_day) {
    return `About ${formatDurationMinutes(est.minutes)}, finishing on ${formatDate(est.finishes_at)} around ${timeText}.`;
  }
  return `About ${formatDurationMinutes(est.minutes)}, finishing ${timeText}.`;
}

function DuesRow({
  item,
  today,
  index,
  fadeIn,
  reminding,
  disabled,
  onRemind,
  onPay,
}: {
  item: DuesItem;
  today: string;
  index: number;
  fadeIn: boolean;
  reminding: boolean;
  disabled: boolean;
  onRemind: () => void;
  onPay: () => void;
}) {
  const [staggerIndex] = useState(() => (fadeIn ? index : NO_FADE_INDEX));
  const days = item.test_date ? diffDays(today, item.test_date) : null;
  const testSoonLabel =
    days === null
      ? ''
      : days <= 0
        ? 'Test today'
        : days === 1
          ? 'Test in 1 day'
          : `Test in ${days} days`;

  return (
    <ListStagger index={staggerIndex}>
      <Card style={styles.rowCard}>
        <View style={styles.rowTop}>
          <View style={styles.rowInfo}>
            <Text style={styles.rowTitle} maxFontSizeMultiplier={1.3}>
              {item.name}
            </Text>
            <Text style={styles.rowMeta} maxFontSizeMultiplier={1.3}>
              {item.code} · {item.licence_class}
            </Text>
          </View>
          <Text style={styles.balanceRed} maxFontSizeMultiplier={1.3}>
            {formatINR(item.money.balance_paise)}
          </Text>
        </View>

        <View style={styles.metaRow}>
          {item.overdue ? (
            <Badge label="Test date passed" tone="danger" />
          ) : item.test_soon ? (
            <Badge label={testSoonLabel} tone="warning" />
          ) : null}
          {item.test_date ? (
            <Text style={styles.rowMeta} maxFontSizeMultiplier={1.3}>
              Test {formatDate(item.test_date)}
            </Text>
          ) : null}
          {item.last_reminded_on ? (
            <Text style={styles.rowMeta} maxFontSizeMultiplier={1.3}>
              Reminded {formatDate(item.last_reminded_on)}
            </Text>
          ) : null}
        </View>

        <View style={styles.rowActions}>
          <Button
            label="Remind"
            variant="whatsapp"
            size="sm"
            loading={reminding}
            disabled={disabled}
            onPress={onRemind}
            style={styles.rowActionBtn}
          />
          <Button
            label="Pay"
            variant="secondary"
            size="sm"
            onPress={onPay}
            style={styles.rowActionBtn}
          />
        </View>
      </Card>
    </ListStagger>
  );
}

function ReceivedRow({ item, onPress }: { item: Payment; onPress: () => void }) {
  const isVoided = item.voided_at !== null;
  const isRefund = item.kind === 'refund';
  const amountText = isRefund ? `−${formatINR(item.amount_paise)}` : formatINR(item.amount_paise);

  return (
    <PressScale accessibilityRole="button" onPress={onPress} style={styles.receivedRow}>
      <View style={styles.rowInfo}>
        <View style={styles.badgeLine}>
          <Text style={styles.rowTitle} maxFontSizeMultiplier={1.3}>
            {item.student.name}
          </Text>
          {isRefund ? <Badge label="Refund" tone="warning" /> : null}
          {isVoided ? <Badge label="Cancelled" tone="danger" /> : null}
        </View>
        <Text style={styles.rowMeta} maxFontSizeMultiplier={1.3}>
          {item.receipt_no} · {formatDate(item.paid_on)} · {METHOD_LABEL[item.method]}
        </Text>
        {isVoided && item.void_reason ? (
          <Text style={styles.rowMeta} maxFontSizeMultiplier={1.3}>
            {item.void_reason}
          </Text>
        ) : null}
      </View>
      <Text
        style={[styles.receivedAmount, isVoided && styles.struck]}
        maxFontSizeMultiplier={1.3}
      >
        {amountText}
      </Text>
    </PressScale>
  );
}

// MOB-DUES: Payments tab with Dues and Received segments (docs/10 §6, BR-FEE-11 to BR-FEE-14).
export default function PaymentsTabScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const branchSlug = getCurrentBranchSlug() ?? '';
  const offline = useIsOffline();
  const today = todayIST();
  const monthStart = `${monthOf(today)}-01`;

  const [segment, setSegment] = useState<Segment>('dues');
  const [fromDate, setFromDate] = useState(monthStart);
  const [toDate, setToDate] = useState(today);
  const [fadeInDues, setFadeInDues] = useState(true);
  const [remindingId, setRemindingId] = useState<number | null>(null);
  const [dryRunLoading, setDryRunLoading] = useState(false);
  const [bulkPreview, setBulkPreview] = useState<Queued | null>(null);
  const [sendingBulk, setSendingBulk] = useState(false);
  const [paySearchOpen, setPaySearchOpen] = useState(false);
  const [payQuery, setPayQuery] = useState('');

  const inFlight = useRef(false);
  const keys = useRef<ActionKeyMap>(new Map());

  const duesQuery = useInfiniteQuery({
    queryKey: ['b', branchSlug, 'dues'],
    queryFn: ({ pageParam }) => api.epPay06({ limit: PAGE_LIMIT, cursor: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.next_cursor ?? undefined,
    enabled: Boolean(branchSlug) && segment === 'dues',
  });

  const receivedQuery = useInfiniteQuery({
    queryKey: ['b', branchSlug, 'payments', fromDate, toDate],
    queryFn: ({ pageParam }) =>
      api.epPay01({ from: fromDate, to: toDate, limit: PAGE_LIMIT, cursor: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.next_cursor ?? undefined,
    enabled: Boolean(branchSlug) && segment === 'received',
  });

  const searchQuery = useQuery({
    queryKey: ['b', branchSlug, 'search', payQuery.trim()],
    queryFn: () => api.epDash04({ q: payQuery.trim() }),
    enabled: paySearchOpen && payQuery.trim().length >= 2 && Boolean(branchSlug),
  });

  const duesItems: DuesItem[] = [];
  for (const page of duesQuery.data?.pages ?? []) {
    duesItems.push(...page.items);
  }
  const duesTotals = duesQuery.data?.pages[0]?.totals ?? { students: 0, outstanding_paise: 0 };

  const receivedItems: Payment[] = [];
  for (const page of receivedQuery.data?.pages ?? []) {
    receivedItems.push(...page.items);
  }
  const receivedTotals = receivedQuery.data?.pages[0]?.totals ?? {
    received_paise: 0,
    refunded_paise: 0,
    voided_paise: 0,
    count: 0,
  };

  useEffect(() => {
    if (duesItems.length > 0) setFadeInDues(false);
  }, [duesItems.length]);

  async function handleRemindOne(item: DuesItem) {
    if (inFlight.current || offline) return;
    inFlight.current = true;
    setRemindingId(item.id);
    try {
      const answer = await sendWithActionKey(
        keys.current,
        `remind:${item.id}`,
        { student_id: item.id },
        (key) => api.epPay07(item.id, { idempotencyKey: key }),
      );
      toast.info(reminderToast(answer.message, item.name));
      void queryClient.invalidateQueries({ queryKey: ['b', branchSlug, 'dues'] });
    } catch (err) {
      hapticError();
      handleMobileApiError(err, {
        ruleMessages: { NO_BALANCE: 'There is no balance to remind about.' },
      });
    } finally {
      inFlight.current = false;
      setRemindingId(null);
    }
  }

  async function handleOpenRemindAll() {
    if (inFlight.current || offline || dryRunLoading) return;
    setDryRunLoading(true);
    const body = { scope: 'all' as const, dry_run: true };
    try {
      const preview = await sendWithActionKey(keys.current, 'remind-all-check', body, (key) =>
        api.epPay08(body, { idempotencyKey: key }),
      );
      setBulkPreview(preview);
    } catch (err) {
      hapticError();
      handleMobileApiError(err);
    } finally {
      setDryRunLoading(false);
    }
  }

  async function handleConfirmRemindAll() {
    if (!bulkPreview || inFlight.current || offline || sendingBulk) return;
    inFlight.current = true;
    setSendingBulk(true);
    const body = { scope: 'all' as const, dry_run: false };
    try {
      const answer = await sendWithActionKey(keys.current, 'remind-all', body, (key) =>
        api.epPay08(body, { idempotencyKey: key }),
      );
      setBulkPreview(null);
      toast.success(`${answer.queued} reminders queued`);
      void queryClient.invalidateQueries({ queryKey: ['b', branchSlug, 'dues'] });
    } catch (err) {
      hapticError();
      handleMobileApiError(err);
    } finally {
      inFlight.current = false;
      setSendingBulk(false);
    }
  }

  const segmentBar = (
    <View style={styles.segmentWrap}>
      {(['dues', 'received'] as const).map((key) => {
        const active = segment === key;
        return (
          <Pressable
            key={key}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => setSegment(key)}
            style={[styles.segmentBtn, active && styles.segmentBtnOn]}
          >
            <Text
              style={[styles.segmentText, active && styles.segmentTextOn]}
              maxFontSizeMultiplier={1.3}
            >
              {key === 'dues' ? 'Dues' : 'Received'}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );

  return (
    <View style={styles.screen}>
      {segment === 'dues' ? (
        <FlatList
          contentContainerStyle={styles.content}
          data={duesItems}
          keyExtractor={(item) => String(item.id)}
          refreshControl={
            <RefreshControl
              refreshing={duesQuery.isRefetching && !duesQuery.isFetchingNextPage}
              onRefresh={() => void duesQuery.refetch()}
              tintColor={colors.red}
            />
          }
          onEndReached={() => {
            if (duesQuery.hasNextPage && !duesQuery.isFetchingNextPage) {
              void duesQuery.fetchNextPage();
            }
          }}
          onEndReachedThreshold={0.5}
          ListHeaderComponent={
            <View style={styles.headerBlock}>
              {segmentBar}
              <Card style={styles.totalsCard}>
                <View style={styles.totalsRow}>
                  <View style={styles.totalItem}>
                    <Text style={styles.totalLabel} maxFontSizeMultiplier={1.3}>
                      Students owing
                    </Text>
                    <Text style={styles.totalValue} maxFontSizeMultiplier={1.3}>
                      {duesTotals.students}
                    </Text>
                  </View>
                  <View style={styles.totalItem}>
                    <Text style={styles.totalLabel} maxFontSizeMultiplier={1.3}>
                      Outstanding
                    </Text>
                    <Text style={[styles.totalValue, styles.balanceRed]} maxFontSizeMultiplier={1.3}>
                      {formatINR(duesTotals.outstanding_paise)}
                    </Text>
                  </View>
                </View>
                {duesTotals.students > 0 ? (
                  <Button
                    label="Remind all"
                    variant="whatsapp"
                    size="md"
                    fullWidth
                    loading={dryRunLoading}
                    disabled={offline || dryRunLoading || remindingId !== null}
                    onPress={() => void handleOpenRemindAll()}
                  />
                ) : null}
              </Card>
            </View>
          }
          ListEmptyComponent={
            duesQuery.isLoading ? (
              <View style={styles.loadingList}>
                {Array.from({ length: 5 }, (_, i) => (
                  <Skeleton key={i} height={116} />
                ))}
              </View>
            ) : duesQuery.isError ? (
              <EmptyState
                message={
                  duesQuery.error instanceof ApiError
                    ? duesQuery.error.message
                    : 'Could not load dues.'
                }
                actionLabel="Retry"
                onAction={() => void duesQuery.refetch()}
              />
            ) : (
              <EmptyState message="No pending fees" />
            )
          }
          ListFooterComponent={duesQuery.isFetchingNextPage ? <Skeleton height={116} /> : undefined}
          renderItem={({ item, index }) => (
            <DuesRow
              item={item}
              today={today}
              index={index}
              fadeIn={fadeInDues}
              reminding={remindingId === item.id}
              disabled={offline || remindingId !== null}
              onRemind={() => void handleRemindOne(item)}
              onPay={() => router.push(`/(staff)/students/${item.id}/pay`)}
            />
          )}
        />
      ) : (
        <FlatList
          contentContainerStyle={styles.content}
          data={receivedItems}
          keyExtractor={(item) => String(item.id)}
          refreshControl={
            <RefreshControl
              refreshing={receivedQuery.isRefetching && !receivedQuery.isFetchingNextPage}
              onRefresh={() => void receivedQuery.refetch()}
              tintColor={colors.red}
            />
          }
          onEndReached={() => {
            if (receivedQuery.hasNextPage && !receivedQuery.isFetchingNextPage) {
              void receivedQuery.fetchNextPage();
            }
          }}
          onEndReachedThreshold={0.5}
          ListHeaderComponent={
            <View style={styles.headerBlock}>
              {segmentBar}
              <View style={styles.dateRow}>
                <View style={styles.dateCol}>
                  <DateField
                    label="From"
                    value={fromDate}
                    onChange={(iso) => setFromDate(iso)}
                    maximumDate={toDate}
                  />
                </View>
                <View style={styles.dateCol}>
                  <DateField
                    label="To"
                    value={toDate}
                    onChange={(iso) => setToDate(iso)}
                    minimumDate={fromDate}
                    maximumDate={today}
                  />
                </View>
              </View>
              <Card style={styles.totalsCard}>
                <View style={styles.totalsGrid}>
                  <View style={styles.totalCell}>
                    <Text style={styles.totalLabel} maxFontSizeMultiplier={1.3}>
                      Received
                    </Text>
                    <Text style={styles.totalValue} maxFontSizeMultiplier={1.3}>
                      {formatINR(receivedTotals.received_paise)}
                    </Text>
                  </View>
                  <View style={styles.totalCell}>
                    <Text style={styles.totalLabel} maxFontSizeMultiplier={1.3}>
                      Refunded
                    </Text>
                    <Text style={styles.totalValue} maxFontSizeMultiplier={1.3}>
                      {formatINR(receivedTotals.refunded_paise)}
                    </Text>
                  </View>
                  <View style={styles.totalCell}>
                    <Text style={styles.totalLabel} maxFontSizeMultiplier={1.3}>
                      Cancelled
                    </Text>
                    <Text style={styles.totalValue} maxFontSizeMultiplier={1.3}>
                      {formatINR(receivedTotals.voided_paise)}
                    </Text>
                  </View>
                  <View style={styles.totalCell}>
                    <Text style={styles.totalLabel} maxFontSizeMultiplier={1.3}>
                      Entries
                    </Text>
                    <Text style={styles.totalValue} maxFontSizeMultiplier={1.3}>
                      {receivedTotals.count}
                    </Text>
                  </View>
                </View>
                <Button
                  label="Record payment"
                  variant="primary"
                  size="md"
                  fullWidth
                  onPress={() => {
                    setPayQuery('');
                    setPaySearchOpen(true);
                  }}
                />
              </Card>
            </View>
          }
          ListEmptyComponent={
            receivedQuery.isLoading ? (
              <View style={styles.loadingList}>
                {Array.from({ length: 5 }, (_, i) => (
                  <Skeleton key={i} height={72} />
                ))}
              </View>
            ) : receivedQuery.isError ? (
              <EmptyState
                message={
                  receivedQuery.error instanceof ApiError
                    ? receivedQuery.error.message
                    : 'Could not load payments.'
                }
                actionLabel="Retry"
                onAction={() => void receivedQuery.refetch()}
              />
            ) : (
              <EmptyState message="No payments in this period." />
            )
          }
          ListFooterComponent={
            receivedQuery.isFetchingNextPage ? <Skeleton height={72} /> : undefined
          }
          renderItem={({ item }) => (
            <ReceivedRow
              item={item}
              onPress={() => router.push(`/(staff)/payments/${item.id}`)}
            />
          )}
        />
      )}

      <Sheet
        visible={bulkPreview !== null}
        onClose={() => {
          if (!sendingBulk) setBulkPreview(null);
        }}
        title="Remind all"
        footer={
          bulkPreview ? (
            <>
              <Button
                label={`Send ${bulkPreview.estimate.count} reminders`}
                variant="whatsapp"
                fullWidth
                loading={sendingBulk}
                disabled={offline || sendingBulk || bulkPreview.estimate.count === 0}
                onPress={() => void handleConfirmRemindAll()}
              />
              <Button
                label="Go back"
                variant="secondary"
                fullWidth
                disabled={sendingBulk}
                onPress={() => setBulkPreview(null)}
              />
            </>
          ) : null
        }
      >
        {bulkPreview ? (
          <View style={styles.sheetStack}>
            <Text style={styles.sheetStrong} maxFontSizeMultiplier={1.3}>
              {bulkPreview.estimate.count} students. {formatEstimateLine(bulkPreview.estimate)}
            </Text>
            {bulkPreview.skipped.length > 0 ? (
              <View style={styles.skipBox}>
                <Text style={styles.skipTitle} maxFontSizeMultiplier={1.3}>
                  {bulkPreview.skipped.length} left out
                </Text>
                {bulkPreview.skipped.map((entry) => (
                  <Text
                    key={`${entry.student.id}-${entry.reason}`}
                    style={styles.skipRow}
                    maxFontSizeMultiplier={1.3}
                  >
                    {entry.student.name} ({entry.student.code}) —{' '}
                    {SKIP_REASON_LABEL[entry.reason] ?? entry.reason}
                  </Text>
                ))}
              </View>
            ) : null}
          </View>
        ) : null}
      </Sheet>

      <Sheet
        visible={paySearchOpen}
        onClose={() => setPaySearchOpen(false)}
        title="Record payment"
        footer={
          <Button
            label="Cancel"
            variant="ghost"
            fullWidth
            onPress={() => setPaySearchOpen(false)}
          />
        }
      >
        <Field
          label="Find student"
          placeholder="Type name, code or phone…"
          value={payQuery}
          onChangeText={setPayQuery}
        />
        {payQuery.trim().length < 2 ? (
          <Text style={styles.rowMeta} maxFontSizeMultiplier={1.3}>
            Type at least 2 characters to search.
          </Text>
        ) : searchQuery.isLoading ? (
          <Skeleton height={48} />
        ) : (searchQuery.data?.items.length ?? 0) === 0 ? (
          <Text style={styles.rowMeta} maxFontSizeMultiplier={1.3}>
            No student found.
          </Text>
        ) : (
          <View style={styles.searchList}>
            {searchQuery.data!.items.map((s) => (
              <Pressable
                key={s.id}
                onPress={() => {
                  setPaySearchOpen(false);
                  router.push(`/(staff)/students/${s.id}/pay`);
                }}
                accessibilityRole="button"
                style={({ pressed }) => [styles.searchRow, pressed && styles.rowPressed]}
              >
                <View style={styles.rowInfo}>
                  <Text style={styles.rowTitle} maxFontSizeMultiplier={1.3}>
                    {s.name}
                  </Text>
                  <Text style={styles.rowMeta} maxFontSizeMultiplier={1.3}>
                    {s.code} · {s.whatsapp}
                  </Text>
                </View>
                <Text style={styles.selectLink} maxFontSizeMultiplier={1.3}>
                  Select
                </Text>
              </Pressable>
            ))}
          </View>
        )}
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
    gap: space[3],
    paddingBottom: space[10],
  },
  headerBlock: {
    gap: space[3],
  },
  segmentWrap: {
    flexDirection: 'row',
    borderRadius: radius.sm,
    backgroundColor: colors.muted,
    padding: 3,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.sm - 2,
  },
  segmentBtnOn: {
    backgroundColor: colors.black,
  },
  segmentText: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.body.sizePhone,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  segmentTextOn: {
    color: colors.white,
  },
  totalsCard: {
    gap: space[3],
  },
  totalsRow: {
    flexDirection: 'row',
    gap: space[3],
  },
  totalsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[3],
  },
  totalItem: {
    flex: 1,
    gap: 2,
  },
  totalCell: {
    width: '46%',
    flexGrow: 1,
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
    fontSize: typeScale.sectionTitle.sizePhone,
    fontWeight: '700',
    color: colors.text,
  },
  balanceRed: {
    fontFamily: fontFamily.display,
    fontSize: typeScale.sectionTitle.sizePhone,
    fontWeight: '700',
    color: colors.red,
  },
  dateRow: {
    flexDirection: 'row',
    gap: space[2],
  },
  dateCol: {
    flex: 1,
  },
  loadingList: {
    gap: space[2],
  },
  rowCard: {
    gap: space[2],
  },
  rowTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: space[2],
  },
  rowInfo: {
    flex: 1,
    gap: 2,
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
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: space[2],
  },
  rowActions: {
    flexDirection: 'row',
    gap: space[2],
    marginTop: space[1],
  },
  rowActionBtn: {
    flex: 1,
  },
  receivedRow: {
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
  badgeLine: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: space[2],
  },
  receivedAmount: {
    fontFamily: fontFamily.sansBold,
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
  },
  struck: {
    color: colors.textMuted,
    textDecorationLine: 'line-through',
  },
  sheetStack: {
    gap: space[3],
  },
  sheetStrong: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.body.sizePhone,
    fontWeight: '600',
    color: colors.text,
  },
  skipBox: {
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.subtle,
    padding: space[3],
    gap: space[1],
  },
  skipTitle: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.label.sizePhone,
    fontWeight: '600',
    color: colors.text,
  },
  skipRow: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.caption.sizePhone,
    color: colors.textSecondary,
  },
  searchList: {
    gap: space[2],
  },
  searchRow: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[2],
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: space[2],
  },
  rowPressed: {
    backgroundColor: colors.muted,
  },
  selectLink: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.label.sizePhone,
    fontWeight: '600',
    color: colors.red,
  },
});
