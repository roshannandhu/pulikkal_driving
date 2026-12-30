import { STAGE_LABELS } from '@pulikkal/shared/licence-steps';
import { monthOf } from '@pulikkal/shared/dates';
import { studentCategoryLabel } from '@pulikkal/shared/student-rules';
import type {
  EpRep01Query,
  ReportColumn,
  ReportRow,
  StudentCategory,
  StudentStage,
} from '@pulikkal/shared/types';

export interface BuiltReport {
  columns: ReportColumn[];
  rows: ReportRow[];
  totals: ReportRow | null;
}

const IST_OFFSET_MS = 330 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

function istDayStartUTC(day: string): string {
  return new Date(Date.parse(`${day}T00:00:00.000Z`) - IST_OFFSET_MS).toISOString();
}

function istDayNextStartUTC(day: string): string {
  return new Date(Date.parse(`${day}T00:00:00.000Z`) + DAY_MS - IST_OFFSET_MS).toISOString();
}

export function monthsBetween(from: string, to: string): string[] {
  const start = monthOf(from);
  const end = monthOf(to);
  const list: string[] = [];
  let [y, m] = start.split('-').map(Number);
  const [ey, em] = end.split('-').map(Number);
  while (y < ey || (y === ey && m <= em)) {
    list.push(`${y}-${String(m).padStart(2, '0')}`);
    m += 1;
    if (m > 12) {
      y += 1;
      m = 1;
    }
  }
  return list;
}

export async function buildCollectionsReport(d1: D1Database, q: EpRep01Query): Promise<BuiltReport> {
  const columns: ReportColumn[] = [
    { key: 'date', label: 'Date', type: 'date' },
    { key: 'receipt_no', label: 'Receipt', type: 'text' },
    { key: 'student', label: 'Student', type: 'text' },
    { key: 'kind', label: 'Type', type: 'text' },
    { key: 'method', label: 'Method', type: 'text' },
    { key: 'amount_paise', label: 'Amount', type: 'money' },
  ];

  const res = await d1
    .prepare(
      `SELECT p.paid_on, p.receipt_no, s.name AS student_name, p.kind, p.method, p.amount_paise
         FROM payments p
         INNER JOIN students s ON s.id = p.student_id
        WHERE p.voided_at IS NULL
          AND p.opening = 0
          AND (?1 IS NULL OR p.paid_on >= ?1)
          AND (?2 IS NULL OR p.paid_on <= ?2)
          AND (?3 IS NULL OR p.method = ?3)
        ORDER BY p.paid_on DESC, p.id DESC`,
    )
    .bind(q.from ?? null, q.to ?? null, q.method ?? null)
    .all<{
      paid_on: string;
      receipt_no: string;
      student_name: string;
      kind: string;
      method: string;
      amount_paise: number;
    }>();

  let total = 0;
  const rows: ReportRow[] = (res.results ?? []).map((r) => {
    const signed = r.kind === 'refund' ? -Number(r.amount_paise) : Number(r.amount_paise);
    total += signed;
    return {
      date: r.paid_on,
      receipt_no: r.receipt_no,
      student: r.student_name,
      kind: r.kind === 'refund' ? 'Refund' : 'Payment',
      method: r.method.toUpperCase(),
      amount_paise: signed,
    };
  });

  return {
    columns,
    rows,
    totals: {
      date: null,
      receipt_no: 'Total',
      student: null,
      kind: null,
      method: null,
      amount_paise: total,
    },
  };
}

export async function buildDuesReport(d1: D1Database, q: EpRep01Query): Promise<BuiltReport> {
  const columns: ReportColumn[] = [
    { key: 'code', label: 'Code', type: 'text' },
    { key: 'student', label: 'Student', type: 'text' },
    { key: 'category', label: 'Category', type: 'text' },
    { key: 'test_date', label: 'Test date', type: 'date' },
    { key: 'total_fee_paise', label: 'Total fee', type: 'money' },
    { key: 'paid_paise', label: 'Paid', type: 'money' },
    { key: 'balance_paise', label: 'Balance', type: 'money' },
  ];

  const groupMode = q.group_id === 'none' ? 'none' : q.group_id ? 'id' : 'all';
  const groupId = q.group_id && q.group_id !== 'none' ? Number(q.group_id) : null;

  const res = await d1
    .prepare(
      `SELECT s.code, s.name, s.category, s.test_date, s.total_fee_paise, s.paid_paise
         FROM students s
        WHERE s.status = 'active'
          AND s.total_fee_paise > s.paid_paise
          AND (?1 IS NULL OR s.category = ?1)
          AND (
            ?2 = 'all' OR
            (?2 = 'none' AND NOT EXISTS (SELECT 1 FROM group_members gm WHERE gm.student_id = s.id)) OR
            (?2 = 'id' AND EXISTS (SELECT 1 FROM group_members gm WHERE gm.student_id = s.id AND gm.group_id = ?3))
          )
        ORDER BY (s.test_date IS NULL) ASC, s.test_date ASC, (s.total_fee_paise - s.paid_paise) DESC, s.id ASC`,
    )
    .bind(q.category ?? null, groupMode, groupId)
    .all<{
      code: string;
      name: string;
      category: string;
      test_date: string | null;
      total_fee_paise: number;
      paid_paise: number;
    }>();

  let sumFee = 0;
  let sumPaid = 0;
  let sumBal = 0;
  const rows: ReportRow[] = (res.results ?? []).map((r) => {
    const fee = Number(r.total_fee_paise);
    const paid = Number(r.paid_paise);
    const bal = fee - paid;
    sumFee += fee;
    sumPaid += paid;
    sumBal += bal;
    return {
      code: r.code,
      student: r.name,
      category: studentCategoryLabel(r.category as StudentCategory),
      test_date: r.test_date,
      total_fee_paise: fee,
      paid_paise: paid,
      balance_paise: bal,
    };
  });

  return {
    columns,
    rows,
    totals: {
      code: 'Total',
      student: null,
      category: null,
      test_date: null,
      total_fee_paise: sumFee,
      paid_paise: sumPaid,
      balance_paise: sumBal,
    },
  };
}

export async function buildStudentsReport(d1: D1Database, q: EpRep01Query): Promise<BuiltReport> {
  const columns: ReportColumn[] = [
    { key: 'enrol_date', label: 'Enrolled', type: 'date' },
    { key: 'code', label: 'Code', type: 'text' },
    { key: 'student', label: 'Student', type: 'text' },
    { key: 'category', label: 'Category', type: 'text' },
    { key: 'licence_class', label: 'Class', type: 'text' },
    { key: 'stage', label: 'Stage', type: 'text' },
    { key: 'total_fee_paise', label: 'Total fee', type: 'money' },
    { key: 'paid_paise', label: 'Paid', type: 'money' },
  ];

  const res = await d1
    .prepare(
      `SELECT enrol_date, code, name, category, licence_class, stage, total_fee_paise, paid_paise
         FROM students
        WHERE (?1 IS NULL OR enrol_date >= ?1)
          AND (?2 IS NULL OR enrol_date <= ?2)
          AND (?3 IS NULL OR category = ?3)
        ORDER BY enrol_date DESC, id DESC`,
    )
    .bind(q.from ?? null, q.to ?? null, q.category ?? null)
    .all<{
      enrol_date: string;
      code: string;
      name: string;
      category: string;
      licence_class: string;
      stage: string;
      total_fee_paise: number;
      paid_paise: number;
    }>();

  let sumFee = 0;
  let sumPaid = 0;
  const rows: ReportRow[] = (res.results ?? []).map((r) => {
    const fee = Number(r.total_fee_paise);
    const paid = Number(r.paid_paise);
    sumFee += fee;
    sumPaid += paid;
    return {
      enrol_date: r.enrol_date,
      code: r.code,
      student: r.name,
      category: studentCategoryLabel(r.category as StudentCategory),
      licence_class: r.licence_class,
      stage: STAGE_LABELS[r.stage as StudentStage] ?? r.stage,
      total_fee_paise: fee,
      paid_paise: paid,
    };
  });

  return {
    columns,
    rows,
    totals: {
      enrol_date: null,
      code: 'Total',
      student: null,
      category: null,
      licence_class: null,
      stage: null,
      total_fee_paise: sumFee,
      paid_paise: sumPaid,
    },
  };
}

export async function buildClassesReport(d1: D1Database, q: EpRep01Query): Promise<BuiltReport> {
  const columns: ReportColumn[] = [
    { key: 'instructor', label: 'Instructor', type: 'text' },
    { key: 'code', label: 'Code', type: 'text' },
    { key: 'student', label: 'Student', type: 'text' },
    { key: 'classes', label: 'Classes', type: 'number' },
  ];

  const instructorId = q.instructor_id ? Number(q.instructor_id) : null;
  const res = await d1
    .prepare(
      `SELECT COALESCE(st.name, 'No instructor') AS instructor,
              s.code, s.name AS student,
              COALESCE(SUM(cl.delta), 0) AS classes
         FROM class_log cl
         INNER JOIN students s ON s.id = cl.student_id
         LEFT JOIN staff st ON st.id = cl.instructor_staff_id
        WHERE (?1 IS NULL OR cl.class_date >= ?1)
          AND (?2 IS NULL OR cl.class_date <= ?2)
          AND (?3 IS NULL OR cl.instructor_staff_id = ?3)
        GROUP BY COALESCE(cl.instructor_staff_id, 0), cl.student_id
        ORDER BY instructor COLLATE NOCASE ASC, student COLLATE NOCASE ASC`,
    )
    .bind(q.from ?? null, q.to ?? null, instructorId)
    .all<{ instructor: string; code: string; student: string; classes: number }>();

  let total = 0;
  const rows: ReportRow[] = (res.results ?? []).map((r) => {
    const classes = Number(r.classes);
    total += classes;
    return {
      instructor: r.instructor,
      code: r.code,
      student: r.student,
      classes,
    };
  });

  return {
    columns,
    rows,
    totals: {
      instructor: 'Total',
      code: null,
      student: null,
      classes: total,
    },
  };
}

export async function buildExpensesReport(d1: D1Database, q: EpRep01Query): Promise<BuiltReport> {
  const columns: ReportColumn[] = [
    { key: 'txn_date', label: 'Date', type: 'date' },
    { key: 'category', label: 'Category', type: 'text' },
    { key: 'note', label: 'Note', type: 'text' },
    { key: 'method', label: 'Method', type: 'text' },
    { key: 'amount_paise', label: 'Amount', type: 'money' },
  ];

  const categoryId = q.category_id ? Number(q.category_id) : null;
  const res = await d1
    .prepare(
      `SELECT t.txn_date, ec.name AS category, t.note, t.method, t.amount_paise
         FROM transactions t
         INNER JOIN expense_categories ec ON ec.id = t.category_id
        WHERE t.voided_at IS NULL
          AND t.type = 'expense'
          AND (?1 IS NULL OR t.txn_date >= ?1)
          AND (?2 IS NULL OR t.txn_date <= ?2)
          AND (?3 IS NULL OR t.category_id = ?3)
        ORDER BY t.txn_date DESC, t.id DESC`,
    )
    .bind(q.from ?? null, q.to ?? null, categoryId)
    .all<{
      txn_date: string;
      category: string;
      note: string | null;
      method: string;
      amount_paise: number;
    }>();

  let total = 0;
  const rows: ReportRow[] = (res.results ?? []).map((r) => {
    const amount = Number(r.amount_paise);
    total += amount;
    return {
      txn_date: r.txn_date,
      category: r.category,
      note: r.note,
      method: r.method.toUpperCase(),
      amount_paise: amount,
    };
  });

  return {
    columns,
    rows,
    totals: {
      txn_date: null,
      category: 'Total',
      note: null,
      method: null,
      amount_paise: total,
    },
  };
}

export async function buildPetrolReport(d1: D1Database, q: EpRep01Query): Promise<BuiltReport> {
  const columns: ReportColumn[] = [
    { key: 'vehicle_no', label: 'Vehicle', type: 'text' },
    { key: 'entries', label: 'Entries', type: 'number' },
    { key: 'litres', label: 'Litres', type: 'number' },
    { key: 'amount_paise', label: 'Amount', type: 'money' },
    { key: 'distance_km', label: 'Distance (km)', type: 'number' },
    { key: 'cost_per_km_paise', label: 'Cost/km', type: 'money' },
  ];

  const vehicleFilter = q.vehicle_no ? q.vehicle_no.replace(/\s+/g, '').toUpperCase() : null;
  const res = await d1
    .prepare(
      `SELECT t.vehicle_no,
              COUNT(*) AS entries,
              COALESCE(SUM(COALESCE(t.litres_milli, 0)), 0) AS litres_milli,
              COALESCE(SUM(t.amount_paise), 0) AS amount_paise,
              MIN(t.odometer_km) AS min_odo,
              MAX(t.odometer_km) AS max_odo
         FROM transactions t
         INNER JOIN expense_categories ec ON ec.id = t.category_id
        WHERE t.voided_at IS NULL
          AND ec.system_key = 'petrol'
          AND t.vehicle_no IS NOT NULL
          AND (?1 IS NULL OR t.txn_date >= ?1)
          AND (?2 IS NULL OR t.txn_date <= ?2)
          AND (?3 IS NULL OR t.vehicle_no = ?3)
        GROUP BY t.vehicle_no
        ORDER BY t.vehicle_no ASC`,
    )
    .bind(q.from ?? null, q.to ?? null, vehicleFilter)
    .all<{
      vehicle_no: string;
      entries: number;
      litres_milli: number;
      amount_paise: number;
      min_odo: number | null;
      max_odo: number | null;
    }>();

  let sumEntries = 0;
  let sumLitresMilli = 0;
  let sumAmount = 0;

  const rows: ReportRow[] = (res.results ?? []).map((r) => {
    const entries = Number(r.entries);
    const litresMilli = Number(r.litres_milli);
    const amount = Number(r.amount_paise);
    const minOdo = r.min_odo !== null ? Number(r.min_odo) : null;
    const maxOdo = r.max_odo !== null ? Number(r.max_odo) : null;
    const distance = minOdo !== null && maxOdo !== null && maxOdo > minOdo ? maxOdo - minOdo : null;
    const costPerKm = distance && distance > 0 ? Math.round(amount / distance) : null;

    sumEntries += entries;
    sumLitresMilli += litresMilli;
    sumAmount += amount;

    return {
      vehicle_no: r.vehicle_no,
      entries,
      litres: Number((litresMilli / 1000).toFixed(3)),
      amount_paise: amount,
      distance_km: distance,
      cost_per_km_paise: costPerKm,
    };
  });

  return {
    columns,
    rows,
    totals: {
      vehicle_no: 'Total',
      entries: sumEntries,
      litres: Number((sumLitresMilli / 1000).toFixed(3)),
      amount_paise: sumAmount,
      distance_km: null,
      cost_per_km_paise: null,
    },
  };
}

export async function buildSalaryReport(d1: D1Database, q: EpRep01Query): Promise<BuiltReport> {
  const columns: ReportColumn[] = [
    { key: 'staff', label: 'Staff', type: 'text' },
    { key: 'month', label: 'Month', type: 'text' },
    { key: 'payable_paise', label: 'Payable', type: 'money' },
    { key: 'paid_paise', label: 'Paid', type: 'money' },
    { key: 'pending_paise', label: 'Pending', type: 'money' },
    { key: 'bonus_paise', label: 'Bonus', type: 'money' },
  ];

  const months = q.from && q.to ? monthsBetween(q.from, q.to) : [];
  const staffId = q.staff_id ? Number(q.staff_id) : null;
  if (months.length === 0) {
    return {
      columns,
      rows: [],
      totals: {
        staff: 'Total',
        month: null,
        payable_paise: 0,
        paid_paise: 0,
        pending_paise: 0,
        bonus_paise: 0,
      },
    };
  }

  const fromMonth = months[0];
  const toMonth = months[months.length - 1];

  const [staffRes, overrideRes, paidRes] = await Promise.all([
    d1
      .prepare(
        `SELECT id, name, monthly_salary_paise
           FROM staff
          WHERE (?1 IS NOT NULL AND id = ?1) OR (?1 IS NULL AND active = 1)
          ORDER BY name COLLATE NOCASE ASC, id ASC`,
      )
      .bind(staffId)
      .all<{ id: number; name: string; monthly_salary_paise: number }>(),
    d1
      .prepare(
        `SELECT staff_id, month, payable_paise
           FROM salary_months
          WHERE month >= ?1 AND month <= ?2`,
      )
      .bind(fromMonth, toMonth)
      .all<{ staff_id: number; month: string; payable_paise: number }>(),
    d1
      .prepare(
        `SELECT staff_id, salary_month,
                COALESCE(SUM(CASE WHEN salary_kind IN ('salary','advance') THEN amount_paise ELSE 0 END), 0) AS paid_paise,
                COALESCE(SUM(CASE WHEN salary_kind = 'bonus' THEN amount_paise ELSE 0 END), 0) AS bonus_paise
           FROM transactions
          WHERE voided_at IS NULL
            AND staff_id IS NOT NULL
            AND salary_month >= ?1
            AND salary_month <= ?2
          GROUP BY staff_id, salary_month`,
      )
      .bind(fromMonth, toMonth)
      .all<{ staff_id: number; salary_month: string; paid_paise: number; bonus_paise: number }>(),
  ]);

  const overrideMap = new Map(
    (overrideRes.results ?? []).map((r) => [`${r.staff_id}:${r.month}`, Number(r.payable_paise)]),
  );
  const paidMap = new Map(
    (paidRes.results ?? []).map((r) => [
      `${r.staff_id}:${r.salary_month}`,
      { paid: Number(r.paid_paise), bonus: Number(r.bonus_paise) },
    ]),
  );

  const rows: ReportRow[] = [];
  let sumPayable = 0;
  let sumPaid = 0;
  let sumPending = 0;
  let sumBonus = 0;

  for (const s of staffRes.results ?? []) {
    for (const m of months) {
      const key = `${s.id}:${m}`;
      const payable = overrideMap.get(key) ?? Number(s.monthly_salary_paise);
      const sums = paidMap.get(key) ?? { paid: 0, bonus: 0 };
      const pending = Math.max(0, payable - sums.paid);
      sumPayable += payable;
      sumPaid += sums.paid;
      sumPending += pending;
      sumBonus += sums.bonus;
      rows.push({
        staff: s.name,
        month: m,
        payable_paise: payable,
        paid_paise: sums.paid,
        pending_paise: pending,
        bonus_paise: sums.bonus,
      });
    }
  }

  return {
    columns,
    rows,
    totals: {
      staff: 'Total',
      month: null,
      payable_paise: sumPayable,
      paid_paise: sumPaid,
      pending_paise: sumPending,
      bonus_paise: sumBonus,
    },
  };
}

export async function buildIncomeStatementReport(
  d1: D1Database,
  q: EpRep01Query,
): Promise<BuiltReport> {
  const columns: ReportColumn[] = [
    { key: 'month', label: 'Month', type: 'text' },
    { key: 'fee_income_paise', label: 'Fee income', type: 'money' },
    { key: 'other_income_paise', label: 'Other income', type: 'money' },
    { key: 'expenses_paise', label: 'Expenses', type: 'money' },
    { key: 'net_paise', label: 'Net', type: 'money' },
  ];

  const months = q.from && q.to ? monthsBetween(q.from, q.to) : [];
  if (months.length === 0) {
    return {
      columns,
      rows: [],
      totals: {
        month: 'Total',
        fee_income_paise: 0,
        other_income_paise: 0,
        expenses_paise: 0,
        net_paise: 0,
      },
    };
  }

  const fromMonth = months[0];
  const toMonth = months[months.length - 1];

  const [feeRes, txnRes] = await Promise.all([
    d1
      .prepare(
        `SELECT substr(paid_on, 1, 7) AS m,
                COALESCE(SUM(CASE kind WHEN 'payment' THEN amount_paise ELSE -amount_paise END), 0) AS total
           FROM payments
          WHERE voided_at IS NULL AND opening = 0
            AND substr(paid_on, 1, 7) >= ?1 AND substr(paid_on, 1, 7) <= ?2
          GROUP BY m`,
      )
      .bind(fromMonth, toMonth)
      .all<{ m: string; total: number }>(),
    d1
      .prepare(
        `SELECT substr(txn_date, 1, 7) AS m, type,
                COALESCE(SUM(amount_paise), 0) AS total
           FROM transactions
          WHERE voided_at IS NULL
            AND substr(txn_date, 1, 7) >= ?1 AND substr(txn_date, 1, 7) <= ?2
          GROUP BY m, type`,
      )
      .bind(fromMonth, toMonth)
      .all<{ m: string; type: string; total: number }>(),
  ]);

  const feeMap = new Map((feeRes.results ?? []).map((r) => [r.m, Number(r.total)]));
  const otherMap = new Map<string, number>();
  const expMap = new Map<string, number>();
  for (const r of txnRes.results ?? []) {
    if (r.type === 'income') otherMap.set(r.m, Number(r.total));
    else if (r.type === 'expense') expMap.set(r.m, Number(r.total));
  }

  let sumFee = 0;
  let sumOther = 0;
  let sumExp = 0;
  const rows: ReportRow[] = months.map((m) => {
    const fee = feeMap.get(m) ?? 0;
    const other = otherMap.get(m) ?? 0;
    const exp = expMap.get(m) ?? 0;
    const net = fee + other - exp;
    sumFee += fee;
    sumOther += other;
    sumExp += exp;
    return {
      month: m,
      fee_income_paise: fee,
      other_income_paise: other,
      expenses_paise: exp,
      net_paise: net,
    };
  });

  return {
    columns,
    rows,
    totals: {
      month: 'Total',
      fee_income_paise: sumFee,
      other_income_paise: sumOther,
      expenses_paise: sumExp,
      net_paise: sumFee + sumOther - sumExp,
    },
  };
}

export async function buildVoidsReport(d1: D1Database, q: EpRep01Query): Promise<BuiltReport> {
  const columns: ReportColumn[] = [
    { key: 'date', label: 'Date', type: 'date' },
    { key: 'type', label: 'Type', type: 'text' },
    { key: 'reference', label: 'Entry', type: 'text' },
    { key: 'amount_paise', label: 'Amount', type: 'money' },
    { key: 'voided_by', label: 'Cancelled by', type: 'text' },
    { key: 'reason', label: 'Reason', type: 'text' },
  ];

  const [payRes, txnRes] = await Promise.all([
    d1
      .prepare(
        `SELECT p.paid_on AS d, p.kind, p.receipt_no, s.name AS student_name,
                p.amount_paise, p.voided_by_name, p.void_reason, p.voided_at
           FROM payments p
           INNER JOIN students s ON s.id = p.student_id
          WHERE p.voided_at IS NOT NULL
            AND (?1 IS NULL OR p.paid_on >= ?1)
            AND (?2 IS NULL OR p.paid_on <= ?2)`,
      )
      .bind(q.from ?? null, q.to ?? null)
      .all<{
        d: string;
        kind: string;
        receipt_no: string;
        student_name: string;
        amount_paise: number;
        voided_by_name: string | null;
        void_reason: string | null;
        voided_at: string;
      }>(),
    d1
      .prepare(
        `SELECT t.txn_date AS d, t.type, ec.name AS cat_name, t.note,
                t.amount_paise, t.voided_by_name, t.void_reason, t.voided_at
           FROM transactions t
           INNER JOIN expense_categories ec ON ec.id = t.category_id
          WHERE t.voided_at IS NOT NULL
            AND (?1 IS NULL OR t.txn_date >= ?1)
            AND (?2 IS NULL OR t.txn_date <= ?2)`,
      )
      .bind(q.from ?? null, q.to ?? null)
      .all<{
        d: string;
        type: string;
        cat_name: string;
        note: string | null;
        amount_paise: number;
        voided_by_name: string | null;
        void_reason: string | null;
        voided_at: string;
      }>(),
  ]);

  const rows: ReportRow[] = [];
  let sum = 0;

  for (const p of payRes.results ?? []) {
    const amount = Number(p.amount_paise);
    sum += amount;
    rows.push({
      date: p.d,
      type: p.kind === 'refund' ? 'Refund' : 'Payment',
      reference: `${p.receipt_no} · ${p.student_name}`,
      amount_paise: amount,
      voided_by: p.voided_by_name,
      reason: p.void_reason,
    });
  }
  for (const t of txnRes.results ?? []) {
    const amount = Number(t.amount_paise);
    sum += amount;
    rows.push({
      date: t.d,
      type: t.type === 'income' ? 'Other income' : 'Expense',
      reference: `${t.cat_name}${t.note ? ` · ${t.note}` : ''}`,
      amount_paise: amount,
      voided_by: t.voided_by_name,
      reason: t.void_reason,
    });
  }

  rows.sort((a, b) => String(b.date).localeCompare(String(a.date)));

  return {
    columns,
    rows,
    totals: {
      date: null,
      type: 'Total',
      reference: `${rows.length} cancelled`,
      amount_paise: sum,
      voided_by: null,
      reason: null,
    },
  };
}

export async function buildMessagesReport(d1: D1Database, q: EpRep01Query): Promise<BuiltReport> {
  const columns: ReportColumn[] = [
    { key: 'template_kind', label: 'Message type', type: 'text' },
    { key: 'status', label: 'Status', type: 'text' },
    { key: 'count', label: 'Count', type: 'number' },
  ];

  const fromUtc = q.from ? istDayStartUTC(q.from) : null;
  const toUtc = q.to ? istDayNextStartUTC(q.to) : null;

  const res = await d1
    .prepare(
      `SELECT template_kind, status, COUNT(*) AS count
         FROM wa_outbox
        WHERE (?1 IS NULL OR created_at >= ?1)
          AND (?2 IS NULL OR created_at < ?2)
        GROUP BY template_kind, status
        ORDER BY template_kind ASC, status ASC`,
    )
    .bind(fromUtc, toUtc)
    .all<{ template_kind: string; status: string; count: number }>();

  let total = 0;
  const rows: ReportRow[] = (res.results ?? []).map((r) => {
    const c = Number(r.count);
    total += c;
    return {
      template_kind: r.template_kind,
      status: r.status,
      count: c,
    };
  });

  return {
    columns,
    rows,
    totals: {
      template_kind: 'Total',
      status: null,
      count: total,
    },
  };
}

export async function buildSafetyAttendanceReport(
  d1: D1Database,
  q: EpRep01Query,
): Promise<BuiltReport> {
  const columns: ReportColumn[] = [
    { key: 'class_date', label: 'Date', type: 'date' },
    { key: 'name', label: 'Class', type: 'text' },
    { key: 'status', label: 'Status', type: 'text' },
    { key: 'invited', label: 'Invited', type: 'number' },
    { key: 'present', label: 'Present', type: 'number' },
    { key: 'absent', label: 'Absent', type: 'number' },
  ];

  const res = await d1
    .prepare(
      `SELECT sc.class_date, sc.name, sc.status,
              COUNT(sca.id) AS invited,
              COALESCE(SUM(CASE WHEN sca.status = 'present' THEN 1 ELSE 0 END), 0) AS present,
              COALESCE(SUM(CASE WHEN sca.status = 'absent' THEN 1 ELSE 0 END), 0) AS absent
         FROM safety_classes sc
         LEFT JOIN safety_class_attendance sca ON sca.safety_class_id = sc.id
        WHERE (?1 IS NULL OR sc.class_date >= ?1)
          AND (?2 IS NULL OR sc.class_date <= ?2)
        GROUP BY sc.id
        ORDER BY sc.class_date DESC, sc.id DESC`,
    )
    .bind(q.from ?? null, q.to ?? null)
    .all<{
      class_date: string;
      name: string;
      status: string;
      invited: number;
      present: number;
      absent: number;
    }>();

  let sumInv = 0;
  let sumPres = 0;
  let sumAbs = 0;

  const rows: ReportRow[] = (res.results ?? []).map((r) => {
    const invited = Number(r.invited);
    const present = Number(r.present);
    const absent = Number(r.absent);
    sumInv += invited;
    sumPres += present;
    sumAbs += absent;
    return {
      class_date: r.class_date,
      name: r.name,
      status: r.status,
      invited,
      present,
      absent,
    };
  });

  return {
    columns,
    rows,
    totals: {
      class_date: null,
      name: 'Total',
      status: null,
      invited: sumInv,
      present: sumPres,
      absent: sumAbs,
    },
  };
}
