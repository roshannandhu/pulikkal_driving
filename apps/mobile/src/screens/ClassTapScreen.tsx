import {
  ApiError,
  addDays,
  categoryHasLicence,
  cleanIndianPhone,
  extraClassesSummary,
  formatDate,
  formatINR,
  officeWillChooseLine,
  officeWillPlaceLine,
  stageOutcome,
  todayIST,
  toPaise,
  type ClassEntry,
  type ClassProgress,
  type ConfirmItem,
  type EpCls01Response,
  type EpCls02Request,
  type PassOutcome,
  type Student,
  type StudentLite,
} from '@pulikkal/shared';
import { colors, radius, space, typeScale } from '@pulikkal/shared/tokens';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, FlatList, Image, Linking, StyleSheet, Text, View } from 'react-native';
import { api, handleMobileApiError, refreshInstructorPermissions } from '../api';
import { sendWithActionKey, type ActionKeyMap } from '../lib/action-key';
import { useIsOffline } from '../lib/online';
import { buildProgressBody, progressBlockText, type ProgressErrors, type Stage } from '../lib/progress';
import { ClassTick } from '../motion/ClassTick';
import { CourseComplete } from '../motion/CourseComplete';
import { hapticError, hapticSuccess } from '../motion/haptics';
import { PressScale } from '../motion/PressScale';
import { getCurrentBranchSlug, useSession } from '../session';
import { ActionIconButton } from '../ui/ActionIcons';
import { Banner } from '../ui/Banner';
import { Button } from '../ui/Button';
import { DateField } from '../ui/DateField';
import { EmptyState } from '../ui/EmptyState';
import { Field } from '../ui/Field';
import { fontFamily } from '../ui/fonts';
import { Sheet } from '../ui/Sheet';
import { Skeleton } from '../ui/Skeleton';
import { toast } from '../ui/Toast';
import { PassedGroupField } from './PassedGroupField';

type Viewer = 'instructor' | 'staff';
type SaveKind = 'complete' | 'reduce' | 'collect' | 'extra' | 'progress';
type Direction = 'up' | 'down' | null;

// Progress labels of BR-CLS-09 (docs/04). The API sends the status; the app only names it.
export const PROGRESS_LABEL: Record<ClassProgress['class_status'], string> = {
  not_started: 'Not started',
  in_progress: 'In progress',
  almost: 'Almost completed',
  completed: 'Completed',
};

// Texts from docs/10 (MOB-CLASS-TAP) and docs/09 (SCR-MY-STUDENTS).
const NOT_ASSIGNED = 'This student is no longer assigned to you';
const NOT_ALLOWED = 'You are not allowed to do this. Ask the office.';
const TEST_BEFORE_30_TEXT =
  "The test is less than 30 days after the learner's test, or no pass date is recorded. Save anyway?";
// docs/07 section 8 stage labels, in the order of the stage diagram in docs/04.
const STAGE_CHOICES: { value: Stage; label: string }[] = [
  { value: 'enrolled', label: 'Enrolled' },
  { value: 'learners_applied', label: "Learner's applied" },
  { value: 'learners_passed', label: "Learner's passed" },
  { value: 'test_scheduled', label: 'Test scheduled' },
  { value: 'test_failed', label: 'Test failed' },
  { value: 'test_passed', label: 'Test passed' },
  { value: 'licence_issued', label: 'Licence issued' },
];
const ARCHIVED_NOTE = 'This student is archived. Ask the office.';
const SAME_DAY_TEXT = 'A class is already marked for this date. Add another?';
const REASON_SHORT = 'Give a reason of at least 5 characters.';
const MIN_REASON = 5;
const MAX_REASON = 200;
const MAX_EXTRA = 20;

function isFull(student: Student | StudentLite): student is Student {
  return 'money' in student;
}

function classesLeftText(left: number): string {
  return left === 1 ? '1 class left' : `${left} classes left`;
}

// Texts of docs/09 (SCR-MY-STUDENTS drawer). An opening row uses the glossary term of docs/00.
function historyKind(entry: ClassEntry): string {
  if (entry.kind === 'class') return `Class ${entry.count_after} completed`;
  if (entry.kind === 'reduce') return 'Reduced by 1';
  if (entry.kind === 'correction') return `Correction ${entry.delta > 0 ? '+' : ''}${entry.delta}`;
  return 'Opening figure';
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

// The branch QR picture (EP-SET-03) comes back as a Blob; the Image component needs a data URI.
export function blobToDataUri(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Could not read the picture.'));
    };
    reader.readAsDataURL(blob);
  });
}

function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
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

export function HistoryRow({ entry, total }: { entry: ClassEntry; total: number }) {
  const who = entry.instructor?.name ?? entry.created_by_name;
  return (
    <View style={styles.historyRow}>
      <View style={styles.historyText}>
        <Text style={styles.historyKind} maxFontSizeMultiplier={1.3}>
          {historyKind(entry)}
        </Text>
        <Text style={styles.historyMeta} maxFontSizeMultiplier={1.3}>
          {formatDate(entry.class_date)} · {who}
        </Text>
        {entry.note ? (
          <Text style={styles.historyNote} maxFontSizeMultiplier={1.3}>
            {entry.note}
          </Text>
        ) : null}
      </View>
      <Text style={styles.historyCount} maxFontSizeMultiplier={1.3}>
        {entry.count_after} / {total}
      </Text>
    </View>
  );
}

// One class counter for one student (docs/10 MOB-CLASS-TAP). Used by the instructor and the staff routes.
export function ClassTapScreen({ studentId, viewer }: { studentId: number; viewer: Viewer }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const branchSlug = getCurrentBranchSlug() ?? '';
  const offline = useIsOffline();
  const isInstructor = viewer === 'instructor';
  // BR-STU-18, D-093: a control whose switch is off is not drawn. Staff and the owner have no switches.
  const { instructor } = useSession();
  const today = todayIST();
  const yesterday = addDays(today, -1);

  const studentKey = ['b', branchSlug, 'student', studentId] as const;
  const classesKey = [...studentKey, 'classes'] as const;
  const listKey = ['b', branchSlug, 'instructor-dashboard'] as const;

  const studentQuery = useQuery({
    queryKey: studentKey,
    queryFn: () => api.epStu03(studentId),
    enabled: Boolean(branchSlug),
  });
  const classesQuery = useQuery({
    queryKey: classesKey,
    queryFn: () => api.epCls01(studentId),
    enabled: Boolean(branchSlug),
  });
  const settingsQuery = useQuery({
    queryKey: ['b', branchSlug, 'settings'],
    queryFn: () => api.epSet01(),
    enabled: Boolean(branchSlug),
  });

  const student = studentQuery.data?.student;
  const progress = classesQuery.data?.progress;
  const items = classesQuery.data?.items ?? [];
  const fileKey = settingsQuery.data?.payment_qr?.file_key ?? null;
  const failure = studentQuery.error ?? classesQuery.error;

  const [classDate, setClassDate] = useState(today);
  const [tick, setTick] = useState<{ key: number; direction: Direction }>({ key: 0, direction: null });
  const [courseDone, setCourseDone] = useState(false);
  const [archivedNow, setArchivedNow] = useState(false);
  const [busy, setBusy] = useState<SaveKind | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<{ classDate: string; items: ConfirmItem[] } | null>(
    null,
  );
  const [reduceOpen, setReduceOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string>();
  const [collectOpen, setCollectOpen] = useState(false);
  const [amountText, setAmountText] = useState('');
  const [method, setMethod] = useState<'cash' | 'upi'>('cash');
  const [reference, setReference] = useState('');
  const [amountError, setAmountError] = useState<string>();
  const [referenceError, setReferenceError] = useState<string>();
  const [extraOpen, setExtraOpen] = useState(false);
  const [count, setCount] = useState(1);
  const [progressOpen, setProgressOpen] = useState(false);
  const [stageValue, setStageValue] = useState<Stage>('enrolled');
  const [passedOn, setPassedOn] = useState(today);
  const [testDate, setTestDate] = useState('');
  const [licenceNo, setLicenceNo] = useState('');
  const [issuedOn, setIssuedOn] = useState(today);
  const [progressErrors, setProgressErrors] = useState<ProgressErrors>({});
  const [progressConfirm, setProgressConfirm] = useState<ConfirmItem[] | null>(null);
  // What became of the group, read in the sheet after a pass is saved (D-103).
  const [progressResult, setProgressResult] = useState<PassOutcome | null>(null);
  // A refusal that leaves the sheet open with a warning banner (APP_NO_REQUIRED, D-105).
  const [progressBlock, setProgressBlock] = useState<string | null>(null);

  // BR-GRP-12, D-103: setting "Learner's passed" for a student with no pass date records the pass now, so
  // the student is placed in a group now. The instructor is shown that group and cannot change it.
  const recordsPass = stageValue === 'learners_passed' && student?.learners_passed_on === null;
  const passDateOk = Boolean(passedOn) && passedOn <= today;
  const passGender = student?.gender ?? null;
  const showPassGroup = recordsPass && passDateOk && passGender !== null;
  const passedGroupsQuery = useQuery({
    queryKey: ['b', branchSlug, 'groups', 'passed', passedOn],
    queryFn: () => api.epStu20({ passed_on: passedOn }),
    enabled: Boolean(branchSlug) && isInstructor && progressOpen && progressResult === null && showPassGroup,
  });
  const passChoice = passGender ? passedGroupsQuery.data?.[passGender] : undefined;

  const inFlight = useRef(false);
  const keys = useRef<ActionKeyMap>(new Map());
  const left = useRef(false);

  const qrQuery = useQuery({
    queryKey: ['b', branchSlug, 'payment-qr', fileKey],
    queryFn: async () => blobToDataUri(await api.epSet03()),
    enabled: isInstructor && fileKey !== null && collectOpen && method === 'upi',
  });

  const goBackOnce = useCallback(() => {
    if (left.current) return;
    left.current = true;
    router.back();
  }, [router]);

  // A student no longer assigned to this instructor: back to the list with the text of docs/10.
  useEffect(() => {
    if (failure instanceof ApiError && failure.code === 'FORBIDDEN') {
      toast.error(NOT_ASSIGNED);
      goBackOnce();
    }
  }, [failure, goBackOnce]);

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
    // docs/10 MOB-CLASS-TAP: FORBIDDEN on Collect, Add extra class or Update progress means the switch was
    // turned off: say so, read EP-AUTH-04 again, and the control disappears (D-093).
    if (
      err instanceof ApiError &&
      err.code === 'FORBIDDEN' &&
      (handlers.kind === 'collect' || handlers.kind === 'extra' || handlers.kind === 'progress')
    ) {
      setCollectOpen(false);
      setExtraOpen(false);
      setProgressOpen(false);
      toast.error(NOT_ALLOWED);
      void refreshInstructorPermissions();
      return;
    }
    handleMobileApiError(err, {
      ruleMessages: { FORBIDDEN: NOT_ASSIGNED },
      onFieldErrors: handlers.fields,
      onConfirmRequired: handlers.confirm,
      onForbidden: goBackOnce,
      onRuleError: (message, code) => {
        if (code === 'STUDENT_ARCHIVED') {
          setArchivedNow(true);
          return;
        }
        if (code === 'CLASS_COUNT_OUT_OF_RANGE' || code === 'AMOUNT_EXCEEDS_BALANCE') refreshAll();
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

  function pickDate(date: string) {
    setClassDate(date);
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

  function openCollect() {
    setAmountText('');
    setMethod('cash');
    setReference('');
    setAmountError(undefined);
    setReferenceError(undefined);
    setCollectOpen(true);
  }

  function saveCollect() {
    const amount = toPaise(amountText);
    if (!amount) return;
    const ref = reference.trim();
    const body = {
      amount_paise: amount,
      method,
      ...(method === 'upi' && ref !== '' ? { reference: ref } : {}),
    };
    void save(
      'collect',
      () =>
        sendWithActionKey(keys.current, 'collect', body, (key) =>
          api.epPay09(studentId, body, { idempotencyKey: key }),
        ),
      (answer) => {
        setCollectOpen(false);
        hapticSuccess();
        toast.success(`${formatINR(answer.amount_paise)} received · receipt ${answer.receipt_no}`);
        refreshAll();
      },
      (err) =>
        onSaveFailure(err, {
          kind: 'collect',
          fields: (f) => {
            setAmountError(f.amount_paise);
            setReferenceError(f.reference);
          },
        }),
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

  // EP-STU-18, Idem (BR-STU-17, D-092): the instructor sets the stage of an own student. A student who is
  // past (the licence is issued) leaves the list, so the screen goes back.
  function openProgress() {
    setStageValue(student?.stage ?? 'enrolled');
    setPassedOn(today);
    setTestDate(student?.test_date ?? '');
    setLicenceNo('');
    setIssuedOn(today);
    setProgressErrors({});
    setProgressConfirm(null);
    setProgressResult(null);
    setProgressBlock(null);
    setProgressOpen(true);
  }

  function saveProgress(confirm?: string[]) {
    const built = buildProgressBody(
      { stage: stageValue, passedOn, testDate, licenceNo, licenceIssuedOn: issuedOn },
      today,
      confirm,
    );
    if ('errors' in built) {
      setProgressErrors(built.errors);
      return;
    }
    setProgressErrors({});
    setProgressBlock(null);
    const body = built.body;
    void save(
      'progress',
      () =>
        sendWithActionKey(keys.current, 'progress', body, (key) =>
          api.epStu18(studentId, body, { idempotencyKey: key }),
        ),
      (answer) => {
        setProgressConfirm(null);
        hapticSuccess();
        refreshAll();
        // After a pass the sheet stays open to say what became of the group: a toast would be gone
        // before it is read, and would cover the sentence (D-103). The sheet's title confirms the save.
        const outcome = stageOutcome(answer, student?.name ?? '');
        if (outcome) {
          setProgressResult(outcome);
          setProgressOpen(true);
        } else {
          toast.success('Progress saved');
          setProgressOpen(false);
        }
        if (answer.past) goBackOnce();
      },
      (err) => {
        setProgressConfirm(null);
        // docs/10 MOB-CLASS-TAP: no application number, so nothing is saved and the sheet stays open
        // with the banner; an instructor cannot type the number (BR-STU-17, D-105).
        const block = err instanceof ApiError ? progressBlockText(err.code) : null;
        if (block) {
          hapticError();
          setProgressBlock(block);
          setProgressOpen(true);
          return;
        }
        onSaveFailure(err, {
          kind: 'progress',
          confirm: (list) => {
            setProgressOpen(false);
            setProgressConfirm(list);
          },
          fields: (f) =>
            setProgressErrors({
              passedOn: f.passed_on,
              licenceNo: f.licence_no,
              licenceIssuedOn: f.licence_issued_on,
            }),
        });
      },
    );
  }

  function goBackToProgress() {
    setProgressConfirm(null);
    setProgressOpen(true);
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

  const stackTitle = <Stack.Screen options={{ headerTitle: 'Student' }} />;

  if (!student || !progress) {
    if (failure) {
      const message = failure instanceof ApiError ? failure.message : 'No internet connection';
      return (
        <View style={styles.screen}>
          {stackTitle}
          <EmptyState
            message={message}
            actionLabel="Retry"
            onAction={() => {
              void studentQuery.refetch();
              void classesQuery.refetch();
            }}
          />
        </View>
      );
    }
    return (
      <View style={styles.loading}>
        {stackTitle}
        <Skeleton height={28} />
        <Skeleton width={200} height={200} circle />
        <Skeleton height={64} />
        <Skeleton height={48} />
      </View>
    );
  }

  const full = isFull(student) ? student : null;
  const completed = progress.completed_classes;
  const total = progress.total_classes;
  const classesLeft = total - completed;
  const hoursDone = completed * progress.hours_per_class;
  const courseCompleted = progress.class_status === 'completed';
  const balance = isFull(student) ? student.money.balance_paise : student.balance_paise;
  const feePerClass = isFull(student)
    ? (settingsQuery.data?.licence_classes?.find((c) => c.code === student.licence_class)
        ?.extra_class_fee_paise ?? null)
    : student.extra_class_fee_paise;
  const archived = archivedNow || full?.status === 'archived';
  const saving = busy !== null;
  const saveDisabled = offline || archived || saving;
  const digits = cleanIndianPhone(student.whatsapp);
  const amountPaise = toPaise(amountText);
  const reasonTrimmed = reason.trim();
  const extraText = extraLine(count, feePerClass, balance, total);
  const canCollect = isInstructor && balance > 0 && Boolean(instructor?.collect_fees);
  const canAddExtra = !isInstructor || Boolean(instructor?.add_extra_classes);
  const canUpdateProgress = isInstructor && categoryHasLicence(student.category);
  const progressDirty = stageValue !== student.stage || licenceNo.trim() !== '' || testDate !== (student.test_date ?? '');

  return (
    <View style={styles.screen}>
      {stackTitle}
      <FlatList
        data={items}
        keyExtractor={(entry) => String(entry.id)}
        contentContainerStyle={styles.content}
        renderItem={({ item }) => <HistoryRow entry={item} total={total} />}
        ListHeaderComponent={
          <View style={styles.headerStack}>
            <View style={styles.header}>
              <Text style={styles.name} maxFontSizeMultiplier={1.3}>
                {student.name}
              </Text>
              <Text style={styles.meta} maxFontSizeMultiplier={1.3}>
                {student.code} · {student.licence_class}
              </Text>
              <View style={styles.contactRow}>
                <ActionIconButton
                  name="call"
                  label="Call student"
                  onPress={() => void Linking.openURL(`tel:+91${digits}`).catch(() => undefined)}
                />
                <ActionIconButton
                  name="whatsapp"
                  label="Message on WhatsApp"
                  onPress={() =>
                    void Linking.openURL(`https://wa.me/91${digits}`).catch(() => undefined)
                  }
                />
              </View>
            </View>

            {archived ? <Banner message={ARCHIVED_NOTE} tone="neutral" /> : null}

            <View style={styles.ringWrap}>
              <ClassTick
                completed={completed}
                total={total}
                size="lg"
                direction={tick.direction}
                tickKey={tick.key}
              />
              <Text style={styles.hours} maxFontSizeMultiplier={1.3}>
                {hoursDone} h done · {classesLeftText(classesLeft)}
              </Text>
              <Text style={styles.progressLabel} maxFontSizeMultiplier={1.3}>
                {PROGRESS_LABEL[progress.class_status]}
              </Text>
              <CourseComplete visible={courseDone} />
            </View>

            {isInstructor ? (
              <View style={styles.chipRow}>
                <Chip label="Today" selected={classDate === today} onPress={() => pickDate(today)} />
                <Chip label="Yesterday" selected={classDate === yesterday} onPress={() => pickDate(yesterday)} />
              </View>
            ) : (
              <DateField
                label="Class date"
                value={classDate}
                onChange={pickDate}
                minimumDate={full?.enrol_date}
                maximumDate={today}
              />
            )}

            <View style={styles.actions}>
              {courseCompleted && canAddExtra ? (
                <Button
                  label="Add extra class"
                  variant="primary"
                  size="xl"
                  fullWidth
                  disabled={saveDisabled}
                  onPress={openExtra}
                />
              ) : (
                <Button
                  label="+1 class done"
                  variant="primary"
                  size="xl"
                  fullWidth
                  loading={busy === 'complete'}
                  disabled={saveDisabled || courseCompleted}
                  onPress={() => sendComplete(classDate, {})}
                />
              )}
              <Button
                label="Reduce by 1"
                variant="secondary"
                size="md"
                fullWidth
                disabled={saveDisabled || completed <= 0}
                onPress={openReduce}
              />
              {balance > 0 ? (
                <Text style={styles.balance} maxFontSizeMultiplier={1.3}>
                  Balance {formatINR(balance)}
                </Text>
              ) : null}
              {canCollect ? (
                <Button
                  label="Collect"
                  variant="secondary"
                  size="md"
                  fullWidth
                  disabled={saveDisabled}
                  onPress={openCollect}
                />
              ) : null}
              {!courseCompleted && canAddExtra ? (
                <Button
                  label="Add extra class"
                  variant="secondary"
                  size="md"
                  fullWidth
                  disabled={saveDisabled}
                  onPress={openExtra}
                />
              ) : null}
              {canUpdateProgress ? (
                <Button
                  label="Update progress"
                  variant="secondary"
                  size="md"
                  fullWidth
                  disabled={saveDisabled}
                  onPress={openProgress}
                />
              ) : null}
            </View>
          </View>
        }
      />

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
            label="Confirm"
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
        visible={collectOpen}
        onClose={() =>
          closeUnlessDirty(amountText.trim() !== '' || reference.trim() !== '', () => setCollectOpen(false))
        }
        title={`Collect from ${student.name}`}
        footer={
          <Button
            label={amountPaise ? `Save ${formatINR(amountPaise)}` : 'Save'}
            style={styles.saveButton}
            fullWidth
            disabled={saveDisabled || !amountPaise}
            loading={busy === 'collect'}
            onPress={saveCollect}
          />
        }
      >
        <Text style={styles.balance} maxFontSizeMultiplier={1.3}>
          Balance {formatINR(balance)}
        </Text>
        <Field
          label="Amount"
          required
          value={amountText}
          onChangeText={setAmountText}
          keyboardType="decimal-pad"
          prefix="₹"
          error={amountError}
        />
        <Button
          label="Full balance"
          variant="secondary"
          size="sm"
          onPress={() => setAmountText(formatINR(balance, { showSymbol: false }))}
        />
        <Text style={styles.fieldLabel} maxFontSizeMultiplier={1.3}>
          Method
        </Text>
        <View style={styles.chipRow}>
          <Chip label="Cash" selected={method === 'cash'} onPress={() => setMethod('cash')} />
          <Chip label="UPI" selected={method === 'upi'} onPress={() => setMethod('upi')} />
        </View>
        {method === 'upi' && qrQuery.data ? (
          <View style={styles.qr}>
            <Image
              source={{ uri: qrQuery.data }}
              style={styles.qrImage}
              resizeMode="contain"
              accessibilityLabel="UPI QR code"
            />
            <Text style={styles.sheetText} maxFontSizeMultiplier={1.3}>
              Scan to pay
            </Text>
          </View>
        ) : null}
        {method === 'upi' ? (
          <Field
            label="UPI reference"
            value={reference}
            onChangeText={setReference}
            maxLength={60}
            error={referenceError}
          />
        ) : null}
      </Sheet>

      <Sheet
        visible={progressOpen && progressResult !== null}
        onClose={() => setProgressOpen(false)}
        title={`Progress saved for ${student.name}`}
        footer={<Button label="Done" fullWidth onPress={() => setProgressOpen(false)} />}
      >
        {progressResult?.warn ? (
          <Banner tone="warning" message={progressResult.text} />
        ) : (
          <Text style={styles.sheetText} maxFontSizeMultiplier={1.3}>
            {progressResult?.text ?? ''}
          </Text>
        )}
      </Sheet>

      <Sheet
        visible={progressOpen && progressResult === null}
        onClose={() => closeUnlessDirty(progressDirty, () => setProgressOpen(false))}
        title={`Progress of ${student.name}`}
        footer={
          <Button
            label="Save"
            fullWidth
            // The group is shown first, so the pass is not saved while it is still being found.
            disabled={saveDisabled || (showPassGroup && passedGroupsQuery.isLoading)}
            loading={busy === 'progress'}
            onPress={() => saveProgress()}
          />
        }
      >
        {progressBlock ? <Banner tone="warning" message={progressBlock} /> : null}
        <View style={styles.chipRow} accessibilityRole="radiogroup">
          {STAGE_CHOICES.map((choice) => (
            <Chip
              key={choice.value}
              label={choice.label}
              selected={stageValue === choice.value}
              onPress={() => setStageValue(choice.value)}
            />
          ))}
        </View>
        {stageValue === 'learners_passed' ? (
          <DateField
            label="Date passed"
            required
            value={passedOn}
            onChange={setPassedOn}
            maximumDate={today}
            error={progressErrors.passedOn}
          />
        ) : null}
        {recordsPass && passDateOk && passGender === null ? (
          <Text style={styles.sheetText} maxFontSizeMultiplier={1.3}>
            {officeWillChooseLine(student.name)}
          </Text>
        ) : null}
        {showPassGroup ? (
          <PassedGroupField
            label="WhatsApp group"
            choice={passChoice}
            loadFailed={passedGroupsQuery.isError}
            value={passChoice?.suggested_id ?? null}
            noGroupText={officeWillPlaceLine(student.name)}
          />
        ) : null}
        {stageValue === 'test_scheduled' ? (
          <DateField label="Test date" value={testDate} onChange={setTestDate} />
        ) : null}
        {stageValue === 'licence_issued' ? (
          <>
            <Field
              label="Licence number"
              value={licenceNo}
              onChangeText={(text) => {
                setLicenceNo(text);
                setProgressErrors((current) => ({ ...current, licenceNo: undefined }));
              }}
              error={progressErrors.licenceNo}
              maxLength={30}
              autoCapitalize="characters"
            />
            <DateField
              label="Licence issued on"
              required
              value={issuedOn}
              onChange={setIssuedOn}
              maximumDate={today}
              error={progressErrors.licenceIssuedOn}
            />
            <Text style={styles.sheetText} maxFontSizeMultiplier={1.3}>
              {`${student.name} will leave your list.`}
            </Text>
          </>
        ) : null}
      </Sheet>

      <Sheet
        visible={progressConfirm !== null}
        onClose={goBackToProgress}
        title="Please confirm"
        footer={
          <>
            <Button
              label="Continue anyway"
              fullWidth
              disabled={saveDisabled}
              loading={busy === 'progress'}
              onPress={() => saveProgress(progressConfirm?.map((item) => item.code))}
            />
            <Button label="Go back" variant="secondary" fullWidth onPress={goBackToProgress} />
          </>
        }
      >
        {progressConfirm?.map((item) => (
          <Text key={item.code} style={styles.sheetText} maxFontSizeMultiplier={1.3}>
            {item.code === 'TEST_BEFORE_30_DAYS' ? TEST_BEFORE_30_TEXT : item.message}
          </Text>
        ))}
      </Sheet>

      <Sheet
        visible={extraOpen}
        onClose={() => closeUnlessDirty(count !== 1, () => setExtraOpen(false))}
        title={`Extra classes for ${student.name}`}
        footer={
          <Button
            label="Confirm"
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
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  loading: {
    flex: 1,
    backgroundColor: colors.bg,
    padding: space[4],
    gap: space[3],
    alignItems: 'center',
  },
  content: {
    padding: space[4],
    gap: space[3],
    paddingBottom: space[10],
  },
  headerStack: {
    gap: space[3],
  },
  header: {
    gap: space[1],
  },
  name: {
    fontFamily: fontFamily.display,
    fontSize: typeScale.pageTitle.sizePhone,
    fontWeight: '700',
    color: colors.text,
  },
  meta: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.label.sizePhone,
    color: colors.textSecondary,
  },
  contactRow: {
    flexDirection: 'row',
    gap: space[2],
    marginTop: space[1],
  },
  ringWrap: {
    alignItems: 'center',
    gap: space[2],
    paddingVertical: space[2],
  },
  hours: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.body.sizePhone,
    fontWeight: '600',
    color: colors.textSecondary,
    textAlign: 'center',
  },
  progressLabel: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.label.sizePhone,
    color: colors.textSecondary,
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
  actions: {
    gap: space[2],
  },
  balance: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.body.sizePhone,
    fontWeight: '600',
    color: colors.red,
    textAlign: 'center',
  },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    padding: space[3],
  },
  historyText: {
    flex: 1,
    gap: 2,
  },
  historyKind: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.cardTitle.sizePhone,
    fontWeight: '600',
    color: colors.text,
  },
  historyMeta: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.label.sizePhone,
    color: colors.textMuted,
  },
  historyNote: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.body.sizePhone,
    color: colors.textSecondary,
  },
  historyCount: {
    fontFamily: fontFamily.display,
    fontSize: typeScale.sectionTitle.sizePhone,
    fontWeight: '700',
    color: colors.text,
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
  saveButton: {
    minHeight: 56,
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
  qr: {
    alignItems: 'center',
    gap: space[2],
  },
  qrImage: {
    width: 240,
    height: 240,
  },
});
