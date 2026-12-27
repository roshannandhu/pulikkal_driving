import { todayIST, type Student } from '@pulikkal/shared';
import { useEffect, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { DateField } from '../../../components/ui/DateField';
import { Dialog } from '../../../components/ui/Dialog';
import { Input } from '../../../components/ui/Input';
import { useIsOffline } from '../../../lib/app-status';

export interface LicenceIssuedDialogProps {
  student: Pick<Student, 'name' | 'enrol_date' | 'licence_no' | 'licence_issued_on'>;
  open: boolean;
  saving: boolean;
  onOpenChange: (open: boolean) => void;
  /** The licence number (null when left out) and the date it was issued (BR-STU-12, D-091). */
  onSave: (licenceNo: string | null, issuedOn: string) => void;
}

/**
 * Asked when the stage is set to Licence issued: the licence number (optional, up to 30 characters)
 * and the date it was issued (today unless changed). The student then becomes a past student.
 */
export function LicenceIssuedDialog({
  student,
  open,
  saving,
  onOpenChange,
  onSave,
}: LicenceIssuedDialogProps) {
  const isOffline = useIsOffline();
  const today = todayIST();
  const [licenceNo, setLicenceNo] = useState('');
  const [issuedOn, setIssuedOn] = useState(today);
  const [noError, setNoError] = useState<string | undefined>(undefined);
  const [dateError, setDateError] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (!open) return;
    setLicenceNo(student.licence_no ?? '');
    setIssuedOn(student.licence_issued_on ?? today);
    setNoError(undefined);
    setDateError(undefined);
  }, [open, student.licence_no, student.licence_issued_on, today]);

  function submit() {
    const trimmed = licenceNo.trim();
    let invalid = false;
    if (trimmed.length > 30) {
      setNoError('Use up to 30 characters.');
      invalid = true;
    }
    if (!issuedOn || issuedOn > today || issuedOn < student.enrol_date) {
      setDateError('The date cannot be after today or before the enrolment date.');
      invalid = true;
    }
    if (invalid) return;
    onSave(trimmed || null, issuedOn);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      size="sm"
      title="Licence issued"
      footer={
        <>
          <Button variant="ghost" disabled={saving} onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button variant="primary" loading={saving} disabled={isOffline} onClick={submit}>
            Save step
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-[13px] text-text-secondary">
          {student.name} will move to Past students. The licence number can be added later.
        </p>
        <Input
          label="Licence number"
          placeholder="Optional"
          maxLength={30}
          value={licenceNo}
          onChange={(e) => {
            setLicenceNo(e.target.value);
            if (noError) setNoError(undefined);
          }}
          error={noError}
        />
        <DateField
          label="Licence issued on"
          required
          max={today}
          value={issuedOn}
          onChange={(v) => {
            setIssuedOn(v);
            if (dateError) setDateError(undefined);
          }}
          error={dateError}
        />
      </div>
    </Dialog>
  );
}
