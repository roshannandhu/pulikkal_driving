import { todayIST } from '@pulikkal/shared';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderAt, setupMockApp } from '../../../test-utils';

// F20: what an instructor sees depends on the five switches the owner sets (BR-STU-18, D-093), and an
// instructor may set the stage of an own student (D-092) and add a student at the standard fee (D-094).
// instructor.a@test is Arun, whose five switches are on in the seed.

async function ownerPatchesArun(permissions: Record<string, unknown>) {
  const owner = renderAt('/b/pulikkal/staff/1', 'owner@test');
  expect(await screen.findByRole('heading', { name: 'Arun' })).toBeInTheDocument();
  const res = await globalThis.fetch('/api/staff/1', {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      'X-Branch': 'pulikkal',
      'X-Requested-With': 'pulikkal',
    },
    body: JSON.stringify({ permissions }),
  });
  expect(res.status).toBe(200);
  owner.unmount();
}

describe('SCR-MY-STUDENTS for an instructor (F20, D-092 to D-094)', () => {
  setupMockApp('seed');

  it('adds a student at the standard fee and records the money taken now (EP-STU-19)', async () => {
    renderAt('/b/pulikkal/my-students', 'instructor.a@test');
    fireEvent.click(await screen.findByRole('button', { name: 'Add student' }));

    const dialog = within(await screen.findByRole('dialog'));
    // The three types in the usual order, Learning + Licence chosen first (D-090).
    expect(dialog.getByRole('radio', { name: 'Learning + Licence' })).toBeChecked();
    expect(dialog.getByRole('radio', { name: 'Learning' })).not.toBeChecked();
    expect(dialog.getByRole('radio', { name: 'Licence Only' })).not.toBeChecked();
    expect(await dialog.findByTestId('standard-fee')).toHaveTextContent('₹9,500');

    fireEvent.change(dialog.getByLabelText(/^Name/i), { target: { value: 'Kiran Nair' } });
    fireEvent.change(dialog.getByLabelText(/WhatsApp number/i), { target: { value: '9847077777' } });
    fireEvent.click(dialog.getByRole('radio', { name: 'Male' }));
    fireEvent.change(dialog.getByLabelText(/Amount taken now/i), { target: { value: '2000' } });

    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    // D-105: the short form asks the date of birth and saves nothing without it.
    fireEvent.click(dialog.getByRole('button', { name: 'Save' }));
    expect(await dialog.findByText('Enter the date of birth.')).toBeInTheDocument();
    expect(fetchSpy.mock.calls.some(([u]) => String(u).endsWith('/api/students/enrol'))).toBe(false);
    fireEvent.change(dialog.getByLabelText(/Date of birth/), { target: { value: '2004-05-14' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      const post = fetchSpy.mock.calls.find(
        ([u, init]) => String(u).endsWith('/api/students/enrol') && init?.method === 'POST',
      );
      expect(post).toBeTruthy();
      expect(JSON.parse(String(post![1]?.body))).toEqual({
        category: 'learning_licence',
        name: 'Kiran Nair',
        whatsapp: '9847077777',
        gender: 'male',
        dob: '2004-05-14',
        licence_class: 'LMV',
        payment: { amount_paise: 200000, method: 'cash' },
      });
      const headers = new Headers(post![1]?.headers);
      expect(headers.get('Idempotency-Key')).toBeTruthy();
    });
    expect(
      // D-133: the whole fee is still owed, and the money taken now waits for approval (no receipt).
      await screen.findByText(/^Kiran Nair added \(PLK-\d+\)\. Balance ₹9,500\. ₹2,000 sent for approval\.$/),
    ).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  }, 30_000);

  async function addKiran() {
    renderAt('/b/pulikkal/my-students', 'instructor.a@test');
    fireEvent.click(await screen.findByRole('button', { name: 'Add student' }));
    const dialog = within(await screen.findByRole('dialog'));
    expect(dialog.queryByLabelText(/group/i)).not.toBeInTheDocument();
    fireEvent.change(dialog.getByLabelText(/^Name/i), { target: { value: 'Kiran Nair' } });
    fireEvent.change(dialog.getByLabelText(/WhatsApp number/i), { target: { value: '9847077778' } });
    fireEvent.click(dialog.getByRole('radio', { name: 'Male' }));
    fireEvent.change(dialog.getByLabelText(/Date of birth/), { target: { value: '2004-05-14' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Save' }));
  }

  it('puts the new student in the group of their gender and says so (D-113)', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date('2026-12-20T05:00:00Z'));
      await addKiran();
      expect(
        await screen.findByText('Kiran Nair is being added to Pulikkal Boys Dec 2026.'),
      ).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  }, 30_000);

  it('warns the instructor that the office will place a student when no group covers today (D-113)', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date('2027-03-10T05:00:00Z'));
      await addKiran();
      expect(
        await screen.findByText('No WhatsApp group covers today. The office will place Kiran Nair in a group.'),
      ).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  }, 30_000);

  it('Licence Only shows the note that the office looks after those students', async () => {
    renderAt('/b/pulikkal/my-students', 'instructor.a@test');
    fireEvent.click(await screen.findByRole('button', { name: 'Add student' }));
    const dialog = within(await screen.findByRole('dialog'));
    fireEvent.click(dialog.getByRole('radio', { name: 'Licence Only' }));
    expect(
      await dialog.findByText(/The office looks after Licence Only students\. This student will not be in your list/),
    ).toBeInTheDocument();
  });

  it('sets the stage of an own student, asks the licence number, and the student leaves the list (EP-STU-18)', async () => {
    renderAt('/b/pulikkal/my-students', 'instructor.a@test');
    fireEvent.click(
      await screen.findByRole('button', { name: /Rahul Menon — open class history/ }),
    );
    fireEvent.keyDown(await screen.findByRole('button', { name: 'More' }), { key: 'Enter' });
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Change step by hand' }));

    const dialog = within(await screen.findByRole('dialog', { name: 'Progress of Rahul Menon' }));
    fireEvent.change(dialog.getByLabelText(/^Stage/), { target: { value: 'licence_issued' } });
    expect(await dialog.findByText('Rahul Menon will leave your list.')).toBeInTheDocument();
    fireEvent.change(dialog.getByLabelText('Licence number'), { target: { value: 'KL10 2026 00099' } });

    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    fireEvent.click(dialog.getByRole('button', { name: 'Save step' }));

    await waitFor(() => {
      const post = fetchSpy.mock.calls.find(
        ([u, init]) => String(u).endsWith('/api/students/2/stage') && init?.method === 'POST',
      );
      expect(post).toBeTruthy();
      expect(JSON.parse(String(post![1]?.body))).toEqual({
        stage: 'licence_issued',
        licence_no: 'KL10 2026 00099',
        licence_issued_on: todayIST(),
      });
    });
    expect(await screen.findByText('Progress saved for Rahul Menon.')).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: /\+1 class for Rahul Menon/ })).not.toBeInTheDocument(),
    );
  }, 30_000);

  it('hides Add student, Take payment and Add extra classes once the owner switches them off (D-093)', async () => {
    await ownerPatchesArun({ collect_fees: false, add_extra_classes: false, add_students: [] });

    renderAt('/b/pulikkal/my-students', 'instructor.a@test');
    expect(
      await screen.findByRole('button', { name: /\+1 class for Rahul Menon/ }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add student' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Add extra classes for/ })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Rahul Menon — open class history/ }));
    const drawer = within(await screen.findByRole('dialog'));
    // The balance is always shown (D-073); the money buttons are not drawn.
    expect(await drawer.findByText(/^Balance ₹/)).toBeInTheDocument();
    expect(drawer.queryByRole('button', { name: 'Take payment' })).not.toBeInTheDocument();
    expect(drawer.queryByRole('button', { name: 'Add extra classes' })).not.toBeInTheDocument();
    // The licence step needs no switch (Rahul Menon has passed the learner's test).
    expect(drawer.getByRole('button', { name: 'Set driving test date' })).toBeInTheDocument();
    expect(drawer.getByRole('button', { name: '+1 class' })).toBeInTheDocument();
  }, 30_000);

  it('offers only the types whose switch is on', async () => {
    await ownerPatchesArun({ add_students: ['learning'] });

    renderAt('/b/pulikkal/my-students', 'instructor.a@test');
    fireEvent.click(await screen.findByRole('button', { name: 'Add student' }));
    const dialog = within(await screen.findByRole('dialog'));
    expect(dialog.getByRole('radio', { name: 'Learning' })).toBeChecked();
    expect(dialog.queryByRole('radio', { name: 'Learning + Licence' })).not.toBeInTheDocument();
    expect(dialog.queryByRole('radio', { name: 'Licence Only' })).not.toBeInTheDocument();
  }, 30_000);
});
