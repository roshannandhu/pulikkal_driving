import {
  categoryHasClasses,
  categoryHasLicence,
  classSplitLine,
  formatINR,
  LICENCE_BAR,
  licenceBarIndex,
  nextLicenceSteps,
  roadAndGround,
  type ClassProgress,
  type ClassType,
  type LicenceStep,
  type StudentCategory,
  type StudentStage,
} from '@pulikkal/shared';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { MoreVertical } from 'lucide-react';
import type { ReactNode } from 'react';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card, CardBody, CardHeader, CardTitle } from '../../../components/ui/Card';
import { cn } from '../../../components/ui/cn';
import { Stepper } from '../../../components/ui/Stepper';
import { licenceCaption } from '../lib/licence-step-actions';

export interface MoreItem {
  label: string;
  onSelect: () => void;
  icon?: ReactNode;
  disabled?: boolean;
  danger?: boolean;
}

export interface StudentActionCardsProps {
  role: 'staff' | 'instructor';
  student: {
    name: string;
    category: StudentCategory;
    stage: StudentStage;
    test_date: string | null;
    /** Not in the instructor's list item: left out, the server decides (BR-STU-20). */
    licence_app_no?: string | null;
    licence_issued_on?: string | null;
  };
  classes: ClassProgress | null;
  balancePaise: number;
  /** Instructor only (D-133): what this student's requests that wait for approval add up to. */
  pendingCollectionPaise?: number;
  /** The two switches of an instructor that the cards look at (D-093). Staff have both. */
  permissions: { collect_fees: boolean; add_extra_classes: boolean };
  /** Offline or archived: nothing can be saved. */
  disabled?: boolean;
  headingAs?: 'h2' | 'h3';

  /** D-147: "+1 road" and "+1 ground" each send their kind. */
  onPlusOne: (kind: ClassType) => void;
  /** The kind of the +1 that is being saved, if any. */
  busyKind?: ClassType | null;
  onReduce: () => void;
  onAddExtraClasses: () => void;

  onTakePayment: () => void;
  /** Staff only. */
  onSendReminder?: () => void;
  reminding?: boolean;

  onStep: (step: LicenceStep) => void;
  stepBusy?: boolean;
  /** The server refused a step for the missing application number (an instructor cannot see it). */
  appNoMissing?: boolean;
  /** Staff only: opens Edit details. */
  onAddAppNo?: () => void;
  /** Staff only (D-150): drawn under the next step, the retest and reissue fee buttons. */
  licenceExtras?: ReactNode;

  moreItems: MoreItem[];
}

/**
 * The three action cards and "More" of a student (D-116): Classes, Payment and Licence, each with one
 * main button. The staff profile and the instructor's drawer both draw this; in a narrow place the
 * cards stack, from 720 px of their own width they stand in a row.
 */
export function StudentActionCards({
  role,
  student,
  classes,
  balancePaise,
  pendingCollectionPaise = 0,
  permissions,
  disabled = false,
  headingAs = 'h2',
  onPlusOne,
  busyKind = null,
  onReduce,
  onAddExtraClasses,
  onTakePayment,
  onSendReminder,
  reminding = false,
  onStep,
  stepBusy = false,
  appNoMissing = false,
  onAddAppNo,
  licenceExtras,
  moreItems,
}: StudentActionCardsProps) {
  const hasLicence = categoryHasLicence(student.category);
  const steps = hasLicence
    ? nextLicenceSteps(
        {
          category: student.category,
          stage: student.stage,
          licence_app_no: student.licence_app_no === undefined ? 'unknown' : student.licence_app_no,
        },
        role,
      )
    : [];
  const blocked = steps.length > 0 && (appNoMissing || steps.some((s) => s.blocked));
  const caption = licenceCaption(student);

  const courseDone =
    classes !== null &&
    classes.total_classes > 0 &&
    classes.completed_classes >= classes.total_classes;
  const classesLeft = classes ? Math.max(0, classes.total_classes - classes.completed_classes) : 0;
  const kinds = classes ? roadAndGround(classes) : null;
  const plusOneBusy = busyKind !== null;
  // An instructor takes money only while something is left to ask for: the balance minus what
  // already waits for approval (EP-PAY-09, D-133).
  const canTakePayment =
    permissions.collect_fees && (role === 'staff' || balancePaise - pendingCollectionPaise > 0);

  return (
    <div className="@container space-y-3">
      <div className="grid grid-cols-1 gap-3 @[720px]:grid-flow-col @[720px]:auto-cols-fr">
        {categoryHasClasses(student.category) && classes && kinds && (
          <Card data-testid="card-classes">
            <CardHeader>
              <CardTitle as={headingAs}>Classes</CardTitle>
            </CardHeader>
            <CardBody className="space-y-3">
              <div>
                <p className="tabular text-[22px] font-bold leading-[1.2] text-text">
                  {classes.completed_classes} of {classes.total_classes}
                </p>
                <p className="tabular text-[13px] text-text-secondary">{classSplitLine(classes)}</p>
                <p className="tabular text-[13px] text-text-secondary">
                  {classes.completed_classes * classes.hours_per_class} h done · {classesLeft}{' '}
                  {classesLeft === 1 ? 'class' : 'classes'} left
                </p>
              </div>
              {courseDone && permissions.add_extra_classes ? (
                <Button variant="primary" fullWidth disabled={disabled} onClick={onAddExtraClasses}>
                  Add extra classes
                </Button>
              ) : (
                <>
                  <Button
                    variant="primary"
                    fullWidth
                    loading={busyKind === 'road'}
                    disabled={disabled || plusOneBusy || kinds.road.done >= kinds.road.total}
                    onClick={() => onPlusOne('road')}
                  >
                    +1 road
                  </Button>
                  {kinds.ground.total > 0 && (
                    <Button
                      variant="secondary"
                      fullWidth
                      loading={busyKind === 'ground'}
                      disabled={disabled || plusOneBusy || kinds.ground.done >= kinds.ground.total}
                      onClick={() => onPlusOne('ground')}
                    >
                      +1 ground
                    </Button>
                  )}
                </>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  aria-label="−1 class"
                  disabled={disabled || plusOneBusy || classes.completed_classes <= 0}
                  onClick={onReduce}
                >
                  −1
                </Button>
                {!courseDone && permissions.add_extra_classes && (
                  <Button variant="ghost" size="sm" disabled={disabled} onClick={onAddExtraClasses}>
                    Add extra classes
                  </Button>
                )}
              </div>
            </CardBody>
          </Card>
        )}

        <Card data-testid="card-payment">
          <CardHeader>
            <CardTitle as={headingAs}>Payment</CardTitle>
          </CardHeader>
          <CardBody className="space-y-3">
            <p className="tabular text-[22px] font-bold leading-[1.2] text-text">
              {balancePaise > 0 ? `Balance ${formatINR(balancePaise)}` : 'Fully paid'}
            </p>
            {pendingCollectionPaise > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="warning">Pending approval</Badge>
                <span className="tabular text-[13px] text-text-secondary">
                  {formatINR(pendingCollectionPaise)} sent for approval
                </span>
              </div>
            )}
            {canTakePayment && (
              <Button variant="primary" fullWidth disabled={disabled} onClick={onTakePayment}>
                Take payment
              </Button>
            )}
            {onSendReminder && balancePaise > 0 && (
              <Button
                variant="ghost"
                size="sm"
                loading={reminding}
                disabled={disabled}
                onClick={onSendReminder}
              >
                Send reminder
              </Button>
            )}
          </CardBody>
        </Card>

        {hasLicence && (
          <Card data-testid="card-licence">
            <CardHeader>
              <CardTitle as={headingAs}>Licence</CardTitle>
            </CardHeader>
            <CardBody className="space-y-3">
              <Stepper
                variant="status"
                currentIndex={licenceBarIndex(student.stage)}
                steps={LICENCE_BAR.map((label, index) => ({
                  id: label,
                  label,
                  failed: index === 3 && student.stage === 'test_failed',
                }))}
              />
              {caption && (
                <p
                  className={cn(
                    'tabular text-[13px] font-semibold',
                    student.stage === 'test_failed' ? 'text-danger-text' : 'text-text',
                  )}
                >
                  {caption}
                </p>
              )}
              {blocked ? (
                <>
                  <p className="text-[13px] font-medium text-warning-text">
                    Needs the application number.
                    {role === 'instructor' && ' Ask the office to add the application number.'}
                  </p>
                  {role === 'staff' && onAddAppNo && (
                    <Button variant="primary" fullWidth disabled={disabled} onClick={onAddAppNo}>
                      Add application number
                    </Button>
                  )}
                </>
              ) : (
                steps.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-[12px] font-semibold uppercase tracking-[0.04em] text-text-muted">
                      Next step
                    </p>
                    {steps.map((step, index) => (
                      <Button
                        key={step.stage}
                        variant={index === 0 ? 'primary' : 'secondary'}
                        fullWidth
                        disabled={disabled || stepBusy}
                        onClick={() => onStep(step)}
                      >
                        {step.label}
                      </Button>
                    ))}
                  </div>
                )
              )}
              {licenceExtras}
            </CardBody>
          </Card>
        )}
      </div>

      {moreItems.length > 0 && (
        <DropdownMenu.Root>
          <DropdownMenu.Trigger asChild>
            <Button variant="secondary" icon={<MoreVertical className="h-4 w-4" />}>
              More
            </Button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            {/* Above the drawer that may hold the cards. */}
            <DropdownMenu.Content
              align="start"
              sideOffset={4}
              // The list scrolls when it is taller than the room left on a phone (D-120 made it longer).
              className="z-(--z-dialog) max-h-(--radix-dropdown-menu-content-available-height) min-w-[220px] overflow-y-auto rounded-sm border border-border bg-surface p-1 shadow-sm"
            >
              {moreItems.map((item) => (
                <DropdownMenu.Item
                  key={item.label}
                  disabled={item.disabled}
                  onSelect={item.onSelect}
                  className={cn(
                    'flex min-h-[44px] cursor-pointer items-center gap-2 rounded-[6px] px-2.5 py-1.5 text-[13px] font-medium outline-none data-[highlighted]:bg-muted data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50 md:min-h-[36px]',
                    item.danger ? 'text-danger-text' : 'text-text',
                  )}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </DropdownMenu.Item>
              ))}
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      )}
    </div>
  );
}
