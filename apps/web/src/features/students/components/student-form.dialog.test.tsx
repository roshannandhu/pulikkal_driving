import { controls } from '@pulikkal/mock-api';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderAt, setupMockApp } from '../../../test-utils';

setupMockApp('seed');

describe('SCR-STUDENT-FORM (F08-S12, F08-S13)', () => {
  it('hides classes with 0 Learning fee, validates missing name, and handles DUPLICATE_PHONE confirm', async () => {
    const { router } = renderAt('/b/pulikkal/students?new=1', 'staff.a@test');
    const learningCard = await screen.findByRole('button', { name: /Learning/i });
    fireEvent.click(learningCard);

    // Licence class select should NOT include Renewal (fee_learning_paise = 0)
    const classSelect = await screen.findByLabelText(/Licence class/i);
    expect(classSelect.innerHTML).not.toContain('Renewal');

    // Submit empty form -> shows exact name validation message
    fireEvent.click(screen.getByRole('button', { name: 'Save student' }));
    expect(
      await screen.findByText("Enter the student's name (2 to 80 characters)."),
    ).toBeInTheDocument();

    // Fill valid student fields
    fireEvent.change(screen.getByLabelText(/^Name/i), { target: { value: 'Kiran Nair' } });
    fireEvent.change(screen.getByLabelText(/WhatsApp number/i), {
      target: { value: '9847055555' },
    });
    fireEvent.click(screen.getByRole('radio', { name: 'Male' }));

    // Trigger soft DUPLICATE_PHONE confirmation
    controls.set({
      failNext: { on: 'save', code: 'CONFIRM_REQUIRED', soft: ['DUPLICATE_PHONE'] },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Save student' }));
    expect(await screen.findByText('Please confirm')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Continue anyway' }));
    await waitFor(() => {
      expect(router.state.location.pathname).toMatch(/^\/b\/pulikkal\/students\/\d+$/);
    });
    // The first render loads the route's modules; under a full parallel run the default 15 s is
    // not enough.
  }, 30_000);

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
  });
});
