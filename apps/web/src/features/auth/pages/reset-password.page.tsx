import { ApiError, errorMessage, newPasswordSchema, PASSWORD_MAX } from '@pulikkal/shared';
import { type FormEvent, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { useIsOffline } from '../../../lib/app-status';
import { isSafeInAppPath } from '../../../lib/branch-url';
import { handleApiError } from '../../../lib/error-handler';
import { useResetPassword } from '../api';
import { PUBLIC_LINK_CLASS, PublicCard } from '../components/public-card';
import { PASSWORDS_DIFFER_TEXT } from '../labels';

/**
 * Set a new password from the emailed link (D-115, EP-AUTH-09). Public: the link also opens on a
 * phone. With no usable token the page shows the RESET_LINK_INVALID text.
 */
export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const isOffline = useIsOffline();
  const reset = useResetPassword();
  const token = searchParams.get('token') ?? '';
  // EP-AUTH-09 takes a token of 20 to 200 characters; anything else cannot be a link we sent.
  const [refusedToken, setRefusedToken] = useState<string | null>(null);
  const linkInvalid = token.length < 20 || token.length > 200 || refusedToken === token;
  const [saved, setSaved] = useState(false);
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [errors, setErrors] = useState<{ password?: string; repeat?: string }>({});

  const from = searchParams.get('from');
  const signInPath = isSafeInAppPath(from) ? from : '/';

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const parsed = newPasswordSchema.safeParse(password);
    const found = {
      password: parsed.success ? undefined : parsed.error.issues[0]?.message,
      repeat: password === repeat ? undefined : PASSWORDS_DIFFER_TEXT,
    };
    setErrors(found);
    if (found.password || found.repeat || reset.isPending) return;
    try {
      await reset.mutateAsync({ token, new_password: password });
      setSaved(true);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'RESET_LINK_INVALID') {
        setRefusedToken(token);
      } else {
        handleApiError(err);
      }
    }
  }

  return (
    <PublicCard title="Set a new password">
      {saved ? (
        <>
          <p role="status" className="text-[14px] font-medium text-text">
            Password saved. You can sign in with it now.
          </p>
          <Link to={signInPath} className={PUBLIC_LINK_CLASS}>
            Go to sign in
          </Link>
        </>
      ) : linkInvalid ? (
        <>
          <p role="alert" className="text-[14px] font-medium text-danger-text">
            {errorMessage('RESET_LINK_INVALID')}
          </p>
          <Link to="/forgot-password" className={PUBLIC_LINK_CLASS}>
            Ask for a new link
          </Link>
        </>
      ) : (
        <form
          noValidate
          onSubmit={(e) => {
            void handleSubmit(e);
          }}
          className="space-y-4"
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
          <Button
            type="submit"
            variant="primary"
            fullWidth
            loading={reset.isPending}
            disabled={isOffline}
          >
            Save password
          </Button>
        </form>
      )}
    </PublicCard>
  );
}
