import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderAt, setupMockApp } from '../../../test-utils';

describe('SCR-DASH-INSTRUCTOR (F09-S08)', () => {
  setupMockApp('seed');

  it('shows greeting and four stat cards with money only in Balance lines (D-073)', async () => {
    const { container } = renderAt('/b/pulikkal', 'instructor.a@test');

    expect(await screen.findByRole('heading', { name: /Hello, Arun/i })).toBeInTheDocument();
    const main = within(document.getElementById('main-content')!);
    expect(await main.findByText('My students')).toBeInTheDocument();
    expect(main.getByText('Marked today')).toBeInTheDocument();
    expect(main.getByText('Marked this month')).toBeInTheDocument();
    expect(main.getByText('Almost done')).toBeInTheDocument();

    // D-073: every ₹ on the instructor dashboard must sit inside a "Balance ₹…" line.
    const rupeeNodes = Array.from(container.querySelectorAll('*')).filter(
      (el) => el.children.length === 0 && (el.textContent ?? '').includes('₹'),
    );
    for (const node of rupeeNodes) {
      expect(node.textContent?.trim()).toMatch(/^Balance ₹/);
    }
    expect(container.textContent).not.toContain('_paise');
  });
});
