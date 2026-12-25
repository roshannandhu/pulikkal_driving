import { monthOf } from '@pulikkal/shared/dates';
import type {
  ClientKind,
  ConfirmItem,
  EpStf05Query,
  EpStf06Request,
  EpStf07Request,
  EpStf08Query,
  SalaryMonth,
  Staff,
  Transaction,
  User,
} from '@pulikkal/shared/types';
import type { BranchDb } from '../../db/client';
import type { IdempotencyContext } from '../../env';
import { AppError } from '../../lib/errors';
import { buildIdempotencyD1Insert, storeIdempotencySummary } from '../../lib/http';
import { uid } from '../../lib/ids';
import { nowISO, todayBusinessDate } from '../../lib/time';
import { findCategoryBySystemKey, findTransactionByUid, mapJoinedTransaction } from '../transactions/queries';
import type { JoinedTransactionDbRow } from '../transactions/queries';
import { toPublicStaff } from './mappers';
import { findStaffById, listAllStaffForSalaryOverview, type StaffDbRow } from './queries';

export interface SalaryMonthDbRow {
  id: number;
  staff_id: number;
  month: string;
  payable_paise: number;
  note: string | null;
}

function nextMonthOf(month: string): string {
  const [yStr, mStr] = month.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  if (m === 12) return `${y + 1}-01`;
  return `${y}-${String(m + 1).padStart(2, '0')}`;
}

async function listSalaryMonthRowsForStaff(
  d1: D1Database,
  staffId: number,
  fromMonth: string,
  toMonth: string,
): Promise<SalaryMonthDbRow[]> {
  const res = await d1
    .prepare(
      `SELECT id, staff_id, month, payable_paise, note
         FROM salary_months
        WHERE staff_id = ?1 AND month >= ?2 AND month <= ?3
        ORDER BY month ASC`,
    )
    .bind(staffId, fromMonth, toMonth)
    .all<SalaryMonthDbRow>();
  return res.results ?? [];
}

async function listSalaryTransactionsForStaff(
  d1: D1Database,
  staffId: number,
  fromMonth: string,
  toMonth: string,
): Promise<JoinedTransactionDbRow[]> {
  const res = await d1
    .prepare(
      `SELECT t.id, t.uid, t.type, t.category_id,
              ec.name AS cat_name, ec.type AS cat_type, ec.system_key AS cat_system_key,
              ec.active AS cat_active, ec.sort_order AS cat_sort_order,
              t.amount_paise, t.txn_date, t.method, t.note, t.bill_r2_key,
              t.staff_id, st.name AS staff_name, t.salary_kind, t.salary_month,
              t.vehicle_no, t.litres_milli, t.odometer_km, t.station,
              t.vehicle_log_id, t.job_id,
              t.created_at, t.created_by_name, t.updated_at,
              t.voided_at, t.voided_by_name, t.void_reason
         FROM transactions t
         INNER JOIN expense_categories ec ON ec.id = t.category_id
         LEFT JOIN staff st ON st.id = t.staff_id
        WHERE t.staff_id = ?1
          AND t.salary_kind IS NOT NULL
          AND t.salary_month >= ?2
          AND t.salary_month <= ?3
        ORDER BY t.txn_date DESC, t.id DESC`,
    )
    .bind(staffId, fromMonth, toMonth)
    .all<JoinedTransactionDbRow>();
  return res.results ?? [];
}

function buildSalaryMonthSummary(
  staffRow: StaffDbRow,
  month: string,
  override: SalaryMonthDbRow | undefined,
  payments: Transaction[],
): SalaryMonth {
  const payable_paise = override ? override.payable_paise : staffRow.monthly_salary_paise;
  let paid_paise = 0;
  let bonus_paise = 0;
  for (const p of payments) {
    if (p.voided_at !== null) continue;
    if (p.salary_kind === 'salary' || p.salary_kind === 'advance') {
      paid_paise += p.amount_paise;
    } else if (p.salary_kind === 'bonus') {
      bonus_paise += p.amount_paise;
    }
  }
  return {
    month,
    payable_paise,
    paid_paise,
    pending_paise: Math.max(0, payable_paise - paid_paise),
    bonus_paise,
    note: override?.note ?? null,
    payments,
  };
}

export async function getStaffSalaryYear(
  db: BranchDb,
  d1: D1Database,
  staffId: number,
  query: EpStf05Query,
): Promise<{ staff: Staff; months: SalaryMonth[] }> {
  const staffRow = await findStaffById(db, staffId);
  if (!staffRow) {
    throw new AppError('NOT_FOUND', { entity: 'staff' });
  }

  const currentMonth = monthOf(todayBusinessDate());
  const year = query.year ?? currentMonth.slice(0, 4);
  const joinMonth = staffRow.join_date ? monthOf(staffRow.join_date) : `${year}-01`;
  const joinYear = joinMonth.slice(0, 4);

  if (year < joinYear) {
    return { staff: toPublicStaff(staffRow), months: [] };
  }

  const startMonthNum = joinYear === year ? Number(joinMonth.slice(5, 7)) : 1;
  const maxAllowed = nextMonthOf(currentMonth);
  const endLimitMonth = `${year}-12` < maxAllowed ? `${year}-12` : maxAllowed;
  const endMonthNum = endLimitMonth.startsWith(`${year}-`)
    ? Number(endLimitMonth.slice(5, 7))
    : 0;

  if (endMonthNum < startMonthNum) {
    return { staff: toPublicStaff(staffRow), months: [] };
  }

  const fromMonth = `${year}-${String(startMonthNum).padStart(2, '0')}`;
  const toMonth = `${year}-${String(endMonthNum).padStart(2, '0')}`;

  const [overrideRows, txnRows] = await Promise.all([
    listSalaryMonthRowsForStaff(d1, staffId, fromMonth, toMonth),
    listSalaryTransactionsForStaff(d1, staffId, fromMonth, toMonth),
  ]);

  const overrideByMonth = new Map(overrideRows.map((r) => [r.month, r]));
  const txnsByMonth = new Map<string, Transaction[]>();
  for (const row of txnRows) {
    if (!row.salary_month) continue;
    const list = txnsByMonth.get(row.salary_month) ?? [];
    list.push(mapJoinedTransaction(row));
    txnsByMonth.set(row.salary_month, list);
  }

  const months: SalaryMonth[] = [];
  for (let m = startMonthNum; m <= endMonthNum; m += 1) {
    const monthKey = `${year}-${String(m).padStart(2, '0')}`;
    months.push(
      buildSalaryMonthSummary(
        staffRow,
        monthKey,
        overrideByMonth.get(monthKey),
        txnsByMonth.get(monthKey) ?? [],
      ),
    );
  }

  return {
    staff: toPublicStaff(staffRow),
    months,
  };
}

export async function setStaffSalaryPayable(
  db: BranchDb,
  d1: D1Database,
  actor: User,
  client: ClientKind | null,
  staffId: number,
  month: string,
  req: EpStf06Request,
): Promise<SalaryMonth> {
  const staffRow = await findStaffById(db, staffId);
  if (!staffRow) {
    throw new AppError('NOT_FOUND', { entity: 'staff' });
  }

  const trimmedNote = req.note?.trim() || null;
  if (req.payable_paise !== staffRow.monthly_salary_paise && !trimmedNote) {
    throw new AppError('VALIDATION', {
      fields: { note: 'Enter a note when changing payable from monthly salary.' },
    });
  }

  const existingOverride = await d1
    .prepare(
      'SELECT id, staff_id, month, payable_paise, note FROM salary_months WHERE staff_id = ?1 AND month = ?2 LIMIT 1',
    )
    .bind(staffId, month)
    .first<SalaryMonthDbRow>();

  const beforePayable = existingOverride
    ? existingOverride.payable_paise
    : staffRow.monthly_salary_paise;
  const at = nowISO();

  await d1.batch([
    d1
      .prepare(
        `INSERT INTO salary_months (staff_id, month, payable_paise, note, updated_at, updated_by, updated_by_name)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
         ON CONFLICT(staff_id, month) DO UPDATE SET
           payable_paise = excluded.payable_paise,
           note = excluded.note,
           updated_at = excluded.updated_at,
           updated_by = excluded.updated_by,
           updated_by_name = excluded.updated_by_name`,
      )
      .bind(staffId, month, req.payable_paise, trimmedNote, at, actor.id, actor.name),
    d1
      .prepare(
        `INSERT INTO audit_log (at, actor_id, actor_name, actor_role, action, entity, entity_id, student_id, summary, before_json, after_json, client)
         VALUES (?1, ?2, ?3, ?4, 'salary.payable_set', 'staff', ?5, NULL, ?6, ?7, ?8, ?9)`,
      )
      .bind(
        at,
        actor.id,
        actor.name,
        actor.role,
        staffId,
        `Set ${month} payable salary for ${staffRow.name}`,
        JSON.stringify({ month, payable_paise: beforePayable, note: existingOverride?.note ?? null }),
        JSON.stringify({ month, payable_paise: req.payable_paise, note: trimmedNote }),
        client,
      ),
  ]);

  const [overrideRows, txnRows] = await Promise.all([
    listSalaryMonthRowsForStaff(d1, staffId, month, month),
    listSalaryTransactionsForStaff(d1, staffId, month, month),
  ]);

  return buildSalaryMonthSummary(
    staffRow,
    month,
    overrideRows[0],
    txnRows.map(mapJoinedTransaction),
  );
}

export async function recordStaffSalaryPayment(
  db: BranchDb,
  d1: D1Database,
  actor: User,
  client: ClientKind | null,
  staffId: number,
  req: EpStf07Request,
  idem: IdempotencyContext,
): Promise<{ transaction: Transaction; month: SalaryMonth }> {
  const staffRow = await findStaffById(db, staffId);
  if (!staffRow) {
    throw new AppError('NOT_FOUND', { entity: 'staff' });
  }

  const today = todayBusinessDate();
  if (req.txn_date > today) {
    throw new AppError('VALIDATION', {
      fields: { txn_date: 'Date cannot be in the future.' },
    });
  }

  const currentMonth = monthOf(today);
  const maxMonth = nextMonthOf(currentMonth);
  const minMonth = staffRow.join_date ? monthOf(staffRow.join_date) : null;
  if ((minMonth && req.salary_month < minMonth) || req.salary_month > maxMonth) {
    throw new AppError('VALIDATION', {
      fields: {
        salary_month: 'Salary month must be between joining month and next month.',
      },
    });
  }

  const salaryCat = await findCategoryBySystemKey(d1, 'salary');
  if (!salaryCat) {
    throw new AppError('INTERNAL');
  }

  const [overrideRows, existingTxnRows] = await Promise.all([
    listSalaryMonthRowsForStaff(d1, staffId, req.salary_month, req.salary_month),
    listSalaryTransactionsForStaff(d1, staffId, req.salary_month, req.salary_month),
  ]);
  const existingOverride = overrideRows[0];
  const currentSummary = buildSalaryMonthSummary(
    staffRow,
    req.salary_month,
    existingOverride,
    existingTxnRows.map(mapJoinedTransaction),
  );

  const confirmItems: ConfirmItem[] = [];
  if (staffRow.active !== 1 && !req.confirm?.includes('STAFF_INACTIVE')) {
    confirmItems.push({
      code: 'STAFF_INACTIVE',
      message: `${staffRow.name} is marked inactive. Continue with this payment?`,
    });
  }
  if (
    req.salary_kind !== 'bonus' &&
    currentSummary.paid_paise + req.amount_paise > currentSummary.payable_paise &&
    !req.confirm?.includes('SALARY_EXCEEDS_PAYABLE')
  ) {
    confirmItems.push({
      code: 'SALARY_EXCEEDS_PAYABLE',
      message: `This will make paid exceed payable (${currentSummary.payable_paise} paise) for ${req.salary_month}.`,
      data: {
        payable_paise: currentSummary.payable_paise,
        paid_paise: currentSummary.paid_paise,
        new_paid_paise: currentSummary.paid_paise + req.amount_paise,
      },
    });
  }
  if (confirmItems.length > 0) {
    throw new AppError('CONFIRM_REQUIRED', { confirm: confirmItems });
  }

  const txnUid = uid();
  const at = nowISO();
  const note = req.note?.trim() || null;

  const statements: D1PreparedStatement[] = [];
  if (req.salary_kind === 'salary' || req.salary_kind === 'advance') {
    statements.push(
      d1
        .prepare(
          `INSERT INTO salary_months (staff_id, month, payable_paise, note, updated_at, updated_by, updated_by_name)
           VALUES (?1, ?2, ?3, NULL, ?4, ?5, ?6)
           ON CONFLICT(staff_id, month) DO NOTHING`,
        )
        .bind(staffId, req.salary_month, staffRow.monthly_salary_paise, at, actor.id, actor.name),
    );
  }

  statements.push(
    d1
      .prepare(
        `INSERT INTO transactions (
           uid, type, category_id, amount_paise, txn_date, method, note,
           staff_id, salary_kind, salary_month,
           created_at, created_by, created_by_name
         ) VALUES (?1, 'expense', ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)`,
      )
      .bind(
        txnUid,
        salaryCat.id,
        req.amount_paise,
        req.txn_date,
        req.method,
        note,
        staffId,
        req.salary_kind,
        req.salary_month,
        at,
        actor.id,
        actor.name,
      ),
    d1
      .prepare(
        `INSERT INTO audit_log (at, actor_id, actor_name, actor_role, action, entity, entity_id, student_id, summary, before_json, after_json, client)
         VALUES (?1, ?2, ?3, ?4, 'salary.payment', 'transactions', (SELECT id FROM transactions WHERE uid = ?5), NULL, ?6, NULL, ?7, ?8)`,
      )
      .bind(
        at,
        actor.id,
        actor.name,
        actor.role,
        txnUid,
        `Paid ${req.salary_kind} to ${staffRow.name} for ${req.salary_month}`,
        JSON.stringify({
          staff_id: staffId,
          salary_kind: req.salary_kind,
          salary_month: req.salary_month,
          amount_paise: req.amount_paise,
        }),
        client,
      ),
    buildIdempotencyD1Insert(d1, idem, actor.id, txnUid, at),
  );

  await d1.batch(statements);

  const [createdRow, nextOverrideRows, nextTxnRows] = await Promise.all([
    findTransactionByUid(d1, txnUid),
    listSalaryMonthRowsForStaff(d1, staffId, req.salary_month, req.salary_month),
    listSalaryTransactionsForStaff(d1, staffId, req.salary_month, req.salary_month),
  ]);

  if (!createdRow) throw new AppError('INTERNAL');
  const response = {
    transaction: mapJoinedTransaction(createdRow),
    month: buildSalaryMonthSummary(
      staffRow,
      req.salary_month,
      nextOverrideRows[0],
      nextTxnRows.map(mapJoinedTransaction),
    ),
  };
  await storeIdempotencySummary(d1, idem, response, 200);
  return response;
}

export async function getSalaryOverview(d1: D1Database, query: EpStf08Query) {
  const month = query.month ?? monthOf(todayBusinessDate());

  const [staffRows, overrideRes, paidRes] = await Promise.all([
    listAllStaffForSalaryOverview(d1, month),
    d1
      .prepare('SELECT staff_id, payable_paise FROM salary_months WHERE month = ?1')
      .bind(month)
      .all<{ staff_id: number; payable_paise: number }>(),
    d1
      .prepare(
        `SELECT staff_id,
                COALESCE(SUM(CASE WHEN salary_kind IN ('salary','advance') THEN amount_paise ELSE 0 END), 0) AS paid_paise,
                COALESCE(SUM(CASE WHEN salary_kind = 'bonus' THEN amount_paise ELSE 0 END), 0) AS bonus_paise
           FROM transactions
          WHERE voided_at IS NULL
            AND salary_month = ?1
            AND staff_id IS NOT NULL
          GROUP BY staff_id`,
      )
      .bind(month)
      .all<{ staff_id: number; paid_paise: number; bonus_paise: number }>(),
  ]);

  const overrideMap = new Map(
    (overrideRes.results ?? []).map((r) => [r.staff_id, Number(r.payable_paise)]),
  );
  const paidMap = new Map(
    (paidRes.results ?? []).map((r) => [
      r.staff_id,
      { paid_paise: Number(r.paid_paise), bonus_paise: Number(r.bonus_paise) },
    ]),
  );

  let totalPayable = 0;
  let totalPaid = 0;
  let totalPending = 0;
  let totalBonus = 0;

  const items = staffRows.map((row) => {
    const payable_paise = overrideMap.get(row.id) ?? row.monthly_salary_paise;
    const paid = paidMap.get(row.id) ?? { paid_paise: 0, bonus_paise: 0 };
    const pending_paise = Math.max(0, payable_paise - paid.paid_paise);

    totalPayable += payable_paise;
    totalPaid += paid.paid_paise;
    totalPending += pending_paise;
    totalBonus += paid.bonus_paise;

    return {
      staff: toPublicStaff(row),
      payable_paise,
      paid_paise: paid.paid_paise,
      pending_paise,
      bonus_paise: paid.bonus_paise,
    };
  });

  return {
    month,
    items,
    totals: {
      payable_paise: totalPayable,
      paid_paise: totalPaid,
      pending_paise: totalPending,
      bonus_paise: totalBonus,
    },
  };
}
