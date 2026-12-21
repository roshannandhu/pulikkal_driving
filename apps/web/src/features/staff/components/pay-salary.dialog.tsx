import {
  ApiError,
  formatINR,
  monthOf,
  todayIST,
  type Method,
  type SalaryKind,
  type Staff,
} from '@pulikkal/shared';
import { useEffect, useRef, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { DateField } from '../../../components/ui/DateField';
import { Dialog } from '../../../components/ui/Dialog';
import { MoneyField } from '../../../components/ui/MoneyField';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { Textarea } from '../../../components/ui/Textarea';
import { toast } from '../../../components/ui/Toast';
import { useIsOffline } from '../../../lib/app-status';
import { type IdempotencyKeys, sendWithKey } from '../../../lib/idempotency';
import { usePaySalary } from '../api';
import { SALARY_KIND_LABELS, SALARY_KIND_OPTIONS } from '../labels';

const METHOD_OPTIONS = [
  { value: 'cash', label: 'Cash' },
  { value: 'upi', label: 'UPI' },
  { value: 'bank', label: 'Bank' },
  { value: 'other', label: 'Other' },
];

export interface PaySalaryDialogProps {
  slug: string;
  staff: Staff | null;
  month: string;
  payablePaise: number;
  paidPaise: number;
  pendingPaise: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Pay salary / advance / bonus dialog shared by SCR-STAFF and SCR-STAFF-DETAIL (EP-STF-07, Idem).
 */
export function PaySalaryDialog({
  slug,
  staff,
  month: initialMonth,
  payablePaise,
  paidPaise,
  pendingPaise,
  open,
  onOpenChange,
}: PaySalaryDialogProps) {
  const isOffline = useIsOffline();
  const payMutation = usePaySalary(slug);
  const idemKeys = useRef<IdempotencyKeys>(new Map());

  const [kind, setKind] = useState<SalaryKind>('salary');
  const [salaryMonth, setSalaryMonth] = useState(initialMonth);
  const [amountPaise, setAmountPaise] = useState<number | null>(null);
  const [method, setMethod] = useState<Method>('cash');
  const [txnDate, setTxnDate] = useState(todayIST());
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmCode, setConfirmCode] = useState<
    'SALARY_EXCEEDS_PAYABLE' | 'STAFF_INACTIVE' | null
  >(null);

  useEffect(() => {
    if (!open || !staff) return;
    idemKeys.current.clear();
    setKind('salary');
    setSalaryMonth(initialMonth || monthOf(todayIST()));
    setAmountPaise(pendingPaise > 0 ? pendingPaise : null);
    setMethod('cash');
    setTxnDate(todayIST());
    setNote('');
    setErrors({});
    setFormError(null);
    setConfirmCode(null);
  }, [open, staff, initialMonth, pendingPaise]);

  function handleKindChange(next: string) {
    const k = next as SalaryKind;
    setKind(k);
    if (k === 'salary') {
      setAmountPaise(pendingPaise > 0 ? pendingPaise : null);
    } else {
      setAmountPaise(null);
    }
  }

  function validate(): boolean {
    const next: Record<string, string> = {};
    if (amountPaise === null || amountPaise <= 0) {
      next.amount_paise = 'Enter an amount above ₹0.';
    }
    if (!salaryMonth || !/^\d{4}-\d{2}$/.test(salaryMonth)) {
      next.salary_month = 'Choose a month from the joining month to next month.';
    }
    if (!txnDate || txnDate > todayIST()) {
      next.txn_date = 'The date cannot be after today.';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function submit(confirm?: string[]) {
    if (!staff || !validate() || amountPaise === null) return;
    setFormError(null);
    try {
      await sendWithKey(idemKeys.current, 'submit', (key) =>
        payMutation.mutateAsync({
          staffId: staff.id,
          body: {
            salary_kind: kind,
            salary_month: salaryMonth,
            amount_paise: amountPaise,
            method,
            txn_date: txnDate,
            ...(note.trim() ? { note: note.trim() } : {}),
            ...(confirm ? { confirm } : {}),
          },
          idempotencyKey: key,
        }),
      );
      toast.success(
        `${SALARY_KIND_LABELS[kind]} of ${formatINR(amountPaise)} saved for ${staff.name}.`,
      );
      setConfirmCode(null);
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'CONFIRM_REQUIRED') {
        if (err.confirm?.some((c) => c.code === 'SALARY_EXCEEDS_PAYABLE')) {
          setConfirmCode('SALARY_EXCEEDS_PAYABLE');
          return;
        }
        if (err.confirm?.some((c) => c.code === 'STAFF_INACTIVE')) {
          setConfirmCode('STAFF_INACTIVE');
          return;
        }
      }
      setFormError('Could not save payment. Try again.');
    }
  }

  return (
    <>
      <Dialog
        open={open && Boolean(staff)}
        onOpenChange={onOpenChange}
        size="sm"
        title={staff ? `Pay ${staff.name}` : 'Pay salary'}
        footer={
          <>
            <Button
              variant="ghost"
              disabled={payMutation.isPending}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={payMutation.isPending}
              disabled={isOffline}
              onClick={() => void submit()}
            >
              Save payment
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {formError && (
            <div
              role="alert"
              className="rounded-sm border border-red-border bg-red-soft px-3 py-2 text-[13px] font-medium text-danger-text"
            >
              {formError}
            </div>
          )}

          <div className="space-y-1.5">
            <p className="text-[13px] font-semibold text-text">Kind</p>
            <SegmentedControl
              aria-label="Payment kind"
              options={SALARY_KIND_OPTIONS}
              value={kind}
              onChange={handleKindChange}
              fullWidth
            />
          </div>

          <DateField
            label="Month"
            variant="month"
            required
            value={salaryMonth}
            onChange={setSalaryMonth}
            error={errors.salary_month}
          />

          <p className="rounded-sm border border-border bg-muted/40 px-3 py-2 text-[13px] font-medium tabular text-text-secondary">
            {`Payable ${formatINR(payablePaise)} · Paid ${formatINR(paidPaise)} · Pending ${formatINR(pendingPaise)}`}
          </p>

          <MoneyField
            label="Amount"
            required
            value={amountPaise}
            onChange={setAmountPaise}
            error={errors.amount_paise}
          />

          <div className="space-y-1.5">
            <p className="text-[13px] font-semibold text-text">Method</p>
            <SegmentedControl
              aria-label="Payment method"
              options={METHOD_OPTIONS}
              value={method}
              onChange={(v) => setMethod(v as Method)}
              fullWidth
            />
          </div>

          <DateField
            label="Date"
            required
            max={todayIST()}
            value={txnDate}
            onChange={setTxnDate}
            error={errors.txn_date}
          />

          <Textarea
            label="Note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={500}
          />
        </div>
      </Dialog>

      <ConfirmDialog
        open={confirmCode !== null}
        onOpenChange={(isOpen) => {
          if (!isOpen) setConfirmCode(null);
        }}
        title="Please confirm"
        consequence={
          confirmCode === 'SALARY_EXCEEDS_PAYABLE'
            ? `This makes the amount paid for ${salaryMonth} more than the payable amount. Save anyway?`
            : `${staff?.name ?? 'This staff member'} is switched off. Pay anyway?`
        }
        confirmLabel="Save anyway"
        loading={payMutation.isPending}
        onConfirm={() => {
          if (confirmCode) void submit([confirmCode]);
        }}
      />
    </>
  );
}
