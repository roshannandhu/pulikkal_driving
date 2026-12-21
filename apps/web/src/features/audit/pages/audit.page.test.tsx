import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { api } from '../../../lib/api';
import { renderAt, setupMockApp } from '../../../test-utils';

describe('SCR-AUDIT (F13-S03)', () => {
  setupMockApp('demo');

  it('expands a row to show old and new values, writes filters to URL, and redirects staff away', async () => {
    const spy = vi.spyOn(api, 'epAud01').mockResolvedValue({
      items: [
        {
          id: 101,
          at: '2026-12-20T06:00:00Z',
          actor_name: 'Priya',
          actor_role: 'staff',
          action: 'student.fee_change',
          entity: 'students',
          entity_id: 2,
          student: { id: 2, name: 'Rahul Menon', code: 'PLK-00002', whatsapp: '9847000002' },
          summary: 'Changed fee for Rahul Menon',
          before: { total_fee_paise: 1000000 },
          after: { total_fee_paise: 1200000 },
          client: 'web',
        },
      ],
      next_cursor: null,
    });

    try {
      const { router } = renderAt('/b/pulikkal/audit', 'owner@test');
      const summaryBtn = await screen.findByRole('button', { name: /Changed fee for Rahul Menon/i });
      fireEvent.click(summaryBtn);

      expect(await screen.findByText('total_fee_paise')).toBeInTheDocument();
      expect(screen.getByText('1000000')).toBeInTheDocument();
      expect(screen.getByText('1200000')).toBeInTheDocument();

      fireEvent.change(screen.getByLabelText('Action'), { target: { value: 'student.fee_change' } });
      await waitFor(() => {
        expect(router.state.location.search).toContain('action=student.fee_change');
      });
    } finally {
      spy.mockRestore();
    }
  });

  it('redirects staff typing /b/pulikkal/audit to /b/pulikkal', async () => {
    const { router } = renderAt('/b/pulikkal/audit', 'staff.a@test');
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/b/pulikkal');
    });
  });
});
