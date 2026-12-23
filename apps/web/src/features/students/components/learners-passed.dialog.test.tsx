import { installMockApi } from '@pulikkal/mock-api';
import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { createAppQueryClient } from '../../../app/providers';
import { MotionProvider } from '../../../components/motion/MotionProvider';
import { setDirectAddsPerDay, setupMockApp } from '../../../test-utils';
import { LearnersPassedDialog, type PassedStudent } from './learners-passed.dialog';

// The seed (docs/13 section 2): A01 Aarav Nair is a boy, A06 a girl, A08 has no gender recorded. The
// December batch has a Boys group (1) and a Girls group (2), both with a link.
const A01: PassedStudent = { id: 1, gender: 'male' };
const A06: PassedStudent = { id: 6, gender: 'female' };
const A08: PassedStudent = { id: 8, gender: null };

function renderDialog(students: PassedStudent[]) {
  window.history.pushState({}, '', '/b/pulikkal/students');
  const qc = createAppQueryClient();
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={['/b/pulikkal/students']}>
        <MotionProvider>
          <LearnersPassedDialog slug="pulikkal" students={students} open onOpenChange={vi.fn()} />
        </MotionProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function postedBody(fetchSpy: { mock: { calls: unknown[][] } }) {
  const call = fetchSpy.mock.calls.find(
    ([u, init]) => String(u).endsWith('/learners-passed') && (init as RequestInit)?.method === 'POST',
  );
  return call ? JSON.parse(String((call[1] as RequestInit).body)) : null;
}

describe('LearnersPassedDialog (F11-S07; the group shown first, F21-S04, D-103)', () => {
  setupMockApp('seed');

  it('shows the group of the pass date before saving, sends its ID, and names the step of each student', async () => {
    signIn('staff.a@test');
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    renderDialog([A01, A08]);

    fireEvent.change(screen.getByLabelText(/Date passed/i), { target: { value: '2026-12-15' } });

    // One gender among the students: one field, called "WhatsApp group", on the suggested group.
    const field = await screen.findByLabelText(/WhatsApp group/);
    expect(field).toHaveValue('1');
    expect(screen.getByText('Added to this group on WhatsApp.')).toBeInTheDocument();
    expect(
      screen.getByText('1 student has no gender recorded and will not be placed in a group.'),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Placed in a group')).toBeInTheDocument();
    expect(screen.getByText(/Pulikkal Boys Dec 2026/)).toBeInTheDocument();
    // BR-GRP-04: the school's number adds the student; no link is sent.
    expect(screen.getByText('Being added')).toBeInTheDocument();
    expect(screen.queryByText(/sent the link of their group/i)).not.toBeInTheDocument();
    expect(screen.getByText('Gender is missing, so no group was chosen.')).toBeInTheDocument();
    // Nothing was left to office staff.
    expect(screen.queryByText(/could not be added by the software/i)).not.toBeInTheDocument();

    expect(postedBody(fetchSpy)).toEqual({
      student_ids: [1, 8],
      passed_on: '2026-12-15',
      male_group_id: 1,
    });
  });

  it('shows one field for the boys and one for the girls when both are among the students', async () => {
    signIn('staff.a@test');
    renderDialog([A01, A06]);
    fireEvent.change(screen.getByLabelText(/Date passed/i), { target: { value: '2026-12-15' } });

    expect(await screen.findByLabelText(/Boys group/)).toHaveValue('1');
    expect(screen.getByLabelText(/Girls group/)).toHaveValue('2');
    expect(screen.queryByLabelText(/^WhatsApp group/)).not.toBeInTheDocument();
    // While a group is suggested there is no empty choice: the step cannot be left out.
    expect(screen.queryByRole('option', { name: 'No group for this date' })).not.toBeInTheDocument();
  });

  it('with no batch period for the date the student may stay unplaced, and Save still works', async () => {
    signIn('staff.a@test');
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    renderDialog([A01]);
    fireEvent.change(screen.getByLabelText(/Date passed/i), { target: { value: '2026-10-05' } });

    const field = await screen.findByLabelText(/WhatsApp group/);
    await waitFor(() => expect(field).toHaveValue(''));
    expect(screen.getByRole('option', { name: 'No group for this date' })).toBeInTheDocument();
    expect(screen.getByText('No batch period covers this date. Not placed in a group.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Not placed')).toBeInTheDocument();
    expect(postedBody(fetchSpy)).toEqual({ student_ids: [1], passed_on: '2026-10-05' });
  });

  it('staff may choose another group of the same gender, and the date returns the field to its suggestion', async () => {
    signIn('staff.a@test');
    // A second Boys group, from a link, so that there is something to choose.
    await asStaff('/api/groups/batch', {
      start_date: '2027-01-01',
      end_date: '2027-01-31',
      male_invite_link: 'https://chat.whatsapp.com/jan-boys',
    });
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    renderDialog([A01]);
    fireEvent.change(screen.getByLabelText(/Date passed/i), { target: { value: '2026-12-15' } });

    const field = await screen.findByLabelText(/WhatsApp group/);
    await waitFor(() => expect(field).toHaveValue('1'));
    fireEvent.change(field, { target: { value: '3' } });
    expect(field).toHaveValue('3');

    // Another date has its own group: the choice made by hand is dropped.
    fireEvent.change(screen.getByLabelText(/Date passed/i), { target: { value: '2026-12-16' } });
    await waitFor(() => expect(screen.getByLabelText(/WhatsApp group/)).toHaveValue('1'));

    fireEvent.change(screen.getByLabelText(/WhatsApp group/), { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    // The result names the chosen group, not the group of the date.
    expect(await screen.findByText('Placed in a group')).toBeInTheDocument();
    expect(screen.getByText(/→ Pulikkal Boys Jan 2027/)).toBeInTheDocument();
    expect(postedBody(fetchSpy)).toEqual({ student_ids: [1], passed_on: '2026-12-16', male_group_id: 3 });
  });

  it('at the day-s limit the result says so and tells staff where to add the student', async () => {
    await setDirectAddsPerDay(1);
    signIn('staff.a@test');
    renderDialog([A01, { id: 7, gender: 'male' }]);
    fireEvent.change(screen.getByLabelText(/Date passed/i), { target: { value: '2026-12-15' } });
    await screen.findByLabelText(/WhatsApp group/);
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Being added')).toBeInTheDocument();
    expect(screen.getByText('Daily limit reached')).toBeInTheDocument();
    expect(
      screen.getByText('1 could not be added by the software. Add them from the group page.'),
    ).toBeInTheDocument();
  });

  it('with direct adding switched off the field says the link is sent, and the step is "Link sent"', async () => {
    await setDirectAddsPerDay(0);
    signIn('staff.a@test');
    renderDialog([A01]);
    fireEvent.change(screen.getByLabelText(/Date passed/i), { target: { value: '2026-12-15' } });

    expect(await screen.findByText('Sent the link of this group on WhatsApp.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Link sent')).toBeInTheDocument();
  });

  it('lists a student with no application number under Skipped (F22, D-105)', async () => {
    // A11 (id 11, a boy) has no application number (BR-STU-20).
    signIn('staff.a@test');
    renderDialog([A01, { id: 11, gender: 'male' }]);
    fireEvent.change(screen.getByLabelText(/Date passed/i), { target: { value: '2026-12-15' } });
    expect(await screen.findByLabelText(/WhatsApp group/)).toHaveValue('1');
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByRole('dialog', { name: '1 marked as passed' })).toBeInTheDocument();
    expect(screen.getByText('Skipped')).toBeInTheDocument();
    expect(screen.getByText('No application number')).toBeInTheDocument();
    expect(screen.getByText(/Nikhil Babu/)).toBeInTheDocument();
  });

  it('a student who is in a group already is told so and gets no field', async () => {
    signIn('staff.a@test');
    renderDialog([{ id: 4, gender: 'female', group: { id: 2, name: 'Pulikkal Girls Dec 2026' } }]);
    expect(await screen.findByText('Already in Pulikkal Girls Dec 2026.')).toBeInTheDocument();
    expect(screen.queryByLabelText(/WhatsApp group/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
  });
});

// The dialog is rendered alone, so the mock is told who is signed in through its remembered user.
let signedInAs: string | null = null;

function signIn(email: string) {
  signedInAs = email;
  installMockApi({ remember: { get: () => signedInAs, set: () => {} } });
}

async function asStaff(path: string, body: unknown) {
  const res = await globalThis.fetch(path, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Branch': 'pulikkal',
      'X-Requested-With': 'pulikkal',
      'Idempotency-Key': crypto.randomUUID(),
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${path} answered ${res.status}`);
}
