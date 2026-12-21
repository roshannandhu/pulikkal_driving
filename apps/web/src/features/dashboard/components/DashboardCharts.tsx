import {
  colors,
  formatINR,
  paiseToWholeRupees,
  type DashboardExpenseBreakdownItem,
  type DashboardTrendItem,
} from '@pulikkal/shared';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useChartAnimationActive } from '../../../components/motion/DashboardMotion';
import { Card, CardBody, CardHeader, CardTitle } from '../../../components/ui/Card';

const CHART_PALETTE = [
  colors.red,
  colors.black,
  colors.textMuted,
  colors.success,
  colors.warning,
  colors.borderStrong,
];

export interface DashboardChartsProps {
  trend: DashboardTrendItem[];
  expenseBreakdown: DashboardExpenseBreakdownItem[];
}

function shortMonth(ym: string): string {
  const [y, m] = ym.split('-');
  const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const idx = Number(m) - 1;
  return `${names[idx] ?? m} ${y.slice(2)}`;
}

/**
 * Lazy-loaded Recharts visualizations for SCR-DASH (P6-T11, docs/08 §5 & §6.3).
 * Lives in its own file so Recharts stays completely outside the initial bundle.
 */
export function DashboardCharts({ trend, expenseBreakdown }: DashboardChartsProps) {
  const animate = useChartAnimationActive();

  const trendData = trend.map((item) => ({
    label: shortMonth(item.month),
    feeIncome: paiseToWholeRupees(item.fee_income_paise),
    expenses: paiseToWholeRupees(item.expenses_paise),
    fee_income_paise: item.fee_income_paise,
    expenses_paise: item.expenses_paise,
  }));

  const breakdownData = expenseBreakdown.map((item) => ({
    category: item.category,
    rupees: paiseToWholeRupees(item.amount_paise),
    amount_paise: item.amount_paise,
  }));

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      <Card className="lg:col-span-7">
        <CardHeader>
          <CardTitle as="h2">Income and expenses, last 6 months</CardTitle>
        </CardHeader>
        <CardBody>
          {trendData.length === 0 ? (
            <p className="text-[14px] text-text-muted">No chart data yet.</p>
          ) : (
            <div className="h-[220px] w-full md:h-[260px]">
              <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={220}>
                <BarChart data={trendData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={colors.border} vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 12, fill: colors.textMuted }}
                    axisLine={{ stroke: colors.border }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 12, fill: colors.textMuted }}
                    axisLine={false}
                    tickLine={false}
                    width={52}
                  />
                  <Tooltip
                    formatter={(val, name) => [
                      formatINR(Number(val ?? 0) * 100),
                      name === 'feeIncome' ? 'Fee income' : 'Expenses',
                    ]}
                  />
                  <Bar
                    dataKey="feeIncome"
                    name="Fee income"
                    fill={colors.red}
                    radius={[4, 4, 0, 0]}
                    isAnimationActive={animate}
                  />
                  <Bar
                    dataKey="expenses"
                    name="Expenses"
                    fill={colors.black}
                    radius={[4, 4, 0, 0]}
                    isAnimationActive={animate}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardBody>
      </Card>

      <Card className="lg:col-span-5">
        <CardHeader>
          <CardTitle as="h2">Expenses by category</CardTitle>
        </CardHeader>
        <CardBody>
          {breakdownData.length === 0 ? (
            <p className="text-[14px] text-text-muted">No expenses this month.</p>
          ) : (
            <div className="h-[220px] w-full md:h-[260px]">
              <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={220}>
                <BarChart
                  data={breakdownData}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 8, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={colors.border} horizontal={false} />
                  <XAxis
                    type="number"
                    tick={{ fontSize: 12, fill: colors.textMuted }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="category"
                    tick={{ fontSize: 12, fill: colors.textSecondary }}
                    axisLine={false}
                    tickLine={false}
                    width={110}
                  />
                  <Tooltip formatter={(val) => [formatINR(Number(val ?? 0) * 100), 'Amount']} />
                  <Bar dataKey="rupees" radius={[0, 4, 4, 0]} isAnimationActive={animate}>
                    {breakdownData.map((entry, index) => (
                      <Cell
                        key={entry.category}
                        fill={CHART_PALETTE[index % CHART_PALETTE.length]}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
