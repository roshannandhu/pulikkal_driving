import type { AuthGoogleAndroidResponse, AuthGoogleWebResponse } from '@pulikkal/shared';
import { requestTestSession } from '@pulikkal/shared/test-session';
import { type FormEvent, useState } from 'react';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Select } from '../components/ui/Select';
import { api } from '../lib/api';
import { useIsOffline } from '../lib/app-status';

const SAMPLE_USERS = [
  {
    value: 'owner@test',
    label: 'Owner — super_admin (all branches)',
  },
  {
    value: 'staff.a@test',
    label: 'Priya — staff (Pulikkal)',
  },
  {
    value: 'instructor.a@test',
    label: 'Arun — instructor (Pulikkal)',
  },
  {
    value: 'vehicle.a@test',
    label: 'Ravi — vehicle_incharge (Pulikkal)',
  },
  {
    value: 'staff.b@test',
    label: 'Branch 2 Staff — staff (Branch 2)',
  },
  {
    value: 'instructor.b@test',
    label: 'Branch 2 Instructor — instructor (Branch 2)',
  },
  {
    value: 'inactive@test',
    label: 'Inactive Staff — staff (switched off)',
  },
] as const;

export interface LocalSignInPanelProps {
  variant: 'admin' | 'branch' | 'desktop' | 'app';
  loginSlug: string;
  desktopState?: string;
  onWebSuccess: (res: AuthGoogleWebResponse) => void;
  onAndroidSuccess?: (res: AuthGoogleAndroidResponse) => void | Promise<void>;
  onDesktopHandoff: (handoffCode: string) => void;
  onError: (err: unknown) => void;
}

/**
 * Local/mock sign-in panel (docs/17 §3).
 * Dynamically imported only in dev or mock mode so neither this UI nor
 * "@pulikkal/shared/test-session" enters a production build (T-MOCK-03).
 */
export function LocalSignInPanel({
  variant,
  loginSlug,
  desktopState,
  onWebSuccess,
  onAndroidSuccess,
  onDesktopHandoff,
  onError,
}: LocalSignInPanelProps) {
  const isOffline = useIsOffline();
  const [selectedEmail, setSelectedEmail] = useState<string>(
    variant === 'admin' ? 'owner@test' : 'staff.a@test',
  );
  const [customEmail, setCustomEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const email = customEmail.trim() || selectedEmail;
    if (!email || submitting) return;

    setSubmitting(true);
    try {
      if (variant === 'desktop') {
        const res = await api.epAuth01({
          credential: email,
          login_slug: loginSlug,
          client: 'desktop',
          state: desktopState,
        });
        if ('handoff_code' in res) {
          onDesktopHandoff(res.handoff_code);
        }
      } else if (variant === 'app') {
        const res = await requestTestSession(
          {
            client: 'android',
            validateResponses: import.meta.env.DEV || import.meta.env.VITE_API_MODE === 'mock',
          },
          { email, client: 'android' },
        );
        if ('token' in res) {
          await onAndroidSuccess?.(res);
        } else {
          onWebSuccess(res);
        }
      } else {
        const res = await requestTestSession(
          {
            client: 'web',
            validateResponses: import.meta.env.DEV || import.meta.env.VITE_API_MODE === 'mock',
          },
          { email, client: 'web' },
        );
        if (!('token' in res)) {
          onWebSuccess(res);
        }
      }
    } catch (err) {
      onError(err);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={(e) => {
        void handleSubmit(e);
      }}
      className="space-y-4 rounded-md border border-warning-border bg-warning-soft/50 p-4 text-left"
      data-testid="local-sign-in-panel"
    >
      <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-warning-text">
        Local sign-in (not on the live site)
      </p>

      <Select
        label="Sign in as"
        value={selectedEmail}
        onChange={(value) => setSelectedEmail(value)}
        options={SAMPLE_USERS.map((u) => ({ value: u.value, label: u.label }))}
      />

      <Input
        label="Other email (optional)"
        type="email"
        inputMode="email"
        autoComplete="off"
        placeholder="someone@test"
        value={customEmail}
        onChange={(e) => setCustomEmail(e.target.value)}
        clearable
        onClear={() => setCustomEmail('')}
      />

      <Button
        type="submit"
        variant="primary"
        fullWidth
        loading={submitting}
        disabled={isOffline}
      >
        Sign in
      </Button>
    </form>
  );
}
