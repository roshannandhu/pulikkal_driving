import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { createAppQueryClient } from '../../app/providers';
import { MotionProvider } from '../../components/motion/MotionProvider';
import { api } from '../../lib/api';
import { renderAt, setupMockApp } from '../../test-utils';
import { PasswordDialog } from './components/password.dialog';

// D-115: sign-in with a password. Every sample user of the mock has this password, and the part of
// the email before "@" as user ID.
const SAMPLE_PASSWORD = 'pulikkal123';
const LONG = { timeout: 10_000 };

function type(label: string, value: string) {
  // By selector: a dialog titled "User ID" carries the same label as its field.
  fireEvent.change(screen.getByLabelText(label, { selector: 'input' }), { target: { value } });
}

async function openProfileItem(name: string) {
  const trigger = await screen.findByRole('button', { name: 'Profile menu for Priya' }, LONG);
  fireEvent.keyDown(trigger, { key: 'Enter' });
  fireEvent.click(await screen.findByRole('menuitem', { name }));
}

describe('SCR-LOGIN password form (EP-AUTH-07)', () => {
  setupMockApp();

  it('signs in with a user ID and goes to the home of the login page', async () => {
    const { router } = renderAt('/b/pulikkal/login', null);
    const form = await screen.findByTestId('password-sign-in-form', {}, LONG);

    expect(screen.getByLabelText('Gmail or user ID')).toHaveAttribute('autocomplete', 'username');
    expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'password');
    expect(screen.getByLabelText('Password')).toHaveAttribute('autocomplete', 'current-password');
    expect(screen.getByRole('link', { name: 'Forgot password?' })).toHaveAttribute(
      'href',
      '/forgot-password?from=%2Fb%2Fpulikkal%2Flogin',
    );

    type('Gmail or user ID', 'staff.a');
    type('Password', SAMPLE_PASSWORD);
    fireEvent.click(within(form).getByRole('button', { name: 'Sign in' }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/b/pulikkal'), LONG);
  }, 30_000);

  it('shows the BAD_CREDENTIALS message on a wrong password, and asks for both fields', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const { router } = renderAt('/b/pulikkal/login', null);
    const form = await screen.findByTestId('password-sign-in-form', {}, LONG);
    const submit = within(form).getByRole('button', { name: 'Sign in' });

    fireEvent.click(submit);
    expect(await screen.findByText('Enter your Gmail address or user ID.')).toBeInTheDocument();
    expect(screen.getByText('Enter your password.')).toBeInTheDocument();
    expect(fetchSpy.mock.calls.some(([url]) => String(url).includes('/api/auth/password'))).toBe(
      false,
    );

    type('Gmail or user ID', 'staff.a@test');
    type('Password', 'not-the-password');
    fireEvent.click(submit);
    expect(
      await screen.findByText('The Gmail address, user ID or password is wrong.'),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/b/pulikkal/login');
  }, 30_000);

  it('shows the form inside the .exe and signs in there as client "web" (D-117)', async () => {
    const shell = window as unknown as { __TAURI__?: unknown };
    shell.__TAURI__ = { core: { invoke: vi.fn() } };
    try {
      const signInSpy = vi.spyOn(api, 'epAuth07');
      const { router } = renderAt('/b/pulikkal/login', null);
      const form = await screen.findByTestId('password-sign-in-form', {}, LONG);
      // The .exe keeps its own Google button (system-browser hand-off) above the form.
      expect(screen.getByRole('button', { name: 'Sign in with Google' })).toBeInTheDocument();

      type('Gmail or user ID', 'staff.a');
      type('Password', SAMPLE_PASSWORD);
      fireEvent.click(within(form).getByRole('button', { name: 'Sign in' }));

      await waitFor(() => expect(router.state.location.pathname).toBe('/b/pulikkal'), LONG);
      expect(signInSpy.mock.calls[0]?.[0]).toMatchObject({ client: 'web', login_slug: 'pulikkal' });
    } finally {
      delete shell.__TAURI__;
    }
  }, 30_000);
});

describe('Forgot password page (EP-AUTH-08)', () => {
  setupMockApp();
  const SENT = 'If this account exists, a link was sent to its Gmail. It works for 30 minutes.';

  it('answers with the same sentence for a known and an unknown login', async () => {
    const known = renderAt('/forgot-password?from=%2Fb%2Fpulikkal%2Flogin', null);
    expect(await screen.findByRole('heading', { name: 'Forgot password' }, LONG)).toBeInTheDocument();
    expect(screen.getByText(/No email\? Sign in with the Google button/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Send reset link' }));
    expect(await screen.findByText('Enter your Gmail address or user ID.')).toBeInTheDocument();

    type('Gmail or user ID', 'staff.a');
    fireEvent.click(screen.getByRole('button', { name: 'Send reset link' }));
    expect(await screen.findByText(SENT)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to sign in' })).toHaveAttribute(
      'href',
      '/b/pulikkal/login',
    );
    known.unmount();

    // An unknown login, and a "from" that points at another site.
    renderAt('/forgot-password?from=%2F%2Fevil.example', null);
    await screen.findByRole('heading', { name: 'Forgot password' }, LONG);
    type('Gmail or user ID', 'nobody@test');
    fireEvent.click(screen.getByRole('button', { name: 'Send reset link' }));
    expect(await screen.findByText(SENT)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to sign in' })).toHaveAttribute('href', '/');
  }, 30_000);
});

describe('Reset password page (EP-AUTH-09)', () => {
  setupMockApp();
  const INVALID = 'This link is wrong, used or expired. Ask for a new one.';

  it('refuses a mismatch and a short password, saves with a real token, then refuses the used link', async () => {
    // The mock prints the link instead of sending an email.
    const mail = vi.spyOn(console, 'info').mockImplementation(() => {});
    await api.epAuth08({ login: 'staff.a' });
    const token = String(mail.mock.calls.at(-1)?.[0]).split('token=')[1]!;
    expect(token.length).toBeGreaterThanOrEqual(20);

    const first = renderAt(`/reset-password?token=${token}`, null);
    await screen.findByRole('heading', { name: 'Set a new password' }, LONG);
    expect(screen.getByText('At least 8 characters.')).toBeInTheDocument();
    expect(screen.getByLabelText('New password')).toHaveAttribute('autocomplete', 'new-password');

    type('New password', 'short');
    type('Repeat new password', 'other');
    fireEvent.click(screen.getByRole('button', { name: 'Save password' }));
    expect(await screen.findByText('Use at least 8 characters.')).toBeInTheDocument();
    expect(screen.getByText('The two passwords are not the same.')).toBeInTheDocument();

    type('New password', 'new-password-1');
    type('Repeat new password', 'new-password-1');
    fireEvent.click(screen.getByRole('button', { name: 'Save password' }));
    expect(
      await screen.findByText('Password saved. You can sign in with it now.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to sign in' })).toHaveAttribute('href', '/');
    first.unmount();

    // The new password signs in.
    await expect(
      api.epAuth07({
        login: 'staff.a',
        password: 'new-password-1',
        login_slug: 'pulikkal',
        client: 'web',
      }),
    ).resolves.toMatchObject({ home: '/b/pulikkal' });

    // The link works once.
    renderAt(`/reset-password?token=${token}`, null);
    await screen.findByRole('heading', { name: 'Set a new password' }, LONG);
    type('New password', 'new-password-2');
    type('Repeat new password', 'new-password-2');
    fireEvent.click(screen.getByRole('button', { name: 'Save password' }));
    expect(await screen.findByText(INVALID)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ask for a new link' })).toHaveAttribute(
      'href',
      '/forgot-password',
    );
  }, 30_000);

  it('shows the invalid-link text when the address has no token', async () => {
    renderAt('/reset-password', null);
    expect(await screen.findByText(INVALID, {}, LONG)).toBeInTheDocument();
    expect(screen.queryByLabelText('New password')).not.toBeInTheDocument();
  });
});

describe('Profile menu: Password (EP-AUTH-10)', () => {
  setupMockApp();

  it('asks for the current password when one is set, and shows the WRONG_PASSWORD message', async () => {
    renderAt('/b/pulikkal', 'staff.a@test');
    await openProfileItem('Password');
    const dialog = await screen.findByRole('dialog', { name: 'Change password' });
    expect(screen.getByLabelText('Current password')).toHaveAttribute(
      'autocomplete',
      'current-password',
    );

    type('Current password', 'not-the-password');
    type('New password', 'new-password-1');
    type('Repeat new password', 'new-password-1');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('The current password is wrong.')).toBeInTheDocument();

    type('Current password', SAMPLE_PASSWORD);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Password saved.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  }, 30_000);

  it('does not ask for a current password when none is set', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () => new Response(JSON.stringify({ ok: true }), { status: 200 }));
    const onOpenChange = vi.fn();
    render(
      <QueryClientProvider client={createAppQueryClient()}>
        <MotionProvider>
          <PasswordDialog open onOpenChange={onOpenChange} hasPassword={false} />
        </MotionProvider>
      </QueryClientProvider>,
    );

    expect(screen.getByRole('dialog', { name: 'Set password' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Current password')).not.toBeInTheDocument();

    type('New password', 'new-password-1');
    type('Repeat new password', 'new-password-1');
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    const [url, init] = fetchSpy.mock.calls[0]!;
    expect(String(url)).toContain('/api/me/password');
    expect(JSON.parse(String(init?.body))).toEqual({ new_password: 'new-password-1' });
  });
});

describe('Profile menu: User ID (EP-AUTH-11)', () => {
  setupMockApp();

  it('saves a user ID, shows the USERNAME_TAKEN message, and removes it', async () => {
    renderAt('/b/pulikkal', 'staff.a@test');
    await openProfileItem('User ID');
    let dialog = await screen.findByRole('dialog');
    expect(screen.getByRole('textbox', { name: 'User ID' })).toHaveValue('staff.a');

    type('User ID', 'ab');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(
      await screen.findByText('Use 4 to 20 characters: small letters, numbers, dot or underscore.'),
    ).toBeInTheDocument();

    type('User ID', 'owner');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('This user ID is taken. Choose another.')).toBeInTheDocument();

    type('User ID', 'priya_1');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('User ID saved.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect((await api.epAuth04()).username).toBe('priya_1');

    // /api/me was fetched again: the dialog opens with the new user ID.
    await openProfileItem('User ID');
    dialog = await screen.findByRole('dialog');
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'User ID' })).toHaveValue('priya_1'));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove user ID' }));
    expect(await screen.findByText('User ID removed.')).toBeInTheDocument();
    expect((await api.epAuth04()).username).toBeNull();
  }, 30_000);
});
