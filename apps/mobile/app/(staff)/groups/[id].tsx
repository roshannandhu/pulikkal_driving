import {
  ApiError,
  formatDate,
  type Estimate,
  type GroupWaStatus,
  type Queued,
  type SkipReason,
} from '@pulikkal/shared';
import { colors, radius, space, typeScale } from '@pulikkal/shared/tokens';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { api, handleMobileApiError } from '../../../src/api';
import { sendWithActionKey, type ActionKeyMap } from '../../../src/lib/action-key';
import { useIsOffline } from '../../../src/lib/online';
import { hapticError, hapticSuccess } from '../../../src/motion/haptics';
import { PressScale } from '../../../src/motion/PressScale';
import { getCurrentBranchSlug } from '../../../src/session';
import { Badge, type BadgeTone } from '../../../src/ui/Badge';
import { Button } from '../../../src/ui/Button';
import { Card } from '../../../src/ui/Card';
import { EmptyState } from '../../../src/ui/EmptyState';
import { fontFamily } from '../../../src/ui/fonts';
import { Sheet } from '../../../src/ui/Sheet';
import { Skeleton } from '../../../src/ui/Skeleton';
import { toast } from '../../../src/ui/Toast';

const STATUS_META: Record<GroupWaStatus, { label: string; tone: BadgeTone }> = {
  pending: { label: 'Not created', tone: 'neutral' },
  creating: { label: 'Creating', tone: 'info' },
  ready: { label: 'Ready', tone: 'success' },
  failed: { label: 'Failed', tone: 'danger' },
  manual: { label: 'Link pasted', tone: 'success' },
};

const SKIP_REASON_LABEL: Record<SkipReason, string> = {
  already_today: 'Already invited today',
  blocked: 'Do not message',
  invalid_number: 'Not on WhatsApp',
  archived: 'Archived',
  no_balance: 'No balance',
};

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

// MOB-GROUPS detail: group members, invite state, dry-run Send invites, Share link, Try again (docs/10 §6).
export default function GroupDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const groupId = Number(id);
  const router = useRouter();
  const queryClient = useQueryClient();
  const branchSlug = getCurrentBranchSlug() ?? '';
  const offline = useIsOffline();

  const [previewing, setPreviewing] = useState(false);
  const [dryRun, setDryRun] = useState<Queued | null>(null);
  const [sending, setSending] = useState(false);
  const [retrying, setRetrying] = useState(false);

  const inFlight = useRef(false);
  const keys = useRef<ActionKeyMap>(new Map());

  const detailQuery = useQuery({
    queryKey: ['b', branchSlug, 'groups', groupId],
    queryFn: () => api.epGrp03(groupId),
    enabled: Boolean(branchSlug) && Number.isFinite(groupId) && groupId > 0,
    refetchInterval: (query) =>
      query.state.data?.group.wa_status === 'creating' ? 15_000 : false,
  });

  const group = detailQuery.data?.group ?? null;
  const members = detailQuery.data?.members ?? [];

  async function handleOpenSendInvites() {
    if (!group || inFlight.current || previewing || offline) return;
    const body = { resend: false, dry_run: true } as const;
    inFlight.current = true;
    setPreviewing(true);
    try {
      const answer = await sendWithActionKey(
        keys.current,
        `invite-check-${group.id}`,
        body,
        (key) => api.epGrp08(group.id, body, { idempotencyKey: key }),
      );
      setDryRun(answer);
    } catch (err) {
      hapticError();
      handleMobileApiError(err, {
        onForbidden: () => router.back(),
      });
    } finally {
      inFlight.current = false;
      setPreviewing(false);
    }
  }

  async function handleConfirmSendInvites() {
    if (!group || inFlight.current || sending || offline) return;
    const body = { resend: false, dry_run: false } as const;
    inFlight.current = true;
    setSending(true);
    try {
      const answer = await sendWithActionKey(keys.current, `invite-${group.id}`, body, (key) =>
        api.epGrp08(group.id, body, { idempotencyKey: key }),
      );
      hapticSuccess();
      setDryRun(null);
      toast.success(
        `${answer.queued} ${answer.queued === 1 ? 'invite' : 'invites'} queued`,
      );
      void queryClient.invalidateQueries({ queryKey: ['b', branchSlug, 'groups'] });
    } catch (err) {
      hapticError();
      handleMobileApiError(err, {
        onForbidden: () => router.back(),
      });
    } finally {
      inFlight.current = false;
      setSending(false);
    }
  }

  async function handleShareLink() {
    if (!group?.invite_link) return;
    try {
      await Share.share({
        message: group.invite_link,
        title: group.name,
      });
    } catch {
      toast.error('Could not open the share sheet.');
    }
  }

  async function handleRetryCreate() {
    if (!group || inFlight.current || retrying || offline) return;
    inFlight.current = true;
    setRetrying(true);
    try {
      await api.epGrp07(group.id);
      hapticSuccess();
      toast.info('Creating WhatsApp group again.');
      void queryClient.invalidateQueries({ queryKey: ['b', branchSlug, 'groups'] });
    } catch (err) {
      hapticError();
      handleMobileApiError(err, {
        onForbidden: () => router.back(),
      });
    } finally {
      inFlight.current = false;
      setRetrying(false);
    }
  }

  const stackTitle = <Stack.Screen options={{ headerTitle: group?.name ?? 'Group' }} />;

  if (detailQuery.isLoading) {
    return (
      <View style={styles.screen}>
        {stackTitle}
        <View style={styles.content}>
          <Skeleton height={130} />
          <Skeleton height={72} />
          <Skeleton height={72} />
        </View>
      </View>
    );
  }

  if (detailQuery.isError || !group) {
    return (
      <View style={styles.screen}>
        {stackTitle}
        <View style={styles.content}>
          <EmptyState
            message={
              detailQuery.error instanceof ApiError
                ? detailQuery.error.message
                : 'Could not load group.'
            }
            actionLabel="Retry"
            onAction={() => void detailQuery.refetch()}
          />
        </View>
      </View>
    );
  }

  const status = STATUS_META[group.wa_status];

  return (
    <View style={styles.screen}>
      {stackTitle}
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={detailQuery.isRefetching}
            onRefresh={() => void detailQuery.refetch()}
            tintColor={colors.red}
          />
        }
      >
        <Card style={styles.headerCard}>
          <View style={styles.headerTop}>
            <Text style={styles.groupName} maxFontSizeMultiplier={1.3}>
              {group.name}
            </Text>
            <Badge
              label={group.gender === 'male' ? 'Boys' : 'Girls'}
              tone={group.gender === 'male' ? 'info' : 'warning'}
            />
          </View>
          <Text style={styles.meta} maxFontSizeMultiplier={1.3}>
            {formatDate(group.start_date)} – {formatDate(group.end_date)}
          </Text>
          <View style={styles.statusRow}>
            <Badge label={status.label} tone={status.tone} />
            <Text style={styles.meta} maxFontSizeMultiplier={1.3}>
              {group.member_count} {group.member_count === 1 ? 'member' : 'members'} ·{' '}
              {group.invited_count} invited
            </Text>
          </View>

          {group.wa_status === 'creating' ? (
            <Text style={styles.infoNote} maxFontSizeMultiplier={1.3}>
              Creating on WhatsApp. Checking every 15 seconds…
            </Text>
          ) : null}

          {group.wa_status === 'failed' && group.wa_error ? (
            <Card style={styles.errorCard}>
              <Text style={styles.errorText} maxFontSizeMultiplier={1.3}>
                {group.wa_error}
              </Text>
            </Card>
          ) : null}

          <View style={styles.actions}>
            {group.wa_status === 'failed' ? (
              <Button
                label="Try again"
                variant="primary"
                fullWidth
                loading={retrying}
                disabled={offline || retrying}
                onPress={() => void handleRetryCreate()}
              />
            ) : (
              <Button
                label="Send invites"
                variant="primary"
                fullWidth
                loading={previewing}
                disabled={offline || previewing}
                onPress={() => void handleOpenSendInvites()}
              />
            )}
            {group.invite_link ? (
              <Button
                label="Share link"
                variant="secondary"
                fullWidth
                onPress={() => void handleShareLink()}
              />
            ) : null}
          </View>
        </Card>

        <Text style={styles.sectionTitle} maxFontSizeMultiplier={1.3}>
          Members ({members.length})
        </Text>

        {members.length === 0 ? (
          <EmptyState message="No students in this group yet" />
        ) : (
          members.map((member) => (
            <PressScale
              key={member.student.id}
              accessibilityRole="button"
              onPress={() => router.push(`/(staff)/students/${member.student.id}`)}
              style={styles.memberRow}
            >
              <View style={styles.memberInfo}>
                <Text style={styles.memberName} maxFontSizeMultiplier={1.3}>
                  {member.student.name}
                </Text>
                <Text style={styles.meta} maxFontSizeMultiplier={1.3}>
                  {member.student.code}
                </Text>
              </View>
              <Badge
                label={
                  member.invite_sent_at
                    ? `Invited ${formatDate(member.invite_sent_at)}`
                    : 'Not invited'
                }
                tone={member.invite_sent_at ? 'success' : 'neutral'}
              />
            </PressScale>
          ))
        )}
      </ScrollView>

      <Sheet
        visible={dryRun !== null}
        onClose={() => {
          if (!sending) setDryRun(null);
        }}
        title="Send invites"
        footer={
          dryRun ? (
            <>
              <Button
                label={`Send ${dryRun.estimate.count} ${dryRun.estimate.count === 1 ? 'invite' : 'invites'}`}
                variant="primary"
                fullWidth
                loading={sending}
                disabled={offline || sending || dryRun.estimate.count === 0}
                onPress={() => void handleConfirmSendInvites()}
              />
              <Button
                label="Go back"
                variant="secondary"
                fullWidth
                disabled={sending}
                onPress={() => setDryRun(null)}
              />
            </>
          ) : null
        }
      >
        {dryRun ? (
          <View style={styles.sheetStack}>
            <Text style={styles.sheetSummary} maxFontSizeMultiplier={1.3}>
              {dryRun.estimate.count} {dryRun.estimate.count === 1 ? 'student' : 'students'} will
              receive the invite.
            </Text>
            {dryRun.estimate.count > 0 ? (
              <Text style={styles.sheetText} maxFontSizeMultiplier={1.3}>
                {formatEstimateLine(dryRun.estimate)}
              </Text>
            ) : (
              <Text style={styles.sheetText} maxFontSizeMultiplier={1.3}>
                Every eligible member has already been invited.
              </Text>
            )}
            {dryRun.skipped.length > 0 ? (
              <View style={styles.skippedBox}>
                <Text style={styles.skippedTitle} maxFontSizeMultiplier={1.3}>
                  {dryRun.skipped.length} left out
                </Text>
                {dryRun.skipped.map((entry) => (
                  <Text
                    key={`${entry.student.id}-${entry.reason}`}
                    style={styles.skippedRow}
                    maxFontSizeMultiplier={1.3}
                  >
                    {entry.student.name} ({entry.student.code}) — {SKIP_REASON_LABEL[entry.reason]}
                  </Text>
                ))}
              </View>
            ) : null}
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
    gap: space[3],
    paddingBottom: space[8],
  },
  headerCard: {
    gap: space[2],
  },
  headerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[2],
  },
  groupName: {
    flex: 1,
    fontFamily: fontFamily.display,
    fontSize: typeScale.pageTitle.sizePhone,
    fontWeight: '700',
    color: colors.text,
  },
  statusRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[2],
  },
  meta: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.caption.sizePhone,
    color: colors.textMuted,
  },
  infoNote: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.caption.sizePhone,
    color: colors.info,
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
  actions: {
    gap: space[2],
    marginTop: space[2],
  },
  sectionTitle: {
    fontFamily: fontFamily.display,
    fontSize: typeScale.sectionTitle.sizePhone,
    fontWeight: '700',
    color: colors.text,
  },
  memberRow: {
    minHeight: 60,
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
  memberInfo: {
    flex: 1,
    gap: 2,
  },
  memberName: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: 15,
    fontWeight: '600',
    color: colors.text,
  },
  sheetStack: {
    gap: space[3],
  },
  sheetSummary: {
    fontFamily: fontFamily.sansBold,
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
  },
  sheetText: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.body.sizePhone,
    color: colors.textSecondary,
  },
  skippedBox: {
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.subtle,
    padding: space[3],
    gap: space[1],
  },
  skippedTitle: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: 13,
    fontWeight: '600',
    color: colors.text,
  },
  skippedRow: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.caption.sizePhone,
    color: colors.textSecondary,
  },
});
