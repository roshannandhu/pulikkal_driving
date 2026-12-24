import { describe, expect, it } from 'vitest';
import {
  REPORT_KINDS,
  epRep01ResponseSchema,
  reportColumnSchema,
  reportKindSchema,
} from './reports';

describe('reports schemas (P6-T01)', () => {
  it('accepts the fifteen report kinds and refuses a sixteenth', () => {
    expect(REPORT_KINDS).toHaveLength(15);
    for (const kind of REPORT_KINDS) {
      expect(reportKindSchema.safeParse(kind).success).toBe(true);
    }
    expect(reportKindSchema.safeParse('profit-and-loss').success).toBe(false);
  });

  it('refuses a column type outside text, money, number, date', () => {
    expect(reportColumnSchema.safeParse({ key: 'amt', label: 'Amount', type: 'money' }).success).toBe(
      true,
    );
    expect(
      reportColumnSchema.safeParse({ key: 'ok', label: 'OK', type: 'boolean' }).success,
    ).toBe(false);
  });

  it('validates EP-REP-01 response strictly and allows nullable dates for dues', () => {
    expect(
      epRep01ResponseSchema.safeParse({
        kind: 'dues',
        from: null,
        to: null,
        columns: [
          { key: 'student', label: 'Student', type: 'text' },
          { key: 'balance', label: 'Balance', type: 'money' },
        ],
        rows: [{ student: 'Rahul Menon', balance: 500000 }],
        totals: { student: 'Total', balance: 500000 },
      }).success,
    ).toBe(true);
    expect(
      epRep01ResponseSchema.safeParse({
        kind: 'dues',
        from: null,
        to: null,
        columns: [],
        rows: [{ bad: { nested: true } }],
        totals: null,
      }).success,
    ).toBe(false);
  });
});
