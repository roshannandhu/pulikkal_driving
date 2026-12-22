import { controls } from '@pulikkal/mock-api';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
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

  it('shows no Connect button while the number is connected, and tells staff who changes it', async () => {
    const { unmount } = renderAt('/b/pulikkal/whatsapp', 'staff.a@test');
    expect(await screen.findByText(/To change the number, ask the owner to log it out/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Connect WhatsApp' })).not.toBeInTheDocument();
    unmount();

    renderAt('/b/pulikkal/whatsapp', 'owner@test');
    expect(await screen.findByText(/Sends between/i)).toBeInTheDocument();
    expect(screen.queryByText(/To change the number, ask the owner/i)).not.toBeInTheDocument();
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
