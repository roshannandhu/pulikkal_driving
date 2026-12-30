import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { api } from '../../lib/api';
import { renderAt, setupMockApp } from '../../test-utils';

describe('Alerts bell and AlertsDrawer (F12-S12)', () => {
  setupMockApp('demo');

  it('counts only warning and danger alerts and navigates on row click', async () => {
    const spy = vi.spyOn(api, 'epDash03').mockResolvedValue({
      items: [
        {
          code: 'INFO_1',
          level: 'info',
          count: 1,
          message: 'Heads up info',
          link: '/b/pulikkal/students',
        },
        {
          code: 'WARN_1',
          level: 'warning',
          count: 2,
          message: 'Tests soon with dues',
          link: '/b/pulikkal/dues?test_within_days=7',
        },
        {
          code: 'DANG_1',
          level: 'danger',
          count: 1,
          message: 'Failed WhatsApp message',
          link: '/b/pulikkal/whatsapp?status=failed',
        },
      ],
    });

    try {
      const { router } = renderAt('/b/pulikkal/money', 'staff.a@test');
      const bells = await screen.findAllByRole('button', { name: /Alerts/i });
      // Only warning (1) + danger (1) = 2 (info excluded)
      await waitFor(() => expect(bells[0]).toHaveTextContent('2'));

      fireEvent.click(bells[0]);
      const warnRow = await screen.findByRole('button', { name: /Tests soon with dues/i });
      fireEvent.click(warnRow);
      await waitFor(() => {
        expect(router.state.location.pathname).toBe('/b/pulikkal/dues');
      });
    } finally {
      spy.mockRestore();
    }
  });

  it('hides the alerts bell from instructors', async () => {
    renderAt('/b/pulikkal/my-students', 'instructor.a@test');
    expect(await screen.findByRole('heading', { name: 'Students', level: 1 })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Alerts/i })).not.toBeInTheDocument();
  });

  it('shows Nothing needs attention when there are no alerts', async () => {
    const spy = vi.spyOn(api, 'epDash03').mockResolvedValue({ items: [] });

    try {
      renderAt('/b/pulikkal/money', 'staff.a@test');
      const bells = await screen.findAllByRole('button', { name: /Alerts/i });
      fireEvent.click(bells[0]);
      expect(await screen.findByText('Nothing needs attention')).toBeInTheDocument();
    } finally {
      spy.mockRestore();
    }
  });
});
