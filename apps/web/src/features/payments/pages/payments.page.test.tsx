import { controls } from '@pulikkal/mock-api';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderAt, setupMockApp } from '../../../test-utils';

describe('SCR-PAYMENTS (F09-S12)', () => {
  setupMockApp('seed');

  it('shows totals from API, cancels a row with reason showing struck-through amount, and writes filters to URL', async () => {
    const { router } = renderAt('/b/pulikkal/payments?from=2026-01-01&to=2026-12-31', 'staff.a@test');

    expect(await screen.findByRole('heading', { name: 'Payments' })).toBeInTheDocument();
    expect(await screen.findByText('Received')).toBeInTheDocument();
    expect(screen.getByText('Refunded')).toBeInTheDocument();
    expect(screen.getAllByText('Cancelled').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('Entries')).toBeInTheDocument();

    // Cancel a payment row
    const cancelBtns = await screen.findAllByRole('button', { name: 'Cancel' });
    fireEvent.click(cancelBtns[0]);
    expect(await screen.findByText(/Cancel receipt/i)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Reason/i), { target: { value: 'Entered wrong amount' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel payment' }));

    expect(await screen.findByText('Entered wrong amount')).toBeInTheDocument();
    const struck = document.querySelector('.line-through');
    expect(struck).toBeTruthy();

    // Search filter writes ?q= to URL
    const search = screen.getByPlaceholderText(/Search receipt/i);
    fireEvent.change(search, { target: { value: 'Rahul' } });
    await waitFor(() => {
      expect(router.state.location.search).toContain('q=Rahul');
    });
  });

  it('redirects instructor from /b/pulikkal/payments to /b/pulikkal/my-students', async () => {
    const { router } = renderAt('/b/pulikkal/payments', 'instructor.a@test');
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/b/pulikkal/my-students');
    });
  });

  it('hides Cash with instructors in seed and shows it with Collected by filter in demo (F14B-S06, D-073)', async () => {
    const seedView = renderAt('/b/pulikkal/payments?from=2026-01-01&to=2026-12-31', 'staff.a@test');
    expect(await screen.findByRole('heading', { name: 'Payments' })).toBeInTheDocument();
    expect(screen.queryByText('Cash with instructors')).not.toBeInTheDocument();
    seedView.unmount();

    controls.set({ data: 'demo', speed: 'instant', offline: false, failNext: null });
    const { router } = renderAt('/b/pulikkal/payments?from=2026-01-01&to=2026-12-31', 'staff.a@test');
    expect(await screen.findByText('Cash with instructors')).toBeInTheDocument();
    expect(screen.getByText('1 receipt')).toBeInTheDocument();

    const collectedBy = await screen.findByLabelText('Collected by');
    fireEvent.change(collectedBy, { target: { value: '1' } });
    await waitFor(() => {
      expect(router.state.location.search).toContain('collected_by_staff_id=1');
    });
  });
});
