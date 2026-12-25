import type {
  Vehicle,
  VehicleLog,
  VehicleLogTotals,
} from '@pulikkal/shared/types';
import type { JoinedTransactionDbRow } from '../transactions/queries';

export interface VehicleLogDbRow {
  id: number;
  uid: string;
  log_date: string;
  vehicle_no: string;
  driver_staff_id: number;
  driver_name: string;
  start_km: number;
  end_km: number;
  fuel: string;
  note: string | null;
  created_at: string;
  created_by_name: string;
  voided_at: string | null;
  voided_by_name: string | null;
  void_reason: string | null;
}

export interface VehicleLogFilters {
  from?: string;
  to?: string;
  vehicleNo?: string;
  driverStaffId?: number;
  voided: 'yes' | 'no' | 'all';
}

export async function getLatestVehicleLogForPicker(
  d1: D1Database,
  vehicleNos: readonly string[],
): Promise<Map<string, { last_end_km: number; last_date: string }>> {
  const map = new Map<string, { last_end_km: number; last_date: string }>();
  if (vehicleNos.length === 0) return map;

  const res = await d1
    .prepare(
      `SELECT vehicle_no, end_km, log_date
         FROM vehicle_logs
        WHERE voided_at IS NULL
        ORDER BY log_date DESC, id DESC`,
    )
    .all<{ vehicle_no: string; end_km: number; log_date: string }>();

  for (const row of res.results ?? []) {
    if (!map.has(row.vehicle_no)) {
      map.set(row.vehicle_no, {
        last_end_km: Number(row.end_km),
        last_date: row.log_date,
      });
    }
  }
  return map;
}

export async function findLatestEntryBeforeDate(
  d1: D1Database,
  vehicleNo: string,
  beforeDate: string,
): Promise<{ end_km: number; log_date: string } | null> {
  return d1
    .prepare(
      `SELECT end_km, log_date
         FROM vehicle_logs
        WHERE voided_at IS NULL
          AND vehicle_no = ?1
          AND log_date < ?2
        ORDER BY log_date DESC, id DESC
        LIMIT 1`,
    )
    .bind(vehicleNo, beforeDate)
    .first<{ end_km: number; log_date: string }>();
}

export async function findActiveVehicleLogByDay(
  d1: D1Database,
  vehicleNo: string,
  logDate: string,
): Promise<{ id: number } | null> {
  return d1
    .prepare(
      `SELECT id
         FROM vehicle_logs
        WHERE voided_at IS NULL
          AND vehicle_no = ?1
          AND log_date = ?2
        LIMIT 1`,
    )
    .bind(vehicleNo, logDate)
    .first<{ id: number }>();
}

export async function findVehicleLogById(
  d1: D1Database,
  id: number,
): Promise<VehicleLogDbRow | null> {
  return d1
    .prepare(
      `SELECT vl.id, vl.uid, vl.log_date, vl.vehicle_no,
              vl.driver_staff_id, st.name AS driver_name,
              vl.start_km, vl.end_km, vl.fuel, vl.note,
              vl.created_at, vl.created_by_name,
              vl.voided_at, vl.voided_by_name, vl.void_reason
         FROM vehicle_logs vl
         INNER JOIN staff st ON st.id = vl.driver_staff_id
        WHERE vl.id = ?1
        LIMIT 1`,
    )
    .bind(id)
    .first<VehicleLogDbRow>();
}

export async function findVehicleLogByUid(
  d1: D1Database,
  logUid: string,
): Promise<VehicleLogDbRow | null> {
  return d1
    .prepare(
      `SELECT vl.id, vl.uid, vl.log_date, vl.vehicle_no,
              vl.driver_staff_id, st.name AS driver_name,
              vl.start_km, vl.end_km, vl.fuel, vl.note,
              vl.created_at, vl.created_by_name,
              vl.voided_at, vl.voided_by_name, vl.void_reason
         FROM vehicle_logs vl
         INNER JOIN staff st ON st.id = vl.driver_staff_id
        WHERE vl.uid = ?1
        LIMIT 1`,
    )
    .bind(logUid)
    .first<VehicleLogDbRow>();
}

export async function listLinkedTransactionsForLog(
  d1: D1Database,
  logId: number,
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
        WHERE t.vehicle_log_id = ?1
        ORDER BY t.id ASC`,
    )
    .bind(logId)
    .all<JoinedTransactionDbRow>();
  return res.results ?? [];
}

export function buildVehicleLogEntity(
  row: VehicleLogDbRow,
  linkedTxns: readonly JoinedTransactionDbRow[],
  vehicleLabelMap: ReadonlyMap<string, string>,
): VehicleLog {
  let fuelEntry: VehicleLog['fuel_entry'] = null;
  const otherExpenses: VehicleLog['other_expenses'] = [];

  for (const tx of linkedTxns) {
    if (tx.cat_system_key === 'petrol') {
      fuelEntry = {
        amount_paise: Number(tx.amount_paise),
        litres_milli: Number(tx.litres_milli ?? 0),
        method: tx.method as NonNullable<VehicleLog['fuel_entry']>['method'],
        station: tx.station,
      };
    } else if (tx.cat_system_key === 'vehicle') {
      otherExpenses.push({
        amount_paise: Number(tx.amount_paise),
        note: tx.note ?? '',
        method: tx.method as VehicleLog['other_expenses'][number]['method'],
      });
    }
  }

  const totalPaise =
    (fuelEntry?.amount_paise ?? 0) +
    otherExpenses.reduce((sum, e) => sum + e.amount_paise, 0);

  return {
    id: row.id,
    log_date: row.log_date,
    vehicle: {
      vehicle_no: row.vehicle_no,
      label: vehicleLabelMap.get(row.vehicle_no) ?? row.vehicle_no,
    },
    driver: {
      id: row.driver_staff_id,
      name: row.driver_name,
    },
    start_km: Number(row.start_km),
    end_km: Number(row.end_km),
    km: Number(row.end_km) - Number(row.start_km),
    fuel: row.fuel as VehicleLog['fuel'],
    fuel_entry: fuelEntry,
    other_expenses: otherExpenses,
    total_paise: totalPaise,
    note: row.note,
    created_at: row.created_at,
    created_by_name: row.created_by_name,
    voided_at: row.voided_at,
    voided_by_name: row.voided_by_name,
    void_reason: row.void_reason,
  };
}

function finalizeTotals(acc: {
  entries: number;
  km: number;
  fuel_paise: number;
  litres_milli: number;
  other_paise: number;
}): VehicleLogTotals {
  const total_paise = acc.fuel_paise + acc.other_paise;
  return {
    entries: acc.entries,
    km: acc.km,
    fuel_paise: acc.fuel_paise,
    litres_milli: acc.litres_milli,
    other_paise: acc.other_paise,
    total_paise,
    cost_per_km_paise: acc.km > 0 ? Math.round(total_paise / acc.km) : null,
  };
}

export async function queryVehicleLogListAndBreakdowns(
  d1: D1Database,
  filters: VehicleLogFilters,
  vehiclesList: readonly Vehicle[],
  includeBreakdowns: boolean,
  limit: number,
  offset: number,
) {
  const fromDate = filters.from ?? null;
  const toDate = filters.to ?? null;
  const vehicleNo = filters.vehicleNo ?? null;
  const driverStaffId = filters.driverStaffId ?? null;
  const voided = filters.voided;

  const vehicleLabelMap = new Map(vehiclesList.map((v) => [v.vehicle_no, v.label]));

  const allFilteredRes = await d1
    .prepare(
      `SELECT vl.id, vl.uid, vl.log_date, vl.vehicle_no,
              vl.driver_staff_id, st.name AS driver_name,
              vl.start_km, vl.end_km, vl.fuel, vl.note,
              vl.created_at, vl.created_by_name,
              vl.voided_at, vl.voided_by_name, vl.void_reason,
              COALESCE(SUM(CASE WHEN ec.system_key = 'petrol' THEN t.amount_paise ELSE 0 END), 0) AS fuel_paise,
              COALESCE(SUM(CASE WHEN ec.system_key = 'petrol' THEN COALESCE(t.litres_milli, 0) ELSE 0 END), 0) AS litres_milli,
              COALESCE(SUM(CASE WHEN ec.system_key = 'vehicle' THEN t.amount_paise ELSE 0 END), 0) AS other_paise
         FROM vehicle_logs vl
         INNER JOIN staff st ON st.id = vl.driver_staff_id
         LEFT JOIN transactions t ON t.vehicle_log_id = vl.id
         LEFT JOIN expense_categories ec ON ec.id = t.category_id
        WHERE (?1 IS NULL OR vl.log_date >= ?1)
          AND (?2 IS NULL OR vl.log_date <= ?2)
          AND (?3 IS NULL OR vl.vehicle_no = ?3)
          AND (?4 IS NULL OR vl.driver_staff_id = ?4)
          AND (?5 = 'all' OR (?5 = 'yes' AND vl.voided_at IS NOT NULL) OR (?5 = 'no' AND vl.voided_at IS NULL))
        GROUP BY vl.id
        ORDER BY vl.log_date DESC, vl.id DESC`,
    )
    .bind(fromDate, toDate, vehicleNo, driverStaffId, voided)
    .all<
      VehicleLogDbRow & {
        fuel_paise: number;
        litres_milli: number;
        other_paise: number;
      }
    >();

  const allRows = allFilteredRes.results ?? [];
  const totalAcc = { entries: 0, km: 0, fuel_paise: 0, litres_milli: 0, other_paise: 0 };
  const byVehicleAcc = new Map<
    string,
    { vehicle_no: string; label: string; entries: number; km: number; fuel_paise: number; litres_milli: number; other_paise: number }
  >();
  const byDriverAcc = new Map<
    number,
    { id: number; name: string; entries: number; km: number; fuel_paise: number; litres_milli: number; other_paise: number }
  >();

  for (const r of allRows) {
    if (r.voided_at !== null) continue;
    const km = Number(r.end_km) - Number(r.start_km);
    const fuelP = Number(r.fuel_paise);
    const litresM = Number(r.litres_milli);
    const otherP = Number(r.other_paise);

    totalAcc.entries += 1;
    totalAcc.km += km;
    totalAcc.fuel_paise += fuelP;
    totalAcc.litres_milli += litresM;
    totalAcc.other_paise += otherP;

    if (includeBreakdowns) {
      const vEntry = byVehicleAcc.get(r.vehicle_no) ?? {
        vehicle_no: r.vehicle_no,
        label: vehicleLabelMap.get(r.vehicle_no) ?? r.vehicle_no,
        entries: 0,
        km: 0,
        fuel_paise: 0,
        litres_milli: 0,
        other_paise: 0,
      };
      vEntry.entries += 1;
      vEntry.km += km;
      vEntry.fuel_paise += fuelP;
      vEntry.litres_milli += litresM;
      vEntry.other_paise += otherP;
      byVehicleAcc.set(r.vehicle_no, vEntry);

      const dEntry = byDriverAcc.get(r.driver_staff_id) ?? {
        id: r.driver_staff_id,
        name: r.driver_name,
        entries: 0,
        km: 0,
        fuel_paise: 0,
        litres_milli: 0,
        other_paise: 0,
      };
      dEntry.entries += 1;
      dEntry.km += km;
      dEntry.fuel_paise += fuelP;
      dEntry.litres_milli += litresM;
      dEntry.other_paise += otherP;
      byDriverAcc.set(r.driver_staff_id, dEntry);
    }
  }

  const pageRows = allRows.slice(offset, offset + limit);
  const pageTxnsByLog = new Map<number, JoinedTransactionDbRow[]>();

  if (pageRows.length > 0) {
    const pageIdSet = new Set(pageRows.map((r) => r.id));
    let minDate = pageRows[0].log_date;
    let maxDate = pageRows[0].log_date;
    for (const r of pageRows) {
      if (r.log_date < minDate) minDate = r.log_date;
      if (r.log_date > maxDate) maxDate = r.log_date;
    }

    const txRes = await d1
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
          WHERE t.vehicle_log_id IS NOT NULL
            AND t.txn_date >= ?1
            AND t.txn_date <= ?2
          ORDER BY t.id ASC`,
      )
      .bind(minDate, maxDate)
      .all<JoinedTransactionDbRow>();

    for (const tx of txRes.results ?? []) {
      if (tx.vehicle_log_id === null || !pageIdSet.has(tx.vehicle_log_id)) continue;
      const list = pageTxnsByLog.get(tx.vehicle_log_id) ?? [];
      list.push(tx);
      pageTxnsByLog.set(tx.vehicle_log_id, list);
    }
  }

  const items = pageRows.map((row) =>
    buildVehicleLogEntity(row, pageTxnsByLog.get(row.id) ?? [], vehicleLabelMap),
  );
  const nextOffset = offset + pageRows.length;

  return {
    items,
    next_cursor: nextOffset < allRows.length ? String(nextOffset) : null,
    totals: finalizeTotals(totalAcc),
    by_vehicle: includeBreakdowns
      ? Array.from(byVehicleAcc.values())
          .sort((a, b) => a.vehicle_no.localeCompare(b.vehicle_no))
          .map((v) => ({
            vehicle: { vehicle_no: v.vehicle_no, label: v.label },
            ...finalizeTotals(v),
          }))
      : null,
    by_driver: includeBreakdowns
      ? Array.from(byDriverAcc.values())
          .sort((a, b) => a.name.localeCompare(b.name))
          .map((d) => ({
            driver: { id: d.id, name: d.name },
            ...finalizeTotals(d),
          }))
      : null,
  };
}
