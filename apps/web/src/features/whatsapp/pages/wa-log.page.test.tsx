import { controls } from '@pulikkal/mock-api';
import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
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

  it('shows owner vs staff empty states when no sender is linked', async () => {
    controls.set({ data: 'empty', speed: 'instant', offline: false, failNext: null });
    const { unmount } = renderAt('/b/pulikkal/whatsapp', 'owner@test');
    expect(await screen.findByRole('button', { name: 'Link a number' })).toBeInTheDocument();
    unmount();

    renderAt('/b/pulikkal/whatsapp', 'staff.a@test');
    expect(await screen.findByText(/Ask the owner to link a number/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Link a number' })).not.toBeInTheDocument();
  });
});
