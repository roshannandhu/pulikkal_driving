import { controls } from '@pulikkal/mock-api';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderAt, setupMockApp } from '../../../test-utils';

// D-129 on SCR-STUDENTS, SCR-STUDENT-FORM and SCR-STUDENT-PROFILE (docs/09, BR-GRP-17), on the mock.
// Seed: Rahul Menon (A02) is in the Boys group, in the group; Ananya Krishnan (A03) in the Girls group, in the
// group; Meera Varma (A04) in the Girls group, sent the link and not joined; Fathima Beevi (A10) in the Girls
// group, To add; Karthik Pillai (A05) has no group; Devika S (A08) has no group and no gender. The two groups
// are for December 2026: A01 Aarav Nair (enrolled 2026-12-01) is inside the period, A03 (2026-10-10) is not.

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

async function chooseMore(name: string) {
  const main = document.getElementById('main-content')!;
  fireEvent.keyDown(within(main).getByRole('button', { name: 'More' }), { key: 'Enter' });
  fireEvent.click(await screen.findByRole('menuitem', { name }));
}

function rowOf(name: string) {
  return within(screen.getByText(name).closest('tr')!);
}

describe('SCR-STUDENTS, the group chip (BR-GRP-17, D-129)', () => {
  setupMockApp('seed');

  it('shows under each name the chip of its state and the group beside it, and "Set gender" for no group and no gender', async () => {
    renderAt('/b/pulikkal/students', 'staff.a@test');
    expect(await screen.findByText('Rahul Menon')).toBeInTheDocument();

    const rahul = rowOf('Rahul Menon');
    expect(rahul.getByText('In group')).toBeInTheDocument();
    expect(rahul.getByText('Pulikkal Boys Dec 2026')).toBeInTheDocument();
    const meera = rowOf('Meera Varma');
    expect(meera.getByText('Link sent')).toBeInTheDocument();
    expect(meera.getByText('Pulikkal Girls Dec 2026')).toBeInTheDocument();
    expect(rowOf('Fathima Beevi').getByText('To add')).toBeInTheDocument();
    expect(rowOf('Karthik Pillai').getByText('No group')).toBeInTheDocument();
    const devika = rowOf('Devika S');
    expect(devika.getByText('Set gender')).toBeInTheDocument();
    expect(devika.queryByText('No group')).not.toBeInTheDocument();
    expect(screen.queryByText('Wrong group')).not.toBeInTheDocument();
  });

  it('"Add to group" for a student with no gender shows the server\'s text in the dialog, adds nobody and keeps it open', async () => {
    renderAt('/b/pulikkal/students', 'staff.a@test');
    expect(await screen.findByText('Devika S')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('checkbox', { name: /^Select row 8$/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Add to group' }));

    const dialog = within(await screen.findByRole('dialog', { name: 'Add to group' }));
    fireEvent.change(dialog.getByLabelText('Group'), { target: { value: '1' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Add' }));
    expect(
      await dialog.findByText('Set the gender of Devika S before adding them to a group.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Add to group' })).toBeInTheDocument();
  });
});

describe('SCR-STUDENTS, the red "Wrong group" mark (BR-GRP-17, D-129, demo data)', () => {
  setupMockApp('demo');

  it('marks a student in a group of the other gender, beside her chip and group', async () => {
    renderAt('/b/pulikkal/students', 'staff.a@test');
    expect(await screen.findByText('Sandra Joseph')).toBeInTheDocument();
    const sandra = rowOf('Sandra Joseph');
    expect(sandra.getByText('Wrong group')).toBeInTheDocument();
    expect(sandra.getByText('Link sent')).toBeInTheDocument();
    expect(sandra.getByText('Pulikkal Boys Dec 2026')).toBeInTheDocument();
    expect(rowOf('Rahul Menon').queryByText('Wrong group')).not.toBeInTheDocument();
  });

  it('shows the same mark on her profile, with the line that says why', async () => {
    renderAt('/b/pulikkal/students/13', 'staff.a@test');
    expect(await screen.findByText('Wrong group')).toBeInTheDocument();
    expect(screen.getByText('Sandra Joseph is a girl and this is a Boys group.')).toBeInTheDocument();
  });
});

describe('SCR-STUDENT-PROFILE, the Group card (BR-GRP-17, D-129)', () => {
  setupMockApp('seed');

  it('shows the chip and the group as a link, and "Add to group" moves the student', async () => {
    renderAt('/b/pulikkal/students/2', 'staff.a@test');
    const card = within(await screen.findByTestId('card-group'));
    expect(card.getByText('In group')).toBeInTheDocument();
    expect(card.getByRole('link', { name: 'Pulikkal Boys Dec 2026' })).toHaveAttribute(
      'href',
      '/b/pulikkal/groups/1',
    );
    expect(card.getByRole('button', { name: 'Add to group' })).toBeEnabled();
    expect(card.queryByText('Wrong group')).not.toBeInTheDocument();
  });

  it('reads "Set gender" with the line "Set the gender first (Edit details)." and a disabled "Add to group" for a student with no gender', async () => {
    renderAt('/b/pulikkal/students/8', 'staff.a@test');
    const card = within(await screen.findByTestId('card-group'));
    expect(card.getByText('Set gender')).toBeInTheDocument();
    expect(card.getByText('Set the gender first (Edit details).')).toBeInTheDocument();
    expect(card.getByRole('button', { name: 'Add to group' })).toBeDisabled();
  });

  it('reads "No group" for a student in no group, and shows the Group card for every type (D-113)', async () => {
    renderAt('/b/pulikkal/students/5', 'staff.a@test');
    const card = within(await screen.findByTestId('card-group'));
    expect(card.getByText('No group')).toBeInTheDocument();
    expect(card.getByRole('button', { name: 'Add to group' })).toBeEnabled();
  });

  it('adding a boy to a Girls group asks first, with his name, and then shows the red mark and the line (BR-GRP-05)', async () => {
    renderAt('/b/pulikkal/students/5', 'staff.a@test');
    fireEvent.click(await screen.findByRole('button', { name: 'Add to group' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Add to group' }));
    fireEvent.change(dialog.getByLabelText('Group'), { target: { value: '2' } });
    controls.set({ failNext: { on: 'save', code: 'CONFIRM_REQUIRED', soft: ['GENDER_MISMATCH'] } });
    fireEvent.click(dialog.getByRole('button', { name: 'Add' }));

    const confirm = within(await screen.findByRole('alertdialog'));
    expect(
      confirm.getByText(
        'Karthik Pillai does not match this group (Boys or Girls). They will be added and shown as "Wrong group". Add anyway?',
      ),
    ).toBeInTheDocument();
    fireEvent.click(confirm.getByRole('button', { name: 'Continue anyway' }));

    expect(
      await screen.findByText(
        'Added to Pulikkal Girls Dec 2026. The software adds them on WhatsApp, or sends the link.',
      ),
    ).toBeInTheDocument();
    expect(await screen.findByText('Wrong group')).toBeInTheDocument();
    expect(
      screen.getByText('Karthik Pillai is a boy and this is a Girls group.'),
    ).toBeInTheDocument();
  });
});

describe('a gender edit of a student who is in a group (BR-GRP-17, D-129)', () => {
  setupMockApp('seed');

  async function setGender(label: 'Male' | 'Female') {
    fireEvent.click(await screen.findByRole('radio', { name: label }, { timeout: 15_000 }));
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
  }

  it('with no group of the new gender for the enrolment date, saves, says why the student stays and keeps the red mark', async () => {
    renderAt('/b/pulikkal/students?edit=3', 'staff.a@test');
    await setGender('Male');

    // Ananya was enrolled on 2026-10-10, which no Boys group covers.
    expect(
      await screen.findByText(
        'Saved. Ananya Krishnan stays in Pulikkal Girls Dec 2026: no group of the new gender covers 2026-10-10.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(rowOf('Ananya Krishnan').getByText('Wrong group')).toBeInTheDocument());
  }, 60_000);

  it('asks "Move {name} to {group}?" from the list, and "Not now" changes nothing', async () => {
    const first = renderAt('/b/pulikkal/students', 'staff.a@test');
    expect(await screen.findByText('Aarav Nair')).toBeInTheDocument();
    // Aarav (enrolled 2026-12-01) is put in the Boys group; then his gender is corrected to Female.
    await callApi('POST', '/api/groups/1/members', { student_ids: [1] });
    first.unmount();

    renderAt('/b/pulikkal/students?edit=1', 'staff.a@test');
    await setGender('Female');

    const confirm = within(await screen.findByRole('alertdialog'));
    expect(confirm.getByText('Move Aarav Nair to Pulikkal Girls Dec 2026?')).toBeInTheDocument();
    expect(
      confirm.getByText(
        'Aarav Nair is in Pulikkal Boys Dec 2026, which is a group for the other gender. Pulikkal Girls Dec 2026 is the group of the new gender that covers 2026-12-01.',
      ),
    ).toBeInTheDocument();
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    fireEvent.click(confirm.getByRole('button', { name: 'Not now' }));

    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    // Nothing was moved: no call to a group, and the row keeps the red mark.
    expect(fetchSpy.mock.calls.some(([u]) => String(u).includes('/api/groups/'))).toBe(false);
    await waitFor(() => expect(rowOf('Aarav Nair').getByText('Wrong group')).toBeInTheDocument());
    expect(rowOf('Aarav Nair').getByText('Pulikkal Boys Dec 2026')).toBeInTheDocument();
  }, 60_000);

  it('asks from the profile too, and "Move to {group}" moves the student and clears the red mark', async () => {
    const first = renderAt('/b/pulikkal/students', 'staff.a@test');
    expect(await screen.findByText('Aarav Nair')).toBeInTheDocument();
    await callApi('POST', '/api/groups/1/members', { student_ids: [1] });
    first.unmount();

    renderAt('/b/pulikkal/students/1', 'staff.a@test');
    expect(await screen.findByRole('heading', { name: 'Group' })).toBeInTheDocument();
    await chooseMore('Edit details');
    await setGender('Female');

    const confirm = within(await screen.findByRole('alertdialog'));
    fireEvent.click(confirm.getByRole('button', { name: 'Move to Pulikkal Girls Dec 2026' }));
    expect(
      await screen.findByText(
        'Moved to Pulikkal Girls Dec 2026. The software adds them on WhatsApp, or sends the link.',
      ),
    ).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    const card = within(screen.getByTestId('card-group'));
    await waitFor(() =>
      expect(card.getByRole('link', { name: 'Pulikkal Girls Dec 2026' })).toBeInTheDocument(),
    );
    expect(card.queryByText('Wrong group')).not.toBeInTheDocument();
  }, 60_000);
});

describe('an instructor never sees the group chip (T-GRP-49, rule 3 of AGENTS.md)', () => {
  setupMockApp('demo');

  it('shows no chip, no group and no "Wrong group" on My students', async () => {
    renderAt('/b/pulikkal/my-students', 'instructor.a@test');
    expect(await screen.findByText('Rahul Menon')).toBeInTheDocument();
    // Sandra Joseph is in a group of the other gender in the demo data; Arun is not told.
    expect(screen.getByText('Sandra Joseph')).toBeInTheDocument();
    for (const text of ['In group', 'Link sent', 'To add', 'Adding', 'No group', 'Set gender', 'Wrong group']) {
      expect(screen.queryByText(text)).not.toBeInTheDocument();
    }
    expect(screen.queryByText(/Pulikkal (Boys|Girls) Dec 2026/)).not.toBeInTheDocument();
  });
});
