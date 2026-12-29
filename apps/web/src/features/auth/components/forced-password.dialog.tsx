import { newPasswordSchema, PASSWORD_MAX } from '@pulikkal/shared';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { type FormEvent, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { cn } from '../../../components/ui/cn';
import { Input } from '../../../components/ui/Input';
import { toast } from '../../../components/ui/Toast';
import { useIsPhone } from '../../../components/ui/use-is-phone';
import { useIsOffline } from '../../../lib/app-status';
import { handleApiError } from '../../../lib/error-handler';
import { useLogout, useMe, useSetPassword } from '../api';
import { PASSWORDS_DIFFER_TEXT } from '../labels';

const FORM_ID = 'forced-password-form';

/**
 * "Choose your own password" (D-121): shown in the app shell to every role while EP-AUTH-04 says
 * `must_change_password`, that is after the Super Admin set or reset the person's password.
 *
 * It cannot be dismissed: no close button, and Escape and a click outside do nothing. It is in the
 * shell, so it also stays when the page under it changes.
 * CMP-Dialog always has a close button, so this is built on the same Radix primitive it uses.
 * It sits on the confirm layer, above a dialog opened from the address (for example `?pay=1`).
 */
export function ForcedPasswordDialog() {
  const isOffline = useIsOffline();
  const isPhone = useIsPhone();
  const meQuery = useMe();
  const save = useSetPassword();
  const logout = useLogout();
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [errors, setErrors] = useState<{ password?: string; repeat?: string }>({});
  // Saved in this session: the dialog goes even when reading /api/me again fails.
  const [saved, setSaved] = useState(false);

  if (!meQuery.data?.must_change_password || saved) return null;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const parsed = newPasswordSchema.safeParse(password);
    const found = {
      password: parsed.success ? undefined : parsed.error.issues[0]?.message,
      repeat: password === repeat ? undefined : PASSWORDS_DIFFER_TEXT,
    };
    setErrors(found);
    if (found.password || found.repeat || save.isPending) return;
    try {
      // No current password: the server does not ask for it while the flag is set (EP-AUTH-10).
      await save.mutateAsync({ new_password: password });
      setSaved(true);
      toast.success('Password saved.');
    } catch (err) {
      handleApiError(err, {
        onFieldErrors: (fields) => setErrors((prev) => ({ ...prev, password: fields.new_password })),
      });
      // The flag may have been cleared elsewhere (another device): read it again.
      void meQuery.refetch();
    }
  }

  return (
    <DialogPrimitive.Root open>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-(--z-confirm) bg-backdrop backdrop-blur-[2px]" />
        <DialogPrimitive.Content
          data-forced-password="true"
          onEscapeKeyDown={(e) => e.preventDefault()}
          onInteractOutside={(e) => e.preventDefault()}
          className={cn(
            'fixed z-(--z-confirm) flex flex-col bg-surface shadow-lg outline-none',
            isPhone
              ? 'inset-x-0 bottom-0 max-h-[92dvh] w-full rounded-t-[18px]'
              : 'left-1/2 top-1/2 max-h-[90dvh] w-[calc(100%-32px)] max-w-[440px] -translate-x-1/2 -translate-y-1/2 rounded-lg',
          )}
        >
          <div className="shrink-0 border-b border-border px-[22px] py-[18px]">
            <DialogPrimitive.Title className="text-[17px] font-bold leading-[1.35] text-text">
              Choose your own password
            </DialogPrimitive.Title>
            <DialogPrimitive.Description className="mt-1 text-[14px] leading-[1.5] text-text-secondary">
              Your password was set by the office. Choose a new one that only you know.
            </DialogPrimitive.Description>
          </div>

          <form
            id={FORM_ID}
            noValidate
            onSubmit={(e) => {
              void handleSubmit(e);
            }}
            className="min-h-0 flex-1 space-y-4 overflow-y-auto px-[22px] py-5"
          >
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

          <div
            className={cn(
              'flex shrink-0 gap-2 border-t border-border bg-subtle px-[22px] py-[14px]',
              isPhone
                ? 'flex-col-reverse pb-[max(14px,env(safe-area-inset-bottom))]'
                : 'items-center justify-end rounded-b-lg',
            )}
          >
            <Button
              variant="secondary"
              disabled={save.isPending || logout.isPending}
              onClick={() => logout.mutate()}
            >
              Sign out
            </Button>
            <Button
              type="submit"
              form={FORM_ID}
              variant="primary"
              loading={save.isPending}
              disabled={isOffline}
            >
              Save password
            </Button>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
