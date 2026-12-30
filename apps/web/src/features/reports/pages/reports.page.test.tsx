import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderAt, setupMockApp } from '../../../test-utils';
import { REPORT_META } from '../labels';

describe('SCR-REPORTS grid (F12-S13)', () => {
  setupMockApp('demo');

  it('renders all eleven report cards and navigates to the selected report', async () => {
    const { router } = renderAt('/b/pulikkal/reports', 'staff.a@test');

    expect(await screen.findByRole('heading', { name: 'Reports' })).toBeInTheDocument();
    for (const item of REPORT_META) {
      expect(screen.getByRole('heading', { level: 2, name: item.title })).toBeInTheDocument();
      expect(screen.getByText(item.line)).toBeInTheDocument();
    }

    fireEvent.click(screen.getByRole('link', { name: /Collections/i }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/b/pulikkal/reports/collections');
    });
  });

  it.each([
    '/b/pulikkal/reports',
    '/b/pulikkal/reports/collections',
    '/b/pulikkal/money',
    '/b/pulikkal/staff',
    '/b/pulikkal/staff/1',
  ])('redirects an instructor away from %s to my-students', async (path) => {
    const { router } = renderAt(path, 'instructor.a@test');
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/b/pulikkal/my-students');
    });
    expect(await screen.findByRole('heading', { name: 'Students', level: 1 })).toBeInTheDocument();
  });
});
