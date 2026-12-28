import { ApiError, canConfirmStudentDelete, studentDeleteText, type Student } from '@pulikkal/shared';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '../../../components/ui/Button';
import { Dialog } from '../../../components/ui/Dialog';
import { Input } from '../../../components/ui/Input';
import { Textarea } from '../../../components/ui/Textarea';
import { toast } from '../../../components/ui/Toast';
import { useIsOffline } from '../../../lib/app-status';
import { handleApiError } from '../../../lib/error-handler';
import { useDeleteStudent } from '../api';

export interface DeleteStudentDialogProps {
  slug: string;
  student: Student;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Delete a student with all their records (D-120, EP-STU-22). The button waits for a reason and the
 * student's code typed out; the server checks both again. Mount it only while open, so it opens empty.
 */
export function DeleteStudentDialog({ slug, student, open, onOpenChange }: DeleteStudentDialogProps) {
  const isOffline = useIsOffline();
  const navigate = useNavigate();
  const mutation = useDeleteStudent(slug, student.id);
  const [reason, setReason] = useState('');
  const [typed, setTyped] = useState('');
  const [errors, setErrors] = useState<{ reason?: string; code?: string; form?: string }>({});
  const list = `/b/${slug}/${student.past ? 'past-students' : 'students'}`;

  async function submit() {
    try {
      await mutation.mutateAsync({ reason: reason.trim(), code: typed.trim() });
      toast.success(`Deleted ${student.name}.`);
      // The profile no longer exists: replace it, so Back does not return to it.
      navigate(list, { replace: true });
    } catch (err) {
      handleApiError(err, {
        // A refused rule (cash still with an instructor) shows inside the dialog (docs/09).
        onRuleError: (message) => setErrors({ form: message }),
        onFieldErrors: (fields) =>
          setErrors({
            reason: fields.reason,
            code: fields.code ? 'The code does not match.' : undefined,
          }),
      });
      // Someone else deleted the student meanwhile: the profile is gone, so leave for the list.
      if (err instanceof ApiError && err.code === 'NOT_FOUND') navigate(list, { replace: true });
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      size="sm"
      title={`Delete ${student.name}?`}
      footer={
        <>
          <Button
            variant="secondary"
            disabled={mutation.isPending}
            onClick={() => onOpenChange(false)}
          >
            Go back
          </Button>
          <Button
            variant="danger-outline"
            loading={mutation.isPending}
            // Stays off after a success, until the list takes the place of the profile.
            disabled={
              isOffline ||
              mutation.isSuccess ||
              !canConfirmStudentDelete(student.code, typed, reason)
            }
            onClick={() => void submit()}
          >
            Delete student
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-[14px] leading-[1.5] text-text-secondary">
          {studentDeleteText(student)}
        </p>
        <Textarea
          label="Reason"
          required
          maxLength={200}
          placeholder="Enter the reason (5 to 200 characters)"
          value={reason}
          onChange={(e) => {
            setReason(e.target.value);
            if (errors.reason) setErrors((prev) => ({ ...prev, reason: undefined }));
          }}
          error={errors.reason}
        />
        <Input
          label={`Type ${student.code} to confirm`}
          required
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          value={typed}
          onChange={(e) => {
            setTyped(e.target.value);
            if (errors.code) setErrors((prev) => ({ ...prev, code: undefined }));
          }}
          error={errors.code}
        />
        {errors.form && (
          <div
            role="alert"
            className="rounded-sm border border-red-border bg-red-soft px-3 py-2 text-[13px] font-medium text-danger-text"
          >
            {errors.form}
          </div>
        )}
      </div>
    </Dialog>
  );
}
