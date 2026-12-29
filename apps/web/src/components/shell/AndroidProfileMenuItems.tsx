import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { Bell, RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  androidCheckForUpdate,
  androidGetPushStatus,
  androidGetUpdateInfo,
  androidOpenNotificationSettings,
  androidRequestPushToken,
  androidRestartForUpdate,
  androidSavePushState,
  type AndroidUpdateState,
  getAndroidVersion,
  isAndroidPushConfigured,
  isAndroidUpdatesEnabled,
  onAndroidEvent,
} from '../../lib/android';
import { api } from '../../lib/api';
import { toast } from '../ui/Toast';
import { formatPushFailure, PUSH_BLOCKED_TEXT } from './AndroidPushPrompt';

const UPDATE_STATE_TEXT: Record<AndroidUpdateState, string | null> = {
  idle: null,
  checking: 'Checking…',
  latest: 'You have the latest version.',
  ready: 'Update ready. Restart to use it.',
  failed: 'Could not check. Try again.',
};

/**
 * Android-only items in ProfileMenu (D-118, D-119, D-127).
 * Lazy-loaded only inside the Android WebView APK so browsers and desktop keep 0 extra initial JS bytes.
 */
export function AndroidProfileMenuItems({ menuOpen }: { menuOpen: boolean }) {
  const pushConfigured = isAndroidPushConfigured();
  const updatesEnabled = isAndroidUpdatesEnabled();
  const version = getAndroidVersion();
  const [pushOn, setPushOn] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [updateState, setUpdateState] = useState<AndroidUpdateState>('idle');

  useEffect(() => {
    if (!menuOpen) return;
    let cancelled = false;
    if (pushConfigured) {
      void androidGetPushStatus()
        .then((s) => {
          if (!cancelled) setPushOn(s.isOn);
        })
        .catch(() => {});
    }
    if (updatesEnabled) {
      void androidGetUpdateInfo()
        .then((info) => {
          if (!cancelled) setUpdateState(info.state);
        })
        .catch(() => {});
    }
    return () => {
      cancelled = true;
    };
  }, [menuOpen, pushConfigured, updatesEnabled]);

  useEffect(() => {
    let active = true;
    const unsubUpdate = onAndroidEvent('update_state', (payload) => {
      if (!active) return;
      if (payload && typeof payload === 'object' && 'state' in payload) {
        const next = (payload as { state?: unknown }).state;
        if (
          next === 'idle' ||
          next === 'checking' ||
          next === 'latest' ||
          next === 'ready' ||
          next === 'failed'
        ) {
          setUpdateState(next);
        }
      }
    });
    const unsubPush = onAndroidEvent('push_state_changed', () => {
      if (!pushConfigured || !active) return;
      void androidGetPushStatus()
        .then((s) => {
          if (active) setPushOn(s.isOn);
        })
        .catch(() => {});
    });
    return () => {
      active = false;
      unsubUpdate();
      unsubPush();
    };
  }, [pushConfigured]);

  async function handleNotificationsPress() {
    if (pushBusy) return;
    if (pushOn) {
      void androidOpenNotificationSettings().catch(() => {});
      return;
    }
    setPushBusy(true);
    try {
      const tokenRes = await androidRequestPushToken();
      if (tokenRes.permission === 'blocked') {
        await androidSavePushState({ choice: 'off' }).catch(() => {});
        toast.error(PUSH_BLOCKED_TEXT);
        void androidOpenNotificationSettings().catch(() => {});
        return;
      }
      if (tokenRes.permission !== 'granted' || !tokenRes.token) {
        await androidSavePushState({ choice: 'off' }).catch(() => {});
        toast.error(formatPushFailure(new Error('No token'), 'menu'));
        return;
      }
      await api.epPush01(
        tokenRes.deviceLabel
          ? { token: tokenRes.token, device_label: tokenRes.deviceLabel }
          : { token: tokenRes.token },
      );
      await androidSavePushState({ choice: 'on', token: tokenRes.token });
      setPushOn(true);
      toast.success('Alerts turned on.');
    } catch (err) {
      toast.error(formatPushFailure(err, 'menu'));
    } finally {
      setPushBusy(false);
    }
  }

  async function handleUpdatePress() {
    if (updateState === 'checking') return;
    if (updateState === 'ready') {
      void androidRestartForUpdate().catch(() => {
        toast.error('Could not restart. Close and open the app.');
      });
      return;
    }
    setUpdateState('checking');
    try {
      const info = await androidCheckForUpdate();
      setUpdateState(info.state);
    } catch {
      setUpdateState('failed');
    }
  }

  const updateNote = UPDATE_STATE_TEXT[updateState];

  return (
    <>
      {pushConfigured && (
        <DropdownMenu.Item
          disabled={pushBusy}
          onSelect={(e) => {
            e.preventDefault();
            void handleNotificationsPress();
          }}
          className="flex min-h-[40px] cursor-pointer items-center justify-between gap-2 rounded-sm px-2.5 py-2 text-[14px] text-text outline-none hover:bg-muted focus:bg-muted data-[disabled]:opacity-50"
          data-testid="android-menu-notifications"
        >
          <span className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-text-muted" aria-hidden="true" />
            <span>Notifications</span>
          </span>
          <span className="text-[12px] font-medium text-text-secondary">
            {pushBusy ? '…' : pushOn ? 'On' : 'Off'}
          </span>
        </DropdownMenu.Item>
      )}
      {updatesEnabled ? (
        <DropdownMenu.Item
          disabled={updateState === 'checking'}
          onSelect={(e) => {
            e.preventDefault();
            void handleUpdatePress();
          }}
          className="flex min-h-[40px] cursor-pointer flex-col items-start gap-0.5 rounded-sm px-2.5 py-2 text-[14px] text-text outline-none hover:bg-muted focus:bg-muted data-[disabled]:opacity-50"
          data-testid="android-menu-update"
        >
          <span className="flex w-full items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              <RefreshCw
                className={`h-4 w-4 text-text-muted ${updateState === 'checking' ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{updateState === 'ready' ? 'Restart to update' : 'Check for update'}</span>
            </span>
            {version && <span className="text-[12px] text-text-muted">v{version}</span>}
          </span>
          {updateNote && <span className="pl-6 text-[12px] text-text-secondary">{updateNote}</span>}
        </DropdownMenu.Item>
      ) : version ? (
        <div
          className="flex min-h-[36px] items-center justify-between px-2.5 py-1.5 text-[12px] text-text-muted"
          data-testid="android-menu-version"
        >
          <span>App version</span>
          <span>v{version}</span>
        </div>
      ) : null}
    </>
  );
}
