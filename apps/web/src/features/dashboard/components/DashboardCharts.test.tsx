import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MotionProvider } from '../../../components/motion/MotionProvider';
import { DashboardCharts } from './DashboardCharts';

describe('DashboardCharts (F12-S11)', () => {
  it('renders both chart titles and empty states safely', () => {
    render(
      <MotionProvider>
        <DashboardCharts trend={[]} expenseBreakdown={[]} />
      </MotionProvider>,
    );

    expect(screen.getByText('Income and expenses, last 6 months')).toBeInTheDocument();
    expect(screen.getByText('Expenses by category')).toBeInTheDocument();
    expect(screen.getByText('No chart data yet.')).toBeInTheDocument();
    expect(screen.getByText('No expenses this month.')).toBeInTheDocument();
  });
});
