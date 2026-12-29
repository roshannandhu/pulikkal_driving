import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderAt, setDirectAddsPerDay, setupMockApp } from '../../../test-utils';

// The seed (docs/13 §2): Group 1 (Boys) holds Rahul Menon, who is in the WhatsApp group. Group 2 (Girls)
// holds Ananya Krishnan (in the group), Meera Varma (has the link, has not joined) and Fathima Beevi, who is
// marked Do not message, so the software neither adds her nor sends the link, and someone must look at her
// (BR-GRP-04). The sample number adds directly, 20 a day (D-103).

// PLK-00012, the sample student whom WhatsApp does not let be added (docs/17 section 2.3).
const REFUSED_NAME = 'Roshan Kumar';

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

describe('SCR-GROUP-DETAIL (F11-S06, D-100; Add on WhatsApp, F21-S05, D-103)', () => {
  setupMockApp('seed');

  it('lists who is To add and who is In the group, with each state and the waiting line', async () => {
    renderAt('/b/pulikkal/groups/2', 'staff.a@test');
    expect(await screen.findByText('Pulikkal Girls Dec 2026')).toBeInTheDocument();

    expect(
      screen.getByText(
        '1 student needs adding. Press Add on WhatsApp, or add them in WhatsApp by hand and press Mark as added.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(/3 members · 1 in the group · 1 waiting/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'To add (2)' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'In the group (1)' })).toBeInTheDocument();

    const toAdd = within(screen.getByRole('table', { name: 'Students to add' }));
    expect(toAdd.getByText('Meera Varma')).toBeInTheDocument();
    expect(toAdd.getByText(/Link sent/)).toBeInTheDocument();
    expect(toAdd.getByText('Fathima Beevi')).toBeInTheDocument();
    expect(toAdd.getByText('To add')).toBeInTheDocument();
    const inGroup = within(screen.getByRole('table', { name: 'Students in the group' }));
    expect(inGroup.getByText('Ananya Krishnan')).toBeInTheDocument();
    // D-129: the chip reads "In group" (it was "In the group"); the section heading keeps its words.
    expect(inGroup.getByText('In group')).toBeInTheDocument();
  });

  it('Add on WhatsApp queues the add for one member, who then shows Adding (BR-GRP-13)', async () => {
    renderAt('/b/pulikkal/groups/2', 'staff.a@test');
    expect(await screen.findByText('Meera Varma')).toBeInTheDocument();
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    const row = screen.getByText('Meera Varma').closest('tr')!;
    fireEvent.click(within(row).getByRole('button', { name: 'Add on WhatsApp' }));

    await waitFor(() => {
      const call = fetchSpy.mock.calls.find(([u]) => String(u).includes('/api/groups/2/wa-add'));
      expect(call).toBeTruthy();
      expect(call![1]?.method).toBe('POST');
      expect(JSON.parse(String(call![1]?.body))).toEqual({ student_ids: [4] });
      expect(new Headers(call![1]?.headers).get('Idempotency-Key')).toBeTruthy();
    });
    expect(
      await screen.findByText('Meera Varma is being added to the WhatsApp group.'),
    ).toBeInTheDocument();
    // The answer is the group as it is now: the row shows "Adding" and offers no second add.
    const after = screen.getByText('Meera Varma').closest('tr')!;
    expect(within(after).getByText('Adding')).toBeInTheDocument();
    expect(within(after).queryByRole('button', { name: 'Add on WhatsApp' })).not.toBeInTheDocument();
  });

  it('Add on WhatsApp for the ticked members says who was left out, and why', async () => {
    renderAt('/b/pulikkal/groups/2', 'staff.a@test');
    expect(await screen.findByText('Meera Varma')).toBeInTheDocument();

    const toAdd = within(screen.getByRole('table', { name: 'Students to add' }));
    const boxes = toAdd.getAllByRole('checkbox');
    fireEvent.click(boxes[1]!);
    fireEvent.click(boxes[2]!);
    // The add is the main action of the bar; marking by hand stays beside it.
    fireEvent.click(await screen.findByRole('button', { name: 'Add 2 on WhatsApp' }));

    expect(await screen.findByText('1 is being added to the WhatsApp group.')).toBeInTheDocument();
    expect(await screen.findByText('1 not added on WhatsApp.')).toBeInTheDocument();
    expect(screen.getByText('Fathima Beevi: marked Do not message.')).toBeInTheDocument();
  });

  it('at the day-s limit Add on WhatsApp adds nobody and says what staff can do', async () => {
    await setDirectAddsPerDay(1);
    renderAt('/b/pulikkal/groups/2', 'staff.a@test');
    expect(await screen.findByText('Meera Varma')).toBeInTheDocument();
    // The one add of the day goes to another student.
    await callApi('/api/groups/2/members', { student_ids: [6] });

    const row = screen.getByText('Meera Varma').closest('tr')!;
    fireEvent.click(within(row).getByRole('button', { name: 'Add on WhatsApp' }));
    expect(await screen.findByText('1 not added on WhatsApp.')).toBeInTheDocument();
    expect(
      screen.getByText(
        "Meera Varma: Today's limit for adding is reached. Send the link, add them by hand, or try tomorrow.",
      ),
    ).toBeInTheDocument();
  });

  it('shows why a direct add did not add a student: WhatsApp did not allow it, so the link was sent', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      const first = renderAt('/b/pulikkal/groups/1', 'staff.a@test');
      expect(await screen.findByText('Pulikkal Boys Dec 2026')).toBeInTheDocument();
      await callApi('/api/groups/1/members', { student_ids: [12] });
      first.unmount();

      // The add is settled 5 seconds after it was queued.
      vi.setSystemTime(new Date(Date.now() + 6000));
      renderAt('/b/pulikkal/groups/1', 'staff.a@test');
      const name = await screen.findByText(REFUSED_NAME);
      const row = within(name.closest('tr')!);
      expect(row.getByText(/Link sent/)).toBeInTheDocument();
      expect(row.getByText('WhatsApp did not allow adding.')).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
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

  it('a student added to a ready group is added on WhatsApp by itself, and nobody is asked to act', async () => {
    const first = renderAt('/b/pulikkal/groups/1', 'staff.a@test');
    expect(await screen.findByText('Pulikkal Boys Dec 2026')).toBeInTheDocument();
    await callApi('/api/groups/1/members', { student_ids: [1] });
    first.unmount();

    renderAt('/b/pulikkal/groups/1', 'staff.a@test');
    expect(await screen.findByText('Aarav Nair')).toBeInTheDocument();
    const toAdd = within(screen.getByRole('table', { name: 'Students to add' }));
    expect(toAdd.getByText('Adding')).toBeInTheDocument();
    expect(screen.queryByText(/need adding|needs adding/i)).not.toBeInTheDocument();
  });

  it('with direct adding switched off a new member is sent the link by itself, and a second link today is skipped (D-100)', async () => {
    await setDirectAddsPerDay(0);
    const first = renderAt('/b/pulikkal/groups/1', 'staff.a@test');
    expect(await screen.findByText('Pulikkal Boys Dec 2026')).toBeInTheDocument();
    await callApi('/api/groups/1/members', { student_ids: [1] });
    first.unmount();

    renderAt('/b/pulikkal/groups/1', 'staff.a@test');
    expect(await screen.findByText('Aarav Nair')).toBeInTheDocument();
    const toAdd = within(screen.getByRole('table', { name: 'Students to add' }));
    expect(toAdd.getByText(/Link sent/)).toBeInTheDocument();
    // Nobody needs a person: the group has no waiting line. No add is offered while it is switched off.
    expect(screen.queryByText(/could not be sent the link/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add on WhatsApp' })).not.toBeInTheDocument();

    const row = screen.getByText('Aarav Nair').closest('tr')!;
    fireEvent.click(within(row).getByRole('button', { name: 'Send link' }));
    expect(await screen.findByText(/0 links will be sent/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /1 skipped/ }));
    expect(screen.getByText('Already sent a link today')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Send 0 links' })).toBeDisabled();
  });

  it('Check who joined marks the member who tapped the link as In the group, and keeps the others To add (BR-GRP-14, D-113)', async () => {
    renderAt('/b/pulikkal/groups/2', 'staff.a@test');
    expect(await screen.findByText('Pulikkal Girls Dec 2026')).toBeInTheDocument();
    expect(screen.getByText('Never checked')).toBeInTheDocument();
    const toAddBefore = within(screen.getByRole('table', { name: 'Students to add' }));
    expect(toAddBefore.getByText('Meera Varma')).toBeInTheDocument();
    expect(toAddBefore.getByText('Fathima Beevi')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Check who joined' }));

    expect(await screen.findByText('Checked: 2 in the group, 1 still to add.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('Never checked')).not.toBeInTheDocument());
    expect(screen.getByText(/^Last checked /)).toBeInTheDocument();
    const toAdd = within(screen.getByRole('table', { name: 'Students to add' }));
    expect(toAdd.queryByText('Meera Varma')).not.toBeInTheDocument();
    expect(toAdd.getByText('Fathima Beevi')).toBeInTheDocument();
    const inGroup = within(screen.getByRole('table', { name: 'Students in the group' }));
    expect(inGroup.getByText('Meera Varma')).toBeInTheDocument();
  });

  it('lets staff change the name of a group and asks before removing a member (D-113)', async () => {
    renderAt('/b/pulikkal/groups/1', 'staff.a@test');
    expect(await screen.findByText('Pulikkal Boys Dec 2026')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    expect(await screen.findByLabelText('Group name')).not.toHaveAttribute('readonly');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    expect(
      await screen.findByText(/This does not remove them from the WhatsApp group itself/i),
    ).toBeInTheDocument();
  });
});
