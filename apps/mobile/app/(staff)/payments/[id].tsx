import {
  ApiError,
  formatDate,
  formatINR,
  studentCategoryLabel,
  type MessageResult,
} from '@pulikkal/shared';
import { colors, radius, space, typeScale } from '@pulikkal/shared/tokens';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as Print from 'expo-print';
import { Stack, useLocalSearchParams } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useRef, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { nonApiErrorText } from '../../../src/lib/error-text';
import { api, handleMobileApiError } from '../../../src/api';
import { useBackFallback, useGoBack } from '../../../src/lib/back-navigation';
import { useIsOffline } from '../../../src/lib/online';
import {
  buildReceiptHtml,
  METHOD_LABEL,
  PAYMENT_MESSAGE_LINE,
  voidMessageToast,
} from '../../../src/lib/receipt';
import { hapticError } from '../../../src/motion/haptics';
import { SuccessCheck } from '../../../src/motion/SuccessCheck';
import { getCurrentBranchSlug } from '../../../src/session';
import { Button } from '../../../src/ui/Button';
import { Card } from '../../../src/ui/Card';
import { EmptyState } from '../../../src/ui/EmptyState';
import { Field } from '../../../src/ui/Field';
import { fontFamily } from '../../../src/ui/fonts';
import { Sheet } from '../../../src/ui/Sheet';
import { Skeleton } from '../../../src/ui/Skeleton';
import { toast } from '../../../src/ui/Toast';

const MIN_REASON = 5;

function isMessageResult(val: string | undefined): val is MessageResult {
  return (
    val === 'queued' ||
    val === 'off' ||
    val === 'no_sender' ||
    val === 'blocked' ||
    val === 'invalid_number'
  );
}

// MOB-RECEIPT (docs/10 §6, BR-FEE-05, BR-FEE-06).
export default function ReceiptScreen() {
  const { id, msg, fresh } = useLocalSearchParams<{ id: string; msg?: string; fresh?: string }>();
  const paymentId = Number(id);
  const goBack = useGoBack('/(staff)/(tabs)/payments');
  useBackFallback('/(staff)/(tabs)/payments');
  const queryClient = useQueryClient();
  const branchSlug = getCurrentBranchSlug() ?? '';
  const offline = useIsOffline();

  const [sharing, setSharing] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string>();
  const [voiding, setVoiding] = useState(false);
  const inFlight = useRef(false);

  const receiptQuery = useQuery({
    queryKey: ['b', branchSlug, 'payment', paymentId],
    queryFn: () => api.epPay04(paymentId),
    enabled: Boolean(branchSlug) && Number.isFinite(paymentId) && paymentId > 0,
  });

  const stack = <Stack.Screen options={{ headerTitle: 'Receipt' }} />;

  if (receiptQuery.isLoading) {
    return (
      <View style={styles.loading}>
        {stack}
        <Skeleton height={280} />
        <Skeleton height={48} />
        <Skeleton height={48} />
      </View>
    );
  }

  if (receiptQuery.isError || !receiptQuery.data) {
    const notFound = receiptQuery.error instanceof ApiError && receiptQuery.error.code === 'NOT_FOUND';
    return (
      <View style={styles.screen}>
        {stack}
        <EmptyState
          message={
            notFound
              ? 'Receipt not found'
              : receiptQuery.error instanceof ApiError
                ? receiptQuery.error.message
                : nonApiErrorText(receiptQuery.error)
          }
          actionLabel={notFound ? 'Back' : 'Retry'}
          onAction={notFound ? goBack : () => void receiptQuery.refetch()}
        />
      </View>
    );
  }

  const data = receiptQuery.data;
  const { payment, money, branch, student } = data;
  const isCancelled = payment.voided_at !== null;
  const isRefund = payment.kind === 'refund';
  const amountText = isRefund ? `−${formatINR(payment.amount_paise)}` : formatINR(payment.amount_paise);
  const branchSub = [branch.address, branch.phone].filter(Boolean).join(' · ');
  const methodLine = [METHOD_LABEL[payment.method], payment.reference].filter(Boolean).join(' · ');
  const messageLine = isMessageResult(msg) ? PAYMENT_MESSAGE_LINE[msg] : null;

  async function handleShare() {
    if (sharing) return;
    setSharing(true);
    try {
      const html = buildReceiptHtml(data);
      const { uri } = await Print.printToFileAsync({ html });
      const available = await Sharing.isAvailableAsync();
      if (!available) {
        toast.error('Sharing is not available on this device.');
        return;
      }
      await Sharing.shareAsync(uri, {
        mimeType: 'application/pdf',
        dialogTitle: `Receipt ${payment.receipt_no}`,
      });
    } catch {
      toast.error('Could not share the receipt.');
    } finally {
      setSharing(false);
    }
  }

  async function handlePrint() {
    if (printing) return;
    setPrinting(true);
    try {
      const html = buildReceiptHtml(data);
      await Print.printAsync({ html });
    } catch {
      toast.error('Could not open the print dialog.');
    } finally {
      setPrinting(false);
    }
  }

  function closeCancelSheet() {
    if (voiding) return;
    if (reason.trim() !== '') {
      Alert.alert('Discard changes?', undefined, [
        { text: 'Go back', style: 'cancel' },
        { text: 'Discard', style: 'destructive', onPress: () => setCancelOpen(false) },
      ]);
      return;
    }
    setCancelOpen(false);
  }

  async function handleCancelPayment() {
    const trimmed = reason.trim();
    if (inFlight.current || voiding || offline) return;
    if (trimmed.length < MIN_REASON) {
      setReasonError('Give a reason of at least 5 characters.');
      return;
    }
    inFlight.current = true;
    setVoiding(true);
    setReasonError(undefined);
    try {
      const answer = await api.epPay05(paymentId, { reason: trimmed });
      setCancelOpen(false);
      setReason('');
      toast.success(voidMessageToast(answer.message));
      void queryClient.invalidateQueries({ queryKey: ['b', branchSlug, 'payment', paymentId] });
      void queryClient.invalidateQueries({ queryKey: ['b', branchSlug, 'student', payment.student.id] });
      void queryClient.invalidateQueries({ queryKey: ['b', branchSlug, 'students'] });
      void queryClient.invalidateQueries({ queryKey: ['b', branchSlug, 'payments'] });
      void queryClient.invalidateQueries({ queryKey: ['b', branchSlug, 'dues'] });
      void queryClient.invalidateQueries({ queryKey: ['b', branchSlug, 'dashboard'] });
    } catch (err) {
      hapticError();
      handleMobileApiError(err, {
        onFieldErrors: (fields) => setReasonError(fields.reason),
        onRuleError: (message) => toast.error(message),
      });
    } finally {
      inFlight.current = false;
      setVoiding(false);
    }
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      {stack}

      {fresh === '1' && !isCancelled ? (
        <View style={styles.freshRow}>
          <SuccessCheck size={36} playKey={1} />
          <Text style={styles.freshText} maxFontSizeMultiplier={1.3}>
            Payment recorded
          </Text>
        </View>
      ) : null}

      <Card style={styles.receiptCard}>
        <View style={styles.branchHeader}>
          <Text style={styles.branchName} maxFontSizeMultiplier={1.3}>
            {branch.name}
          </Text>
          {branchSub ? (
            <Text style={styles.branchSub} maxFontSizeMultiplier={1.3}>
              {branchSub}
            </Text>
          ) : null}
        </View>

        {isCancelled ? (
          <View style={styles.cancelledBand} accessibilityRole="alert">
            <Text style={styles.cancelledTitle} maxFontSizeMultiplier={1.3}>
              CANCELLED
            </Text>
            <Text style={styles.cancelledDetail} maxFontSizeMultiplier={1.3}>
              Cancelled on {formatDate((payment.voided_at ?? payment.paid_on).slice(0, 10))} by{' '}
              {payment.voided_by_name ?? 'Staff'}: {payment.void_reason}
            </Text>
          </View>
        ) : null}

        <View style={styles.metaRow}>
          <Text style={styles.docTitle} maxFontSizeMultiplier={1.3}>
            {isRefund ? 'REFUND RECEIPT' : 'RECEIPT'}
          </Text>
          <View style={styles.metaRight}>
            <Text style={styles.receiptNo} maxFontSizeMultiplier={1.3}>
              {payment.receipt_no}
            </Text>
            <Text style={styles.muted} maxFontSizeMultiplier={1.3}>
              {formatDate(payment.paid_on)}
            </Text>
          </View>
        </View>

        <View style={styles.studentBox}>
          <Text style={styles.studentName} maxFontSizeMultiplier={1.3}>
            {student.name}
          </Text>
          <Text style={styles.muted} maxFontSizeMultiplier={1.3}>
            {student.code} · {student.licence_class} ·{' '}
            {studentCategoryLabel(student.category)}
          </Text>
        </View>

        <View style={styles.amountBlock}>
          <Text
            style={[styles.amountBig, isCancelled && styles.amountCancelled]}
            maxFontSizeMultiplier={1.3}
          >
            {amountText}
          </Text>
          <Text style={styles.methodText} maxFontSizeMultiplier={1.3}>
            {methodLine}
          </Text>
          {payment.note ? (
            <Text style={styles.muted} maxFontSizeMultiplier={1.3}>
              {payment.note}
            </Text>
          ) : null}
        </View>

        <View style={styles.totalsGrid}>
          <View style={styles.totalCell}>
            <Text style={styles.totalLabel} maxFontSizeMultiplier={1.3}>
              Total fee
            </Text>
            <Text style={styles.totalVal} maxFontSizeMultiplier={1.3}>
              {formatINR(money.total_fee_paise)}
            </Text>
          </View>
          <View style={styles.totalCell}>
            <Text style={styles.totalLabel} maxFontSizeMultiplier={1.3}>
              Paid so far
            </Text>
            <Text style={[styles.totalVal, styles.paidVal]} maxFontSizeMultiplier={1.3}>
              {formatINR(money.paid_paise)}
            </Text>
          </View>
          <View style={styles.totalCell}>
            <Text style={styles.totalLabel} maxFontSizeMultiplier={1.3}>
              Balance
            </Text>
            <Text style={[styles.totalVal, styles.balanceVal]} maxFontSizeMultiplier={1.3}>
              {formatINR(money.balance_paise)}
            </Text>
          </View>
        </View>

        <Text style={styles.recordedBy} maxFontSizeMultiplier={1.3}>
          Recorded by {payment.created_by_name}
        </Text>
      </Card>

      {messageLine ? (
        <Text style={styles.waLine} maxFontSizeMultiplier={1.3}>
          {messageLine}
        </Text>
      ) : null}

      <View style={styles.actions}>
        <Button
          label="Share"
          variant="primary"
          size="md"
          fullWidth
          loading={sharing}
          onPress={() => void handleShare()}
        />
        <Button
          label="Print"
          variant="dark"
          size="md"
          fullWidth
          loading={printing}
          onPress={() => void handlePrint()}
        />
        <Button
          label="Done"
          variant="secondary"
          size="md"
          fullWidth
          onPress={goBack}
        />
        {!isCancelled ? (
          <Button
            label="Cancel payment"
            variant="danger-outline"
            size="md"
            fullWidth
            disabled={offline}
            onPress={() => {
              setReason('');
              setReasonError(undefined);
              setCancelOpen(true);
            }}
          />
        ) : null}
      </View>

      <Sheet
        visible={cancelOpen}
        onClose={closeCancelSheet}
        title="Cancel payment"
        footer={
          <>
            <Button
              label="Cancel payment"
              variant="primary"
              fullWidth
              loading={voiding}
              disabled={offline || voiding || reason.trim().length < MIN_REASON}
              onPress={() => void handleCancelPayment()}
            />
            <Button label="Go back" variant="secondary" fullWidth onPress={closeCancelSheet} />
          </>
        }
      >
        <Text style={styles.sheetText} maxFontSizeMultiplier={1.3}>
          Cancel receipt {payment.receipt_no} ({formatINR(payment.amount_paise)})? The student will
          be told on WhatsApp.
        </Text>
        <Field
          label="Reason"
          required
          placeholder="Give a reason (at least 5 characters)"
          value={reason}
          onChangeText={(text) => {
            setReason(text);
            setReasonError(undefined);
          }}
          error={reasonError}
          multiline
          numberOfLines={3}
          maxLength={500}
        />
      </Sheet>
    </ScrollView>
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
    gap: space[4],
    paddingBottom: space[10],
  },
  freshRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[2],
  },
  freshText: {
    fontFamily: fontFamily.sansBold,
    fontSize: typeScale.cardTitle.sizePhone,
    fontWeight: '700',
    color: colors.successText,
  },
  receiptCard: {
    gap: space[3],
  },
  branchHeader: {
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingBottom: space[3],
    gap: space[1],
  },
  branchName: {
    fontFamily: fontFamily.display,
    fontSize: 22,
    fontWeight: '700',
    color: colors.black,
    textAlign: 'center',
    textTransform: 'uppercase',
  },
  branchSub: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.caption.sizePhone,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  cancelledBand: {
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.redBorder,
    backgroundColor: colors.redSoft,
    padding: space[3],
    gap: space[1],
  },
  cancelledTitle: {
    fontFamily: fontFamily.display,
    fontSize: 18,
    fontWeight: '700',
    color: colors.red,
    letterSpacing: 1.5,
  },
  cancelledDetail: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.caption.sizePhone,
    color: colors.dangerText,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: space[2],
  },
  docTitle: {
    fontFamily: fontFamily.display,
    fontSize: 18,
    fontWeight: '700',
    color: colors.text,
  },
  metaRight: {
    alignItems: 'flex-end',
    gap: 2,
  },
  receiptNo: {
    fontFamily: fontFamily.sansBold,
    fontSize: typeScale.label.sizePhone,
    fontWeight: '700',
    color: colors.text,
  },
  muted: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.caption.sizePhone,
    color: colors.textMuted,
  },
  studentBox: {
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.subtle,
    padding: space[3],
    gap: 2,
  },
  studentName: {
    fontFamily: fontFamily.sansBold,
    fontSize: typeScale.body.sizePhone,
    fontWeight: '700',
    color: colors.text,
  },
  amountBlock: {
    alignItems: 'center',
    paddingVertical: space[2],
    gap: space[1],
  },
  amountBig: {
    fontFamily: fontFamily.display,
    fontSize: 36,
    fontWeight: '700',
    color: colors.black,
  },
  amountCancelled: {
    color: colors.textMuted,
    textDecorationLine: 'line-through',
  },
  methodText: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.label.sizePhone,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  totalsGrid: {
    flexDirection: 'row',
    borderRadius: radius.sm,
    backgroundColor: colors.subtle,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: space[3],
    paddingHorizontal: space[2],
  },
  totalCell: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  totalLabel: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.caption.sizePhone,
    fontWeight: '600',
    color: colors.textMuted,
  },
  totalVal: {
    fontFamily: fontFamily.sansBold,
    fontSize: typeScale.label.sizePhone,
    fontWeight: '700',
    color: colors.text,
  },
  paidVal: {
    color: colors.successText,
  },
  balanceVal: {
    color: colors.dangerText,
  },
  recordedBy: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.caption.sizePhone,
    color: colors.textSecondary,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: space[2],
  },
  waLine: {
    fontFamily: fontFamily.sansMedium,
    fontSize: typeScale.label.sizePhone,
    fontWeight: '500',
    color: colors.textSecondary,
    textAlign: 'center',
  },
  actions: {
    gap: space[2],
  },
  sheetText: {
    fontFamily: fontFamily.sans,
    fontSize: typeScale.body.sizePhone,
    color: colors.textSecondary,
  },
});
