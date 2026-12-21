import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderAt, setupMockApp } from '../../../test-utils';

describe('SCR-DASH v1 (F09-S15)', () => {
  setupMockApp('demo');

  it('renders Fee income, tests soon, recent activity, and writes month changes to URL', async () => {
    const { router } = renderAt('/b/pulikkal', 'staff.a@test');

    expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeInTheDocument();
    expect(await screen.findByText('Fee income')).toBeInTheDocument();
    expect(screen.getByText('Active students')).toBeInTheDocument();
    expect(screen.getByText('Classes this month')).toBeInTheDocument();
    expect(screen.getByText('Tests in the next 7 days with fees due')).toBeInTheDocument();
    expect(screen.getByText('Recent activity')).toBeInTheDocument();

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
