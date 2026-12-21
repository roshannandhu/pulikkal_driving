import { addDays, ApiError, todayIST, type StudentLite } from '@pulikkal/shared';
import { Search, Users } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Input } from '../../../components/ui/Input';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { Skeleton } from '../../../components/ui/Skeleton';
import { toast } from '../../../components/ui/Toast';
import { useIsOffline } from '../../../lib/app-status';
import { handleApiError } from '../../../lib/error-handler';
import { createIdempotencyKey } from '../../../lib/idempotency';
import { useSettings } from '../../settings/api';
import { useMarkClass, useMyStudents } from '../api';
import { MyStudentCard } from '../components/MyStudentCard';
import { MyStudentDrawer } from '../components/MyStudentDrawer';
import { ReduceClassDialog } from '../components/reduce-class.dialog';

const KEY_TTL_MS = 120_000;

interface PendingKeyEntry {
  key: string;
  createdAt: number;
}

/**
 * Shared state hook for +1, -1, SAME_DAY_CLASS confirm, and per-student idempotency keys
 * across SCR-MY-STUDENTS and SCR-DASH-INSTRUCTOR (docs/09 §5).
 */
export function useInstructorClassActions(slug: string) {
  const isOffline = useIsOffline();
  const markMutation = useMarkClass(slug);
  const [dateChoice, setDateChoice] = useState<'today' | 'yesterday'>('today');
  const [busyStudentId, setBusyStudentId] = useState<number | null>(null);
  const [directionMap, setDirectionMap] = useState<Record<number, 'up' | 'down'>>({});
  const [completedCourseIds, setCompletedCourseIds] = useState<Set<number>>(() => new Set());
  const [reduceStudent, setReduceStudent] = useState<StudentLite | null>(null);
  const [confirmSameDay, setConfirmSameDay] = useState<{
    student: StudentLite;
    classDate: string;
  } | null>(null);

  const pendingKeysRef = useRef<Map<number, PendingKeyEntry>>(new Map());
  const inFlightRef = useRef<Set<number>>(new Set());

  function getOrCreateKey(studentId: number): string {
    const existing = pendingKeysRef.current.get(studentId);
    if (existing && Date.now() - existing.createdAt < KEY_TTL_MS) {
      return existing.key;
    }
    const next = createIdempotencyKey();
    pendingKeysRef.current.set(studentId, { key: next, createdAt: Date.now() });
    return next;
  }

  function clearKey(studentId: number) {
    pendingKeysRef.current.delete(studentId);
  }

  function resolveClassDate(): string {
    const today = todayIST();
    return dateChoice === 'yesterday' ? addDays(today, -1) : today;
  }

  async function runPlusOne(student: StudentLite, confirm?: string[], explicitDate?: string) {
    if (isOffline || inFlightRef.current.has(student.id)) return;
    inFlightRef.current.add(student.id);
    setBusyStudentId(student.id);
    const classDate = explicitDate ?? resolveClassDate();
    const idempotencyKey = getOrCreateKey(student.id);

    try {
      const res = await markMutation.mutateAsync({
        studentId: student.id,
        body: {
          action: 'complete',
          class_date: classDate,
          ...(confirm ? { confirm } : {}),
        },
        idempotencyKey,
      });
      clearKey(student.id);
      setDirectionMap((prev) => ({ ...prev, [student.id]: 'up' }));
      if (res.completed_course) {
        setCompletedCourseIds((prev) => {
          const next = new Set(prev);
          next.add(student.id);
          return next;
        });
      } else {
        toast.success(
          `Class ${res.progress.completed_classes} of ${res.progress.total_classes} saved for ${student.name}.`,
        );
      }
      setConfirmSameDay(null);
    } catch (err) {
      if (err instanceof ApiError) {
        clearKey(student.id);
        handleApiError(err, {
          ruleMessages: {
            CLASS_COUNT_OUT_OF_RANGE: 'All classes are already completed for this student.',
            STUDENT_ARCHIVED: 'This student is archived. Ask the office.',
            FORBIDDEN: 'This student is not assigned to you.',
          },
          onConfirmRequired: (items) => {
            if (items.some((i) => i.code === 'SAME_DAY_CLASS')) {
              setConfirmSameDay({ student, classDate });
            }
          },
        });
      } else {
        toast.error('Not saved. Check the internet and tap again.');
      }
    } finally {
      inFlightRef.current.delete(student.id);
      setBusyStudentId((prev) => (prev === student.id ? null : prev));
    }
  }

  async function runReduce(student: StudentLite, note: string) {
    const classDate = resolveClassDate();
    const idempotencyKey = createIdempotencyKey();
    const res = await markMutation.mutateAsync({
      studentId: student.id,
      body: { action: 'reduce', note, class_date: classDate },
      idempotencyKey,
    });
    setDirectionMap((prev) => ({ ...prev, [student.id]: 'down' }));
    toast.success(
      `Reduced to ${res.progress.completed_classes} of ${res.progress.total_classes}.`,
    );
  }

  return {
    isOffline,
    dateChoice,
    setDateChoice,
    busyStudentId,
    directionMap,
    completedCourseIds,
    reduceStudent,
    setReduceStudent,
    confirmSameDay,
    setConfirmSameDay,
    runPlusOne,
    runReduce,
    isReducing: markMutation.isPending,
    handleCourseCompleteToast: (student: StudentLite) => {
      toast.success(
        `${student.name} has completed all ${student.classes.total_classes} classes.`,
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
  const [search, setSearch] = useState('');
  const [drawerStudent, setDrawerStudent] = useState<StudentLite | null>(null);

  const studentsQuery = useMyStudents(slug, search.trim() || undefined);
  const settingsQuery = useSettings(slug);
  const actions = useInstructorClassActions(slug);

  // Support CommandMenu handoff via ?student=<id>
  const studentParam = searchParams.get('student');
  useEffect(() => {
    if (!studentParam || !studentsQuery.data) return;
    const match = studentsQuery.data.items.find((s) => String(s.id) === studentParam);
    if (match) {
      setDrawerStudent(match);
    }
  }, [studentParam, studentsQuery.data]);

  const items = studentsQuery.data?.items ?? [];

  function handleDrawerOpenChange(open: boolean) {
    if (!open) {
      setDrawerStudent(null);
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
          My students
        </h1>
        <SegmentedControl
          aria-label="Class date"
          value={actions.dateChoice}
          onChange={(v) => actions.setDateChoice(v as 'today' | 'yesterday')}
          options={[
            { value: 'today', label: 'Today' },
            { value: 'yesterday', label: 'Yesterday' },
          ]}
        />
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
          message="Could not load your students."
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
            message="No students are assigned to you yet. Ask the office to assign students."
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
              isBusy={actions.busyStudentId === student.id}
              isOffline={actions.isOffline}
              licenceClasses={settingsQuery.data?.licence_classes}
              onPlusOne={(s) => void actions.runPlusOne(s)}
              onReduce={(s) => actions.setReduceStudent(s)}
              onOpenDrawer={(s) => setDrawerStudent(s)}
              onCourseCompleteToast={actions.handleCourseCompleteToast}
            />
          ))}
        </div>
      )}

      {actions.reduceStudent && (
        <ReduceClassDialog
          open={Boolean(actions.reduceStudent)}
          onOpenChange={(open) => {
            if (!open) actions.setReduceStudent(null);
          }}
          studentName={actions.reduceStudent.name}
          completedClasses={actions.reduceStudent.classes.completed_classes}
          totalClasses={actions.reduceStudent.classes.total_classes}
          submitting={actions.isReducing}
          onConfirm={(note) => actions.runReduce(actions.reduceStudent!, note)}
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
            ? `A class is already marked on this date for ${actions.confirmSameDay.student.name}. Add another?`
            : ''
        }
        confirmLabel="Continue anyway"
        onConfirm={() => {
          if (actions.confirmSameDay) {
            void actions.runPlusOne(
              actions.confirmSameDay.student,
              ['SAME_DAY_CLASS'],
              actions.confirmSameDay.classDate,
            );
          }
        }}
      />

      <MyStudentDrawer
        slug={slug}
        student={drawerStudent}
        onOpenChange={handleDrawerOpenChange}
        licenceClasses={settingsQuery.data?.licence_classes}
      />
    </div>
  );
}
