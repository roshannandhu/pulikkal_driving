import {
  ApiError,
  addDays,
  balanceAfter,
  exceedsPaise,
  formatINR,
  recordPaymentRequestSchema,
  todayIST,
  toPaise,
  type Method,
  type RecordPaymentRequest,
  type RecordPaymentResponse,
  type Student,
} from '@pulikkal/shared';
import { colors, radius, space, typeScale } from '@pulikkal/shared/tokens';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack, useLocalSearchParams, usePreventRemove, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import {
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type HostInstance,
  type ScrollViewInstance,
} from 'react-native';
import { nonApiErrorText } from '../../../../src/lib/error-text';
import { api, handleMobileApiError } from '../../../../src/api';
import { sendWithActionKey, type ActionKeyMap } from '../../../../src/lib/action-key';
import { useBackFallback, useGoBack } from '../../../../src/lib/back-navigation';
import { useIsOffline } from '../../../../src/lib/online';
import { METHOD_LABEL } from '../../../../src/lib/receipt';
import { hapticError } from '../../../../src/motion/haptics';
import { PaymentSaved } from '../../../../src/motion/PaymentSaved';
import { PressScale } from '../../../../src/motion/PressScale';
import { blobToDataUri } from '../../../../src/screens/ClassTapScreen';
import { getCurrentBranchSlug } from '../../../../src/session';
import { Banner } from '../../../../src/ui/Banner';
import { Button } from '../../../../src/ui/Button';
import { Card } from '../../../../src/ui/Card';
import { DateField } from '../../../../src/ui/DateField';
import { EmptyState } from '../../../../src/ui/EmptyState';
import { Field } from '../../../../src/ui/Field';
import { fontFamily } from '../../../../src/ui/fonts';
import { Skeleton } from '../../../../src/ui/Skeleton';
import { toast } from '../../../../src/ui/Toast';

const METHODS: Method[] = ['cash', 'upi', 'bank', 'other'];
const MIN_PAYMENT_PAISE = 100;

function isFullStudent(val: unknown): val is Student {
  return Boolean(val && typeof val === 'object' && 'money' in val);
}

// MOB-PAYMENT-FORM (docs/10 §6, BR-FEE-02 to BR-FEE-05, BR-FEE-16, D-073, D-078, D-082, D-083, D-084).
export default function RecordPaymentScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const studentId = Number(id);
  const router = useRouter();
  const backFallback =
    Number.isFinite(studentId) && studentId > 0
      ? `/(staff)/students/${studentId}`
      : '/(staff)/(tabs)/payments';
  const goBack = useGoBack(backFallback);
  useBackFallback(backFallback);
  const queryClient = useQueryClient();
  const branchSlug = getCurrentBranchSlug() ?? '';
  const offline = useIsOffline();
  const today = todayIST();
  const threeDaysAgo = addDays(today, -3);

  const [amountText, setAmountText] = useState('');
  const [method, setMethod] = useState<Method>('cash');
  const [reference, setReference] = useState('');
  const [paidOn, setPaidOn] = useState(today);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [archivedNow, setArchivedNow] = useState(false);
  const [amountError, setAmountError] = useState<string>();
  const [referenceError, setReferenceError] = useState<string>();
  const [dateError, setDateError] = useState<string>();
  const [noteError, setNoteError] = useState<string>();
  const [saved, setSaved] = useState<{ answer: RecordPaymentResponse; playKey: number } | null>(null);

  const inFlight = useRef(false);
  const keys = useRef<ActionKeyMap>(new Map());
  const scrollRef = useRef<ScrollViewInstance>(null);
  const contentRef = useRef<HostInstance>(null);
  const noteWrapRef = useRef<HostInstance>(null);

  const studentQuery = useQuery({
    queryKey: ['b', branchSlug, 'student', studentId],
    queryFn: () => api.epStu03(studentId),
    enabled: Boolean(branchSlug) && Number.isFinite(studentId) && studentId > 0,
  });

  const settingsQuery = useQuery({
    queryKey: ['b', branchSlug, 'settings'],
    queryFn: () => api.epSet01(),
    enabled: Boolean(branchSlug),
  });

  const fileKey = settingsQuery.data?.payment_qr?.file_key ?? null;

  const qrQuery = useQuery({
    queryKey: ['b', branchSlug, 'payment-qr', fileKey],
    queryFn: async () => blobToDataUri(await api.epSet03()),
    enabled: Boolean(branchSlug) && method === 'upi' && fileKey !== null,
  });

  const student = studentQuery.data && isFullStudent(studentQuery.data.student)
    ? studentQuery.data.student
    : null;

  const dirty =
    saved === null &&
    (amountText.trim() !== '' || reference.trim() !== '' || note.trim() !== '' || paidOn !== today);

  const allowLeave = usePreventRemove(busy || dirty, ({ repeat }) => {
    if (busy) return;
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

  const openSavedReceipt = useCallback(() => {
    if (!saved) return;
    allowLeave();
    router.replace({
      pathname: '/(staff)/payments/[id]',
      params: {
        id: String(saved.answer.payment.id),
        msg: saved.answer.message,
        fresh: '1',
      },
    });
  }, [saved, allowLeave, router]);

  function scrollToNote() {
    const node = noteWrapRef.current;
    const content = contentRef.current;
    if (!node || !content) return;
    node.measureLayout(
      content,
      (_left, top) => scrollRef.current?.scrollTo({ y: Math.max(0, top - space[4]), animated: true }),
      () => undefined,
    );
  }

  const stack = <Stack.Screen options={{ headerTitle: 'Take payment' }} />;

  if (studentQuery.isLoading) {
    return (
      <View style={styles.loading}>
        {stack}
        <Skeleton height={28} width="60%" />
        <Skeleton height={44} width="50%" />
        <Skeleton height={64} />
        <Skeleton height={48} />
      </View>
    );
  }

  if (studentQuery.isError || !student) {
    const notFound = studentQuery.error instanceof ApiError && studentQuery.error.code === 'NOT_FOUND';
    return (
      <View style={styles.screen}>
        {stack}
        <EmptyState
          message={
            notFound
              ? 'Student not found'
              : studentQuery.error instanceof ApiError
                ? studentQuery.error.message
                : nonApiErrorText(studentQuery.error)
          }
          actionLabel={notFound ? 'Back' : 'Retry'}
          onAction={notFound ? goBack : () => void studentQuery.refetch()}
        />
      </View>
    );
  }

  if (saved) {
    return (
      <View style={styles.savedWrap}>
        {stack}
        <PaymentSaved playKey={saved.playKey} onDone={openSavedReceipt} />
        <Text style={styles.savedAmount} maxFontSizeMultiplier={1.3}>
          {formatINR(saved.answer.payment.amount_paise)} saved
        </Text>
        <Text style={styles.savedMeta} maxFontSizeMultiplier={1.3}>
          Receipt {saved.answer.payment.receipt_no}
        </Text>
      </View>
    );
  }

  const balance = student.money.balance_paise;
  const archived = archivedNow || student.status === 'archived';
  const hasNoBalance = balance <= 0;
  const amountPaise = toPaise(amountText);
  const halfBalance = Math.trunc(balance / 2);
  const showReference = method === 'upi' || method === 'bank';
  const needsBackdateNote = paidOn < threeDaysAgo;
  const remainingPreview =
    amountPaise !== null && amountPaise > 0 && !exceedsPaise(amountPaise, balance)
      ? balanceAfter(balance, amountPaise)
      : null;

  function fillPaise(paise: number) {
    setAmountText(formatINR(paise, { showSymbol: false }));
    setAmountError(undefined);
  }

  async function handleSave() {
    if (inFlight.current || busy || offline || archived || hasNoBalance) return;
    setAmountError(undefined);
    setReferenceError(undefined);
    setDateError(undefined);
    setNoteError(undefined);

    let hasErr = false;
    if (amountPaise === null || amountPaise < MIN_PAYMENT_PAISE) {
      setAmountError('Enter an amount of ₹1 or more.');
      hasErr = true;
    } else if (exceedsPaise(amountPaise, balance)) {
      const bal = formatINR(balance);
      setAmountError(`The amount is more than the balance of ${bal}. Enter ${bal} or less.`);
      hasErr = true;
    }

    if (paidOn > today) {
      setDateError('The date cannot be after today.');
      hasErr = true;
    } else if (paidOn < student!.enrol_date) {
      setDateError('The date cannot be before the enrolment date.');
      hasErr = true;
    }

    if (needsBackdateNote && note.trim() === '') {
      setNoteError('Add a note explaining why the date is more than 3 days back.');
      scrollToNote();
      hasErr = true;
    }

    if (hasErr || amountPaise === null) return;

    const trimmedRef = reference.trim();
    const trimmedNote = note.trim();
    const body: RecordPaymentRequest = {
      amount_paise: amountPaise,
      method,
      paid_on: paidOn,
      ...(showReference && trimmedRef !== '' ? { reference: trimmedRef } : {}),
      ...(trimmedNote !== '' ? { note: trimmedNote } : {}),
    };

    const parsed = recordPaymentRequestSchema.safeParse(body);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[issue.path.length - 1] ?? '');
        if (key === 'amount_paise') setAmountError('Enter an amount of ₹1 or more.');
        else if (key === 'reference') setReferenceError(issue.message);
        else if (key === 'paid_on') setDateError(issue.message);
        else if (key === 'note') setNoteError(issue.message);
        else toast.error(issue.message);
      }
      return;
    }

    inFlight.current = true;
    setBusy(true);
    try {
      const answer = await sendWithActionKey(keys.current, 'pay', body, (opts) =>
        api.epPay02(studentId, body, opts),
      );
      void queryClient.invalidateQueries({ queryKey: ['b', branchSlug, 'student', studentId] });
      void queryClient.invalidateQueries({ queryKey: ['b', branchSlug, 'students'] });
      void queryClient.invalidateQueries({ queryKey: ['b', branchSlug, 'payments'] });
      void queryClient.invalidateQueries({ queryKey: ['b', branchSlug, 'dues'] });
      void queryClient.invalidateQueries({ queryKey: ['b', branchSlug, 'dashboard'] });
      setSaved({ answer, playKey: Date.now() });
    } catch (err) {
      hapticError();
      handleMobileApiError(err, {
        onFieldErrors: (fields) => {
          if (fields.amount_paise) setAmountError(fields.amount_paise);
          if (fields.reference) setReferenceError(fields.reference);
          if (fields.paid_on) setDateError(fields.paid_on);
          if (fields.note) {
            setNoteError(fields.note);
            scrollToNote();
          }
        },
        onForbidden: () => {
          allowLeave();
          goBack();
        },
        onRuleError: (message, code) => {
          if (code === 'AMOUNT_EXCEEDS_BALANCE') {
            setAmountError(message);
            void studentQuery.refetch();
            return;
          }
          if (code === 'BACKDATE_NOTE_REQUIRED') {
            setNoteError(message);
            scrollToNote();
            return;
          }
          if (code === 'STUDENT_ARCHIVED') {
            setArchivedNow(true);
            return;
          }
          toast.error(message);
        },
      });
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  if (archived) {
    return (
      <View style={styles.screen}>
        {stack}
        <Banner message="Archived" tone="neutral" />
        <EmptyState
          message="This student is archived. Restore the student first."
          actionLabel="Back"
          onAction={goBack}
        />
      </View>
    );
  }

  if (hasNoBalance) {
    return (
      <View style={styles.screen}>
        {stack}
        <EmptyState
          message="This student has no balance to pay."
          actionLabel="Back"
          onAction={goBack}
        />
      </View>
    );
  }

  const saveLabel =
    amountPaise !== null && amountPaise >= MIN_PAYMENT_PAISE
      ? `Save ${formatINR(amountPaise)}`
      : 'Save payment';

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      {stack}
      <ScrollView
        ref={scrollRef}
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <View ref={contentRef} collapsable={false} style={styles.stack}>
          <Card>
            <Text style={styles.studentName} maxFontSizeMultiplier={1.3}>
              {student.name}
            </Text>
            <Text style={styles.studentCode} maxFontSizeMultiplier={1.3}>
              {student.code} · {student.licence_class}
            </Text>
            <Text style={styles.balanceBig} maxFontSizeMultiplier={1.3}>
              Balance {formatINR(balance)}
            </Text>
          </Card>

          <View style={styles.group}>
            <Text style={styles.label} maxFontSizeMultiplier={1.3}>
              Amount <Text style={styles.required}>*</Text>
            </Text>
            <View style={[styles.amountWrap, Boolean(amountError) && styles.amountWrapError]}>
              <Text style={styles.amountPrefix} maxFontSizeMultiplier={1.3}>
                ₹
              </Text>
              <TextInput
                value={amountText}
                onChangeText={(text) => {
                  setAmountText(text);
                  setAmountError(undefined);
                }}
                placeholder="0"
                placeholderTextColor={colors.textSubtle}
                keyboardType="decimal-pad"
                accessibilityLabel="Amount in rupees"
                maxFontSizeMultiplier={1.3}
                style={styles.amountInput}
              />
            </View>
            {amountError ? (
              <Text style={styles.errorText} accessibilityRole="alert" maxFontSizeMultiplier={1.3}>
                {amountError}
              </Text>
            ) : null}

            <View style={styles.chipRow}>
              <PressScale
                accessibilityRole="button"
                accessibilityLabel="Full balance"
                onPress={() => fillPaise(balance)}
                style={styles.quickChip}
              >
                <Text style={styles.quickChipText} maxFontSizeMultiplier={1.3}>
                  Full balance
                </Text>
              </PressScale>
              {halfBalance >= MIN_PAYMENT_PAISE ? (
                <PressScale
                  accessibilityRole="button"
                  accessibilityLabel="Half of balance"
                  onPress={() => fillPaise(halfBalance)}
                  style={styles.quickChip}
                >
                  <Text style={styles.quickChipText} maxFontSizeMultiplier={1.3}>
                    Half
                  </Text>
                </PressScale>
              ) : null}
            </View>

            {remainingPreview !== null ? (
              <Text style={styles.previewText} maxFontSizeMultiplier={1.3}>
                Balance after this payment: {formatINR(remainingPreview)}
              </Text>
            ) : null}
          </View>

          <View style={styles.group}>
            <Text style={styles.label} maxFontSizeMultiplier={1.3}>
              Method <Text style={styles.required}>*</Text>
            </Text>
            <View style={styles.chipRow}>
              {METHODS.map((item) => {
                const selected = method === item;
                return (
                  <PressScale
                    key={item}
                    accessibilityRole="radio"
                    accessibilityLabel={METHOD_LABEL[item]}
                    accessibilityState={{ checked: selected }}
                    onPress={() => setMethod(item)}
                    style={[styles.methodChip, selected && styles.methodChipOn]}
                  >
                    <Text
                      style={[styles.methodChipText, selected && styles.methodChipTextOn]}
                      maxFontSizeMultiplier={1.3}
                    >
                      {METHOD_LABEL[item]}
                    </Text>
                  </PressScale>
                );
              })}
            </View>
          </View>

          {method === 'upi' && fileKey !== null ? (
            <Card style={styles.qrCard}>
              {qrQuery.data ? (
                <Image
                  source={{ uri: qrQuery.data }}
                  style={styles.qrImage}
                  resizeMode="contain"
                  accessibilityLabel="Branch UPI QR code"
                />
              ) : (
                <Skeleton width={240} height={240} />
              )}
              <Text style={styles.qrCaption} maxFontSizeMultiplier={1.3}>
                Scan to pay
              </Text>
            </Card>
          ) : null}

          {showReference ? (
            <Field
              label="Reference"
              placeholder="UPI reference or cheque number"
              value={reference}
              onChangeText={(text) => {
                setReference(text);
                setReferenceError(undefined);
              }}
              error={referenceError}
              maxLength={60}
            />
          ) : null}

          <DateField
            label="Date"
            required
            value={paidOn}
            onChange={(iso) => {
              setPaidOn(iso);
              setDateError(undefined);
              setNoteError(undefined);
            }}
            minimumDate={student.enrol_date}
            maximumDate={today}
            error={dateError}
          />

          <View ref={noteWrapRef} collapsable={false}>
            <Field
              label="Note"
              required={needsBackdateNote}
              placeholder={
                needsBackdateNote
                  ? 'Why is this date more than 3 days back?'
                  : 'Optional note'
              }
              value={note}
              onChangeText={(text) => {
                setNote(text);
                setNoteError(undefined);
              }}
              error={noteError}
              multiline
              numberOfLines={2}
              maxLength={500}
              onFocus={scrollToNote}
            />
          </View>
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <Button
          label={saveLabel}
          variant="primary"
          size="lg"
          fullWidth
          loading={busy}
          disabled={offline || busy}
          onPress={() => void handleSave()}
          style={styles.saveBtn}
        />
      </View>
    </KeyboardAvoidingView>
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
  scroll: {
    flex: 1,
  },
  content: {
    padding: space[4],
    paddingBottom: space[8],
  },
  stack: {
    gap: space[4],
  },
  studentName: {
    fontFamily: fontFamily.sansBold,
    fontSize: typeScale.cardTitle.sizePhone,
    fontWeight: '700',
    color: colors.text,
  },
  studentCode: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.label.sizePhone,
    color: colors.textMuted,
    marginTop: 2,
  },
  balanceBig: {
    fontFamily: fontFamily.display,
    fontSize: 32,
    fontWeight: '700',
    color: colors.red,
    marginTop: space[2],
  },
  group: {
    gap: space[2],
  },
  label: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.label.sizePhone,
    fontWeight: '600',
    color: colors.text,
  },
  required: {
    color: colors.red,
  },
  amountWrap: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    paddingHorizontal: space[3],
  },
  amountWrapError: {
    borderColor: colors.red,
  },
  amountPrefix: {
    fontFamily: fontFamily.display,
    fontSize: 32,
    fontWeight: '700',
    color: colors.textMuted,
  },
  amountInput: {
    flex: 1,
    fontFamily: fontFamily.display,
    fontSize: 32,
    fontWeight: '700',
    color: colors.text,
    paddingVertical: space[2],
  },
  errorText: {
    fontFamily: fontFamily.sansMedium,
    fontSize: typeScale.caption.sizePhone,
    fontWeight: '500',
    color: colors.dangerText,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[2],
  },
  quickChip: {
    minHeight: 44,
    justifyContent: 'center',
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    paddingHorizontal: space[3],
  },
  quickChipText: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.label.sizePhone,
    fontWeight: '600',
    color: colors.text,
  },
  previewText: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.label.sizePhone,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  methodChip: {
    minHeight: 44,
    minWidth: 68,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    paddingHorizontal: space[3],
  },
  methodChipOn: {
    backgroundColor: colors.black,
    borderColor: colors.black,
  },
  methodChipText: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.body.sizePhone,
    fontWeight: '600',
    color: colors.text,
  },
  methodChipTextOn: {
    color: colors.white,
  },
  qrCard: {
    alignItems: 'center',
    gap: space[2],
  },
  qrImage: {
    width: 240,
    height: 240,
  },
  qrCaption: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.label.sizePhone,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  footer: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
    padding: space[4],
  },
  saveBtn: {
    minHeight: 56,
  },
  savedWrap: {
    flex: 1,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
    padding: space[6],
    gap: space[3],
  },
  savedAmount: {
    fontFamily: fontFamily.display,
    fontSize: 32,
    fontWeight: '700',
    color: colors.text,
  },
  savedMeta: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.body.sizePhone,
    color: colors.textSecondary,
  },
});
