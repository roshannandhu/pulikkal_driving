import { formatINR } from '@pulikkal/shared';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { api } from '../../../lib/api';
import { renderAt, setupMockApp } from '../../../test-utils';

describe('SCR-ADMIN-OVERVIEW (F13-S04)', () => {
  setupMockApp('demo');

  it('shows combined figures from EP-ADM-07, sends no X-Branch, shows RECONCILE_MISMATCH banner, and clears cache on Open branch', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const overviewSpy = vi.spyOn(api, 'epAdm07').mockResolvedValue({
      month: '2026-12',
      branches: [
        {
          branch: { id: 1, slug: 'pulikkal', name: 'Pulikkal Main', code_prefix: 'PLK' },
          month: {
            fee_income_paise: 1000000,
            other_income_paise: 100000,
            expenses_paise: 500000,
            net_paise: 600000,
            previous: {
              fee_income_paise: 900000,
              other_income_paise: 0,
              expenses_paise: 400000,
              net_paise: 500000,
            },
          },
          now: {
            students_active: 10,
            students_learning_licence: 8,
            students_licence_only: 2,
            students_learning: 0,
            outstanding_paise: 300000,
            collection_ratio: 0.7,
            classes_this_month: 20,
            salary_pending_paise: 100000,
          },
          alerts: [
            {
              code: 'RECONCILE_MISMATCH',
              level: 'danger',
              count: 1,
              message: 'Totals mismatch found.',
              link: '/b/pulikkal/audit',
            },
          ],
        },
        {
          branch: { id: 2, slug: 'branch2', name: 'Branch 2', code_prefix: 'PM2' },
          month: {
            fee_income_paise: 2000000,
            other_income_paise: 200000,
            expenses_paise: 1000000,
            net_paise: 1200000,
            previous: {
              fee_income_paise: 1500000,
              other_income_paise: 100000,
              expenses_paise: 800000,
              net_paise: 800000,
            },
          },
          now: {
            students_active: 15,
            students_learning_licence: 10,
            students_licence_only: 5,
            students_learning: 0,
            outstanding_paise: 500000,
            collection_ratio: 0.5,
            classes_this_month: 35,
            salary_pending_paise: 200000,
          },
          alerts: [],
        },
      ],
      combined: {
        // Deliberately distinct from sum of branches so test proves UI reads combined directly.
        month: {
          fee_income_paise: 9999000,
          other_income_paise: 8888000,
          expenses_paise: 7777000,
          net_paise: 1111000,
          previous: {
            fee_income_paise: 0,
            other_income_paise: 0,
            expenses_paise: 0,
            net_paise: 0,
          },
        },
        now: {
          students_active: 25,
          students_learning_licence: 18,
          students_licence_only: 7,
          students_learning: 0,
          outstanding_paise: 800000,
          collection_ratio: 0.6,
          classes_this_month: 55,
          salary_pending_paise: 300000,
        },
      },
      senders: [],
      voids: { count: 2, amount_paise: 450000 },
    });

    try {
      const { router, queryClient } = renderAt('/admin', 'owner@test');
      const clearSpy = vi.spyOn(queryClient, 'clear');

      expect(await screen.findByRole('heading', { name: 'Overview' })).toBeInTheDocument();
      expect(await screen.findByText(formatINR(9999000), {}, { timeout: 2500 })).toBeInTheDocument();
      expect(await screen.findByText(formatINR(8888000), {}, { timeout: 2500 })).toBeInTheDocument();
      expect(await screen.findByText(formatINR(7777000), {}, { timeout: 2500 })).toBeInTheDocument();
      expect(await screen.findByText(formatINR(1111000), {}, { timeout: 2500 })).toBeInTheDocument();

      expect(
        screen.getByText(
          "The nightly check found a difference in this branch's totals. Open the activity log.",
        ),
      ).toBeInTheDocument();

      const overviewCalls = fetchSpy.mock.calls.filter(([u]) =>
        String(u).includes('/api/admin/overview'),
      );
      for (const [, init] of overviewCalls) {
        expect(new Headers(init?.headers).get('X-Branch')).toBeNull();
      }

      const openButtons = screen.getAllByRole('button', { name: 'Open branch' });
      fireEvent.click(openButtons[1]);

      await waitFor(() => {
        expect(clearSpy).toHaveBeenCalledTimes(1);
        expect(router.state.location.pathname).toBe('/b/branch2');
      });
    } finally {
      overviewSpy.mockRestore();
      fetchSpy.mockRestore();
    }
  });
});
