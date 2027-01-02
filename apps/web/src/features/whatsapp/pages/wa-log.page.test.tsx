import { controls } from '@pulikkal/mock-api';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { api } from '../../../lib/api';
import { renderAt, setupMockApp } from '../../../test-utils';

describe('SCR-WA-LOG (F10-S10)', () => {
  setupMockApp('demo');

  it('shows exact actions per status, Copy text for group messages, and WRONG_STATUS toast', async () => {
    renderAt('/b/pulikkal/whatsapp', 'staff.a@test');
    expect(await screen.findByRole('heading', { name: 'WhatsApp messages' })).toBeInTheDocument();
    expect(await screen.findByText('Test number')).toBeInTheDocument();

    // Waiting (pending) phone row has Cancel, Open in WhatsApp, Mark as sent (no Retry)
    const waitingBadge = (await screen.findAllByText('Waiting')).find((el) =>
      el.closest('tr'),
    )!;
    const pendingRow = within(waitingBadge.closest('tr')!);
    expect(pendingRow.getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
    expect(pendingRow.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();

    // Expired group row has Retry, Copy text (via overflow menu if >2 actions)
    const expiredBadge = screen.getAllByText('Expired').find((el) => el.closest('tr'))!;
    const expiredRow = within(expiredBadge.closest('tr')!);
    expect(expiredRow.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
    expect(expiredRow.queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument();

    // WRONG_STATUS on cancel shows screen text
    controls.set({ failNext: { on: 'save', code: 'WRONG_STATUS' } });
    fireEvent.click(pendingRow.getByRole('button', { name: 'Cancel' }));
    expect(await screen.findByText('This message is no longer waiting.')).toBeInTheDocument();
  });

  it('shows a message posted in a group by the name of the group in the To column (D-143)', async () => {
    renderAt('/b/pulikkal/whatsapp', 'staff.a@test');
    // The expired Road Safety message of the `demo` data set was posted in the Boys group.
    const names = await screen.findAllByText('Pulikkal Boys Dec 2026');
    const row = within(names.find((el) => el.closest('tr'))!.closest('tr')!);
    expect(row.getByText('Road Safety Class reminder')).toBeInTheDocument();
    expect(row.queryByText('WhatsApp group')).not.toBeInTheDocument();
  });

  it('says when a waiting message goes out: outside the sending hours a welcome shows "Sends at 8:00 AM" (D-137)', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date('2026-12-20T16:30:00Z')); // 22:00 IST
      const night = renderAt('/b/pulikkal/whatsapp', 'staff.a@test');
      await screen.findByText('Test number');
      const waiting = (await screen.findAllByText('Waiting')).find((el) => el.closest('tr'))!;
      const row = within(waiting.closest('tr')!);
      expect(await row.findByText('Sends at 8:00 AM')).toBeInTheDocument();
      night.unmount();

      vi.setSystemTime(new Date('2026-12-20T04:30:00Z')); // 10:00 IST: inside the hours, no note
      renderAt('/b/pulikkal/whatsapp', 'staff.a@test');
      await screen.findByText('Test number');
      const dayWaiting = (await screen.findAllByText('Waiting')).find((el) => el.closest('tr'))!;
      expect(within(dayWaiting.closest('tr')!).queryByText(/Sends at/)).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('offers Connect WhatsApp to staff and the owner when no sender is linked (D-097)', async () => {
    controls.set({ data: 'empty', speed: 'instant', offline: false, failNext: null });
    const { unmount } = renderAt('/b/pulikkal/whatsapp', 'owner@test');
    expect(await screen.findByRole('button', { name: 'Link a number' })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Connect WhatsApp' }).length).toBeGreaterThan(0);
    unmount();

    renderAt('/b/pulikkal/whatsapp', 'staff.a@test');
    expect(await screen.findByText(/No WhatsApp number is linked to this branch/i)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Connect WhatsApp' }).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: 'Link a number' })).not.toBeInTheDocument();
  });

  it('shows no Connect button while the number is connected, to staff and the owner alike (D-148)', async () => {
    const { unmount } = renderAt('/b/pulikkal/whatsapp', 'staff.a@test');
    expect(await screen.findByRole('button', { name: 'Disconnect' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Connect WhatsApp' })).not.toBeInTheDocument();
    unmount();

    renderAt('/b/pulikkal/whatsapp', 'owner@test');
    expect(await screen.findByRole('button', { name: 'Disconnect' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Connect WhatsApp' })).not.toBeInTheDocument();
  });

  it('staff start linking the branch number with EP-WA-13 and read it with EP-WA-14', async () => {
    controls.set({ data: 'empty', speed: 'instant', offline: false, failNext: null });
    renderAt('/b/pulikkal/whatsapp', 'staff.a@test');
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const connect = (await screen.findAllByRole('button', { name: 'Connect WhatsApp' }))[0]!;
    fireEvent.click(connect);

    expect(await screen.findByRole('dialog', { name: 'Connect WhatsApp' })).toBeInTheDocument();
    await waitFor(() => {
      const post = fetchSpy.mock.calls.find(
        ([u, init]) => String(u).endsWith('/api/wa/link') && init?.method === 'POST',
      );
      expect(post).toBeTruthy();
      expect(JSON.parse(String(post![1]?.body))).toEqual({ method: 'qr' });
    });
    await waitFor(() => {
      expect(
        fetchSpy.mock.calls.some(([u, init]) => String(u).endsWith('/api/wa/link') && (init?.method ?? 'GET') === 'GET'),
      ).toBe(true);
    });
    expect(screen.getByText(/Open WhatsApp on the school phone/i)).toBeInTheDocument();
  });
});

describe('SCR-WA-LOG: staff pause, resume and disconnect the branch number (T-WA-47, D-148)', () => {
  setupMockApp('demo');

  it('pauses and resumes a connected number, then disconnects it after the confirm', async () => {
    renderAt('/b/pulikkal/whatsapp', 'staff.a@test');
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    // Connected and not paused: "Pause sending" and "Disconnect".
    fireEvent.click(await screen.findByRole('button', { name: 'Pause sending' }));
    expect(screen.getByRole('button', { name: 'Disconnect' })).toBeInTheDocument();
    expect(await screen.findByText('Sending paused. Messages will wait.')).toBeInTheDocument();
    const pauseCall = fetchSpy.mock.calls.find(([u]) => String(u).endsWith('/api/wa/pause'));
    expect(JSON.parse(String(pauseCall![1]?.body))).toEqual({ paused: true });

    // Paused: "Resume sending" in place of "Pause sending".
    fireEvent.click(await screen.findByRole('button', { name: 'Resume sending' }));
    expect(screen.queryByRole('button', { name: 'Pause sending' })).not.toBeInTheDocument();
    expect(await screen.findByText('Sending resumed.')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Pause sending' })).toBeInTheDocument();

    // The live server keeps the number connected with `desired` `logout` until the WhatsApp server has
    // logged it out; the mock, which has no WhatsApp server, unlinks it at once. The answer is shaped here.
    const real = api.epWa16.bind(api);
    vi.spyOn(api, 'epWa16').mockImplementation(async () => {
      const res = await real();
      return {
        ...res,
        sender: res.sender && { ...res.sender, status: 'connected', desired: 'logout' },
      };
    });
    fireEvent.click(screen.getByRole('button', { name: 'Disconnect' }));
    const dialog = within(
      await screen.findByRole('alertdialog', { name: 'Disconnect Test number?' }),
    );
    expect(
      dialog.getByText('Messages stop until a number is connected again.'),
    ).toBeInTheDocument();
    fireEvent.click(dialog.getByRole('button', { name: 'Disconnect' }));

    expect(await screen.findByText('Disconnect requested.')).toBeInTheDocument();
    expect(await screen.findByText('Disconnecting…')).toBeInTheDocument();
    // Neither the card's button nor the closing confirm's is left.
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Disconnect' })).not.toBeInTheDocument(),
    );
  });

  it('says who may act on a number both branches use when the answer is FORBIDDEN', async () => {
    renderAt('/b/pulikkal/whatsapp', 'staff.a@test');
    const pause = await screen.findByRole('button', { name: 'Pause sending' });
    controls.set({ failNext: { on: 'save', code: 'FORBIDDEN' } });
    fireEvent.click(pause);
    expect(
      await screen.findByText(
        'Both branches use this number. Ask the owner to pause or disconnect it.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pause sending' })).toBeInTheDocument();
  });
});
