import { controls } from '@pulikkal/mock-api';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderAt, setDirectAddsPerDay, setupMockApp } from '../../../test-utils';

// F21 (D-103): when an instructor sets "Learner's passed", the Progress dialog shows the WhatsApp group the
// student goes to before the pass is saved. The instructor cannot change it (BR-GRP-12), and after saving
// the dialog says what became of it. instructor.a@test is Arun; Aarav Nair (A01, a boy, no pass date) and
// Rahul Menon (A02, passed already) are his students.

async function openProgress(name: string) {
  renderAt('/b/pulikkal/my-students', 'instructor.a@test');
  fireEvent.click(await screen.findByRole('button', { name: new RegExp(`${name} — open class history`) }));
  fireEvent.click(await screen.findByRole('button', { name: 'Update' }));
  return within(await screen.findByRole('dialog', { name: `Progress of ${name}` }));
}

function choosePassed(dialog: ReturnType<typeof within>, date: string) {
  fireEvent.change(dialog.getByLabelText(/^Stage/), { target: { value: 'learners_passed' } });
  fireEvent.change(dialog.getByLabelText(/Date passed/), { target: { value: date } });
}

/** Office staff use up the one direct add of the day (the limit belongs to the number). */
async function staffAddsOneStudent() {
  const res = await globalThis.fetch('/api/groups/2/members', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer mock.staff.a@test',
      'Content-Type': 'application/json',
      'X-Branch': 'pulikkal',
      'X-Requested-With': 'pulikkal',
      'Idempotency-Key': crypto.randomUUID(),
    },
    body: JSON.stringify({ student_ids: [6] }),
  });
  expect(res.status).toBe(200);
}

describe('the group in the Progress dialog of an instructor (F21-S04, BR-GRP-12, D-103)', () => {
  setupMockApp('seed');

  it('shows the group before saving, sends no group, and says the student is being added', async () => {
    const dialog = await openProgress('Aarav Nair');
    choosePassed(dialog, '2026-12-15');

    expect(await dialog.findByText('Pulikkal Boys Dec 2026')).toBeInTheDocument();
    expect(dialog.getByText('WhatsApp group')).toBeInTheDocument();
    expect(dialog.getByText('Added to this group on WhatsApp.')).toBeInTheDocument();
    // The instructor sees the group and cannot change it: the only select is the stage.
    expect(dialog.getAllByRole('combobox')).toHaveLength(1);

    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    fireEvent.click(dialog.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      const post = fetchSpy.mock.calls.find(
        ([u, init]) => String(u).endsWith('/api/students/1/stage') && init?.method === 'POST',
      );
      expect(post).toBeTruthy();
      expect(JSON.parse(String(post![1]?.body))).toEqual({
        stage: 'learners_passed',
        passed_on: '2026-12-15',
      });
    });

    const result = within(await screen.findByRole('dialog', { name: 'Progress saved for Aarav Nair' }));
    expect(result.getByText('Aarav Nair is being added to Pulikkal Boys Dec 2026.')).toBeInTheDocument();
    fireEvent.click(result.getByRole('button', { name: 'Done' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Progress saved for Aarav Nair' })).not.toBeInTheDocument(),
    );
  }, 30_000);

  it('at the day-s limit the instructor reads that office staff will add the student', async () => {
    await setDirectAddsPerDay(1);
    await staffAddsOneStudent();

    const dialog = await openProgress('Aarav Nair');
    choosePassed(dialog, '2026-12-15');
    expect(await dialog.findByText('Pulikkal Boys Dec 2026')).toBeInTheDocument();
    fireEvent.click(dialog.getByRole('button', { name: 'Save' }));

    const result = within(await screen.findByRole('dialog', { name: 'Progress saved for Aarav Nair' }));
    expect(result.getByRole('alert')).toHaveTextContent(
      "Today's limit for adding on WhatsApp is reached. Office staff will add Aarav Nair to Pulikkal Boys Dec 2026.",
    );
  }, 30_000);

  it('with no batch period for the date the office is left to place the student, and the pass is saved', async () => {
    const dialog = await openProgress('Aarav Nair');
    choosePassed(dialog, '2026-10-05');
    const line = 'No WhatsApp group covers this date. The office will place Aarav Nair in a group.';
    expect(await dialog.findByText(line)).toBeInTheDocument();

    fireEvent.click(dialog.getByRole('button', { name: 'Save' }));
    const result = within(await screen.findByRole('dialog', { name: 'Progress saved for Aarav Nair' }));
    expect(result.getByRole('alert')).toHaveTextContent(line);
  }, 30_000);

  it('shows no group for a student who has passed already: the stage records no new pass', async () => {
    const dialog = await openProgress('Rahul Menon');
    choosePassed(dialog, '2026-12-15');
    expect(dialog.queryByText('WhatsApp group')).not.toBeInTheDocument();
    expect(dialog.getByRole('button', { name: 'Save' })).toBeEnabled();
  }, 30_000);

  it('APP_NO_REQUIRED keeps the dialog open with the warning to ask the office (F22, D-105)', async () => {
    const dialog = await openProgress('Aarav Nair');
    choosePassed(dialog, '2026-12-15');
    expect(await dialog.findByText('Pulikkal Boys Dec 2026')).toBeInTheDocument();

    controls.set({ failNext: { on: 'save', code: 'APP_NO_REQUIRED' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Save' }));

    expect(await dialog.findByRole('alert')).toHaveTextContent(
      'Ask the office to add the application number.',
    );
    expect(screen.getByRole('dialog', { name: 'Progress of Aarav Nair' })).toBeInTheDocument();
    expect(screen.queryByText('Progress saved for Aarav Nair.')).not.toBeInTheDocument();
  }, 30_000);
});
