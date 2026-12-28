import {
  ApiError,
  STAGE_LABELS,
  canConfirmStudentDelete,
  studentDeleteText,
  categoryHasClasses,
  categoryHasLicence,
  cleanIndianPhone,
  feeAfterDiscount,
  feeBeforeDiscount,
  formatDate,
  formatINR,
  previousStage,
  studentCategoryLabel,
  toPaise,
  todayIST,
  type ConfirmItem,
  type LicenceStep,
  type Method,
  type Payment,
  type Student,
  type StudentDetailResponse,
  type StudentStaffResponse,
} from '@pulikkal/shared';
import { colors, radius, space, typeScale } from '@pulikkal/shared/tokens';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Alert, Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import { DELETE_FAILED_TEXT, studentIsGone } from '../../../../src/lib/student-delete';
import { nonApiErrorText } from '../../../../src/lib/error-text';
import { api, handleMobileApiError } from '../../../../src/api';
import { sendWithActionKey, type ActionKeyMap } from '../../../../src/lib/action-key';
import { useBackFallback, useGoBack } from '../../../../src/lib/back-navigation';
import {
  UNDONE_TEXT,
  backConfirmText,
  staffBackCalls,
  staffTapBody,
  stepSavedText,
  type StaffCall,
} from '../../../../src/lib/licence-step';
import { useIsOffline } from '../../../../src/lib/online';
import { APP_NO_FIRST_TEXT, buildPassedBody, skippedForAppNo } from '../../../../src/lib/passed';
import { reminderText } from '../../../../src/lib/reminder';
import {
  APP_NO_REQUIRED_TEXT,
  buildDiscountBody,
  buildStageBody,
  type DiscountErrors,
  type Stage,
  type StageErrors,
} from '../../../../src/lib/student-form';
import { CountUpText } from '../../../../src/motion/CountUpText';
import { hapticError } from '../../../../src/motion/haptics';
import { PressScale } from '../../../../src/motion/PressScale';
import { HistoryRow } from '../../../../src/screens/ClassTapScreen';
import { StudentActionCards, type MoreItem } from '../../../../src/screens/StudentActionCards';
import { getCurrentBranchSlug } from '../../../../src/session';
import { ActionIconButton } from '../../../../src/ui/ActionIcons';
import { Badge, type BadgeTone } from '../../../../src/ui/Badge';
import { Banner } from '../../../../src/ui/Banner';
import { Button } from '../../../../src/ui/Button';
import { Card } from '../../../../src/ui/Card';
import { DateField } from '../../../../src/ui/DateField';
import { EmptyState } from '../../../../src/ui/EmptyState';
import { Field } from '../../../../src/ui/Field';
import { fontFamily } from '../../../../src/ui/fonts';
import { Sheet } from '../../../../src/ui/Sheet';
import { Skeleton } from '../../../../src/ui/Skeleton';
import { toast } from '../../../../src/ui/Toast';

type Tab = 'payments' | 'classes';
type SaveKind =
  | 'remind'
  | 'passed'
  | 'learnersDate'
  | 'testDate'
  | 'discount'
  | 'stage'
  | 'step'
  | 'back'
  | 'archive'
  | 'restore'
  | 'delete';
type RemovalErrors = { reason?: string; code?: string; form?: string };

// Texts of docs/09 (SCR-STUDENT-PROFILE, SCR-DUES, SCR-STUDENTS) where docs/10 names none; docs/10 texts otherwise.
const TEST_BEFORE_30_TEXT =
  "The test is less than 30 days after the learner's test, or no pass date is recorded. Save anyway?";
const NO_PAYMENTS = 'No payments yet.';
const NO_CLASSES = 'No classes marked yet. Press +1 class after the first class.';
// Undo did not go through: another save was on its way, or the server skipped the student.
const NOT_UNDONE = 'Not undone. Try "Go back one step" in More.';
// Archive (D-120): the texts of the web's dialog (docs/09 SCR-STUDENT-PROFILE).
const ARCHIVE_TITLE = 'Archive this student?';
const ARCHIVE_TEXT = 'Archived students get no messages and cannot take payments or classes.';
const CODE_MISMATCH = 'The code does not match.';
const MIN_REASON = 5;
const MAX_REASON = 200;

const TABS: { key: Tab; label: string }[] = [
  { key: 'payments', label: 'Payments' },
  { key: 'classes', label: 'Classes' },
];

// BR-FEE-08 labels; the API sends the status, the app only names it (docs/07 section 8 tones).
const PAYMENT_STATUS: Record<Student['money']['payment_status'], { label: string; tone: BadgeTone }> = {
  no_fee: { label: 'No fee', tone: 'neutral' },
  paid: { label: 'Paid', tone: 'success' },
  partial: { label: 'Partially paid', tone: 'warning' },
  pending: { label: 'Pending', tone: 'danger' },
};

// docs/07 section 8: the type word beside the L-plate (D-090); the words come from `packages/shared`.
const CATEGORY_TONE: Record<Student['category'], BadgeTone> = {
  learning_licence: 'neutral',
  learning: 'neutral',
  licence_only: 'dark',
};
// The order of the stage diagram in docs/04; the names are the one copy of `packages/shared` (D-116).
const STAGE_PICK = Object.keys(STAGE_LABELS) as Stage[];

// docs/07 section 8: stage tones. "Test on 27 Dec" is the caption of the step bar (D-116).
const STAGE_TONE: Record<Student['stage'], BadgeTone> = {
  enrolled: 'neutral',
  learners_applied: 'info',
  learners_passed: 'info',
  test_scheduled: 'dark',
  test_failed: 'danger',
  test_passed: 'success',
  licence_issued: 'success',
};
// docs/10 MOB-PAYMENT-FORM methods.
const METHOD_LABEL: Record<Method, string> = { cash: 'Cash', upi: 'UPI', bank: 'Bank', other: 'Other' };

function fullStudent(data: StudentDetailResponse | undefined): Student | null {
  return data && 'money' in data.student ? data.student : null;
}

// BR-SAF-08 (docs/04).
function safetyText(safety: Student['safety']): string {
  if (safety.state === 'attended' && safety.date) return `Attended on ${formatDate(safety.date)}`;
  if (safety.state === 'invited' && safety.date) return `Invited for ${formatDate(safety.date)}`;
  return 'Not attended';
}

function errorText(error: unknown): string {
  return error instanceof ApiError ? error.message : nonApiErrorText(error);
}

// A sheet with changed fields asks before it closes (docs/10 section 9). A busy sheet does not close.
function closeSheet(dirty: boolean, close: () => void, busy: boolean) {
  if (busy) return;
  if (!dirty) {
    close();
    return;
  }
  Alert.alert('Discard changes?', undefined, [
    { text: 'Go back', style: 'cancel' },
    { text: 'Discard', style: 'destructive', onPress: close },
  ]);
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel} maxFontSizeMultiplier={1.3}>
        {label}
      </Text>
      <Text style={styles.rowValue} maxFontSizeMultiplier={1.3}>
        {value}
      </Text>
    </View>
  );
}

function PaymentRow({ payment, onPress }: { payment: Payment; onPress: () => void }) {
  const voided = payment.voided_at !== null;
  const kind = payment.kind === 'refund' ? 'Refund' : 'Payment';
  return (
    <PressScale accessibilityRole="button" onPress={onPress} style={styles.listRow}>
      <View style={styles.listText}>
        <Text style={styles.rowTitle} maxFontSizeMultiplier={1.3}>
          {payment.receipt_no} · {kind}
          {payment.opening ? ' · Opening' : ''}
        </Text>
        <Text style={styles.rowMeta} maxFontSizeMultiplier={1.3}>
          {formatDate(payment.paid_on)} · {METHOD_LABEL[payment.method]}
          {payment.reference ? ` · ${payment.reference}` : ''}
        </Text>
        {voided && payment.void_reason ? (
          <Text style={styles.rowMeta} maxFontSizeMultiplier={1.3}>
            {payment.void_reason}
          </Text>
        ) : null}
      </View>
      <Text style={[styles.rowAmount, voided && styles.struck]} maxFontSizeMultiplier={1.3}>
        {formatINR(payment.amount_paise)}
      </Text>
    </PressScale>
  );
}

function LoadError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return <EmptyState message={errorText(error)} actionLabel="Retry" onAction={onRetry} />;
}

// MOB-STUDENT-PROFILE for staff and Super Admin (docs/10 section 6).
export default function StaffStudentProfileScreen() {
  const { id, groupNote } = useLocalSearchParams<{ id: string; groupNote?: string }>();
  const studentId = Number(id);
  const router = useRouter();
  const goBack = useGoBack('/(staff)/(tabs)/students');
  useBackFallback('/(staff)/(tabs)/students');
  const queryClient = useQueryClient();
  const branchSlug = getCurrentBranchSlug() ?? '';
  const offline = useIsOffline();
  const today = todayIST();

  const [tab, setTab] = useState<Tab>('payments');
  const [busy, setBusy] = useState<SaveKind | null>(null);
  const [archivedNow, setArchivedNow] = useState(false);
  const [passedOpen, setPassedOpen] = useState(false);
  const [passedOn, setPassedOn] = useState(today);
  const [passedError, setPassedError] = useState<string>();
  // The group chosen by hand in the sheet; `undefined` follows the suggestion (BR-GRP-12).
  // What became of the group, read in the sheet after the pass is saved (D-103).
  // The student was skipped for the application number: nothing was saved, and the sheet says so (D-105).
  const [passedNoAppNo, setPassedNoAppNo] = useState(false);
  const [learnersOpen, setLearnersOpen] = useState(false);
  const [learnersDate, setLearnersDate] = useState(today);
  const [learnersError, setLearnersError] = useState<string>();
  const [testOpen, setTestOpen] = useState(false);
  const [testDate, setTestDate] = useState(today);
  const [testError, setTestError] = useState<string>();
  const [pendingConfirm, setPendingConfirm] = useState<ConfirmItem[] | null>(null);
  const [discountOpen, setDiscountOpen] = useState(false);
  const [discountText, setDiscountText] = useState('');
  const [reasonText, setReasonText] = useState('');
  const [discountErrors, setDiscountErrors] = useState<DiscountErrors>({});
  const [stageOpen, setStageOpen] = useState(false);
  const [stageValue, setStageValue] = useState<Stage>('enrolled');
  const [licenceNoText, setLicenceNoText] = useState('');
  const [issuedOnText, setIssuedOnText] = useState(today);
  const [stageErrors, setStageErrors] = useState<StageErrors>({});
  // The next step a sheet was opened for, or that was tapped (D-116); null when the sheet was opened
  // from More, which has no Undo.
  const [stepMode, setStepMode] = useState<LicenceStep | null>(null);
  const [backOpen, setBackOpen] = useState(false);
  // Archive and "Delete student" (D-120). The two sheets are never open together, so they share the
  // reason typed and the errors; `form` is a rule the server refused the save for.
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [removalReason, setRemovalReason] = useState('');
  const [typedCode, setTypedCode] = useState('');
  const [removalErrors, setRemovalErrors] = useState<RemovalErrors>({});

  const inFlight = useRef(false);
  const keys = useRef<ActionKeyMap>(new Map());
  // Set when the student was deleted (D-120).
  const deleted = useRef(false);

  const studentKey = ['b', branchSlug, 'student', studentId] as const;
  const studentQuery = useQuery({
    queryKey: studentKey,
    queryFn: () => api.epStu03(studentId),
    enabled: Boolean(branchSlug),
  });
  const student = fullStudent(studentQuery.data);
  // D-090: classes belong to Learning + Licence and Learning; stages, the licence and groups to the two
  // types with a licence.
  const hasClasses = student ? categoryHasClasses(student.category) : false;
  const hasLicence = student ? categoryHasLicence(student.category) : false;

  const classesQuery = useQuery({
    queryKey: [...studentKey, 'classes'],
    queryFn: () => api.epCls01(studentId),
    enabled: Boolean(branchSlug) && hasClasses,
  });
  const paymentsQuery = useQuery({
    queryKey: [...studentKey, 'payments'],
    queryFn: () => api.epPay01({ student_id: String(studentId), opening: 'yes' }),
    enabled: Boolean(branchSlug) && tab === 'payments',
  });
  // D-120: what is cached for a deleted student goes when the screen does. Removing it while the
  // screen is still open would make the three queries above read the student again. This effect
  // stays below them, so that it is cleaned up after they have let go of the cache.
  useEffect(
    () => () => {
      if (deleted.current) {
        queryClient.removeQueries({ queryKey: ['b', branchSlug, 'student', studentId] });
      }
    },
    [queryClient, branchSlug, studentId],
  );
  const stackTitle =<Stack.Screen options={{ headerTitle: 'Student' }} />;

  if (!student) {
    if (studentQuery.error instanceof ApiError && studentQuery.error.code === 'NOT_FOUND') {
      return (
        <View style={styles.screen}>
          {stackTitle}
          <EmptyState message="Student not found" actionLabel="Back" onAction={goBack} />
        </View>
      );
    }
    if (studentQuery.error) {
      return (
        <View style={styles.screen}>
          {stackTitle}
          <LoadError error={studentQuery.error} onRetry={() => void studentQuery.refetch()} />
        </View>
      );
    }
    return (
      <View style={styles.loading}>
        {stackTitle}
        <Skeleton height={28} />
        <Skeleton width={200} height={64} />
        <Skeleton height={96} />
        <Skeleton height={48} />
      </View>
    );
  }

  const archived = archivedNow || student.status === 'archived';
  const saveDisabled = offline || busy !== null;
  // A sheet with changed fields asks before it closes (docs/10 section 9).
  const discountStart =
    student.discount_paise > 0 ? formatINR(student.discount_paise, { showSymbol: false }) : '';
  const discountDirty = discountText !== discountStart || reasonText !== (student.discount_reason ?? '');
  // The last line of the discount sheet: the fee to pay for the discount typed so far (docs/10). While the
  // field is empty or not a valid amount, it is the present fee to pay.
  const typedDiscount = toPaise(discountText);
  const discountFeeToPay =
    typedDiscount !== null &&
    typedDiscount <= feeBeforeDiscount(student.money.total_fee_paise, student.discount_paise)
      ? feeAfterDiscount(
          feeBeforeDiscount(student.money.total_fee_paise, student.discount_paise),
          typedDiscount,
        )
      : student.money.total_fee_paise;
  const stageDirty =
    (stepMode === null && stageValue !== student.stage) ||
    licenceNoText !== (student.licence_no ?? '') ||
    issuedOnText !== (student.licence_issued_on ?? today);
  const digits = cleanIndianPhone(student.whatsapp);
  const balance = student.money.balance_paise;
  const stepBack = previousStage(student.stage);
  const category = { label: studentCategoryLabel(student.category), tone: CATEGORY_TONE[student.category] };
  const paymentStatus = PAYMENT_STATUS[student.money.payment_status];
  const progress = classesQuery.data?.progress;
  const issuing = stepMode?.stage === 'licence_issued';
  const visibleTabs = hasClasses ? TABS : TABS.filter((item) => item.key !== 'classes');

  function studentRefresh() {
    void queryClient.invalidateQueries({ queryKey: studentKey });
    void queryClient.invalidateQueries({ queryKey: ['b', branchSlug, 'students'] });
    // The two test lists of MOB-HOME follow the dates and the pass set here (BR-DSH-08).
    void queryClient.invalidateQueries({ queryKey: ['b', branchSlug, 'dashboard'] });
  }

  // The toast of a saved licence step, with Undo (D-116); a sheet opened from More keeps its own text.
  function stepSaved(step: LicenceStep | null, from: Stage, plain: string) {
    if (!step) {
      toast.success(plain);
      return;
    }
    toast.success(stepSavedText(step.label, student?.name ?? ''), {
      label: 'Undo',
      onPress: () => sendBack(step.stage, from),
    });
  }

  // True when a call for many students (EP-STU-08, EP-STU-21) skipped this one: nothing was saved.
  async function sendBackCall(call: StaffCall): Promise<boolean> {
    if (call.ep === 'stu04') {
      await api.epStu04(studentId, call.body);
      return false;
    }
    const answer =
      call.ep === 'stu08'
        ? await sendWithActionKey(keys.current, 'back08', call.body, (opts) =>
            api.epStu08(call.body, opts),
          )
        : await sendWithActionKey(keys.current, 'back21', call.body, (opts) =>
            api.epStu21(call.body, opts),
          );
    return answer.updated === 0;
  }

  // Undo, and "Go back one step" (D-116): the stage before, and what the step had set is cleared.
  // A failure is shown; the profile is read again either way.
  function sendBack(current: Stage, back: Stage) {
    if (inFlight.current) {
      toast.error(NOT_UNDONE);
      return;
    }
    void run(
      'back',
      async () => {
        for (const call of staffBackCalls(studentId, current, back)) {
          if (await sendBackCall(call)) return false;
        }
        return true;
      },
      (done) => {
        setBackOpen(false);
        if (done) toast.success(UNDONE_TEXT);
        else toast.error(NOT_UNDONE);
        studentRefresh();
        void queryClient.invalidateQueries({ queryKey: ['b', branchSlug, 'alerts'] });
      },
      (err) => {
        setBackOpen(false);
        studentRefresh();
        onSaveFailure(err);
      },
    );
  }

  // The next-step button of the Licence card. A step that asks nothing is saved on the tap
  // (EP-STU-04); the others open the sheet that exists for them.
  function onStep(step: LicenceStep) {
    if (!student) return;
    if (step.asks === 'learners_test_date') openLearnersDate(step);
    else if (step.asks === 'passed_on') openPassed(step);
    else if (step.asks === 'test_date') openTestDate(step);
    else if (step.asks === 'licence') openStage(step);
    else {
      const body = staffTapBody(step);
      if (!body) return;
      const from = student.stage;
      setStepMode(step);
      void run(
        'step',
        () => api.epStu04(studentId, body),
        () => {
          stepSaved(step, from, '');
          studentRefresh();
          void queryClient.invalidateQueries({ queryKey: ['b', branchSlug, 'alerts'] });
        },
        (err) => onSaveFailure(err),
      );
    }
  }

  // One save at a time. The button is also disabled through `busy` until the answer arrives.
  async function run<T>(
    kind: SaveKind,
    task: () => Promise<T>,
    onDone: (answer: T) => void,
    onFail: (err: unknown) => void | Promise<unknown>,
  ) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(kind);
    try {
      onDone(await task());
    } catch (err) {
      // Awaited: a failure handler that reads something again keeps the screen busy until it is done.
      await onFail(err);
    } finally {
      inFlight.current = false;
      setBusy(null);
    }
  }

  function onSaveFailure(
    err: unknown,
    handlers: {
      fields?: (fields: Record<string, string>) => void;
      confirm?: (items: ConfirmItem[]) => void;
      /** Shows a refused rule in the open sheet. A toast is drawn under an open sheet. */
      rule?: (message: string) => void;
    } = {},
  ) {
    if (err instanceof ApiError && err.code !== 'CONFIRM_REQUIRED') hapticError();
    handleMobileApiError(err, {
      ruleMessages: {
        NO_BALANCE: 'There is no balance to remind about.',
        // "Change stage" to Learner's passed or later with no application number (BR-STU-20, D-105).
        APP_NO_REQUIRED: APP_NO_REQUIRED_TEXT,
      },
      onFieldErrors: handlers.fields,
      onConfirmRequired: handlers.confirm,
      onRuleError: (message, code) => {
        if (code === 'STUDENT_ARCHIVED') {
          setArchivedNow(true);
          return;
        }
        (handlers.rule ?? toast.error)(message);
      },
    });
  }

  // EP-PAY-07, Idem. Toast by result (docs/10, texts of docs/09).
  function sendReminder() {
    const name = student?.name ?? '';
    void run(
      'remind',
      () => sendWithActionKey(keys.current, 'remind', {}, (opts) => api.epPay07(studentId, opts)),
      (answer) => {
        const text = reminderText(answer.message, name);
        if (answer.message === 'queued') toast.success(text);
        else toast.info(text);
      },
      (err) => onSaveFailure(err),
    );
  }

  function openPassed(step: LicenceStep | null) {
    setStepMode(step);
    setPassedOn(today);
    setPassedError(undefined);
    setPassedNoAppNo(false);
    setPassedOpen(true);
  }

  // EP-STU-07, Idem. The pass does not touch groups (D-113).
  function savePassed() {
    const body = buildPassedBody(studentId, passedOn);
    const from = student?.stage ?? 'enrolled';
    void run(
      'passed',
      () => sendWithActionKey(keys.current, 'passed', body, (opts) => api.epStu07(body, opts)),
      (answer) => {
        if (skippedForAppNo(answer)) {
          setPassedNoAppNo(true);
          return;
        }
        stepSaved(stepMode, from, 'Marked as passed.');
        setPassedOpen(false);
        studentRefresh();
        void queryClient.invalidateQueries({ queryKey: ['b', branchSlug, 'alerts'] });
      },
      (err) => onSaveFailure(err, { fields: (f) => setPassedError(f.passed_on) }),
    );
  }

  function openLearnersDate(step: LicenceStep | null) {
    setStepMode(step);
    setLearnersDate(student?.learners_test_date ?? today);
    setLearnersError(undefined);
    setLearnersOpen(true);
  }

  // EP-STU-21, Idem (BR-STU-21, D-106). No soft rule. Setting the date moves Enrolled to Learner's applied.
  function saveLearnersDate() {
    const body = { student_ids: [studentId], learners_test_date: learnersDate };
    const from = student?.stage ?? 'enrolled';
    void run(
      'learnersDate',
      () =>
        sendWithActionKey(keys.current, 'learnersDate', body, (opts) =>
          api.epStu21(body, opts),
        ),
      (answer) => {
        setLearnersOpen(false);
        if (skippedForAppNo(answer)) toast.error(APP_NO_FIRST_TEXT);
        else if (answer.updated > 0) stepSaved(stepMode, from, "Learner's test date saved");
        studentRefresh();
      },
      (err) => onSaveFailure(err, { fields: (f) => setLearnersError(f.learners_test_date) }),
    );
  }

  function openTestDate(step: LicenceStep | null) {
    setStepMode(step);
    setTestDate(student?.test_date ?? today);
    setTestError(undefined);
    setTestOpen(true);
  }

  // EP-STU-08, Idem. `confirm` is sent only after "Continue anyway" (BR-GEN-04).
  function saveTestDate(confirm?: string[]) {
    const body = { student_ids: [studentId], test_date: testDate, ...(confirm ? { confirm } : {}) };
    const from = student?.stage ?? 'enrolled';
    void run(
      'testDate',
      () => sendWithActionKey(keys.current, 'testDate', body, (opts) => api.epStu08(body, opts)),
      (answer) => {
        setTestOpen(false);
        setPendingConfirm(null);
        if (skippedForAppNo(answer)) toast.error(APP_NO_FIRST_TEXT);
        else if (answer.updated > 0) stepSaved(stepMode, from, 'Test date saved.');
        studentRefresh();
      },
      (err) => {
        setPendingConfirm(null);
        setTestOpen(true);
        onSaveFailure(err, {
          fields: (f) => setTestError(f.test_date),
          confirm: (items) => {
            setTestOpen(false);
            setPendingConfirm(items);
          },
        });
      },
    );
  }

  function continueTestDate() {
    if (!pendingConfirm) return;
    saveTestDate(pendingConfirm.map((item) => item.code));
  }

  function goBackToTestDate() {
    setPendingConfirm(null);
    setTestOpen(true);
  }

  // EP-STU-17, Idem (BR-FEE-18, D-095): the whole discount of the student; 0 removes it.
  function openDiscount() {
    setDiscountText(student && student.discount_paise > 0 ? formatINR(student.discount_paise, { showSymbol: false }) : '');
    setReasonText(student?.discount_reason ?? '');
    setDiscountErrors({});
    setDiscountOpen(true);
  }

  function saveDiscount() {
    if (!student) return;
    const built = buildDiscountBody(
      { discount: discountText, reason: reasonText },
      student.money,
      student.discount_paise,
    );
    if ('errors' in built) {
      setDiscountErrors(built.errors);
      return;
    }
    setDiscountErrors({});
    const body = built.body;
    void run(
      'discount',
      () => sendWithActionKey(keys.current, 'discount', body, (opts) => api.epStu17(studentId, body, opts)),
      () => {
        setDiscountOpen(false);
        toast.success(body.discount_paise > 0 ? 'Discount saved' : 'Discount removed');
        studentRefresh();
      },
      (err) =>
        onSaveFailure(err, {
          fields: (f) =>
            setDiscountErrors({
              discount: f.discount_paise,
              discountReason: f.reason,
            }),
        }),
    );
  }

  // EP-STU-04 (not Idem): the stage, and with Licence issued the licence number and date (D-091).
  // With the step "Licence issued" (D-116) the sheet asks only the licence number and the date;
  // without a step it is "Change step by hand".
  function openStage(step: LicenceStep | null) {
    setStepMode(step);
    setStageValue(step?.stage ?? student?.stage ?? 'enrolled');
    setLicenceNoText(student?.licence_no ?? '');
    setIssuedOnText(student?.licence_issued_on ?? today);
    setStageErrors({});
    setStageOpen(true);
  }

  function saveStage() {
    if (!student) return;
    const built = buildStageBody(
      { stage: stageValue, licenceNo: licenceNoText, licenceIssuedOn: issuedOnText },
      student,
      today,
    );
    if ('errors' in built) {
      setStageErrors(built.errors);
      return;
    }
    setStageErrors({});
    if (Object.keys(built.body).length === 0) {
      setStageOpen(false);
      return;
    }
    // Learner's passed goes through its own sheet, so that the group step is not passed by (D-103).
    if (stageValue === 'learners_passed' && student.learners_passed_on === null) {
      setStageOpen(false);
      openPassed(null);
      return;
    }
    const body = built.body;
    const from = student.stage;
    void run(
      'stage',
      () => api.epStu04(studentId, body),
      () => {
        setStageOpen(false);
        stepSaved(stepMode, from, 'Stage changed');
        studentRefresh();
      },
      (err) =>
        onSaveFailure(err, {
          fields: (f) => setStageErrors({ licenceNo: f.licence_no, licenceIssuedOn: f.licence_issued_on }),
        }),
    );
  }

  function refreshLists(...names: string[]) {
    for (const name of names) {
      void queryClient.invalidateQueries({ queryKey: ['b', branchSlug, name] });
    }
  }

  function openRemoval(open: (value: boolean) => void) {
    setRemovalReason('');
    setTypedCode('');
    setRemovalErrors({});
    open(true);
  }

  // EP-STU-05 and EP-STU-06 answer the student as it now is: the profile shows it at once, and the
  // lists that hold or leave out an archived student are read again (docs/09 section 2.2).
  function statusSaved(answer: StudentStaffResponse, text: string) {
    queryClient.setQueryData(studentKey, answer);
    setArchivedNow(false);
    toast.success(text);
    studentRefresh();
    refreshLists('dues', 'groups');
  }

  // EP-STU-05 (not Idem, docs/05: no key is sent).
  function saveArchive() {
    const reason = removalReason.trim();
    if (reason.length < MIN_REASON) return;
    setRemovalErrors({});
    void run(
      'archive',
      () => api.epStu05(studentId, { reason }),
      (answer) => {
        setArchiveOpen(false);
        statusSaved(answer, 'Archived.');
      },
      (err) =>
        onSaveFailure(err, {
          fields: (f) => setRemovalErrors({ reason: f.reason }),
          rule: (message) => setRemovalErrors({ form: message }),
        }),
    );
  }

  // EP-STU-06 (not Idem). Saved on the tap in More, as on the web.
  function restore() {
    void run(
      'restore',
      () => api.epStu06(studentId),
      (answer) => statusSaved(answer, 'Restored.'),
      (err) => onSaveFailure(err),
    );
  }

  // EP-STU-22 (D-120; not Idem: a second call answers NOT_FOUND). On 204 the profile is replaced by
  // the list the student was in (docs/10): `dismissTo` goes back to that list when it is under the
  // profile and puts it in the profile's place when it is not, so Back never returns here. Nothing
  // of the student is read again: the lists a student shows in are, and the student's own cache
  // goes with the screen.
  function deleteStudent() {
    if (!student || !canConfirmStudentDelete(student.code, typedCode, removalReason)) return;
    const { name, past } = student;
    const body = { reason: removalReason.trim(), code: typedCode.trim() };
    setRemovalErrors({});
    void run(
      'delete',
      () => api.epStu22(studentId, body),
      () => {
        deleted.current = true;
        setDeleteOpen(false);
        toast.success(`Deleted ${name}.`);
        // The keys of the web (docs/09 section 2.2), and the search results of Home and Payments.
        refreshLists(
          'students',
          'dues',
          'dashboard',
          'payments',
          'groups',
          'safety',
          'alerts',
          'wa',
          'search',
        );
        router.dismissTo(past ? '/(staff)/past-students' : '/(staff)/(tabs)/students');
      },
      (err) => {
        // NOT_FOUND: someone else deleted the student, or this server has no EP-STU-22 at all (nothing was
        // deleted). Leave for the list only when the student cannot be read any more either.
        if (err instanceof ApiError && err.code === 'NOT_FOUND') {
          return studentIsGone(() => api.epStu03(studentId)).then((gone) => {
            if (!gone) {
              setRemovalErrors({ form: DELETE_FAILED_TEXT });
              return;
            }
            deleted.current = true;
            setDeleteOpen(false);
            toast.error('This record no longer exists.');
            refreshLists('students', 'dues', 'dashboard', 'search');
            router.dismissTo(past ? '/(staff)/past-students' : '/(staff)/(tabs)/students');
          });
        }
        onSaveFailure(err, {
          fields: (f) =>
            setRemovalErrors({ reason: f.reason, code: f.code ? CODE_MISMATCH : undefined }),
          rule: (message) => setRemovalErrors({ form: message }),
        });
      },
    );
  }

  // More (D-116): what is not one of the three cards. "Go back one step" is hidden at Enrolled.
  const activeMore: MoreItem[] = [
    { label: 'Edit details', onPress: () => router.push(`/(staff)/students/${studentId}/edit`) },
    { label: 'Give discount', onPress: openDiscount },
    ...(hasLicence && student.learners_passed_on === null
      ? [{ label: "Change learner's test date", onPress: () => openLearnersDate(null) }]
      : []),
    ...(hasLicence
      ? [
          { label: 'Change driving test date', onPress: () => openTestDate(null) },
          ...(stepBack ? [{ label: 'Go back one step', onPress: () => setBackOpen(true) }] : []),
          { label: 'Change step by hand', onPress: () => openStage(null) },
        ]
      : []),
    { label: 'Archive', danger: true, onPress: () => openRemoval(setArchiveOpen) },
  ];
  // D-120: an archived student has Restore alone, and "Delete student" is last for every student.
  const more: MoreItem[] = [
    ...(archived ? [{ label: 'Restore', disabled: saveDisabled, onPress: restore }] : activeMore),
    { label: 'Delete student', danger: true, onPress: () => openRemoval(setDeleteOpen) },
  ];
  const removalDirty = removalReason !== '' || typedCode !== '';
  const closeArchive = () => closeSheet(removalDirty, () => setArchiveOpen(false), busy !== null);
  const closeDelete = () => closeSheet(removalDirty, () => setDeleteOpen(false), busy !== null);

  function renderTab(): ReactNode {
    if (tab === 'payments') {
      if (paymentsQuery.isError) return <LoadError error={paymentsQuery.error} onRetry={() => void paymentsQuery.refetch()} />;
      const data = paymentsQuery.data;
      if (!data) return <TabSkeleton />;
      if (data.items.length === 0) return <EmptyState message={NO_PAYMENTS} />;
      return data.items.map((payment) => (
        <PaymentRow
          key={payment.id}
          payment={payment}
          onPress={() => router.push(`/(staff)/payments/${payment.id}`)}
        />
      ));
    }
    const data = classesQuery.data;
    if (classesQuery.isError) return <LoadError error={classesQuery.error} onRetry={() => void classesQuery.refetch()} />;
    if (!data) return <TabSkeleton />;
    if (data.items.length === 0) return <EmptyState message={NO_CLASSES} />;
    return data.items.map((entry) => (
      <HistoryRow key={entry.id} entry={entry} total={data.progress.total_classes} />
    ));
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      {stackTitle}

      <Card>
        <View style={styles.header}>
          <Text style={styles.name} maxFontSizeMultiplier={1.3}>
            {student.name}
          </Text>
          <Text style={styles.meta} maxFontSizeMultiplier={1.3}>
            {student.code}
          </Text>
          <View style={styles.badgeRow}>
            <Badge label={category.label} tone={category.tone} />
            {hasLicence ? <Badge label={STAGE_LABELS[student.stage]} tone={STAGE_TONE[student.stage]} /> : null}
            {student.past ? <Badge label="Past" tone="dark" /> : null}
          </View>
          <View style={styles.contactRow}>
            <ActionIconButton
              name="call"
              label="Call student"
              onPress={() => void Linking.openURL(`tel:+91${digits}`).catch(() => undefined)}
            />
            <ActionIconButton
              name="whatsapp"
              label="Message on WhatsApp"
              onPress={() => void Linking.openURL(`https://wa.me/91${digits}`).catch(() => undefined)}
            />
          </View>
        </View>
      </Card>

      {archived ? <Banner message="Archived" tone="neutral" /> : null}
      {groupNote ? <Banner message={groupNote} tone="warning" /> : null}

      <StudentActionCards
        classes={
          hasClasses && progress
            ? {
                studentId,
                viewer: 'staff',
                student,
                progress,
                ring: 'md',
                onArchived: () => setArchivedNow(true),
                onForbidden: goBack,
              }
            : null
        }
        payment={{
          balancePaise: balance,
          onTake: () => router.push(`/(staff)/students/${studentId}/pay`),
          onRemind: sendReminder,
          reminding: busy === 'remind',
        }}
        licence={
          hasLicence
            ? {
                role: 'staff',
                student,
                onStep,
                onAddAppNo: () => router.push(`/(staff)/students/${studentId}/edit`),
                savingStage: busy === 'step' ? stepMode?.stage : null,
              }
            : null
        }
        more={more}
        disabled={saveDisabled || archived}
      />

      <Card>
        {student.discount_paise > 0 ? (
          <>
            <Detail
              label="Standard fee"
              value={formatINR(feeBeforeDiscount(student.money.total_fee_paise, student.discount_paise))}
            />
            <Detail
              label="Discount"
              value={`${formatINR(student.discount_paise)}${student.discount_reason ? ` · ${student.discount_reason}` : ''}`}
            />
          </>
        ) : null}
        <Detail label="Fee to pay" value={formatINR(student.money.total_fee_paise)} />
        <Detail label="Paid" value={formatINR(student.money.paid_paise)} />
        <View style={styles.row}>
          <Text style={styles.rowLabel} maxFontSizeMultiplier={1.3}>
            Balance
          </Text>
          <CountUpText
            value={balance}
            formatter={(value) => formatINR(value)}
            style={styles.rowValue}
          />
        </View>
        <Badge label={paymentStatus.label} tone={paymentStatus.tone} />
      </Card>

      <Card>
        <Detail label="Licence class" value={student.licence_class} />
        <Detail label="Enrolled" value={formatDate(student.enrol_date)} />
        {hasLicence ? (
          <>
            <Detail label="Learner's test date" value={formatDate(student.learners_test_date)} />
            <Detail label="Learner's test passed on" value={formatDate(student.learners_passed_on)} />
            <Detail label="Test date" value={formatDate(student.test_date)} />
            {student.stage === 'licence_issued' ? (
              <>
                <Detail label="Licence number" value={student.licence_no ?? '—'} />
                <Detail label="Licence issued on" value={formatDate(student.licence_issued_on)} />
              </>
            ) : null}
            <Detail label="Group" value={student.group?.name ?? 'Not in a group'} />
          </>
        ) : null}
        <Detail label="Road Safety" value={safetyText(student.safety)} />
        <Detail label="Instructor" value={student.instructor?.name ?? '—'} />
      </Card>

      <View style={styles.tabRow}>
        {visibleTabs.map((item) => {
          const selected = item.key === tab;
          return (
            <PressScale
              key={item.key}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              onPress={() => setTab(item.key)}
              style={[styles.tab, selected && styles.tabOn]}
            >
              <Text style={[styles.tabText, selected && styles.tabTextOn]} maxFontSizeMultiplier={1.3}>
                {item.label}
              </Text>
            </PressScale>
          );
        })}
      </View>

      <View style={styles.tabBody}>{renderTab()}</View>

      <Sheet
        visible={passedOpen}
        onClose={() =>
          closeSheet(
            passedOn !== today,
            () => setPassedOpen(false),
            busy !== null,
          )
        }
        title={stepMode?.label ?? "Learner's test passed"}
        footer={<Button label="Save step" fullWidth disabled={saveDisabled} loading={busy === 'passed'} onPress={savePassed} />}
      >
        {passedNoAppNo ? <Banner tone="warning" message={APP_NO_FIRST_TEXT} /> : null}
        <DateField
          label="Learner's test passed on"
          required
          value={passedOn}
          onChange={setPassedOn}
          maximumDate={today}
          error={passedError}
        />
      </Sheet>

      <Sheet
        visible={learnersOpen}
        onClose={() =>
          closeSheet(
            learnersDate !== (student.learners_test_date ?? today),
            () => setLearnersOpen(false),
            busy !== null,
          )
        }
        title={stepMode?.label ?? "Change learner's test date"}
        footer={
          <Button
            label={stepMode ? 'Save step' : 'Save date'}
            fullWidth
            disabled={saveDisabled}
            loading={busy === 'learnersDate'}
            onPress={saveLearnersDate}
          />
        }
      >
        <DateField
          label="Learner's test date"
          required
          value={learnersDate}
          onChange={setLearnersDate}
          error={learnersError}
        />
      </Sheet>

      <Sheet
        visible={testOpen}
        onClose={() =>
          closeSheet(testDate !== (student.test_date ?? today), () => setTestOpen(false), busy !== null)
        }
        title={stepMode?.label ?? 'Change driving test date'}
        footer={
          <Button
            label={stepMode ? 'Save step' : 'Save date'}
            fullWidth
            disabled={saveDisabled}
            loading={busy === 'testDate'}
            onPress={() => saveTestDate()}
          />
        }
      >
        <DateField label="Test date" required value={testDate} onChange={setTestDate} error={testError} />
      </Sheet>

      <Sheet
        visible={discountOpen}
        onClose={() => closeSheet(discountDirty, () => setDiscountOpen(false), busy !== null)}
        title={`Discount for ${student.name}`}
        footer={
          <Button
            label="Save discount"
            fullWidth
            disabled={saveDisabled}
            loading={busy === 'discount'}
            onPress={saveDiscount}
          />
        }
      >
        <Detail
          label="Fee before discount"
          value={formatINR(feeBeforeDiscount(student.money.total_fee_paise, student.discount_paise))}
        />
        <Detail label="Paid" value={formatINR(student.money.paid_paise)} />
        <Field
          label="Discount"
          prefix="₹"
          value={discountText}
          onChangeText={(text) => {
            setDiscountText(text);
            setDiscountErrors((current) => ({ ...current, discount: undefined }));
          }}
          error={discountErrors.discount}
          keyboardType="decimal-pad"
        />
        <Text style={styles.sheetText} maxFontSizeMultiplier={1.3}>
          Enter 0 to remove the discount.
        </Text>
        {discountText.trim() !== '' && discountText.trim() !== '0' ? (
          <Field
            label="Reason for the discount"
            required
            value={reasonText}
            onChangeText={(text) => {
              setReasonText(text);
              setDiscountErrors((current) => ({ ...current, discountReason: undefined }));
            }}
            error={discountErrors.discountReason}
            maxLength={200}
          />
        ) : null}
        <Detail label="Fee to pay" value={formatINR(discountFeeToPay)} />
      </Sheet>

      <Sheet
        visible={stageOpen}
        onClose={() => closeSheet(stageDirty, () => setStageOpen(false), busy !== null)}
        title={stepMode?.label ?? 'Change step by hand'}
        footer={
          <Button
            label="Save step"
            fullWidth
            disabled={saveDisabled}
            loading={busy === 'stage'}
            onPress={saveStage}
          />
        }
      >
        {issuing ? null : (
          <View style={styles.chipRow} accessibilityRole="radiogroup">
            {STAGE_PICK.map((value) => (
              <KindChip
                key={value}
                label={STAGE_LABELS[value]}
                selected={stageValue === value}
                onPress={() => setStageValue(value)}
              />
            ))}
          </View>
        )}
        {stageValue === 'licence_issued' ? (
          <>
            <Field
              label="Licence number"
              value={licenceNoText}
              onChangeText={(text) => {
                setLicenceNoText(text);
                setStageErrors((current) => ({ ...current, licenceNo: undefined }));
              }}
              error={stageErrors.licenceNo}
              maxLength={30}
              autoCapitalize="characters"
            />
            <DateField
              label="Licence issued on"
              required
              value={issuedOnText}
              onChange={setIssuedOnText}
              minimumDate={student.enrol_date}
              maximumDate={today}
              error={stageErrors.licenceIssuedOn}
            />
            <Text style={styles.sheetText} maxFontSizeMultiplier={1.3}>
              {`${student.name} will move to Past students.`}
            </Text>
          </>
        ) : null}
      </Sheet>

      <Sheet
        visible={pendingConfirm !== null}
        onClose={goBackToTestDate}
        title="Please confirm"
        footer={
          <>
            <Button
              label="Continue anyway"
              fullWidth
              disabled={saveDisabled}
              loading={busy === 'testDate'}
              onPress={continueTestDate}
            />
            <Button label="Go back" variant="secondary" fullWidth onPress={goBackToTestDate} />
          </>
        }
      >
        {pendingConfirm?.map((item) => (
          <Text key={item.code} style={styles.sheetText} maxFontSizeMultiplier={1.3}>
            {item.code === 'TEST_BEFORE_30_DAYS' ? TEST_BEFORE_30_TEXT : item.message}
          </Text>
        ))}
      </Sheet>

      <Sheet
        visible={backOpen}
        onClose={() => closeSheet(false, () => setBackOpen(false), busy !== null)}
        title="Go back one step"
        footer={
          <>
            <Button
              label="Move back"
              fullWidth
              disabled={saveDisabled || stepBack === null}
              loading={busy === 'back'}
              onPress={() => stepBack && sendBack(student.stage, stepBack)}
            />
            <Button
              label="Go back"
              variant="secondary"
              fullWidth
              onPress={() => closeSheet(false, () => setBackOpen(false), busy !== null)}
            />
          </>
        }
      >
        <Text style={styles.sheetText} maxFontSizeMultiplier={1.3}>
          {stepBack ? backConfirmText(student.name, stepBack) : ''}
        </Text>
      </Sheet>

      <Sheet
        visible={archiveOpen}
        onClose={closeArchive}
        title={ARCHIVE_TITLE}
        footer={
          <>
            <Button
              label="Archive"
              variant="danger-outline"
              fullWidth
              disabled={saveDisabled || removalReason.trim().length < MIN_REASON}
              loading={busy === 'archive'}
              onPress={saveArchive}
            />
            <Button label="Go back" variant="secondary" fullWidth onPress={closeArchive} />
          </>
        }
      >
        {removalErrors.form ? <Banner tone="warning" message={removalErrors.form} /> : null}
        <Text style={styles.sheetText} maxFontSizeMultiplier={1.3}>
          {ARCHIVE_TEXT}
        </Text>
        <Field
          label="Reason"
          required
          value={removalReason}
          onChangeText={(text) => {
            setRemovalReason(text);
            setRemovalErrors((current) => ({ ...current, reason: undefined }));
          }}
          error={removalErrors.reason}
          maxLength={MAX_REASON}
        />
      </Sheet>

      <Sheet
        visible={deleteOpen}
        onClose={closeDelete}
        title={`Delete ${student.name}?`}
        footer={
          <>
            <Button
              label="Delete student"
              variant="danger-outline"
              fullWidth
              disabled={
                saveDisabled || !canConfirmStudentDelete(student.code, typedCode, removalReason)
              }
              loading={busy === 'delete'}
              onPress={deleteStudent}
            />
            <Button label="Go back" variant="secondary" fullWidth onPress={closeDelete} />
          </>
        }
      >
        {removalErrors.form ? <Banner tone="warning" message={removalErrors.form} /> : null}
        <Text style={styles.sheetText} maxFontSizeMultiplier={1.3}>
          {studentDeleteText(student)}
        </Text>
        <Field
          label="Reason"
          required
          value={removalReason}
          onChangeText={(text) => {
            setRemovalReason(text);
            setRemovalErrors((current) => ({ ...current, reason: undefined }));
          }}
          error={removalErrors.reason}
          maxLength={MAX_REASON}
        />
        <Field
          label={`Type ${student.code} to confirm`}
          value={typedCode}
          onChangeText={(text) => {
            setTypedCode(text);
            setRemovalErrors((current) => ({ ...current, code: undefined }));
          }}
          error={removalErrors.code}
          autoCapitalize="characters"
          autoCorrect={false}
        />
      </Sheet>
    </ScrollView>
  );
}

function KindChip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <PressScale
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      style={[styles.chip, selected && styles.chipOn]}
    >
      <Text style={[styles.chipText, selected && styles.chipTextOn]} maxFontSizeMultiplier={1.3}>
        {label}
      </Text>
    </PressScale>
  );
}

function TabSkeleton() {
  return (
    <View style={styles.tabSkeleton}>
      <Skeleton height={56} />
      <Skeleton height={56} />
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
  },
  content: {
    padding: space[4],
    gap: space[3],
    paddingBottom: space[10],
  },
  header: {
    gap: space[2],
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
    color: colors.textMuted,
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[2],
  },
  contactRow: {
    flexDirection: 'row',
    gap: space[2],
  },
  row: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[3],
  },
  rowLabel: {
    flexShrink: 1,
    fontFamily: fontFamily.sans,
    fontSize: typeScale.body.sizePhone,
    color: colors.textSecondary,
  },
  rowValue: {
    flexShrink: 1,
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.body.sizePhone,
    fontWeight: '600',
    color: colors.text,
    textAlign: 'right',
  },
  tabRow: {
    flexDirection: 'row',
    gap: space[2],
  },
  tab: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    paddingHorizontal: space[2],
  },
  tabOn: {
    backgroundColor: colors.black,
    borderColor: colors.black,
  },
  tabText: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.label.sizePhone,
    fontWeight: '600',
    color: colors.text,
  },
  tabTextOn: {
    color: colors.white,
  },
  tabBody: {
    gap: space[2],
  },
  tabSkeleton: {
    gap: space[2],
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    padding: space[3],
  },
  listText: {
    flex: 1,
    gap: 2,
  },
  rowTitle: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.cardTitle.sizePhone,
    fontWeight: '600',
    color: colors.text,
  },
  rowMeta: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.label.sizePhone,
    color: colors.textMuted,
  },
  rowAmount: {
    fontFamily: fontFamily.display,
    fontSize: typeScale.sectionTitle.sizePhone,
    fontWeight: '700',
    color: colors.text,
  },
  struck: {
    textDecorationLine: 'line-through',
    color: colors.textMuted,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[2],
  },
  chip: {
    minHeight: 44,
    justifyContent: 'center',
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    paddingHorizontal: space[3],
  },
  chipOn: {
    backgroundColor: colors.black,
    borderColor: colors.black,
  },
  chipText: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.body.sizePhone,
    fontWeight: '600',
    color: colors.text,
  },
  chipTextOn: {
    color: colors.white,
  },
  sheetText: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.body.sizePhone,
    color: colors.textSecondary,
  },
});
