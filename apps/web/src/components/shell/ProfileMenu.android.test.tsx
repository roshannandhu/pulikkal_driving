import { fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { resetAndroidBridgeForTests } from '../../lib/android';
import { renderAt, setupMockApp } from '../../test-utils';

const LONG = { timeout: 10_000 };

interface PostedMessage {
  id?: string;
  type: string;
  payload?: Record<string, unknown>;
}

function installAndroidMenuMock(opts: {
  initialToken?: string;
  pushOn?: boolean;
  updateStateAfterCheck?: 'latest' | 'ready';
} = {}) {
  const posted: PostedMessage[] = [];
  let pushOn = opts.pushOn ?? false;
  let updateState: 'idle' | 'latest' | 'ready' = 'idle';

  const win = window as unknown as {
    __PULIKKAL_ANDROID__?: Record<string, unknown>;
    ReactNativeWebView?: { postMessage: (raw: string) => void };
    __pulikkalAndroidReceive?: (msg: unknown) => void;
  };
  win.__PULIKKAL_ANDROID__ = {
    version: '0.2.0',
    initialToken: opts.initialToken ?? 'mock.owner@test',
    pushConfigured: true,
    updatesEnabled: true,
  };
  win.ReactNativeWebView = {
    postMessage(raw: string) {
      const msg = JSON.parse(raw) as PostedMessage;
      posted.push(msg);
      if (!msg.id) return;
      const reply = (result: unknown) =>
        win.__pulikkalAndroidReceive?.({ kind: 'response', id: msg.id, ok: true, result });

      switch (msg.type) {
        case 'push_status':
          reply({
            configured: true,
            choice: pushOn ? 'on' : 'off',
            permission: pushOn ? 'granted' : 'askable',
            isOn: pushOn,
            shouldPrompt: false,
            deviceLabel: 'Pixel',
          });
          break;
        case 'push_request_token':
          reply({
            permission: 'granted',
            token: 'ExponentPushToken[menu-test-token-999]',
            deviceLabel: 'Pixel',
          });
          break;
        case 'push_save_state':
          pushOn = msg.payload?.choice === 'on';
          reply({ ok: true });
          break;
        case 'open_notification_settings':
          reply({ ok: true });
          break;
        case 'update_info':
          reply({ enabled: true, version: '0.2.0', state: updateState });
          break;
        case 'update_check':
          updateState = opts.updateStateAfterCheck ?? 'latest';
          reply({ enabled: true, version: '0.2.0', state: updateState });
          break;
        case 'update_restart':
          reply({ ok: true });
          break;
        default:
          reply({ ok: true });
      }
    },
  };
  return { posted };
}

function uninstallAndroidMenuMock() {
  resetAndroidBridgeForTests();
  const win = window as unknown as {
    __PULIKKAL_ANDROID__?: unknown;
    ReactNativeWebView?: unknown;
  };
  delete win.__PULIKKAL_ANDROID__;
  delete win.ReactNativeWebView;
}

describe('ProfileMenu Android-only controls (D-127)', () => {
  setupMockApp();

  afterEach(() => {
    uninstallAndroidMenuMock();
  });

  it('hides Notifications and Check for update in normal web browsers', async () => {
    renderAt('/b/pulikkal', 'staff.a@test');
    const trigger = await screen.findByRole('button', { name: 'Profile menu for Priya' }, LONG);
    fireEvent.keyDown(trigger, { key: 'Enter' });
    await screen.findByRole('menuitem', { name: 'Password' }, LONG);

    expect(screen.queryByTestId('android-menu-notifications')).toBeNull();
    expect(screen.queryByTestId('android-menu-update')).toBeNull();
  }, 20_000);

  it('shows Notifications and Check for update for Super Admin on /admin and runs update check + restart', async () => {
    const { posted } = installAndroidMenuMock({ pushOn: false, updateStateAfterCheck: 'ready' });
    renderAt('/admin', 'owner@test');

    const trigger = await screen.findByRole('button', { name: /Profile menu for/i }, LONG);
    fireEvent.keyDown(trigger, { key: 'Enter' });

    const notifItem = await screen.findByTestId('android-menu-notifications', {}, LONG);
    expect(notifItem).toHaveTextContent('Notifications');
    expect(notifItem).toHaveTextContent('Off');

    // Turn notifications on
    fireEvent.click(notifItem);
    await waitFor(() => expect(notifItem).toHaveTextContent('On'), LONG);
    expect(posted.some((m) => m.type === 'push_save_state' && m.payload?.choice === 'on')).toBe(true);

    // Tapping again while On opens Android settings
    fireEvent.click(notifItem);
    await waitFor(() => expect(posted.some((m) => m.type === 'open_notification_settings')).toBe(true), LONG);

    // Check for update -> transitions to Update ready -> tap triggers restart
    const updateItem = await screen.findByTestId('android-menu-update', {}, LONG);
    expect(updateItem).toHaveTextContent('v0.2.0');
    fireEvent.click(updateItem);
    await waitFor(() => expect(updateItem).toHaveTextContent('Update ready. Restart to use it.'), LONG);

    fireEvent.click(updateItem);
    await waitFor(() => expect(posted.some((m) => m.type === 'update_restart')).toBe(true), LONG);
  }, 30_000);

  it('shows Notifications and Check for update for Instructor and Vehicle In-charge too', async () => {
    installAndroidMenuMock({ initialToken: 'mock.instructor.a@test', pushOn: true });

    const r1 = renderAt('/b/pulikkal/my-students', 'instructor.a@test');
    const t1 = await screen.findByRole('button', { name: /Profile menu for/i }, LONG);
    fireEvent.keyDown(t1, { key: 'Enter' });
    expect(await screen.findByTestId('android-menu-notifications', {}, LONG)).toHaveTextContent('On');
    expect(await screen.findByTestId('android-menu-update', {}, LONG)).toHaveTextContent('v0.2.0');
    r1.unmount();

    uninstallAndroidMenuMock();
    installAndroidMenuMock({ initialToken: 'mock.vehicle.a@test', pushOn: true });

    const r2 = renderAt('/b/pulikkal', 'vehicle.a@test');
    const t2 = await screen.findByRole('button', { name: /Profile menu for/i }, LONG);
    fireEvent.keyDown(t2, { key: 'Enter' });
    expect(await screen.findByTestId('android-menu-notifications', {}, LONG)).toHaveTextContent('On');
    expect(await screen.findByTestId('android-menu-update', {}, LONG)).toHaveTextContent('v0.2.0');
    r2.unmount();
  }, 30_000);
});
