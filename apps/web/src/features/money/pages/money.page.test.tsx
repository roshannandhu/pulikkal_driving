import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderAt, setupMockApp } from '../../../test-utils';

describe('SCR-MONEY (F12-S06)', () => {
  setupMockApp('demo');

  it('shows tab from URL, Petrol columns only on Petrol tab, and API totals strip', async () => {
    renderAt('/b/pulikkal/money?tab=petrol&month=2026-12', 'staff.a@test');

    expect(await screen.findByRole('button', { name: 'Add petrol bill' })).toBeInTheDocument();
    expect(await screen.findByText('14.5 L')).toBeInTheDocument();
    expect(screen.getAllByText('KL10AB1234').length).toBeGreaterThan(0);
    expect(screen.getByText('12,200 km')).toBeInTheDocument();
    expect(screen.getByText('₹3,300')).toBeInTheDocument();

    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Expenses' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Expenses' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Add expense' })).toBeInTheDocument();
    });
    expect(screen.queryByText('14.5 L')).not.toBeInTheDocument();
  });

  it('cancels an entry with a reason and shows its amount struck through', async () => {
    renderAt('/b/pulikkal/money?tab=expenses&month=2026-12', 'staff.a@test');
    const cancelBtns = await screen.findAllByRole('button', { name: 'Cancel' });
    fireEvent.click(cancelBtns[0]);

    const dialog = await screen.findByRole('dialog');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel entry' }));
    expect(await screen.findByText('Give a reason of at least 5 characters.')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Reason/i), { target: { value: 'Entered twice' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel entry' }));
    await waitFor(() => expect(dialog).not.toBeInTheDocument());

    fireEvent.click(screen.getByLabelText('Show cancelled'));
    expect(await screen.findByText(/Cancelled: Entered twice/i)).toBeInTheDocument();
  });
});
