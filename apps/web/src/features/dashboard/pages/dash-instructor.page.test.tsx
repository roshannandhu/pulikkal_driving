import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderAt, setupMockApp } from '../../../test-utils';

describe('SCR-DASH-INSTRUCTOR (F09-S08)', () => {
  setupMockApp('seed');

  it('shows greeting and four stat cards with zero currency or _paise text', async () => {
    const { container } = renderAt('/b/pulikkal', 'instructor.a@test');

    expect(await screen.findByRole('heading', { name: /Hello, Arun/i })).toBeInTheDocument();
    const main = within(document.getElementById('main-content')!);
    expect(await main.findByText('My students')).toBeInTheDocument();
    expect(main.getByText('Marked today')).toBeInTheDocument();
    expect(main.getByText('Marked this month')).toBeInTheDocument();
    expect(main.getByText('Almost done')).toBeInTheDocument();

    expect(container.textContent).not.toContain('₹');
    expect(container.textContent).not.toContain('_paise');
  });
});
