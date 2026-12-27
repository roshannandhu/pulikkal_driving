import {
  ApiError,
  STAGE_LABELS,
  categoryHasLicence,
  cleanIndianPhone,
  formatDate,
  formatINR,
  previousStage,
  todayIST,
  toPaise,
  type ClassEntry,
  type ConfirmItem,
  type LicenceStep,
  type Student,
  type StudentLite,
} from '@pulikkal/shared';
import { colors, radius, space, typeScale } from '@pulikkal/shared/tokens';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, FlatList, Image, Linking, StyleSheet, Text, View } from 'react-native';
import { api, handleMobileApiError, refreshInstructorPermissions } from '../api';
import { sendWithActionKey, type ActionKeyMap } from '../lib/action-key';
import { useBackFallback, useGoBack } from '../lib/back-navigation';
import { useIsOffline } from '../lib/online';
import {
  UNDONE_TEXT,
  backConfirmText,
  instructorBackBody,
  instructorStepBody,
  issuedConfirmText,
  stepHasUndo,
  stepSavedText,
  type StepErrors,
} from '../lib/licence-step';
import { buildProgressBody, progressBlockText, type Stage } from '../lib/progress';
import { hapticError, hapticSuccess } from '../motion/haptics';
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
import { Chip, NOT_ALLOWED, NOT_ASSIGNED } from './ClassesCard';
import { StudentActionCards, type MoreItem } from './StudentActionCards';

type Viewer = 'instructor' | 'staff';
type SaveKind = 'collect' | 'progress' | 'back';

// Texts from docs/10 (MOB-CLASS-TAP) and docs/09 (SCR-MY-STUDENTS).
const TEST_BEFORE_30_TEXT =
  "The test is less than 30 days after the learner's test, or no pass date is recorded. Save anyway?";
// The order of the stage diagram in docs/04; the names are the one copy of `packages/shared` (D-116).
const STAGE_CHOICES = Object.keys(STAGE_LABELS) as Stage[];
// Undo was pressed while another save was on its way: nothing was sent, and the toast says so.
const NOT_UNDONE = 'Not undone. Use "Go back one step" in More.';
const ARCHIVED_NOTE = 'This student is archived. Ask the office.';

function isFull(student: Student | StudentLite): student is Student {
  return 'money' in student;
}

// Texts of docs/09 (SCR-MY-STUDENTS drawer). An opening row uses the glossary term of docs/00.
function historyKind(entry: ClassEntry): string {
  if (entry.kind === 'class') return `Class ${entry.count_after} completed`;
  if (entry.kind === 'reduce') return 'Reduced by 1';
  if (entry.kind === 'correction') return `Correction ${entry.delta > 0 ? '+' : ''}${entry.delta}`;
  return 'Opening figure';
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
  const queryClient = useQueryClient();
  const branchSlug = getCurrentBranchSlug() ?? '';
  const offline = useIsOffline();
  const isInstructor = viewer === 'instructor';
  const backFallback = isInstructor ? '/(instructor)/(tabs)' : `/(staff)/students/${studentId}`;
  const goBack = useGoBack(backFallback);
  useBackFallback(backFallback);
  // BR-STU-18, D-093: a control whose switch is off is not drawn. Staff and the owner have no switches.
  const { instructor } = useSession();
  const today = todayIST();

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

  const [archivedNow, setArchivedNow] = useState(false);
  const [busy, setBusy] = useState<SaveKind | null>(null);
  const [collectOpen, setCollectOpen] = useState(false);
  const [amountText, setAmountText] = useState('');
  const [method, setMethod] = useState<'cash' | 'upi'>('cash');
  const [reference, setReference] = useState('');
  const [amountError, setAmountError] = useState<string>();
  const [referenceError, setReferenceError] = useState<string>();
  const [progressOpen, setProgressOpen] = useState(false);
  // The next step the Progress sheet was opened for, or that was tapped; null is "Change step by hand".
  const [stepMode, setStepMode] = useState<LicenceStep | null>(null);
  const [backOpen, setBackOpen] = useState(false);
  // The API refused a step with APP_NO_REQUIRED: the Licence card says so until the screen is opened again.
  const [appNoMissing, setAppNoMissing] = useState(false);
  const [stageValue, setStageValue] = useState<Stage>('enrolled');
  const [passedOn, setPassedOn] = useState(today);
  const [testDate, setTestDate] = useState('');
  const [licenceNo, setLicenceNo] = useState('');
  const [issuedOn, setIssuedOn] = useState(today);
  const [progressErrors, setProgressErrors] = useState<StepErrors>({});
  const [progressConfirm, setProgressConfirm] = useState<ConfirmItem[] | null>(null);
  // A refusal that leaves the sheet open with a warning banner (APP_NO_REQUIRED, D-105).
  const [progressBlock, setProgressBlock] = useState<string | null>(null);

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
    goBack();
  }, [goBack]);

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
    // docs/10 MOB-CLASS-TAP: FORBIDDEN on Take payment or a licence step means the switch was turned
    // off: say so, read EP-AUTH-04 again, and the control disappears (D-093).
    if (err instanceof ApiError && err.code === 'FORBIDDEN' && handlers.kind) {
      setCollectOpen(false);
      setProgressOpen(false);
      setBackOpen(false);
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
        if (code === 'AMOUNT_EXCEEDS_BALANCE') refreshAll();
        toast.error(message);
      },
    });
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

  // EP-STU-18, Idem (BR-STU-17, D-092): the instructor sets the stage of an own student. A student who is
  // past (the licence is issued) leaves the list, so the screen goes back.
  // With a step (D-116) the sheet asks only what that step needs; without one it is "Change step by hand".
  function openProgress(step: LicenceStep | null) {
    setStepMode(step);
    setStageValue(step?.stage ?? student?.stage ?? 'enrolled');
    setPassedOn(today);
    setTestDate(student?.test_date ?? '');
    setLicenceNo('');
    setIssuedOn(today);
    setProgressErrors({});
    setProgressConfirm(null);
    setProgressBlock(null);
    setProgressOpen(true);
  }

  // The next-step button of the Licence card: a step that asks nothing is saved on the tap.
  function onStep(step: LicenceStep) {
    if (step.asks !== 'none') {
      openProgress(step);
      return;
    }
    setStepMode(step);
    saveProgress(undefined, step);
  }

  // `tapped` is the step saved on the tap: `stepMode` is not set yet in that same press.
  function saveProgress(confirm?: string[], tapped?: LicenceStep) {
    const step = tapped ?? stepMode;
    const fields = { passedOn, testDate, licenceNo, licenceIssuedOn: issuedOn };
    const built = step
      ? instructorStepBody(step, fields, today, confirm)
      : buildProgressBody({ stage: stageValue, ...fields }, today, confirm);
    if ('errors' in built) {
      setProgressErrors(built.errors);
      return;
    }
    setProgressErrors({});
    setProgressBlock(null);
    const body = built.body;
    const from = student?.stage;
    const name = student?.name ?? '';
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
        // The pass does not touch groups (D-113). Undo for a next step, never for Licence issued (D-116).
        if (step && from && stepHasUndo(step, 'instructor')) {
          toast.success(stepSavedText(step.label, name), { label: 'Undo', onPress: () => sendBack(from) });
        } else {
          toast.success(step ? stepSavedText(step.label, name) : 'Progress saved');
        }
        setProgressOpen(false);
        if (answer.past) goBackOnce();
      },
      (err) => {
        setProgressConfirm(null);
        // docs/10 MOB-CLASS-TAP: no application number, so nothing is saved; an instructor cannot type
        // the number (BR-STU-17, D-105). The sheet stays open with the banner; a step saved on the tap
        // has no sheet, so it is a toast. The Licence card then shows the blocked state (D-116).
        const block = err instanceof ApiError ? progressBlockText(err.code) : null;
        if (block) {
          hapticError();
          setAppNoMissing(true);
          if (tapped) {
            toast.error(block);
          } else {
            setProgressBlock(block);
            setProgressOpen(true);
          }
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
              testDate: f.test_date,
              licenceNo: f.licence_no,
              licenceIssuedOn: f.licence_issued_on,
            }),
        });
      },
    );
  }

  // Undo, and "Go back one step" (D-116): EP-STU-18 with the stage before. A failure is shown.
  function sendBack(back: Stage) {
    if (inFlight.current) {
      toast.error(NOT_UNDONE);
      return;
    }
    const body = instructorBackBody(back);
    void save(
      'back',
      () =>
        sendWithActionKey(keys.current, 'back', body, (key) =>
          api.epStu18(studentId, body, { idempotencyKey: key }),
        ),
      () => {
        setBackOpen(false);
        refreshAll();
        toast.success(UNDONE_TEXT);
      },
      (err) => {
        setBackOpen(false);
        onSaveFailure(err, { kind: 'back' });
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
  const total = progress.total_classes;
  const balance = isFull(student) ? student.money.balance_paise : student.balance_paise;
  const archived = archivedNow || full?.status === 'archived';
  const saving = busy !== null;
  const saveDisabled = offline || archived || saving;
  const digits = cleanIndianPhone(student.whatsapp);
  const amountPaise = toPaise(amountText);
  const canCollect = isInstructor && balance > 0 && Boolean(instructor?.collect_fees);
  const canUpdateProgress = isInstructor && categoryHasLicence(student.category);
  const stepBack = previousStage(student.stage);
  // More (D-116). "Go back one step" is hidden at Enrolled.
  const more: MoreItem[] = canUpdateProgress
    ? [
        ...(stepBack ? [{ label: 'Go back one step', onPress: () => setBackOpen(true) }] : []),
        { label: 'Change step by hand', onPress: () => openProgress(null) },
      ]
    : [];
  const issuing = stepMode?.stage === 'licence_issued';
  const progressDirty = (stepMode === null && stageValue !== student.stage) || licenceNo.trim() !== '' || testDate !== (student.test_date ?? '');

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

            <StudentActionCards
              classes={{
                studentId,
                viewer,
                student,
                progress,
                ring: 'lg',
                onArchived: () => setArchivedNow(true),
                onForbidden: goBackOnce,
              }}
              payment={{ balancePaise: balance, onTake: canCollect ? openCollect : undefined }}
              licence={
                canUpdateProgress
                  ? {
                      role: 'instructor',
                      student: {
                        category: student.category,
                        stage: student.stage,
                        test_date: student.test_date,
                        licence_app_no: appNoMissing ? null : undefined,
                      },
                      onStep,
                      savingStage: busy === 'progress' && !progressOpen ? stepMode?.stage : null,
                    }
                  : null
              }
              more={more}
              disabled={saveDisabled}
            />
          </View>
        }
      />

      <Sheet
        visible={collectOpen}
        onClose={() =>
          closeUnlessDirty(amountText.trim() !== '' || reference.trim() !== '', () => setCollectOpen(false))
        }
        title={`Take payment from ${student.name}`}
        footer={
          <Button
            label={amountPaise ? `Save ${formatINR(amountPaise)}` : 'Save payment'}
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
        visible={progressOpen}
        onClose={() => closeUnlessDirty(progressDirty, () => setProgressOpen(false))}
        title={stepMode ? stepMode.label : `Progress of ${student.name}`}
        footer={
          <>
            <Button
              label={issuing ? 'Mark as issued' : 'Save step'}
              fullWidth
              disabled={saveDisabled}
              loading={busy === 'progress'}
              onPress={() => saveProgress()}
            />
            {issuing ? (
              <Button
                label="Go back"
                variant="secondary"
                fullWidth
                onPress={() => closeUnlessDirty(false, () => setProgressOpen(false))}
              />
            ) : null}
          </>
        }
      >
        {progressBlock ? <Banner tone="warning" message={progressBlock} /> : null}
        {stepMode ? null : (
          <View style={styles.chipRow} accessibilityRole="radiogroup">
            {STAGE_CHOICES.map((value) => (
              <Chip
                key={value}
                label={STAGE_LABELS[value]}
                selected={stageValue === value}
                onPress={() => setStageValue(value)}
              />
            ))}
          </View>
        )}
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
        {stageValue === 'test_scheduled' ? (
          <DateField
            label="Test date"
            required={stepMode !== null}
            value={testDate}
            onChange={(date) => {
              setTestDate(date);
              setProgressErrors((current) => ({ ...current, testDate: undefined }));
            }}
            error={progressErrors.testDate}
          />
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
              {issuing ? issuedConfirmText(student.name) : `${student.name} will leave your list.`}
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
        visible={backOpen}
        onClose={() => closeUnlessDirty(false, () => setBackOpen(false))}
        title="Go back one step"
        footer={
          <>
            <Button
              label="Move back"
              fullWidth
              disabled={saveDisabled || stepBack === null}
              loading={busy === 'back'}
              onPress={() => stepBack && sendBack(stepBack)}
            />
            <Button
              label="Go back"
              variant="secondary"
              fullWidth
              onPress={() => closeUnlessDirty(false, () => setBackOpen(false))}
            />
          </>
        }
      >
        <Text style={styles.sheetText} maxFontSizeMultiplier={1.3}>
          {stepBack ? backConfirmText(student.name, stepBack) : ''}
        </Text>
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
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[2],
    justifyContent: 'center',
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
  qr: {
    alignItems: 'center',
    gap: space[2],
  },
  qrImage: {
    width: 240,
    height: 240,
  },
});
