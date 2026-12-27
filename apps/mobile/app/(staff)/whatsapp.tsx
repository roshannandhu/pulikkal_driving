import {
  ApiError,
  directAddsLine,
  formatDate,
  formatPhoneDisplay,
  type OutboxItem,
  type OutboxStatus,
  type SenderStatus,
} from '@pulikkal/shared';
import { colors, radius, space, typeScale } from '@pulikkal/shared/tokens';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  FlatList,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { api, handleMobileApiError } from '../../src/api';
import { useBackFallback, useGoBack } from '../../src/lib/back-navigation';
import { formatMinutesAsClock } from '../../src/lib/month';
import { useIsOffline } from '../../src/lib/online';
import {
  ALREADY_CONNECTED_TEXT,
  CODE_EXPIRED_TEXT,
  buildCodeLinkBody,
  canConnectWithCode,
  codeStepOf,
} from '../../src/lib/wa-link';
import { hapticError, hapticSuccess } from '../../src/motion/haptics';
import { PressScale } from '../../src/motion/PressScale';
import { getCurrentBranchSlug } from '../../src/session';
import { Badge, type BadgeTone } from '../../src/ui/Badge';
import { Button } from '../../src/ui/Button';
import { Card } from '../../src/ui/Card';
import { EmptyState } from '../../src/ui/EmptyState';
import { Field } from '../../src/ui/Field';
import { fontFamily } from '../../src/ui/fonts';
import { Sheet } from '../../src/ui/Sheet';
import { Skeleton } from '../../src/ui/Skeleton';
import { toast } from '../../src/ui/Toast';

type Segment = 'pending' | 'failed' | 'expired' | 'sent';
const PAGE_LIMIT = '50';

const SEGMENTS: { key: Segment; label: string }[] = [
  { key: 'pending', label: 'Waiting' },
  { key: 'failed', label: 'Failed' },
  { key: 'expired', label: 'Expired' },
  { key: 'sent', label: 'Sent' },
];

const SENDER_STATUS_META: Record<SenderStatus, { label: string; tone: BadgeTone }> = {
  connected: { label: 'Connected', tone: 'success' },
  pairing: { label: 'Pairing', tone: 'info' },
  disconnected: { label: 'Disconnected', tone: 'danger' },
  logged_out: { label: 'Logged out', tone: 'danger' },
  unlinked: { label: 'Not linked', tone: 'neutral' },
};

const OUTBOX_STATUS_META: Record<OutboxStatus, { label: string; tone: BadgeTone }> = {
  pending: { label: 'Waiting', tone: 'info' },
  leased: { label: 'Sending', tone: 'info' },
  sent: { label: 'Sent', tone: 'success' },
  sent_manual: { label: 'Sent by hand', tone: 'success' },
  failed: { label: 'Failed', tone: 'danger' },
  expired: { label: 'Expired', tone: 'warning' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
  skipped: { label: 'Skipped', tone: 'neutral' },
};

const KIND_LABELS: Record<string, string> = {
  welcome: 'Welcome',
  payment_received: 'Payment received',
  payment_cancelled: 'Payment cancelled',
  refund_issued: 'Refund',
  fee_reminder: 'Balance reminder',
  group_invite: 'Group invite',
  safety_class_reminder: 'Road Safety Class reminder',
  safety_class_changed: 'Road Safety Class changed',
  safety_class_cancelled: 'Road Safety Class cancelled',
  extra_classes: 'Extra classes added',
  announcement: 'Announcement',
};

function kindLabel(kind: string): string {
  return KIND_LABELS[kind] ?? kind;
}

function formatPauseReason(reason: string | null): string {
  if (!reason) return 'Sending is paused';
  if (reason === 'manual') return 'Paused by owner';
  if (reason === 'failures') return 'Paused after repeated failures';
  if (reason === 'logged_out') return 'Paused because WhatsApp logged out';
  return reason;
}

// MOB-WA-STATUS: WhatsApp sender status, queue counts, message log & manual actions (docs/10 §6, BR-WA-18).
export default function WhatsAppStatusScreen() {
  const goBack = useGoBack('/(staff)/(tabs)/more');
  useBackFallback('/(staff)/(tabs)/more');
  const queryClient = useQueryClient();
  const branchSlug = getCurrentBranchSlug() ?? '';
  const offline = useIsOffline();

  const [segment, setSegment] = useState<Segment>('pending');
  const [selected, setSelected] = useState<OutboxItem | null>(null);
  const [acting, setActing] = useState<'retry' | 'cancel' | 'mark' | null>(null);
  const inFlight = useRef(false);
  // "Connect with a code" (docs/10 MOB-WA-STATUS, D-097).
  const [connectOpen, setConnectOpen] = useState(false);
  const [linkPhone, setLinkPhone] = useState('91');
  const [linkError, setLinkError] = useState<string>();
  const [linkStarting, setLinkStarting] = useState(false);
  const [linkStarted, setLinkStarted] = useState(false);

  const statusQuery = useQuery({
    queryKey: ['b', branchSlug, 'wa', 'status'],
    queryFn: () => api.epWa01(),
    enabled: Boolean(branchSlug),
  });

  // EP-WA-14: read every 2 seconds while the sheet is open and a code was asked for.
  const linkQuery = useQuery({
    queryKey: ['b', branchSlug, 'wa', 'link'],
    queryFn: () => api.epWa14(),
    enabled: Boolean(branchSlug) && connectOpen && linkStarted,
    refetchInterval: (query) => (query.state.data?.status === 'connected' ? false : 2000),
  });
  const codeStep = linkStarted ? codeStepOf(linkQuery.data) : 'waiting';

  // When the phone has linked, the sheet says so, then closes and the status card is read again.
  useEffect(() => {
    if (codeStep !== 'connected' || !connectOpen) return;
    hapticSuccess();
    toast.success('WhatsApp is connected');
    void queryClient.invalidateQueries({ queryKey: ['b', branchSlug, 'wa', 'status'] });
    const timer = setTimeout(() => setConnectOpen(false), 2000);
    return () => clearTimeout(timer);
  }, [codeStep, connectOpen, queryClient, branchSlug]);

  function openConnect() {
    setLinkPhone('91');
    setLinkError(undefined);
    setLinkStarted(false);
    queryClient.removeQueries({ queryKey: ['b', branchSlug, 'wa', 'link'] });
    setConnectOpen(true);
  }

  // EP-WA-13 (not Idem): asks WhatsApp for an 8-character code for this number.
  async function requestCode() {
    if (linkStarting || offline) return;
    const built = buildCodeLinkBody(linkPhone);
    if ('error' in built) {
      setLinkError(built.error);
      return;
    }
    setLinkError(undefined);
    setLinkStarting(true);
    try {
      const state = await api.epWa13(built.body);
      queryClient.setQueryData(['b', branchSlug, 'wa', 'link'], state);
      setLinkStarted(true);
    } catch (err) {
      hapticError();
      if (err instanceof ApiError && err.code === 'WRONG_STATUS') {
        setLinkError(ALREADY_CONNECTED_TEXT);
      } else {
        handleMobileApiError(err, {
          onFieldErrors: (fields) => setLinkError(fields.phone ?? Object.values(fields)[0]),
          onRuleError: (message) => setLinkError(message),
        });
      }
    } finally {
      setLinkStarting(false);
    }
  }

  const outboxQuery = useInfiniteQuery({
    queryKey: ['b', branchSlug, 'wa', 'outbox', segment],
    queryFn: ({ pageParam }) =>
      api.epWa06({ status: segment, limit: PAGE_LIMIT, cursor: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.next_cursor ?? undefined,
    enabled: Boolean(branchSlug),
  });

  const items: OutboxItem[] = [];
  for (const page of outboxQuery.data?.pages ?? []) {
    items.push(...page.items);
  }

  function refreshAll() {
    void statusQuery.refetch();
    void outboxQuery.refetch();
  }

  async function runRowAction(action: 'retry' | 'cancel' | 'mark') {
    if (!selected || inFlight.current || acting !== null || offline) return;
    inFlight.current = true;
    setActing(action);
    try {
      if (action === 'retry') {
        await api.epWa07(selected.id);
        toast.success('Queued to try again.');
      } else if (action === 'cancel') {
        await api.epWa08(selected.id);
        toast.success('Message cancelled.');
      } else {
        await api.epWa09(selected.id);
        toast.success('Marked as sent.');
      }
      hapticSuccess();
      setSelected(null);
      void queryClient.invalidateQueries({ queryKey: ['b', branchSlug, 'wa'] });
      void queryClient.invalidateQueries({ queryKey: ['b', branchSlug, 'alerts'] });
    } catch (err) {
      hapticError();
      handleMobileApiError(err, {
        onForbidden: goBack,
      });
    } finally {
      inFlight.current = false;
      setActing(null);
    }
  }

  async function handleOpenWhatsApp(url: string) {
    try {
      await Linking.openURL(url);
    } catch {
      toast.error('Could not open WhatsApp.');
    }
  }

  const statusData = statusQuery.data;
  const sender = statusData?.sender ?? null;
  const queue = statusData?.queue ?? { pending: 0, failed_24h: 0, expired_24h: 0 };

  const header = (
    <View style={styles.headerBlock}>
      {statusQuery.isLoading ? (
        <Skeleton height={150} />
      ) : statusQuery.isError ? (
        <EmptyState
          message={
            statusQuery.error instanceof ApiError
              ? statusQuery.error.message
              : 'Could not load WhatsApp status.'
          }
          actionLabel="Retry"
          onAction={() => void statusQuery.refetch()}
        />
      ) : sender === null ? (
        <Card style={styles.noticeCard}>
          <Text style={styles.noticeText} maxFontSizeMultiplier={1.3}>
            No WhatsApp number is linked for this branch.
          </Text>
          <Button
            label="Connect with a code"
            variant="secondary"
            fullWidth
            disabled={offline}
            onPress={openConnect}
          />
        </Card>
      ) : (
        <Card style={styles.statusCard}>
          <View style={styles.statusTop}>
            <View style={styles.statusTitleWrap}>
              <Text style={styles.senderLabel} maxFontSizeMultiplier={1.3}>
                {sender.label}
              </Text>
              <Text style={styles.meta} maxFontSizeMultiplier={1.3}>
                {sender.phone ? formatPhoneDisplay(sender.phone) : 'No phone linked'}
              </Text>
            </View>
            <Badge
              label={SENDER_STATUS_META[sender.status].label}
              tone={SENDER_STATUS_META[sender.status].tone}
            />
          </View>

          <View style={styles.badgeRow}>
            <Badge
              label={statusData?.gateway_online ? 'Gateway online' : 'Gateway offline'}
              tone={statusData?.gateway_online ? 'success' : 'danger'}
            />
            {sender.paused ? <Badge label="Paused" tone="warning" /> : null}
          </View>

          {sender.paused ? (
            <Text style={styles.pauseReason} maxFontSizeMultiplier={1.3}>
              {formatPauseReason(sender.paused_reason)}
            </Text>
          ) : null}

          <View style={styles.usageGrid}>
            <Text style={styles.usageText} maxFontSizeMultiplier={1.3}>
              {sender.sent_today} of {sender.per_day} today
            </Text>
            <Text style={styles.usageText} maxFontSizeMultiplier={1.3}>
              {sender.sent_this_hour} of {sender.per_hour} this hour
            </Text>
            {/* Students this number added to groups itself today (BR-WA-52, D-103). */}
            <Text style={styles.usageText} maxFontSizeMultiplier={1.3}>
              {directAddsLine(sender)}
            </Text>
            <Text style={styles.meta} maxFontSizeMultiplier={1.3}>
              Sending hours: {formatMinutesAsClock(sender.send_from_min)} to{' '}
              {formatMinutesAsClock(sender.send_to_min)}
            </Text>
          </View>
          {canConnectWithCode(sender.status) ? (
            <Button
              label="Connect with a code"
              variant="secondary"
              fullWidth
              disabled={offline}
              onPress={openConnect}
            />
          ) : null}
        </Card>
      )}

      <View style={styles.queueRow}>
        <Card style={styles.queueCard}>
          <Text style={styles.queueLabel} maxFontSizeMultiplier={1.3}>
            Waiting
          </Text>
          <Text style={styles.queueValue} maxFontSizeMultiplier={1.3}>
            {queue.pending}
          </Text>
        </Card>
        <Card style={styles.queueCard}>
          <Text style={styles.queueLabel} maxFontSizeMultiplier={1.3}>
            Failed (24 h)
          </Text>
          <Text
            style={[styles.queueValue, queue.failed_24h > 0 && styles.dangerVal]}
            maxFontSizeMultiplier={1.3}
          >
            {queue.failed_24h}
          </Text>
        </Card>
        <Card style={styles.queueCard}>
          <Text style={styles.queueLabel} maxFontSizeMultiplier={1.3}>
            Expired (24 h)
          </Text>
          <Text
            style={[styles.queueValue, queue.expired_24h > 0 && styles.warnVal]}
            maxFontSizeMultiplier={1.3}
          >
            {queue.expired_24h}
          </Text>
        </Card>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.segments}
      >
        {SEGMENTS.map((seg) => {
          const active = seg.key === segment;
          return (
            <Pressable
              key={seg.key}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => setSegment(seg.key)}
              style={styles.segHit}
            >
              <View style={[styles.segChip, active ? styles.segOn : styles.segOff]}>
                <Text
                  style={[styles.segText, active ? styles.segTextOn : styles.segTextOff]}
                  maxFontSizeMultiplier={1.3}
                >
                  {seg.label}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );

  // docs/10 §6 & BR-WA-18 action visibility rules:
  const canOpenWa = Boolean(
    selected &&
      selected.target_type === 'phone' &&
      selected.manual_link &&
      selected.status !== 'sent' &&
      selected.status !== 'sent_manual',
  );
  const canMarkSent = Boolean(
    selected &&
      (selected.status === 'pending' ||
        selected.status === 'failed' ||
        selected.status === 'expired'),
  );
  const canRetry = Boolean(
    selected && (selected.status === 'failed' || selected.status === 'expired'),
  );
  const canCancel = Boolean(selected && selected.status === 'pending');

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ headerTitle: 'WhatsApp' }} />
      <FlatList
        contentContainerStyle={styles.content}
        data={items}
        keyExtractor={(item) => String(item.id)}
        refreshControl={
          <RefreshControl
            refreshing={
              statusQuery.isRefetching ||
              (outboxQuery.isRefetching && !outboxQuery.isFetchingNextPage)
            }
            onRefresh={refreshAll}
            tintColor={colors.red}
          />
        }
        onEndReached={() => {
          if (outboxQuery.hasNextPage && !outboxQuery.isFetchingNextPage) {
            void outboxQuery.fetchNextPage();
          }
        }}
        onEndReachedThreshold={0.5}
        ListHeaderComponent={header}
        ListEmptyComponent={
          outboxQuery.isLoading ? (
            <View style={styles.loadingList}>
              <Skeleton height={72} />
              <Skeleton height={72} />
              <Skeleton height={72} />
            </View>
          ) : outboxQuery.isError ? (
            <EmptyState
              message={
                outboxQuery.error instanceof ApiError
                  ? outboxQuery.error.message
                  : 'Could not load messages.'
              }
              actionLabel="Retry"
              onAction={() => void outboxQuery.refetch()}
            />
          ) : (
            <EmptyState
              message={`No ${SEGMENTS.find((s) => s.key === segment)?.label.toLowerCase() ?? ''} messages`}
            />
          )
        }
        ListFooterComponent={outboxQuery.isFetchingNextPage ? <Skeleton height={72} /> : undefined}
        renderItem={({ item }) => {
          const st = OUTBOX_STATUS_META[item.status];
          return (
            <PressScale
              accessibilityRole="button"
              onPress={() => setSelected(item)}
              style={styles.msgRow}
            >
              <View style={styles.msgInfo}>
                <Text style={styles.msgTitle} maxFontSizeMultiplier={1.3}>
                  {item.student ? item.student.name : item.target}
                </Text>
                <Text style={styles.meta} maxFontSizeMultiplier={1.3}>
                  {kindLabel(item.template_kind)} · {formatDate(item.sent_at ?? item.created_at)}
                </Text>
              </View>
              <Badge label={st.label} tone={st.tone} />
            </PressScale>
          );
        }}
      />

      <Sheet
        visible={connectOpen}
        onClose={() => {
          if (!linkStarting) setConnectOpen(false);
        }}
        title="Connect with a code"
        footer={
          codeStep === 'connected' ? null : (
            <Button
              label={linkStarted ? 'Get a new code' : 'Get code'}
              fullWidth
              loading={linkStarting}
              disabled={offline || linkStarting}
              onPress={() => void requestCode()}
            />
          )
        }
      >
        {codeStep === 'connected' ? (
          <Text style={styles.connected} maxFontSizeMultiplier={1.3}>
            Connected
          </Text>
        ) : (
          <>
            <Field
              label="Number with country code"
              value={linkPhone}
              onChangeText={(text) => {
                setLinkPhone(text);
                setLinkError(undefined);
              }}
              error={linkError}
              keyboardType="number-pad"
              maxLength={16}
              help="Digits only, with 91 in front."
            />
            {codeStep === 'code' && linkQuery.data?.pairing_code ? (
              <View style={styles.codeBox}>
                <Text
                  style={styles.code}
                  accessibilityLabel={`Code ${linkQuery.data.pairing_code.split('').join(' ')}`}
                  maxFontSizeMultiplier={1.3}
                >
                  {linkQuery.data.pairing_code}
                </Text>
                <Text style={styles.codeSteps} maxFontSizeMultiplier={1.3}>
                  Open WhatsApp on this phone → Linked devices → Link with phone number, and type the
                  code.
                </Text>
              </View>
            ) : null}
            {linkStarted && codeStep === 'waiting' ? (
              <Text style={styles.meta} maxFontSizeMultiplier={1.3}>
                Waiting for the WhatsApp server…
              </Text>
            ) : null}
            {linkStarted && codeStep === 'expired' ? (
              <Text style={styles.errorText} accessibilityRole="alert" maxFontSizeMultiplier={1.3}>
                {CODE_EXPIRED_TEXT}
              </Text>
            ) : null}
            <Text style={styles.meta} maxFontSizeMultiplier={1.3}>
              The QR code is on the web app: a phone cannot scan its own screen.
            </Text>
          </>
        )}
      </Sheet>

      <Sheet
        visible={selected !== null}
        onClose={() => {
          if (acting === null) setSelected(null);
        }}
        title={selected ? kindLabel(selected.template_kind) : 'Message'}
        footer={
          selected ? (
            <>
              {canOpenWa && selected.manual_link ? (
                <Button
                  label="Open in WhatsApp"
                  variant="whatsapp"
                  fullWidth
                  disabled={acting !== null}
                  onPress={() => void handleOpenWhatsApp(selected.manual_link!)}
                />
              ) : null}
              {canRetry ? (
                <Button
                  label="Try again"
                  variant="primary"
                  fullWidth
                  loading={acting === 'retry'}
                  disabled={offline || acting !== null}
                  onPress={() => void runRowAction('retry')}
                />
              ) : null}
              {canMarkSent ? (
                <Button
                  label="Mark as sent"
                  variant="secondary"
                  fullWidth
                  loading={acting === 'mark'}
                  disabled={offline || acting !== null}
                  onPress={() => void runRowAction('mark')}
                />
              ) : null}
              {canCancel ? (
                <Button
                  label="Cancel"
                  variant="danger-outline"
                  fullWidth
                  loading={acting === 'cancel'}
                  disabled={offline || acting !== null}
                  onPress={() => void runRowAction('cancel')}
                />
              ) : null}
              <Button
                label="Close"
                variant="secondary"
                fullWidth
                disabled={acting !== null}
                onPress={() => setSelected(null)}
              />
            </>
          ) : null
        }
      >
        {selected ? (
          <View style={styles.sheetStack}>
            <View style={styles.sheetMetaRow}>
              <Text style={styles.sheetRecipient} maxFontSizeMultiplier={1.3}>
                {selected.student
                  ? `${selected.student.name} (${selected.student.code})`
                  : selected.target}
              </Text>
              <Badge
                label={OUTBOX_STATUS_META[selected.status].label}
                tone={OUTBOX_STATUS_META[selected.status].tone}
              />
            </View>
            <Text style={styles.meta} maxFontSizeMultiplier={1.3}>
              {selected.sent_at
                ? `Sent ${formatDate(selected.sent_at)}`
                : `Queued ${formatDate(selected.created_at)}`}
            </Text>

            {selected.last_error ? (
              <Card style={styles.errorCard}>
                <Text style={styles.errorText} maxFontSizeMultiplier={1.3}>
                  {selected.last_error}
                </Text>
              </Card>
            ) : null}

            {/* Message text arrives from the API answer (Malayalam rendered with system font). */}
            <View style={styles.bubble}>
              <Text style={styles.bubbleText} maxFontSizeMultiplier={1.3}>
                {selected.body}
              </Text>
            </View>
          </View>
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
    paddingBottom: space[8],
  },
  headerBlock: {
    gap: space[3],
    marginBottom: space[1],
  },
  noticeCard: {
    gap: space[3],
    backgroundColor: colors.warningSoft,
    borderColor: colors.warningBorder,
  },
  codeBox: {
    alignItems: 'center',
    gap: space[2],
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.subtle,
    padding: space[4],
  },
  code: {
    fontFamily: fontFamily.display,
    fontSize: 36,
    fontWeight: '700',
    letterSpacing: 4,
    color: colors.text,
  },
  connected: {
    fontFamily: fontFamily.display,
    fontSize: typeScale.pageTitle.sizePhone,
    fontWeight: '700',
    color: colors.successText,
    textAlign: 'center',
  },
  noticeText: {
    fontFamily: fontFamily.sansMedium,
    fontSize: typeScale.body.sizePhone,
    fontWeight: '500',
    color: colors.warningText,
  },
  statusCard: {
    gap: space[2],
  },
  statusTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: space[2],
  },
  statusTitleWrap: {
    flex: 1,
    gap: 2,
  },
  senderLabel: {
    fontFamily: fontFamily.sansBold,
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[2],
  },
  pauseReason: {
    fontFamily: fontFamily.sansMedium,
    fontSize: typeScale.caption.sizePhone,
    fontWeight: '500',
    color: colors.warningText,
  },
  usageGrid: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: space[2],
    gap: 4,
  },
  usageText: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: 14,
    fontWeight: '600',
    color: colors.text,
  },
  meta: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.caption.sizePhone,
    color: colors.textMuted,
  },
  // The steps of the connect code are read once, alone, on a phone: body size, not the caption.
  codeSteps: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.body.sizePhone,
    color: colors.textSecondary,
  },
  queueRow: {
    flexDirection: 'row',
    gap: space[2],
  },
  queueCard: {
    flex: 1,
    padding: space[3],
    gap: 2,
  },
  queueLabel: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: 11,
    fontWeight: '600',
    color: colors.textMuted,
    textTransform: 'uppercase',
  },
  queueValue: {
    fontFamily: fontFamily.display,
    fontSize: 22,
    fontWeight: '700',
    color: colors.text,
  },
  dangerVal: {
    color: colors.red,
  },
  warnVal: {
    color: colors.warningText,
  },
  segments: {
    gap: space[2],
  },
  segHit: {
    minHeight: 44,
    justifyContent: 'center',
  },
  segChip: {
    height: 32,
    borderRadius: radius.full,
    paddingHorizontal: space[3],
    justifyContent: 'center',
  },
  segOn: {
    backgroundColor: colors.black,
  },
  segOff: {
    backgroundColor: colors.muted,
  },
  segText: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.label.sizePhone,
    fontWeight: '600',
  },
  segTextOn: {
    color: colors.white,
  },
  segTextOff: {
    color: colors.textMuted,
  },
  loadingList: {
    gap: space[2],
  },
  msgRow: {
    minHeight: 68,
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
  msgInfo: {
    flex: 1,
    gap: 2,
  },
  msgTitle: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: 15,
    fontWeight: '600',
    color: colors.text,
  },
  sheetStack: {
    gap: space[3],
  },
  sheetMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[2],
  },
  sheetRecipient: {
    flex: 1,
    fontFamily: fontFamily.sansBold,
    fontSize: 15,
    fontWeight: '700',
    color: colors.text,
  },
  errorCard: {
    backgroundColor: colors.redSoft,
    borderColor: colors.redBorder,
  },
  errorText: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.caption.sizePhone,
    color: colors.dangerText,
  },
  bubble: {
    borderRadius: radius.md,
    backgroundColor: colors.whatsappBubble,
    padding: space[4],
  },
  bubbleText: {
    fontSize: 15,
    lineHeight: 24,
    color: colors.text,
  },
});
