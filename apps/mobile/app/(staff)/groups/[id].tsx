import {
  ApiError,
  formatDate,
  groupCountsLine,
  groupMemberState,
  groupWaitingNotice,
  GROUP_ADD_ERROR_TEXT,
  GROUP_ADD_SKIP_TEXT,
  GROUP_MEMBER_STATE_LABELS,
  isGroupUsable,
  type EpGrp10Response,
  type Estimate,
  type GroupMember,
  type GroupMemberState,
  type GroupWaStatus,
  type Queued,
  type SkipReason,
} from '@pulikkal/shared';
import { colors, radius, space, typeScale } from '@pulikkal/shared/tokens';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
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
import { useBackFallback, useGoBack } from '../../../src/lib/back-navigation';
import {
  buildContactsFile,
  CONTACTS_UNAVAILABLE_TEXT,
  contactsReadyText,
  contactsToSave,
} from '../../../src/lib/contacts';
import { shareContactsFile } from '../../../src/lib/contacts-file';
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

type Segment = 'to_add' | 'in_group';

const STATUS_META: Record<GroupWaStatus, { label: string; tone: BadgeTone }> = {
  pending: { label: 'Not created', tone: 'neutral' },
  creating: { label: 'Creating', tone: 'info' },
  ready: { label: 'Ready', tone: 'success' },
  failed: { label: 'Failed', tone: 'danger' },
  manual: { label: 'Link pasted', tone: 'success' },
};

// docs/07 section 8 tones of the member states (D-100, D-103).
const MEMBER_TONE: Record<GroupMemberState, BadgeTone> = {
  in_group: 'success',
  adding: 'info',
  link_sent: 'info',
  waiting_for_group: 'neutral',
  to_add: 'warning',
};

// "Add on WhatsApp" (docs/09 SCR-GROUP-DETAIL): what to say when the whole request is refused.
const ADD_RULE_MESSAGES = {
  WRONG_STATUS: "Direct adding is switched off for this branch's number. Send the link, or add them by hand.",
  GROUP_NOT_READY: 'This group has no invite link. Paste one first.',
  WA_NO_SENDER: 'No WhatsApp number is linked to this branch. Ask the owner.',
};

const SKIP_REASON_LABEL: Record<SkipReason, string> = {
  already_today: 'Already sent a link today',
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

// "Link sent 14 Dec" for a member whose link was queued, in the words of the shared state labels.
function memberBadge(member: GroupMember, wa_status: GroupWaStatus): { label: string; tone: BadgeTone } {
  const state = groupMemberState(member, { wa_status });
  const base = GROUP_MEMBER_STATE_LABELS[state];
  const label =
    state === 'link_sent' && member.invite_sent_at
      ? `${base} ${formatDate(member.invite_sent_at.slice(0, 10)).replace(/ \d{4}$/, '')}`
      : base;
  return { label, tone: MEMBER_TONE[state] };
}

function RowCheck({ checked }: { checked: boolean }) {
  return (
    <View style={[styles.check, checked && styles.checkOn]} importantForAccessibility="no">
      {checked ? (
        <Text style={styles.checkMark} maxFontSizeMultiplier={1.3}>
          ✓
        </Text>
      ) : null}
    </View>
  );
}

// MOB-GROUPS detail (docs/10 §6, BR-GRP-04 to 06, BR-GRP-11, BR-GRP-13, D-100, D-103): who is being added, who
// has the link and has still to join ("To add"), who is in the group, "Add on WhatsApp", "Save contacts",
// "Mark as added", "Send link" and "Share link".
export default function GroupDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const groupId = Number(id);
  const router = useRouter();
  const goBack = useGoBack('/(staff)/groups');
  useBackFallback('/(staff)/groups');
  const queryClient = useQueryClient();
  const branchSlug = getCurrentBranchSlug() ?? '';
  const offline = useIsOffline();

  const [segment, setSegment] = useState<Segment>('to_add');
  const [ticked, setTicked] = useState<Set<number>>(() => new Set());
  const [sendIds, setSendIds] = useState<number[] | null>(null);
  const [dryRun, setDryRun] = useState<Queued | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [sending, setSending] = useState(false);
  const [marking, setMarking] = useState(false);
  const [checkFrom, setCheckFrom] = useState<{ checkedAt: string | null; added: number } | null>(null);
  const [adding, setAdding] = useState(false);
  // The members "Add on WhatsApp" left out, with the reason for each, read in a sheet.
  const [addSkipped, setAddSkipped] = useState<EpGrp10Response['skipped'] | null>(null);

  const inFlight = useRef(false);
  const keys = useRef<ActionKeyMap>(new Map());

  const detailQuery = useQuery({
    queryKey: ['b', branchSlug, 'groups', groupId],
    queryFn: () => api.epGrp03(groupId),
    enabled: Boolean(branchSlug) && Number.isFinite(groupId) && groupId > 0,
    // Read again while something is on its way: a member being added (15 s), or "Check who joined" (5 s).
    refetchInterval: (query) => {
      const data = query.state.data;
      if (!data) return false;
      if (checkFrom !== null) return 5_000;
      return data.members.some((member) => member.add_queued_at !== null) ? 15_000 : false;
    },
  });

  const group = detailQuery.data?.group ?? null;
  const members = detailQuery.data?.members ?? [];
  const toAdd = members.filter((member) => member.wa_added_at === null);
  const inGroup = members.filter((member) => member.wa_added_at !== null);
  const shown = segment === 'to_add' ? toAdd : inGroup;
  const tickedIds = shown.filter((member) => ticked.has(member.student.id)).map((member) => member.student.id);
  const linkAllowed = group ? isGroupUsable(group.wa_status) : false;

  // D-113, BR-GRP-14: "Check who joined" is read again every 5 s, for 2 minutes at most, until the group
  // says when it was checked. The toast counts the members who are now in the group.
  const checkedAt = group?.members_checked_at ?? null;
  const inGroupCount = inGroup.length;
  const toAddCount = toAdd.length;
  useEffect(() => {
    if (checkFrom === null) return;
    if (checkedAt !== checkFrom.checkedAt) {
      toast.success(
        `Checked: ${Math.max(0, inGroupCount - checkFrom.added)} in the group, ${toAddCount} still to add.`,
      );
      setCheckFrom(null);
      return;
    }
    const timer = setTimeout(() => setCheckFrom(null), 120_000);
    return () => clearTimeout(timer);
  }, [checkFrom, checkedAt, inGroupCount, toAddCount]);

  function refreshGroup() {
    void queryClient.invalidateQueries({ queryKey: ['b', branchSlug, 'groups'] });
    void queryClient.invalidateQueries({ queryKey: ['b', branchSlug, 'alerts'] });
  }

  function toggle(studentId: number) {
    setTicked((current) => {
      const next = new Set(current);
      if (next.has(studentId)) next.delete(studentId);
      else next.add(studentId);
      return next;
    });
  }

  function changeSegment(next: Segment) {
    setSegment(next);
    setTicked(new Set());
  }

  // BR-GRP-11: no endpoint; the file is built on the phone and offered to the share sheet (D-098).
  async function handleSaveContacts() {
    if (!group || toAdd.length === 0) return;
    const file = buildContactsFile(group.name, contactsToSave(toAdd, ticked));
    try {
      const result = await shareContactsFile(file);
      if (result === 'shared') toast.success(contactsReadyText(file.count));
      else toast.error(CONTACTS_UNAVAILABLE_TEXT);
    } catch {
      toast.error(CONTACTS_UNAVAILABLE_TEXT);
    }
  }

  // EP-GRP-09 (not Idem): the ticked members are marked as in the group, or as not.
  async function handleMark(added: boolean) {
    if (!group || inFlight.current || marking || offline || tickedIds.length === 0) return;
    inFlight.current = true;
    setMarking(true);
    try {
      await api.epGrp09(group.id, { student_ids: tickedIds, added });
      hapticSuccess();
      toast.success(`${tickedIds.length} marked as ${added ? 'added' : 'not added'}`);
      setTicked(new Set());
      refreshGroup();
    } catch (err) {
      hapticError();
      handleMobileApiError(err, { onForbidden: goBack });
    } finally {
      inFlight.current = false;
      setMarking(false);
    }
  }

  // EP-GRP-10 (Idem), "Add on WhatsApp" (BR-GRP-13, D-103): the school's number adds the ticked members,
  // within the day's limit. The answer is the group as it is now, so the rows show "Adding" at once.
  async function handleAddOnWhatsApp() {
    if (!group || inFlight.current || adding || offline || tickedIds.length === 0) return;
    const body = { student_ids: tickedIds };
    inFlight.current = true;
    setAdding(true);
    try {
      const answer = await sendWithActionKey(keys.current, `wa-add-${group.id}`, body, (key) =>
        api.epGrp10(group.id, body, { idempotencyKey: key }),
      );
      queryClient.setQueryData(['b', branchSlug, 'groups', groupId], {
        group: answer.group,
        members: answer.members,
      });
      if (answer.queued > 0) {
        hapticSuccess();
        toast.success(
          `${answer.queued} ${answer.queued === 1 ? 'is' : 'are'} being added to the WhatsApp group`,
        );
      }
      if (answer.skipped.length > 0) setAddSkipped(answer.skipped);
      setTicked(new Set());
      refreshGroup();
    } catch (err) {
      hapticError();
      handleMobileApiError(err, {
        ruleMessages: ADD_RULE_MESSAGES,
        onRuleError: (message) => toast.error(message),
        onForbidden: goBack,
      });
    } finally {
      inFlight.current = false;
      setAdding(false);
    }
  }

  // EP-GRP-08 (Idem): a dry run first, then the real send, only for the members named (BR-GRP-06).
  async function handleOpenSendLink(studentIds: number[]) {
    if (!group || inFlight.current || previewing || offline || studentIds.length === 0) return;
    const body = { student_ids: studentIds, dry_run: true };
    inFlight.current = true;
    setPreviewing(true);
    try {
      const answer = await sendWithActionKey(keys.current, `link-check-${group.id}`, body, (key) =>
        api.epGrp08(group.id, body, { idempotencyKey: key }),
      );
      setSendIds(studentIds);
      setDryRun(answer);
    } catch (err) {
      hapticError();
      handleMobileApiError(err, {
        ruleMessages: {
          GROUP_NOT_READY: 'This group has no invite link. Paste one first.',
        },
        onRuleError: (message) => toast.error(message),
        onForbidden: goBack,
      });
    } finally {
      inFlight.current = false;
      setPreviewing(false);
    }
  }

  async function handleConfirmSendLink() {
    if (!group || !sendIds || inFlight.current || sending || offline) return;
    const body = { student_ids: sendIds, dry_run: false };
    inFlight.current = true;
    setSending(true);
    try {
      const answer = await sendWithActionKey(keys.current, `link-${group.id}`, body, (key) =>
        api.epGrp08(group.id, body, { idempotencyKey: key }),
      );
      hapticSuccess();
      setDryRun(null);
      setSendIds(null);
      setTicked(new Set());
      toast.success(`${answer.queued} ${answer.queued === 1 ? 'link' : 'links'} queued`);
      refreshGroup();
    } catch (err) {
      hapticError();
      handleMobileApiError(err, { onForbidden: goBack });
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

  // EP-GRP-11 (Idem), "Check who joined" (BR-GRP-14, D-113).
  async function handleCheckMembers() {
    if (!group || inFlight.current || checkFrom !== null || offline) return;
    inFlight.current = true;
    try {
      await sendWithActionKey(keys.current, `check-${group.id}`, {}, (key) =>
        api.epGrp11(group.id, { idempotencyKey: key }),
      );
      setCheckFrom({ checkedAt: group.members_checked_at, added: inGroup.length });
      refreshGroup();
    } catch (err) {
      hapticError();
      handleMobileApiError(err, {
        ruleMessages: ADD_RULE_MESSAGES,
        onRuleError: (message) => toast.error(message),
        onForbidden: goBack,
      });
    } finally {
      inFlight.current = false;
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
  const waitingNotice = groupWaitingNotice(group);
  // Three buttons stand in the bar when the software can add: the list needs more room under it.
  const tallBar = segment === 'to_add' && group.direct_add && linkAllowed;

  return (
    <View style={styles.screen}>
      {stackTitle}
      <ScrollView
        contentContainerStyle={[
          styles.content,
          tickedIds.length > 0 && (tallBar ? styles.contentWithTallBar : styles.contentWithBar),
        ]}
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
              tone="neutral"
            />
          </View>
          <Text style={styles.meta} maxFontSizeMultiplier={1.3}>
            {formatDate(group.start_date)} – {formatDate(group.end_date)}
          </Text>
          <View style={styles.statusRow}>
            <Badge label={status.label} tone={status.tone} />
            <Text style={styles.meta} maxFontSizeMultiplier={1.3}>
              {groupCountsLine(group)}
            </Text>
          </View>

          <Text style={styles.meta} maxFontSizeMultiplier={1.3}>
            {group.members_checked_at
              ? `Last checked ${formatDate(group.members_checked_at)}, ${formatFinishClock(group.members_checked_at)}`
              : 'Never checked'}
          </Text>

          {group.wa_error ? (
            <Card style={styles.errorCard}>
              <Text style={styles.errorText} maxFontSizeMultiplier={1.3}>
                {group.wa_error}
              </Text>
            </Card>
          ) : null}

          {waitingNotice ? (
            <Card style={styles.noticeCard}>
              <Text style={styles.noticeText} maxFontSizeMultiplier={1.3}>
                {waitingNotice}
              </Text>
            </Card>
          ) : null}

          <View style={styles.actions}>
            {linkAllowed ? (
              <Button
                label={checkFrom !== null ? 'Checking…' : 'Check who joined'}
                variant={toAdd.length > 0 ? 'primary' : 'secondary'}
                fullWidth
                loading={checkFrom !== null}
                disabled={offline || checkFrom !== null}
                onPress={() => void handleCheckMembers()}
              />
            ) : null}
            <Button
              label="Save contacts"
              variant="secondary"
              fullWidth
              disabled={toAdd.length === 0}
              onPress={() => void handleSaveContacts()}
            />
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

        <View style={styles.segments} accessibilityRole="tablist">
          {(
            [
              { key: 'to_add' as const, label: `To add (${toAdd.length})` },
              { key: 'in_group' as const, label: `In the group (${inGroup.length})` },
            ] as const
          ).map((item) => {
            const selected = segment === item.key;
            return (
              <PressScale
                key={item.key}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                onPress={() => changeSegment(item.key)}
                style={[styles.segment, selected && styles.segmentOn]}
              >
                <Text
                  style={[styles.segmentText, selected && styles.segmentTextOn]}
                  maxFontSizeMultiplier={1.3}
                >
                  {item.label}
                </Text>
              </PressScale>
            );
          })}
        </View>

        {members.length === 0 ? (
          <EmptyState message="No students in this group yet" />
        ) : shown.length === 0 ? (
          <EmptyState
            message={segment === 'to_add' ? 'Everyone is in the group.' : 'Nobody is marked as added yet.'}
          />
        ) : (
          shown.map((member) => {
            const badge = memberBadge(member, group.wa_status);
            const checked = ticked.has(member.student.id);
            return (
              <View key={member.student.id} style={styles.memberRow}>
                <PressScale
                  accessibilityRole="checkbox"
                  accessibilityLabel={`Select ${member.student.name}`}
                  accessibilityState={{ checked }}
                  onPress={() => toggle(member.student.id)}
                  style={styles.checkHit}
                >
                  <RowCheck checked={checked} />
                </PressScale>
                <PressScale
                  accessibilityRole="button"
                  onPress={() => router.push(`/(staff)/students/${member.student.id}`)}
                  style={styles.memberInfo}
                >
                  <Text style={styles.memberName} maxFontSizeMultiplier={1.3}>
                    {member.student.name}
                  </Text>
                  <Text style={styles.meta} maxFontSizeMultiplier={1.3}>
                    {member.student.code} · {member.student.whatsapp}
                  </Text>
                  {/* Why the last direct add did not add them, until they are in the group (BR-WA-54). */}
                  {member.add_error && member.wa_added_at === null ? (
                    <Text style={styles.reason} maxFontSizeMultiplier={1.3}>
                      {GROUP_ADD_ERROR_TEXT[member.add_error]}
                    </Text>
                  ) : null}
                </PressScale>
                <Badge label={badge.label} tone={badge.tone} />
              </View>
            );
          })
        )}
      </ScrollView>

      {tickedIds.length > 0 ? (
        <View style={styles.bar}>
          <Text style={styles.barCount} maxFontSizeMultiplier={1.3}>
            {tickedIds.length} selected
          </Text>
          {segment === 'to_add' ? (
            <>
              {group.direct_add ? (
                <Button
                  label="Add on WhatsApp"
                  variant="primary"
                  fullWidth
                  loading={adding}
                  disabled={offline || adding}
                  onPress={() => void handleAddOnWhatsApp()}
                />
              ) : null}
              <Button
                label="Mark as added"
                variant={group.direct_add ? 'secondary' : 'primary'}
                fullWidth
                loading={marking}
                disabled={offline || marking}
                onPress={() => void handleMark(true)}
              />
              {linkAllowed ? (
                <Button
                  label="Send link"
                  variant="whatsapp"
                  fullWidth
                  loading={previewing}
                  disabled={offline || previewing}
                  onPress={() => void handleOpenSendLink(tickedIds)}
                />
              ) : null}
            </>
          ) : (
            <Button
              label="Mark as not added"
              variant="secondary"
              fullWidth
              loading={marking}
              disabled={offline || marking}
              onPress={() => void handleMark(false)}
            />
          )}
        </View>
      ) : null}

      <Sheet
        visible={addSkipped !== null}
        onClose={() => setAddSkipped(null)}
        title="Not added on WhatsApp"
        footer={<Button label="Done" fullWidth onPress={() => setAddSkipped(null)} />}
      >
        <View style={styles.skippedBox}>
          <Text style={styles.skippedTitle} maxFontSizeMultiplier={1.3}>
            {addSkipped?.length ?? 0} left out
          </Text>
          {addSkipped?.map((entry) => (
            <Text key={entry.student.id} style={styles.skippedRow} maxFontSizeMultiplier={1.3}>
              {entry.student.name} ({entry.student.code}): {GROUP_ADD_SKIP_TEXT[entry.reason]}
            </Text>
          ))}
        </View>
      </Sheet>

      <Sheet
        visible={dryRun !== null}
        onClose={() => {
          if (!sending) {
            setDryRun(null);
            setSendIds(null);
          }
        }}
        title="Send link"
        footer={
          dryRun ? (
            <>
              <Button
                label={`Send ${dryRun.estimate.count} ${dryRun.estimate.count === 1 ? 'link' : 'links'}`}
                variant="primary"
                fullWidth
                loading={sending}
                disabled={offline || sending || dryRun.estimate.count === 0}
                onPress={() => void handleConfirmSendLink()}
              />
              <Button
                label="Go back"
                variant="secondary"
                fullWidth
                disabled={sending}
                onPress={() => {
                  setDryRun(null);
                  setSendIds(null);
                }}
              />
            </>
          ) : null
        }
      >
        {dryRun ? (
          <View style={styles.sheetStack}>
            <Text style={styles.sheetSummary} maxFontSizeMultiplier={1.3}>
              {dryRun.estimate.count} {dryRun.estimate.count === 1 ? 'link' : 'links'} will be sent.
            </Text>
            {dryRun.estimate.count > 0 ? (
              <Text style={styles.sheetText} maxFontSizeMultiplier={1.3}>
                {formatEstimateLine(dryRun.estimate)}
              </Text>
            ) : null}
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
  contentWithBar: {
    paddingBottom: 200,
  },
  contentWithTallBar: {
    paddingBottom: 260,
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
  errorCard: {
    backgroundColor: colors.redSoft,
    borderColor: colors.redBorder,
  },
  errorText: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.caption.sizePhone,
    color: colors.dangerText,
  },
  noticeCard: {
    backgroundColor: colors.warningSoft,
    borderColor: colors.warningBorder,
  },
  noticeText: {
    fontFamily: fontFamily.sansMedium,
    fontSize: typeScale.body.sizePhone,
    fontWeight: '500',
    color: colors.warningText,
  },
  actions: {
    gap: space[2],
    marginTop: space[2],
  },
  segments: {
    flexDirection: 'row',
    gap: space[2],
  },
  segment: {
    flex: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    paddingHorizontal: space[2],
  },
  segmentOn: {
    backgroundColor: colors.black,
    borderColor: colors.black,
  },
  segmentText: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.body.sizePhone,
    fontWeight: '600',
    color: colors.text,
    textAlign: 'center',
  },
  segmentTextOn: {
    color: colors.white,
  },
  memberRow: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingRight: space[3],
  },
  checkHit: {
    width: 52,
    minHeight: 60,
    alignItems: 'center',
    justifyContent: 'center',
  },
  check: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.sm,
    borderWidth: 2,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  checkOn: {
    backgroundColor: colors.black,
    borderColor: colors.black,
  },
  checkMark: {
    fontFamily: fontFamily.sansBold,
    fontSize: 14,
    color: colors.white,
  },
  memberInfo: {
    flex: 1,
    minHeight: 60,
    justifyContent: 'center',
    gap: 2,
  },
  memberName: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: 15,
    fontWeight: '600',
    color: colors.text,
  },
  reason: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.caption.sizePhone,
    color: colors.textSecondary,
  },
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    gap: space[2],
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
    padding: space[4],
  },
  barCount: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.label.sizePhone,
    fontWeight: '600',
    color: colors.textSecondary,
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
