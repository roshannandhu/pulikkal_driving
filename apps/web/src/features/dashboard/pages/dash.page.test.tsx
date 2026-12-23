import { formatINR } from '@pulikkal/shared';
import { fireEvent, screen, waitFor } from '@testing-library/react';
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
      expect(screen.getByText('Tests in the next 7 days with fees due')).toBeInTheDocument();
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

  it('reminds a student from Tests in the next 7 days with fees due', async () => {
    renderAt('/b/pulikkal', 'staff.a@test');
    const remindBtns = await screen.findAllByRole('button', { name: 'Remind' });
    fireEvent.click(remindBtns[0]);
    expect(
      await screen.findByText(/Reminder queued for|already reminded|Do not message/i),
    ).toBeInTheDocument();
  });
});
