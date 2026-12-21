import {
  ApiError,
  cleanIndianPhone,
  formatDate,
  formatINR,
  todayIST,
  type ConfirmItem,
  type EpPay07Response,
  type LearnersPassedResponse,
  type Method,
  type Payment,
  type Student,
  type StudentDetailResponse,
  type StudentDocument,
} from '@pulikkal/shared';
import { colors, radius, space, typeScale } from '@pulikkal/shared/tokens';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState, type ReactNode } from 'react';
import { Alert, Image, Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import { api, handleMobileApiError } from '../../../../src/api';
import { sendWithActionKey, type ActionKeyMap } from '../../../../src/lib/action-key';
import { useIsOffline } from '../../../../src/lib/online';
import { choosePhoto, isTooLarge, takePhoto, toUploadBlob, type PickResult } from '../../../../src/lib/image';
import { CountUpText } from '../../../../src/motion/CountUpText';
import { hapticError } from '../../../../src/motion/haptics';
import { PressScale } from '../../../../src/motion/PressScale';
import { HistoryRow, PROGRESS_LABEL, blobToDataUri } from '../../../../src/screens/ClassTapScreen';
import { getCurrentBranchSlug } from '../../../../src/session';
import { ActionIconButton } from '../../../../src/ui/ActionIcons';
import { Badge, type BadgeTone } from '../../../../src/ui/Badge';
import { Banner } from '../../../../src/ui/Banner';
import { Button } from '../../../../src/ui/Button';
import { Card } from '../../../../src/ui/Card';
import { DateField } from '../../../../src/ui/DateField';
import { EmptyState } from '../../../../src/ui/EmptyState';
import { fontFamily } from '../../../../src/ui/fonts';
import { Ring } from '../../../../src/ui/Ring';
import { Sheet } from '../../../../src/ui/Sheet';
import { Skeleton } from '../../../../src/ui/Skeleton';
import { toast } from '../../../../src/ui/Toast';

type Tab = 'payments' | 'classes' | 'documents';
type SaveKind = 'remind' | 'passed' | 'testDate' | 'document';

// Texts of docs/09 (SCR-STUDENT-PROFILE, SCR-DUES, SCR-STUDENTS) where docs/10 names none; docs/10 texts otherwise.
const TEST_BEFORE_30_TEXT =
  "The test is less than 30 days after the learner's test, or no pass date is recorded. Save anyway?";
const NO_PAYMENTS = 'No payments yet.';
const NO_CLASSES = 'No classes marked yet. Press +1 class after the first class.';
const NO_DOCUMENTS = 'No documents yet.';
const NO_CONNECTION = 'No internet connection';
// docs/09 SCR-STUDENT-PROFILE: the file texts and the toast; docs/10 section 7: the reason.
const TOO_LARGE_TEXT = 'The file is larger than 5 MB.';
const FILE_TYPE_TEXT = 'Use a photo (JPG, PNG, WebP) or a PDF.';
const DOCUMENT_ADDED = 'Document added.';
// docs/10 MOB-TXN-FORM (photo failure text), used when the camera or the resize fails.
const PHOTO_FAILED = 'Photo could not be uploaded';
const PERMISSION_REASON = 'To photograph bills and documents';
const DOC_KINDS: StudentDocument['kind'][] = ['photo', 'id_proof', 'address_proof', 'learners_licence', 'medical', 'other'];

const TABS: { key: Tab; label: string }[] = [
  { key: 'payments', label: 'Payments' },
  { key: 'classes', label: 'Classes' },
  { key: 'documents', label: 'Documents' },
];

// BR-FEE-08 labels; the API sends the status, the app only names it (docs/07 section 8 tones).
const PAYMENT_STATUS: Record<Student['money']['payment_status'], { label: string; tone: BadgeTone }> = {
  no_fee: { label: 'No fee', tone: 'neutral' },
  paid: { label: 'Paid', tone: 'success' },
  partial: { label: 'Partially paid', tone: 'warning' },
  pending: { label: 'Pending', tone: 'danger' },
};

// docs/07 section 8: the category word beside the L-plate.
const CATEGORY_BADGE: Record<Student['category'], { label: string; tone: BadgeTone }> = {
  learning: { label: 'Learning', tone: 'neutral' },
  licence_only: { label: 'Licence Only', tone: 'dark' },
};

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

// docs/10 MOB-PAYMENT-FORM methods; docs/09 SCR-STUDENT-PROFILE document kinds.
const METHOD_LABEL: Record<Method, string> = { cash: 'Cash', upi: 'UPI', bank: 'Bank', other: 'Other' };
const DOC_KIND_LABEL: Record<StudentDocument['kind'], string> = {
  photo: 'Photo',
  id_proof: 'ID proof',
  address_proof: 'Address proof',
  learners_licence: "Learner's licence",
  medical: 'Medical certificate',
  other: 'Other',
};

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

// docs/09 SCR-DUES toast by result for the same EP-PAY-07 answer.
function reminderText(message: EpPay07Response['message'], name: string): string {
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

// docs/10 MOB-STUDENT-PROFILE toasts. A missing gender uses the docs/09 sentence (see the step report).
function passedText(answer: LearnersPassedResponse): string | null {
  const placed = answer.placed[0];
  if (placed) return `Added to ${placed.group.name}, invite queued`;
  const unplaced = answer.unplaced[0];
  if (unplaced?.reason === 'no_gender') return 'Passed. Gender is missing, so no group was chosen.';
  if (unplaced) return 'Passed. No group covers this date';
  return null;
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

// docs/10: image documents load from EP-FILE-02 with the bearer header; a PDF shows "Open on the web app".
function DocumentRow({ studentId, doc }: { studentId: number; doc: StudentDocument }) {
  const branchSlug = getCurrentBranchSlug() ?? '';
  const isImage = doc.mime.startsWith('image/');
  const picture = useQuery({
    queryKey: ['b', branchSlug, 'student', studentId, 'document', doc.key],
    queryFn: async () => blobToDataUri(await api.epFile02(doc.key)),
    enabled: isImage,
  });
  return (
    <View style={styles.listRow}>
      {isImage && picture.data ? (
        <Image source={{ uri: picture.data }} style={styles.thumb} accessibilityLabel={doc.file_name} />
      ) : isImage && picture.isPending ? (
        <Skeleton width={64} height={64} />
      ) : null}
      <View style={styles.listText}>
        <Text style={styles.rowTitle} maxFontSizeMultiplier={1.3}>
          {DOC_KIND_LABEL[doc.kind]}
        </Text>
        <Text style={styles.rowMeta} maxFontSizeMultiplier={1.3}>
          {doc.file_name} · {formatDate(doc.created_at)} · {doc.created_by_name}
        </Text>
        {isImage ? null : (
          <Text style={styles.rowMeta} maxFontSizeMultiplier={1.3}>
            Open on the web app
          </Text>
        )}
      </View>
    </View>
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
  const [testOpen, setTestOpen] = useState(false);
  const [testDate, setTestDate] = useState(today);
  const [testError, setTestError] = useState<string>();
  const [pendingConfirm, setPendingConfirm] = useState<ConfirmItem[] | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [addKind, setAddKind] = useState<StudentDocument['kind']>('photo');
  const [cameraDenied, setCameraDenied] = useState(false);

  const inFlight = useRef(false);
  const keys = useRef<ActionKeyMap>(new Map());

  const studentKey = ['b', branchSlug, 'student', studentId] as const;
  const studentQuery = useQuery({
    queryKey: studentKey,
    queryFn: () => api.epStu03(studentId),
    enabled: Boolean(branchSlug),
  });
  const student = fullStudent(studentQuery.data);
  const isLearning = student?.category === 'learning';

  const classesQuery = useQuery({
    queryKey: [...studentKey, 'classes'],
    queryFn: () => api.epCls01(studentId),
    enabled: Boolean(branchSlug) && isLearning === true,
  });
  const paymentsQuery = useQuery({
    queryKey: [...studentKey, 'payments'],
    queryFn: () => api.epPay01({ student_id: String(studentId), opening: 'yes' }),
    enabled: Boolean(branchSlug) && tab === 'payments',
  });
  const documentsQuery = useQuery({
    queryKey: [...studentKey, 'documents'],
    queryFn: () => api.epStu11(studentId),
    enabled: Boolean(branchSlug) && tab === 'documents',
  });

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
  const digits = cleanIndianPhone(student.whatsapp);
  const balance = student.money.balance_paise;
  const stage = stageBadge(student);
  const category = CATEGORY_BADGE[student.category];
  const paymentStatus = PAYMENT_STATUS[student.money.payment_status];
  const progress = classesQuery.data?.progress;
  const visibleTabs = isLearning ? TABS : TABS.filter((item) => item.key !== 'classes');

  function studentRefresh() {
    void queryClient.invalidateQueries({ queryKey: studentKey });
    void queryClient.invalidateQueries({ queryKey: ['b', branchSlug, 'students'] });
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
        FILE_TOO_LARGE: TOO_LARGE_TEXT,
        FILE_TYPE: FILE_TYPE_TEXT,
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
    setPassedOpen(true);
  }

  // EP-STU-07, Idem.
  function savePassed() {
    const body = { student_ids: [studentId], passed_on: passedOn };
    void run(
      'passed',
      () => sendWithActionKey(keys.current, 'passed', body, (key) => api.epStu07(body, { idempotencyKey: key })),
      (answer) => {
        setPassedOpen(false);
        const text = passedText(answer);
        if (text) {
          if (answer.placed.length > 0) toast.success(text);
          else toast.info(text);
        }
        studentRefresh();
      },
      (err) => onSaveFailure(err, { fields: (f) => setPassedError(f.passed_on) }),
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
        if (answer.updated > 0) toast.success('Test date saved.');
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

  function openAddDocument() {
    setCameraDenied(false);
    setAddOpen(true);
  }

  // EP-FILE-01, then EP-STU-12. docs/05 marks neither as Idem, so neither sends an Idempotency-Key.
  function addPicture(source: 'camera' | 'gallery') {
    const kind = addKind;
    const fileName = `${kind}-${today}.jpg`;
    void run(
      'document',
      async () => {
        let picked: PickResult;
        let blob: Blob;
        try {
          picked = source === 'camera' ? await takePhoto() : await choosePhoto();
          if (picked.kind === 'denied') {
            setCameraDenied(true);
            return null;
          }
          if (picked.kind === 'cancelled') return null;
          blob = await toUploadBlob(picked);
        } catch {
          toast.error(PHOTO_FAILED);
          return null;
        }
        if (isTooLarge(blob.size)) {
          toast.error(TOO_LARGE_TEXT);
          return null;
        }
        const uploaded = await api.epFile01(blob, 'document', fileName);
        return api.epStu12(studentId, { kind, key: uploaded.key, file_name: fileName });
      },
      (doc) => {
        if (!doc) return;
        setAddOpen(false);
        toast.success(DOCUMENT_ADDED);
        void queryClient.invalidateQueries({ queryKey: [...studentKey, 'documents'] });
      },
      (err) => onSaveFailure(err),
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
    if (tab === 'classes') {
      if (classesQuery.isError) return <LoadError error={classesQuery.error} onRetry={() => void classesQuery.refetch()} />;
      const data = classesQuery.data;
      if (!data) return <TabSkeleton />;
      if (data.items.length === 0) return <EmptyState message={NO_CLASSES} />;
      return data.items.map((entry) => (
        <HistoryRow key={entry.id} entry={entry} total={data.progress.total_classes} />
      ));
    }
    if (documentsQuery.isError) return <LoadError error={documentsQuery.error} onRetry={() => void documentsQuery.refetch()} />;
    const data = documentsQuery.data;
    if (!data) return <TabSkeleton />;
    if (data.items.length === 0) return <EmptyState message={NO_DOCUMENTS} />;
    return data.items.map((doc) => <DocumentRow key={doc.id} studentId={studentId} doc={doc} />);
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
            <Badge label={stage.label} tone={stage.tone} />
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
        <Detail label="Total fee" value={formatINR(student.money.total_fee_paise)} />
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

      {isLearning ? (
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
        <Detail label="Learner's test passed on" value={formatDate(student.learners_passed_on)} />
        <Detail label="Test date" value={formatDate(student.test_date)} />
        <Detail label="Group" value={student.group?.name ?? 'Not in a group'} />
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
          {student.learners_passed_on === null ? (
            <Button
              label="Mark learner's test passed"
              variant="secondary"
              size="md"
              fullWidth
              disabled={saveDisabled}
              onPress={openPassed}
            />
          ) : null}
          <Button
            label="Set test date"
            variant="secondary"
            size="md"
            fullWidth
            disabled={saveDisabled}
            onPress={openTestDate}
          />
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

      {tab === 'documents' && !archived ? (
        <Button
          label="Add document"
          variant="primary"
          size="md"
          fullWidth
          disabled={saveDisabled}
          onPress={openAddDocument}
        />
      ) : null}
      <View style={styles.tabBody}>{renderTab()}</View>

      <Sheet
        visible={passedOpen}
        onClose={() => closeSheet(passedOn !== today, () => setPassedOpen(false), busy !== null)}
        title="Mark learner's test passed"
        footer={
          <Button
            label="Confirm"
            fullWidth
            disabled={saveDisabled}
            loading={busy === 'passed'}
            onPress={savePassed}
          />
        }
      >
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
        visible={addOpen}
        onClose={() => closeSheet(false, () => setAddOpen(false), busy !== null)}
        title="Add document"
      >
        <Text style={styles.fieldLabel} maxFontSizeMultiplier={1.3}>
          Type
        </Text>
        <View style={styles.chipRow}>
          {DOC_KINDS.map((kind) => (
            <KindChip
              key={kind}
              label={DOC_KIND_LABEL[kind]}
              selected={addKind === kind}
              onPress={() => setAddKind(kind)}
            />
          ))}
        </View>
        <Text style={styles.sheetText} maxFontSizeMultiplier={1.3}>
          {PERMISSION_REASON}
        </Text>
        <Button
          label="Take photo"
          fullWidth
          disabled={saveDisabled}
          loading={busy === 'document'}
          onPress={() => addPicture('camera')}
        />
        <Button
          label="Choose photo"
          variant="secondary"
          fullWidth
          disabled={saveDisabled}
          onPress={() => addPicture('gallery')}
        />
        {cameraDenied ? (
          <Button
            label="Open phone settings"
            variant="ghost"
            fullWidth
            onPress={() => void Linking.openSettings().catch(() => undefined)}
          />
        ) : null}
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
  thumb: {
    width: 64,
    height: 64,
    borderRadius: radius.sm,
  },
  fieldLabel: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.label.sizePhone,
    fontWeight: '600',
    color: colors.text,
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
