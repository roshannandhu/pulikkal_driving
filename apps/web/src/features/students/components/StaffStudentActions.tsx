import {
  ApiError,
  categoryHasLicence,
  formatDate,
  formatINR,
  previousStage,
  STAGE_LABELS,
  todayIST,
  type ClassType,
  type LicenceStep,
  type Student,
  type StudentStage,
} from '@pulikkal/shared';
import {
  Archive,
  BadgePercent,
  BellOff,
  Calendar,
  IndianRupee,
  ListChecks,
  Pencil,
  RotateCcw,
  Trash2,
  Undo2,
} from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { Button } from '../../../components/ui/Button';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { toast } from '../../../components/ui/Toast';
import { useIsOffline } from '../../../lib/app-status';
import { handleApiError } from '../../../lib/error-handler';
import { type IdempotencyKeys, sendWithKey } from '../../../lib/idempotency';
import { useMarkClass } from '../../classes/api';
import { AddExtraClassesDialog } from '../../classes/components/add-extra-classes.dialog';
import { ReduceClassDialog } from '../../classes/components/reduce-class.dialog';
import {
  classSavedText,
  PLUS_ONE_FULL_TEXT,
  reducedText,
  sameDayClassText,
} from '../../classes/labels';
import { useRemindStudent } from '../../payments/api';
import { RefundDialog } from '../../payments/components/refund.dialog';
import { useSettings } from '../../settings/api';
import { formatReminderToast } from '../../whatsapp/labels';
import {
  useArchiveStudent,
  useRestoreStudent,
  useSetLearnersTestDate,
  useSetTestDate,
  useUpdateStudent,
} from '../api';
import { STUDENT_FORM_RULE_MESSAGES } from '../labels';
import {
  oneStepBack,
  snapshotOf,
  staffRestoreCalls,
  stepSavedMessage,
  type LicenceSnapshot,
} from '../lib/licence-step-actions';
import { ChangeStepDialog } from './change-step.dialog';
import { DeleteStudentDialog } from './delete-student.dialog';
import { DiscountDialog } from './discount.dialog';
import {
  ExtraFeeDialog,
  extraFeePrice,
  learnersExpiredOn,
  type ExtraFeeKind,
} from './extra-fee.dialog';
import { LearnersPassedDialog } from './learners-passed.dialog';
import { LicenceIssuedDialog } from './licence-issued.dialog';
import { StudentActionCards, type MoreItem } from './StudentActionCards';
import { useMoveToGroupPrompt } from './move-to-group.prompt';
import { StudentFormDialog } from './student-form.dialog';
import { TestDateDialog } from './test-date.dialog';

export interface StaffStudentActionsProps {
  slug: string;
  student: Student;
  /** The key map of the profile page (D-084). */
  keys: IdempotencyKeys;
}

const UNDO_MS = 10_000;

/**
 * The actions of SCR-STUDENT-PROFILE for staff and the Super Admin (D-116): the three cards, "More",
 * and every dialog they open. The next licence step is one button; a saved step can be undone from
 * its toast for 10 seconds, or later with "Go back one step".
 */
export function StaffStudentActions({ slug, student, keys }: StaffStudentActionsProps) {
  const isOffline = useIsOffline();
  const [, setSearchParams] = useSearchParams();
  const isArchived = student.status === 'archived';
  const locked = isArchived || isOffline;
  const hasLicence = categoryHasLicence(student.category);

  const updateMutation = useUpdateStudent(slug, student.id);
  const archiveMutation = useArchiveStudent(slug, student.id);
  const restoreMutation = useRestoreStudent(slug, student.id);
  const remindMutation = useRemindStudent(slug);
  const markMutation = useMarkClass(slug);
  const testDateMutation = useSetTestDate(slug);
  const learnersDateMutation = useSetLearnersTestDate(slug);
  const settingsQuery = useSettings(slug);
  const movePrompt = useMoveToGroupPrompt(slug);

  const [editOpen, setEditOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [refundOpen, setRefundOpen] = useState(false);
  const [discountOpen, setDiscountOpen] = useState(false);
  const [learnersDateOpen, setLearnersDateOpen] = useState(false);
  const [testDateOpen, setTestDateOpen] = useState(false);
  const [changeStepOpen, setChangeStepOpen] = useState(false);
  const [goBackOpen, setGoBackOpen] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [reduceOpen, setReduceOpen] = useState(false);
  const [extraOpen, setExtraOpen] = useState(false);
  /** D-150: the retest or reissue fee whose dialog is open. */
  const [feeKind, setFeeKind] = useState<ExtraFeeKind | null>(null);
  /** The kind whose second class of the day waits for "Continue anyway" (SAME_DAY_CLASS). */
  const [confirmSameDay, setConfirmSameDay] = useState<ClassType | null>(null);
  /** The step whose dialog is open, with the student as they were before it. */
  const [pending, setPending] = useState<{ step: LicenceStep; before: LicenceSnapshot } | null>(
    null,
  );

  // ---- Licence steps -------------------------------------------------------------------------

  /** Puts the student back: Undo on the toast and "Go back one step". Says so only when it happened. */
  async function restore(from: StudentStage, before: LicenceSnapshot) {
    setRestoring(true);
    try {
      for (const c of staffRestoreCalls(student.id, from, before)) {
        if (c.call === 'update') {
          await updateMutation.mutateAsync(c.body);
          continue;
        }
        const res =
          c.call === 'test_date'
            ? await sendWithKey(keys, 'restore:test-date', c.body, (key) =>
                testDateMutation.mutateAsync({ body: c.body, idempotencyKey: key }),
              )
            : await sendWithKey(keys, 'restore:learners-test-date', c.body, (key) =>
                learnersDateMutation.mutateAsync({ body: c.body, idempotencyKey: key }),
              );
        if (res.updated === 0) {
          toast.error('Not undone. Try again.');
          return;
        }
      }
      setGoBackOpen(false);
      toast.success('Undone.');
    } catch (err) {
      handleApiError(err, { ruleMessages: STUDENT_FORM_RULE_MESSAGES });
    } finally {
      setRestoring(false);
    }
  }

  function stepSaved(step: LicenceStep, before: LicenceSnapshot) {
    toast.success(stepSavedMessage(step.label, student.name), {
      duration: UNDO_MS,
      action: { label: 'Undo', onClick: () => void restore(step.stage, before) },
    });
  }

  async function runStep(step: LicenceStep) {
    const before = snapshotOf(student);
    // A pass date that is already there needs no second asking (D-103).
    const asksNothing =
      step.asks === 'none' || (step.asks === 'passed_on' && student.learners_passed_on !== null);
    if (!asksNothing) {
      setPending({ step, before });
      return;
    }
    try {
      await updateMutation.mutateAsync({ stage: step.stage });
      setChangeStepOpen(false);
      stepSaved(step, before);
    } catch (err) {
      // APP_NO_REQUIRED (BR-STU-20): a toast with the text of SCR-STUDENT-FORM.
      handleApiError(err, { ruleMessages: STUDENT_FORM_RULE_MESSAGES });
    }
  }

  /** "Change step by hand": any stage, with what that stage asks for. */
  function runStageByHand(stage: StudentStage) {
    setChangeStepOpen(false);
    void runStep({
      stage,
      label: STAGE_LABELS[stage],
      asks:
        stage === 'licence_issued' ? 'licence' : stage === 'learners_passed' ? 'passed_on' : 'none',
      blocked: false,
    });
  }

  async function handleLicenceIssued(licenceNo: string | null, issuedOn: string) {
    if (!pending) return;
    try {
      await updateMutation.mutateAsync({
        stage: 'licence_issued',
        licence_no: licenceNo,
        licence_issued_on: issuedOn,
      });
      setPending(null);
      stepSaved(pending.step, pending.before);
    } catch (err) {
      handleApiError(err, { ruleMessages: STUDENT_FORM_RULE_MESSAGES });
    }
  }

  const pendingAsks = pending?.step.asks;
  const pendingStep = pending
    ? { label: pending.step.label, onSaved: () => stepSaved(pending.step, pending.before) }
    : undefined;
  const closePending = (open: boolean) => {
    if (!open) setPending(null);
  };
  const back = oneStepBack(snapshotOf(student));
  const backStage = previousStage(student.stage);

  // ---- Classes -------------------------------------------------------------------------------
  // ponytail: +1 and −1 of today with no instructor (D-136); the Classes tab keeps the date and
  // instructor pickers. Fold the two together if a third place needs them.

  async function handlePlusOne(kind: ClassType, confirm?: string[]) {
    if (locked || markMutation.isPending) return;
    const body = {
      action: 'complete' as const,
      class_type: kind,
      class_date: todayIST(),
      ...(confirm ? { confirm } : {}),
    };
    try {
      const res = await sendWithKey(keys, 'plusOne:' + student.id, body, (key) =>
        markMutation.mutateAsync({ studentId: student.id, body, idempotencyKey: key }),
      );
      setConfirmSameDay(null);
      toast.success(
        res.completed_course
          ? `${student.name} has completed all ${res.progress.total_classes} classes.`
          : classSavedText(kind, res.progress, student.name),
      );
    } catch (err) {
      handleApiError(err, {
        ruleMessages: {
          CLASS_COUNT_OUT_OF_RANGE: PLUS_ONE_FULL_TEXT[kind],
          STUDENT_ARCHIVED: 'This student is archived. Restore the student first.',
        },
        onConfirmRequired: (items) => {
          if (items.some((i) => i.code === 'SAME_DAY_CLASS')) setConfirmSameDay(kind);
        },
      });
    }
  }

  async function handleReduce(kind: ClassType, note: string) {
    const body = {
      action: 'reduce' as const,
      class_type: kind,
      note,
      class_date: todayIST(),
    };
    const res = await sendWithKey(keys, 'reduce:' + student.id, body, (key) =>
      markMutation.mutateAsync({ studentId: student.id, body, idempotencyKey: key }),
    );
    toast.success(reducedText(kind, res.progress));
  }

  // ---- Payment and the rest ------------------------------------------------------------------

  function openPayment() {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set('pay', String(student.id));
        return next;
      },
      { replace: true },
    );
  }

  async function handleRemind() {
    try {
      const res = await sendWithKey(keys, 'remind:' + student.id, null, (key) =>
        remindMutation.mutateAsync({ studentId: student.id, idempotencyKey: key }),
      );
      const msg = formatReminderToast(student.name, res.message);
      if (msg.tone === 'success') toast.success(msg.text);
      else if (msg.tone === 'error') toast.error(msg.text);
      else toast.info(msg.text);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'NO_BALANCE') {
        toast.error('There is no balance to remind about.');
      } else {
        toast.error('Could not send reminder. Try again.');
      }
    }
  }

  async function handleToggleWaBlocked() {
    const next = !student.wa_blocked;
    try {
      await updateMutation.mutateAsync({ wa_blocked: next });
      toast.success(
        next ? 'No WhatsApp messages will be sent to this student.' : 'Messages are on again.',
      );
    } catch (err) {
      handleApiError(err);
    }
  }

  async function handleArchive(reason?: string) {
    if (!reason) return;
    try {
      await archiveMutation.mutateAsync(reason);
      setArchiveOpen(false);
      toast.success('Archived.');
    } catch (err) {
      handleApiError(err);
    }
  }

  async function handleRestore() {
    try {
      await restoreMutation.mutateAsync();
      toast.success('Restored.');
    } catch (err) {
      handleApiError(err);
    }
  }

  // ---- Retest and reissue fees (D-150, BR-FEE-20, BR-STU-24) --------------------------------------
  const licenceClasses = settingsQuery.data?.licence_classes;
  const classLabel =
    licenceClasses?.find((c) => c.code === student.licence_class)?.label ?? student.licence_class;
  const expiredOn = hasLicence ? learnersExpiredOn(student, todayIST()) : null;
  const feeButton = (kind: ExtraFeeKind, text: string) => {
    const price = extraFeePrice(licenceClasses, student.licence_class, kind);
    return (
      <Button variant="secondary" fullWidth disabled={locked} onClick={() => setFeeKind(kind)}>
        {price > 0 ? `${text} ${formatINR(price)}` : text}
      </Button>
    );
  };
  const licenceExtras =
    hasLicence && (student.stage === 'test_failed' || expiredOn) ? (
      <div className="space-y-2">
        {student.stage === 'test_failed' && feeButton('retest', 'Add retest fee')}
        {expiredOn && (
          <>
            <p className="text-[13px] font-medium text-warning-text">
              Learner's licence expired on {formatDate(expiredOn)}.
            </p>
            {feeButton('reissue', 'Add reissue fee')}
          </>
        )}
      </div>
    ) : null;

  const icon = 'h-4 w-4';
  const moreItems: MoreItem[] = [
    {
      label: 'Edit details',
      icon: <Pencil className={icon} aria-hidden="true" />,
      disabled: locked,
      onSelect: () => setEditOpen(true),
    },
    {
      label: 'Give discount',
      icon: <BadgePercent className={icon} aria-hidden="true" />,
      disabled: locked,
      onSelect: () => setDiscountOpen(true),
    },
    {
      label: 'Refund',
      icon: <RotateCcw className={icon} aria-hidden="true" />,
      disabled: isOffline || student.money.paid_paise <= 0,
      onSelect: () => setRefundOpen(true),
    },
    ...(hasLicence && !student.learners_passed_on
      ? [
          {
            label: "Change learner's test date",
            icon: <Calendar className={icon} aria-hidden="true" />,
            disabled: locked,
            onSelect: () => setLearnersDateOpen(true),
          },
        ]
      : []),
    ...(hasLicence
      ? [
          {
            label: 'Change driving test date',
            icon: <Calendar className={icon} aria-hidden="true" />,
            disabled: locked,
            onSelect: () => setTestDateOpen(true),
          },
          {
            label: 'Add retest fee',
            icon: <IndianRupee className={icon} aria-hidden="true" />,
            disabled: locked,
            onSelect: () => setFeeKind('retest'),
          },
          {
            label: 'Add reissue fee',
            icon: <IndianRupee className={icon} aria-hidden="true" />,
            disabled: locked,
            onSelect: () => setFeeKind('reissue'),
          },
          ...(back
            ? [
                {
                  label: 'Go back one step',
                  icon: <Undo2 className={icon} aria-hidden="true" />,
                  disabled: locked,
                  onSelect: () => setGoBackOpen(true),
                },
              ]
            : []),
          {
            label: 'Change step by hand',
            icon: <ListChecks className={icon} aria-hidden="true" />,
            disabled: locked,
            onSelect: () => setChangeStepOpen(true),
          },
        ]
      : []),
    {
      label: student.wa_blocked ? 'Allow WhatsApp messages' : 'Do not message',
      icon: <BellOff className={icon} aria-hidden="true" />,
      disabled: locked,
      onSelect: () => void handleToggleWaBlocked(),
    },
    isArchived
      ? {
          label: 'Restore',
          icon: <RotateCcw className={icon} aria-hidden="true" />,
          disabled: isOffline,
          onSelect: () => void handleRestore(),
        }
      : {
          label: 'Archive',
          icon: <Archive className={icon} aria-hidden="true" />,
          disabled: isOffline,
          danger: true,
          onSelect: () => setArchiveOpen(true),
        },
    // D-120: active, archived and past students alike.
    {
      label: 'Delete student',
      icon: <Trash2 className={icon} aria-hidden="true" />,
      disabled: isOffline,
      danger: true,
      onSelect: () => setDeleteOpen(true),
    },
  ];

  return (
    <>
      <StudentActionCards
        role="staff"
        student={student}
        classes={student.classes}
        balancePaise={student.money.balance_paise}
        permissions={{ collect_fees: true, add_extra_classes: true }}
        disabled={locked}
        onPlusOne={(kind) => void handlePlusOne(kind)}
        busyKind={
          markMutation.isPending && markMutation.variables?.body.action === 'complete'
            ? (markMutation.variables.body.class_type ?? 'road')
            : null
        }
        onReduce={() => setReduceOpen(true)}
        onAddExtraClasses={() => setExtraOpen(true)}
        onTakePayment={openPayment}
        onSendReminder={() => void handleRemind()}
        reminding={remindMutation.isPending}
        onStep={(step) => void runStep(step)}
        stepBusy={updateMutation.isPending || restoring}
        onAddAppNo={() => setEditOpen(true)}
        licenceExtras={licenceExtras}
        moreItems={moreItems}
      />

      {editOpen && (
        <StudentFormDialog
          open={editOpen}
          keys={keys}
          onOpenChange={setEditOpen}
          slug={slug}
          mode="edit"
          studentId={student.id}
          onGroupMismatch={movePrompt.offer}
        />
      )}
      {movePrompt.dialog}

      {refundOpen && (
        <RefundDialog
          open={refundOpen}
          keys={keys}
          onOpenChange={setRefundOpen}
          slug={slug}
          student={student}
        />
      )}

      <DiscountDialog
        slug={slug}
        student={student}
        open={discountOpen}
        onOpenChange={setDiscountOpen}
        keys={keys}
      />

      <ExtraFeeDialog
        slug={slug}
        student={student}
        kind={feeKind}
        pricePaise={feeKind ? extraFeePrice(licenceClasses, student.licence_class, feeKind) : 0}
        classLabel={classLabel}
        onClose={() => setFeeKind(null)}
      />

      <ConfirmDialog
        open={archiveOpen}
        onOpenChange={setArchiveOpen}
        title="Archive this student?"
        consequence="Archived students get no messages and cannot take payments or classes."
        confirmLabel="Archive"
        confirmVariant="danger-outline"
        requireReason
        loading={archiveMutation.isPending}
        onConfirm={(reason) => void handleArchive(reason)}
      />

      {deleteOpen && (
        <DeleteStudentDialog
          slug={slug}
          student={student}
          open={deleteOpen}
          onOpenChange={setDeleteOpen}
        />
      )}

      {/* The next step, when it asks for something. */}
      <TestDateDialog
        slug={slug}
        kind="learners"
        studentIds={[student.id]}
        open={pendingAsks === 'learners_test_date'}
        onOpenChange={closePending}
        step={pendingStep}
      />
      <LearnersPassedDialog
        slug={slug}
        students={[{ id: student.id }]}
        open={pendingAsks === 'passed_on'}
        onOpenChange={closePending}
        step={pendingStep}
      />
      <TestDateDialog
        slug={slug}
        studentIds={[student.id]}
        open={pendingAsks === 'test_date'}
        onOpenChange={closePending}
        step={pendingStep}
      />
      <LicenceIssuedDialog
        student={student}
        open={pendingAsks === 'licence'}
        saving={updateMutation.isPending}
        onOpenChange={closePending}
        onSave={(no, on) => void handleLicenceIssued(no, on)}
      />

      {/* More: a test date changed or cleared without moving a step by the button. */}
      <TestDateDialog
        slug={slug}
        kind="learners"
        studentIds={[student.id]}
        open={learnersDateOpen}
        onOpenChange={setLearnersDateOpen}
      />
      <TestDateDialog
        slug={slug}
        studentIds={[student.id]}
        open={testDateOpen}
        onOpenChange={setTestDateOpen}
      />

      <ChangeStepDialog
        stage={student.stage}
        open={changeStepOpen}
        saving={updateMutation.isPending}
        onOpenChange={setChangeStepOpen}
        onSave={runStageByHand}
      />

      <ConfirmDialog
        open={goBackOpen}
        onOpenChange={setGoBackOpen}
        title={backStage ? `Move ${student.name} back to ${STAGE_LABELS[backStage]}?` : undefined}
        confirmLabel="Move back"
        loading={restoring}
        onConfirm={() => {
          if (back) void restore(student.stage, back);
        }}
      />

      {student.classes && (
        <>
          <ReduceClassDialog
            open={reduceOpen}
            onOpenChange={setReduceOpen}
            studentName={student.name}
            progress={student.classes}
            submitting={markMutation.isPending}
            onConfirm={handleReduce}
          />
          <AddExtraClassesDialog
            open={extraOpen}
            onOpenChange={setExtraOpen}
            slug={slug}
            student={student}
            defaultFeePaise={
              settingsQuery.data?.licence_classes?.find((c) => c.code === student.licence_class)
                ?.extra_class_fee_paise ?? 0
            }
            keys={keys}
          />
          <ConfirmDialog
            open={confirmSameDay !== null}
            onOpenChange={(open) => {
              if (!open) setConfirmSameDay(null);
            }}
            title="Please confirm"
            consequence={sameDayClassText(confirmSameDay ?? 'road', student.name)}
            confirmLabel="Continue anyway"
            onConfirm={() => {
              if (confirmSameDay) void handlePlusOne(confirmSameDay, ['SAME_DAY_CLASS']);
            }}
          />
        </>
      )}
    </>
  );
}
