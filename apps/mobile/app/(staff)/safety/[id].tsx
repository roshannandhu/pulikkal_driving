import {
  ApiError,
  formatDate,
  formatTimeForMessage,
  todayIST,
  type Attendance,
  type AttendanceMark,
  type AttendanceStatus,
  type SafetyClassStatus,
} from '@pulikkal/shared';
import { colors, radius, space, typeScale } from '@pulikkal/shared/tokens';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack, useLocalSearchParams, usePreventRemove } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import {
  Alert,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { api, handleMobileApiError } from '../../../src/api';
import { useBackFallback, useGoBack } from '../../../src/lib/back-navigation';
import { useIsOffline } from '../../../src/lib/online';
import { hapticError, hapticSuccess } from '../../../src/motion/haptics';
import { PressScale } from '../../../src/motion/PressScale';
import { getCurrentBranchSlug } from '../../../src/session';
import { Badge, type BadgeTone } from '../../../src/ui/Badge';
import { Button } from '../../../src/ui/Button';
import { Card } from '../../../src/ui/Card';
import { EmptyState } from '../../../src/ui/EmptyState';
import { Field } from '../../../src/ui/Field';
import { fontFamily } from '../../../src/ui/fonts';
import { Skeleton } from '../../../src/ui/Skeleton';
import { toast } from '../../../src/ui/Toast';

const STATUS_META: Record<SafetyClassStatus, { label: string; tone: BadgeTone }> = {
  scheduled: { label: 'Scheduled', tone: 'info' },
  done: { label: 'Done', tone: 'success' },
  cancelled: { label: 'Cancelled', tone: 'danger' },
};

// MOB-SAFETY detail: mark Road Safety Class attendance (docs/10 §6, EP-SAF-03, EP-SAF-08, BR-SAF-04).
export default function SafetyClassDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const classId = Number(id);
  const goBack = useGoBack('/(staff)/safety');
  useBackFallback('/(staff)/safety');
  const queryClient = useQueryClient();
  const branchSlug = getCurrentBranchSlug() ?? '';
  const offline = useIsOffline();
  const today = todayIST();

  const [search, setSearch] = useState('');
  const [draft, setDraft] = useState<Record<number, AttendanceStatus>>({});
  const [saving, setSaving] = useState(false);
  const inFlight = useRef(false);

  const detailQuery = useQuery({
    queryKey: ['b', branchSlug, 'safety', classId],
    queryFn: () => api.epSaf03(classId),
    enabled: Boolean(branchSlug) && Number.isFinite(classId) && classId > 0,
  });

  const safetyClass = detailQuery.data?.safety_class ?? null;
  const rawAttendance = detailQuery.data?.attendance;
  const rawRemindersSent = detailQuery.data?.reminders_sent;

  const isCancelled = safetyClass?.status === 'cancelled';
  const isTooEarly = safetyClass ? today < safetyClass.class_date : false;
  const readOnly = isCancelled || isTooEarly;

  const changedMarks = useMemo<AttendanceMark[]>(() => {
    const marks: AttendanceMark[] = [];
    for (const row of rawAttendance ?? []) {
      const next = draft[row.student.id];
      if (next && next !== row.status) {
        marks.push({ student_id: row.student.id, status: next });
      }
    }
    return marks;
  }, [rawAttendance, draft]);

  const reminderTotals = useMemo(() => {
    let sent = 0;
    let failed = 0;
    for (const item of rawRemindersSent ?? []) {
      sent += item.sent;
      failed += item.failed;
    }
    return { sent, failed };
  }, [rawRemindersSent]);

  const liveCounts = useMemo(() => {
    let invited = 0;
    let present = 0;
    let absent = 0;
    for (const row of rawAttendance ?? []) {
      const current = draft[row.student.id] ?? row.status;
      if (current === 'present') present += 1;
      else if (current === 'absent') absent += 1;
      else invited += 1;
    }
    return { invited, present, absent };
  }, [rawAttendance, draft]);

  const filteredAttendance = useMemo<Attendance[]>(() => {
    const q = search.trim().toLowerCase();
    const list = rawAttendance ?? [];
    if (!q) return list;
    return list.filter(
      (row) =>
        row.student.name.toLowerCase().includes(q) || row.student.code.toLowerCase().includes(q),
    );
  }, [rawAttendance, search]);

  const allowLeave = usePreventRemove(changedMarks.length > 0 || saving, ({ repeat }) => {
    if (saving) return;
    Alert.alert('Discard changes?', undefined, [
      { text: 'Go back', style: 'cancel' },
      {
        text: 'Discard',
        style: 'destructive',
        onPress: () => {
          allowLeave();
          repeat();
        },
      },
    ]);
  });

  function toggleStatus(row: Attendance, target: 'present' | 'absent') {
    if (readOnly || saving) return;
    const current = draft[row.student.id] ?? row.status;
    const next: AttendanceStatus = current === target ? 'invited' : target;
    setDraft((prev) => {
      if (next === row.status) {
        const copy = { ...prev };
        delete copy[row.student.id];
        return copy;
      }
      return { ...prev, [row.student.id]: next };
    });
  }

  function handleMarkAllPresent() {
    if (readOnly || saving) return;
    setDraft((prev) => {
      const next = { ...prev };
      for (const row of rawAttendance ?? []) {
        if (row.status === 'present') {
          delete next[row.student.id];
        } else {
          next[row.student.id] = 'present';
        }
      }
      return next;
    });
  }

  async function handleSave() {
    if (!safetyClass || inFlight.current || saving || offline || changedMarks.length === 0) return;
    inFlight.current = true;
    setSaving(true);
    try {
      await api.epSaf08(safetyClass.id, { marks: changedMarks });
      hapticSuccess();
      setDraft({});
      toast.success('Attendance saved');
      void queryClient.invalidateQueries({ queryKey: ['b', branchSlug, 'safety'] });
    } catch (err) {
      hapticError();
      handleMobileApiError(err, {
        ruleMessages: {
          ATTENDANCE_TOO_EARLY: 'Attendance opens on the class date',
        },
        onForbidden: () => {
          allowLeave();
          goBack();
        },
      });
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  const stackTitle = (
    <Stack.Screen options={{ headerTitle: safetyClass?.name ?? 'Road Safety Class' }} />
  );

  if (detailQuery.isLoading) {
    return (
      <View style={styles.screen}>
        {stackTitle}
        <View style={styles.content}>
          <Skeleton height={130} />
          <Skeleton height={60} />
          <Skeleton height={60} />
          <Skeleton height={60} />
        </View>
      </View>
    );
  }

  if (detailQuery.isError || !safetyClass) {
    return (
      <View style={styles.screen}>
        {stackTitle}
        <View style={styles.content}>
          <EmptyState
            message={
              detailQuery.error instanceof ApiError
                ? detailQuery.error.message
                : 'Could not load this class.'
            }
            actionLabel="Retry"
            onAction={() => void detailQuery.refetch()}
          />
        </View>
      </View>
    );
  }

  const statusMeta = STATUS_META[safetyClass.status];

  const header = (
    <View style={styles.headerBlock}>
      <Card style={styles.headerCard}>
        <View style={styles.headerTop}>
          <Text style={styles.className} maxFontSizeMultiplier={1.3}>
            {safetyClass.name}
          </Text>
          <Badge label={statusMeta.label} tone={statusMeta.tone} />
        </View>
        <Text style={styles.meta} maxFontSizeMultiplier={1.3}>
          {formatDate(safetyClass.class_date)} · {formatTimeForMessage(safetyClass.start_time)}
          {safetyClass.place ? ` · ${safetyClass.place}` : ''}
        </Text>
        {safetyClass.note ? (
          <Text style={styles.meta} maxFontSizeMultiplier={1.3}>
            {safetyClass.note}
          </Text>
        ) : null}
        <Text style={styles.counts} maxFontSizeMultiplier={1.3}>
          Invited {liveCounts.invited} · Present {liveCounts.present} · Absent {liveCounts.absent}
        </Text>
        <Text style={styles.reminderText} maxFontSizeMultiplier={1.3}>
          Reminders: {reminderTotals.sent} sent, {reminderTotals.failed} failed
        </Text>
      </Card>

      {isCancelled ? (
        <Card style={styles.noticeDanger}>
          <Text style={styles.noticeDangerText} maxFontSizeMultiplier={1.3}>
            This Road Safety Class is cancelled. Attendance is read only.
          </Text>
        </Card>
      ) : isTooEarly ? (
        <Card style={styles.noticeWarning}>
          <Text style={styles.noticeWarningText} maxFontSizeMultiplier={1.3}>
            Attendance opens on the class date
          </Text>
        </Card>
      ) : null}

      <Field
        placeholder="Search invitees"
        value={search}
        onChangeText={setSearch}
        accessibilityLabel="Search invitees"
        autoCapitalize="none"
      />

      {!readOnly && (rawAttendance?.length ?? 0) > 0 ? (
        <Button
          label="Mark all present"
          variant="secondary"
          fullWidth
          disabled={saving}
          onPress={handleMarkAllPresent}
        />
      ) : null}
    </View>
  );

  return (
    <View style={styles.screen}>
      {stackTitle}
      <FlatList
        contentContainerStyle={styles.content}
        data={filteredAttendance}
        keyExtractor={(item) => String(item.student.id)}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={detailQuery.isRefetching}
            onRefresh={() => void detailQuery.refetch()}
            tintColor={colors.red}
          />
        }
        ListHeaderComponent={header}
        ListEmptyComponent={
          <EmptyState
            message={
              search.trim() !== '' ? 'No invitee matches' : 'No students invited to this class'
            }
          />
        }
        renderItem={({ item }) => {
          const current = draft[item.student.id] ?? item.status;
          const isPresent = current === 'present';
          const isAbsent = current === 'absent';
          const btnsDisabled = readOnly || saving;

          return (
            <View style={styles.inviteeRow}>
              <View style={styles.inviteeInfo}>
                <Text style={styles.inviteeName} maxFontSizeMultiplier={1.3}>
                  {item.student.name}
                </Text>
                <Text style={styles.meta} maxFontSizeMultiplier={1.3}>
                  {item.student.code}
                </Text>
              </View>
              <View style={styles.markRow}>
                <PressScale
                  accessibilityRole="button"
                  accessibilityLabel={`Mark ${item.student.name} present`}
                  accessibilityState={{ selected: isPresent, disabled: btnsDisabled }}
                  disabled={btnsDisabled}
                  onPress={() => toggleStatus(item, 'present')}
                  style={[
                    styles.markBtn,
                    isPresent && styles.presentOn,
                    btnsDisabled && styles.btnDisabled,
                  ]}
                >
                  <Text
                    style={[styles.markBtnText, isPresent && styles.markBtnTextOn]}
                    maxFontSizeMultiplier={1.3}
                  >
                    Present
                  </Text>
                </PressScale>
                <PressScale
                  accessibilityRole="button"
                  accessibilityLabel={`Mark ${item.student.name} absent`}
                  accessibilityState={{ selected: isAbsent, disabled: btnsDisabled }}
                  disabled={btnsDisabled}
                  onPress={() => toggleStatus(item, 'absent')}
                  style={[
                    styles.markBtn,
                    isAbsent && styles.absentOn,
                    btnsDisabled && styles.btnDisabled,
                  ]}
                >
                  <Text
                    style={[styles.markBtnText, isAbsent && styles.markBtnTextOn]}
                    maxFontSizeMultiplier={1.3}
                  >
                    Absent
                  </Text>
                </PressScale>
              </View>
            </View>
          );
        }}
      />

      {!isCancelled ? (
        <View style={styles.footer}>
          <Button
            label={
              changedMarks.length > 0
                ? `Save attendance (${changedMarks.length})`
                : 'Save attendance'
            }
            variant="primary"
            fullWidth
            loading={saving}
            disabled={offline || saving || readOnly || changedMarks.length === 0}
            onPress={() => void handleSave()}
          />
        </View>
      ) : null}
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
    paddingBottom: space[6],
  },
  headerBlock: {
    gap: space[3],
    marginBottom: space[1],
  },
  headerCard: {
    gap: space[1] + 2,
  },
  headerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[2],
  },
  className: {
    flex: 1,
    fontFamily: fontFamily.display,
    fontSize: typeScale.pageTitle.sizePhone,
    fontWeight: '700',
    color: colors.text,
  },
  meta: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.caption.sizePhone,
    color: colors.textMuted,
  },
  counts: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.label.sizePhone,
    fontWeight: '600',
    color: colors.text,
  },
  reminderText: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.caption.sizePhone,
    color: colors.textSecondary,
  },
  noticeWarning: {
    backgroundColor: colors.warningSoft,
    borderColor: colors.warningBorder,
  },
  noticeWarningText: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.label.sizePhone,
    fontWeight: '600',
    color: colors.warningText,
  },
  noticeDanger: {
    backgroundColor: colors.redSoft,
    borderColor: colors.redBorder,
  },
  noticeDangerText: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.label.sizePhone,
    fontWeight: '600',
    color: colors.dangerText,
  },
  inviteeRow: {
    minHeight: 60,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[2],
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: space[3],
    paddingVertical: space[2],
  },
  inviteeInfo: {
    flex: 1,
    minWidth: 120,
    gap: 2,
  },
  inviteeName: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: 15,
    fontWeight: '600',
    color: colors.text,
  },
  markRow: {
    flexDirection: 'row',
    gap: space[2],
  },
  markBtn: {
    minWidth: 88,
    minHeight: 44,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space[3],
  },
  presentOn: {
    backgroundColor: colors.success,
    borderColor: colors.success,
  },
  absentOn: {
    backgroundColor: colors.red,
    borderColor: colors.red,
  },
  btnDisabled: {
    opacity: 0.45,
  },
  markBtnText: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: 14,
    fontWeight: '600',
    color: colors.text,
  },
  markBtnTextOn: {
    color: colors.white,
  },
  footer: {
    padding: space[4],
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
  },
});
