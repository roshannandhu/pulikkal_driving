import {
  ApiError,
  addDays,
  extraClassesSummary,
  formatINR,
  todayIST,
  type ClassEntry,
  type ClassProgress,
  type ConfirmItem,
  type EpCls01Response,
  type EpCls02Request,
  type Student,
  type StudentLite,
} from '@pulikkal/shared';
import { colors, radius, space, typeScale } from '@pulikkal/shared/tokens';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { api, handleMobileApiError, refreshInstructorPermissions } from '../api';
import { sendWithActionKey, type ActionKeyMap } from '../lib/action-key';
import { ClassTick } from '../motion/ClassTick';
import { CourseComplete } from '../motion/CourseComplete';
import { hapticError } from '../motion/haptics';
import { PressScale } from '../motion/PressScale';
import { getCurrentBranchSlug, useSession } from '../session';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { DateField } from '../ui/DateField';
import { Field } from '../ui/Field';
import { fontFamily } from '../ui/fonts';
import { Sheet } from '../ui/Sheet';
import { toast } from '../ui/Toast';

type SaveKind = 'complete' | 'reduce' | 'extra';
type Direction = 'up' | 'down' | null;

// Progress labels of BR-CLS-09 (docs/04). The API sends the status; the app only names it.
export const PROGRESS_LABEL: Record<ClassProgress['class_status'], string> = {
  not_started: 'Not started',
  in_progress: 'In progress',
  almost: 'Almost completed',
  completed: 'Completed',
};

// Texts from docs/10 (MOB-CLASS-TAP) and docs/09 (SCR-MY-STUDENTS).
export const NOT_ASSIGNED = 'This student is no longer assigned to you';
export const NOT_ALLOWED = 'You are not allowed to do this. Ask the office.';
const SAME_DAY_TEXT = 'A class is already marked for this date. Add another?';
const REASON_SHORT = 'Give a reason of at least 5 characters.';
const MIN_REASON = 5;
const MAX_REASON = 200;
const MAX_EXTRA = 20;

function classesLeftText(left: number): string {
  return left === 1 ? '1 class left' : `${left} classes left`;
}

// The line of docs/10: "₹500 per class · ₹500 added to the fee · new total 26". Built from the shared helper.
function extraLine(
  count: number,
  feePerClassPaise: number | null,
  balancePaise: number,
  totalClasses: number,
): string | null {
  if (feePerClassPaise === null) return null;
  const summary = extraClassesSummary({ count, feePerClassPaise, balancePaise, totalClasses });
  return `${formatINR(feePerClassPaise)} per class · ${formatINR(summary.addedFeePaise)} added to the fee · new total ${summary.newTotalClasses}`;
}

export function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <PressScale
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      style={[styles.chip, selected && styles.chipSelected]}
    >
      <Text style={[styles.chipText, selected && styles.chipTextSelected]} maxFontSizeMultiplier={1.3}>
        {label}
      </Text>
    </PressScale>
  );
}

export interface ClassesCardProps {
  studentId: number;
  viewer: 'instructor' | 'staff';
  student: Student | StudentLite;
  progress: ClassProgress;
  /** The big ring of MOB-CLASS-TAP, or the small one of the staff profile. */
  ring: 'lg' | 'md';
  /** Offline or archived: nothing is saved. */
  disabled: boolean;
  onArchived: () => void;
  /** The student is no longer assigned to this instructor. */
  onForbidden: () => void;
}

// The Classes card (D-116): the ring, `+1 class`, `-1` and `Add extra classes`, with their sheets.
// One card for the instructor's class counter and for the staff profile (EP-CLS-02, EP-CLS-03).
export function ClassesCard({
  studentId,
  viewer,
  student,
  progress,
  ring,
  disabled,
  onArchived,
  onForbidden,
}: ClassesCardProps) {
  const queryClient = useQueryClient();
  const branchSlug = getCurrentBranchSlug() ?? '';
  const isInstructor = viewer === 'instructor';
  // BR-STU-18, D-093: a control whose switch is off is not drawn. Staff and the owner have no switches.
  const { instructor } = useSession();
  const today = todayIST();
  const yesterday = addDays(today, -1);
  const full = 'money' in student ? student : null;

  const studentKey = ['b', branchSlug, 'student', studentId] as const;
  const classesKey = [...studentKey, 'classes'] as const;
  const listKey = ['b', branchSlug, 'instructor-dashboard'] as const;

  // Staff read the fee of one extra class from the settings; the instructor shape carries it.
  const settingsQuery = useQuery({
    queryKey: ['b', branchSlug, 'settings'],
    queryFn: () => api.epSet01(),
    enabled: Boolean(branchSlug) && full !== null,
  });

  const [classDate, setClassDate] = useState(today);
  const [tick, setTick] = useState<{ key: number; direction: Direction }>({ key: 0, direction: null });
  const [courseDone, setCourseDone] = useState(false);
  const [busy, setBusy] = useState<SaveKind | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<{ classDate: string; items: ConfirmItem[] } | null>(
    null,
  );
  const [reduceOpen, setReduceOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string>();
  const [extraOpen, setExtraOpen] = useState(false);
  const [count, setCount] = useState(1);

  const inFlight = useRef(false);
  const keys = useRef<ActionKeyMap>(new Map());

  function refreshAll() {
    void queryClient.invalidateQueries({ queryKey: studentKey });
    void queryClient.invalidateQueries({ queryKey: listKey });
  }

  function setClassesCache(next: ClassProgress, entry?: ClassEntry) {
    queryClient.setQueryData<EpCls01Response>(classesKey, (old) =>
      old ? { progress: next, items: entry ? [entry, ...old.items] : old.items } : old,
    );
    void queryClient.invalidateQueries({ queryKey: classesKey });
    void queryClient.invalidateQueries({ queryKey: listKey });
  }

  // One save at a time. The button is also disabled through `busy` until the answer arrives.
  async function save<T>(
    kind: SaveKind,
    run: () => Promise<T>,
    onDone: (answer: T) => void,
    onFail: (err: unknown) => void,
  ) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(kind);
    try {
      onDone(await run());
    } catch (err) {
      onFail(err);
    } finally {
      inFlight.current = false;
      setBusy(null);
    }
  }

  function onSaveFailure(
    err: unknown,
    handlers: {
      confirm?: (items: ConfirmItem[]) => void;
      fields?: (fields: Record<string, string>) => void;
      kind?: SaveKind;
    } = {},
  ) {
    if (err instanceof ApiError && err.code !== 'CONFIRM_REQUIRED') hapticError();
    // docs/10 MOB-CLASS-TAP: FORBIDDEN on Add extra classes means the switch was turned off: say so,
    // read EP-AUTH-04 again, and the control disappears (D-093).
    if (err instanceof ApiError && err.code === 'FORBIDDEN' && handlers.kind === 'extra') {
      setExtraOpen(false);
      toast.error(NOT_ALLOWED);
      void refreshInstructorPermissions();
      return;
    }
    handleMobileApiError(err, {
      ruleMessages: { FORBIDDEN: NOT_ASSIGNED },
      onFieldErrors: handlers.fields,
      onConfirmRequired: handlers.confirm,
      onForbidden,
      onRuleError: (message, code) => {
        if (code === 'STUDENT_ARCHIVED') {
          onArchived();
          return;
        }
        if (code === 'CLASS_COUNT_OUT_OF_RANGE') refreshAll();
        toast.error(message);
      },
    });
  }

  function showTick(direction: 'up' | 'down') {
    setTick((t) => ({ key: t.key + 1, direction }));
  }

  // EP-CLS-02 complete. `confirm` is set only when the user chose "Continue anyway" (BR-GEN-04).
  function sendComplete(date: string, extra: { confirm?: string[] }) {
    const body: EpCls02Request = { action: 'complete', class_date: date, ...extra };
    void save(
      'complete',
      () =>
        sendWithActionKey(keys.current, 'complete', body, (key) =>
          api.epCls02(studentId, body, { idempotencyKey: key }),
        ),
      (answer) => {
        setCourseDone(answer.completed_course);
        showTick('up');
        setClassesCache(answer.progress, answer.entry);
        toast.success(`Class ${answer.progress.completed_classes} of ${answer.progress.total_classes} saved`);
      },
      (err) => onSaveFailure(err, { confirm: (list) => setPendingConfirm({ classDate: date, items: list }) }),
    );
  }

  function continueAnyway() {
    if (!pendingConfirm) return;
    const { classDate: date, items: list } = pendingConfirm;
    setPendingConfirm(null);
    sendComplete(date, { confirm: list.map((item) => item.code) });
  }

  function openReduce() {
    setReason('');
    setReasonError(undefined);
    setReduceOpen(true);
  }

  function saveReduce() {
    const note = reason.trim();
    if (note.length < MIN_REASON) return;
    const body: EpCls02Request = { action: 'reduce', note };
    void save(
      'reduce',
      () =>
        sendWithActionKey(keys.current, 'reduce', body, (key) =>
          api.epCls02(studentId, body, { idempotencyKey: key }),
        ),
      (answer) => {
        setReduceOpen(false);
        setCourseDone(answer.completed_course);
        showTick('down');
        setClassesCache(answer.progress, answer.entry);
        toast.success(`Reduced to ${answer.progress.completed_classes} of ${answer.progress.total_classes}`);
      },
      (err) => onSaveFailure(err, { fields: (f) => setReasonError(f.note) }),
    );
  }

  function openExtra() {
    setCount(1);
    setExtraOpen(true);
  }

  function saveExtra() {
    const n = count;
    const body = { count: n };
    void save(
      'extra',
      () =>
        sendWithActionKey(keys.current, 'extra', body, (key) =>
          api.epCls03(studentId, body, { idempotencyKey: key }),
        ),
      (answer) => {
        setExtraOpen(false);
        setCourseDone(false);
        setClassesCache(answer.progress);
        toast.success(`${n} extra class${n === 1 ? '' : 'es'} added`);
        refreshAll();
      },
      (err) => onSaveFailure(err, { kind: 'extra' }),
    );
  }

  // A sheet with changed fields asks before it closes (docs/10 section 9). A busy sheet does not close.
  function closeUnlessDirty(dirty: boolean, close: () => void) {
    if (inFlight.current) return;
    if (!dirty) {
      close();
      return;
    }
    Alert.alert('Discard changes?', undefined, [
      { text: 'Go back', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: close },
    ]);
  }

  const completed = progress.completed_classes;
  const total = progress.total_classes;
  const hoursDone = completed * progress.hours_per_class;
  const courseCompleted = progress.class_status === 'completed';
  const balance = full ? full.money.balance_paise : (student as StudentLite).balance_paise;
  const feePerClass = full
    ? (settingsQuery.data?.licence_classes?.find((c) => c.code === full.licence_class)
        ?.extra_class_fee_paise ?? null)
    : (student as StudentLite).extra_class_fee_paise;
  const saveDisabled = disabled || busy !== null;
  const reasonTrimmed = reason.trim();
  const extraText = extraLine(count, feePerClass, balance, total);
  const canAddExtra = !isInstructor || Boolean(instructor?.add_extra_classes);

  return (
    <Card style={styles.card}>
      <Text style={styles.title} maxFontSizeMultiplier={1.3} accessibilityRole="header">
        Classes
      </Text>
      <View style={ring === 'lg' ? styles.ringBig : styles.ringSmall}>
        <ClassTick completed={completed} total={total} size={ring} direction={tick.direction} tickKey={tick.key} />
        <View style={ring === 'lg' ? styles.figuresBig : styles.figuresSmall}>
          {ring === 'md' ? (
            <Text style={styles.count} maxFontSizeMultiplier={1.3}>
              {completed} of {total}
            </Text>
          ) : null}
          <Text style={[styles.hours, ring === 'lg' && styles.centre]} maxFontSizeMultiplier={1.3}>
            {hoursDone} h done · {classesLeftText(total - completed)}
          </Text>
          <Text style={[styles.progressLabel, ring === 'lg' && styles.centre]} maxFontSizeMultiplier={1.3}>
            {PROGRESS_LABEL[progress.class_status]}
          </Text>
        </View>
        <CourseComplete visible={courseDone} />
      </View>

      {isInstructor ? (
        <View style={styles.chipRow}>
          <Chip label="Today" selected={classDate === today} onPress={() => setClassDate(today)} />
          <Chip label="Yesterday" selected={classDate === yesterday} onPress={() => setClassDate(yesterday)} />
        </View>
      ) : (
        <DateField
          label="Class date"
          value={classDate}
          onChange={setClassDate}
          minimumDate={full?.enrol_date}
          maximumDate={today}
        />
      )}

      {courseCompleted && canAddExtra ? (
        <Button
          label="Add extra classes"
          variant="primary"
          size="xl"
          fullWidth
          disabled={saveDisabled}
          onPress={openExtra}
        />
      ) : (
        <Button
          label="+1 class"
          variant="primary"
          size="xl"
          fullWidth
          loading={busy === 'complete'}
          disabled={saveDisabled || courseCompleted}
          onPress={() => sendComplete(classDate, {})}
        />
      )}
      <View style={styles.smallRow}>
        <Button
          label="-1"
          accessibilityLabel="Reduce by 1"
          variant="secondary"
          size="sm"
          style={styles.minus}
          disabled={saveDisabled || completed <= 0}
          onPress={openReduce}
        />
        {!courseCompleted && canAddExtra ? (
          <Button
            label="Add extra classes"
            variant="ghost"
            size="sm"
            disabled={saveDisabled}
            onPress={openExtra}
          />
        ) : null}
      </View>

      <Sheet
        visible={pendingConfirm !== null}
        onClose={() => setPendingConfirm(null)}
        title="Please confirm"
        footer={
          <>
            <Button
              label="Continue anyway"
              fullWidth
              disabled={saveDisabled}
              loading={busy === 'complete'}
              onPress={continueAnyway}
            />
            <Button label="Go back" variant="secondary" fullWidth onPress={() => setPendingConfirm(null)} />
          </>
        }
      >
        {pendingConfirm?.items.map((item) => (
          <Text key={item.code} style={styles.sheetText} maxFontSizeMultiplier={1.3}>
            {item.code === 'SAME_DAY_CLASS' ? SAME_DAY_TEXT : item.message}
          </Text>
        ))}
      </Sheet>

      <Sheet
        visible={reduceOpen}
        onClose={() => closeUnlessDirty(reasonTrimmed !== '', () => setReduceOpen(false))}
        title="Reduce by 1"
        footer={
          <Button
            label="Reduce"
            fullWidth
            disabled={saveDisabled || reasonTrimmed.length < MIN_REASON}
            loading={busy === 'reduce'}
            onPress={saveReduce}
          />
        }
      >
        <Text style={styles.sheetText} maxFontSizeMultiplier={1.3}>
          {`Reduce one class for ${student.name}. Now ${completed} of ${total}, after ${completed - 1} of ${total}.`}
        </Text>
        <Field
          label="Reason"
          required
          value={reason}
          onChangeText={setReason}
          multiline
          numberOfLines={3}
          maxLength={MAX_REASON}
          error={
            reasonError ??
            (reasonTrimmed !== '' && reasonTrimmed.length < MIN_REASON ? REASON_SHORT : undefined)
          }
        />
      </Sheet>

      <Sheet
        visible={extraOpen}
        onClose={() => closeUnlessDirty(count !== 1, () => setExtraOpen(false))}
        title={`Extra classes for ${student.name}`}
        footer={
          <Button
            label="Add classes"
            fullWidth
            disabled={saveDisabled || extraText === null}
            loading={busy === 'extra'}
            onPress={saveExtra}
          />
        }
      >
        <Text style={styles.fieldLabel} maxFontSizeMultiplier={1.3}>
          Number of classes
        </Text>
        <View style={styles.stepper}>
          <Button
            label="−"
            variant="secondary"
            size="md"
            style={styles.stepButton}
            accessibilityLabel="One fewer class"
            disabled={count <= 1}
            onPress={() => setCount((c) => c - 1)}
          />
          <Text style={styles.stepValue} maxFontSizeMultiplier={1.3}>
            {count}
          </Text>
          <Button
            label="+"
            variant="secondary"
            size="md"
            style={styles.stepButton}
            accessibilityLabel="One more class"
            disabled={count >= MAX_EXTRA}
            onPress={() => setCount((c) => c + 1)}
          />
        </View>
        {extraText ? (
          <Text style={styles.sheetText} maxFontSizeMultiplier={1.3}>
            {extraText}
          </Text>
        ) : null}
      </Sheet>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: space[3],
  },
  title: {
    fontFamily: fontFamily.sansBold,
    fontSize: typeScale.cardTitle.sizePhone,
    fontWeight: '700',
    color: colors.text,
  },
  ringBig: {
    alignItems: 'center',
    gap: space[2],
  },
  ringSmall: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[4],
  },
  figuresBig: {
    alignItems: 'center',
    gap: space[1],
  },
  figuresSmall: {
    flex: 1,
    gap: 2,
  },
  count: {
    fontFamily: fontFamily.display,
    fontSize: typeScale.sectionTitle.sizePhone,
    fontWeight: '700',
    color: colors.text,
  },
  hours: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.body.sizePhone,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  progressLabel: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.label.sizePhone,
    color: colors.textSecondary,
  },
  centre: {
    textAlign: 'center',
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[2],
    justifyContent: 'center',
  },
  chip: {
    minHeight: 44,
    minWidth: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    paddingHorizontal: space[4],
  },
  chipSelected: {
    backgroundColor: colors.black,
    borderColor: colors.black,
  },
  chipText: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.body.sizePhone,
    fontWeight: '600',
    color: colors.text,
  },
  chipTextSelected: {
    color: colors.white,
  },
  smallRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: space[2],
  },
  minus: {
    minWidth: 64,
  },
  fieldLabel: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.label.sizePhone,
    fontWeight: '600',
    color: colors.text,
  },
  sheetText: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.body.sizePhone,
    color: colors.textSecondary,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[4],
  },
  stepButton: {
    minWidth: 56,
  },
  stepValue: {
    minWidth: 64,
    fontFamily: fontFamily.display,
    fontSize: typeScale.kpi.sizePhone,
    fontWeight: '700',
    color: colors.text,
    textAlign: 'center',
  },
});
