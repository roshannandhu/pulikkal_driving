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

  it('Licence Only has no instructor', async () => {
    renderAt('/b/pulikkal/students?new=1', 'staff.a@test');
    await screen.findByRole('radio', { name: 'Learning + Licence' });
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.getByLabelText('Instructor')).toBeInTheDocument();
    fireEvent.click(dialog.getByRole('radio', { name: 'Licence Only' }));
    await waitFor(() => expect(dialog.queryByLabelText('Instructor')).not.toBeInTheDocument());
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

  it('asks the licence number and date when the stage is Licence issued (D-091)', async () => {
    renderAt('/b/pulikkal/students?edit=2', 'staff.a@test');
    await screen.findByLabelText(/^Name/i);
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.queryByLabelText('Licence number')).not.toBeInTheDocument();

    fireEvent.change(dialog.getByLabelText('Stage'), { target: { value: 'licence_issued' } });
    expect(await dialog.findByLabelText('Licence number')).toBeInTheDocument();
    expect(dialog.getByLabelText('Licence issued on')).toBeInTheDocument();
  }, 30_000);
});
