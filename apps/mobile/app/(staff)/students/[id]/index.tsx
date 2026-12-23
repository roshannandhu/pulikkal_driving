import {
  ApiError,
  NO_GENDER_LINE,
  categoryHasClasses,
  categoryHasLicence,
  chosenGroupId,
  cleanIndianPhone,
  feeAfterDiscount,
  feeBeforeDiscount,
  formatDate,
  formatINR,
  passedOutcome,
  studentCategoryLabel,
  toPaise,
  todayIST,
  type ConfirmItem,
  type Method,
  type PassOutcome,
  type Payment,
  type Student,
  type StudentDetailResponse,
} from '@pulikkal/shared';
import { colors, radius, space, typeScale } from '@pulikkal/shared/tokens';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState, type ReactNode } from 'react';
import { Alert, Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import { api, handleMobileApiError } from '../../../../src/api';
import { sendWithActionKey, type ActionKeyMap } from '../../../../src/lib/action-key';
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
import { HistoryRow, PROGRESS_LABEL } from '../../../../src/screens/ClassTapScreen';
import { PassedGroupField } from '../../../../src/screens/PassedGroupField';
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
import { Ring } from '../../../../src/ui/Ring';
import { Sheet } from '../../../../src/ui/Sheet';
import { Skeleton } from '../../../../src/ui/Skeleton';
import { toast } from '../../../../src/ui/Toast';

type Tab = 'payments' | 'classes';
type SaveKind = 'remind' | 'passed' | 'learnersDate' | 'testDate' | 'discount' | 'stage';

// Texts of docs/09 (SCR-STUDENT-PROFILE, SCR-DUES, SCR-STUDENTS) where docs/10 names none; docs/10 texts otherwise.
const TEST_BEFORE_30_TEXT =
  "The test is less than 30 days after the learner's test, or no pass date is recorded. Save anyway?";
const NO_PAYMENTS = 'No payments yet.';
const NO_CLASSES = 'No classes marked yet. Press +1 class after the first class.';
const NO_CONNECTION = 'No internet connection';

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
const STAGE_PICK: Stage[] = [
  'enrolled',
  'learners_applied',
  'learners_passed',
  'test_scheduled',
  'test_failed',
  'test_passed',
  'licence_issued',
];

// docs/07 section 8: stage labels and tones; "Test on 27 Dec" is built from the test date.
const STAGE_TONE: Record<Student['stage'], BadgeTone> = {
  enrolled: 'neutral',
  learners_applied: 'info',
  learners_passed: 'info',
  test_scheduled: 'dark',
  test_failed: 'danger',
  test_passed: 'success',
  licence_issued: 'success',
};
const STAGE_LABEL: Record<Exclude<Student['stage'], 'test_scheduled'>, string> = {
  enrolled: 'Enrolled',
  learners_applied: "Learner's applied",
  learners_passed: "Learner's passed",
  test_failed: 'Test failed',
  test_passed: 'Test passed',
  licence_issued: 'Licence issued',
};

// docs/10 MOB-PAYMENT-FORM methods.
const METHOD_LABEL: Record<Method, string> = { cash: 'Cash', upi: 'UPI', bank: 'Bank', other: 'Other' };

function fullStudent(data: StudentDetailResponse | undefined): Student | null {
  return data && 'money' in data.student ? data.student : null;
}

function stageBadge(student: Student): { label: string; tone: BadgeTone } {
  if (student.stage === 'test_scheduled') {
    // Day and month only: the year is cut from the screen date ("27 Dec 2026" -> "27 Dec").
    const day = student.test_date ? formatDate(student.test_date).replace(/ \d{4}$/, '') : '—';
    return { label: `Test on ${day}`, tone: STAGE_TONE.test_scheduled };
  }
  return { label: STAGE_LABEL[student.stage], tone: STAGE_TONE[student.stage] };
}

// BR-SAF-08 (docs/04).
function safetyText(safety: Student['safety']): string {
  if (safety.state === 'attended' && safety.date) return `Attended on ${formatDate(safety.date)}`;
  if (safety.state === 'invited' && safety.date) return `Invited for ${formatDate(safety.date)}`;
  return 'Not attended';
}

function errorText(error: unknown): string {
  return error instanceof ApiError ? error.message : NO_CONNECTION;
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
  const { id } = useLocalSearchParams<{ id: string }>();
  const studentId = Number(id);
  const router = useRouter();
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
  const [passedPick, setPassedPick] = useState<number | null | undefined>(undefined);
  // What became of the group, read in the sheet after the pass is saved (D-103).
  const [passedResult, setPassedResult] = useState<PassOutcome | null>(null);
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

  const inFlight = useRef(false);
  const keys = useRef<ActionKeyMap>(new Map());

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
  // BR-GRP-12, D-103: the group shown before the pass is saved, for the chosen date. A student who is
  // in a group already stays there, and one with no gender recorded gets no group: nothing to read.
  const passedGender = student?.gender ?? null;
  const passedAlreadyIn = student?.group ?? null;
  const passedDateOk = Boolean(passedOn) && passedOn <= today;
  const showPassedGroup = passedGender !== null && passedAlreadyIn === null && passedDateOk;
  const passedGroupsQuery = useQuery({
    queryKey: ['b', branchSlug, 'groups', 'passed', passedOn],
    queryFn: () => api.epStu20({ passed_on: passedOn }),
    enabled: Boolean(branchSlug) && passedOpen && passedResult === null && showPassedGroup,
  });
  const passedChoice = passedGender ? passedGroupsQuery.data?.[passedGender] : undefined;
  const passedGroupId = chosenGroupId(passedChoice, passedPick);

  const stackTitle = <Stack.Screen options={{ headerTitle: 'Student' }} />;

  if (!student) {
    if (studentQuery.error instanceof ApiError && studentQuery.error.code === 'NOT_FOUND') {
      return (
        <View style={styles.screen}>
          {stackTitle}
          <EmptyState message="Student not found" actionLabel="Back" onAction={() => router.back()} />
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
    stageValue !== student.stage ||
    licenceNoText !== (student.licence_no ?? '') ||
    issuedOnText !== (student.licence_issued_on ?? today);
  const digits = cleanIndianPhone(student.whatsapp);
  const balance = student.money.balance_paise;
  const stage = stageBadge(student);
  const category = { label: studentCategoryLabel(student.category), tone: CATEGORY_TONE[student.category] };
  const paymentStatus = PAYMENT_STATUS[student.money.payment_status];
  const progress = classesQuery.data?.progress;
  const visibleTabs = hasClasses ? TABS : TABS.filter((item) => item.key !== 'classes');

  function studentRefresh() {
    void queryClient.invalidateQueries({ queryKey: studentKey });
    void queryClient.invalidateQueries({ queryKey: ['b', branchSlug, 'students'] });
    // The two test lists of MOB-HOME follow the dates and the pass set here (BR-DSH-08).
    void queryClient.invalidateQueries({ queryKey: ['b', branchSlug, 'dashboard'] });
  }

  // One save at a time. The button is also disabled through `busy` until the answer arrives.
  async function run<T>(
    kind: SaveKind,
    task: () => Promise<T>,
    onDone: (answer: T) => void,
    onFail: (err: unknown) => void,
  ) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(kind);
    try {
      onDone(await task());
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
      fields?: (fields: Record<string, string>) => void;
      confirm?: (items: ConfirmItem[]) => void;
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
        toast.error(message);
      },
    });
  }

  // EP-PAY-07, Idem. Toast by result (docs/10, texts of docs/09).
  function sendReminder() {
    const name = student?.name ?? '';
    void run(
      'remind',
      () => sendWithActionKey(keys.current, 'remind', {}, (key) => api.epPay07(studentId, { idempotencyKey: key })),
      (answer) => {
        const text = reminderText(answer.message, name);
        if (answer.message === 'queued') toast.success(text);
        else toast.info(text);
      },
      (err) => onSaveFailure(err),
    );
  }

  function openPassed() {
    setPassedOn(today);
    setPassedError(undefined);
    setPassedPick(undefined);
    setPassedResult(null);
    setPassedNoAppNo(false);
    setPassedOpen(true);
  }

  // EP-STU-07, Idem. The group shown in the sheet goes with it (BR-GRP-12). The sheet then stays open
  // to say what became of the group: a toast would be gone before it is read (D-103).
  function savePassed() {
    const name = student?.name ?? '';
    const body = buildPassedBody(
      studentId,
      passedOn,
      passedGender,
      showPassedGroup && passedChoice ? passedGroupId : null,
    );
    void run(
      'passed',
      () => sendWithActionKey(keys.current, 'passed', body, (key) => api.epStu07(body, { idempotencyKey: key })),
      (answer) => {
        if (skippedForAppNo(answer)) {
          setPassedNoAppNo(true);
          return;
        }
        // The sheet's title confirms the save when it shows the outcome; a toast would cover the sentence.
        const outcome = passedOutcome(answer, name);
        if (outcome) {
          setPassedResult(outcome);
        } else {
          toast.success('Marked as passed.');
          setPassedOpen(false);
        }
        studentRefresh();
        void queryClient.invalidateQueries({ queryKey: ['b', branchSlug, 'groups'] });
        void queryClient.invalidateQueries({ queryKey: ['b', branchSlug, 'alerts'] });
      },
      (err) => onSaveFailure(err, { fields: (f) => setPassedError(f.passed_on) }),
    );
  }

  function openLearnersDate() {
    setLearnersDate(student?.learners_test_date ?? today);
    setLearnersError(undefined);
    setLearnersOpen(true);
  }

  // EP-STU-21, Idem (BR-STU-21, D-106). No soft rule. Setting the date moves Enrolled to Learner's applied.
  function saveLearnersDate() {
    const body = { student_ids: [studentId], learners_test_date: learnersDate };
    void run(
      'learnersDate',
      () =>
        sendWithActionKey(keys.current, 'learnersDate', body, (key) =>
          api.epStu21(body, { idempotencyKey: key }),
        ),
      (answer) => {
        setLearnersOpen(false);
        if (skippedForAppNo(answer)) toast.error(APP_NO_FIRST_TEXT);
        else if (answer.updated > 0) toast.success("Learner's test date saved");
        studentRefresh();
      },
      (err) => onSaveFailure(err, { fields: (f) => setLearnersError(f.learners_test_date) }),
    );
  }

  function openTestDate() {
    setTestDate(student?.test_date ?? today);
    setTestError(undefined);
    setTestOpen(true);
  }

  // EP-STU-08, Idem. `confirm` is sent only after "Continue anyway" (BR-GEN-04).
  function saveTestDate(confirm?: string[]) {
    const body = { student_ids: [studentId], test_date: testDate, ...(confirm ? { confirm } : {}) };
    void run(
      'testDate',
      () => sendWithActionKey(keys.current, 'testDate', body, (key) => api.epStu08(body, { idempotencyKey: key })),
      (answer) => {
        setTestOpen(false);
        setPendingConfirm(null);
        if (skippedForAppNo(answer)) toast.error(APP_NO_FIRST_TEXT);
        else if (answer.updated > 0) toast.success('Test date saved.');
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
      () => sendWithActionKey(keys.current, 'discount', body, (key) => api.epStu17(studentId, body, { idempotencyKey: key })),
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
  function openStage() {
    setStageValue(student?.stage ?? 'enrolled');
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
      openPassed();
      return;
    }
    const body = built.body;
    void run(
      'stage',
      () => api.epStu04(studentId, body),
      () => {
        setStageOpen(false);
        toast.success('Stage changed');
        studentRefresh();
      },
      (err) =>
        onSaveFailure(err, {
          fields: (f) => setStageErrors({ licenceNo: f.licence_no, licenceIssuedOn: f.licence_issued_on }),
        }),
    );
  }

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
            {hasLicence ? <Badge label={stage.label} tone={stage.tone} /> : null}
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

      {hasClasses ? (
        <Card>
          <View style={styles.classRow}>
            {progress ? (
              <Ring completed={progress.completed_classes} total={progress.total_classes} size="md" />
            ) : (
              <Skeleton width={64} height={64} circle />
            )}
            {progress ? (
              <Text style={styles.progressLabel} maxFontSizeMultiplier={1.3}>
                {PROGRESS_LABEL[progress.class_status]}
              </Text>
            ) : null}
          </View>
          <Button
            label="Open class counter"
            variant="secondary"
            size="md"
            fullWidth
            onPress={() => router.push(`/(staff)/students/${studentId}/classes`)}
          />
        </Card>
      ) : null}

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

      {archived ? null : (
        <View style={styles.actions}>
          {balance > 0 ? (
            <Button
              label="Record payment"
              variant="primary"
              size="md"
              fullWidth
              disabled={saveDisabled}
              onPress={() => router.push(`/(staff)/students/${studentId}/pay`)}
            />
          ) : null}
          {balance > 0 ? (
            <Button
              label="Send balance reminder"
              variant="secondary"
              size="md"
              fullWidth
              disabled={saveDisabled}
              loading={busy === 'remind'}
              onPress={sendReminder}
            />
          ) : null}
          <Button
            label="Give discount"
            variant="secondary"
            size="md"
            fullWidth
            disabled={saveDisabled}
            onPress={openDiscount}
          />
          {hasLicence && student.learners_passed_on === null ? (
            <Button
              label="Mark learner's test passed"
              variant="secondary"
              size="md"
              fullWidth
              disabled={saveDisabled}
              onPress={openPassed}
            />
          ) : null}
          {hasLicence && student.learners_passed_on === null ? (
            <Button
              label="Set learner's test date"
              variant="secondary"
              size="md"
              fullWidth
              disabled={saveDisabled}
              onPress={openLearnersDate}
            />
          ) : null}
          {hasLicence ? (
            <Button
              label="Set test date"
              variant="secondary"
              size="md"
              fullWidth
              disabled={saveDisabled}
              onPress={openTestDate}
            />
          ) : null}
          {hasLicence ? (
            <Button
              label="Change stage"
              variant="secondary"
              size="md"
              fullWidth
              disabled={saveDisabled}
              onPress={openStage}
            />
          ) : null}
          <Button
            label="Edit details"
            variant="secondary"
            size="md"
            fullWidth
            onPress={() => router.push(`/(staff)/students/${studentId}/edit`)}
          />
        </View>
      )}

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
            passedResult === null && (passedOn !== today || passedPick !== undefined),
            () => setPassedOpen(false),
            busy !== null,
          )
        }
        title={passedResult ? 'Marked as passed' : "Mark learner's test passed"}
        footer={
          passedResult ? (
            <Button label="Done" fullWidth onPress={() => setPassedOpen(false)} />
          ) : (
            <Button
              label="Confirm"
              fullWidth
              // The group is shown first, so the pass is not saved while it is still being found.
              disabled={saveDisabled || (showPassedGroup && passedGroupsQuery.isLoading)}
              loading={busy === 'passed'}
              onPress={savePassed}
            />
          )
        }
      >
        {passedResult ? (
          passedResult.warn ? (
            <Banner tone="warning" message={passedResult.text} />
          ) : (
            <Text style={styles.sheetText} maxFontSizeMultiplier={1.3}>
              {passedResult.text}
            </Text>
          )
        ) : (
          <>
            {passedNoAppNo ? <Banner tone="warning" message={APP_NO_FIRST_TEXT} /> : null}
            <DateField
              label="Learner's test passed on"
              required
              value={passedOn}
              onChange={(next) => {
                setPassedOn(next);
                // A new date has its own group: the choice returns to the suggestion.
                setPassedPick(undefined);
              }}
              maximumDate={today}
              error={passedError}
            />
            {passedAlreadyIn ? (
              <Text style={styles.sheetText} maxFontSizeMultiplier={1.3}>
                {`Already in ${passedAlreadyIn.name}.`}
              </Text>
            ) : passedGender === null ? (
              <Text style={styles.sheetText} maxFontSizeMultiplier={1.3}>
                {NO_GENDER_LINE}
              </Text>
            ) : passedDateOk ? (
              <PassedGroupField
                label="WhatsApp group"
                choice={passedChoice}
                loadFailed={passedGroupsQuery.isError}
                value={passedGroupId}
                onChange={setPassedPick}
              />
            ) : null}
          </>
        )}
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
        title="Set learner's test date"
        footer={
          <Button
            label="Confirm"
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
        title="Set test date"
        footer={
          <Button
            label="Confirm"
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
            label="Save"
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
        title="Change stage"
        footer={
          <Button
            label="Save"
            fullWidth
            disabled={saveDisabled}
            loading={busy === 'stage'}
            onPress={saveStage}
          />
        }
      >
        <View style={styles.chipRow} accessibilityRole="radiogroup">
          {STAGE_PICK.map((value) => (
            <KindChip
              key={value}
              label={
                value === 'test_scheduled'
                  ? stageBadge({ ...student, stage: value }).label
                  : STAGE_LABEL[value]
              }
              selected={stageValue === value}
              onPress={() => setStageValue(value)}
            />
          ))}
        </View>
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
  classRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[4],
  },
  progressLabel: {
    flex: 1,
    fontFamily: fontFamily.sans,
    fontSize: typeScale.body.sizePhone,
    color: colors.textSecondary,
  },
  actions: {
    gap: space[2],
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
