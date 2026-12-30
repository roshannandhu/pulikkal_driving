import {
  STUDENT_CATEGORIES,
  studentCategoryLabel,
  type InstructorPermissions,
  type StudentCategory,
} from '@pulikkal/shared';
import { Card, CardBody, CardHeader, CardTitle } from '../../../components/ui/Card';
import { Switch } from '../../../components/ui/Switch';
import { toast } from '../../../components/ui/Toast';
import { useIsOffline } from '../../../lib/app-status';
import { handleApiError } from '../../../lib/error-handler';
import { useUpdateStaff } from '../api';

export interface PermissionsCardProps {
  slug: string;
  staffId: number;
  name: string;
  permissions: InstructorPermissions;
  /** Only the Super Admin changes the switches (BR-STU-18); Branch Staff read them as text. */
  canEdit: boolean;
}

const onOff = (on: boolean) => (on ? 'On' : 'Off');

/**
 * "What {name} may do" (docs/09 SCR-STAFF-DETAIL, BR-STU-18, D-093): five switches; taking fees and the
 * three add-student types are on for a new staff row, extra classes off (D-136, D-139). Only the Super Admin
 * changes them. A switch that is off hides the control on the instructor's screens and the server refuses.
 */
export function PermissionsCard({
  slug,
  staffId,
  name,
  permissions,
  canEdit,
}: PermissionsCardProps) {
  const isOffline = useIsOffline();
  const mutation = useUpdateStaff(slug);

  async function save(patch: Partial<InstructorPermissions>, what: string, on: boolean) {
    try {
      await mutation.mutateAsync({ id: staffId, body: { permissions: patch } });
      toast.success(`${what} is now ${on ? 'on' : 'off'} for ${name}.`);
    } catch (err) {
      handleApiError(err);
    }
  }

  function toggleType(category: StudentCategory, on: boolean) {
    const next = STUDENT_CATEGORIES.filter((c) =>
      c === category ? on : permissions.add_students.includes(c),
    );
    void save({ add_students: next }, `Adding ${studentCategoryLabel(category)} students`, on);
  }

  const disabled = isOffline || mutation.isPending;

  return (
    <Card>
      <CardHeader>
        <CardTitle as="h2">{`What ${name} may do`}</CardTitle>
      </CardHeader>
      <CardBody className="space-y-3">
        {canEdit ? (
          <>
            <Switch
              label="Take fees"
              checked={permissions.collect_fees}
              disabled={disabled}
              stateLabels={['Off', 'On']}
              onCheckedChange={(on) => void save({ collect_fees: on }, 'Taking fees', on)}
            />
            <Switch
              label="Add extra classes"
              checked={permissions.add_extra_classes}
              disabled={disabled}
              stateLabels={['Off', 'On']}
              onCheckedChange={(on) =>
                void save({ add_extra_classes: on }, 'Adding extra classes', on)
              }
            />
            <fieldset className="space-y-1 border-t border-border pt-3">
              <legend className="text-[14px] font-medium text-text">Add students</legend>
              <div className="space-y-1 pl-3">
                {STUDENT_CATEGORIES.map((category) => (
                  <Switch
                    key={category}
                    label={studentCategoryLabel(category)}
                    checked={permissions.add_students.includes(category)}
                    disabled={disabled}
                    stateLabels={['Off', 'On']}
                    onCheckedChange={(on) => toggleType(category, on)}
                  />
                ))}
              </div>
            </fieldset>
          </>
        ) : (
          <>
            <dl className="space-y-2 text-[14px]">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-text">Take fees</dt>
                <dd className="font-semibold text-text">{onOff(permissions.collect_fees)}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-text">Add extra classes</dt>
                <dd className="font-semibold text-text">{onOff(permissions.add_extra_classes)}</dd>
              </div>
              <div className="border-t border-border pt-2">
                <dt className="mb-1 text-text">Add students</dt>
                <dd className="space-y-2 pl-3">
                  {STUDENT_CATEGORIES.map((category) => (
                    <div key={category} className="flex items-center justify-between gap-3">
                      <span className="text-text-secondary">{studentCategoryLabel(category)}</span>
                      <span className="font-semibold text-text">
                        {onOff(permissions.add_students.includes(category))}
                      </span>
                    </div>
                  ))}
                </dd>
              </div>
            </dl>
            <p className="text-[13px] text-text-muted">Only the owner changes these.</p>
          </>
        )}
      </CardBody>
    </Card>
  );
}
