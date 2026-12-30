import { controls } from '@pulikkal/mock-api';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderAt, setupMockApp } from '../../../test-utils';

describe('SCR-TXN-FORM (F12-S07)', () => {
  setupMockApp('demo');

  it('omits Salary category, shows petrol fields only for Petrol, and normalizes vehicle number', async () => {
    renderAt('/b/pulikkal/money?tab=expenses&new=1', 'staff.a@test');
    const dialog = await screen.findByRole('dialog');
    const inDialog = within(dialog);

    const catSelect = await inDialog.findByLabelText(/Category/i);
    await waitFor(() => expect(inDialog.getByRole('option', { name: 'Petrol' })).toBeInTheDocument());
    expect(inDialog.queryByRole('option', { name: 'Salary' })).not.toBeInTheDocument();
    expect(inDialog.queryByLabelText(/Vehicle number/i)).not.toBeInTheDocument();

    fireEvent.change(catSelect, { target: { value: '2' } });
    const vehicleInput = await inDialog.findByLabelText(/Vehicle number/i);
    fireEvent.change(vehicleInput, { target: { value: 'kl 10 ab 1234' } });
    expect(vehicleInput).toHaveValue('KL10AB1234');
    // The latest reading of this vehicle is now the end km of the seed's vehicle log entry L04.
    expect(await inDialog.findByText(/Last reading: 45,160 km/i)).toBeInTheDocument();

    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    fireEvent.change(inDialog.getByLabelText(/Amount/i), { target: { value: '1200' } });
    fireEvent.change(inDialog.getByLabelText(/Litres/i), { target: { value: '11.5' } });
    fireEvent.change(inDialog.getByLabelText(/Odometer/i), { target: { value: '45260' } });
    fireEvent.click(inDialog.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      const posts = fetchSpy.mock.calls.filter(
        ([u, init]) => String(u) === '/api/transactions' && init?.method === 'POST',
      );
      expect(posts).toHaveLength(1);
      expect(JSON.parse(String(posts[0]![1]?.body)).vehicle_no).toBe('KL10AB1234');
    });
    fetchSpy.mockRestore();
  });

  it('lets the phone offer its own chooser for the bill (D-141)', async () => {
    renderAt('/b/pulikkal/money?tab=expenses&new=1', 'staff.a@test');
    const dialog = await screen.findByRole('dialog');
    const input = dialog.querySelector('input[type="file"]');
    expect(input).toHaveAttribute('accept', 'image/*,application/pdf');
    expect(input).not.toHaveAttribute('capture');
  });

  it('opens confirm dialog on ODOMETER_LOWER', async () => {
    renderAt('/b/pulikkal/money?tab=petrol&new=1', 'staff.a@test');
    const dialog = await screen.findByRole('dialog');
    const inDialog = within(dialog);

    fireEvent.change(await inDialog.findByLabelText(/Vehicle number/i), {
      target: { value: 'KL10AB1234' },
    });
    fireEvent.change(inDialog.getByLabelText(/Amount/i), { target: { value: '1000' } });
    fireEvent.change(inDialog.getByLabelText(/Litres/i), { target: { value: '10' } });
    fireEvent.change(inDialog.getByLabelText(/Odometer/i), { target: { value: '12000' } });

    controls.set({
      failNext: { on: 'save', code: 'CONFIRM_REQUIRED', soft: ['ODOMETER_LOWER'] },
    });
    fireEvent.click(inDialog.getByRole('button', { name: 'Save' }));

    expect(
      await screen.findByText(
        'The odometer reading is lower than the last one for this vehicle. Save anyway?',
      ),
    ).toBeInTheDocument();
  });
});
