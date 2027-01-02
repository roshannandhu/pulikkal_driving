import {
  categoryHasLicence,
  classSplitLine,
  formatDate,
  formatINR,
  roadAndGround,
  studentMarkVariant,
  type ClassType,
  type LicenceClassItem,
  type StudentLite,
} from '@pulikkal/shared';
import { Calendar, Check } from 'lucide-react';
import { ClassTick } from '../../../components/motion/ClassTick';
import { Badge } from '../../../components/ui/Badge';
import { STAGE_BADGE } from '../../../components/ui/badge-tones';
import { Button } from '../../../components/ui/Button';
import { Card, CardBody } from '../../../components/ui/Card';
import { LPlate } from '../../../components/ui/LPlate';
import { licenceClassLabel } from '../../students/labels';

export interface MyStudentCardProps {
  student: StudentLite;
  lastDirection?: 'up' | 'down' | null;
  completedCourse?: boolean;
  alreadyComplete?: boolean;
  /** The kind of the +1 of this student that is being saved, if any (D-147). */
  busyKind?: ClassType | null;
  isOffline?: boolean;
  licenceClasses?: LicenceClassItem[];
  onPlusOne: (student: StudentLite, kind: ClassType) => void;
  onReduce: (student: StudentLite) => void;
  onOpenDrawer: (student: StudentLite) => void;
  onAddExtraClass?: (student: StudentLite) => void;
  onCourseCompleteToast?: (student: StudentLite) => void;
}

/**
 * Student card shared by SCR-MY-STUDENTS and SCR-DASH-INSTRUCTOR (docs/09 §5, D-073).
 * The only money shown is the student's balance line when above 0. A Licence Only student (D-136: `classes`
 * is null) has no ring, no hours and no class buttons.
 */
export function MyStudentCard({
  student,
  lastDirection = null,
  completedCourse = false,
  alreadyComplete,
  busyKind = null,
  isOffline = false,
  licenceClasses,
  onPlusOne,
  onReduce,
  onOpenDrawer,
  onAddExtraClass,
  onCourseCompleteToast,
}: MyStudentCardProps) {
  const classes = student.classes;
  const { completed_classes, total_classes, hours_per_class } = classes ?? {
    completed_classes: 0,
    total_classes: 0,
    hours_per_class: 0,
  };
  const hoursDone = completed_classes * hours_per_class;
  const classesLeft = Math.max(0, total_classes - completed_classes);
  const isComplete = completed_classes >= total_classes && total_classes > 0;
  const resolvedAlreadyComplete = alreadyComplete ?? (isComplete && !completedCourse);
  const stageBadge = STAGE_BADGE[student.stage];
  const isBusy = busyKind !== null;
  const kinds = classes ? roadAndGround(classes) : null;

  return (
    <Card className="overflow-hidden" data-testid={`my-student-${student.id}`}>
      <CardBody className="flex flex-col gap-4 p-4">
        <div
          role="button"
          tabIndex={0}
          onClick={() => onOpenDrawer(student)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onOpenDrawer(student);
            }
          }}
          className="flex cursor-pointer items-center gap-4 rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black"
        >
          {classes && (
            <ClassTick
              size="md"
              completed={completed_classes}
              total={total_classes}
              lastDirection={lastDirection}
              completedCourse={completedCourse}
              alreadyComplete={resolvedAlreadyComplete}
              onCourseCompleteToast={
                onCourseCompleteToast ? () => onCourseCompleteToast(student) : undefined
              }
              label={`Class progress for ${student.name}`}
              className="shrink-0"
            />
          )}

          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex min-w-0 items-center gap-1.5">
              <LPlate size={classes ? 16 : 20} variant={studentMarkVariant(student.category)} />
              <span className="truncate text-[16px] font-bold leading-[1.25] text-text">
                {student.name}
                <span className="sr-only"> — open class history</span>
              </span>
            </div>

            <p className="tabular text-[12px] font-medium text-text-muted">
              {student.code} · {licenceClassLabel(student.licence_class, licenceClasses)}
            </p>

            {(categoryHasLicence(student.category) || isComplete) && (
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                {categoryHasLicence(student.category) && (
                  <Badge tone={stageBadge.tone}>{stageBadge.label}</Badge>
                )}
                {isComplete && (
                  <Badge tone="success" icon={<Check className="h-3 w-3" />}>
                    Completed
                  </Badge>
                )}
              </div>
            )}

            {classes && (
              <>
                <p className="tabular text-[13px] text-text-secondary">{classSplitLine(classes)}</p>
                <p className="tabular text-[13px] text-text-secondary">
                  {hoursDone} h done · {classesLeft} {classesLeft === 1 ? 'class' : 'classes'} left
                </p>
              </>
            )}

            {student.test_date && (
              <p className="tabular flex items-center gap-1 text-[12px] font-medium text-text-secondary">
                <Calendar className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Test: {formatDate(student.test_date)}
              </p>
            )}

            {student.balance_paise > 0 && (
              <p className="tabular text-[13px] font-medium text-text-secondary">
                Balance {formatINR(student.balance_paise)}
              </p>
            )}
          </div>
        </div>

        {kinds && (
          // "+1 ground" takes a line of its own when the three do not fit (360 px).
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Button
              variant="secondary"
              size="lg"
              disabled={isBusy || isOffline || completed_classes <= 0}
              onClick={() => onReduce(student)}
              className="min-h-[48px] w-24 shrink-0"
              aria-label={`−1 class for ${student.name}`}
            >
              −1
            </Button>
            {isComplete && onAddExtraClass ? (
              <Button
                variant="primary"
                size="lg"
                disabled={isOffline}
                onClick={() => onAddExtraClass(student)}
                className="min-h-[48px] flex-1"
                aria-label={`Add extra classes for ${student.name}`}
              >
                Add extra classes
              </Button>
            ) : (
              <>
                <Button
                  variant="primary"
                  size="lg"
                  loading={busyKind === 'road'}
                  disabled={isBusy || isOffline || kinds.road.done >= kinds.road.total}
                  onClick={() => onPlusOne(student, 'road')}
                  className="min-h-[48px] flex-1"
                  aria-label={`+1 road for ${student.name}`}
                >
                  +1 road
                </Button>
                {kinds.ground.total > 0 && (
                  <Button
                    variant="secondary"
                    size="lg"
                    loading={busyKind === 'ground'}
                    disabled={isBusy || isOffline || kinds.ground.done >= kinds.ground.total}
                    onClick={() => onPlusOne(student, 'ground')}
                    className="min-h-[48px] flex-1"
                    aria-label={`+1 ground for ${student.name}`}
                  >
                    +1 ground
                  </Button>
                )}
              </>
            )}
          </div>
        )}
      </CardBody>
    </Card>
  );
}
