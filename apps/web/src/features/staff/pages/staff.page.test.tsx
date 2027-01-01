import { controls } from '@pulikkal/mock-api';
import { fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderAt, setupMockApp } from '../../../test-utils';

describe('SCR-STAFF (F12-S09)', () => {
  // The sample rows are dated from the clock; these tests read December 2026, so the date is pinned.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-20T04:30:00Z') });
  });
  afterEach(() => {
    vi.useRealTimers();
  });
  setupMockApp('demo');

  it('shows API totals strip, pre-fills Salary amount with pending, clears for Advance, and confirms SALARY_EXCEEDS_PAYABLE', async () => {
    renderAt('/b/pulikkal/staff?month=2026-12', 'staff.a@test');

    expect(await screen.findByText('Arun')).toBeInTheDocument();
    // Arun pending: 18,000 - 5,000 = 13,000; Suresh 16,000; Ravi (D-109) 15,000 -> pending 44,000
    expect(screen.getByText('₹44,000')).toBeInTheDocument();
    expect(screen.getByText('₹49,000')).toBeInTheDocument();

    const payButtons = screen.getAllByRole('button', { name: 'Pay' });
    fireEvent.click(payButtons[0]);

    const dialog = await screen.findByRole('dialog');
    const inDialog = within(dialog);
    const amountInput = inDialog.getByLabelText(/Amount/i);
    // Pre-filled with Arun's pending amount (13,000)
    expect(amountInput).toHaveValue('13,000');

    // Switching to Advance clears the amount
    fireEvent.click(inDialog.getByRole('radio', { name: 'Advance' }));
    expect(amountInput).toHaveValue('');

    // Re-fill and trigger SALARY_EXCEEDS_PAYABLE confirm
    fireEvent.change(amountInput, { target: { value: '15000' } });
    controls.set({
      failNext: { on: 'save', code: 'CONFIRM_REQUIRED', soft: ['SALARY_EXCEEDS_PAYABLE'] },
    });
    fireEvent.click(inDialog.getByRole('button', { name: 'Save payment' }));

    expect(
      await screen.findByText(
        'This makes the amount paid for 2026-12 more than the payable amount. Save anyway?',
      ),
    ).toBeInTheDocument();
  });
});
