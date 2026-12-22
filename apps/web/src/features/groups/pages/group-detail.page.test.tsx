import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderAt, setupMockApp } from '../../../test-utils';

// The seed (docs/13 §2): Group 1 (Boys) holds Rahul Menon, who is in the WhatsApp group. Group 2 (Girls)
// holds Ananya Krishnan (in the group), Meera Varma (has the link, has not joined) and Fathima Beevi, who is
// marked Do not message, so no link was sent by itself and someone must look at them (D-100).

async function callApi(path: string, body: unknown) {
  await globalThis.fetch(path, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Branch': 'pulikkal',
      'X-Requested-With': 'pulikkal',
      'Idempotency-Key': crypto.randomUUID(),
    },
    body: JSON.stringify(body),
  });
}

describe('SCR-GROUP-DETAIL (F11-S06, D-100)', () => {
  setupMockApp('seed');

  it('lists who is To add and who is In the group, with each state and the waiting line', async () => {
    renderAt('/b/pulikkal/groups/2', 'staff.a@test');
    expect(await screen.findByText('Pulikkal Girls Dec 2026')).toBeInTheDocument();

    expect(
      screen.getByText(/1 student could not be sent the link \(not on WhatsApp, or marked Do not message\)/i),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'To add (2)' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'In the group (1)' })).toBeInTheDocument();

    const toAdd = within(screen.getByRole('table', { name: 'Students to add' }));
    expect(toAdd.getByText('Meera Varma')).toBeInTheDocument();
    expect(toAdd.getByText(/Link sent/)).toBeInTheDocument();
    expect(toAdd.getByText('Fathima Beevi')).toBeInTheDocument();
    expect(toAdd.getByText('To add')).toBeInTheDocument();
    const inGroup = within(screen.getByRole('table', { name: 'Students in the group' }));
    expect(inGroup.getByText('Ananya Krishnan')).toBeInTheDocument();
    expect(inGroup.getByText('In the group')).toBeInTheDocument();
  });

  it('Save contacts downloads a contacts file of the To-add students only', async () => {
    const origCreate = URL.createObjectURL;
    const origRevoke = URL.revokeObjectURL;
    let blob: Blob | null = null;
    URL.createObjectURL = vi.fn((b: Blob) => {
      blob = b;
      return 'blob:contacts';
    }) as typeof URL.createObjectURL;
    URL.revokeObjectURL = vi.fn();
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    try {
      renderAt('/b/pulikkal/groups/2', 'staff.a@test');
      fireEvent.click(await screen.findByRole('button', { name: 'Save contacts' }));

      expect(clickSpy).toHaveBeenCalledTimes(1);
      expect(
        await screen.findByText(/2 contacts saved\. Open the file on the school's phone/i),
      ).toBeInTheDocument();
      const text = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.readAsText(blob!);
      });
      expect(text).toContain('BEGIN:VCARD');
      expect(text).toContain('FN:Pulikkal Girls Dec 2026 Meera Varma');
      expect(text).toContain('FN:Pulikkal Girls Dec 2026 Fathima Beevi');
      expect(text).toContain('TEL;TYPE=CELL:+91');
      expect(text).not.toContain('Ananya Krishnan');
    } finally {
      URL.createObjectURL = origCreate;
      URL.revokeObjectURL = origRevoke;
    }
  });

  it('Mark as added and Mark as not added send EP-GRP-09 and move the rows', async () => {
    renderAt('/b/pulikkal/groups/2', 'staff.a@test');
    expect(await screen.findByText('Meera Varma')).toBeInTheDocument();
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    const toAdd = within(screen.getByRole('table', { name: 'Students to add' }));
    fireEvent.click(toAdd.getAllByRole('checkbox')[1]!);
    fireEvent.click(await screen.findByRole('button', { name: 'Mark 1 as added' }));

    await waitFor(() => {
      const call = fetchSpy.mock.calls.find(([u]) => String(u).includes('/members/mark-added'));
      expect(call).toBeTruthy();
      expect(JSON.parse(String(call![1]?.body))).toEqual({ student_ids: [4], added: true });
    });
    expect(await screen.findByText('1 marked as added.')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'To add (1)' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'In the group (2)' })).toBeInTheDocument();

    fetchSpy.mockClear();
    const inGroup = within(screen.getByRole('table', { name: 'Students in the group' }));
    fireEvent.click(inGroup.getAllByRole('checkbox')[1]!);
    fireEvent.click(await screen.findByRole('button', { name: 'Mark 1 as not added' }));
    await waitFor(() => {
      const call = fetchSpy.mock.calls.find(([u]) => String(u).includes('/members/mark-added'));
      expect(call).toBeTruthy();
      expect(JSON.parse(String(call![1]?.body)).added).toBe(false);
    });
    expect(await screen.findByText('1 marked as not added.')).toBeInTheDocument();
  });

  it('Send link runs a dry run first, then sends to the chosen student only', async () => {
    renderAt('/b/pulikkal/groups/2', 'staff.a@test');
    expect(await screen.findByText('Meera Varma')).toBeInTheDocument();
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    // Meera's seeded link was sent on an earlier day, so it can go again today (BR-GRP-06).
    const row = screen.getByText('Meera Varma').closest('tr')!;
    fireEvent.click(within(row).getByRole('button', { name: 'Send link' }));
    expect(await screen.findByText(/1 link will be sent/i)).toBeInTheDocument();
    const dry = fetchSpy.mock.calls.find(([u]) => String(u).includes('/send-invites'));
    expect(dry).toBeTruthy();
    expect(JSON.parse(String(dry![1]?.body))).toEqual({ student_ids: [4], dry_run: true });

    fetchSpy.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Send 1 link' }));
    await waitFor(() => {
      const call = fetchSpy.mock.calls.find(([u]) => String(u).includes('/send-invites'));
      expect(call).toBeTruthy();
      expect(JSON.parse(String(call![1]?.body))).toEqual({ student_ids: [4], dry_run: false });
    });
    expect(await screen.findByText('Link queued for Meera Varma.')).toBeInTheDocument();
  });

  it('a student added to a ready group is sent the link by itself, so a second link today is skipped', async () => {
    const first = renderAt('/b/pulikkal/groups/1', 'staff.a@test');
    expect(await screen.findByText('Pulikkal Boys Dec 2026')).toBeInTheDocument();
    await callApi('/api/groups/1/members', { student_ids: [1] });
    first.unmount();

    renderAt('/b/pulikkal/groups/1', 'staff.a@test');
    expect(await screen.findByText('Aarav Nair')).toBeInTheDocument();
    const toAdd = within(screen.getByRole('table', { name: 'Students to add' }));
    expect(toAdd.getByText(/Link sent/)).toBeInTheDocument();
    // Nobody needs a person: the group has no waiting line.
    expect(screen.queryByText(/could not be sent the link/i)).not.toBeInTheDocument();

    const row = screen.getByText('Aarav Nair').closest('tr')!;
    fireEvent.click(within(row).getByRole('button', { name: 'Send link' }));
    expect(await screen.findByText(/0 links will be sent/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /1 skipped/ }));
    expect(screen.getByText('Already sent a link today')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Send 0 links' })).toBeDisabled();
  });

  it('a member of a group that is still being created waits, and the page says so', async () => {
    const first = renderAt('/b/pulikkal/groups/1', 'staff.a@test');
    expect(await screen.findByText('Pulikkal Boys Dec 2026')).toBeInTheDocument();
    await callApi('/api/groups/batch', { start_date: '2027-01-01', end_date: '2027-01-31' });
    await callApi('/api/groups/3/members', { student_ids: [1] });
    first.unmount();

    renderAt('/b/pulikkal/groups/3', 'staff.a@test');
    expect(await screen.findByText('Pulikkal Boys Jan 2027')).toBeInTheDocument();
    expect(
      screen.getByText('1 student is waiting for this group. They are sent the link as soon as it is ready.'),
    ).toBeInTheDocument();
    const toAdd = within(screen.getByRole('table', { name: 'Students to add' }));
    expect(toAdd.getByText('Waiting for the group')).toBeInTheDocument();
    // No link can be sent from a group that has none yet.
    expect(screen.queryByRole('button', { name: 'Send link' })).not.toBeInTheDocument();
  });

  it('keeps name read-only for a ready group and asks before removing a member', async () => {
    renderAt('/b/pulikkal/groups/1', 'staff.a@test');
    expect(await screen.findByText('Pulikkal Boys Dec 2026')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    expect(await screen.findByLabelText('Group name')).toHaveAttribute('readonly');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    expect(
      await screen.findByText(/This does not remove them from the WhatsApp group itself/i),
    ).toBeInTheDocument();
  });
});
