import type { Job, JobStatus } from '@pulikkal/shared/types';
import { escapeLike } from '../../lib/http';
import type { JoinedTransactionDbRow } from '../transactions/queries';

export interface PaperworkJobDbRow {
  id: number;
  uid: string;
  customer_name: string;
  phone: string;
  vehicle_no: string | null;
  kind: string;
  agreed_fee_paise: number;
  status: string;
  cancel_reason: string | null;
  received_on: string;
  note: string | null;
  created_at: string;
  created_by_name: string;
  updated_at: string | null;
  paid_paise?: number;
}

export function mapJobRow(row: PaperworkJobDbRow, paidPaise?: number): Job {
  const agreed = Number(row.agreed_fee_paise);
  const paid = paidPaise !== undefined ? Number(paidPaise) : Number(row.paid_paise ?? 0);
  const status = row.status as JobStatus;
  return {
    id: row.id,
    customer_name: row.customer_name,
    phone: row.phone,
    vehicle_no: row.vehicle_no,
    kind: row.kind,
    agreed_fee_paise: agreed,
    paid_paise: paid,
    balance_paise: status === 'cancelled' ? 0 : Math.max(0, agreed - paid),
    status,
    cancel_reason: row.cancel_reason,
    received_on: row.received_on,
    note: row.note,
    created_at: row.created_at,
    created_by_name: row.created_by_name,
    updated_at: row.updated_at,
  };
}

export interface JobListFilters {
  status?: string;
  kind?: string;
  from?: string;
  to?: string;
  q?: string;
}

export async function listJobsWithTotals(
  d1: D1Database,
  filters: JobListFilters,
  limit: number,
  offset: number,
) {
  const status = filters.status ?? null;
  const kind = filters.kind ?? null;
  const fromDate = filters.from ?? null;
  const toDate = filters.to ?? null;

  const rawQ = filters.q?.trim() ?? '';
  const hasQ = rawQ.length > 0 ? 1 : 0;
  const namePattern = rawQ ? `%${escapeLike(rawQ.toLowerCase())}%` : null;
  const digits = /^[\d\s+]+$/.test(rawQ) ? rawQ.replace(/\D/g, '') : '';
  const phonePattern = digits.length > 0 ? `%${escapeLike(digits)}%` : null;
  const vehClean = rawQ.replace(/\s+/g, '').toUpperCase();
  const vehiclePattern = vehClean.length > 0 ? `%${escapeLike(vehClean)}%` : null;

  const allRes = await d1
    .prepare(
      `SELECT j.id, j.uid, j.customer_name, j.phone, j.vehicle_no, j.kind,
              j.agreed_fee_paise, j.status, j.cancel_reason, j.received_on, j.note,
              j.created_at, j.created_by_name, j.updated_at,
              COALESCE(SUM(CASE WHEN t.voided_at IS NULL THEN t.amount_paise ELSE 0 END), 0) AS paid_paise
         FROM paperwork_jobs j
         LEFT JOIN transactions t ON t.job_id = j.id
        WHERE (?1 IS NULL OR j.status = ?1)
          AND (?2 IS NULL OR j.kind = ?2)
          AND (?3 IS NULL OR j.received_on >= ?3)
          AND (?4 IS NULL OR j.received_on <= ?4)
          AND (?5 = 0 OR (
            LOWER(j.customer_name) LIKE ?6 ESCAPE '\\' OR
            (?7 IS NOT NULL AND j.phone LIKE ?7 ESCAPE '\\') OR
            (?8 IS NOT NULL AND COALESCE(j.vehicle_no, '') LIKE ?8 ESCAPE '\\')
          ))
        GROUP BY j.id
        ORDER BY j.received_on DESC, j.id DESC`,
    )
    .bind(status, kind, fromDate, toDate, hasQ, namePattern, phonePattern, vehiclePattern)
    .all<PaperworkJobDbRow>();

  const mappedAll = (allRes.results ?? []).map((row) => mapJobRow(row));
  let agreed_paise = 0;
  let paid_paise = 0;
  let balance_paise = 0;
  for (const job of mappedAll) {
    paid_paise += job.paid_paise;
    if (job.status !== 'cancelled') {
      agreed_paise += job.agreed_fee_paise;
      balance_paise += job.balance_paise;
    }
  }

  const page = mappedAll.slice(offset, offset + limit);
  const nextOffset = offset + page.length;

  return {
    items: page,
    next_cursor: nextOffset < mappedAll.length ? String(nextOffset) : null,
    totals: {
      count: mappedAll.length,
      agreed_paise,
      paid_paise,
      balance_paise,
    },
  };
}

export async function findJobById(d1: D1Database, id: number): Promise<PaperworkJobDbRow | null> {
  return d1
    .prepare(
      `SELECT j.id, j.uid, j.customer_name, j.phone, j.vehicle_no, j.kind,
              j.agreed_fee_paise, j.status, j.cancel_reason, j.received_on, j.note,
              j.created_at, j.created_by_name, j.updated_at,
              COALESCE(SUM(CASE WHEN t.voided_at IS NULL THEN t.amount_paise ELSE 0 END), 0) AS paid_paise
         FROM paperwork_jobs j
         LEFT JOIN transactions t ON t.job_id = j.id
        WHERE j.id = ?1
        GROUP BY j.id
        LIMIT 1`,
    )
    .bind(id)
    .first<PaperworkJobDbRow>();
}

export async function findJobByUid(d1: D1Database, jobUid: string): Promise<PaperworkJobDbRow | null> {
  return d1
    .prepare(
      `SELECT j.id, j.uid, j.customer_name, j.phone, j.vehicle_no, j.kind,
              j.agreed_fee_paise, j.status, j.cancel_reason, j.received_on, j.note,
              j.created_at, j.created_by_name, j.updated_at,
              COALESCE(SUM(CASE WHEN t.voided_at IS NULL THEN t.amount_paise ELSE 0 END), 0) AS paid_paise
         FROM paperwork_jobs j
         LEFT JOIN transactions t ON t.job_id = j.id
        WHERE j.uid = ?1
        GROUP BY j.id
        LIMIT 1`,
    )
    .bind(jobUid)
    .first<PaperworkJobDbRow>();
}

export async function listJobPayments(
  d1: D1Database,
  jobId: number,
): Promise<JoinedTransactionDbRow[]> {
  const res = await d1
    .prepare(
      `SELECT t.id, t.uid, t.type, t.category_id,
              ec.name AS cat_name, ec.type AS cat_type, ec.system_key AS cat_system_key,
              ec.active AS cat_active, ec.sort_order AS cat_sort_order,
              t.amount_paise, t.txn_date, t.method, t.note, t.bill_r2_key,
              t.staff_id, NULL AS staff_name, t.salary_kind, t.salary_month,
              t.vehicle_no, t.litres_milli, t.odometer_km, t.station,
              t.vehicle_log_id, t.job_id,
              t.created_at, t.created_by_name, t.updated_at,
              t.voided_at, t.voided_by_name, t.void_reason
         FROM transactions t
         INNER JOIN expense_categories ec ON ec.id = t.category_id
        WHERE t.job_id = ?1
        ORDER BY t.txn_date DESC, t.id DESC`,
    )
    .bind(jobId)
    .all<JoinedTransactionDbRow>();
  return res.results ?? [];
}
