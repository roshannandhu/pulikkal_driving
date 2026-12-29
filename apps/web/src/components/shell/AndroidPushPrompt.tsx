import { ApiError } from '@pulikkal/shared';
import { Bell } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLocation } from 'react-router';
import { useMe } from '../../features/auth/api';
import {
  androidGetPushStatus,
  androidNotifySession,
  androidOpenNotificationSettings,
  androidRequestPushToken,
  androidSavePushState,
  isAndroidApp,
  isAndroidPushConfigured,
  onAndroidTokenCleared,
} from '../../lib/android';
import { api } from '../../lib/api';
import { getBranchSlugFromPathname } from '../../lib/branch-url';
import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { toast } from '../ui/Toast';

export const PUSH_NOT_READY_TEXT = 'Alerts are not switched on yet.';
export const PUSH_BLOCKED_TEXT = 'Notifications are blocked. Turn them on in Android settings.';
export const PUSH_FAILED_PROMPT_TEXT = 'Could not turn alerts on. Try again from your profile menu.';
export const PUSH_FAILED_MENU_TEXT = 'Could not turn alerts on. Try again.';

/** Module-scoped so switching between /admin and /b/:slug does not repeat EP-PUSH-01. */
let checkedPushForUserId: number | null = null;
onAndroidTokenCleared(() => {
  checkedPushForUserId = null;
});

export function formatPushFailure(err: unknown, where: 'prompt' | 'menu'): string {
  if (err instanceof ApiError && (err.status === 404 || err.code === 'NOT_FOUND')) {
    return PUSH_NOT_READY_TEXT;
  }
  return where === 'prompt' ? PUSH_FAILED_PROMPT_TEXT : PUSH_FAILED_MENU_TEXT;
}

/**
 * Mounted once inside AppShell (D-119, D-127).
 * - Informs the native Android shell of the active signed-in session (for push tap role/branch checks).
 * - Silently re-registers the Expo push token when alerts are already On.
 * - Shows the one-time alerts prompt once per phone after sign-in (never while ForcedPasswordDialog is open).
 * Renders null outside the Android APK.
 */
export function AndroidPushPrompt() {
  const location = useLocation();
  const meQuery = useMe();
  const me = meQuery.data;
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [blocked, setBlocked] = useState(false);

  const inAndroid = isAndroidApp();
  const activeBranchSlug = getBranchSlugFromPathname(location.pathname);

  // Notify native shell of signed-in user/branches & active URL branch so push taps validate cleanly.
  useEffect(() => {
    if (!inAndroid || !me?.user) return;
    androidNotifySession({
      status: 'signed_in',
      role: me.user.role,
      branchSlug: me.user.branch_slug,
      selectedBranchSlug: activeBranchSlug ?? me.user.branch_slug,
      branchSlugs: me.branches.map((b) => b.slug),
    });
  }, [activeBranchSlug, inAndroid, me]);

  const userId = me?.user?.id;
  const mustChangePassword = me?.must_change_password;

  // Check push status once per signed-in session once forced-password change is clear.
  useEffect(() => {
    if (!inAndroid || !isAndroidPushConfigured() || !userId || mustChangePassword) return;
    if (checkedPushForUserId === userId) return;

    let cancelled = false;
    let completed = false;
    checkedPushForUserId = userId;
    void (async () => {
      try {
        const status = await androidGetPushStatus();
        if (cancelled) return;
        if (!status.configured) {
          completed = true;
          return;
        }
        if (status.isOn) {
          // Silently re-send the Expo token on start so server keeps it fresh.
          const tokenRes = await androidRequestPushToken();
          if (cancelled) return;
          if (tokenRes.permission === 'granted' && tokenRes.token) {
            await api.epPush01(
              tokenRes.deviceLabel
                ? { token: tokenRes.token, device_label: tokenRes.deviceLabel }
                : { token: tokenRes.token },
            );
            await androidSavePushState({ choice: 'on', token: tokenRes.token });
          }
          completed = true;
          return;
        }
        if (status.shouldPrompt) {
          setErrorText(null);
          setBlocked(false);
          setOpen(true);
        }
        completed = true;
      } catch {
        // Never block work if push status check fails.
        completed = true;
      }
    })();

    return () => {
      cancelled = true;
      if (!completed && checkedPushForUserId === userId) {
        checkedPushForUserId = null;
      }
    };
  }, [inAndroid, userId, mustChangePassword]);

  if (!inAndroid) return null;

  async function handleNotNow() {
    if (busy) return;
    setBusy(true);
    try {
      await androidSavePushState({ choice: 'off' });
    } catch {
      // Ignore storage error
    } finally {
      setBusy(false);
      setOpen(false);
    }
  }

  async function handleTurnOn() {
    if (busy) return;
    setBusy(true);
    setErrorText(null);
    setBlocked(false);
    try {
      const tokenRes = await androidRequestPushToken();
      if (tokenRes.permission === 'blocked') {
        await androidSavePushState({ choice: 'off' });
        setBlocked(true);
        setErrorText(PUSH_BLOCKED_TEXT);
        return;
      }
      if (tokenRes.permission !== 'granted' || !tokenRes.token) {
        await androidSavePushState({ choice: 'off' });
        setErrorText(PUSH_FAILED_PROMPT_TEXT);
        return;
      }
      await api.epPush01(
        tokenRes.deviceLabel
          ? { token: tokenRes.token, device_label: tokenRes.deviceLabel }
          : { token: tokenRes.token },
      );
      await androidSavePushState({ choice: 'on', token: tokenRes.token });
      toast.success('Alerts turned on.');
      setOpen(false);
    } catch (err) {
      // Remember that we already asked so the prompt does not reappear on every launch (D-119 / Bug 2).
      await androidSavePushState({ choice: 'off' }).catch(() => {});
      setErrorText(formatPushFailure(err, 'prompt'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) void handleNotNow();
      }}
      title="Get alerts about tests, payments and problems?"
      description="You can turn each kind off in Android settings."
      footer={
        <>
          <Button variant="secondary" disabled={busy} onClick={() => void handleNotNow()}>
            {errorText ? 'Close' : 'Not now'}
          </Button>
          {blocked ? (
            <Button
              variant="primary"
              onClick={() => {
                void androidOpenNotificationSettings().catch(() => {});
                setOpen(false);
              }}
            >
              Open settings
            </Button>
          ) : (
            <Button
              variant="primary"
              loading={busy}
              icon={<Bell className="h-4 w-4" />}
              onClick={() => void handleTurnOn()}
            >
              Turn on
            </Button>
          )}
        </>
      }
    >
      {errorText ? (
        <p role="alert" className="rounded-sm border border-red-border bg-red-soft px-3 py-2.5 text-[13px] text-danger-text">
          {errorText}
        </p>
      ) : (
        <p className="text-[14px] text-text-secondary">
          Alerts show counts only — never a student&apos;s name, phone number, or amount — and stay
          quiet from 9:00 PM to 7:00 AM.
        </p>
      )}
    </Dialog>
  );
}
