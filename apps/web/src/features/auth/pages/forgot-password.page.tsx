import { type FormEvent, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { useIsOffline } from '../../../lib/app-status';
import { isSafeInAppPath } from '../../../lib/branch-url';
import { handleApiError } from '../../../lib/error-handler';
import { useForgotPassword } from '../api';
import { PUBLIC_LINK_CLASS, PublicCard } from '../components/public-card';
import { LOGIN_REQUIRED_TEXT } from '../labels';

/**
 * Forgot password (D-115, EP-AUTH-08). Public. The answer is the same sentence whether the
 * account exists or not.
 */
export function ForgotPasswordPage() {
  const [searchParams] = useSearchParams();
  const isOffline = useIsOffline();
  const forgot = useForgotPassword();
  const [login, setLogin] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [sent, setSent] = useState(false);

  const from = searchParams.get('from');
  const signInPath = isSafeInAppPath(from) ? from : '/';

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const value = login.trim();
    setError(value ? undefined : LOGIN_REQUIRED_TEXT);
    if (!value || forgot.isPending) return;
    try {
      await forgot.mutateAsync(value);
      setSent(true);
    } catch (err) {
      handleApiError(err);
    }
  }

  return (
    <PublicCard title="Forgot password">
      {sent ? (
        <p role="status" className="text-[14px] font-medium text-text">
          If this account exists, a link was sent to its Gmail. It works for 30 minutes.
        </p>
      ) : (
        <form
          noValidate
          onSubmit={(e) => {
            void handleSubmit(e);
          }}
          className="space-y-4"
        >
          <Input
            label="Gmail or user ID"
            name="username"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={254}
            value={login}
            onChange={(e) => setLogin(e.target.value)}
            error={error}
          />
          <Button
            type="submit"
            variant="primary"
            fullWidth
            loading={forgot.isPending}
            disabled={isOffline}
          >
            Send reset link
          </Button>
        </form>
      )}
      <p className="text-[12px] text-text-muted">
        No email? Sign in with the Google button, then set a new password from your profile menu.
      </p>
      <Link to={signInPath} className={PUBLIC_LINK_CLASS}>
        Back to sign in
      </Link>
    </PublicCard>
  );
}
