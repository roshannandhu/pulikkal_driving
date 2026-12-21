import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderAt, setupMockApp } from '../../../test-utils';

describe('SCR-GROUP-DETAIL (F11-S06)', () => {
  setupMockApp('seed');

  it('Send invites runs dry run first showing count and time, then sends dry_run: false', async () => {
    renderAt('/b/pulikkal/groups/2', 'staff.a@test');
    expect(await screen.findByText('Pulikkal Girls Dec 2026')).toBeInTheDocument();

    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    fireEvent.click(screen.getByRole('button', { name: 'Send invites' }));

    expect(await screen.findByText(/invites will be sent/i)).toBeInTheDocument();
    expect(screen.getByText(/Takes about|Sending is paused/i)).toBeInTheDocument();

    const firstCall = fetchSpy.mock.calls.find(([u]) => String(u).includes('/send-invites'));
    expect(firstCall).toBeTruthy();
    expect(JSON.parse(String(firstCall![1]?.body)).dry_run).toBe(true);

    fetchSpy.mockClear();
    fireEvent.click(screen.getByRole('button', { name: /Send \d+ invites/i }));

    await waitFor(() => {
      const secondCall = fetchSpy.mock.calls.find(([u]) => String(u).includes('/send-invites'));
      expect(secondCall).toBeTruthy();
      expect(JSON.parse(String(secondCall![1]?.body)).dry_run).toBe(false);
    });
    fetchSpy.mockRestore();
  });

  it('keeps name read-only for a ready group and asks before removing a member', async () => {
    renderAt('/b/pulikkal/groups/1', 'staff.a@test');
    expect(await screen.findByText('Pulikkal Boys Dec 2026')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    expect(await screen.findByLabelText('Group name')).toHaveAttribute('readonly');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    const moreBtn = screen.getByRole('button', { name: 'More actions' });
    fireEvent.keyDown(moreBtn, { key: 'Enter' });
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Remove' }));
    expect(await screen.findByText(/This does not remove them from the WhatsApp group itself/i)).toBeInTheDocument();
  });
});
