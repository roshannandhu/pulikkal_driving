import { formatINR, type LicenceClassItem, type Student } from '@pulikkal/shared';
import { useEffect, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Dialog } from '../../../components/ui/Dialog';
import { MoneyField } from '../../../components/ui/MoneyField';
import { toast } from '../../../components/ui/Toast';
import { useIsOffline } from '../../../lib/app-status';
import { handleApiError } from '../../../lib/error-handler';
import { useUpdateStudent } from '../api';
import { STUDENT_FORM_RULE_MESSAGES } from '../labels';

/** D-150: the two fees staff add to a student's fee (BR-FEE-20). */
export type ExtraFeeKind = 'retest' | 'reissue';

const TEXTS: Record<ExtraFeeKind, { title: string; reason: string; added: string }> = {
  retest: { title: 'Retest fee', reason: 'Retest fee', added: 'Retest fee' },
  reissue: {
    title: "Learner's reissue fee",
    reason: "Learner's reissue fee",
    added: 'Reissue fee',
  },
};

/** The price of a kind for a licence class; 0 when none is set (docs/03 section 3.1). */
export function extraFeePrice(
  classes: readonly LicenceClassItem[] | undefined,
  code: string,
  kind: ExtraFeeKind,
): number {
  const item = classes?.find((c) => c.code === code);
  return (kind === 'retest' ? item?.retest_fee_paise : item?.reissue_fee_paise) ?? 0;
}

/** A calendar date plus whole months; a day the month lacks becomes its last day (31 Aug + 6 = 28 Feb). */
function addMonths(isoDate: string, months: number): string {
  const [y, m, d] = isoDate.split('-').map(Number) as [number, number, number];
  const first = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(
    Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0),
  ).getUTCDate();
  first.setUTCDate(Math.min(d, lastDay));
  return first.toISOString().slice(0, 10);
}

/**
 * BR-STU-24 (D-150): the day the learner's licence expired, 6 calendar months after the pass, when that
 * day is before today, the type has a licence and the driving test is not passed yet; otherwise null.
 */
export function learnersExpiredOn(
  student: Pick<Student, 'category' | 'stage' | 'learners_passed_on'>,
  today: string,
): string | null {
  if (!student.learners_passed_on || student.category === 'learning') return null;
  if (student.stage === 'test_passed' || student.stage === 'licence_issued') return null;
  const expiry = addMonths(student.learners_passed_on, 6);
  return expiry < today ? expiry : null;
}

export interface ExtraFeeDialogProps {
  slug: string;
  student: Student;
  /** The fee being added; null keeps the dialog closed. */
  kind: ExtraFeeKind | null;
  /** The price of the student's licence class for this kind; 0 when none is set. */
  pricePaise: number;
  /** The licence class's label, for the help text. */
  classLabel: string;
  onClose: () => void;
}

/**
 * "Add retest fee" and "Add reissue fee" (docs/09 SCR-STUDENT-PROFILE, BR-FEE-20, D-150): a fee change of
 * EP-STU-04, the fee plus the amount with a fixed reason. The amount starts at the class's price.
 */
export function ExtraFeeDialog({
  slug,
  student,
  kind,
  pricePaise,
  classLabel,
  onClose,
}: ExtraFeeDialogProps) {
  const isOffline = useIsOffline();
  const mutation = useUpdateStudent(slug, student.id);
  const [amount, setAmount] = useState<number | null>(null);
  const [error, setError] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (kind === null) return;
    setAmount(pricePaise > 0 ? pricePaise : null);
    setError(undefined);
  }, [kind, pricePaise]);

  const texts = TEXTS[kind ?? 'retest'];
  const fee = student.money.total_fee_paise;

  async function submit() {
    if (kind === null) return;
    if (!amount || amount <= 0) {
      setError('Enter the fee.');
      return;
    }
    try {
      const res = await mutation.mutateAsync({
        total_fee_paise: fee + amount,
        fee_change_reason: texts.reason,
      });
      toast.success(
        `${texts.added} of ${formatINR(amount)} added. Fee to pay ${formatINR(res.student.money.total_fee_paise)}.`,
      );
      onClose();
    } catch (err) {
      handleApiError(err, { ruleMessages: STUDENT_FORM_RULE_MESSAGES });
    }
  }

  return (
    <Dialog
      open={kind !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      size="sm"
      title={`${texts.title} for ${student.name}`}
      footer={
        <>
          <Button variant="ghost" disabled={mutation.isPending} onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            loading={mutation.isPending}
            disabled={isOffline}
            onClick={() => void submit()}
          >
            Add fee
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <MoneyField
          label="Amount"
          value={amount}
          help={
            pricePaise > 0
              ? undefined
              : `Set the price for ${classLabel} in Settings to fill this in.`
          }
          onChange={(paise) => {
            setAmount(paise);
            if (error) setError(undefined);
          }}
          error={error}
        />
        <p className="tabular text-[14px] font-medium text-text-secondary">
          Fee to pay {formatINR(fee)} →{' '}
          <span className="font-semibold text-text" data-testid="fee-after">
            {formatINR(fee + (amount ?? 0))}
          </span>
        </p>
      </div>
    </Dialog>
  );
}
