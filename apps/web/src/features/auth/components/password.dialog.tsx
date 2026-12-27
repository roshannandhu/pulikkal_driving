import { ApiError, newPasswordSchema, PASSWORD_MAX } from '@pulikkal/shared';
import { type FormEvent, useEffect, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Dialog } from '../../../components/ui/Dialog';
import { Input } from '../../../components/ui/Input';
import { toast } from '../../../components/ui/Toast';
import { useIsOffline } from '../../../lib/app-status';
import { handleApiError } from '../../../lib/error-handler';
import { useSetPassword } from '../api';
import { PASSWORD_REQUIRED_TEXT, PASSWORDS_DIFFER_TEXT } from '../labels';

export interface PasswordDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** From EP-AUTH-04. The current password is asked only when one is set. */
  hasPassword: boolean;
}

const FORM_ID = 'own-password-form';

/** The person's own password, from the profile menu (D-115, EP-AUTH-10). */
export function PasswordDialog({ open, onOpenChange, hasPassword }: PasswordDialogProps) {
  const isOffline = useIsOffline();
  const save = useSetPassword();
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [errors, setErrors] = useState<{ current?: string; password?: string; repeat?: string }>(
    {},
  );

  useEffect(() => {
    if (open) {
      setCurrent('');
      setPassword('');
      setRepeat('');
      setErrors({});
    }
  }, [open]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const parsed = newPasswordSchema.safeParse(password);
    const found = {
      current: hasPassword && !current ? PASSWORD_REQUIRED_TEXT : undefined,
      password: parsed.success ? undefined : parsed.error.issues[0]?.message,
      repeat: password === repeat ? undefined : PASSWORDS_DIFFER_TEXT,
    };
    setErrors(found);
    if (found.current || found.password || found.repeat || save.isPending) return;
    try {
      await save.mutateAsync({
        current_password: hasPassword ? current : undefined,
        new_password: password,
      });
      toast.success('Password saved.');
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'WRONG_PASSWORD') {
        setErrors({ current: err.message });
      } else {
        handleApiError(err);
      }
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      size="sm"
      dirty={Boolean(current || password || repeat)}
      title={hasPassword ? 'Change password' : 'Set password'}
      footer={
        <>
          <Button variant="ghost" disabled={save.isPending} onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            type="submit"
            form={FORM_ID}
            variant="primary"
            loading={save.isPending}
            disabled={isOffline}
          >
            Save
          </Button>
        </>
      }
    >
      <form
        id={FORM_ID}
        noValidate
        onSubmit={(e) => {
          void handleSubmit(e);
        }}
        className="space-y-4"
      >
        {hasPassword && (
          <Input
            label="Current password"
            name="current-password"
            type="password"
            autoComplete="current-password"
            maxLength={PASSWORD_MAX}
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
            error={errors.current}
          />
        )}
        <Input
          label="New password"
          name="new-password"
          type="password"
          autoComplete="new-password"
          maxLength={PASSWORD_MAX}
          help="At least 8 characters."
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={errors.password}
        />
        <Input
          label="Repeat new password"
          name="repeat-password"
          type="password"
          autoComplete="new-password"
          maxLength={PASSWORD_MAX}
          value={repeat}
          onChange={(e) => setRepeat(e.target.value)}
          error={errors.repeat}
        />
      </form>
    </Dialog>
  );
}
