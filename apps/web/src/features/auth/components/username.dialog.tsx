import { ApiError, usernameSchema } from '@pulikkal/shared';
import { type FormEvent, useEffect, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Dialog } from '../../../components/ui/Dialog';
import { Input } from '../../../components/ui/Input';
import { toast } from '../../../components/ui/Toast';
import { useIsOffline } from '../../../lib/app-status';
import { handleApiError } from '../../../lib/error-handler';
import { useSetUsername } from '../api';
import { USERNAME_RULE_TEXT } from '../labels';

export interface UsernameDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** From EP-AUTH-04; null when the person has no user ID. */
  username: string | null;
}

const FORM_ID = 'own-username-form';

/** The person's own user ID, from the profile menu (D-115, EP-AUTH-11). */
export function UsernameDialog({ open, onOpenChange, username }: UsernameDialogProps) {
  const isOffline = useIsOffline();
  const save = useSetUsername();
  const [value, setValue] = useState(username ?? '');
  const [error, setError] = useState<string | undefined>();

  useEffect(() => {
    if (open) {
      setValue(username ?? '');
      setError(undefined);
    }
    // Only when the dialog opens: a refetch of /api/me must not overwrite what is being typed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  async function send(next: string | null) {
    if (save.isPending) return;
    setError(undefined);
    try {
      await save.mutateAsync(next);
      toast.success(next === null ? 'User ID removed.' : 'User ID saved.');
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'USERNAME_TAKEN') {
        setError(err.message);
      } else {
        handleApiError(err, { onFieldErrors: () => setError(USERNAME_RULE_TEXT) });
      }
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const parsed = usernameSchema.safeParse(value);
    if (!parsed.success) {
      setError(USERNAME_RULE_TEXT);
      return;
    }
    void send(parsed.data);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      size="sm"
      dirty={value.trim() !== (username ?? '')}
      title="User ID"
      footer={
        <>
          {username !== null && (
            <Button
              variant="secondary"
              disabled={isOffline || save.isPending}
              onClick={() => void send(null)}
            >
              Remove user ID
            </Button>
          )}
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
      <form id={FORM_ID} noValidate onSubmit={handleSubmit}>
        <Input
          label="User ID"
          name="user-id"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={20}
          help="4 to 20 characters: small letters, numbers, dot or underscore. You can sign in with it instead of your Gmail."
          value={value}
          onChange={(e) => setValue(e.target.value)}
          error={error}
        />
      </form>
    </Dialog>
  );
}
