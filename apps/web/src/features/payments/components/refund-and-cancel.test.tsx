import { controls } from '@pulikkal/mock-api';
import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderAt, setupMockApp } from '../../../test-utils';

describe('Refund and Cancel payment dialogs (F09-S11)', () => {
  setupMockApp('seed');

  it('refuses refund without a reason on profile', async () => {
    renderAt('/b/pulikkal/students/2?tab=payments', 'staff.a@test');
    // D-116: Refund is under More.
    await screen.findByRole('heading', { level: 1 });
    const main = document.getElementById('main-content')!;
    fireEvent.keyDown(within(main).getByRole('button', { name: 'More' }), { key: 'Enter' });
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Refund' }));

    expect(
      await screen.findByText(
        (_content, element) =>
          element?.tagName === 'P' &&
          (element.textContent?.replace(/\s+/g, ' ').includes('Paid so far ₹5,000') ?? false),
      ),
    ).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Amount/i), { target: { value: '1000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save refund' }));
    expect(await screen.findByText('Give a reason of at least 5 characters.')).toBeInTheDocument();
  });

  it('shows ALREADY_VOIDED error inside cancel dialog', async () => {
    renderAt('/b/pulikkal/students/2?tab=payments', 'staff.a@test');
    const cancelBtns = await screen.findAllByRole('button', { name: 'Cancel' });
    fireEvent.click(cancelBtns[0]);

    expect(await screen.findByText(/Cancel receipt/i)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Reason/i), { target: { value: 'Duplicate entry' } });
    controls.set({ failNext: { on: 'save', code: 'ALREADY_VOIDED' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel payment' }));
    expect(await screen.findByText('This entry is already cancelled.')).toBeInTheDocument();
  });
});
