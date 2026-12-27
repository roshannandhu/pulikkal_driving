import { controls } from '@pulikkal/mock-api';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderAt, setupMockApp } from '../../../test-utils';

// F21, D-113: when an instructor sets "Learner's passed" by hand (More, D-116), the Progress dialog asks the date only and the pass
// does not touch groups. instructor.a@test is Arun; Aarav Nair (A01, a boy, no pass date) and Rahul Menon
// (A02, passed already) are his students.

async function openProgress(name: string) {
  renderAt('/b/pulikkal/my-students', 'instructor.a@test');
  fireEvent.click(await screen.findByRole('button', { name: new RegExp(`${name} — open class history`) }));
  // D-116: "Update" is gone; picking any stage is "Change step by hand" under More.
  expect(screen.queryByRole('button', { name: 'Update' })).not.toBeInTheDocument();
  fireEvent.keyDown(await screen.findByRole('button', { name: 'More' }), { key: 'Enter' });
  fireEvent.click(await screen.findByRole('menuitem', { name: 'Change step by hand' }));
  return within(await screen.findByRole('dialog', { name: `Progress of ${name}` }));
}

function choosePassed(dialog: ReturnType<typeof within>, date: string) {
  fireEvent.change(dialog.getByLabelText(/^Stage/), { target: { value: 'learners_passed' } });
  fireEvent.change(dialog.getByLabelText(/Date passed/), { target: { value: date } });
}

describe('the Progress dialog of an instructor (F21-S04, D-113: no group at a pass)', () => {
  setupMockApp('seed');

  it('shows no group, sends no group, and closes with a toast', async () => {
    const dialog = await openProgress('Aarav Nair');
    choosePassed(dialog, '2026-12-15');

    expect(dialog.queryByText('WhatsApp group')).not.toBeInTheDocument();
    expect(dialog.queryByText('Pulikkal Boys Dec 2026')).not.toBeInTheDocument();
    // The only select is the stage.
    expect(dialog.getAllByRole('combobox')).toHaveLength(1);

    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    fireEvent.click(dialog.getByRole('button', { name: 'Save step' }));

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
    expect(await screen.findByText('Progress saved for Aarav Nair.')).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Progress of Aarav Nair' })).not.toBeInTheDocument(),
    );
  }, 30_000);

  it('APP_NO_REQUIRED keeps the dialog open with the warning to ask the office (F22, D-105)', async () => {
    const dialog = await openProgress('Aarav Nair');
    choosePassed(dialog, '2026-12-15');

    controls.set({ failNext: { on: 'save', code: 'APP_NO_REQUIRED' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Save step' }));

    expect(await dialog.findByRole('alert')).toHaveTextContent(
      'Ask the office to add the application number.',
    );
    expect(screen.getByRole('dialog', { name: 'Progress of Aarav Nair' })).toBeInTheDocument();
    expect(screen.queryByText('Progress saved for Aarav Nair.')).not.toBeInTheDocument();
  }, 30_000);
});
