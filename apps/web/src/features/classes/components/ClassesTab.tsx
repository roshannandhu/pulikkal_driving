import { ApiError, todayIST, type Student } from '@pulikkal/shared';
import { CalendarCheck } from 'lucide-react';
import { useState } from 'react';
import { ClassTick } from '../../../components/motion/ClassTick';
import { Badge } from '../../../components/ui/Badge';
import { CLASS_STATUS_BADGE } from '../../../components/ui/badge-tones';
import { Button } from '../../../components/ui/Button';
import { Card, CardBody, CardHeader, CardTitle } from '../../../components/ui/Card';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { DateField } from '../../../components/ui/DateField';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Select } from '../../../components/ui/Select';
import { Skeleton } from '../../../components/ui/Skeleton';
import { Timeline } from '../../../components/ui/Timeline';
import { toast } from '../../../components/ui/Toast';
import { useIsOffline } from '../../../lib/app-status';
import { handleApiError } from '../../../lib/error-handler';
import { type IdempotencyKeys, sendWithKey } from '../../../lib/idempotency';
import { useSettings } from '../../settings/api';
import { useStaff, useUpdateStudent } from '../../students/api';
import { useClassLog, useMarkClass } from '../api';
import { AddExtraClassesDialog } from './add-extra-classes.dialog';
import { ChangeTotalClassesDialog } from './change-total.dialog';
import { ClassCorrectionDialog } from './class-correction.dialog';
import { toClassTimelineItems } from './MyStudentDrawer';
import { ReduceClassDialog } from './reduce-class.dialog';

export interface ClassesTabProps {
  slug: string;
  student: Student;
  keys: IdempotencyKeys;
}

/**
 * Classes tab on SCR-STUDENT-PROFILE (docs/09 §5), rendered for Learning students (staff/owner).
 */
export function ClassesTab({ slug, student, keys }: ClassesTabProps) {
  const isOffline = useIsOffline();
  const isArchived = student.status === 'archived';
  const today = todayIST();

  const [classDate, setClassDate] = useState(today);
  // D-136: who taught is chosen here; empty by default (no assigned instructor).
  const [instructorId, setInstructorId] = useState('');
  const [lastDirection, setLastDirection] = useState<'up' | 'down' | null>(null);
  const [completedCourse, setCompletedCourse] = useState(false);
  const [reduceOpen, setReduceOpen] = useState(false);
  const [extraOpen, setExtraOpen] = useState(false);
  const [correctionOpen, setCorrectionOpen] = useState(false);
  const [totalOpen, setTotalOpen] = useState(false);
  const [confirmSameDay, setConfirmSameDay] = useState(false);

  const classLogQuery = useClassLog(slug, student.id);
  const instructorsQuery = useStaff(slug, { instructors: '1' });
  const settingsQuery = useSettings(slug);
  const markMutation = useMarkClass(slug);
  const updateStudentMutation = useUpdateStudent(slug, student.id);

  const defaultExtraFeePaise =
    settingsQuery.data?.licence_classes?.find((c) => c.code === student.licence_class)
      ?.extra_class_fee_paise ?? 0;

  const progress = classLogQuery.data?.progress ?? student.classes;
  if (!progress) return null;

  const { completed_classes, total_classes, hours_per_class, class_status } = progress;
  const hoursDone = completed_classes * hours_per_class;
  const classesLeft = Math.max(0, total_classes - completed_classes);
  const isComplete = completed_classes >= total_classes && total_classes > 0;
  const statusBadge = CLASS_STATUS_BADGE[class_status];

  const instructorOptions = [
    { value: '', label: 'No instructor' },
    ...(instructorsQuery.data?.items ?? []).map((s) => ({
      value: String(s.id),
      label: s.name,
    })),
  ];

  async function handlePlusOne(confirm?: string[]) {
    if (isOffline || isArchived || markMutation.isPending) return;
    try {
      const body = {
        action: 'complete' as const,
        class_date: classDate,
        ...(instructorId ? { instructor_staff_id: Number(instructorId) } : {}),
        ...(confirm ? { confirm } : {}),
      };
      const res = await sendWithKey(keys, 'plusOne:' + student.id, body, (key) =>
        markMutation.mutateAsync({
          studentId: student.id,
          body,
          idempotencyKey: key,
        }),
      );
      setLastDirection('up');
      if (res.completed_course) {
        setCompletedCourse(true);
      } else {
        toast.success(
          `Class ${res.progress.completed_classes} of ${res.progress.total_classes} saved for ${student.name}.`,
        );
      }
      setConfirmSameDay(false);
    } catch (err) {
      if (err instanceof ApiError) {
        handleApiError(err, {
          ruleMessages: {
            CLASS_COUNT_OUT_OF_RANGE: 'All classes are already completed for this student.',
            STUDENT_ARCHIVED: 'This student is archived. Restore the student first.',
          },
          onConfirmRequired: (items) => {
            if (items.some((i) => i.code === 'SAME_DAY_CLASS')) {
              setConfirmSameDay(true);
            }
          },
        });
      }
    }
  }

  async function handleReduce(note: string) {
    const body = {
      action: 'reduce' as const,
      note,
      class_date: classDate,
      ...(instructorId ? { instructor_staff_id: Number(instructorId) } : {}),
    };
    const res = await sendWithKey(keys, 'reduce:' + student.id, body, (key) =>
      markMutation.mutateAsync({
        studentId: student.id,
        body,
        idempotencyKey: key,
      }),
    );
    setLastDirection('down');
    setCompletedCourse(false);
    toast.success(`Reduced to ${res.progress.completed_classes} of ${res.progress.total_classes}.`);
  }

  async function handleCorrect(delta: number, note: string) {
    const body = {
      action: 'correct' as const,
      delta,
      note,
      class_date: classDate,
      ...(instructorId ? { instructor_staff_id: Number(instructorId) } : {}),
    };
    const res = await sendWithKey(keys, 'correct:' + student.id, body, (key) =>
      markMutation.mutateAsync({
        studentId: student.id,
        body,
        idempotencyKey: key,
      }),
    );
    setLastDirection(delta > 0 ? 'up' : 'down');
    setCompletedCourse(res.completed_course);
    toast.success(
      `Class count corrected to ${res.progress.completed_classes} of ${res.progress.total_classes}.`,
    );
  }

  async function handleChangeTotal(newTotal: number, reason: string) {
    await updateStudentMutation.mutateAsync({
      total_classes: newTotal,
      classes_change_reason: reason,
    });
    void classLogQuery.refetch();
    toast.success(`Total classes is now ${newTotal}.`);
  }

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      <Card className="lg:col-span-5">
        <CardHeader action={<Badge tone={statusBadge.tone}>{statusBadge.label}</Badge>}>
          <CardTitle as="h2">Classes</CardTitle>
        </CardHeader>
        <CardBody className="flex flex-col items-center gap-5">
          <ClassTick
            size="lg"
            completed={completed_classes}
            total={total_classes}
            lastDirection={lastDirection}
            completedCourse={completedCourse}
            alreadyComplete={isComplete && !completedCourse}
            hoursLabel={`${hoursDone} h done`}
            remainingLabel={`${classesLeft} ${classesLeft === 1 ? 'class' : 'classes'} left`}
            onCourseCompleteToast={() => {
              toast.success(`${student.name} has completed all ${total_classes} classes.`);
            }}
            label={`Class progress for ${student.name}`}
          />

          <div className="grid w-full grid-cols-1 gap-3 sm:grid-cols-2">
            <DateField
              label="Class date"
              value={classDate}
              min={student.enrol_date}
              max={today}
              disabled={isArchived}
              onChange={(v) => setClassDate(v || today)}
            />
            <Select
              label="Instructor"
              value={instructorId}
              disabled={isArchived}
              options={instructorOptions}
              onChange={setInstructorId}
            />
          </div>

          <div className="flex w-full items-center gap-2">
            <Button
              variant="secondary"
              size="lg"
              disabled={isArchived || isOffline || markMutation.isPending || completed_classes <= 0}
              onClick={() => setReduceOpen(true)}
              className="min-h-[48px] w-24 shrink-0"
            >
              −1
            </Button>
            <Button
              variant="primary"
              size="lg"
              loading={markMutation.isPending}
              disabled={isArchived || isOffline || isComplete}
              onClick={() => void handlePlusOne()}
              className="min-h-[48px] flex-1"
            >
              +1 class
            </Button>
          </div>

          <div className="flex w-full flex-wrap gap-2 border-t border-border pt-4">
            <Button
              variant="secondary"
              size="sm"
              disabled={isArchived || isOffline}
              onClick={() => setExtraOpen(true)}
            >
              Add extra classes
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={isArchived || isOffline}
              onClick={() => setCorrectionOpen(true)}
            >
              Correction
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={isArchived || isOffline}
              onClick={() => setTotalOpen(true)}
            >
              Change total classes
            </Button>
          </div>
        </CardBody>
      </Card>

      <Card className="lg:col-span-7">
        <CardHeader>
          <CardTitle as="h2">Class history</CardTitle>
        </CardHeader>
        <CardBody>
          {classLogQuery.isLoading ? (
            <Skeleton shape="text" />
          ) : classLogQuery.isError ? (
            <EmptyState
              icon={<CalendarCheck className="h-6 w-6" />}
              message="Could not load class history."
              primaryAction={{ label: 'Try again', onClick: () => void classLogQuery.refetch() }}
            />
          ) : classLogQuery.data && classLogQuery.data.items.length > 0 ? (
            <Timeline items={toClassTimelineItems(classLogQuery.data.items)} />
          ) : (
            <EmptyState
              icon={<CalendarCheck className="h-6 w-6" />}
              message="No classes marked yet. Press +1 class after the first class."
            />
          )}
        </CardBody>
      </Card>

      <ReduceClassDialog
        open={reduceOpen}
        onOpenChange={setReduceOpen}
        studentName={student.name}
        completedClasses={completed_classes}
        totalClasses={total_classes}
        submitting={markMutation.isPending}
        onConfirm={handleReduce}
      />

      <AddExtraClassesDialog
        open={extraOpen}
        onOpenChange={setExtraOpen}
        slug={slug}
        student={student}
        defaultFeePaise={defaultExtraFeePaise}
        keys={keys}
      />

      <ClassCorrectionDialog
        open={correctionOpen}
        onOpenChange={setCorrectionOpen}
        completedClasses={completed_classes}
        totalClasses={total_classes}
        submitting={markMutation.isPending}
        onConfirm={handleCorrect}
      />

      <ChangeTotalClassesDialog
        open={totalOpen}
        onOpenChange={setTotalOpen}
        completedClasses={completed_classes}
        currentTotal={total_classes}
        submitting={updateStudentMutation.isPending}
        onConfirm={handleChangeTotal}
      />

      <ConfirmDialog
        open={confirmSameDay}
        onOpenChange={setConfirmSameDay}
        title="Please confirm"
        consequence={`A class is already marked on this date for ${student.name}. Add another?`}
        confirmLabel="Continue anyway"
        onConfirm={() => void handlePlusOne(['SAME_DAY_CLASS'])}
      />
    </div>
  );
}
