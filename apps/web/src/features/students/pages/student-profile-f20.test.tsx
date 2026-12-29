import { todayIST } from '@pulikkal/shared';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderAt, setupMockApp } from '../../../test-utils';

// F20: types, discount, licence number and the Past marker on the profile (D-090, D-091, D-095).
// A13 is a Learning student with a discount of ₹500 ("Family discount"); A14 is a past student with a
// licence; A01 is a current Learning + Licence student.

setupMockApp('seed');

async function chooseMore(name: string) {
  const main = document.getElementById('main-content')!;
  fireEvent.keyDown(within(main).getByRole('button', { name: 'More' }), { key: 'Enter' });
  fireEvent.click(await screen.findByRole('menuitem', { name }));
}

describe('SCR-STUDENT-PROFILE (F20)', () => {
  it('shows the type, no stage and a Group card with "No group" for a Learning student, with the discount lines', async () => {
    renderAt('/b/pulikkal/students/13', 'staff.a@test');
    expect(await screen.findByRole('heading', { level: 1 })).toBeInTheDocument();

    // A Learning student has classes but no licence stage (D-090). Every type is placed in a group
    // (D-113), so the Group card is drawn for this student too (D-129).
    expect(screen.queryByTestId('card-licence')).not.toBeInTheDocument();
    expect(screen.getByTestId('card-classes')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Group' })).toBeInTheDocument();
    expect(screen.getByText('No group')).toBeInTheDocument();
    expect(screen.getAllByText('Learning').length).toBeGreaterThan(0);

    expect(screen.getByText(/Standard fee/)).toBeInTheDocument();
    expect(screen.getByText(/Family discount/)).toBeInTheDocument();
  });

  it('marks a past student and shows the licence number and date', async () => {
    renderAt('/b/pulikkal/students/14', 'staff.a@test');
    expect(await screen.findByText('Past')).toBeInTheDocument();
    expect(screen.getAllByText('KL1020260001234').length).toBeGreaterThan(0);
  });

  it('gives a discount: it needs a reason, lowers the fee to pay, and goes to EP-STU-17', async () => {
    renderAt('/b/pulikkal/students/1', 'staff.a@test');
    expect(await screen.findByRole('heading', { level: 1 })).toBeInTheDocument();
    await chooseMore('Give discount');

    const dialog = within(await screen.findByRole('dialog'));
    fireEvent.change(dialog.getByLabelText('Discount'), { target: { value: '300' } });
    expect(await dialog.findByTestId('fee-to-pay')).toHaveTextContent('₹9,700');
    fireEvent.click(dialog.getByRole('button', { name: 'Save discount' }));
    expect(await dialog.findByText('Give a reason of at least 5 characters.')).toBeInTheDocument();

    fireEvent.change(dialog.getByLabelText(/Reason for the discount/), {
      target: { value: 'Referred by a student' },
    });
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    fireEvent.click(dialog.getByRole('button', { name: 'Save discount' }));

    await waitFor(() => {
      const post = fetchSpy.mock.calls.find(
        ([u, init]) => String(u).endsWith('/api/students/1/discount') && init?.method === 'POST',
      );
      expect(post).toBeTruthy();
      expect(JSON.parse(String(post![1]?.body))).toEqual({
        discount_paise: 30000,
        reason: 'Referred by a student',
      });
      expect(new Headers(post![1]?.headers).get('Idempotency-Key')).toBeTruthy();
    });
    expect(await screen.findByText(/Discount saved\. Fee to pay ₹9,700/)).toBeInTheDocument();
    expect(await screen.findByText(/Referred by a student/)).toBeInTheDocument();
  }, 30_000);

  it('removes a discount with 0 and needs no reason', async () => {
    renderAt('/b/pulikkal/students/13', 'staff.a@test');
    expect(await screen.findByRole('heading', { level: 1 })).toBeInTheDocument();
    await chooseMore('Give discount');
    const dialog = within(await screen.findByRole('dialog'));
    fireEvent.change(dialog.getByLabelText('Discount'), { target: { value: '0' } });
    expect(dialog.queryByLabelText(/Reason for the discount/)).not.toBeInTheDocument();
    fireEvent.click(dialog.getByRole('button', { name: 'Save discount' }));
    expect(await screen.findByText('Discount removed.')).toBeInTheDocument();
  }, 30_000);

  it('asks the licence number and date when the step is changed by hand to Licence issued, and the student becomes past', async () => {
    renderAt('/b/pulikkal/students/1', 'staff.a@test');
    expect(await screen.findByRole('heading', { level: 1 })).toBeInTheDocument();
    // D-116: the pick-any-stage select is under More, not on the Overview tab.
    expect(screen.queryByLabelText('Change stage')).not.toBeInTheDocument();
    await chooseMore('Change step by hand');
    const byHand = within(await screen.findByRole('dialog', { name: 'Change step by hand' }));
    fireEvent.change(byHand.getByLabelText('Stage'), { target: { value: 'licence_issued' } });
    fireEvent.click(byHand.getByRole('button', { name: 'Save step' }));

    const dialog = within(await screen.findByRole('dialog', { name: 'Licence issued' }));
    fireEvent.change(dialog.getByLabelText('Licence number'), { target: { value: 'KL10 2026 00500' } });
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    fireEvent.click(dialog.getByRole('button', { name: 'Save step' }));

    await waitFor(() => {
      const call = fetchSpy.mock.calls.find(
        ([u, init]) => String(u).endsWith('/api/students/1') && init?.method === 'PATCH',
      );
      expect(call).toBeTruthy();
      expect(JSON.parse(String(call![1]?.body))).toEqual({
        stage: 'licence_issued',
        licence_no: 'KL10 2026 00500',
        licence_issued_on: todayIST(),
      });
    });
    expect(await screen.findByText('Licence issued saved for Aarav Nair.')).toBeInTheDocument();
    // Staff can take it back (D-116).
    expect(screen.getByRole('button', { name: 'Undo' })).toBeInTheDocument();
    expect(await screen.findByText('Past')).toBeInTheDocument();
  }, 30_000);

  it('Learning students list no learner-test or test-date items in the More menu', async () => {
    renderAt('/b/pulikkal/students/13', 'staff.a@test');
    expect(await screen.findByRole('heading', { level: 1 })).toBeInTheDocument();
    const main = document.getElementById('main-content')!;
    fireEvent.keyDown(within(main).getByRole('button', { name: 'More' }), { key: 'Enter' });
    expect(await screen.findByRole('menuitem', { name: 'Archive' })).toBeInTheDocument();
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      'Edit details',
      'Give discount',
      'Refund',
      'Do not message',
      'Archive',
      'Delete student',
    ]);
  });
});
