import {
  ApiError,
  cleanIndianPhone,
  formatDate,
  formatINR,
  formatPhoneDisplay,
  jobStatusLabel,
  todayIST,
  type JobStatus,
  type Method,
  type Transaction,
} from '@pulikkal/shared';
import { colors, radius, space, typeScale } from '@pulikkal/shared/tokens';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack, usePreventRemove, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Linking,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { api, handleMobileApiError } from '../api';
import { sendWithActionKey, type ActionKeyMap } from '../lib/action-key';
import { useBackFallback, useGoBack } from '../lib/back-navigation';
import {
  CANCEL_JOB_TEXT,
  JOB_RULE_MESSAGES,
  JOB_STATUS_TONE,
  NO_KIND_TEXT,
  WEB_EDIT_TEXT,
  WRONG_STATUS_TEXT,
  activeKinds,
  buildJobBody,
  buildPaymentBody,
  emptyJobForm,
  feeTextOf,
  jobSteps,
  kindLabel,
  markAsLabel,
  mayMoveJob,
  mayTakePayment,
  paymentToast,
  reasonError,
  serverJobErrors,
  type JobErrors,
  type JobFormValues,
  type PaymentErrors,
} from '../lib/jobs';
import { useIsOffline } from '../lib/online';
import { METHOD_LABEL } from '../lib/receipt';
import { hapticError, hapticSuccess } from '../motion/haptics';
import { PressScale } from '../motion/PressScale';
import { SuccessCheck } from '../motion/SuccessCheck';
import { getCurrentBranchSlug } from '../session';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { DateField } from '../ui/DateField';
import { EmptyState } from '../ui/EmptyState';
import { Field } from '../ui/Field';
import { fontFamily } from '../ui/fonts';
import { Sheet } from '../ui/Sheet';
import { Skeleton } from '../ui/Skeleton';
import { toast } from '../ui/Toast';
import { Chip, ErrorText, GroupLabel } from './StudentFormScreen';
import { DetailRow } from './VehicleLog';

const METHODS: Method[] = ['cash', 'upi', 'bank', 'other'];

function MethodChips({ value, onChange }: { value: Method; onChange: (method: Method) => void }) {
  return (
    <View style={styles.chipWrap}>
      {METHODS.map((m) => (
        <Chip key={m} label={METHOD_LABEL[m]} selected={value === m} onPress={() => onChange(m)} />
      ))}
    </View>
  );
}

/**
 * MOB-JOB (docs/10 §6, BR-JOB-02 to BR-JOB-07, D-108): one component, two routes. Without `jobId` it
 * adds a job (`paperwork/new`); with it, it shows that job (`paperwork/[id]`).
 */
export function JobScreen({ jobId }: { jobId?: number }) {
  return jobId === undefined ? <JobAdd /> : <JobDetail jobId={jobId} />;
}

function JobAdd() {
  const router = useRouter();
  const goBack = useGoBack('/(staff)/paperwork');
  useBackFallback('/(staff)/paperwork');
  const queryClient = useQueryClient();
  const branchSlug = getCurrentBranchSlug() ?? '';
  const offline = useIsOffline();
  const today = todayIST();

  const [values, setValues] = useState<JobFormValues>(() => emptyJobForm(today));
  const [errors, setErrors] = useState<JobErrors>({});
  const [phase, setPhase] = useState<'idle' | 'saving' | 'saved'>('idle');
  const inFlight = useRef(false);
  const keys = useRef<ActionKeyMap>(new Map());
  const openTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (openTimer.current) clearTimeout(openTimer.current);
    };
  }, []);

  const settingsQuery = useQuery({
    queryKey: ['b', branchSlug, 'settings'],
    queryFn: () => api.epSet01(),
    enabled: Boolean(branchSlug),
  });
  const kinds = activeKinds(settingsQuery.data?.paperwork_kinds);

  const busy = phase === 'saving';
  const dirty =
    phase !== 'saved' &&
    (values.customerName.trim() !== '' ||
      values.phone.trim() !== '' ||
      values.vehicleNo.trim() !== '' ||
      values.kind !== null ||
      values.note.trim() !== '' ||
      values.payAmount.trim() !== '');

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

  function patch(next: Partial<JobFormValues>, cleared?: keyof JobErrors) {
    setValues((prev) => ({ ...prev, ...next }));
    if (cleared) setErrors((prev) => (prev[cleared] ? { ...prev, [cleared]: undefined } : prev));
  }

  async function submit() {
    if (inFlight.current || busy || offline) return;
    const built = buildJobBody(values, today, kinds);
    if ('errors' in built) {
      setErrors(built.errors);
      hapticError();
      return;
    }
    const body = built.body;
    setErrors({});
    inFlight.current = true;
    setPhase('saving');
    try {
      const saved = await sendWithActionKey(keys.current, 'job', body, (key) =>
        api.epJob02(body, { idempotencyKey: key }),
      );
      setPhase('saved');
      hapticSuccess();
      toast.success('Job saved');
      void queryClient.invalidateQueries({ queryKey: ['b', branchSlug, 'jobs'] });
      if (body.payment) {
        void queryClient.invalidateQueries({ queryKey: ['b', branchSlug, 'transactions'] });
        void queryClient.invalidateQueries({ queryKey: ['b', branchSlug, 'dashboard'] });
      }
      // The check is seen, then the job opens in place of the form.
      allowLeave();
      openTimer.current = setTimeout(() => {
        router.replace({ pathname: '/(staff)/paperwork/[id]', params: { id: String(saved.job.id) } });
      }, 350);
    } catch (err) {
      hapticError();
      setPhase('idle');
      handleMobileApiError(err, {
        onFieldErrors: (fields) => setErrors(serverJobErrors(fields)),
        onRuleError: (message, code) => {
          if (code === 'AMOUNT_EXCEEDS_BALANCE') setErrors({ payAmount: message });
          else toast.error(message);
        },
        onForbidden: () => {
          allowLeave();
          goBack();
        },
      });
    } finally {
      inFlight.current = false;
    }
  }

  const header = <Stack.Screen options={{ headerTitle: 'Add job' }} />;

  if (settingsQuery.isLoading) {
    return (
      <View style={styles.screen}>
        {header}
        <View style={styles.content}>
          <Skeleton height={56} />
          <Skeleton height={56} />
          <Skeleton height={90} />
        </View>
      </View>
    );
  }

  if (settingsQuery.isError || kinds.length === 0) {
    return (
      <View style={styles.screen}>
        {header}
        <View style={styles.content}>
          {settingsQuery.isError ? (
            <EmptyState
              message={
                settingsQuery.error instanceof ApiError
                  ? settingsQuery.error.message
                  : 'Could not load the kinds of paperwork.'
              }
              actionLabel="Retry"
              onAction={() => void settingsQuery.refetch()}
            />
          ) : (
            <EmptyState message={NO_KIND_TEXT} />
          )}
        </View>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      {header}
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {phase === 'saved' ? (
          <Card style={styles.savedCard}>
            <SuccessCheck size={28} />
            <Text style={styles.savedLabel} maxFontSizeMultiplier={1.3}>
              Job saved
            </Text>
          </Card>
        ) : null}

        <Field
          label="Customer name"
          required
          autoCapitalize="words"
          value={values.customerName}
          onChangeText={(text) => patch({ customerName: text }, 'customerName')}
          error={errors.customerName}
          maxLength={80}
        />
        <Field
          label="Phone"
          required
          prefix="+91"
          keyboardType="phone-pad"
          value={values.phone}
          onChangeText={(text) => patch({ phone: text }, 'phone')}
          error={errors.phone}
          maxLength={20}
        />
        <Field
          label="Vehicle number"
          autoCapitalize="characters"
          placeholder="Optional"
          value={values.vehicleNo}
          onChangeText={(text) => patch({ vehicleNo: text }, 'vehicleNo')}
          error={errors.vehicleNo}
        />

        <View style={styles.section}>
          <GroupLabel label="Kind" required />
          <View style={styles.chipWrap}>
            {kinds.map((kind) => (
              <Chip
                key={kind.code}
                label={kind.label}
                selected={values.kind === kind.code}
                onPress={() => {
                  // The agreed fee is filled with the kind's fee; it can be changed.
                  patch({ kind: kind.code, agreedFee: feeTextOf(kind) }, 'kind');
                  setErrors((prev) => ({ ...prev, agreedFee: undefined }));
                }}
              />
            ))}
          </View>
          {errors.kind ? <ErrorText message={errors.kind} /> : null}
        </View>

        <Field
          label="Agreed fee"
          required
          prefix="₹"
          keyboardType="decimal-pad"
          placeholder="0"
          value={values.agreedFee}
          onChangeText={(text) => patch({ agreedFee: text }, 'agreedFee')}
          error={errors.agreedFee}
        />
        <DateField
          label="Received on"
          required
          value={values.receivedOn}
          maximumDate={today}
          onChange={(next) => patch({ receivedOn: next }, 'receivedOn')}
          error={errors.receivedOn}
        />
        <Field
          label="Note"
          placeholder="Optional note"
          value={values.note}
          onChangeText={(text) => patch({ note: text }, 'note')}
          error={errors.note}
          multiline
          numberOfLines={3}
          maxLength={500}
        />

        <Card style={styles.section}>
          <Text style={styles.cardTitle} maxFontSizeMultiplier={1.3}>
            Payment now
          </Text>
          <Field
            label="Amount"
            prefix="₹"
            keyboardType="decimal-pad"
            placeholder="Optional"
            value={values.payAmount}
            onChangeText={(text) => patch({ payAmount: text }, 'payAmount')}
            error={errors.payAmount}
          />
          {values.payAmount.trim() !== '' ? (
            <MethodChips value={values.payMethod} onChange={(m) => patch({ payMethod: m })} />
          ) : null}
        </Card>
      </ScrollView>

      <View style={styles.footer}>
        <Button
          label={phase === 'saving' ? 'Saving…' : phase === 'saved' ? 'Job saved' : 'Save job'}
          variant="primary"
          fullWidth
          loading={busy}
          disabled={offline || busy || phase === 'saved'}
          onPress={() => void submit()}
        />
      </View>
    </KeyboardAvoidingView>
  );
}

type JobSheet =
  | { kind: 'more' }
  | { kind: 'pay' }
  | { kind: 'cancelJob' }
  | { kind: 'payment'; payment: Transaction; cancelStep: boolean };

function JobDetail({ jobId }: { jobId: number }) {
  useBackFallback('/(staff)/paperwork');
  const queryClient = useQueryClient();
  const branchSlug = getCurrentBranchSlug() ?? '';
  const offline = useIsOffline();
  const today = todayIST();

  const [sheet, setSheet] = useState<JobSheet | null>(null);
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState('');
  const [reasonText, setReasonText] = useState<string>();
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<Method>('cash');
  const [payDate, setPayDate] = useState(today);
  const [payErrors, setPayErrors] = useState<PaymentErrors>({});
  const [paidTick, setPaidTick] = useState(0);
  const inFlight = useRef(false);
  const keys = useRef<ActionKeyMap>(new Map());

  const settingsQuery = useQuery({
    queryKey: ['b', branchSlug, 'settings'],
    queryFn: () => api.epSet01(),
    enabled: Boolean(branchSlug),
  });
  const jobQuery = useQuery({
    queryKey: ['b', branchSlug, 'jobs', 'detail', jobId],
    queryFn: () => api.epJob03(jobId),
    enabled: Boolean(branchSlug) && Number.isInteger(jobId) && jobId > 0,
  });

  const header = <Stack.Screen options={{ headerTitle: 'Paperwork job' }} />;

  if (jobQuery.isLoading) {
    return (
      <View style={styles.screen}>
        {header}
        <View style={styles.content}>
          <Skeleton height={160} />
          <Skeleton height={90} />
          <Skeleton height={56} />
        </View>
      </View>
    );
  }

  if (jobQuery.isError || !jobQuery.data) {
    return (
      <View style={styles.screen}>
        {header}
        <View style={styles.content}>
          <EmptyState
            message={jobQuery.error instanceof ApiError ? jobQuery.error.message : 'Could not load this job.'}
            actionLabel="Retry"
            onAction={() => void jobQuery.refetch()}
          />
        </View>
      </View>
    );
  }

  const { job, payments } = jobQuery.data;
  const steps = jobSteps(job.status);
  const cancelled = job.status === 'cancelled';
  const phoneDigits = cleanIndianPhone(job.phone);

  function closeSheet() {
    if (busy) return;
    setSheet(null);
    setReason('');
    setReasonText(undefined);
    setPayErrors({});
  }

  function refreshAfter(money: boolean) {
    void queryClient.invalidateQueries({ queryKey: ['b', branchSlug, 'jobs'] });
    if (money) {
      void queryClient.invalidateQueries({ queryKey: ['b', branchSlug, 'transactions'] });
      void queryClient.invalidateQueries({ queryKey: ['b', branchSlug, 'dashboard'] });
    }
  }

  // One request at a time; the button stays disabled until the answer arrives.
  async function run(action: () => Promise<void>, onFieldErrors: (fields: Record<string, string>) => void) {
    if (inFlight.current || busy || offline) return;
    inFlight.current = true;
    setBusy(true);
    try {
      await action();
    } catch (err) {
      hapticError();
      handleMobileApiError(err, {
        ruleMessages: JOB_RULE_MESSAGES,
        onFieldErrors,
        onRuleError: (message, code) => {
          if (code === 'AMOUNT_EXCEEDS_BALANCE') setPayErrors({ amount: message });
          else toast.error(message);
          // The job has changed under the screen: read it again.
          if (code === 'WRONG_STATUS' || code === 'ALREADY_VOIDED') void jobQuery.refetch();
        },
      });
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  function moveTo(status: JobStatus) {
    // The mock does not check the moves of BR-JOB-05 (docs/17 §2.3): the shared helper does, before sending.
    if (!mayMoveJob(job, status)) {
      toast.error(WRONG_STATUS_TEXT);
      return;
    }
    void run(
      async () => {
        const res = await api.epJob04(job.id, { status });
        setSheet(null);
        toast.success(jobStatusLabel(res.job.status));
        refreshAfter(false);
      },
      (fields) => toast.error(Object.values(fields)[0] ?? 'Check the details.'),
    );
  }

  function cancelJob() {
    const error = reasonError(reason);
    if (error || !mayMoveJob(job, 'cancelled')) {
      setReasonText(error ?? WRONG_STATUS_TEXT);
      return;
    }
    void run(
      async () => {
        await api.epJob04(job.id, { status: 'cancelled', cancel_reason: reason.trim() });
        setSheet(null);
        setReason('');
        toast.success('Job cancelled.');
        refreshAfter(false);
      },
      (fields) => setReasonText(fields.cancel_reason ?? Object.values(fields)[0]),
    );
  }

  function takePayment() {
    // The mock does not check the balance (docs/17 §2.3): the amount is checked against `balance_paise` here.
    const built = buildPaymentBody({ amount: payAmount, method: payMethod, date: payDate }, job, today);
    if ('errors' in built) {
      setPayErrors(built.errors);
      hapticError();
      return;
    }
    const body = built.body;
    setPayErrors({});
    void run(
      async () => {
        const res = await sendWithActionKey(keys.current, `job-pay:${job.id}`, body, (key) =>
          api.epJob05(job.id, body, { idempotencyKey: key }),
        );
        setSheet(null);
        hapticSuccess();
        setPaidTick((n) => n + 1);
        toast.success(paymentToast(body.amount_paise, res.job));
        refreshAfter(true);
      },
      (fields) => setPayErrors({ amount: fields.amount_paise, date: fields.txn_date }),
    );
  }

  function cancelPayment(payment: Transaction) {
    const error = reasonError(reason);
    if (error) {
      setReasonText(error);
      return;
    }
    void run(
      async () => {
        await api.epJob06(job.id, payment.id, { reason: reason.trim() });
        setSheet(null);
        setReason('');
        toast.success('Payment cancelled.');
        refreshAfter(true);
      },
      (fields) => setReasonText(fields.reason ?? Object.values(fields)[0]),
    );
  }

  const reasonField = (
    <Field
      label="Reason"
      required
      placeholder="Give a reason (at least 5 characters)"
      value={reason}
      onChangeText={(text) => {
        setReason(text);
        setReasonText(undefined);
      }}
      error={reasonText}
      multiline
      numberOfLines={3}
      maxLength={200}
    />
  );

  return (
    <View style={styles.screen}>
      {header}
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={jobQuery.isRefetching}
            onRefresh={() => void jobQuery.refetch()}
            tintColor={colors.red}
          />
        }
      >
        <Card style={styles.section}>
          <View style={styles.titleRow}>
            <Text style={styles.name} maxFontSizeMultiplier={1.3}>
              {job.customer_name}
            </Text>
            <Badge label={jobStatusLabel(job.status)} tone={JOB_STATUS_TONE[job.status]} />
          </View>
          <PressScale
            accessibilityRole="button"
            accessibilityLabel={`Call ${job.customer_name}`}
            onPress={() => void Linking.openURL(`tel:+91${phoneDigits}`).catch(() => undefined)}
            style={styles.phoneHit}
          >
            <Text style={styles.phone} maxFontSizeMultiplier={1.3}>
              {formatPhoneDisplay(job.phone)}
            </Text>
          </PressScale>
          {job.vehicle_no ? <DetailRow label="Vehicle number" value={job.vehicle_no} /> : null}
          <DetailRow label="Kind" value={kindLabel(settingsQuery.data?.paperwork_kinds, job.kind)} />
          <DetailRow label="Received on" value={formatDate(job.received_on)} />
          {job.note ? <DetailRow label="Note" value={job.note} /> : null}
          {cancelled && job.cancel_reason ? <DetailRow label="Cancelled" value={job.cancel_reason} /> : null}
        </Card>

        <View style={styles.figures}>
          {(
            [
              ['Agreed', job.agreed_fee_paise],
              ['Paid', job.paid_paise],
              ['Balance', job.balance_paise],
            ] as const
          ).map(([label, paise]) => (
            <Card key={label} style={styles.figureCard}>
              <Text style={styles.figureLabel} maxFontSizeMultiplier={1.3}>
                {label}
              </Text>
              <Text
                style={[styles.figureValue, label === 'Balance' && paise > 0 && styles.balanceDue]}
                maxFontSizeMultiplier={1.3}
              >
                {formatINR(paise)}
              </Text>
            </Card>
          ))}
        </View>

        {steps.next ? (
          <View style={styles.stepRow}>
            <View style={styles.stepMain}>
              <Button
                label={markAsLabel(steps.next)}
                variant="primary"
                fullWidth
                loading={busy && sheet === null}
                disabled={offline || busy}
                onPress={() => steps.next && moveTo(steps.next)}
              />
            </View>
            {steps.later.length > 0 ? (
              <Button
                label="More"
                variant="secondary"
                disabled={offline || busy}
                onPress={() => setSheet({ kind: 'more' })}
              />
            ) : null}
          </View>
        ) : null}

        {mayTakePayment(job) ? (
          <Button
            label="Take payment"
            variant="dark"
            fullWidth
            disabled={offline || busy}
            onPress={() => {
              setPayAmount(feeTextOf({ fee_paise: job.balance_paise }));
              setPayMethod('cash');
              setPayDate(today);
              setPayErrors({});
              setSheet({ kind: 'pay' });
            }}
          />
        ) : null}

        <Card style={styles.section}>
          <View style={styles.titleRow}>
            <Text style={styles.cardTitle} maxFontSizeMultiplier={1.3}>
              Payments
            </Text>
            {paidTick > 0 ? <SuccessCheck size={22} playKey={paidTick} /> : null}
          </View>
          {payments.length === 0 ? (
            <Text style={styles.muted} maxFontSizeMultiplier={1.3}>
              No payments yet
            </Text>
          ) : (
            payments.map((payment) => {
              const voided = payment.voided_at !== null;
              return (
                <PressScale
                  key={payment.id}
                  accessibilityRole="button"
                  onPress={() => {
                    setReason('');
                    setReasonText(undefined);
                    setSheet({ kind: 'payment', payment, cancelStep: false });
                  }}
                  style={styles.payRow}
                >
                  <View style={styles.payInfo}>
                    <Text style={[styles.payText, voided && styles.struck]} maxFontSizeMultiplier={1.3}>
                      {formatDate(payment.txn_date)} · {METHOD_LABEL[payment.method]}
                    </Text>
                    {voided ? (
                      <Text style={styles.muted} maxFontSizeMultiplier={1.3}>
                        Cancelled{payment.void_reason ? `: ${payment.void_reason}` : ''}
                      </Text>
                    ) : null}
                  </View>
                  <Text style={[styles.payAmount, voided && styles.struck]} maxFontSizeMultiplier={1.3}>
                    {formatINR(payment.amount_paise)}
                  </Text>
                </PressScale>
              );
            })
          )}
        </Card>

        {steps.canCancel ? (
          <Button
            label="Cancel job"
            variant="danger-outline"
            fullWidth
            disabled={offline || busy}
            onPress={() => {
              setReason('');
              setReasonText(undefined);
              setSheet({ kind: 'cancelJob' });
            }}
          />
        ) : null}

        <Text style={styles.webOnly} maxFontSizeMultiplier={1.3}>
          {WEB_EDIT_TEXT}
        </Text>
      </ScrollView>

      <Sheet visible={sheet?.kind === 'more'} onClose={closeSheet} title="Move the job on">
        <View style={styles.section}>
          {steps.later.map((status) => (
            <Button
              key={status}
              label={markAsLabel(status)}
              variant="secondary"
              fullWidth
              loading={busy}
              disabled={offline || busy}
              onPress={() => moveTo(status)}
            />
          ))}
        </View>
      </Sheet>

      <Sheet
        visible={sheet?.kind === 'pay'}
        onClose={closeSheet}
        title="Take payment"
        footer={
          <>
            <Button
              label="Save payment"
              variant="primary"
              fullWidth
              loading={busy}
              disabled={offline || busy}
              onPress={takePayment}
            />
            <Button label="Go back" variant="secondary" fullWidth disabled={busy} onPress={closeSheet} />
          </>
        }
      >
        <View style={styles.section}>
          <Text style={styles.muted} maxFontSizeMultiplier={1.3}>
            Balance {formatINR(job.balance_paise)}
          </Text>
          <Field
            label="Amount"
            required
            prefix="₹"
            keyboardType="decimal-pad"
            value={payAmount}
            onChangeText={(text) => {
              setPayAmount(text);
              setPayErrors((prev) => ({ ...prev, amount: undefined }));
            }}
            error={payErrors.amount}
          />
          <GroupLabel label="Method" required />
          <MethodChips value={payMethod} onChange={setPayMethod} />
          <DateField
            label="Date"
            required
            value={payDate}
            maximumDate={today}
            onChange={(next) => {
              setPayDate(next);
              setPayErrors((prev) => ({ ...prev, date: undefined }));
            }}
            error={payErrors.date}
          />
        </View>
      </Sheet>

      <Sheet
        visible={sheet?.kind === 'cancelJob'}
        onClose={closeSheet}
        title="Cancel job"
        footer={
          <>
            <Button
              label="Cancel job"
              variant="primary"
              fullWidth
              loading={busy}
              disabled={offline || busy || reason.trim().length < 5}
              onPress={cancelJob}
            />
            <Button label="Go back" variant="secondary" fullWidth disabled={busy} onPress={closeSheet} />
          </>
        }
      >
        <View style={styles.section}>
          <Text style={styles.sheetText} maxFontSizeMultiplier={1.3}>
            {CANCEL_JOB_TEXT}
          </Text>
          {reasonField}
        </View>
      </Sheet>

      <Sheet
        visible={sheet?.kind === 'payment'}
        onClose={closeSheet}
        title={sheet?.kind === 'payment' && sheet.cancelStep ? 'Cancel payment' : 'Payment'}
        footer={
          sheet?.kind === 'payment' ? (
            sheet.cancelStep ? (
              <>
                <Button
                  label="Cancel payment"
                  variant="primary"
                  fullWidth
                  loading={busy}
                  disabled={offline || busy || reason.trim().length < 5}
                  onPress={() => cancelPayment(sheet.payment)}
                />
                <Button
                  label="Go back"
                  variant="secondary"
                  fullWidth
                  disabled={busy}
                  onPress={() => setSheet({ ...sheet, cancelStep: false })}
                />
              </>
            ) : (
              <>
                {/* Allowed in every status of the job, a cancelled job included (EP-JOB-06). */}
                {sheet.payment.voided_at === null ? (
                  <Button
                    label="Cancel payment"
                    variant="danger-outline"
                    fullWidth
                    disabled={offline}
                    onPress={() => setSheet({ ...sheet, cancelStep: true })}
                  />
                ) : null}
                <Button label="Close" variant="secondary" fullWidth onPress={closeSheet} />
              </>
            )
          ) : null
        }
      >
        {sheet?.kind === 'payment' ? (
          sheet.cancelStep ? (
            <View style={styles.section}>
              <Text style={styles.sheetText} maxFontSizeMultiplier={1.3}>
                Cancel this payment of {formatINR(sheet.payment.amount_paise)}? It stays in the record as
                cancelled and leaves all totals.
              </Text>
              {reasonField}
            </View>
          ) : (
            <View style={styles.section}>
              <DetailRow label="Amount" value={formatINR(sheet.payment.amount_paise)} />
              <DetailRow label="Date" value={formatDate(sheet.payment.txn_date)} />
              <DetailRow label="Method" value={METHOD_LABEL[sheet.payment.method]} />
              {sheet.payment.note ? <DetailRow label="Note" value={sheet.payment.note} /> : null}
              <DetailRow label="Entered by" value={sheet.payment.created_by_name} />
              {sheet.payment.voided_at !== null ? (
                <DetailRow label="Cancelled" value={sheet.payment.void_reason ?? '—'} />
              ) : null}
            </View>
          )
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
  scroll: {
    flex: 1,
  },
  content: {
    padding: space[4],
    gap: space[4],
    paddingBottom: space[10],
  },
  section: {
    gap: space[2],
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[2],
  },
  cardTitle: {
    fontFamily: fontFamily.display,
    fontSize: typeScale.cardTitle.sizePhone,
    fontWeight: '700',
    color: colors.text,
  },
  savedCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[2],
    backgroundColor: colors.successSoft,
    borderColor: colors.success,
  },
  savedLabel: {
    fontFamily: fontFamily.sansBold,
    fontSize: 16,
    fontWeight: '700',
    color: colors.successText,
  },
  footer: {
    padding: space[4],
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
  },
  titleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[2],
  },
  name: {
    flexShrink: 1,
    fontFamily: fontFamily.sansBold,
    fontSize: typeScale.dialogTitle.sizePhone,
    fontWeight: '700',
    color: colors.text,
  },
  phoneHit: {
    minHeight: 44,
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  phone: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.body.sizePhone,
    fontWeight: '600',
    color: colors.red,
  },
  figures: {
    flexDirection: 'row',
    gap: space[2],
  },
  figureCard: {
    flex: 1,
    gap: 2,
  },
  figureLabel: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.caption.sizePhone,
    fontWeight: '600',
    color: colors.textMuted,
    textTransform: 'uppercase',
  },
  figureValue: {
    fontFamily: fontFamily.display,
    fontSize: typeScale.sectionTitle.sizePhone,
    fontWeight: '700',
    color: colors.text,
  },
  balanceDue: {
    color: colors.red,
  },
  stepRow: {
    flexDirection: 'row',
    gap: space[2],
  },
  stepMain: {
    flex: 1,
  },
  payRow: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[3],
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingVertical: space[2],
    borderRadius: radius.sm,
  },
  payInfo: {
    flex: 1,
    gap: 2,
  },
  payText: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.body.sizePhone,
    color: colors.text,
  },
  payAmount: {
    fontFamily: fontFamily.sansBold,
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
  },
  struck: {
    textDecorationLine: 'line-through',
    color: colors.textMuted,
  },
  muted: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.caption.sizePhone,
    color: colors.textMuted,
  },
  webOnly: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.caption.sizePhone,
    color: colors.textMuted,
    textAlign: 'center',
  },
  sheetText: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.body.sizePhone,
    color: colors.textSecondary,
  },
});
