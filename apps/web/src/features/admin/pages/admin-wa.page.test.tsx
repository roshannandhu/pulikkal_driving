import { controls } from '@pulikkal/mock-api';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from '../../../lib/api';
import { renderAt, setupMockApp } from '../../../test-utils';

const LONG = { timeout: 10_000 };

/** EP-ADM-10 as the live server answered while the WhatsApp server slept (D-146). */
function answerGatewayOffline() {
  const real = api.epAdm10.bind(api);
  return vi.spyOn(api, 'epAdm10').mockImplementation(async () => {
    const res = await real();
    return {
      ...res,
      gateway: { ...res.gateway, online: false, last_pull_at: '2026-12-31T14:11:17.868Z' },
      items: res.items.map((s, i) => ({
        ...s,
        last_seen_at: '2026-12-31T14:11:17.868Z',
        ...(i === 0 ? { status: 'connected' as const, desired: 'logout' as const } : {}),
      })),
    };
  });
}

describe('SCR-ADMIN-WA while the WhatsApp server is offline (T-WA-42, D-146)', () => {
  setupMockApp('demo');
  afterEach(() => {
    vi.useRealTimers();
  });

  it('says when each number was last checked instead of "Connected", dates the chip, and shows "Logging out…"', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-01T16:40:00Z') });
    answerGatewayOffline();
    renderAt('/admin/whatsapp', 'owner@test');

    expect(
      await screen.findByText('WhatsApp server offline since 31 Dec, 19:41', {}, LONG),
    ).toBeInTheDocument();
    const checked = await screen.findAllByText('Not checked since 31 Dec, 19:41', {}, LONG);
    expect(checked.length).toBe(screen.getAllByRole('button', { name: 'Limits' }).length);
    expect(screen.queryByText('Connected')).not.toBeInTheDocument();
    expect(screen.getByText('Logging out…')).toBeInTheDocument();
  }, 30_000);

  it('shows the same on the overview', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-01T16:40:00Z') });
    answerGatewayOffline();
    renderAt('/admin', 'owner@test');
    await screen.findByRole('heading', { name: 'WhatsApp numbers' }, LONG);
    // The overview's rows come from EP-ADM-07, so the time is each number's own `last_seen_at`.
    expect((await screen.findAllByText(/^Not checked since /, {}, LONG)).length).toBeGreaterThan(0);
    expect(screen.queryByText('Connected')).not.toBeInTheDocument();
  }, 30_000);

  it('answers "Log-out requested." after Log out, because the WhatsApp server does the log-out', async () => {
    renderAt('/admin/whatsapp', 'owner@test');
    fireEvent.click((await screen.findAllByRole('button', { name: 'Log out' }, LONG))[0]!);
    const dialog = await screen.findByRole('alertdialog', {}, LONG);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Log out' }));
    expect(await screen.findByText('Log-out requested.', {}, LONG)).toBeInTheDocument();
  }, 30_000);
});

describe('SCR-ADMIN-WA (F10-S06)', () => {
  setupMockApp('demo');

  it('saves inline label on blur, asks before delete, and shows SENDER_IN_USE text verbatim', async () => {
    renderAt('/admin/whatsapp', 'owner@test');
    expect(await screen.findByRole('heading', { name: 'WhatsApp numbers' })).toBeInTheDocument();

    const labelInput = await screen.findByLabelText('Label for Test number');
    fireEvent.change(labelInput, { target: { value: 'Main office SIM' } });
    fireEvent.blur(labelInput);
    expect(await screen.findByText('Saved.')).toBeInTheDocument();

    // Delete asks first and shows SENDER_IN_USE verbatim
    const deleteBtns = screen.getAllByRole('button', { name: 'Delete' });
    fireEvent.click(deleteBtns[0]);
    expect(await screen.findByText(/Delete Main office SIM\?/i)).toBeInTheDocument();

    controls.set({ failNext: { on: 'save', code: 'SENDER_IN_USE' } });
    const confirmBtns = screen.getAllByRole('button', { name: 'Delete' });
    fireEvent.click(confirmBtns[confirmBtns.length - 1]);
    expect(
      await screen.findByText(
        'This number is assigned to a branch. Choose another number for that branch first.',
      ),
    ).toBeInTheDocument();
  });

  it('redirects staff from /admin/whatsapp back to their branch', async () => {
    const { router } = renderAt('/admin/whatsapp', 'staff.a@test');
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/b/pulikkal');
    });
  });

  it('shows empty state when no senders exist', async () => {
    controls.set({ data: 'empty', speed: 'instant', offline: false, failNext: null });
    renderAt('/admin/whatsapp', 'owner@test');
    expect(
      await screen.findByText('No WhatsApp number yet. Add one and link it by scanning a QR code.'),
    ).toBeInTheDocument();
  });
});
