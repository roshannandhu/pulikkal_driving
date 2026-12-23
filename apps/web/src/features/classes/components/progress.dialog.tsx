import {
  ApiError,
  officeWillChooseLine,
  officeWillPlaceLine,
  stageOutcome,
  todayIST,
  type PassOutcome,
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
import { PassedGroupField } from '../../groups/components/passed-group.field';
import { usePassedGroups } from '../../students/api';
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
}

const DATE_MESSAGE = 'Choose a date that is not after today.';
const FORBIDDEN_MESSAGE = 'You are not allowed to do this. Ask the office.';
// BR-STU-20, D-105: an instructor cannot type the number.
const APP_NO_MESSAGE = 'Ask the office to add the application number.';

/**
 * "Progress of {name}" (docs/09 SCR-MY-STUDENTS, BR-STU-17, D-092): the instructor sets the stage of an
 * own student whose type has a licence. Learner's passed asks the date and shows the WhatsApp group the
 * student goes to, which the instructor cannot change (BR-GRP-12, D-103); the test stage asks the test
 * date, Licence issued the licence number and date, and that student then leaves the instructor's list.
 */
export function ProgressDialog({
  slug,
  student,
  open,
  onOpenChange,
  keys,
  onSaved,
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
  // After a pass is saved the dialog stays open to say what became of the group.
  const [outcome, setOutcome] = useState<PassOutcome | null>(null);

  // Setting this stage records the pass now, so the student is placed in a group now (BR-STU-11).
  const recordsPass = stage === 'learners_passed' && student.learners_passed_on === null;
  const passDateOk = Boolean(passedOn) && passedOn <= today;
  const groups = usePassedGroups(slug, passedOn, open && recordsPass && passDateOk && outcome === null);
  const choice = student.gender ? groups.data?.[student.gender] : undefined;

  // The outcome is cleared only when the dialog opens: the student read again after a save must not
  // wipe the sentence the instructor is reading.
  useEffect(() => {
    if (open) setOutcome(null);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setStage(student.stage);
    setPassedOn(today);
    setTestDate(student.test_date ?? '');
    setLicenceNo('');
    setIssuedOn(today);
    setErrors({});
    setRuleError(null);
    setAppNoMissing(false);
    setConfirmOpen(false);
  }, [open, student.id, student.stage, student.test_date, today]);

  function validate(): Record<string, string> {
    const next: Record<string, string> = {};
    if (stage === 'learners_passed' && (!passedOn || passedOn > today))
      next.passed_on = DATE_MESSAGE;
    if (stage === 'licence_issued') {
      if (licenceNo.trim().length > 30) next.licence_no = 'Use up to 30 characters.';
      if (!issuedOn || issuedOn > today) next.licence_issued_on = DATE_MESSAGE;
    }
    return next;
  }

  async function save(confirmed?: string[]) {
    const invalid = validate();
    setErrors(invalid);
    setRuleError(null);
    setAppNoMissing(false);
    if (Object.keys(invalid).length > 0) return;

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
      onSaved?.(res.past);
      // After a pass the dialog stays open and says what became of the group. Its title confirms the
      // save, so there is no toast: on a phone a toast would cover the sentence.
      const next = stageOutcome(res, student.name);
      if (next) {
        setOutcome(next);
      } else {
        toast.success(`Progress saved for ${student.name}.`);
        onOpenChange(false);
      }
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
        setAppNoMissing(true);
        return;
      }
      handleApiError(err, {
        onRuleError: (msg) => setRuleError(msg),
        onFieldErrors: (fields) => setErrors(fields),
      });
    }
  }

  if (outcome) {
    return (
      <Dialog
        open={open}
        onOpenChange={onOpenChange}
        size="sm"
        title={`Progress saved for ${student.name}`}
        footer={
          <Button variant="primary" onClick={() => onOpenChange(false)}>
            Done
          </Button>
        }
      >
        <p
          role={outcome.warn ? 'alert' : 'status'}
          className={
            outcome.warn
              ? 'rounded-md border border-warning-border bg-warning-soft px-3 py-2 text-[14px] leading-[1.5] text-warning-text'
              : 'text-[14px] leading-[1.5] text-text'
          }
        >
          {outcome.text}
        </p>
      </Dialog>
    );
  }

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={onOpenChange}
        size="sm"
        title={`Progress of ${student.name}`}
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
              // The group is shown first, so the pass is not saved while it is still being found.
              disabled={isOffline || (recordsPass && passDateOk && groups.isLoading)}
              onClick={() => void save()}
            >
              Save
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
          <Select
            label="Stage"
            required
            value={stage}
            onChange={(v) => setStage(v as StudentStage)}
            options={STAGE_ORDER.map((s) => ({ value: s, label: STAGE_LABELS[s] }))}
          />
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
          {recordsPass && passDateOk && student.gender === null && (
            <p className="text-[13px] text-text-secondary">{officeWillChooseLine(student.name)}</p>
          )}
          {recordsPass && passDateOk && student.gender !== null && (
            <PassedGroupField
              label="WhatsApp group"
              choice={choice}
              loadFailed={groups.isError}
              value={choice?.suggested_id ?? null}
              noGroupText={officeWillPlaceLine(student.name)}
            />
          )}
          {stage === 'test_scheduled' && (
            <DateField
              label="Test date"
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
    </>
  );
}
