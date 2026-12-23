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

  // T-DSH-16 (D-107): Arun's own students with a test in the next 7 days, built from EP-DASH-02.
  it('shows the two test lists of own students with no amount and no button', async () => {
    renderAt('/b/pulikkal', 'instructor.a@test');

    const learners = within(await screen.findByRole('region', { name: "Learner's tests: Tomorrow" }));
    expect(learners.getByText('Roshan Kumar')).toBeInTheDocument();
    // A07 is another instructor's student, and A05 (driving test tomorrow) has no instructor.
    expect(screen.queryByRole('region', { name: "Learner's tests: Next 7 days" })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Driving tests: Tomorrow' })).not.toBeInTheDocument();

    const driving = screen.getByRole('region', { name: 'Driving tests: Next 7 days' });
    const names = within(driving)
      .getAllByRole('listitem')
      .map((li) => li.querySelector('p')?.textContent);
    expect(names).toEqual(['Ananya Krishnan', 'Fathima Beevi', 'Meera Varma']);

    for (const card of [learners, within(driving)]) {
      expect(card.queryByText(/₹/)).not.toBeInTheDocument();
      expect(card.queryByRole('button')).not.toBeInTheDocument();
      expect(card.queryByRole('link')).not.toBeInTheDocument();
    }
  });
});
