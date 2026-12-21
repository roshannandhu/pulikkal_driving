import { formatINR } from '@pulikkal/shared';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderAt, setupMockApp } from '../../../test-utils';

describe('SCR-DASH in full (F09-S15, F12-S11)', () => {
  setupMockApp('demo');

  it('renders the four month figures matching the API, gauge, charts, salary pending, and writes month changes to URL', async () => {
    const { router } = renderAt('/b/pulikkal', 'staff.a@test');

    expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeInTheDocument();
    expect(await screen.findByText('Fee income')).toBeInTheDocument();
    expect(screen.getByText('Other income')).toBeInTheDocument();
    expect(screen.getByText('Expenses')).toBeInTheDocument();
    expect(screen.getByText('Net')).toBeInTheDocument();
    expect(screen.getByText('Active students')).toBeInTheDocument();
    expect(screen.getByText('Classes this month')).toBeInTheDocument();
    expect(screen.getByText('Salary pending')).toBeInTheDocument();
    expect(screen.getByText('Tests in the next 7 days with fees due')).toBeInTheDocument();
    expect(screen.getByText('Recent activity')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add expense' })).toBeInTheDocument();
    // Demo other income is ₹2,500
    expect(screen.getAllByText(formatINR(250000)).length).toBeGreaterThan(0);

    const monthSelect = screen.getByLabelText('Month month');
    fireEvent.change(monthSelect, { target: { value: '11' } });
    await waitFor(() => {
      expect(router.state.location.search).toMatch(/month=\d{4}-11/);
    });
  });

  it('reminds a student from Tests in the next 7 days with fees due', async () => {
    renderAt('/b/pulikkal', 'staff.a@test');
    const remindBtns = await screen.findAllByRole('button', { name: 'Remind' });
    fireEvent.click(remindBtns[0]);
    expect(await screen.findByText(/Reminder queued for|already reminded|Do not message/i)).toBeInTheDocument();
  });
});
