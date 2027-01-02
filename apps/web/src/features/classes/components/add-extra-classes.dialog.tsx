import {
  ApiError,
  extraClassesSummary,
  formatINR,
  type ClassType,
  type Student,
} from '@pulikkal/shared';
import { useEffect, useRef, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Dialog } from '../../../components/ui/Dialog';
import { Input } from '../../../components/ui/Input';
import { MoneyField } from '../../../components/ui/MoneyField';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { toast } from '../../../components/ui/Toast';
import { useIsOffline } from '../../../lib/app-status';
import { handleApiError } from '../../../lib/error-handler';
import { type IdempotencyKeys, sendWithKey } from '../../../lib/idempotency';
import { PAYMENT_SAVED_MESSAGE_TEXT } from '../../payments/labels';
import { useAddExtraClasses } from '../api';
import { classTypeOptions } from '../labels';

export interface AddExtraClassesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  slug: string;
  student: Student;
  defaultFeePaise: number;
  keys: IdempotencyKeys;
}

/**
 * Staff/owner "Add extra classes" dialog on SCR-STUDENT-PROFILE Classes tab (docs/09, BR-CLS-11, D-073).
 */
export function AddExtraClassesDialog({
  open,
  onOpenChange,
  slug,
  student,
  defaultFeePaise,
  keys,
}: AddExtraClassesDialogProps) {
  const isOffline = useIsOffline();
  const addMutation = useAddExtraClasses(slug);
  const inFlightRef = useRef(false);

  const [kind, setKind] = useState<ClassType>('road');
  const [countRaw, setCountRaw] = useState('1');
  const [feePaise, setFeePaise] = useState<number | null>(defaultFeePaise);
  const [countError, setCountError] = useState<string | undefined>(undefined);
  const [feeError, setFeeError] = useState<string | undefined>(undefined);
  const [ruleError, setRuleError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setKind('road');
      setCountRaw('1');
      setFeePaise(defaultFeePaise);
      setCountError(undefined);
      setFeeError(undefined);
      setRuleError(null);
    }
  }, [open, student.id, defaultFeePaise]);

  const parsedCount = /^\d+$/.test(countRaw.trim()) ? Number(countRaw.trim()) : null;
  const validCount = parsedCount !== null && parsedCount >= 1 && parsedCount <= 20;
  const validFee = feePaise !== null && feePaise >= 0;

  const summary =
    validCount && validFee && student.classes
      ? extraClassesSummary({
          count: parsedCount,
          feePerClassPaise: feePaise,
          balancePaise: student.money.balance_paise,
          totalClasses: student.classes.total_classes,
        })
      : null;

  async function handleAdd() {
    if (isOffline || inFlightRef.current) return;
    setCountError(undefined);
    setFeeError(undefined);
    setRuleError(null);

    let hasError = false;
    if (!validCount || parsedCount === null) {
      setCountError('Enter a number from 1 to 20.');
      hasError = true;
    }
    if (!validFee || feePaise === null) {
      setFeeError('Enter 0 or more.');
      hasError = true;
    }
    if (hasError || parsedCount === null || feePaise === null) return;

    inFlightRef.current = true;
    try {
      const body = { count: parsedCount, class_type: kind, fee_per_class_paise: feePaise };
      const res = await sendWithKey(keys, 'addExtraClasses:' + student.id, body, (key) =>
        addMutation.mutateAsync({
          studentId: student.id,
          body,
          idempotencyKey: key,
        }),
      );
      // The answer carries the fee after this change for staff (D-087); no figure is worked out here.
      const feeText =
        res.total_fee_paise === undefined
          ? `Fee +${formatINR(res.added_fee_paise)}.`
          : `The fee is now ${formatINR(res.total_fee_paise)}.`;
      toast.success(
        `${parsedCount} extra ${parsedCount === 1 ? 'class' : 'classes'} added. ${feeText} ${PAYMENT_SAVED_MESSAGE_TEXT[res.message]}`,
      );
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiError) {
        handleApiError(err, {
          ruleMessages: {
            CLASS_COUNT_OUT_OF_RANGE: 'The total cannot go above 100 classes.',
            STUDENT_ARCHIVED: 'This student is archived. Restore the student first.',
          },
          onRuleError: (msg) => setRuleError(msg),
          onFieldErrors: (fields) => {
            if (fields.count) setCountError(fields.count);
            if (fields.fee_per_class_paise) setFeeError(fields.fee_per_class_paise);
          },
        });
      } else {
        toast.error('Not saved. Check the internet and try again.');
      }
    } finally {
      inFlightRef.current = false;
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      size="sm"
      title="Add extra classes"
      footer={
        <>
          <Button
            variant="ghost"
            disabled={addMutation.isPending}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            variant="primary"
            loading={addMutation.isPending}
            disabled={isOffline}
            onClick={() => void handleAdd()}
          >
            Add classes
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {/* D-147: ground classes can be added to a student who has none yet. */}
        <SegmentedControl
          aria-label="Kind of class"
          value={kind}
          onChange={(v) => setKind(v as ClassType)}
          options={classTypeOptions(true)}
        />

        {ruleError && (
          <div
            role="alert"
            className="rounded-sm border border-red-border bg-red-soft px-3 py-2 text-[13px] font-medium text-danger-text"
          >
            {ruleError}
          </div>
        )}

        <Input
          label="Number of classes"
          type="number"
          inputMode="numeric"
          min={1}
          max={20}
          value={countRaw}
          onChange={(e) => {
            setCountRaw(e.target.value);
            setCountError(undefined);
          }}
          error={countError}
        />

        <MoneyField
          label="Fee per class"
          value={feePaise}
          onChange={(p) => {
            setFeePaise(p);
            setFeeError(undefined);
          }}
          error={feeError}
        />

        {summary && (
          <p className="tabular text-[13px] text-text-secondary">
            Adds {formatINR(summary.addedFeePaise)} to the fee. New total {summary.newTotalClasses}{' '}
            classes. New balance {formatINR(summary.newBalancePaise)}.
          </p>
        )}
      </div>
    </Dialog>
  );
}
