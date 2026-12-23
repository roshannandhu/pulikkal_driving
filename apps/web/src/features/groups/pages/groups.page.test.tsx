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
    added_count: 0,
    waiting_count: 0,
    direct_add: false,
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

  it('lets staff pick, for the Boys and the Girls group, a created group or an existing link (D-100)', async () => {
    renderAt('/b/pulikkal/groups', 'staff.a@test');
    expect(await screen.findByText('Pulikkal Boys Dec 2026')).toBeInTheDocument();
    // The tile line (D-103): members, those in the WhatsApp group, and waiting only when members need a person.
    expect(screen.getByText('1 member · 1 in the group')).toBeInTheDocument();
    expect(screen.getByText('3 members · 1 in the group · 1 waiting')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'New batch period' }));
    fireEvent.change(await screen.findByLabelText(/Start date/i), { target: { value: '2027-01-01' } });
    fireEvent.change(screen.getByLabelText(/End date/i), { target: { value: '2027-01-31' } });

    // Both start on "Create on WhatsApp"; no link field is shown.
    expect(screen.getByRole('radio', { name: 'Boys group: Create on WhatsApp' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Girls group: Create on WhatsApp' })).toBeChecked();
    expect(screen.queryByLabelText('Invite link')).not.toBeInTheDocument();

    // The Boys group uses an existing group: its link is asked for and checked.
    fireEvent.click(screen.getByRole('radio', { name: 'Boys group: Use an existing group' }));
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));
    expect(
      await screen.findByText('Paste a WhatsApp group link. It starts with https://chat.whatsapp.com/'),
    ).toBeInTheDocument();

    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    fireEvent.change(screen.getByLabelText('Invite link'), {
      target: { value: 'https://chat.whatsapp.com/boys-existing' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));

    await waitFor(() => {
      const post = fetchSpy.mock.calls.find(
        ([u, init]) => String(u).endsWith('/api/groups/batch') && init?.method === 'POST',
      );
      expect(post).toBeTruthy();
      expect(JSON.parse(String(post![1]?.body))).toEqual({
        start_date: '2027-01-01',
        end_date: '2027-01-31',
        male_invite_link: 'https://chat.whatsapp.com/boys-existing',
      });
    });
    // The Boys group took the pasted link; the Girls group is created on WhatsApp.
    expect(await screen.findByText('Link pasted')).toBeInTheDocument();
    expect(screen.getAllByText('Creating').length).toBeGreaterThanOrEqual(1);
    fetchSpy.mockRestore();
  });

  it('tells staff that waiting students are brought in when a link is pasted, and how many were (D-103)', async () => {
    renderAt('/b/pulikkal/groups', 'staff.a@test');
    expect(await screen.findByText('Pulikkal Boys Dec 2026')).toBeInTheDocument();

    // A new batch whose Boys group uses an existing link: its tile offers "Paste link".
    fireEvent.click(screen.getByRole('button', { name: 'New batch period' }));
    fireEvent.change(await screen.findByLabelText(/Start date/i), { target: { value: '2027-01-01' } });
    fireEvent.change(screen.getByLabelText(/End date/i), { target: { value: '2027-01-31' } });
    fireEvent.click(screen.getByRole('radio', { name: 'Boys group: Use an existing group' }));
    fireEvent.change(screen.getByLabelText('Invite link'), {
      target: { value: 'https://chat.whatsapp.com/boys-existing' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));
    expect(await screen.findByText('Pulikkal Boys Jan 2027')).toBeInTheDocument();

    // The server answers with the number of students for whom an add or the link was queued.
    const realFetch = globalThis.fetch;
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).endsWith('/api/groups/3') && init?.method === 'PATCH') {
        const real = await realFetch(input, init);
        const answer = (await real.json()) as { group: unknown };
        return new Response(JSON.stringify({ ...answer, brought_in: 3 }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return realFetch(input, init);
    }) as typeof fetch;

    const pasteButtons = await screen.findAllByRole('button', { name: 'Paste link' });
    fireEvent.click(pasteButtons[0]!);
    expect(
      await screen.findByText('Students waiting for this group are brought into it now.'),
    ).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('WhatsApp invite link'), {
      target: { value: 'https://chat.whatsapp.com/pasted-boys' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(
      await screen.findByText('Link saved. 3 students are being brought into the group.'),
    ).toBeInTheDocument();
  });
});
