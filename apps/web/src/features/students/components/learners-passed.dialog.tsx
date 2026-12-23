import {
  NOT_PLACED_NO_GENDER_LINE,
  NOT_PLACED_NO_GROUP_LINE,
  NO_GENDER_LINE,
  chosenGroupId,
  stepNeedsStaff,
  todayIST,
  type LearnersPassedRequest,
  type LearnersPassedResponse,
  type Ref,
} from '@pulikkal/shared';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Badge } from '../../../components/ui/Badge';
import { GROUP_STEP_BADGE } from '../../../components/ui/badge-tones';
import { Button } from '../../../components/ui/Button';
import { DateField } from '../../../components/ui/DateField';
import { Dialog } from '../../../components/ui/Dialog';
import { toast } from '../../../components/ui/Toast';
import { useIsOffline } from '../../../lib/app-status';
import { type IdempotencyKeys, sendWithKey } from '../../../lib/idempotency';
import { PassedGroupField } from '../../groups/components/passed-group.field';
import { useMarkLearnersPassed, usePassedGroups } from '../api';

type Gender = 'male' | 'female';

/** What the dialog needs to know of each student: the gender picks the group (BR-GRP-03). */
export interface PassedStudent {
  id: number;
  gender: Gender | null;
  /** The group the student is in already, when the caller knows it (the profile). */
  group?: Ref | null;
}

export interface LearnersPassedDialogProps {
  slug: string;
  students: PassedStudent[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDone?: () => void;
}

const GENDERS: Gender[] = ['male', 'female'];

/**
 * "Mark learner's test passed" (docs/09 SCR-STUDENTS, BR-STU-11, BR-GRP-12, D-103). The group is shown
 * before the pass is saved: one field for the boys and one for the girls among the chosen students,
 * filled with the group of the pass date. Saving places each student and brings them into the WhatsApp
 * group; the result says how.
 */
export function LearnersPassedDialog({
  slug,
  students,
  open,
  onOpenChange,
  onDone,
}: LearnersPassedDialogProps) {
  const isOffline = useIsOffline();
  const mutation = useMarkLearnersPassed(slug);
  const idemKeys = useRef<IdempotencyKeys>(new Map());
  const today = todayIST();

  const [passedOn, setPassedOn] = useState(today);
  const [error, setError] = useState<string | undefined>(undefined);
  const [result, setResult] = useState<LearnersPassedResponse | null>(null);
  // A group staff chose by hand for a gender; without one the field follows the suggestion.
  const [picked, setPicked] = useState<Partial<Record<Gender, number | null>>>({});

  // One student who is in a group already stays there (BR-GRP-03): nothing to choose.
  const alreadyIn = students.length === 1 ? (students[0].group ?? null) : null;
  const shown = alreadyIn ? [] : GENDERS.filter((g) => students.some((s) => s.gender === g));
  const noGenderCount = alreadyIn ? 0 : students.filter((s) => s.gender === null).length;

  const dateOk = Boolean(passedOn) && passedOn <= today;
  // Read only when a group field is shown.
  const groups = usePassedGroups(
    slug,
    passedOn,
    open && dateOk && result === null && shown.length > 0,
  );

  useEffect(() => {
    if (open) {
      setPassedOn(todayIST());
      setError(undefined);
      setResult(null);
      setPicked({});
    }
  }, [open]);

  function chosenFor(gender: Gender): number | null {
    return chosenGroupId(groups.data?.[gender], picked[gender]);
  }

  async function handleSave() {
    if (!dateOk) {
      setError('Choose the date the students passed (not after today).');
      return;
    }
    setError(undefined);
    try {
      const body: LearnersPassedRequest = {
        student_ids: students.map((s) => s.id),
        passed_on: passedOn,
      };
      // The ID of each group that is shown and chosen; without one the server uses the pass date.
      if (groups.data) {
        for (const gender of shown) {
          const id = chosenFor(gender);
          if (id !== null) body[`${gender}_group_id`] = id;
        }
      }
      const res = await sendWithKey(idemKeys.current, 'submit', body, (key) =>
        mutation.mutateAsync({
          body,
          idempotencyKey: key,
        }),
      );
      // The result dialog confirms the save ("2 marked as passed"); a toast would cover its list on a phone.
      setResult(res);
      onDone?.();
    } catch {
      toast.error("Could not mark learner's test passed. Try again.");
    }
  }

  if (result) {
    const leftToStaff = result.placed.filter((p) => stepNeedsStaff(p.step)).length;
    return (
      <Dialog
        open={open}
        onOpenChange={onOpenChange}
        size="md"
        title={`${result.updated} marked as passed`}
        footer={
          <Button variant="primary" onClick={() => onOpenChange(false)}>
            Done
          </Button>
        }
      >
        <div className="space-y-4 text-[14px]">
          {result.placed.length > 0 && (
            <div className="space-y-1.5">
              <h3 className="text-[13px] font-bold text-text">Placed in a group</h3>
              <ul className="space-y-2 rounded-md border border-border bg-subtle p-3 text-[13px]">
                {result.placed.map((p) => (
                  <li
                    key={p.student.id}
                    className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1"
                  >
                    <span className="min-w-0 font-medium text-text">
                      {p.student.name} ({p.student.code})
                      <span className="font-normal text-text-secondary"> → {p.group.name}</span>
                    </span>
                    <Badge tone={GROUP_STEP_BADGE[p.step].tone}>{GROUP_STEP_BADGE[p.step].label}</Badge>
                  </li>
                ))}
              </ul>
              {leftToStaff > 0 && (
                <p
                  role="alert"
                  className="rounded-md border border-warning-border bg-warning-soft px-3 py-2 text-[13px] text-warning-text"
                >
                  {leftToStaff} could not be added by the software. Add them from the group page.
                </p>
              )}
            </div>
          )}

          {result.unplaced.length > 0 && (
            <div className="space-y-1.5">
              <h3 className="text-[13px] font-bold text-text">Not placed</h3>
              <ul className="space-y-1 rounded-md border border-warning-border bg-warning-soft p-3 text-[13px] text-warning-text">
                {result.unplaced.map((u) => (
                  <li
                    key={u.student.id}
                    className="flex flex-wrap items-center justify-between gap-2"
                  >
                    <span className="font-medium">
                      {u.student.name} ({u.student.code})
                    </span>
                    <span>
                      {u.reason === 'no_group' ? NOT_PLACED_NO_GROUP_LINE : NOT_PLACED_NO_GENDER_LINE}
                    </span>
                  </li>
                ))}
              </ul>
              {result.unplaced.some((u) => u.reason === 'no_group') && (
                <Link
                  to={`/b/${slug}/groups`}
                  onClick={() => onOpenChange(false)}
                  className="inline-flex min-h-[44px] items-center text-[13px] font-semibold text-red underline md:min-h-0"
                >
                  Create a batch period
                </Link>
              )}
            </div>
          )}

          {result.skipped.length > 0 && (
            <div className="space-y-1.5">
              <h3 className="text-[13px] font-bold text-text">Skipped</h3>
              <ul className="space-y-1 rounded-md border border-border bg-subtle p-3 text-[13px] text-text-secondary">
                {result.skipped.map((s) => (
                  <li
                    key={s.student.id}
                    className="flex flex-wrap items-center justify-between gap-2"
                  >
                    <span>
                      {s.student.name} ({s.student.code})
                    </span>
                    <span>
                      {s.reason === 'already_passed'
                        ? 'Already marked as passed'
                        : s.reason === 'no_licence'
                          ? 'Learning only: no licence'
                          : s.reason === 'no_app_no'
                            ? 'No application number'
                            : 'Archived'}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </Dialog>
    );
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      size="sm"
      title="Mark learner's test passed"
      footer={
        <>
          <Button variant="ghost" disabled={mutation.isPending} onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            variant="primary"
            loading={mutation.isPending}
            // The group is shown first, so the pass is not saved while it is still being found.
            disabled={isOffline || students.length === 0 || (dateOk && groups.isLoading)}
            onClick={() => void handleSave()}
          >
            Save
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-[13px] text-text-secondary">
          {students.length} {students.length === 1 ? 'student' : 'students'} will be marked as
          having passed the learner&apos;s test.
        </p>
        <DateField
          label="Date passed"
          required
          max={today}
          value={passedOn}
          onChange={(v) => {
            setPassedOn(v);
            // A new date has its own group: the fields return to the suggestion.
            setPicked({});
            if (error) setError(undefined);
          }}
          error={error}
        />
        {alreadyIn && (
          <p className="text-[13px] text-text-secondary">Already in {alreadyIn.name}.</p>
        )}
        {dateOk &&
          shown.map((gender) => (
            <PassedGroupField
              key={gender}
              label={
                shown.length === 2 ? (gender === 'male' ? 'Boys group' : 'Girls group') : 'WhatsApp group'
              }
              choice={groups.data?.[gender]}
              loadFailed={groups.isError}
              value={chosenFor(gender)}
              onChange={(id) => setPicked((p) => ({ ...p, [gender]: id }))}
            />
          ))}
        {noGenderCount > 0 && (
          <p className="text-[13px] text-text-secondary">
            {students.length === 1
              ? NO_GENDER_LINE
              : `${noGenderCount} ${noGenderCount === 1 ? 'student has' : 'students have'} no gender recorded and will not be placed in a group.`}
          </p>
        )}
      </div>
    </Dialog>
  );
}
