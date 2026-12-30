import { cleanIndianPhone, isValidIndianPhone, type Staff } from '@pulikkal/shared';
import { useEffect, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { DateField } from '../../../components/ui/DateField';
import { Dialog } from '../../../components/ui/Dialog';
import { Input } from '../../../components/ui/Input';
import { MoneyField } from '../../../components/ui/MoneyField';
import { PhoneField } from '../../../components/ui/PhoneField';
import { Switch } from '../../../components/ui/Switch';
import { Textarea } from '../../../components/ui/Textarea';
import { toast } from '../../../components/ui/Toast';
import { useIsOffline } from '../../../lib/app-status';
import { useCreateStaff, useUpdateStaff } from '../api';

export interface StaffDialogProps {
  slug: string;
  open: boolean;
  editing?: Staff | null;
  onOpenChange: (open: boolean) => void;
}

/**
 * Staff add/edit dialog (docs/09 SCR-STAFF, EP-STF-02 / EP-STF-04).
 */
export function StaffDialog({ slug, open, editing = null, onOpenChange }: StaffDialogProps) {
  const isOffline = useIsOffline();
  const createMutation = useCreateStaff(slug);
  const updateMutation = useUpdateStaff(slug);
  const isEdit = Boolean(editing);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [designation, setDesignation] = useState('');
  const [isInstructor, setIsInstructor] = useState(false);
  const [monthlySalaryPaise, setMonthlySalaryPaise] = useState<number | null>(0);
  const [joinDate, setJoinDate] = useState('');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [active, setActive] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDeactivate, setConfirmDeactivate] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setFormError(null);
    setConfirmDeactivate(false);
    if (editing) {
      setName(editing.name);
      setPhone(editing.phone);
      setDesignation(editing.designation);
      setIsInstructor(editing.is_instructor);
      setMonthlySalaryPaise(editing.monthly_salary_paise);
      setJoinDate(editing.join_date ?? '');
      setAddress(editing.address ?? '');
      setNotes(editing.notes ?? '');
      setActive(editing.active);
    } else {
      setName('');
      setPhone('');
      setDesignation('');
      setIsInstructor(false);
      setMonthlySalaryPaise(0);
      setJoinDate('');
      setAddress('');
      setNotes('');
      setActive(true);
    }
  }, [open, editing]);

  function validate(): boolean {
    const next: Record<string, string> = {};
    const n = name.trim();
    if (n.length < 2 || n.length > 80) next.name = 'Enter the name (2 to 80 characters).';
    const cleaned = cleanIndianPhone(phone);
    if (!isValidIndianPhone(cleaned)) {
      next.phone = 'Enter a 10-digit mobile number starting with 6, 7, 8 or 9.';
    }
    if (designation.trim().length < 2) {
      next.designation = 'Enter the designation, for example Instructor.';
    }
    if (monthlySalaryPaise === null || monthlySalaryPaise < 0) {
      next.monthly_salary_paise = 'Enter 0 or more.';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function save(confirmedDeactivate = false) {
    if (!validate() || monthlySalaryPaise === null) return;
    if (editing && editing.active && !active && !confirmedDeactivate) {
      setConfirmDeactivate(true);
      return;
    }
    setFormError(null);
    const cleanedPhone = cleanIndianPhone(phone);
    try {
      if (editing) {
        await updateMutation.mutateAsync({
          id: editing.id,
          body: {
            name: name.trim(),
            phone: cleanedPhone,
            designation: designation.trim(),
            is_instructor: isInstructor,
            monthly_salary_paise: monthlySalaryPaise,
            join_date: joinDate || null,
            address: address.trim() || null,
            notes: notes.trim() || null,
            active,
          },
        });
        toast.success('Saved.');
      } else {
        await createMutation.mutateAsync({
          name: name.trim(),
          phone: cleanedPhone,
          designation: designation.trim(),
          is_instructor: isInstructor,
          monthly_salary_paise: monthlySalaryPaise,
          ...(joinDate ? { join_date: joinDate } : {}),
          ...(address.trim() ? { address: address.trim() } : {}),
          ...(notes.trim() ? { notes: notes.trim() } : {}),
        });
        toast.success('Staff member added.');
      }
      setConfirmDeactivate(false);
      onOpenChange(false);
    } catch {
      setFormError('Could not save staff member. Try again.');
    }
  }

  const isPending = createMutation.isPending || updateMutation.isPending;

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={onOpenChange}
        size="md"
        title={isEdit ? `Edit ${editing?.name}` : 'Add staff'}
        footer={
          <>
            <Button variant="ghost" disabled={isPending} onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={isPending}
              disabled={isOffline}
              onClick={() => void save()}
            >
              Save
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {formError && (
            <div
              role="alert"
              className="rounded-sm border border-red-border bg-red-soft px-3 py-2 text-[13px] font-medium text-danger-text"
            >
              {formError}
            </div>
          )}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              error={errors.name}
            />
            <PhoneField
              label="Phone"
              required
              value={phone}
              onChange={setPhone}
              error={errors.phone}
            />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Designation"
              required
              value={designation}
              onChange={(e) => setDesignation(e.target.value)}
              placeholder="Instructor"
              error={errors.designation}
            />
            <MoneyField
              label="Monthly salary"
              value={monthlySalaryPaise}
              onChange={setMonthlySalaryPaise}
              error={errors.monthly_salary_paise}
            />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <DateField label="Joining date" value={joinDate} onChange={setJoinDate} />
            <div className="flex items-end pb-1">
              <Switch
                label="Is an instructor"
                description="An instructor can take fees and add students for approval. The owner can switch these off."
                checked={isInstructor}
                onCheckedChange={setIsInstructor}
              />
            </div>
          </div>
          {isEdit && <Switch label="Active" checked={active} onCheckedChange={setActive} />}
          <Textarea
            label="Address"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            maxLength={300}
          />
          <Textarea
            label="Notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            maxLength={1000}
          />
        </div>
      </Dialog>

      <ConfirmDialog
        open={confirmDeactivate}
        onOpenChange={setConfirmDeactivate}
        title={editing ? `Switch off ${editing.name}?` : 'Switch off staff member?'}
        consequence={
          editing
            ? `Switch off ${editing.name}? They stay in all records.`
            : 'They stay in all records.'
        }
        confirmLabel="Switch off"
        loading={isPending}
        onConfirm={() => void save(true)}
      />
    </>
  );
}
