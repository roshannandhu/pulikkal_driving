import {
  ApiError,
  categoryHasLicence,
  formatDate,
  formatPhoneDisplay,
  previousStage,
  STAGE_LABELS,
  studentMarkVariant,
  type ClassEntry,
  type ClassType,
  type InstructorStageRequest,
  type LicenceClassItem,
  type LicenceStep,
  type StudentLite,
} from '@pulikkal/shared';
import { CalendarCheck, ListChecks, MessageCircle, Phone, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { Drawer } from '../../../components/ui/Drawer';
import { EmptyState } from '../../../components/ui/EmptyState';
import { LPlate } from '../../../components/ui/LPlate';
import { Skeleton } from '../../../components/ui/Skeleton';
import { Timeline, type TimelineItem } from '../../../components/ui/Timeline';
import { toast } from '../../../components/ui/Toast';
import { handleApiError } from '../../../lib/error-handler';
import { type IdempotencyKeys, sendWithKey } from '../../../lib/idempotency';
import { StudentActionCards } from '../../students/components/StudentActionCards';
import { licenceClassLabel } from '../../students/labels';
import {
  canUndoStep,
  instructorRestoreBody,
  snapshotOf,
  stepSavedMessage,
  type LicenceSnapshot,
} from '../../students/lib/licence-step-actions';
import { useClassLog, useSetProgress } from '../api';
import { CLASS_TYPE_LABELS } from '../labels';
import { ProgressDialog } from './progress.dialog';

export interface MyStudentDrawerProps {
  slug: string;
  student: StudentLite | null;
  onOpenChange: (open: boolean) => void;
  licenceClasses?: LicenceClassItem[];
  isOffline?: boolean;
  onPlusOne: (student: StudentLite, kind: ClassType) => void;
  onReduce: (student: StudentLite) => void;
  /** The kind of the +1 of this student that is being saved, if any (D-147). */
  busyKind?: ClassType | null;
  /** Passed only while the instructor's `collect_fees` switch is on (D-093). */
  onCollect?: (student: StudentLite) => void;
  /** Passed only while `add_extra_classes` is on. */
  onAddExtraClass?: (student: StudentLite) => void;
  /** The key map of the host page, for the licence steps (D-084). */
  keys: IdempotencyKeys;
}

const STEP_RULE_MESSAGES = {
  FORBIDDEN: 'You are not allowed to do this. Ask the office.',
  APP_NO_REQUIRED: 'Ask the office to add the application number.',
};

export function formatClassEntryTitle(entry: ClassEntry): string {
  if (entry.kind === 'class') return `Class ${entry.count_after} completed`;
  if (entry.kind === 'reduce') return `Reduced by ${Math.abs(entry.delta)}`;
  if (entry.kind === 'opening') return `Opening classes (${entry.delta})`;
  const sign = entry.delta > 0 ? `+${entry.delta}` : String(entry.delta);
  return `Correction ${sign}`;
}

export function toClassTimelineItems(entries: ClassEntry[]): TimelineItem[] {
  return entries.map((entry) => {
    const tone: TimelineItem['tone'] =
      entry.kind === 'class'
        ? 'success'
        : entry.kind === 'reduce' || entry.kind === 'correction'
          ? 'warning'
          : 'neutral';
    const parts = [
      CLASS_TYPE_LABELS[entry.class_type],
      formatDate(entry.class_date),
      entry.instructor ? `Instructor: ${entry.instructor.name}` : null,
      `Count after: ${entry.count_after}`,
      `Recorded by ${entry.created_by_name} on ${formatDate(entry.created_at)}`,
    ].filter(Boolean);

    return {
      id: String(entry.id),
      title: formatClassEntryTitle(entry),
      meta: parts.join(' · '),
      note: entry.note ?? undefined,
      tone,
    };
  });
}

/**
 * Student details, the three action cards and the class history, for instructors (docs/09
 * SCR-MY-STUDENTS, D-116). The next licence step is one button; a saved step can be undone from its
 * toast, except "Licence issued", after which the student has left the instructor's list.
 */
export function MyStudentDrawer({
  slug,
  student,
  onOpenChange,
  licenceClasses,
  isOffline = false,
  onPlusOne,
  onReduce,
  busyKind = null,
  onCollect,
  onAddExtraClass,
  keys,
}: MyStudentDrawerProps) {
  // D-136: a Licence Only student has no classes, so no EP-CLS-01.
  const classLogQuery = useClassLog(slug, student?.id ?? null, Boolean(student?.classes));
  const progressMutation = useSetProgress(slug);
  /** The open step dialog; `step` is null for "Change step by hand". */
  const [dialog, setDialog] = useState<{
    step: LicenceStep | null;
    before: LicenceSnapshot;
  } | null>(null);
  const [goBackOpen, setGoBackOpen] = useState(false);
  /** The student whose step the server refused for the missing application number (BR-STU-20). */
  const [appNoMissingId, setAppNoMissingId] = useState<number | null>(null);

  function sendStage(studentId: number, body: InstructorStageRequest) {
    return sendWithKey(keys, 'progress:' + studentId, body, (key) =>
      progressMutation.mutateAsync({ studentId, body, idempotencyKey: key }),
    );
  }

  /** Undo and "Go back one step": the earlier stage. Says so only when it happened. */
  async function restore(studentId: number, before: LicenceSnapshot) {
    try {
      await sendStage(studentId, instructorRestoreBody(before));
      setGoBackOpen(false);
      toast.success('Undone.');
    } catch (err) {
      handleApiError(err, { ruleMessages: STEP_RULE_MESSAGES });
    }
  }

  function stepSaved(target: StudentLite, step: LicenceStep, before: LicenceSnapshot) {
    toast.success(
      stepSavedMessage(step.label, target.name),
      canUndoStep('instructor', step.stage)
        ? {
            duration: 10_000,
            action: { label: 'Undo', onClick: () => void restore(target.id, before) },
          }
        : undefined,
    );
  }

  async function runStep(target: StudentLite, step: LicenceStep) {
    const before = snapshotOf(target);
    if (step.asks !== 'none') {
      setDialog({ step, before });
      return;
    }
    try {
      await sendStage(target.id, { stage: step.stage });
      stepSaved(target, step, before);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'APP_NO_REQUIRED') setAppNoMissingId(target.id);
      else handleApiError(err, { ruleMessages: STEP_RULE_MESSAGES });
    }
  }

  const backStage = student ? previousStage(student.stage) : null;

  return (
    <Drawer
      open={Boolean(student)}
      onOpenChange={onOpenChange}
      title={
        student ? (
          <span className="inline-flex min-w-0 items-center gap-2">
            <LPlate size={16} variant={studentMarkVariant(student.category)} />
            <span className="truncate">{student.name}</span>
          </span>
        ) : (
          'Student'
        )
      }
      description={student?.code}
    >
      {student && (
        <div className="space-y-5">
          <div className="flex flex-wrap gap-2">
            <a
              href={`tel:+91${student.whatsapp}`}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-sm border border-border-strong bg-surface px-3 text-[13px] font-semibold text-text hover:bg-muted md:min-h-[36px]"
            >
              <Phone className="h-4 w-4" aria-hidden="true" />
              Call
            </a>
            <a
              href={`https://wa.me/91${student.whatsapp}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-sm bg-whatsapp px-3 text-[13px] font-semibold text-white hover:bg-whatsapp-hover md:min-h-[36px]"
            >
              <MessageCircle className="h-4 w-4" aria-hidden="true" />
              WhatsApp
            </a>
          </div>

          <StudentActionCards
            role="instructor"
            headingAs="h3"
            student={student}
            classes={student.classes}
            balancePaise={student.balance_paise}
            pendingCollectionPaise={student.pending_collection_paise ?? 0}
            permissions={{
              collect_fees: Boolean(onCollect),
              add_extra_classes: Boolean(onAddExtraClass),
            }}
            disabled={isOffline}
            onPlusOne={(kind) => onPlusOne(student, kind)}
            busyKind={busyKind}
            onReduce={() => onReduce(student)}
            onAddExtraClasses={() => onAddExtraClass?.(student)}
            onTakePayment={() => onCollect?.(student)}
            onStep={(step) => void runStep(student, step)}
            stepBusy={progressMutation.isPending}
            appNoMissing={appNoMissingId === student.id}
            moreItems={
              categoryHasLicence(student.category)
                ? [
                    ...(backStage
                      ? [
                          {
                            label: 'Go back one step',
                            icon: <Undo2 className="h-4 w-4" aria-hidden="true" />,
                            disabled: isOffline,
                            onSelect: () => setGoBackOpen(true),
                          },
                        ]
                      : []),
                    {
                      label: 'Change step by hand',
                      icon: <ListChecks className="h-4 w-4" aria-hidden="true" />,
                      disabled: isOffline,
                      onSelect: () => setDialog({ step: null, before: snapshotOf(student) }),
                    },
                  ]
                : []
            }
          />

          <dl className="grid grid-cols-2 gap-3 rounded-md border border-border bg-subtle p-4 text-[13px]">
            <div>
              <dt className="font-semibold text-text-muted">WhatsApp</dt>
              <dd className="tabular mt-0.5 text-text">{formatPhoneDisplay(student.whatsapp)}</dd>
            </div>
            <div>
              <dt className="font-semibold text-text-muted">Alt phone</dt>
              <dd className="tabular mt-0.5 text-text">
                {student.alt_phone ? formatPhoneDisplay(student.alt_phone) : '—'}
              </dd>
            </div>
            <div>
              <dt className="font-semibold text-text-muted">Gender</dt>
              <dd className="mt-0.5 capitalize text-text">{student.gender ?? '—'}</dd>
            </div>
            <div>
              <dt className="font-semibold text-text-muted">Licence class</dt>
              <dd className="mt-0.5 text-text">
                {licenceClassLabel(student.licence_class, licenceClasses)}
              </dd>
            </div>
            {categoryHasLicence(student.category) && !student.learners_passed_on && (
              <div>
                <dt className="font-semibold text-text-muted">Learner&apos;s test date</dt>
                <dd className="tabular mt-0.5 text-text">
                  {student.learners_test_date ? formatDate(student.learners_test_date) : '—'}
                </dd>
              </div>
            )}
            {categoryHasLicence(student.category) && (
              <div>
                <dt className="font-semibold text-text-muted">Test date</dt>
                <dd className="tabular mt-0.5 text-text">
                  {student.test_date ? formatDate(student.test_date) : '—'}
                </dd>
              </div>
            )}
          </dl>

          {student.classes && (
            <div className="space-y-3">
              <h3 className="text-[14px] font-bold text-text">Class history</h3>
              {classLogQuery.isLoading ? (
                <Skeleton shape="text" />
              ) : classLogQuery.isError ? (
                <EmptyState
                  icon={<CalendarCheck className="h-6 w-6" />}
                  message="Could not load class history."
                  primaryAction={{
                    label: 'Try again',
                    onClick: () => void classLogQuery.refetch(),
                  }}
                />
              ) : classLogQuery.data && classLogQuery.data.items.length > 0 ? (
                <Timeline items={toClassTimelineItems(classLogQuery.data.items)} />
              ) : (
                <p className="text-[13px] text-text-muted">No classes marked yet.</p>
              )}
            </div>
          )}
          <ProgressDialog
            slug={slug}
            student={student}
            open={dialog !== null}
            onOpenChange={(open) => {
              if (!open) setDialog(null);
            }}
            keys={keys}
            step={dialog?.step}
            onAppNoMissing={() => setAppNoMissingId(student.id)}
            onSaved={(past) => {
              if (dialog?.step) stepSaved(student, dialog.step, dialog.before);
              if (past) onOpenChange(false);
            }}
          />
          <ConfirmDialog
            open={goBackOpen}
            onOpenChange={setGoBackOpen}
            title={
              backStage ? `Move ${student.name} back to ${STAGE_LABELS[backStage]}?` : undefined
            }
            confirmLabel="Move back"
            loading={progressMutation.isPending}
            onConfirm={() => {
              if (backStage) void restore(student.id, { ...snapshotOf(student), stage: backStage });
            }}
          />
        </div>
      )}
    </Drawer>
  );
}
