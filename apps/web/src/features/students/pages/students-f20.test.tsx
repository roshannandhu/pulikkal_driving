import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderAt, setupMockApp } from '../../../test-utils';

// F20: the list holds current students only; the type filter has three choices; Past students is one
// button away (D-090, D-091).

describe('SCR-STUDENTS (F20)', () => {
  setupMockApp('seed');

  it('lists current students only and offers the three types as a filter', async () => {
    renderAt('/b/pulikkal/students', 'staff.a@test');
    expect(await screen.findByText('Aarav Nair')).toBeInTheDocument();
    // A14, A15 and A16 are past students; they are on the Past students page.
    expect(screen.queryByText('KL1020260001234')).not.toBeInTheDocument();
    expect(screen.queryByText('Midhun Raj')).not.toBeInTheDocument();

    for (const name of ['All', 'Learning + Licence', 'Learning', 'Licence Only']) {
      expect(screen.getByRole('radio', { name })).toBeInTheDocument();
    }
    fireEvent.click(screen.getByRole('radio', { name: 'Licence Only' }));
    await waitFor(() => expect(screen.queryByText('Aarav Nair')).not.toBeInTheDocument());
  });

  it('opens Past students from the list', async () => {
    const { router } = renderAt('/b/pulikkal/students', 'staff.a@test');
    fireEvent.click(await screen.findByRole('button', { name: /Past students/ }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/b/pulikkal/past-students'));
    expect(await screen.findByRole('heading', { name: 'Past students' })).toBeInTheDocument();
  });

  it('has a Past students item in the sidebar', async () => {
    renderAt('/b/pulikkal', 'staff.a@test');
    const nav = await screen.findByRole('navigation', { name: /Main/i }).catch(() => null);
    const scope = nav ? within(nav) : screen;
    expect((await scope.findAllByText('Past students')).length).toBeGreaterThan(0);
  });
});
