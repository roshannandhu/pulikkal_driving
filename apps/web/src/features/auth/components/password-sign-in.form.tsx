import {
  type AuthGoogleAndroidResponse,
  type AuthGoogleWebResponse,
  PASSWORD_MAX,
} from '@pulikkal/shared';
import { type FormEvent, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { useIsOffline } from '../../../lib/app-status';
import { usePasswordLogin } from '../api';
import { LOGIN_REQUIRED_TEXT, PASSWORD_REQUIRED_TEXT } from '../labels';
import { CodeSignIn } from './code-sign-in';

export interface PasswordSignInFormProps {
  variant: 'admin' | 'branch' | 'desktop' | 'app';
  loginSlug: string;
  desktopState?: string;
  onWebSuccess: (res: AuthGoogleWebResponse) => void;
  onAndroidSuccess?: (res: AuthGoogleAndroidResponse) => void | Promise<void>;
  onDesktopHandoff: (handoffCode: string) => void;
  onError: (err: unknown) => void;
}

/**
 * Sign-in with a Gmail address or user ID and a password (D-115, EP-AUTH-07), under the Google
 * button of SCR-LOGIN. It sends the same login_slug, client and state as the Google path.
 */
export function PasswordSignInForm({
  variant,
  loginSlug,
  desktopState,
  onWebSuccess,
  onAndroidSuccess,
  onDesktopHandoff,
  onError,
}: PasswordSignInFormProps) {
  const isOffline = useIsOffline();
  const location = useLocation();
  const signIn = usePasswordLogin();
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ login?: string; password?: string }>({});

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const found = {
      login: login.trim() ? undefined : LOGIN_REQUIRED_TEXT,
      password: password ? undefined : PASSWORD_REQUIRED_TEXT,
    };
    setErrors(found);
    if (found.login || found.password || signIn.isPending) return;

    try {
      const res = await signIn.mutateAsync({
        login: login.trim(),
        password,
        login_slug: loginSlug,
        client: variant === 'app' ? 'android' : variant === 'desktop' ? 'desktop' : 'web',
        state: variant === 'desktop' ? desktopState : undefined,
      });
      if ('handoff_code' in res) {
        onDesktopHandoff(res.handoff_code);
      } else if ('token' in res) {
        await onAndroidSuccess?.(res);
      } else {
        onWebSuccess(res);
      }
    } catch (err) {
      onError(err);
    }
  }

  const from = encodeURIComponent(`${location.pathname}${location.search}`);

  return (
    <>
      <form
        noValidate
        onSubmit={(e) => {
          void handleSubmit(e);
        }}
        className="space-y-4 text-left"
        data-testid="password-sign-in-form"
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
          error={errors.login}
        />
        <Input
          label="Password"
          name="password"
          type="password"
          autoComplete="current-password"
          maxLength={PASSWORD_MAX}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={errors.password}
        />
        <Button
          type="submit"
          variant="primary"
          fullWidth
          loading={signIn.isPending}
          disabled={isOffline}
        >
          Sign in
        </Button>
        <Link
          to={`/forgot-password?from=${from}`}
          className="inline-flex min-h-[44px] items-center text-[13px] font-semibold text-text-secondary underline underline-offset-2 hover:text-text md:min-h-0"
        >
          Forgot password?
        </Link>
        <p className="text-[12px] text-text-muted">
          First time? Use the password the office gave you, or sign in with Google.
        </p>
      </form>
      {/* D-131: a code emailed to the Gmail address; not on the desktop hand-off page (docs/09 SCR-LOGIN). */}
      {variant !== 'desktop' && (
        <div className="mt-4" data-testid="code-sign-in">
          <CodeSignIn
            loginSlug={loginSlug}
            variant={variant}
            onWebSuccess={onWebSuccess}
            onAndroidSuccess={onAndroidSuccess}
            onError={onError}
          />
        </div>
      )}
    </>
  );
}
