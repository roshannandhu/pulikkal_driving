import { addDays, formatDate, formatINR, todayIST } from '@pulikkal/shared';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { api } from '../../../lib/api';
import { renderAt, setupMockApp } from '../../../test-utils';

describe('SCR-DASH in full (F09-S15, F12-S11)', () => {
  setupMockApp('demo');

  it('renders the four month figures matching the API, gauge, charts, salary pending, and writes month changes to URL', async () => {
    const spy = vi.spyOn(api, 'epDash01').mockResolvedValue({
      month: {
        fee_income_paise: 4200000,
        other_income_paise: 250000,
        expenses_paise: 4950000,
        net_paise: -500000,
        previous: {
          fee_income_paise: 3000000,
          other_income_paise: 200000,
          expenses_paise: 2500000,
          net_paise: 700000,
        },
      },
      now: {
        students_active: 12,
        students_learning_licence: 9,
        students_licence_only: 3,
        students_learning: 0,
        outstanding_paise: 5400000,
        collection_ratio: 0.6,
        classes_this_month: 28,
        salary_pending_paise: 2900000,
      },
      trend: [],
      expense_breakdown: [],
      tests: { learners: [], driving: [] },
      activity: [],
    });

    try {
      const { router, queryClient } = renderAt('/b/pulikkal', 'staff.a@test');

      expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeInTheDocument();
      expect(await screen.findByText('Fee income')).toBeInTheDocument();
      expect(screen.getByText('Other income')).toBeInTheDocument();
      expect(screen.getByText('Expenses')).toBeInTheDocument();
      expect(screen.getByText('Net')).toBeInTheDocument();
      expect(screen.getByText('Current students')).toBeInTheDocument();
      expect(screen.getByText('Classes this month')).toBeInTheDocument();
      expect(screen.getByText('Salary pending')).toBeInTheDocument();
      // D-107: the two test lists, each with its empty text.
      expect(screen.getByText("Learner's tests")).toBeInTheDocument();
      expect(screen.getByText('Driving tests')).toBeInTheDocument();
      expect(screen.getByText("No learner's tests in the next 7 days.")).toBeInTheDocument();
      expect(screen.getByText('No driving tests in the next 7 days.')).toBeInTheDocument();
      expect(screen.queryByText('Tests in the next 7 days with fees due')).not.toBeInTheDocument();
      expect(screen.getByText('Recent activity')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Add expense' })).toBeInTheDocument();

      // Exact figures match API response (including negative Net in red)
      expect(await screen.findByText(formatINR(4200000), {}, { timeout: 2500 })).toBeInTheDocument();
      expect(await screen.findByText(formatINR(250000), {}, { timeout: 2500 })).toBeInTheDocument();
      expect(await screen.findByText(formatINR(4950000), {}, { timeout: 2500 })).toBeInTheDocument();
      const netValueEl = await screen.findByText(formatINR(-500000), {}, { timeout: 2500 });
      expect(netValueEl).toBeInTheDocument();
      expect(netValueEl.closest('.ring-red-border')).not.toBeNull();

      // Background refetch for the same month does not remount the Gauge (no replay)
      const gaugeBefore = document.querySelector('[role="meter"]');
      expect(gaugeBefore).not.toBeNull();
      const callsBefore = spy.mock.calls.length;
      await queryClient.refetchQueries({ queryKey: ['b', 'pulikkal', 'dashboard'] });
      await waitFor(() => expect(spy.mock.calls.length).toBeGreaterThan(callsBefore));
      const gaugeAfter = document.querySelector('[role="meter"]');
      expect(gaugeAfter).toBe(gaugeBefore);

      const monthSelect = screen.getByLabelText('Month month');
      fireEvent.change(monthSelect, { target: { value: '11' } });
      await waitFor(() => {
        expect(router.state.location.search).toMatch(/month=\d{4}-11/);
      });
    } finally {
      spy.mockRestore();
    }
  });

  it('reminds a student from a row of Driving tests with a balance', async () => {
    renderAt('/b/pulikkal', 'staff.a@test');
    const remindBtns = await screen.findAllByRole('button', { name: 'Remind' });
    fireEvent.click(remindBtns[0]);
    expect(
      await screen.findByText(/Reminder queued for|already reminded|Do not message/i),
    ).toBeInTheDocument();
  });
});

// T-DSH-16 (BR-DSH-08, D-107). The seed: learner's tests of A12 Roshan Kumar (today + 1) and A07 Vishnu
// Raj (today + 5); driving tests of A05 Karthik Pillai (today + 1, balance ₹3,500), A03 Ananya Krishnan
// (today + 3, no balance), A10 Fathima Beevi (today + 3) and A04 Meera Varma (today + 7).
describe('SCR-DASH: the two test lists (F22, T-DSH-16)', () => {
  setupMockApp('seed');

  it('lists every student with a test under Today, Tomorrow and Next 7 days', async () => {
    renderAt('/b/pulikkal', 'staff.a@test');
    const day = (n: number) => formatDate(addDays(todayIST(), n)).slice(0, -5);

    expect(await screen.findByRole('heading', { name: "Learner's tests" })).toBeInTheDocument();
    const tomorrow = within(screen.getByRole('region', { name: "Learner's tests: Tomorrow" }));
    expect(tomorrow.getByText('Roshan Kumar')).toBeInTheDocument();
    expect(tomorrow.getByText('1')).toBeInTheDocument();
    const next = within(screen.getByRole('region', { name: "Learner's tests: Next 7 days" }));
    expect(next.getByText('Vishnu Raj')).toBeInTheDocument();
    expect(next.getByText(`PLK-00007 · ${day(5)}`)).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: "Learner's tests: Today" })).not.toBeInTheDocument();
    // "Learner's tests" has no amount and no button.
    expect(tomorrow.queryByRole('button')).not.toBeInTheDocument();
    expect(next.queryByText(/₹/)).not.toBeInTheDocument();

    const drivingTomorrow = within(screen.getByRole('region', { name: 'Driving tests: Tomorrow' }));
    const a05 = within(drivingTomorrow.getByText('Karthik Pillai').closest('li')!);
    expect(a05.getByText(formatINR(350000))).toBeInTheDocument();
    expect(a05.getByRole('button', { name: 'Remind' })).toBeInTheDocument();

    const drivingNext = within(screen.getByRole('region', { name: 'Driving tests: Next 7 days' }));
    const names = drivingNext.getAllByRole('link').map((a) => a.textContent);
    expect(names).toEqual(['Ananya Krishnan', 'Fathima Beevi', 'Meera Varma']);
    expect(drivingNext.getByText('3')).toBeInTheDocument();
    // A03 has no balance: no amount and no "Remind".
    const a03 = within(drivingNext.getByText('Ananya Krishnan').closest('li')!);
    expect(a03.queryByText(/₹/)).not.toBeInTheDocument();
    expect(a03.queryByRole('button')).not.toBeInTheDocument();
    expect(a03.getByRole('link')).toHaveAttribute('href', '/b/pulikkal/students/3');

    fireEvent.click(a05.getByRole('button', { name: 'Remind' }));
    expect(await screen.findByText('Reminder queued for Karthik Pillai.')).toBeInTheDocument();
  }, 30_000);
});
