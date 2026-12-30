import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderAt, setupMockApp } from '../../../test-utils';

describe('SCR-DASH-INSTRUCTOR (F09-S08)', () => {
  setupMockApp('seed');

  it('shows greeting and four stat cards with money only in Balance lines (D-073)', async () => {
    const { container } = renderAt('/b/pulikkal', 'instructor.a@test');

    expect(await screen.findByRole('heading', { name: /Hello, Arun/i })).toBeInTheDocument();
    const main = within(document.getElementById('main-content')!);
    expect(await main.findByText('Students')).toBeInTheDocument();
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

  // T-DSH-16 (D-107, D-136): every current student of the branch with a test in the next 7 days, from EP-DASH-02.
  it("shows the two test lists of the branch's current students with no amount and no button", async () => {
    renderAt('/b/pulikkal', 'instructor.a@test');

    const learners = within(
      await screen.findByRole('region', { name: "Learner's tests: Tomorrow" }),
    );
    expect(learners.getByText('Roshan Kumar')).toBeInTheDocument();
    // D-136: A07 (Suresh recorded as instructor) and A05 (no instructor) are listed too.
    const learnersLater = within(
      screen.getByRole('region', { name: "Learner's tests: Next 7 days" }),
    );
    expect(learnersLater.getByText('Vishnu Raj')).toBeInTheDocument();
    const drivingTomorrow = within(screen.getByRole('region', { name: 'Driving tests: Tomorrow' }));
    expect(drivingTomorrow.getByText('Karthik Pillai')).toBeInTheDocument();

    const driving = screen.getByRole('region', { name: 'Driving tests: Next 7 days' });
    const names = within(driving)
      .getAllByRole('listitem')
      .map((li) => li.querySelector('p')?.textContent);
    expect(names).toEqual(['Ananya Krishnan', 'Fathima Beevi', 'Meera Varma']);

    for (const card of [learners, learnersLater, drivingTomorrow, within(driving)]) {
      expect(card.queryByText(/₹/)).not.toBeInTheDocument();
      expect(card.queryByRole('button')).not.toBeInTheDocument();
      expect(card.queryByRole('link')).not.toBeInTheDocument();
    }
  });
});
