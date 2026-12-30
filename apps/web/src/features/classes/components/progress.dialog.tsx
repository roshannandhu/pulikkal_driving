import {
  ApiError,
  todayIST,
  type LicenceStep,
  type StudentLite,
  type StudentStage,
} from '@pulikkal/shared';
import { useEffect, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { DateField } from '../../../components/ui/DateField';
import { Dialog } from '../../../components/ui/Dialog';
import { Input } from '../../../components/ui/Input';
import { Select } from '../../../components/ui/Select';
import { toast } from '../../../components/ui/Toast';
import { useIsOffline } from '../../../lib/app-status';
import { handleApiError } from '../../../lib/error-handler';
import { type IdempotencyKeys, sendWithKey } from '../../../lib/idempotency';
import { STAGE_LABELS, STAGE_ORDER } from '../../students/labels';
import { useSetProgress } from '../api';

export interface ProgressDialogProps {
  slug: string;
  student: StudentLite;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The key map of the host page, so a key survives closing and reopening (D-084). */
  keys: IdempotencyKeys;
  /** Called after a save; `past` is true when the student left the list (licence issued). */
  onSaved?: (past: boolean) => void;
  /**
   * D-116: the dialog saves this one licence step. The stage is fixed and not shown, the title is the
   * step's name, a test date must be given, "Licence issued" asks before it saves, and the caller
   * shows the message in `onSaved`. Left out, the dialog is "Change step by hand": any stage.
   */
  step?: LicenceStep | null;
  /** The server refused for the missing application number (BR-STU-20). */
  onAppNoMissing?: () => void;
}

const DATE_MESSAGE = 'Choose a date that is not after today.';
const FORBIDDEN_MESSAGE = 'You are not allowed to do this. Ask the office.';
// BR-STU-20, D-105: an instructor cannot type the number.
const APP_NO_MESSAGE = 'Ask the office to add the application number.';

/**
 * "Progress of {name}" (docs/09 SCR-MY-STUDENTS, BR-STU-17, D-092): the instructor sets the stage of a
 * current student whose type has a licence. Learner's passed asks the date (it does not touch groups, D-113); the test stage asks the test
 * date, Licence issued the licence number and date, and that student then leaves the instructor's list.
 */
export function ProgressDialog({
  slug,
  student,
  open,
  onOpenChange,
  keys,
  onSaved,
  step,
  onAppNoMissing,
}: ProgressDialogProps) {
  const isOffline = useIsOffline();
  const mutation = useSetProgress(slug);
  const today = todayIST();

  const [stage, setStage] = useState<StudentStage>(student.stage);
  const [passedOn, setPassedOn] = useState(today);
  const [testDate, setTestDate] = useState('');
  const [licenceNo, setLicenceNo] = useState('');
  const [issuedOn, setIssuedOn] = useState(today);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [ruleError, setRuleError] = useState<string | null>(null);
  const [appNoMissing, setAppNoMissing] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [issueConfirmOpen, setIssueConfirmOpen] = useState(false);
  const stepStage = step?.stage;
  useEffect(() => {
    if (!open) return;
    setStage(stepStage ?? student.stage);
    setPassedOn(today);
    setTestDate(student.test_date ?? '');
    setLicenceNo('');
    setIssuedOn(today);
    setErrors({});
    setRuleError(null);
    setAppNoMissing(false);
    setConfirmOpen(false);
    setIssueConfirmOpen(false);
  }, [open, student.id, student.stage, student.test_date, today, stepStage]);

  function validate(): Record<string, string> {
    const next: Record<string, string> = {};
    if (stage === 'learners_passed' && (!passedOn || passedOn > today))
      next.passed_on = DATE_MESSAGE;
    if (step && stage === 'test_scheduled' && !testDate) next.test_date = 'Choose the test date.';
    if (stage === 'licence_issued') {
      if (licenceNo.trim().length > 30) next.licence_no = 'Use up to 30 characters.';
      if (!issuedOn || issuedOn > today) next.licence_issued_on = DATE_MESSAGE;
    }
    return next;
  }

  async function save(confirmed?: string[], issueConfirmed = false) {
    const invalid = validate();
    setErrors(invalid);
    setRuleError(null);
    setAppNoMissing(false);
    if (Object.keys(invalid).length > 0) return;
    // D-116: an instructor cannot undo "Licence issued", so the step asks first.
    if (step && stage === 'licence_issued' && !issueConfirmed) {
      setIssueConfirmOpen(true);
      return;
    }

    const body = {
      stage,
      ...(stage === 'learners_passed' ? { passed_on: passedOn } : {}),
      ...(stage === 'test_scheduled' && testDate ? { test_date: testDate } : {}),
      ...(stage === 'licence_issued'
        ? {
            ...(licenceNo.trim() ? { licence_no: licenceNo.trim() } : {}),
            licence_issued_on: issuedOn,
          }
        : {}),
      ...(confirmed ? { confirm: confirmed } : {}),
    };
    try {
      const res = await sendWithKey(keys, 'progress:' + student.id, body, (key) =>
        mutation.mutateAsync({ studentId: student.id, body, idempotencyKey: key }),
      );
      setConfirmOpen(false);
      setIssueConfirmOpen(false);
      onSaved?.(res.past);
      if (!step) toast.success(`Progress saved for ${student.name}.`);
      onOpenChange(false);
    } catch (err) {
      if (
        err instanceof ApiError &&
        err.code === 'CONFIRM_REQUIRED' &&
        err.confirm?.some((c) => c.code === 'TEST_BEFORE_30_DAYS')
      ) {
        setConfirmOpen(true);
        return;
      }
      if (err instanceof ApiError && err.code === 'FORBIDDEN') {
        setRuleError(FORBIDDEN_MESSAGE);
        return;
      }
      // Nothing was saved and the dialog stays open (docs/09 SCR-MY-STUDENTS).
      if (err instanceof ApiError && err.code === 'APP_NO_REQUIRED') {
        setConfirmOpen(false);
        setIssueConfirmOpen(false);
        setAppNoMissing(true);
        onAppNoMissing?.();
        return;
      }
      handleApiError(err, {
        onRuleError: (msg) => setRuleError(msg),
        onFieldErrors: (fields) => setErrors(fields),
      });
    }
  }

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={onOpenChange}
        size="sm"
        title={step ? step.label : `Progress of ${student.name}`}
        footer={
          <>
            <Button
              variant="ghost"
              disabled={mutation.isPending}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={mutation.isPending}
              disabled={isOffline}
              onClick={() => void save()}
            >
              Save step
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {ruleError && (
            <div
              role="alert"
              className="rounded-sm border border-red-border bg-red-soft px-3 py-2 text-[13px] font-medium text-danger-text"
            >
              {ruleError}
            </div>
          )}
          {appNoMissing && (
            <p
              role="alert"
              className="rounded-md border border-warning-border bg-warning-soft px-3 py-2 text-[13px] text-warning-text"
            >
              {APP_NO_MESSAGE}
            </p>
          )}
          {!step && (
            <Select
              label="Stage"
              required
              value={stage}
              onChange={(v) => setStage(v as StudentStage)}
              options={STAGE_ORDER.map((s) => ({ value: s, label: STAGE_LABELS[s] }))}
            />
          )}
          {stage === 'learners_passed' && (
            <DateField
              label="Date passed"
              required
              max={today}
              value={passedOn}
              onChange={setPassedOn}
              error={errors.passed_on}
            />
          )}
          {stage === 'test_scheduled' && (
            <DateField
              label="Test date"
              required={Boolean(step)}
              value={testDate}
              onChange={setTestDate}
              error={errors.test_date}
            />
          )}
          {stage === 'licence_issued' && (
            <>
              <Input
                label="Licence number"
                placeholder="Optional"
                maxLength={30}
                value={licenceNo}
                onChange={(e) => setLicenceNo(e.target.value)}
                error={errors.licence_no}
              />
              <DateField
                label="Licence issued on"
                required
                max={today}
                value={issuedOn}
                onChange={setIssuedOn}
                error={errors.licence_issued_on}
              />
              <p className="text-[13px] text-text-secondary">
                {student.name} will leave your list.
              </p>
            </>
          )}
        </div>
      </Dialog>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Save test date anyway?"
        consequence="The test is less than 30 days after the learner's test, or no pass date is recorded. Save anyway?"
        confirmLabel="Save anyway"
        loading={mutation.isPending}
        onConfirm={() => void save(['TEST_BEFORE_30_DAYS'])}
      />

      <ConfirmDialog
        open={issueConfirmOpen}
        onOpenChange={setIssueConfirmOpen}
        title="Mark the licence as issued?"
        consequence={`${student.name} will leave your list. This cannot be undone here.`}
        confirmLabel="Mark as issued"
        loading={mutation.isPending}
        onConfirm={() => void save(undefined, true)}
      />
    </>
  );
}
