import {
  formatDate,
  formatINR,
  studentCategoryLabel,
  studentMarkVariant,
  todayIST,
  upcomingTests,
} from '@pulikkal/shared';
import { CalendarCheck, CheckCircle2, Gauge, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useParams } from 'react-router';
import { useDashboardAnimationKey } from '../../../components/motion/DashboardMotion';
import { Card, CardBody, CardHeader, CardTitle } from '../../../components/ui/Card';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { EmptyState } from '../../../components/ui/EmptyState';
import { LPlate } from '../../../components/ui/LPlate';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { Skeleton } from '../../../components/ui/Skeleton';
import { StatCard } from '../../../components/ui/StatCard';
import { useMe } from '../../auth/api';
import { CollectDialog } from '../../classes/components/collect.dialog';
import { ExtraClassDialog } from '../../classes/components/extra-class.dialog';
import { MyStudentCard } from '../../classes/components/MyStudentCard';
import { MyStudentDrawer } from '../../classes/components/MyStudentDrawer';
import { ReduceClassDialog } from '../../classes/components/reduce-class.dialog';
import { sameDayClassText } from '../../classes/labels';
import { useInstructorClassActions } from '../../classes/pages/my-students.page';
import { useSettings } from '../../settings/api';
import { useInstructorDashboard } from '../api';
import { TestsCard } from '../components/TestsCard';

/**
 * SCR-DASH-INSTRUCTOR (docs/09 §5): Instructor home with counts and +1/-1 cards, and the students this
 * instructor added that wait for approval (D-136). No notes, documents or messages.
 */
export function DashInstructorPage() {
  const { slug = '' } = useParams<{ slug: string }>();
  const meQuery = useMe();
  const dashQuery = useInstructorDashboard(slug);
  const settingsQuery = useSettings(slug);
  const actions = useInstructorClassActions(slug);
  const [drawerStudentId, setDrawerStudentId] = useState<number | null>(null);

  const { shouldAnimate } = useDashboardAnimationKey(slug, Boolean(dashQuery.data));

  const sortedItems = useMemo(() => {
    const raw = dashQuery.data?.items ?? [];
    return [...raw].sort((a, b) => {
      const aDone = a.classes?.class_status === 'completed' ? 1 : 0;
      const bDone = b.classes?.class_status === 'completed' ? 1 : 0;
      if (aDone !== bDone) return aDone - bDone;
      return a.name.localeCompare(b.name);
    });
  }, [dashQuery.data]);

  // D-107: the same two lists as the office, of the branch's current students, with no money and no button.
  const tests = useMemo(
    () => upcomingTests(dashQuery.data?.items ?? [], todayIST()),
    [dashQuery.data],
  );

  // D-136: oldest first; the office approves or rejects, so the card has no button.
  const waiting = useMemo(
    () =>
      [...(dashQuery.data?.pending ?? [])].sort((a, b) =>
        a.requested_at.localeCompare(b.requested_at),
      ),
    [dashQuery.data],
  );

  const drawerStudent =
    drawerStudentId !== null ? (sortedItems.find((s) => s.id === drawerStudentId) ?? null) : null;

  const firstName = meQuery.data?.user.name ?? 'Instructor';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-[28px] font-bold uppercase leading-[1.1] tracking-[0.02em] text-text md:text-[32px]">
          Hello, {firstName}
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

      {dashQuery.isLoading ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
          <Skeleton shape="stat" />
          <Skeleton shape="stat" />
          <Skeleton shape="stat" />
          <Skeleton shape="stat" />
        </div>
      ) : dashQuery.isError ? (
        <EmptyState
          icon={<Users className="h-6 w-6" />}
          message="Could not load your dashboard."
          primaryAction={{ label: 'Try again', onClick: () => void dashQuery.refetch() }}
        />
      ) : (
        <>
          {waiting.length > 0 && (
            <Card data-testid="waiting-card">
              <CardHeader>
                <CardTitle as="h2">Waiting for approval</CardTitle>
              </CardHeader>
              <CardBody className="divide-y divide-border p-0">
                {waiting.map((p) => (
                  <div key={p.id} className="space-y-1 px-5 py-3 text-[13px] text-text-secondary">
                    <p className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="min-w-0 break-words text-[16px] font-semibold text-text">{p.name}</span>
                      <LPlate size={20} variant={studentMarkVariant(p.category)} />
                      <span>
                        {studentCategoryLabel(p.category)} · {p.licence_class}
                      </span>
                    </p>
                    <p className="tabular">Sent {formatDate(p.requested_at)}</p>
                    {p.payment && (
                      <p className="tabular font-medium text-text">
                        {formatINR(p.payment.amount_paise)} taken, waiting for approval
                      </p>
                    )}
                  </div>
                ))}
              </CardBody>
            </Card>
          )}

          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4 md:gap-4">
            <StatCard
              label="Students"
              value={dashQuery.data?.students ?? 0}
              from={shouldAnimate ? 0 : (dashQuery.data?.students ?? 0)}
              icon={<Users className="h-4 w-4" />}
            />
            <StatCard
              label="Marked today"
              value={dashQuery.data?.marked_today ?? 0}
              from={shouldAnimate ? 0 : (dashQuery.data?.marked_today ?? 0)}
              icon={<CalendarCheck className="h-4 w-4" />}
            />
            <StatCard
              label="Marked this month"
              value={dashQuery.data?.marked_this_month ?? 0}
              from={shouldAnimate ? 0 : (dashQuery.data?.marked_this_month ?? 0)}
              icon={<Gauge className="h-4 w-4" />}
            />
            <StatCard
              label="Almost done"
              value={dashQuery.data?.almost_done ?? 0}
              from={shouldAnimate ? 0 : (dashQuery.data?.almost_done ?? 0)}
              icon={<CheckCircle2 className="h-4 w-4" />}
            />
          </div>

          {(tests.learners.length > 0 || tests.driving.length > 0) && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <TestsCard
                title="Learner's tests"
                students={tests.learners}
                dateOf={(s) => s.learners_test_date}
              />
              <TestsCard
                title="Driving tests"
                students={tests.driving}
                dateOf={(s) => s.test_date}
              />
            </div>
          )}

          {sortedItems.length === 0 ? (
            <EmptyState
              icon={<Users className="h-6 w-6" />}
              message="No current students in this branch yet."
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {sortedItems.map((student) => (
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
        </>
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
          student={
            sortedItems.find((s) => s.id === actions.collectStudent?.id) ?? actions.collectStudent
          }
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
            sortedItems.find((s) => s.id === actions.extraClassStudent?.id) ??
            actions.extraClassStudent
          }
        />
      )}

      <MyStudentDrawer
        slug={slug}
        student={drawerStudent}
        onOpenChange={(open) => {
          if (!open) setDrawerStudentId(null);
        }}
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
    </div>
  );
}
