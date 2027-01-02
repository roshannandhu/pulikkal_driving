import {
  ApiError,
  extraClassesSummary,
  formatINR,
  roadAndGround,
  type ClassType,
  type StudentLite,
} from '@pulikkal/shared';
import { useEffect, useRef, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Dialog } from '../../../components/ui/Dialog';
import { Input } from '../../../components/ui/Input';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { toast } from '../../../components/ui/Toast';
import { useIsOffline } from '../../../lib/app-status';
import { handleApiError } from '../../../lib/error-handler';
import { type IdempotencyKeys, sendWithKey } from '../../../lib/idempotency';
import { PAYMENT_SAVED_MESSAGE_TEXT } from '../../payments/labels';
import { useAddExtraClasses } from '../api';
import { classTypeOptions } from '../labels';

export interface ExtraClassDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  slug: string;
  student: StudentLite;
  keys: IdempotencyKeys;
}

/**
 * Instructor "Extra classes for {name}" dialog (docs/09 SCR-MY-STUDENTS, BR-CLS-11, D-073).
 * Instructors cannot change fee_per_class_paise; only `{ count }` is sent.
 */
export function ExtraClassDialog({
  open,
  onOpenChange,
  slug,
  student,
  keys,
}: ExtraClassDialogProps) {
  const isOffline = useIsOffline();
  const addMutation = useAddExtraClasses(slug);
  const inFlightRef = useRef(false);

  const [kind, setKind] = useState<ClassType>('road');
  const [countRaw, setCountRaw] = useState('1');
  const [fieldError, setFieldError] = useState<string | undefined>(undefined);
  const [ruleError, setRuleError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setKind('road');
      setCountRaw('1');
      setFieldError(undefined);
      setRuleError(null);
    }
  }, [open, student.id]);

  const parsedCount = /^\d+$/.test(countRaw.trim()) ? Number(countRaw.trim()) : null;
  const validCount = parsedCount !== null && parsedCount >= 1 && parsedCount <= 20;
  // D-147: "new total 26 road classes" counts the chosen kind.
  const summary = validCount
    ? extraClassesSummary({
        count: parsedCount,
        feePerClassPaise: student.extra_class_fee_paise,
        balancePaise: student.balance_paise,
        totalClasses: student.classes ? roadAndGround(student.classes)[kind].total : 0,
      })
    : null;

  async function handleAdd() {
    if (isOffline || inFlightRef.current) return;
    setFieldError(undefined);
    setRuleError(null);

    if (!validCount || parsedCount === null) {
      setFieldError('Enter a number from 1 to 20.');
      return;
    }

    inFlightRef.current = true;
    try {
      const body = { count: parsedCount, class_type: kind };
      const res = await sendWithKey(keys, 'extraClasses:' + student.id, body, (key) =>
        addMutation.mutateAsync({
          studentId: student.id,
          body,
          idempotencyKey: key,
        }),
      );
      toast.success(
        `${parsedCount} extra ${parsedCount === 1 ? 'class' : 'classes'} added for ${student.name}. Fee +${formatINR(res.added_fee_paise)}. ${PAYMENT_SAVED_MESSAGE_TEXT[res.message]}`,
      );
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'FORBIDDEN') {
        setRuleError('You are not allowed to do this. Ask the office.');
      } else if (err instanceof ApiError) {
        handleApiError(err, {
          ruleMessages: {
            CLASS_COUNT_OUT_OF_RANGE: 'The total cannot go above 100 classes.',
            STUDENT_ARCHIVED: 'This student is archived. Ask the office.',
          },
          onRuleError: (msg) => setRuleError(msg),
          onFieldErrors: (fields) => setFieldError(fields.count ?? Object.values(fields)[0]),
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
      title={`Extra classes for ${student.name}`}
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
            setFieldError(undefined);
          }}
          error={fieldError}
        />

        {summary && (
          <p className="tabular text-[13px] text-text-secondary">
            {formatINR(student.extra_class_fee_paise)} per class ·{' '}
            {formatINR(summary.addedFeePaise)} will be added to the fee · new total{' '}
            {summary.newTotalClasses} {kind} classes
          </p>
        )}
      </div>
    </Dialog>
  );
}
