import { controls } from '@pulikkal/mock-api';
import type { Group } from '@pulikkal/shared';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderAt, setupMockApp } from '../../../test-utils';
import { GroupTile } from '../components/GroupTile';

function makeGroup(overrides: Partial<Group>): Group {
  return {
    id: 1,
    name: 'Pulikkal Boys Dec 2026',
    gender: 'male',
    start_date: '2026-12-01',
    end_date: '2026-12-31',
    wa_status: 'pending',
    invite_link: null,
    wa_error: null,
    archived: false,
    member_count: 1,
    invited_count: 0,
    ...overrides,
  };
}

describe('GroupTile button matrix (F11-S05)', () => {
  it('renders exactly the buttons specified in docs/09 for each status', () => {
    const cases: Array<{ status: Group['wa_status']; expected: string[] }> = [
      { status: 'pending', expected: ['Open', 'Create on WhatsApp', 'Paste link'] },
      { status: 'creating', expected: ['Open'] },
      { status: 'ready', expected: ['Open', 'Copy link', 'Archive'] },
      { status: 'failed', expected: ['Open', 'Try again', 'Paste link'] },
      { status: 'manual', expected: ['Open', 'Copy link', 'Paste link', 'Archive'] },
    ];
    for (const c of cases) {
      const { unmount } = render(
        <GroupTile
          group={makeGroup({
            wa_status: c.status,
            wa_error: c.status === 'failed' ? 'Could not create' : null,
            invite_link: c.status === 'ready' || c.status === 'manual' ? 'https://chat.whatsapp.com/abc' : null,
          })}
          onOpen={vi.fn()}
          onCreateWa={vi.fn()}
          onPasteLink={vi.fn()}
          onCopyLink={vi.fn()}
          onArchive={vi.fn()}
        />,
      );
      const labels = screen.getAllByRole('button').map((b) => b.textContent?.trim());
      expect(labels).toEqual(c.expected);
      unmount();
    }
  });
});

describe('SCR-GROUPS (F11-S05)', () => {
  setupMockApp('seed');

  it('pairs Boys and Girls tiles in one period card and displays GROUP_PERIOD_OVERLAP verbatim', async () => {
    renderAt('/b/pulikkal/groups', 'staff.a@test');
    expect(await screen.findByText('Pulikkal Boys Dec 2026')).toBeInTheDocument();
    expect(screen.getByText('Pulikkal Girls Dec 2026')).toBeInTheDocument();
    expect(screen.getByText(/passed the learner's test/i)).toBeInTheDocument();

    // Open New batch period and trigger GROUP_PERIOD_OVERLAP via fail next
    fireEvent.click(screen.getByRole('button', { name: 'New batch period' }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    controls.set({ failNext: { on: 'save', code: 'GROUP_PERIOD_OVERLAP' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));
    expect(
      await screen.findByText('These dates overlap an existing batch period.'),
    ).toBeInTheDocument();
  });

  it('creates a new batch period showing creating state and refetches the list', async () => {
    renderAt('/b/pulikkal/groups', 'staff.a@test');
    expect(await screen.findByText('Pulikkal Boys Dec 2026')).toBeInTheDocument();

    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    fireEvent.click(screen.getByRole('button', { name: 'New batch period' }));
    fireEvent.change(await screen.findByLabelText(/Start date/i), {
      target: { value: '2027-01-01' },
    });
    fireEvent.change(screen.getByLabelText(/End date/i), {
      target: { value: '2027-01-31' },
    });
    expect(screen.getByText('Pulikkal Boys Jan 2027')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));

    await waitFor(() => {
      expect(screen.getByText('Pulikkal Boys Jan 2027')).toBeInTheDocument();
    });
    expect(screen.getAllByText('Creating').length).toBeGreaterThanOrEqual(2);
    const groupGets = fetchSpy.mock.calls.filter(
      ([u, init]) => String(u).includes('/api/groups') && (!init?.method || init.method === 'GET'),
    );
    expect(groupGets.length).toBeGreaterThanOrEqual(1);
    fetchSpy.mockRestore();
  });
});
