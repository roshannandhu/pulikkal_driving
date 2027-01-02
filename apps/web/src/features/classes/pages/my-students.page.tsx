import { addDays, ApiError, todayIST, type ClassType, type StudentLite } from '@pulikkal/shared';
import { Plus, Search, Users } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { Button } from '../../../components/ui/Button';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Input } from '../../../components/ui/Input';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { Skeleton } from '../../../components/ui/Skeleton';
import { toast } from '../../../components/ui/Toast';
import { useIsOffline } from '../../../lib/app-status';
import { handleApiError } from '../../../lib/error-handler';
import { type IdempotencyKeys, sendWithKey } from '../../../lib/idempotency';
import { useInstructorPermissions } from '../../auth/api';
import { useSettings } from '../../settings/api';
import { useMarkClass, useMyStudents } from '../api';
import { AddStudentDialog } from '../components/add-student.dialog';
import { CollectDialog } from '../components/collect.dialog';
import { ExtraClassDialog } from '../components/extra-class.dialog';
import { MyStudentCard } from '../components/MyStudentCard';
import { MyStudentDrawer } from '../components/MyStudentDrawer';
import { ReduceClassDialog } from '../components/reduce-class.dialog';
import { classSavedText, PLUS_ONE_FULL_TEXT, reducedText, sameDayClassText } from '../labels';

/**
 * Shared state hook for +1, -1, SAME_DAY_CLASS confirm, and per-student idempotency keys
 * across SCR-MY-STUDENTS and SCR-DASH-INSTRUCTOR (docs/09 §5).
 */
export function useInstructorClassActions(slug: string) {
  const isOffline = useIsOffline();
  const markMutation = useMarkClass(slug);
  // The five switches of BR-STU-18 (D-093): a control that is off is not drawn at all.
  const permissions = useInstructorPermissions();
  const [dateChoice, setDateChoice] = useState<'today' | 'yesterday'>('today');
  /** The +1 being saved: whose, and which kind (D-147). */
  const [busy, setBusy] = useState<{ id: number; kind: ClassType } | null>(null);
  const [directionMap, setDirectionMap] = useState<Record<number, 'up' | 'down'>>({});
  const [completedCourseIds, setCompletedCourseIds] = useState<Set<number>>(() => new Set());
  const [reduceStudent, setReduceStudent] = useState<StudentLite | null>(null);
  const [collectStudent, setCollectStudent] = useState<StudentLite | null>(null);
  const [extraClassStudent, setExtraClassStudent] = useState<StudentLite | null>(null);
  const [confirmSameDay, setConfirmSameDay] = useState<{
    student: StudentLite;
    classDate: string;
    kind: ClassType;
  } | null>(null);

  const idemKeys = useRef<IdempotencyKeys>(new Map());
  const inFlightRef = useRef<Set<number>>(new Set());

  function resolveClassDate(): string {
    const today = todayIST();
    return dateChoice === 'yesterday' ? addDays(today, -1) : today;
  }

  async function runPlusOne(
    student: StudentLite,
    kind: ClassType,
    confirm?: string[],
    explicitDate?: string,
  ) {
    if (isOffline || inFlightRef.current.has(student.id)) return;
    inFlightRef.current.add(student.id);
    setBusy({ id: student.id, kind });
    const classDate = explicitDate ?? resolveClassDate();
    try {
      const body = {
        action: 'complete' as const,
        class_type: kind,
        class_date: classDate,
        ...(confirm ? { confirm } : {}),
      };
      const res = await sendWithKey(idemKeys.current, 'plusOne:' + student.id, body, (key) =>
        markMutation.mutateAsync({
          studentId: student.id,
          body,
          idempotencyKey: key,
        }),
      );
      setDirectionMap((prev) => ({ ...prev, [student.id]: 'up' }));
      if (res.completed_course) {
        setCompletedCourseIds((prev) => {
          const next = new Set(prev);
          next.add(student.id);
          return next;
        });
      } else {
        toast.success(classSavedText(kind, res.progress, student.name));
      }
      setConfirmSameDay(null);
    } catch (err) {
      if (err instanceof ApiError) {
        handleApiError(err, {
          ruleMessages: {
            CLASS_COUNT_OUT_OF_RANGE: PLUS_ONE_FULL_TEXT[kind],
            STUDENT_ARCHIVED: 'This student is archived. Ask the office.',
            FORBIDDEN: 'This student is no longer in the current list. Ask the office.',
          },
          onConfirmRequired: (items) => {
            if (items.some((i) => i.code === 'SAME_DAY_CLASS')) {
              setConfirmSameDay({ student, classDate, kind });
            }
          },
        });
      } else {
        toast.error('Not saved. Check the internet and tap again.');
      }
    } finally {
      inFlightRef.current.delete(student.id);
      setBusy((prev) => (prev?.id === student.id ? null : prev));
    }
  }

  async function runReduce(student: StudentLite, kind: ClassType, note: string) {
    const classDate = resolveClassDate();
    const body = { action: 'reduce' as const, class_type: kind, note, class_date: classDate };
    const res = await sendWithKey(idemKeys.current, 'reduce:' + student.id, body, (key) =>
      markMutation.mutateAsync({
        studentId: student.id,
        body,
        idempotencyKey: key,
      }),
    );
    setDirectionMap((prev) => ({ ...prev, [student.id]: 'down' }));
    toast.success(reducedText(kind, res.progress));
  }

  return {
    isOffline,
    canCollect: permissions?.collect_fees ?? false,
    canAddExtraClasses: permissions?.add_extra_classes ?? false,
    addStudentTypes: permissions?.add_students ?? [],
    keys: idemKeys.current,
    dateChoice,
    setDateChoice,
    /** The kind of the +1 of this student that is being saved, if any. */
    busyKindOf: (studentId: number | undefined) =>
      busy && busy.id === studentId ? busy.kind : null,
    directionMap,
    completedCourseIds,
    reduceStudent,
    setReduceStudent,
    collectStudent,
    setCollectStudent,
    extraClassStudent,
    setExtraClassStudent,
    confirmSameDay,
    setConfirmSameDay,
    runPlusOne,
    runReduce,
    isReducing: markMutation.isPending,
    handleCourseCompleteToast: (student: StudentLite) => {
      toast.success(
        `${student.name} has completed all ${student.classes?.total_classes ?? 0} classes.`,
      );
    },
  };
}

/**
 * SCR-MY-STUDENTS (docs/09 §5): Instructor student list with +1, -1, class date and drawer.
 */
export function MyStudentsPage() {
  const { slug = '' } = useParams<{ slug: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const search = searchParams.get('q') ?? '';
  function setSearch(nextValue: string) {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (nextValue) next.set('q', nextValue);
        else next.delete('q');
        return next;
      },
      { replace: true },
    );
  }
  const [drawerStudentId, setDrawerStudentId] = useState<number | null>(null);
  const [addOpen, setAddOpen] = useState(false);

  const studentsQuery = useMyStudents(slug, search.trim() || undefined);
  const settingsQuery = useSettings(slug);
  const actions = useInstructorClassActions(slug);

  // Support CommandMenu handoff via ?student=<id>
  const studentParam = searchParams.get('student');
  useEffect(() => {
    if (!studentParam || !studentsQuery.data) return;
    const match = studentsQuery.data.items.find((s) => String(s.id) === studentParam);
    if (match) {
      setDrawerStudentId(match.id);
    }
  }, [studentParam, studentsQuery.data]);

  const items = studentsQuery.data?.items ?? [];
  const drawerStudent =
    drawerStudentId !== null ? (items.find((s) => s.id === drawerStudentId) ?? null) : null;

  function handleDrawerOpenChange(open: boolean) {
    if (!open) {
      setDrawerStudentId(null);
      if (searchParams.has('student')) {
        setSearchParams(
          (prev) => {
            const next = new URLSearchParams(prev);
            next.delete('student');
            return next;
          },
          { replace: true },
        );
      }
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-[28px] font-bold uppercase leading-[1.1] tracking-[0.02em] text-text md:text-[32px]">
          Students
        </h1>
        <div className="flex flex-wrap items-center gap-3">
          <SegmentedControl
            aria-label="Class date"
            value={actions.dateChoice}
            onChange={(v) => actions.setDateChoice(v as 'today' | 'yesterday')}
            options={[
              { value: 'today', label: 'Today' },
              { value: 'yesterday', label: 'Yesterday' },
            ]}
          />
          {actions.addStudentTypes.length > 0 && (
            <Button
              variant="primary"
              icon={<Plus className="h-4 w-4" />}
              disabled={actions.isOffline}
              onClick={() => setAddOpen(true)}
            >
              Add student
            </Button>
          )}
        </div>
      </div>

      <Input
        aria-label="Search students"
        placeholder="Search name, code or phone…"
        leadingIcon={<Search className="h-4 w-4" />}
        value={search}
        clearable
        onClear={() => setSearch('')}
        onChange={(e) => setSearch(e.target.value)}
        wrapperClassName="max-w-md"
      />

      {studentsQuery.isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Skeleton shape="stat" />
          <Skeleton shape="stat" />
        </div>
      ) : studentsQuery.isError ? (
        <EmptyState
          icon={<Users className="h-6 w-6" />}
          message="Could not load the students."
          primaryAction={{ label: 'Try again', onClick: () => void studentsQuery.refetch() }}
        />
      ) : items.length === 0 ? (
        search.trim() ? (
          <EmptyState
            icon={<Users className="h-6 w-6" />}
            message={`No student matches "${search.trim()}".`}
            primaryAction={{ label: 'Clear search', onClick: () => setSearch('') }}
          />
        ) : (
          <EmptyState
            icon={<Users className="h-6 w-6" />}
            message="No current students in this branch yet."
          />
        )
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {items.map((student) => (
            <MyStudentCard
              key={student.id}
              student={student}
              lastDirection={actions.directionMap[student.id] ?? null}
              completedCourse={actions.completedCourseIds.has(student.id)}
              busyKind={actions.busyKindOf(student.id)}
              isOffline={actions.isOffline}
              licenceClasses={settingsQuery.data?.licence_classes}
              onPlusOne={(s, kind) => void actions.runPlusOne(s, kind)}
              onReduce={(s) => actions.setReduceStudent(s)}
              onAddExtraClass={
                actions.canAddExtraClasses ? (s) => actions.setExtraClassStudent(s) : undefined
              }
              onOpenDrawer={(s) => setDrawerStudentId(s.id)}
              onCourseCompleteToast={actions.handleCourseCompleteToast}
            />
          ))}
        </div>
      )}

      {actions.reduceStudent?.classes && (
        <ReduceClassDialog
          open={Boolean(actions.reduceStudent)}
          onOpenChange={(open) => {
            if (!open) actions.setReduceStudent(null);
          }}
          studentName={actions.reduceStudent.name}
          progress={actions.reduceStudent.classes}
          submitting={actions.isReducing}
          onConfirm={(kind, note) => actions.runReduce(actions.reduceStudent!, kind, note)}
        />
      )}

      <ConfirmDialog
        open={Boolean(actions.confirmSameDay)}
        onOpenChange={(open) => {
          if (!open) actions.setConfirmSameDay(null);
        }}
        title="Please confirm"
        consequence={
          actions.confirmSameDay
            ? sameDayClassText(actions.confirmSameDay.kind, actions.confirmSameDay.student.name)
            : ''
        }
        confirmLabel="Continue anyway"
        onConfirm={() => {
          if (actions.confirmSameDay) {
            void actions.runPlusOne(
              actions.confirmSameDay.student,
              actions.confirmSameDay.kind,
              ['SAME_DAY_CLASS'],
              actions.confirmSameDay.classDate,
            );
          }
        }}
      />

      {actions.collectStudent && (
        <CollectDialog
          open={Boolean(actions.collectStudent)}
          keys={actions.keys}
          onOpenChange={(open) => {
            if (!open) actions.setCollectStudent(null);
          }}
          slug={slug}
          student={items.find((s) => s.id === actions.collectStudent?.id) ?? actions.collectStudent}
        />
      )}

      {actions.extraClassStudent && (
        <ExtraClassDialog
          open={Boolean(actions.extraClassStudent)}
          keys={actions.keys}
          onOpenChange={(open) => {
            if (!open) actions.setExtraClassStudent(null);
          }}
          slug={slug}
          student={
            items.find((s) => s.id === actions.extraClassStudent?.id) ?? actions.extraClassStudent
          }
        />
      )}

      <MyStudentDrawer
        slug={slug}
        student={drawerStudent}
        onOpenChange={handleDrawerOpenChange}
        licenceClasses={settingsQuery.data?.licence_classes}
        isOffline={actions.isOffline}
        keys={actions.keys}
        onPlusOne={(s, kind) => void actions.runPlusOne(s, kind)}
        onReduce={(s) => actions.setReduceStudent(s)}
        busyKind={actions.busyKindOf(drawerStudent?.id)}
        onCollect={actions.canCollect ? (s) => actions.setCollectStudent(s) : undefined}
        onAddExtraClass={
          actions.canAddExtraClasses ? (s) => actions.setExtraClassStudent(s) : undefined
        }
      />

      {actions.addStudentTypes.length > 0 && (
        <AddStudentDialog
          slug={slug}
          open={addOpen}
          onOpenChange={setAddOpen}
          options={(settingsQuery.data?.enrol_options ?? []).filter((o) =>
            actions.addStudentTypes.includes(o.category),
          )}
          keys={actions.keys}
        />
      )}
    </div>
  );
}
