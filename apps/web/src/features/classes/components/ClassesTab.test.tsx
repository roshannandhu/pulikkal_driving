import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderAt, setupMockApp } from '../../../test-utils';

describe('Profile ClassesTab (F09-S09)', () => {
  setupMockApp('seed');

  it('validates correction reason and shows live Now n after m', async () => {
    // Student 2 (Rahul, 12/25)
    renderAt('/b/pulikkal/students/2?tab=classes', 'staff.a@test');
    expect(await screen.findByRole('button', { name: 'Correction' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Correction' }));
    expect(await screen.findByText(/Now/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Change by/i), { target: { value: '3' } });
    expect(screen.getByText('15')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Give a reason of at least 5 characters.')).toBeInTheDocument();
  });

  it('disables -1 at 0 completed classes', async () => {
    // Student 1 (Aarav, 0/25): -1 is disabled
    renderAt('/b/pulikkal/students/1?tab=classes', 'staff.a@test');
    expect(await screen.findByRole('button', { name: '−1' })).toBeDisabled();
  });

  it('disables +1 class at total classes', async () => {
    // Student 4 (Meera, 25/25): +1 class is disabled
    renderAt('/b/pulikkal/students/4?tab=classes', 'staff.a@test');
    expect(await screen.findByRole('button', { name: '+1 class' })).toBeDisabled();
  });

  it('hides Classes tab for Licence Only students', async () => {
    // Student 5 (Licence Only): no Classes tab
    renderAt('/b/pulikkal/students/5', 'staff.a@test');
    await screen.findByRole('heading', { name: /Karthik Pillai/i });
    expect(screen.queryByRole('tab', { name: 'Classes' })).not.toBeInTheDocument();
  });
});
