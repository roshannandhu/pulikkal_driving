import {
  ApiError,
  addDays,
  epGrp02RequestSchema,
  formatDate,
  groupCountsLine,
  todayIST,
  type Group,
  type GroupWaStatus,
} from '@pulikkal/shared';
import { colors, radius, space, typeScale } from '@pulikkal/shared/tokens';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { api, handleMobileApiError } from '../../../src/api';
import { sendWithActionKey, type ActionKeyMap } from '../../../src/lib/action-key';
import { useIsOffline } from '../../../src/lib/online';
import { hapticError, hapticSuccess } from '../../../src/motion/haptics';
import { ListStagger } from '../../../src/motion/ListStagger';
import { PressScale } from '../../../src/motion/PressScale';
import { getCurrentBranchSlug } from '../../../src/session';
import { Badge, type BadgeTone } from '../../../src/ui/Badge';
import { Button } from '../../../src/ui/Button';
import { Card } from '../../../src/ui/Card';
import { DateField } from '../../../src/ui/DateField';
import { EmptyState } from '../../../src/ui/EmptyState';
import { Field } from '../../../src/ui/Field';
import { fontFamily } from '../../../src/ui/fonts';
import { Sheet } from '../../../src/ui/Sheet';
import { Skeleton } from '../../../src/ui/Skeleton';
import { toast } from '../../../src/ui/Toast';

const NO_FADE_INDEX = 8;

const STATUS_META: Record<GroupWaStatus, { label: string; tone: BadgeTone }> = {
  pending: { label: 'Not created', tone: 'neutral' },
  creating: { label: 'Creating', tone: 'info' },
  ready: { label: 'Ready', tone: 'success' },
  failed: { label: 'Failed', tone: 'danger' },
  manual: { label: 'Link pasted', tone: 'success' },
};

type Source = 'create' | 'link';
const LINK_TEXT = 'Paste a WhatsApp group link. It starts with https://chat.whatsapp.com/';

// The source of one group (docs/10 MOB-GROUPS, D-100): created on WhatsApp, or an existing group's link.
function SourceChoice({
  title,
  source,
  link,
  error,
  onSource,
  onLink,
}: {
  title: string;
  source: Source;
  link: string;
  error?: string;
  onSource: (next: Source) => void;
  onLink: (next: string) => void;
}) {
  const options: { value: Source; label: string }[] = [
    { value: 'create', label: 'Create on WhatsApp' },
    { value: 'link', label: 'Use an existing group' },
  ];
  return (
    <View style={styles.sourceBlock} accessibilityRole="radiogroup">
      <Text style={styles.sourceTitle} maxFontSizeMultiplier={1.3}>
        {title}
      </Text>
      {options.map((option) => (
        <PressScale
          key={option.value}
          accessibilityRole="radio"
          accessibilityLabel={`${title}: ${option.label}`}
          accessibilityState={{ checked: source === option.value }}
          onPress={() => onSource(option.value)}
          style={[styles.sourceRow, source === option.value && styles.sourceRowOn]}
        >
          <Text style={styles.sourceText} maxFontSizeMultiplier={1.3}>
            {option.label}
          </Text>
        </PressScale>
      ))}
      {source === 'link' ? (
        <Field
          label="Invite link"
          value={link}
          onChangeText={onLink}
          error={error}
          autoCapitalize="none"
          maxLength={300}
        />
      ) : null}
    </View>
  );
}

function diffDaysInclusive(startIso: string, endIso: string): number {
  const start = Date.parse(`${startIso}T00:00:00Z`);
  const end = Date.parse(`${endIso}T00:00:00Z`);
  return Math.round((end - start) / 86_400_000) + 1;
}

interface PeriodBucket {
  key: string;
  start_date: string;
  end_date: string;
  groups: Group[];
}

// MOB-GROUPS list: batch periods and WhatsApp groups (docs/10 §6, EP-GRP-01, EP-GRP-02, BR-GRP-01 to BR-GRP-10).
export default function GroupsListScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const branchSlug = getCurrentBranchSlug() ?? '';
  const offline = useIsOffline();
  const today = todayIST();
  const defaultEnd = addDays(today, 29);

  const [fadeInRows, setFadeInRows] = useState(true);
  const [newOpen, setNewOpen] = useState(false);
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(defaultEnd);
  const [startError, setStartError] = useState<string>();
  const [endError, setEndError] = useState<string>();
  const [formError, setFormError] = useState<string>();
  const [creating, setCreating] = useState(false);
  // D-100: for each group, the software creates it on WhatsApp, or staff use an existing group's link.
  const [maleSource, setMaleSource] = useState<Source>('create');
  const [femaleSource, setFemaleSource] = useState<Source>('create');
  const [maleLink, setMaleLink] = useState('');
  const [femaleLink, setFemaleLink] = useState('');
  const [maleLinkError, setMaleLinkError] = useState<string>();
  const [femaleLinkError, setFemaleLinkError] = useState<string>();

  const inFlight = useRef(false);
  const keys = useRef<ActionKeyMap>(new Map());

  const groupsQuery = useQuery({
    queryKey: ['b', branchSlug, 'groups'],
    queryFn: () => api.epGrp01({ archived: 'no' }),
    enabled: Boolean(branchSlug),
    refetchInterval: (query) => {
      const items = query.state.data?.items ?? [];
      return items.some((g) => g.wa_status === 'creating') ? 15_000 : false;
    },
  });

  const rawItems = groupsQuery.data?.items;
  const unplaced = groupsQuery.data?.unplaced ?? 0;

  useEffect(() => {
    if (rawItems && rawItems.length > 0) setFadeInRows(false);
  }, [rawItems]);

  const periods = useMemo<PeriodBucket[]>(() => {
    const byKey = new Map<string, PeriodBucket>();
    for (const group of rawItems ?? []) {
      const key = `${group.start_date}..${group.end_date}`;
      const existing = byKey.get(key);
      if (existing) {
        existing.groups.push(group);
      } else {
        byKey.set(key, {
          key,
          start_date: group.start_date,
          end_date: group.end_date,
          groups: [group],
        });
      }
    }
    return [...byKey.values()].sort((a, b) => b.start_date.localeCompare(a.start_date));
  }, [rawItems]);

  function openNewPeriod() {
    setStartDate(today);
    setEndDate(defaultEnd);
    setStartError(undefined);
    setEndError(undefined);
    setFormError(undefined);
    setMaleSource('create');
    setFemaleSource('create');
    setMaleLink('');
    setFemaleLink('');
    setMaleLinkError(undefined);
    setFemaleLinkError(undefined);
    setNewOpen(true);
  }

  function closeNewPeriod() {
    if (creating) return;
    if (
      startDate !== today ||
      endDate !== defaultEnd ||
      maleSource !== 'create' ||
      femaleSource !== 'create'
    ) {
      Alert.alert('Discard changes?', undefined, [
        { text: 'Go back', style: 'cancel' },
        { text: 'Discard', style: 'destructive', onPress: () => setNewOpen(false) },
      ]);
      return;
    }
    setNewOpen(false);
  }

  async function handleCreatePeriod() {
    if (inFlight.current || creating || offline) return;
    setStartError(undefined);
    setEndError(undefined);
    setFormError(undefined);
    setMaleLinkError(undefined);
    setFemaleLinkError(undefined);

    const parsed = epGrp02RequestSchema.safeParse({
      start_date: startDate,
      end_date: endDate,
      ...(maleSource === 'link' ? { male_invite_link: maleLink.trim() } : {}),
      ...(femaleSource === 'link' ? { female_invite_link: femaleLink.trim() } : {}),
    });
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        if (issue.path[0] === 'start_date') setStartError(issue.message);
        else if (issue.path[0] === 'end_date') setEndError(issue.message);
        else if (issue.path[0] === 'male_invite_link') setMaleLinkError(LINK_TEXT);
        else if (issue.path[0] === 'female_invite_link') setFemaleLinkError(LINK_TEXT);
      }
      hapticError();
      return;
    }

    const span = diffDaysInclusive(startDate, endDate);
    if (span < 1) {
      setEndError('End date must be on or after the start date.');
      hapticError();
      return;
    }
    if (span > 120) {
      setEndError('A batch period can be at most 120 days.');
      hapticError();
      return;
    }

    const body = parsed.data;
    inFlight.current = true;
    setCreating(true);
    try {
      const answer = await sendWithActionKey(keys.current, 'batch-period', body, (key) =>
        api.epGrp02(body, { idempotencyKey: key }),
      );
      hapticSuccess();
      setNewOpen(false);
      toast.success(
        `2 groups created, ${answer.placed} ${answer.placed === 1 ? 'student' : 'students'} placed`,
      );
      void queryClient.invalidateQueries({ queryKey: ['b', branchSlug, 'groups'] });
      void queryClient.invalidateQueries({ queryKey: ['b', branchSlug, 'alerts'] });
    } catch (err) {
      hapticError();
      handleMobileApiError(err, {
        onFieldErrors: (fields) => {
          setStartError(fields.start_date);
          setEndError(fields.end_date);
          setMaleLinkError(fields.male_invite_link);
          setFemaleLinkError(fields.female_invite_link);
        },
        onRuleError: (message) => {
          setFormError(message);
          toast.error(message);
        },
      });
    } finally {
      inFlight.current = false;
      setCreating(false);
    }
  }

  let rowCounter = 0;

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ headerTitle: 'Groups' }} />
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={groupsQuery.isRefetching}
            onRefresh={() => void groupsQuery.refetch()}
            tintColor={colors.red}
          />
        }
      >
        {unplaced > 0 ? (
          <PressScale
            accessibilityRole="button"
            accessibilityLabel={`Passed, no group: ${unplaced}. Open filtered students list`}
            onPress={() =>
              router.push({ pathname: '/(staff)/(tabs)/students', params: { group_id: 'none' } })
            }
            style={styles.unplacedCard}
          >
            <View style={styles.unplacedInfo}>
              <Text style={styles.unplacedTitle} maxFontSizeMultiplier={1.3}>
                Passed, no group: {unplaced}
              </Text>
              <Text style={styles.unplacedMeta} maxFontSizeMultiplier={1.3}>
                Tap to view students waiting for a group
              </Text>
            </View>
            <Text style={styles.unplacedArrow} importantForAccessibility="no">
              ›
            </Text>
          </PressScale>
        ) : null}

        <Button
          label="New batch period"
          variant="primary"
          fullWidth
          disabled={offline}
          onPress={openNewPeriod}
        />

        {groupsQuery.isLoading ? (
          <View style={styles.loadingList}>
            <Skeleton height={92} />
            <Skeleton height={92} />
            <Skeleton height={92} />
          </View>
        ) : groupsQuery.isError ? (
          <EmptyState
            message={
              groupsQuery.error instanceof ApiError
                ? groupsQuery.error.message
                : 'Could not load groups.'
            }
            actionLabel="Retry"
            onAction={() => void groupsQuery.refetch()}
          />
        ) : periods.length === 0 ? (
          <EmptyState message="No batch periods yet" />
        ) : (
          periods.map((period) => (
            <View key={period.key} style={styles.periodBlock}>
              <Text style={styles.periodTitle} maxFontSizeMultiplier={1.3}>
                {formatDate(period.start_date)} – {formatDate(period.end_date)}
              </Text>
              {period.groups.map((group) => {
                const idx = fadeInRows ? rowCounter++ : NO_FADE_INDEX;
                const status = STATUS_META[group.wa_status];
                return (
                  <ListStagger key={group.id} index={idx}>
                    <PressScale
                      accessibilityRole="button"
                      onPress={() => router.push(`/(staff)/groups/${group.id}`)}
                      style={styles.groupRow}
                    >
                      <View style={styles.groupTop}>
                        <Text style={styles.groupName} maxFontSizeMultiplier={1.3}>
                          {group.name}
                        </Text>
                        <Badge
                          label={group.gender === 'male' ? 'Boys' : 'Girls'}
                          tone="neutral"
                        />
                      </View>
                      <View style={styles.groupBottom}>
                        <Badge label={status.label} tone={status.tone} />
                        <Text style={styles.groupCounts} maxFontSizeMultiplier={1.3}>
                          {groupCountsLine(group)}
                        </Text>
                      </View>
                    </PressScale>
                  </ListStagger>
                );
              })}
            </View>
          ))
        )}
      </ScrollView>

      <Sheet
        visible={newOpen}
        onClose={closeNewPeriod}
        title="New batch period"
        footer={
          <>
            <Button
              label="Create 2 groups"
              variant="primary"
              fullWidth
              loading={creating}
              disabled={offline || creating}
              onPress={() => void handleCreatePeriod()}
            />
            <Button
              label="Go back"
              variant="secondary"
              fullWidth
              disabled={creating}
              onPress={closeNewPeriod}
            />
          </>
        }
      >
        <View style={styles.sheetStack}>
          <Text style={styles.sheetText} maxFontSizeMultiplier={1.3}>
            One Boys group and one Girls group for students who pass their learner&apos;s test within
            these dates (1 to 120 days). Each student goes to the group of their gender and is sent
            its link by itself.
          </Text>
          <DateField
            label="Start date"
            required
            value={startDate}
            onChange={(next) => {
              setStartDate(next);
              setStartError(undefined);
              setFormError(undefined);
            }}
            error={startError}
          />
          <DateField
            label="End date"
            required
            value={endDate}
            minimumDate={startDate}
            onChange={(next) => {
              setEndDate(next);
              setEndError(undefined);
              setFormError(undefined);
            }}
            error={endError}
          />
          <SourceChoice
            title="Boys group"
            source={maleSource}
            link={maleLink}
            error={maleLinkError}
            onSource={setMaleSource}
            onLink={(text) => {
              setMaleLink(text);
              setMaleLinkError(undefined);
            }}
          />
          <SourceChoice
            title="Girls group"
            source={femaleSource}
            link={femaleLink}
            error={femaleLinkError}
            onSource={setFemaleSource}
            onLink={(text) => {
              setFemaleLink(text);
              setFemaleLinkError(undefined);
            }}
          />
          {formError ? (
            <Card style={styles.errorCard}>
              <Text style={styles.errorText} maxFontSizeMultiplier={1.3}>
                {formError}
              </Text>
            </Card>
          ) : null}
        </View>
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
  unplacedCard: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[3],
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.warningBorder,
    backgroundColor: colors.warningSoft,
    paddingHorizontal: space[4],
    paddingVertical: space[3],
  },
  unplacedInfo: {
    flex: 1,
    gap: 2,
  },
  unplacedTitle: {
    fontFamily: fontFamily.sansBold,
    fontSize: 15,
    fontWeight: '700',
    color: colors.warningText,
  },
  unplacedMeta: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.caption.sizePhone,
    color: colors.warningText,
  },
  unplacedArrow: {
    fontSize: 24,
    color: colors.warningText,
  },
  loadingList: {
    gap: space[2],
  },
  periodBlock: {
    gap: space[2],
    marginTop: space[1],
  },
  periodTitle: {
    fontFamily: fontFamily.display,
    fontSize: typeScale.sectionTitle.sizePhone,
    fontWeight: '700',
    color: colors.text,
  },
  groupRow: {
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    padding: space[4],
    gap: space[2],
  },
  groupTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[2],
  },
  groupName: {
    flex: 1,
    fontFamily: fontFamily.sansBold,
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
  },
  groupBottom: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[2],
  },
  groupCounts: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.caption.sizePhone,
    color: colors.textMuted,
  },
  sheetStack: {
    gap: space[3],
  },
  sourceBlock: {
    gap: space[2],
  },
  sourceTitle: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.label.sizePhone,
    fontWeight: '600',
    color: colors.text,
  },
  sourceRow: {
    minHeight: 48,
    justifyContent: 'center',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: space[3],
  },
  sourceRowOn: {
    borderColor: colors.black,
    borderWidth: 2,
  },
  sourceText: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.body.sizePhone,
    fontWeight: '600',
    color: colors.text,
  },
  sheetText: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.body.sizePhone,
    color: colors.textSecondary,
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
});
