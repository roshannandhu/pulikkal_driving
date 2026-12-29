import { controls } from '@pulikkal/mock-api';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderAt, setDirectAddsPerDay, setupMockApp } from '../../../test-utils';

// D-129 on SCR-GROUP-DETAIL (docs/09, BR-GRP-15 to 17), on the mock. The seed (docs/13 §2): Group 1 (Boys)
// holds Rahul Menon (A02), in the group. Group 2 (Girls) holds Ananya Krishnan (A03, in the group), Meera
// Varma (A04, sent the link on an earlier day, not joined) and Fathima Beevi (A10, marked Do not message,
// To add). Waiting for the Girls group: Sneha Thomas (A06) and Sandra Joseph (A13); Devika S (A08) has no
// gender, Faisal Ahmed (A15) is a past student and Arjun Das (A09) is archived.

async function callApi(method: string, path: string, body: unknown) {
  await globalThis.fetch(path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'X-Branch': 'pulikkal',
      'X-Requested-With': 'pulikkal',
      'Idempotency-Key': crypto.randomUUID(),
    },
    body: JSON.stringify(body),
  });
}

function bringInCalls(fetchSpy: { mock: { calls: Parameters<typeof fetch>[] } }) {
  return fetchSpy.mock.calls
    .filter(([u]) => String(u).endsWith('/api/groups/2/bring-in'))
    .map(([, init]) => ({
      body: JSON.parse(String(init?.body)) as { dry_run: boolean },
      key: new Headers(init?.headers).get('Idempotency-Key'),
    }));
}

describe('SCR-GROUP-DETAIL, who has joined (D-129)', () => {
  setupMockApp('seed');

  it('shows the chip of BR-GRP-17 on each member, and no chip says "Waiting for the group"', async () => {
    renderAt('/b/pulikkal/groups/2', 'staff.a@test');
    expect(await screen.findByText('Meera Varma')).toBeInTheDocument();

    const toAdd = within(screen.getByRole('table', { name: 'Students to add' }));
    const meera = within(toAdd.getByText('Meera Varma').closest('tr')!);
    expect(meera.getByText(/^Link sent /)).toBeInTheDocument();
    expect(meera.queryByText('Wrong group')).not.toBeInTheDocument();
    const fathima = within(toAdd.getByText('Fathima Beevi').closest('tr')!);
    expect(fathima.getByText('To add')).toBeInTheDocument();
    const inGroup = within(screen.getByRole('table', { name: 'Students in the group' }));
    expect(inGroup.getByText('In group')).toBeInTheDocument();
    expect(screen.queryByText(/Waiting for the group/)).not.toBeInTheDocument();
  });

  it('makes "Bring in 2 not joined" the primary button and "Check who joined" a secondary one', async () => {
    renderAt('/b/pulikkal/groups/2', 'staff.a@test');
    const bringIn = await screen.findByRole('button', { name: 'Bring in 2 not joined' });
    expect(bringIn).toHaveClass('bg-red');
    expect(screen.getByRole('button', { name: 'Check who joined' })).not.toHaveClass('bg-red');
    expect(screen.getByRole('button', { name: 'Place waiting students' })).not.toHaveClass('bg-red');
  });

  it('shows neither "Bring in" nor "Place waiting students" on an archived group', async () => {
    const first = renderAt('/b/pulikkal/groups/1', 'staff.a@test');
    expect(await screen.findByText('Pulikkal Boys Dec 2026')).toBeInTheDocument();
    await callApi('PATCH', '/api/groups/1', { archived: true });
    first.unmount();

    renderAt('/b/pulikkal/groups/1', 'staff.a@test');
    expect(await screen.findByText('Pulikkal Boys Dec 2026')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Bring in/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Place waiting students' })).not.toBeInTheDocument();
  });

  it('"Bring in" asks first: the dry run lists who gets the link and who is left out, and Cancel changes nothing (BR-GRP-16)', async () => {
    await setDirectAddsPerDay(0);
    renderAt('/b/pulikkal/groups/2', 'staff.a@test');
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    fireEvent.click(await screen.findByRole('button', { name: 'Bring in 2 not joined' }));

    const dialog = within(await screen.findByRole('dialog'));
    expect(await dialog.findByText('1 will be sent the link.')).toBeInTheDocument();
    expect(
      dialog.getByText('Direct adding is off for this number, so everyone is sent the link.'),
    ).toBeInTheDocument();
    expect(dialog.queryByText(/will be added on WhatsApp/)).not.toBeInTheDocument();
    expect(dialog.getByText(/^Takes about/)).toBeInTheDocument();
    fireEvent.click(dialog.getByRole('button', { name: '1 skipped' }));
    expect(dialog.getByText('Fathima Beevi (PLK-00010)')).toBeInTheDocument();
    expect(
      dialog.getByText(
        'Cannot be messaged: not on WhatsApp, marked Do not message, or archived. Add them by hand.',
      ),
    ).toBeInTheDocument();

    // One request so far: the dry run, with a key.
    const calls = bringInCalls(fetchSpy);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.body).toEqual({ dry_run: true });
    expect(calls[0]!.key).toBeTruthy();

    fireEvent.click(dialog.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(bringInCalls(fetchSpy)).toHaveLength(1);
    const meera = screen.getByText('Meera Varma').closest('tr')!;
    expect(within(meera).getByText(/^Link sent /)).toBeInTheDocument();
  });

  it('"Bring in 1" sends the link for real with a new key, then says what was queued and who was left out', async () => {
    await setDirectAddsPerDay(0);
    renderAt('/b/pulikkal/groups/2', 'staff.a@test');
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    fireEvent.click(await screen.findByRole('button', { name: 'Bring in 2 not joined' }));
    const dialog = within(await screen.findByRole('dialog'));
    expect(await dialog.findByText('1 will be sent the link.')).toBeInTheDocument();
    fireEvent.click(dialog.getByRole('button', { name: 'Bring in 1' }));

    expect(await screen.findByText('1 link queued.')).toBeInTheDocument();
    expect(await screen.findByText('1 not brought in.')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Fathima Beevi: Cannot be messaged: not on WhatsApp, marked Do not message, or archived. Add them by hand.',
      ),
    ).toBeInTheDocument();
    const calls = bringInCalls(fetchSpy);
    expect(calls.map((c) => c.body.dry_run)).toEqual([true, false]);
    expect(calls[1]!.key).toBeTruthy();
    expect(calls[1]!.key).not.toBe(calls[0]!.key);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    // Nobody joined, so both are still waiting to be brought in.
    expect(screen.getByRole('button', { name: 'Bring in 2 not joined' })).toBeInTheDocument();
  });

  it('with direct adding on, "Bring in" adds the member on WhatsApp and the row reads Adding', async () => {
    renderAt('/b/pulikkal/groups/2', 'staff.a@test');
    fireEvent.click(await screen.findByRole('button', { name: 'Bring in 2 not joined' }));
    const dialog = within(await screen.findByRole('dialog'));
    expect(await dialog.findByText('1 will be added on WhatsApp.')).toBeInTheDocument();
    expect(dialog.queryByText(/Direct adding is off/)).not.toBeInTheDocument();
    expect(dialog.queryByText(/will be sent the link/)).not.toBeInTheDocument();
    fireEvent.click(dialog.getByRole('button', { name: 'Bring in 1' }));

    expect(await screen.findByText('1 being added on WhatsApp.')).toBeInTheDocument();
    const meera = screen.getByText('Meera Varma').closest('tr')!;
    await waitFor(() => expect(within(meera).getByText('Adding')).toBeInTheDocument());
  });

  it('"Bring in" says "Nobody can be brought in now." and cannot be pressed when the members were all sent the link today', async () => {
    await setDirectAddsPerDay(0);
    const first = renderAt('/b/pulikkal/groups/2', 'staff.a@test');
    expect(await screen.findByText('Meera Varma')).toBeInTheDocument();
    await callApi('POST', '/api/groups/2/bring-in', { dry_run: false });
    first.unmount();

    renderAt('/b/pulikkal/groups/2', 'staff.a@test');
    fireEvent.click(await screen.findByRole('button', { name: 'Bring in 2 not joined' }));
    const dialog = within(await screen.findByRole('dialog'));
    expect(await dialog.findByText('Nobody can be brought in now.')).toBeInTheDocument();
    expect(dialog.getByRole('button', { name: 'Bring in 0' })).toBeDisabled();
    fireEvent.click(dialog.getByRole('button', { name: '2 skipped' }));
    expect(dialog.getByText('Already sent the link today')).toBeInTheDocument();
  });

  it('"Place waiting students" lists the students in no group of this gender, then places them (BR-GRP-15)', async () => {
    await setDirectAddsPerDay(0);
    renderAt('/b/pulikkal/groups/2', 'staff.a@test');
    fireEvent.click(await screen.findByRole('button', { name: 'Place waiting students' }));

    const dialog = within(await screen.findByRole('dialog'));
    expect(
      await dialog.findByText(
        "2 students are in no group and match this group's gender. They will be added to Pulikkal Girls Dec 2026.",
      ),
    ).toBeInTheDocument();
    expect(dialog.getByText('Sneha Thomas')).toBeInTheDocument();
    expect(dialog.getByText('Sandra Joseph')).toBeInTheDocument();
    // Not a student with no gender, nor a past one, nor an archived one, nor a boy.
    for (const name of ['Devika S', 'Faisal Ahmed', 'Arjun Das', 'Aarav Nair']) {
      expect(dialog.queryByText(name)).not.toBeInTheDocument();
    }

    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    fireEvent.click(dialog.getByRole('button', { name: 'Place 2' }));
    expect(
      await screen.findByText('2 placed in Pulikkal Girls Dec 2026. 2 Link sent.'),
    ).toBeInTheDocument();
    const place = fetchSpy.mock.calls.find(([u]) => String(u).endsWith('/api/groups/2/place-waiting'));
    expect(JSON.parse(String(place![1]?.body))).toEqual({ dry_run: false });

    // Both are in "To add", sent the link; the button now counts them.
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const toAdd = within(screen.getByRole('table', { name: 'Students to add' }));
    expect(await toAdd.findByText('Sneha Thomas')).toBeInTheDocument();
    expect(
      within(toAdd.getByText('Sandra Joseph').closest('tr')!).getByText(/^Link sent /),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Bring in 4 not joined' })).toBeInTheDocument();

    // Nobody is left: the dialog says so and offers "Close".
    fireEvent.click(screen.getByRole('button', { name: 'Place waiting students' }));
    const again = within(await screen.findByRole('dialog'));
    expect(await again.findByText('Nobody is waiting for this group.')).toBeInTheDocument();
    expect(again.queryByRole('button', { name: /^Place/ })).not.toBeInTheDocument();
    // The footer button reads "Close"; the corner button of every dialog is only an icon with that label.
    expect(again.getByText('Close')).toBeInTheDocument();
  });

  it('"Add students" cannot tick a student with no gender, and asks before adding a boy to a Girls group', async () => {
    renderAt('/b/pulikkal/groups/2', 'staff.a@test');
    fireEvent.click(await screen.findByRole('button', { name: 'Add students' }));
    const dialog = within(await screen.findByRole('dialog', { name: /Add students/ }));

    fireEvent.change(dialog.getByLabelText('Search students'), { target: { value: 'Devika' } });
    const devika = await dialog.findByRole('checkbox', { name: /Devika S/ });
    expect(devika).toBeDisabled();
    expect(dialog.getByText('Set gender first')).toBeInTheDocument();

    fireEvent.change(dialog.getByLabelText('Search students'), { target: { value: 'Aarav' } });
    const aarav = await dialog.findByRole('checkbox', { name: /Aarav Nair/ });
    expect(aarav).toBeEnabled();
    fireEvent.click(aarav);
    // The mock raises a soft rule only through "fail next" (docs/17 section 2.3, rule 1).
    controls.set({ failNext: { on: 'save', code: 'CONFIRM_REQUIRED', soft: ['GENDER_MISMATCH'] } });
    fireEvent.click(dialog.getByRole('button', { name: 'Add' }));

    const confirm = within(await screen.findByRole('alertdialog'));
    expect(confirm.getByText('Please confirm')).toBeInTheDocument();
    expect(
      confirm.getByText(
        'Some of these students do not match this group (Boys or Girls). They will be added and shown as "Wrong group". Add anyway?',
      ),
    ).toBeInTheDocument();
    expect(confirm.getByRole('button', { name: 'Go back' })).toBeInTheDocument();
    fireEvent.click(confirm.getByRole('button', { name: 'Continue anyway' }));

    expect(await screen.findByText('1 added, 0 moved from another group.')).toBeInTheDocument();
    const row = (await screen.findByText('Aarav Nair')).closest('tr')!;
    expect(within(row).getByText('Wrong group')).toBeInTheDocument();
  });

  it('"Add students" shows the server\'s text when a student has no gender, adds nobody and stays open (BR-GRP-05)', async () => {
    renderAt('/b/pulikkal/groups/2', 'staff.a@test');
    fireEvent.click(await screen.findByRole('button', { name: 'Add students' }));
    const dialog = within(await screen.findByRole('dialog', { name: /Add students/ }));
    fireEvent.change(dialog.getByLabelText('Search students'), { target: { value: 'Aarav' } });
    fireEvent.click(await dialog.findByRole('checkbox', { name: /Aarav Nair/ }));

    controls.set({ failNext: { on: 'save', code: 'GENDER_REQUIRED' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Add' }));
    expect(
      await dialog.findByText('Set the gender of these students before adding them to a group.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(screen.queryByText(/added, \d+ moved/)).not.toBeInTheDocument();
  });

  it('"Move" a boy to the Girls group asks first, and keeps him with the red mark after "Continue anyway"', async () => {
    renderAt('/b/pulikkal/groups/1', 'staff.a@test');
    const row = (await screen.findByText('Rahul Menon')).closest('tr')!;
    fireEvent.click(within(row).getByRole('button', { name: 'Move' }));
    const moveDialog = await screen.findByRole('dialog', { name: /Move Rahul Menon/ });
    fireEvent.change(within(moveDialog).getByLabelText('Move to group'), { target: { value: '2' } });
    controls.set({ failNext: { on: 'save', code: 'CONFIRM_REQUIRED', soft: ['GENDER_MISMATCH'] } });
    fireEvent.click(within(moveDialog).getByRole('button', { name: 'Move' }));

    const confirm = within(await screen.findByRole('alertdialog'));
    expect(confirm.getByText(/They will be added and shown as "Wrong group"/)).toBeInTheDocument();
    fireEvent.click(confirm.getByRole('button', { name: 'Continue anyway' }));
    expect(await screen.findByText('Moved to Pulikkal Girls Dec 2026.')).toBeInTheDocument();
  });

  it('"Move" shows the server\'s message in a toast when a student has no gender', async () => {
    renderAt('/b/pulikkal/groups/1', 'staff.a@test');
    const row = (await screen.findByText('Rahul Menon')).closest('tr')!;
    fireEvent.click(within(row).getByRole('button', { name: 'Move' }));
    const moveDialog = await screen.findByRole('dialog', { name: /Move Rahul Menon/ });
    fireEvent.change(within(moveDialog).getByLabelText('Move to group'), { target: { value: '2' } });
    controls.set({ failNext: { on: 'save', code: 'GENDER_REQUIRED' } });
    fireEvent.click(within(moveDialog).getByRole('button', { name: 'Move' }));
    expect(
      await screen.findByText('Set the gender of these students before adding them to a group.'),
    ).toBeInTheDocument();
  });
});

describe('SCR-GROUP-DETAIL, the red "Wrong group" mark (D-129, demo data)', () => {
  setupMockApp('demo');

  it('marks the girl in the Boys group, whom the demo data sent the link', async () => {
    renderAt('/b/pulikkal/groups/1', 'staff.a@test');
    const row = (await screen.findByText('Sandra Joseph')).closest('tr')!;
    expect(within(row).getByText('Wrong group')).toBeInTheDocument();
    expect(within(row).getByText(/^Link sent /)).toBeInTheDocument();
    const rahul = (await screen.findByText('Rahul Menon')).closest('tr')!;
    expect(within(rahul).queryByText('Wrong group')).not.toBeInTheDocument();
  });
});
