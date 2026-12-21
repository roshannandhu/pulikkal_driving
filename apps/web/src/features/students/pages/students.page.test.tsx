import { controls } from '@pulikkal/mock-api';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderAt, setupMockApp } from '../../../test-utils';

setupMockApp('seed');

describe('SCR-STUDENTS (F08-S09, F08-S10)', () => {
  it('writes category=learning to the URL when Learning is selected and reloads with filter active', async () => {
    const { router } = renderAt('/b/pulikkal/students', 'staff.a@test');
    expect(await screen.findByText('Aarav Nair')).toBeInTheDocument();

    const learningRadio = screen.getByRole('radio', { name: 'Learning' });
    fireEvent.click(learningRadio);

    await waitFor(() => {
      expect(router.state.location.search).toContain('category=learning');
    });
    // Licence Only student Karthik Pillai should disappear
    await waitFor(() => {
      expect(screen.queryByText('Karthik Pillai')).not.toBeInTheDocument();
    });
  });

  it('shows the filter-empty state when a URL filter matches no student', async () => {
    renderAt('/b/pulikkal/students?q=zzzz-no-match', 'staff.a@test');
    expect(await screen.findByText('No students match these filters.')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Clear filters' }).length).toBeGreaterThanOrEqual(1);
  });

  it('shows the empty state when dataset is empty', async () => {
    controls.set({ data: 'empty', speed: 'instant', offline: false, failNext: null });
    renderAt('/b/pulikkal/students', 'staff.a@test');
    expect(
      await screen.findByText('No students yet. Add your first student or import a list.'),
    ).toBeInTheDocument();
  });

  it('renders a student named <script>alert(1)</script> as plain text (T-SEC-01)', async () => {
    renderAt('/b/pulikkal/students', 'staff.a@test');
    expect(await screen.findByText('Aarav Nair')).toBeInTheDocument();

    // Create XSS student through the mock API fetch
    await globalThis.fetch('/api/students', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Branch': 'pulikkal',
        'X-Requested-With': 'pulikkal',
      },
      body: JSON.stringify({
        category: 'licence_only',
        name: '<script>alert(1)</script>',
        whatsapp: '9847066666',
        gender: 'male',
        licence_class: 'LMV',
        enrol_date: '2026-12-20',
        total_fee_paise: 350000,
      }),
    });

    // Trigger reload by switching route to same path with new query
    renderAt('/b/pulikkal/students?q=script', 'staff.a@test');
    expect(await screen.findByText('<script>alert(1)</script>')).toBeInTheDocument();
  });

  it('supports ticking rows, Select all loaded, Clear, and clears selection on filter change', async () => {
    renderAt('/b/pulikkal/students', 'staff.a@test');
    expect(await screen.findByText('Aarav Nair')).toBeInTheDocument();

    const rowBoxes = screen.getAllByRole('checkbox');
    // index 0 is Select all loaded; indices 1 and 2 are first two rows
    fireEvent.click(rowBoxes[1]);
    fireEvent.click(rowBoxes[2]);
    expect(await screen.findByText('2 selected')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    await waitFor(() => {
      expect(screen.queryByText(/selected/i)).not.toBeInTheDocument();
    });

    // Select all loaded
    fireEvent.click(screen.getByRole('checkbox', { name: /Select all loaded/i }));
    expect(await screen.findByText('11 selected')).toBeInTheDocument();

    // Changing filter clears selection
    fireEvent.click(screen.getByRole('radio', { name: 'Learning' }));
    await waitFor(() => {
      expect(screen.queryByText(/selected/i)).not.toBeInTheDocument();
    });
  });

  it('redirects instructor away from /b/pulikkal/students', async () => {
    const { router } = renderAt('/b/pulikkal/students', 'instructor.a@test');
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/b/pulikkal/my-students');
    });
  });
});
