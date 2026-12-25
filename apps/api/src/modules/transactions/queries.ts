import type { Transaction, TransactionLink } from '@pulikkal/shared/types';
import { escapeLike } from '../../lib/http';

export interface CategoryDbRow {
  id: number;
  name: string;
  type: string;
  system_key: string | null;
  active: number;
  sort_order: number;
}

export interface JoinedTransactionDbRow {
  id: number;
  uid: string;
  type: string;
  category_id: number;
  cat_name: string;
  cat_type: string;
  cat_system_key: string | null;
  cat_active: number;
  cat_sort_order: number;
  amount_paise: number;
  txn_date: string;
  method: string;
  note: string | null;
  bill_r2_key: string | null;
  staff_id: number | null;
  staff_name: string | null;
  salary_kind: string | null;
  salary_month: string | null;
  vehicle_no: string | null;
  litres_milli: number | null;
  odometer_km: number | null;
  station: string | null;
  vehicle_log_id: number | null;
  job_id: number | null;
  created_at: string;
  created_by_name: string;
  updated_at: string | null;
  voided_at: string | null;
  voided_by_name: string | null;
  void_reason: string | null;
}

export function mapCategoryRow(row: CategoryDbRow) {
  return {
    id: row.id,
    name: row.name,
    type: row.type as 'expense' | 'income',
    system_key: (row.system_key as 'salary' | 'petrol' | 'vehicle' | 'paperwork' | null) ?? null,
    active: row.active === 1,
    sort_order: row.sort_order,
  };
}

export function mapJoinedTransaction(row: JoinedTransactionDbRow): Transaction {
  let link: TransactionLink | null = null;
  if (row.vehicle_log_id !== null) {
    link = { kind: 'vehicle_log', id: row.vehicle_log_id };
  } else if (row.job_id !== null) {
    link = { kind: 'job', id: row.job_id };
  }

  return {
    id: row.id,
    type: row.type as 'expense' | 'income',
    category: {
      id: row.category_id,
      name: row.cat_name,
      type: row.cat_type as 'expense' | 'income',
      system_key:
        (row.cat_system_key as 'salary' | 'petrol' | 'vehicle' | 'paperwork' | null) ?? null,
      active: row.cat_active === 1,
      sort_order: row.cat_sort_order,
    },
    amount_paise: row.amount_paise,
    txn_date: row.txn_date,
    method: row.method as Transaction['method'],
    note: row.note,
    bill_key: row.bill_r2_key,
    staff:
      row.staff_id !== null && row.staff_name !== null
        ? { id: row.staff_id, name: row.staff_name }
        : null,
    salary_kind: (row.salary_kind as Transaction['salary_kind']) ?? null,
    salary_month: row.salary_month,
    vehicle_no: row.vehicle_no,
    litres_milli: row.litres_milli,
    odometer_km: row.odometer_km,
    station: row.station,
    created_at: row.created_at,
    created_by_name: row.created_by_name,
    updated_at: row.updated_at,
    voided_at: row.voided_at,
    voided_by_name: row.voided_by_name,
    void_reason: row.void_reason,
    link,
  };
}

export interface TransactionFilters {
  type?: string;
  categoryId?: number;
  from?: string;
  to?: string;
  staffId?: number;
  vehicleNo?: string;
  voided: 'yes' | 'no' | 'all';
  q?: string;
}

export async function listTransactionsWithTotals(
  d1: D1Database,
  filters: TransactionFilters,
  limit: number,
  offset: number,
) {
  const type = filters.type ?? null;
  const categoryId = filters.categoryId ?? null;
  const fromDate = filters.from ?? null;
  const toDate = filters.to ?? null;
  const staffId = filters.staffId ?? null;
  const vehicleNo = filters.vehicleNo ?? null;
  const voided = filters.voided;
  const qPattern =
    filters.q && filters.q.trim().length > 0
      ? `%${escapeLike(filters.q.trim().toLowerCase())}%`
      : null;

  const totalsRow = await d1
    .prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN t.voided_at IS NULL AND t.type = 'expense' THEN t.amount_paise ELSE 0 END), 0) AS expense_paise,
         COALESCE(SUM(CASE WHEN t.voided_at IS NULL AND t.type = 'income' THEN t.amount_paise ELSE 0 END), 0) AS income_paise,
         COUNT(*) AS count
         FROM transactions t
         INNER JOIN expense_categories ec ON ec.id = t.category_id
         LEFT JOIN staff st ON st.id = t.staff_id
        WHERE (?1 IS NULL OR t.type = ?1)
          AND (?2 IS NULL OR t.category_id = ?2)
          AND (?3 IS NULL OR t.txn_date >= ?3)
          AND (?4 IS NULL OR t.txn_date <= ?4)
          AND (?5 IS NULL OR t.staff_id = ?5)
          AND (?6 IS NULL OR t.vehicle_no = ?6)
          AND (?7 = 'all' OR (?7 = 'yes' AND t.voided_at IS NOT NULL) OR (?7 = 'no' AND t.voided_at IS NULL))
          AND (?8 IS NULL OR (
            LOWER(COALESCE(t.note, '')) LIKE ?8 ESCAPE '\\' OR
            LOWER(ec.name) LIKE ?8 ESCAPE '\\' OR
            LOWER(COALESCE(t.vehicle_no, '')) LIKE ?8 ESCAPE '\\' OR
            LOWER(COALESCE(t.station, '')) LIKE ?8 ESCAPE '\\' OR
            LOWER(COALESCE(st.name, '')) LIKE ?8 ESCAPE '\\'
          ))`,
    )
    .bind(type, categoryId, fromDate, toDate, staffId, vehicleNo, voided, qPattern)
    .first<{ expense_paise: number; income_paise: number; count: number }>();

  const rowsRes = await d1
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
        WHERE (?1 IS NULL OR t.type = ?1)
          AND (?2 IS NULL OR t.category_id = ?2)
          AND (?3 IS NULL OR t.txn_date >= ?3)
          AND (?4 IS NULL OR t.txn_date <= ?4)
          AND (?5 IS NULL OR t.staff_id = ?5)
          AND (?6 IS NULL OR t.vehicle_no = ?6)
          AND (?7 = 'all' OR (?7 = 'yes' AND t.voided_at IS NOT NULL) OR (?7 = 'no' AND t.voided_at IS NULL))
          AND (?8 IS NULL OR (
            LOWER(COALESCE(t.note, '')) LIKE ?8 ESCAPE '\\' OR
            LOWER(ec.name) LIKE ?8 ESCAPE '\\' OR
            LOWER(COALESCE(t.vehicle_no, '')) LIKE ?8 ESCAPE '\\' OR
            LOWER(COALESCE(t.station, '')) LIKE ?8 ESCAPE '\\' OR
            LOWER(COALESCE(st.name, '')) LIKE ?8 ESCAPE '\\'
          ))
        ORDER BY t.txn_date DESC, t.id DESC
        LIMIT ?9 OFFSET ?10`,
    )
    .bind(type, categoryId, fromDate, toDate, staffId, vehicleNo, voided, qPattern, limit, offset)
    .all<JoinedTransactionDbRow>();

  const rows = rowsRes.results ?? [];
  const totalCount = Number(totalsRow?.count ?? 0);
  const nextOffset = offset + rows.length;

  return {
    items: rows.map(mapJoinedTransaction),
    next_cursor: nextOffset < totalCount ? String(nextOffset) : null,
    totals: {
      expense_paise: Number(totalsRow?.expense_paise ?? 0),
      income_paise: Number(totalsRow?.income_paise ?? 0),
      count: totalCount,
    },
  };
}

export async function findTransactionById(
  d1: D1Database,
  id: number,
): Promise<JoinedTransactionDbRow | null> {
  return d1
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
        WHERE t.id = ?1
        LIMIT 1`,
    )
    .bind(id)
    .first<JoinedTransactionDbRow>();
}

export async function findTransactionByUid(
  d1: D1Database,
  txnUid: string,
): Promise<JoinedTransactionDbRow | null> {
  return d1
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
        WHERE t.uid = ?1
        LIMIT 1`,
    )
    .bind(txnUid)
    .first<JoinedTransactionDbRow>();
}

export async function findCategoryById(d1: D1Database, id: number): Promise<CategoryDbRow | null> {
  return d1
    .prepare(
      `SELECT id, name, type, system_key, active, sort_order
         FROM expense_categories
        WHERE id = ?1
        LIMIT 1`,
    )
    .bind(id)
    .first<CategoryDbRow>();
}

export async function findCategoryBySystemKey(
  d1: D1Database,
  systemKey: 'salary' | 'petrol' | 'vehicle' | 'paperwork',
): Promise<CategoryDbRow | null> {
  return d1
    .prepare(
      `SELECT id, name, type, system_key, active, sort_order
         FROM expense_categories
        WHERE system_key = ?1
        LIMIT 1`,
    )
    .bind(systemKey)
    .first<CategoryDbRow>();
}

export async function listCategories(
  d1: D1Database,
  activeFilter: number | null,
): Promise<CategoryDbRow[]> {
  const res = await d1
    .prepare(
      `SELECT id, name, type, system_key, active, sort_order
         FROM expense_categories
        WHERE (?1 IS NULL OR active = ?1)
        ORDER BY type ASC, sort_order ASC, id ASC`,
    )
    .bind(activeFilter)
    .all<CategoryDbRow>();
  return res.results ?? [];
}

export async function getLatestVehicleOdometer(
  d1: D1Database,
  vehicleNo: string,
  excludeId?: number,
): Promise<{ odometer_km: number; txn_date: string } | null> {
  return d1
    .prepare(
      `SELECT odometer_km, txn_date
         FROM transactions
        WHERE voided_at IS NULL
          AND vehicle_no = ?1
          AND odometer_km IS NOT NULL
          AND (?2 IS NULL OR id <> ?2)
        ORDER BY txn_date DESC, id DESC
        LIMIT 1`,
    )
    .bind(vehicleNo, excludeId ?? null)
    .first<{ odometer_km: number; txn_date: string }>();
}

export async function listPetrolVehicles(d1: D1Database) {
  const res = await d1
    .prepare(
      `SELECT t.vehicle_no, t.odometer_km, t.txn_date, t.id
         FROM transactions t
         INNER JOIN expense_categories ec ON ec.id = t.category_id
        WHERE t.voided_at IS NULL
          AND ec.system_key = 'petrol'
          AND t.vehicle_no IS NOT NULL
        ORDER BY t.vehicle_no ASC, t.txn_date DESC, t.id DESC`,
    )
    .all<{ vehicle_no: string; odometer_km: number | null; txn_date: string; id: number }>();

  const map = new Map<
    string,
    { vehicle_no: string; last_odometer_km: number | null; last_date: string }
  >();
  for (const row of res.results ?? []) {
    const existing = map.get(row.vehicle_no);
    if (!existing) {
      map.set(row.vehicle_no, {
        vehicle_no: row.vehicle_no,
        last_odometer_km: row.odometer_km,
        last_date: row.txn_date,
      });
    } else if (existing.last_odometer_km === null && row.odometer_km !== null) {
      existing.last_odometer_km = row.odometer_km;
    }
  }
  return Array.from(map.values());
}
