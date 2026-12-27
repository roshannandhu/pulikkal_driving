import { installMockApi } from '@pulikkal/mock-api';
import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { createAppQueryClient } from '../../../app/providers';
import { MotionProvider } from '../../../components/motion/MotionProvider';
import { setupMockApp } from '../../../test-utils';
import { LearnersPassedDialog, type PassedStudent } from './learners-passed.dialog';

// The seed (docs/13 section 2): A01 Aarav Nair and A06 are students with a licence.
const A01: PassedStudent = { id: 1 };
const A06: PassedStudent = { id: 6 };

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

describe('LearnersPassedDialog (F11-S07; D-113: the pass does not touch groups)', () => {
  setupMockApp('seed');

  it('has no group field, sends only the students and the date, and lists who was marked', async () => {
    signIn('staff.a@test');
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    renderDialog([A01, A06]);

    fireEvent.change(screen.getByLabelText(/Date passed/i), { target: { value: '2026-12-15' } });
    expect(screen.queryByLabelText(/WhatsApp group/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Boys group/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByRole('dialog', { name: '2 marked as passed' })).toBeInTheDocument();
    expect(screen.queryByText('Placed in a group')).not.toBeInTheDocument();
    expect(screen.queryByText('Not placed')).not.toBeInTheDocument();
    expect(postedBody(fetchSpy)).toEqual({ student_ids: [1, 6], passed_on: '2026-12-15' });
  });

  it('refuses a date after today and saves nothing', async () => {
    signIn('staff.a@test');
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    renderDialog([A01]);
    fireEvent.change(screen.getByLabelText(/Date passed/i), { target: { value: '2999-01-01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(screen.getByText('Choose the date the students passed (not after today).')).toBeInTheDocument(),
    );
    expect(postedBody(fetchSpy)).toBeNull();
  });

  it('lists a student with no application number under Skipped (F22, D-105)', async () => {
    // A11 (id 11, a boy) has no application number (BR-STU-20).
    signIn('staff.a@test');
    renderDialog([A01, { id: 11 }]);
    fireEvent.change(screen.getByLabelText(/Date passed/i), { target: { value: '2026-12-15' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByRole('dialog', { name: '1 marked as passed' })).toBeInTheDocument();
    expect(screen.getByText('Skipped')).toBeInTheDocument();
    expect(screen.getByText('No application number')).toBeInTheDocument();
    expect(screen.getByText(/Nikhil Babu/)).toBeInTheDocument();
  });
});

// The dialog is rendered alone, so the mock is told who is signed in through its remembered user.
let signedInAs: string | null = null;

function signIn(email: string) {
  signedInAs = email;
  installMockApi({ remember: { get: () => signedInAs, set: () => {} } });
}
