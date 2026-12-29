import {
  addDays,
  ApiError,
  balanceAfterNotBelowZero,
  exceedsPaise,
  formatINR,
  todayIST,
  type Method,
  type RecordPaymentResponse,
  type Student,
  studentMarkVariant,
} from '@pulikkal/shared';
import { Printer } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { PaymentSaved } from '../../../components/motion/PaymentSaved';
import { Button } from '../../../components/ui/Button';
import { DateField } from '../../../components/ui/DateField';
import { Dialog } from '../../../components/ui/Dialog';
import { Input } from '../../../components/ui/Input';
import { LPlate } from '../../../components/ui/LPlate';
import { MoneyField } from '../../../components/ui/MoneyField';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { Select } from '../../../components/ui/Select';
import { Skeleton } from '../../../components/ui/Skeleton';
import { Textarea } from '../../../components/ui/Textarea';
import { isAndroidApp } from '../../../lib/android';
import { useIsOffline } from '../../../lib/app-status';
import { handleApiError } from '../../../lib/error-handler';
import { type IdempotencyKeys, sendWithKey } from '../../../lib/idempotency';
import { getLastPaymentMethod, setLastPaymentMethod } from '../../../lib/storage';
import { PaymentQr } from '../../settings/components/PaymentQr';
import { useStudent, useStudentSearch } from '../../students/api';
import { useRecordPayment } from '../api';
import {
  PAYMENT_METHOD_OPTIONS,
  PAYMENT_RULE_MESSAGES,
  PAYMENT_SAVED_MESSAGE_TEXT,
} from '../labels';

function isFullStudent(val: unknown): val is Student {
  return Boolean(val && typeof val === 'object' && 'money' in val);
}

function resolveInitialMethod(): Method {
  const stored = getLastPaymentMethod();
  if (stored === 'cash' || stored === 'upi' || stored === 'bank' || stored === 'other') {
    return stored;
  }
  return 'cash';
}

export interface PaymentFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  slug: string;
  /** Fixed student ID when opened via ?pay=<id>, or null when opened via ?pay=1 (picker mode). */
  fixedStudentId: number | null;
  /** The key map of this form, owned by AppShell so that it survives closing the dialog (D-084). */
  keys: IdempotencyKeys;
}

/**
 * SCR-PAYMENT-FORM (docs/09 §5): Record payment dialog with M-payment-saved receipt view.
 */
export function PaymentFormDialog({
  open,
  onOpenChange,
  slug,
  fixedStudentId,
  keys,
}: PaymentFormDialogProps) {
  const navigate = useNavigate();
  const isOffline = useIsOffline();
  const recordMutation = useRecordPayment(slug);
  const inFlightRef = useRef(false);

  const today = todayIST();
  const threeDaysAgo = addDays(today, -3);

  const [selectedStudentId, setSelectedStudentId] = useState<number | null>(fixedStudentId);
  const [searchText, setSearchText] = useState('');
  const [amountPaise, setAmountPaise] = useState<number | null>(null);
  const [method, setMethod] = useState<Method>(() => resolveInitialMethod());
  const [reference, setReference] = useState('');
  const [paidOn, setPaidOn] = useState(today);
  const [note, setNote] = useState('');

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [ruleError, setRuleError] = useState<string | null>(null);

  const [savedSnapshot, setSavedSnapshot] = useState<{
    res: RecordPaymentResponse;
    oldPaidPaise: number;
    oldBalancePaise: number;
    totalFeePaise: number;
  } | null>(null);

  useEffect(() => {
    if (open) {
      setSelectedStudentId(fixedStudentId);
      setSearchText('');
      setAmountPaise(null);
      setMethod(resolveInitialMethod());
      setReference('');
      setPaidOn(todayIST());
      setNote('');
      setFieldErrors({});
      setRuleError(null);
      setSavedSnapshot(null);
    }
  }, [open, fixedStudentId]);

  const searchQuery = useStudentSearch(slug, searchText);
  const studentQuery = useStudent(slug, selectedStudentId);
  const student = studentQuery.data && isFullStudent(studentQuery.data.student)
    ? studentQuery.data.student
    : null;

  const isArchived = student?.status === 'archived';
  const hasNoBalance = Boolean(student && student.money.balance_paise <= 0);
  const formDisabled = isArchived || hasNoBalance;
  const isDirty = Boolean(
    !savedSnapshot &&
      (amountPaise !== null || reference.trim() !== '' || note.trim() !== '' || paidOn !== today),
  );

  const previewBalance =
    student && amountPaise !== null && amountPaise > 0
      ? balanceAfterNotBelowZero(student.money.balance_paise, amountPaise)
      : student ? balanceAfterNotBelowZero(student.money.balance_paise, 0) : null;

  const studentOptions = (searchQuery.data?.items ?? []).map((s) => ({
    value: String(s.id),
    label: `${s.code} · ${s.name}`,
  }));

  async function handleSubmit() {
    if (inFlightRef.current || isOffline || formDisabled || savedSnapshot) return;
    setFieldErrors({});
    setRuleError(null);

    const errs: Record<string, string> = {};
    if (!selectedStudentId || !student) {
      errs.student = 'Choose a student.';
    }
    if (amountPaise === null || amountPaise < 100) {
      errs.amount = 'Enter an amount of ₹1 or more.';
    } else if (student && exceedsPaise(amountPaise, student.money.balance_paise)) {
      const bal = formatINR(student.money.balance_paise);
      setRuleError(`The amount is more than the balance of ${bal}. Enter ${bal} or less.`);
      return;
    }
    if (!method) {
      errs.method = 'Choose how it was paid.';
    }
    if (paidOn > today) {
      errs.paid_on = 'The date cannot be after today.';
    } else if (student && paidOn < student.enrol_date) {
      errs.paid_on = 'The date cannot be before the enrolment date.';
    }
    if (paidOn < threeDaysAgo && note.trim().length < 3) {
      errs.note = 'Add a note explaining why the date is more than 3 days back.';
    }
    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      return;
    }

    const oldPaidPaise = student!.money.paid_paise;
    const oldBalancePaise = student!.money.balance_paise;
    const totalFeePaise = student!.money.total_fee_paise;

    const body = {
      amount_paise: amountPaise!,
      method,
      ...(reference.trim() ? { reference: reference.trim() } : {}),
      ...(note.trim() ? { note: note.trim() } : {}),
      paid_on: paidOn,
    };
    inFlightRef.current = true;
    try {
      const res = await sendWithKey(keys, 'payment:' + slug + ':' + student!.id, body, (key) =>
        recordMutation.mutateAsync({
          studentId: student!.id,
          body,
          idempotencyKey: key,
        }),
      );
      setLastPaymentMethod(method);
      setSavedSnapshot({ res, oldPaidPaise, oldBalancePaise, totalFeePaise });
    } catch (err) {
      if (err instanceof ApiError) {
        const bal = student ? formatINR(student.money.balance_paise) : '';
        handleApiError(err, {
          ruleMessages: {
            ...PAYMENT_RULE_MESSAGES,
            AMOUNT_EXCEEDS_BALANCE: `The amount is more than the balance of ${bal}. Enter ${bal} or less.`,
          },
          onRuleError: setRuleError,
          onFieldErrors: setFieldErrors,
        });
      }
    } finally {
      inFlightRef.current = false;
    }
  }

  function handleRecordAnother() {
    setSavedSnapshot(null);
    setAmountPaise(null);
    setReference('');
    setNote('');
    setPaidOn(todayIST());
    setFieldErrors({});
    setRuleError(null);
    if (fixedStudentId === null) {
      setSelectedStudentId(null);
      setSearchText('');
    }
  }

  const formContent = (
    <div className="space-y-4">
      {ruleError && (
        <div
          role="alert"
          className="rounded-sm border border-red-border bg-red-soft px-3 py-2 text-[13px] font-medium text-danger-text"
        >
          {ruleError}
        </div>
      )}

      {fixedStudentId === null && (
        <div className="space-y-2">
          <Input
            label="Find student"
            placeholder="Type name, code or phone…"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            error={fieldErrors.student}
          />
          {searchText.trim().length >= 2 && (
            <Select
              label="Student"
              required
              placeholder={searchQuery.isLoading ? 'Searching…' : 'No student found.'}
              value={selectedStudentId ? String(selectedStudentId) : ''}
              onChange={(v) => setSelectedStudentId(v ? Number(v) : null)}
              options={studentOptions}
            />
          )}
        </div>
      )}

      {selectedStudentId !== null && studentQuery.isLoading && <Skeleton shape="stat" />}

      {student && (
        <>
          <div className="rounded-md border border-border bg-subtle p-4">
            <div className="mb-3 flex items-center gap-2">
              <LPlate size={16} variant={studentMarkVariant(student.category)} />
              <span className="truncate text-[15px] font-bold text-text">{student.name}</span>
              <span className="tabular text-[12px] text-text-muted">{student.code}</span>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.04em] text-text-muted">
                  Total fee
                </p>
                <p className="tabular mt-0.5 text-[15px] font-bold text-text">
                  {formatINR(student.money.total_fee_paise)}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.04em] text-text-muted">
                  Paid
                </p>
                <p className="tabular mt-0.5 text-[15px] font-bold text-success-text">
                  {formatINR(student.money.paid_paise)}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.04em] text-text-muted">
                  Balance
                </p>
                <p className="tabular mt-0.5 text-[15px] font-bold text-danger-text">
                  {formatINR(student.money.balance_paise)}
                </p>
              </div>
            </div>
          </div>

          {isArchived ? (
            <div
              role="status"
              className="rounded-sm border border-border-strong bg-muted px-3 py-3 text-[14px] font-medium text-text"
            >
              This student is archived. Restore the student first.
            </div>
          ) : hasNoBalance ? (
            <div
              role="status"
              className="rounded-sm border border-border bg-success-soft px-3 py-3 text-[14px] font-medium text-success-text"
            >
              This student has no balance to pay.
            </div>
          ) : (
            <>
              <MoneyField
                label="Amount"
                required
                value={amountPaise}
                onChange={setAmountPaise}
                balancePaise={student.money.balance_paise}
                showFullBalanceChip
                showHalfBalanceChip
                error={fieldErrors.amount}
                help={
                  previewBalance !== null
                    ? `Balance after this payment: ${formatINR(previewBalance)}`
                    : undefined
                }
              />

              <div className="space-y-1.5">
                <p className="text-[13px] font-semibold text-text">
                  Method <span className="text-red">*</span>
                </p>
                <SegmentedControl
                  aria-label="Payment method"
                  fullWidth
                  value={method}
                  onChange={(v) => setMethod(v as Method)}
                  options={PAYMENT_METHOD_OPTIONS}
                />
                {fieldErrors.method && (
                  <p className="text-[12px] font-medium text-danger-text">{fieldErrors.method}</p>
                )}
              </div>

              {method === 'upi' && <PaymentQr slug={slug} width={220} />}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="Reference"
                  placeholder="UPI reference or cheque number"
                  maxLength={60}
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  error={fieldErrors.reference}
                />
                <DateField
                  label="Date"
                  required
                  min={student.enrol_date}
                  max={today}
                  value={paidOn}
                  onChange={(v) => setPaidOn(v || today)}
                  error={fieldErrors.paid_on}
                />
              </div>

              <Textarea
                label="Note"
                required={paidOn < threeDaysAgo}
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                error={fieldErrors.note}
                help={
                  paidOn < threeDaysAgo
                    ? 'Required because the date is more than 3 days back.'
                    : undefined
                }
              />
            </>
          )}
        </>
      )}
    </div>
  );

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      size="md"
      dirty={isDirty}
      title={savedSnapshot ? 'Receipt' : 'Record payment'}
      footer={
        !savedSnapshot ? (
          <>
            <Button
              variant="ghost"
              disabled={recordMutation.isPending}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={recordMutation.isPending}
              disabled={isOffline || formDisabled || !student}
              onClick={() => void handleSubmit()}
            >
              Save payment
            </Button>
          </>
        ) : undefined
      }
    >
      <PaymentSaved
        saved={Boolean(savedSnapshot)}
        form={formContent}
        receiptNo={savedSnapshot?.res.payment.receipt_no ?? ''}
        amountPaise={savedSnapshot?.res.payment.amount_paise ?? 0}
        oldPaidPaise={savedSnapshot?.oldPaidPaise ?? 0}
        newPaidPaise={savedSnapshot?.res.money.paid_paise ?? 0}
        oldBalancePaise={savedSnapshot?.oldBalancePaise ?? 0}
        newBalancePaise={savedSnapshot?.res.money.balance_paise ?? 0}
        totalFeePaise={savedSnapshot?.totalFeePaise ?? 0}
        messageLine={
          savedSnapshot ? PAYMENT_SAVED_MESSAGE_TEXT[savedSnapshot.res.message] : undefined
        }
        actions={
          savedSnapshot ? (
            <>
              {isAndroidApp() ? (
                <Button
                  variant="secondary"
                  icon={<Printer className="h-4 w-4" />}
                  onClick={() => {
                    const receiptPath = `/b/${slug}/payments/${savedSnapshot.res.payment.id}/receipt`;
                    onOpenChange(false);
                    navigate(receiptPath);
                  }}
                >
                  Print receipt
                </Button>
              ) : (
                <a
                  href={`/b/${slug}/payments/${savedSnapshot.res.payment.id}/receipt`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-sm border border-border-strong bg-surface px-4 text-[14px] font-semibold text-text hover:bg-muted md:min-h-[40px]"
                >
                  <Printer className="h-4 w-4" aria-hidden="true" />
                  Print receipt
                </a>
              )}
              <Button variant="secondary" onClick={handleRecordAnother}>
                Record another
              </Button>
              <Button variant="primary" onClick={() => onOpenChange(false)}>
                Done
              </Button>
            </>
          ) : undefined
        }
      />
    </Dialog>
  );
}
