import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { api } from '../../../lib/api';
import { renderAt, setupMockApp } from '../../../test-utils';

describe('SCR-ADMIN-AUDIT (F13-S03)', () => {
  setupMockApp('demo');

  it('expands a central audit row to show old and new values and updates URL on filter change', async () => {
    const spy = vi.spyOn(api, 'epAdm08').mockResolvedValue({
      items: [
        {
          id: 1,
          at: '2026-12-20T05:00:00Z',
          actor_name: 'Owner',
          actor_role: 'super_admin',
          action: 'user.update',
          entity: 'users',
          entity_id: 2,
          student: null,
          summary: 'Updated user Priya',
          before: { role: 'instructor' },
          after: { role: 'staff' },
          client: 'web',
        },
      ],
      next_cursor: null,
    });

    try {
      const { router } = renderAt('/admin/audit', 'owner@test');
      const summaryBtn = await screen.findByRole('button', { name: /Updated user Priya/i });
      fireEvent.click(summaryBtn);

      expect(await screen.findByText('role')).toBeInTheDocument();
      expect(screen.getByText('instructor')).toBeInTheDocument();
      expect(screen.getByText('staff')).toBeInTheDocument();

      fireEvent.change(screen.getByLabelText('Action'), { target: { value: 'user.update' } });
      await waitFor(() => {
        expect(router.state.location.search).toContain('action=user.update');
      });
    } finally {
      spy.mockRestore();
    }
  });
});
