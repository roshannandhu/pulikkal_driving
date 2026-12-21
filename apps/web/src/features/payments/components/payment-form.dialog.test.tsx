import { addDays, todayIST } from '@pulikkal/shared';
import { controls } from '@pulikkal/mock-api';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderAt, setupMockApp } from '../../../test-utils';
// Load the route and the lazy dialog at file load, so a test's wait does not pay for them.
import '../../students/pages/students.page';
import './payment-form.dialog';

describe('SCR-PAYMENT-FORM (F09-S10, F09-S11)', () => {
  setupMockApp('seed');

  it('fills Full balance, checks backdate note, and handles AMOUNT_EXCEEDS_BALANCE', async () => {
    renderAt('/b/pulikkal/students?pay=2', 'staff.a@test');

    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(await screen.findByText('Rahul Menon')).toBeInTheDocument();

    // Full balance chip fills ₹5,000
    fireEvent.click(screen.getByRole('button', { name: 'Full balance' }));
    expect(screen.getByText(/Balance after this payment: ₹0/i)).toBeInTheDocument();

    // Backdate 5 days without note -> validation error
    fireEvent.change(screen.getByLabelText(/^Date/i), {
      target: { value: addDays(todayIST(), -5) },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save payment' }));
    expect(
      await screen.findByText('Add a note explaining why the date is more than 3 days back.'),
    ).toBeInTheDocument();

    // Restore today, trigger server AMOUNT_EXCEEDS_BALANCE
    fireEvent.change(screen.getByLabelText(/^Date/i), { target: { value: todayIST() } });
    controls.set({ failNext: { on: 'save', code: 'AMOUNT_EXCEEDS_BALANCE' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save payment' }));
    expect(await screen.findByText(/more than the balance of ₹5,000/i)).toBeInTheDocument();
  });

  it('sends one request on double click, shows the saved view, and rotates the key on Record another', async () => {
    renderAt('/b/pulikkal/students?pay=2', 'staff.a@test');
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(await screen.findByText('Rahul Menon')).toBeInTheDocument();

    // Enter ₹1,000 and double-click Save payment -> only 1 POST sent
    const amountInput = screen.getByLabelText(/Amount/i);
    fireEvent.change(amountInput, { target: { value: '1000' } });
    fireEvent.blur(amountInput);

    // The slow speed keeps the first request pending while the second click happens.
    controls.set({ speed: 'slow' });
    const saveBtn = screen.getByRole('button', { name: 'Save payment' });
    fireEvent.click(saveBtn);
    fireEvent.click(saveBtn);

    controls.set({ speed: 'instant' });
    expect(await screen.findByText('Payment saved')).toBeInTheDocument();
    expect(screen.getByText(/PLK-R-\d{6}/)).toBeInTheDocument();

    const firstCalls = fetchSpy.mock.calls.filter(
      ([u, init]) => String(u).includes('/api/students/2/payments') && init?.method === 'POST',
    );
    expect(firstCalls).toHaveLength(1);
    const key1 = new Headers(firstCalls[0][1]?.headers).get('Idempotency-Key');

    // Record another rotates Idempotency-Key
    fireEvent.click(screen.getByRole('button', { name: 'Record another' }));
    const amountInput2 = await screen.findByLabelText(/Amount/i);
    fireEvent.change(amountInput2, { target: { value: '1000' } });
    fireEvent.blur(amountInput2);
    fireEvent.click(screen.getByRole('button', { name: 'Save payment' }));

    await waitFor(() => {
      const allCalls = fetchSpy.mock.calls.filter(
        ([u, init]) => String(u).includes('/api/students/2/payments') && init?.method === 'POST',
      );
      expect(allCalls).toHaveLength(2);
      const key2 = new Headers(allCalls[1][1]?.headers).get('Idempotency-Key');
      expect(key2).toBeTruthy();
      expect(key2).not.toBe(key1);
    });

    fetchSpy.mockRestore();
  });

  it('shows archived message and no payment form for archived student A09', async () => {
    renderAt('/b/pulikkal/students?pay=9', 'staff.a@test');
    expect(
      await screen.findByText('This student is archived. Restore the student first.'),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText(/Amount/i)).not.toBeInTheDocument();
  });

  it('hides UPI QR when UPI is chosen in seed where no QR is set (F14B-S04, D-073)', async () => {
    renderAt('/b/pulikkal/students?pay=2', 'staff.a@test');
    await screen.findByText('Rahul Menon');
    fireEvent.click(screen.getByRole('radio', { name: 'UPI' }));
    await waitFor(() => {
      expect(screen.queryByText('Scan to pay')).not.toBeInTheDocument();
    });
  });

  it('shows UPI QR only on UPI when a QR is set in demo (F14B-S04, D-073)', async () => {
    controls.set({ data: 'demo', speed: 'instant', offline: false, failNext: null });
    renderAt('/b/pulikkal/students?pay=2', 'staff.a@test');
    await screen.findByText('Rahul Menon');
    expect(screen.queryByText('Scan to pay')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: 'UPI' }));
    expect(await screen.findByText('Scan to pay')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: 'Cash' }));
    await waitFor(() => {
      expect(screen.queryByText('Scan to pay')).not.toBeInTheDocument();
    });
  });
});
