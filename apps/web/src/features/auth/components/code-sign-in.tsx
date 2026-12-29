import {
  ApiError,
  type AuthGoogleAndroidResponse,
  type AuthGoogleWebResponse,
} from '@pulikkal/shared';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { useIsOffline } from '../../../lib/app-status';
import { useRequestLoginCode, useVerifyLoginCode } from '../api';
import {
  CODE_DIGITS_REQUIRED_TEXT,
  CODE_EMAIL_REQUIRED_TEXT,
  CODE_INVALID_TEXT,
  CODE_RESEND_SECONDS,
  CODE_SENT_TEXT,
} from '../labels';

export interface CodeSignInProps {
  loginSlug: string;
  /** `app` is the Android shell; every other variant signs in as the web (also inside the .exe, D-117). */
  variant: 'admin' | 'branch' | 'app';
  onWebSuccess: (res: AuthGoogleWebResponse) => void;
  onAndroidSuccess?: (res: AuthGoogleAndroidResponse) => void | Promise<void>;
  onError: (err: unknown) => void;
}

/**
 * Sign-in with a code emailed to the person (D-131, EP-AUTH-12 and 13), under the password form of SCR-LOGIN.
 * Two steps in the same card, no page change: the Gmail address, then the six digits.
 */
export function CodeSignIn({
  loginSlug,
  variant,
  onWebSuccess,
  onAndroidSuccess,
  onError,
}: CodeSignInProps) {
  const isOffline = useIsOffline();
  const request = useRequestLoginCode();
  const verify = useVerifyLoginCode();
  const [step, setStep] = useState<'closed' | 'email' | 'code'>('closed');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [emailError, setEmailError] = useState<string>();
  const [codeError, setCodeError] = useState<string>();
  const [wait, setWait] = useState(0);
  const codeRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = window.setTimeout(() => setWait((n) => n - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [wait]);

  useEffect(() => {
    if (step === 'code') codeRef.current?.focus();
  }, [step]);

  async function send(event?: FormEvent) {
    event?.preventDefault();
    const address = email.trim().toLowerCase();
    if (!address.includes('@')) {
      setEmailError(CODE_EMAIL_REQUIRED_TEXT);
      return;
    }
    setEmailError(undefined);
    if (request.isPending) return;
    try {
      await request.mutateAsync(address);
      setEmail(address);
      setCode('');
      setCodeError(undefined);
      setWait(CODE_RESEND_SECONDS);
      setStep('code');
    } catch (err) {
      if (err instanceof ApiError && err.code === 'VALIDATION')
        setEmailError(CODE_EMAIL_REQUIRED_TEXT);
      else onError(err);
    }
  }

  async function signIn(digits: string) {
    if (!/^\d{6}$/.test(digits)) {
      setCodeError(CODE_DIGITS_REQUIRED_TEXT);
      return;
    }
    setCodeError(undefined);
    if (verify.isPending) return;
    try {
      const res = await verify.mutateAsync({
        email,
        code: digits,
        login_slug: loginSlug,
        client: variant === 'app' ? 'android' : 'web',
      });
      if ('token' in res) await onAndroidSuccess?.(res);
      else if ('user' in res) onWebSuccess(res);
    } catch (err) {
      setCode('');
      if (err instanceof ApiError && err.code === 'CODE_INVALID') {
        setCodeError(CODE_INVALID_TEXT);
        codeRef.current?.focus();
      } else {
        onError(err);
      }
    }
  }

  if (step === 'closed') {
    return (
      <Button
        type="button"
        variant="secondary"
        fullWidth
        onClick={() => setStep('email')}
        data-testid="code-open"
      >
        Email me a code
      </Button>
    );
  }

  if (step === 'email') {
    return (
      <form
        noValidate
        onSubmit={(e) => void send(e)}
        className="space-y-3 text-left"
        data-testid="code-email-form"
      >
        <Input
          label="Gmail address"
          name="code-email"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={200}
          autoFocus
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={emailError}
          help="We email a 6-digit code to the Gmail address the owner registered."
        />
        <Button
          type="submit"
          variant="primary"
          fullWidth
          loading={request.isPending}
          disabled={isOffline}
        >
          Send code
        </Button>
        <button
          type="button"
          className="inline-flex min-h-[44px] items-center text-[13px] font-semibold text-text-secondary underline underline-offset-2 md:min-h-0"
          onClick={() => setStep('closed')}
        >
          Cancel
        </button>
      </form>
    );
  }

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void signIn(code);
      }}
      className="space-y-3 text-left"
      data-testid="code-verify-form"
    >
      <p className="text-[13px] text-text-secondary" role="status">
        {CODE_SENT_TEXT}
      </p>
      <Input
        ref={codeRef}
        label="6-digit code"
        name="one-time-code"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]*"
        maxLength={6}
        controlClassName="tracking-[0.5em] text-[20px] font-semibold"
        value={code}
        onChange={(e) => {
          const digits = e.target.value.replace(/\D/g, '').slice(0, 6);
          setCode(digits);
          if (digits.length === 6) void signIn(digits);
        }}
        error={codeError}
      />
      <Button
        type="submit"
        variant="primary"
        fullWidth
        loading={verify.isPending}
        disabled={isOffline}
      >
        Sign in
      </Button>
      <div className="flex flex-wrap items-center justify-between gap-x-4">
        <button
          type="button"
          disabled={wait > 0 || request.isPending}
          className="inline-flex min-h-[44px] items-center text-[13px] font-semibold text-text-secondary underline underline-offset-2 disabled:no-underline disabled:opacity-60 md:min-h-0"
          onClick={() => void send()}
        >
          {wait > 0 ? `Resend code in ${wait} s` : 'Resend code'}
        </button>
        <button
          type="button"
          className="inline-flex min-h-[44px] items-center text-[13px] font-semibold text-text-secondary underline underline-offset-2 md:min-h-0"
          onClick={() => {
            setStep('email');
            setCode('');
            setCodeError(undefined);
          }}
        >
          Use a different address
        </button>
      </div>
    </form>
  );
}
