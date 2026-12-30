import { controls } from '@pulikkal/mock-api';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderAt, setupMockApp } from '../../../test-utils';

setupMockApp('seed');

describe('SCR-STUDENT-FORM (F08-S12, F08-S13, F20)', () => {
  it('starts on Learning + Licence, shows the standard fee and a discount, and sends no fee', async () => {
    const { router } = renderAt('/b/pulikkal/students?new=1', 'staff.a@test');

    // D-090: the three types, Learning + Licence first and chosen.
    const both = await screen.findByRole('radio', { name: 'Learning + Licence' });
    expect(both).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Learning' })).not.toBeChecked();
    expect(screen.getByRole('radio', { name: 'Licence Only' })).not.toBeChecked();

    // Learning: a class with a 0 Learning fee is not offered.
    fireEvent.click(screen.getByRole('radio', { name: 'Learning' }));
    const classSelect = await screen.findByLabelText(/Licence class/i);
    expect(classSelect.innerHTML).not.toContain('Renewal');

    // Back on Learning + Licence the standard fee of the chosen class is shown (D-095).
    fireEvent.click(screen.getByRole('radio', { name: 'Learning + Licence' }));
    fireEvent.change(await screen.findByLabelText(/Licence class/i), { target: { value: 'LMV' } });
    expect(await screen.findByTestId('standard-fee')).toHaveTextContent('₹9,500');
    expect(screen.getByTestId('fee-to-pay')).toHaveTextContent('₹9,500');

    // A discount needs a reason and lowers the fee to pay.
    fireEvent.change(screen.getByLabelText('Discount'), { target: { value: '500' } });
    expect(await screen.findByTestId('fee-to-pay')).toHaveTextContent('₹9,000');
    fireEvent.change(screen.getByLabelText(/^Name/i), { target: { value: 'Kiran Nair' } });
    fireEvent.change(screen.getByLabelText(/WhatsApp number/i), {
      target: { value: '9847055555' },
    });
    fireEvent.click(screen.getByRole('radio', { name: 'Male' }));
    fireEvent.change(screen.getByLabelText(/Date of birth/), { target: { value: '2004-05-14' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save student' }));
    expect(await screen.findByText('Give a reason of at least 5 characters.')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Reason for the discount/), {
      target: { value: 'Family discount' },
    });
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    fireEvent.click(screen.getByRole('button', { name: 'Save student' }));

    await waitFor(() => {
      expect(router.state.location.pathname).toMatch(/^\/b\/pulikkal\/students\/\d+$/);
    });
    const post = fetchSpy.mock.calls.find(
      ([u, init]) => String(u).endsWith('/api/students') && init?.method === 'POST',
    );
    const body = JSON.parse(String(post![1]?.body));
    expect(body).toMatchObject({
      category: 'learning_licence',
      licence_class: 'LMV',
      discount_paise: 50000,
      discount_reason: 'Family discount',
      dob: '2004-05-14',
    });
    expect(body).not.toHaveProperty('total_fee_paise');
    // The first render loads the route's modules; under a full parallel run 30 s was not enough.
  }, 60_000);

  it('validates a missing name and handles the DUPLICATE_PHONE confirm', async () => {
    const { router } = renderAt('/b/pulikkal/students?new=1', 'staff.a@test');
    await screen.findByRole('radio', { name: 'Learning + Licence' });
    fireEvent.click(screen.getByRole('button', { name: 'Save student' }));
    expect(
      await screen.findByText("Enter the student's name (2 to 80 characters)."),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/^Name/i), { target: { value: 'Kiran Nair' } });
    fireEvent.change(screen.getByLabelText(/WhatsApp number/i), {
      target: { value: '9847055555' },
    });
    fireEvent.click(screen.getByRole('radio', { name: 'Male' }));
    fireEvent.change(screen.getByLabelText(/Date of birth/), { target: { value: '2004-05-14' } });
    fireEvent.change(screen.getByLabelText(/Licence class/i), { target: { value: 'LMV' } });

    controls.set({
      failNext: { on: 'save', code: 'CONFIRM_REQUIRED', soft: ['DUPLICATE_PHONE'] },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save student' }));
    expect(await screen.findByText('Please confirm')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Continue anyway' }));
    await waitFor(() => {
      expect(router.state.location.pathname).toMatch(/^\/b\/pulikkal\/students\/\d+$/);
    });
  }, 30_000);

  async function saveNewStudent(enrolDate: string) {
    renderAt('/b/pulikkal/students?new=1', 'staff.a@test');
    fireEvent.change(await screen.findByLabelText(/Licence class/i), { target: { value: 'LMV' } });
    fireEvent.change(screen.getByLabelText(/^Name/i), { target: { value: 'Kiran Nair' } });
    fireEvent.change(screen.getByLabelText(/WhatsApp number/i), { target: { value: '9847055556' } });
    fireEvent.click(screen.getByRole('radio', { name: 'Male' }));
    fireEvent.change(screen.getByLabelText(/Date of birth/), { target: { value: '2004-05-14' } });
    fireEvent.change(screen.getByLabelText(/Enrolment date/), { target: { value: enrolDate } });
    fireEvent.click(screen.getByRole('button', { name: 'Save student' }));
  }

  it('says which group the new student went to, and asks nothing about a group (D-113)', async () => {
    expect(screen.queryByLabelText(/group/i)).not.toBeInTheDocument();
    await saveNewStudent('2026-12-14');
    expect(await screen.findByText('Kiran Nair is being added to Pulikkal Boys Dec 2026.')).toBeInTheDocument();
  });

  it('warns that a student whose date no batch period covers is in no group (D-113)', async () => {
    await saveNewStudent('2026-11-05');
    expect(
      await screen.findByText(
        'Kiran Nair is in no group: no batch period covers 2026-11-05. Create one in Groups.',
      ),
    ).toBeInTheDocument();
  });

  it('has no Instructor field for any type (D-136: no assigned instructor)', async () => {
    renderAt('/b/pulikkal/students?new=1', 'staff.a@test');
    await screen.findByRole('radio', { name: 'Learning + Licence' });
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.queryByLabelText('Instructor')).not.toBeInTheDocument();
    fireEvent.click(dialog.getByRole('radio', { name: 'Learning' }));
    expect(dialog.queryByLabelText('Instructor')).not.toBeInTheDocument();
  });

  it('fills fields in edit mode, requires fee reason, and shows FEE_BELOW_PAID error inside dialog', async () => {
    renderAt('/b/pulikkal/students?edit=2', 'staff.a@test');

    const nameInput = await screen.findByLabelText(/^Name/i);
    expect(nameInput).toHaveValue('Rahul Menon');

    // Change fee without a reason -> shows validation error
    const feeInput = screen.getByLabelText(/Total fee/i);
    fireEvent.change(feeInput, { target: { value: '12000' } });
    fireEvent.blur(feeInput);

    expect(await screen.findByLabelText(/Reason for changing the fee/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Give a reason of at least 5 characters.')).toBeInTheDocument();

    // Provide reason, trigger FEE_BELOW_PAID
    fireEvent.change(screen.getByLabelText(/Reason for changing the fee/i), {
      target: { value: 'Updated package fee' },
    });
    controls.set({ failNext: { on: 'save', code: 'FEE_BELOW_PAID' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(
      await screen.findByText(
        'The fee cannot be lower than the amount already paid. Record a refund first.',
      ),
    ).toBeInTheDocument();
  }, 30_000);

  it('has no Stage field, and shows the licence number and date only for a student whose licence is issued (D-091, D-116)', async () => {
    const first = renderAt('/b/pulikkal/students?edit=2', 'staff.a@test');
    await screen.findByLabelText(/^Name/i);
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.queryByLabelText('Stage')).not.toBeInTheDocument();
    expect(dialog.queryByLabelText('Licence number')).not.toBeInTheDocument();
    first.unmount();

    // A14 (Midhun Raj) is a past student: the licence can be corrected here.
    renderAt('/b/pulikkal/students?edit=14', 'staff.a@test');
    const past = within(await screen.findByRole('dialog'));
    expect(await past.findByLabelText('Licence number')).toBeInTheDocument();
    expect(past.getByLabelText('Licence issued on')).toBeInTheDocument();
    expect(past.queryByLabelText('Stage')).not.toBeInTheDocument();
  }, 30_000);

  // D-105, T-STU-31, T-STU-32: the date of birth is asked for when a student is added, not when one is
  // edited, and a date that is set cannot be emptied. A08 (Devika S) has none; A01 has one.
  it('asks the date of birth when a student is added and saves nothing without it', async () => {
    renderAt('/b/pulikkal/students?new=1', 'staff.a@test');
    await screen.findByRole('radio', { name: 'Learning + Licence' });
    fireEvent.change(screen.getByLabelText(/^Name/i), { target: { value: 'Kiran Nair' } });
    fireEvent.change(screen.getByLabelText(/WhatsApp number/i), {
      target: { value: '9847055555' },
    });
    fireEvent.click(screen.getByRole('radio', { name: 'Male' }));
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    fireEvent.click(screen.getByRole('button', { name: 'Save student' }));

    expect(await screen.findByText('Enter the date of birth.')).toBeInTheDocument();
    expect(
      fetchSpy.mock.calls.some(([u, init]) => String(u).endsWith('/api/students') && init?.method === 'POST'),
    ).toBe(false);
    expect(
      screen.getByText('Needed before the learner\'s test and the driving test'),
    ).toBeInTheDocument();
  }, 30_000);

  it('saves an old student who has no date of birth, and does not let a set date be emptied', async () => {
    const first = renderAt('/b/pulikkal/students?edit=8', 'staff.a@test');
    const nameInput = await screen.findByLabelText(/^Name/i);
    expect(nameInput).toHaveValue('Devika S');
    expect(screen.getByLabelText(/Date of birth/)).toHaveValue('');
    fireEvent.change(nameInput, { target: { value: 'Devika Suresh' } });
    // A08 has no gender either, and the form asks for one.
    fireEvent.click(screen.getByRole('radio', { name: 'Female' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Saved.')).toBeInTheDocument();
    first.unmount();

    renderAt('/b/pulikkal/students?edit=1', 'staff.a@test');
    expect(await screen.findByLabelText(/^Name/i)).toHaveValue('Aarav Nair');
    const dob = screen.getByLabelText(/Date of birth/);
    expect(dob).not.toHaveValue('');
    fireEvent.change(dob, { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Enter the date of birth.')).toBeInTheDocument();
  }, 30_000);

  it('puts APP_NO_REQUIRED under the application number, and typing the number in the same save is enough', async () => {
    // A11 (Nikhil Babu) has no application number (BR-STU-20).
    renderAt('/b/pulikkal/students?edit=11', 'staff.a@test');
    expect(await screen.findByLabelText(/^Name/i)).toHaveValue('Nikhil Babu');
    const dialog = within(screen.getByRole('dialog'));
    // The form has no Stage field (D-116); the server's refusal still lands under the number.
    fireEvent.change(dialog.getByLabelText(/^Name/i), { target: { value: 'Nikhil B' } });
    controls.set({ failNext: { on: 'save', code: 'APP_NO_REQUIRED' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Save changes' }));
    expect(
      await dialog.findByText(
        'Add the licence application number first. It is needed before the learner\'s test and the driving test.',
      ),
    ).toBeInTheDocument();

    fireEvent.change(dialog.getByLabelText(/Licence application number/), {
      target: { value: 'KL1020260009999' },
    });
    fireEvent.click(dialog.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Saved.')).toBeInTheDocument();
  }, 30_000);
});
