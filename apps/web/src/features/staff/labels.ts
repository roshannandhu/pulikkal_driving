import type { SalaryKind } from '@pulikkal/shared';

export const SALARY_KIND_LABELS: Record<SalaryKind, string> = {
  salary: 'Salary',
  advance: 'Advance',
  bonus: 'Bonus',
};

export const SALARY_KIND_OPTIONS = [
  { value: 'salary', label: 'Salary' },
  { value: 'advance', label: 'Advance' },
  { value: 'bonus', label: 'Bonus' },
];
