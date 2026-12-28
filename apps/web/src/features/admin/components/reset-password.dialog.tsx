import { ApiError, newPasswordSchema, PASSWORD_MAX, type User } from '@pulikkal/shared';
import { type FormEvent, useEffect, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Dialog } from '../../../components/ui/Dialog';
import { Input } from '../../../components/ui/Input';
import { toast } from '../../../components/ui/Toast';
import { useIsOffline } from '../../../lib/app-status';
import { handleApiError } from '../../../lib/error-handler';
import { useUpdateUser } from '../api';

export interface ResetPasswordDialogProps {
  /** The person who gets a new starting password; null keeps the dialog closed. */
  user: User | null;
  onClose: () => void;
}

const FORM_ID = 'reset-password-form';

/** The Super Admin gives another person a new starting password (D-121, EP-ADM-06). */
export function ResetPasswordDialog({ user, onClose }: ResetPasswordDialogProps) {
  const isOffline = useIsOffline();
  const save = useUpdateUser();
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | undefined>();

  useEffect(() => {
    if (user) {
      setPassword('');
      setError(undefined);
    }
  }, [user]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!user || save.isPending) return;
    const parsed = newPasswordSchema.safeParse(password);
    setError(parsed.success ? undefined : parsed.error.issues[0]?.message);
    if (!parsed.success) return;
    try {
      await save.mutateAsync({ id: user.id, body: { new_password: password } });
      toast.success(`Password reset for ${user.name}.`);
      onClose();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'VALIDATION' && err.fields?.new_password) {
        setError(err.fields.new_password);
      } else {
        handleApiError(err);
      }
    }
  }

  return (
    <Dialog
      open={user !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      size="sm"
      title={user ? `Reset password for ${user.name}?` : 'Reset password?'}
      footer={
        <>
          <Button variant="secondary" disabled={save.isPending} onClick={onClose}>
            Go back
          </Button>
          <Button
            type="submit"
            form={FORM_ID}
            variant="primary"
            loading={save.isPending}
            disabled={isOffline}
          >
            Reset password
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
        <p className="text-[14px] leading-[1.5] text-text-secondary">
          Type a new starting password and tell {user?.name}. They will be signed out everywhere and
          asked to choose their own at the next sign-in. This also unlocks the account.
        </p>
        <Input
          label="New starting password"
          name="new-starting-password"
          type="password"
          autoComplete="new-password"
          maxLength={PASSWORD_MAX}
          help="8 to 72 characters."
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={error}
        />
      </form>
    </Dialog>
  );
}
