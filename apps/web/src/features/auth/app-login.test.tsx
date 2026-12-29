import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { getAndroidToken, resetAndroidBridgeForTests } from '../../lib/android';
import { renderAt, setupMockApp } from '../../test-utils';

const SAMPLE_PASSWORD = 'pulikkal123';
const LONG = { timeout: 10_000 };

interface PostedMessage {
  id?: string;
  type: string;
  payload?: Record<string, unknown>;
}

function installAndroidMock(opts: {
  initialToken?: string | null;
  googleResult?: { status: 'success'; idToken: string } | { status: 'cancelled' } | { status: 'error'; message: string };
  storedPushToken?: string | null;
} = {}) {
  const posted: PostedMessage[] = [];
  const win = window as unknown as {
    __PULIKKAL_ANDROID__?: Record<string, unknown>;
    ReactNativeWebView?: { postMessage: (raw: string) => void };
    __pulikkalAndroidReceive?: (msg: unknown) => void;
  };
  win.__PULIKKAL_ANDROID__ = {
    version: '0.2.0',
    initialToken: opts.initialToken ?? null,
    pushConfigured: false,
    updatesEnabled: false,
  };
  win.ReactNativeWebView = {
    postMessage(raw: string) {
      const msg = JSON.parse(raw) as PostedMessage;
      posted.push(msg);
      if (!msg.id) return;
      const reply = (result: unknown) =>
        win.__pulikkalAndroidReceive?.({ kind: 'response', id: msg.id, ok: true, result });

      switch (msg.type) {
        case 'set_token':
        case 'clear_token':
        case 'push_clear_stored_token':
          reply({ ok: true });
          break;
        case 'google_sign_in':
          reply(opts.googleResult ?? { status: 'cancelled' });
          break;
        case 'push_get_stored_token':
          reply({ token: opts.storedPushToken ?? null });
          break;
        default:
          reply({ ok: true });
      }
    },
  };
  return { posted };
}

function uninstallAndroidMock() {
  resetAndroidBridgeForTests();
  const win = window as unknown as {
    __PULIKKAL_ANDROID__?: unknown;
    ReactNativeWebView?: unknown;
  };
  delete win.__PULIKKAL_ANDROID__;
  delete win.ReactNativeWebView;
}

describe('SCR-LOGIN unified /app/login in Android WebView shell (D-127)', () => {
  setupMockApp();

  afterEach(() => {
    uninstallAndroidMock();
  });

  it('signs in with password on /app/login, stores the 30-day Bearer token in native SecureStore, and routes by role', async () => {
    const { posted } = installAndroidMock();
    const { router } = renderAt('/app/login', null);

    const form = await screen.findByTestId('password-sign-in-form', {}, LONG);
    fireEvent.change(screen.getByLabelText('Gmail or user ID', { selector: 'input' }), {
      target: { value: 'staff.a' },
    });
    fireEvent.change(screen.getByLabelText('Password', { selector: 'input' }), {
      target: { value: SAMPLE_PASSWORD },
    });
    fireEvent.click(within(form).getByRole('button', { name: 'Sign in' }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/b/pulikkal'), LONG);
    expect(getAndroidToken()).toBeTruthy();
    expect(posted.some((m) => m.type === 'set_token')).toBe(true);
    // Web GSI script is never injected inside Android WebView
    expect(document.querySelector('script[src*="accounts.google.com/gsi/client"]')).toBeNull();
  }, 30_000);

  it('redirects /admin/login inside Android WebView straight to unified /app/login', async () => {
    installAndroidMock();
    const { router } = renderAt('/admin/login', null);
    await waitFor(() => expect(router.state.location.pathname).toBe('/app/login'), LONG);
  }, 20_000);

  it('clears the Android token and removes stored push token on Sign out', async () => {
    const { posted } = installAndroidMock({
      initialToken: 'mock.staff.a@test',
      storedPushToken: 'ExponentPushToken[test-token-12345]',
    });
    const { router } = renderAt('/b/pulikkal', 'staff.a@test');

    const trigger = await screen.findByRole('button', { name: 'Profile menu for Priya' }, LONG);
    fireEvent.keyDown(trigger, { key: 'Enter' });
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Sign out' }, LONG));

    await waitFor(() => expect(router.state.location.pathname).toBe('/app/login'), LONG);
    expect(getAndroidToken()).toBeNull();
    expect(posted.some((m) => m.type === 'clear_token')).toBe(true);
    expect(posted.some((m) => m.type === 'push_get_stored_token')).toBe(true);
  }, 30_000);
});
