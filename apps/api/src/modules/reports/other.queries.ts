import type { EpRep01Query, ReportColumn, ReportRow } from '@pulikkal/shared/types';
import type { BranchDb } from '../../db/client';
import { getBranchSettings } from '../settings/service';
import type { BuiltReport } from './queries';

export async function buildOtherIncomeReport(d1: D1Database, q: EpRep01Query): Promise<BuiltReport> {
  const columns: ReportColumn[] = [
    { key: 'txn_date', label: 'Date', type: 'date' },
    { key: 'category', label: 'Category', type: 'text' },
    { key: 'note', label: 'Note', type: 'text' },
    { key: 'method', label: 'Method', type: 'text' },
    { key: 'amount_paise', label: 'Amount', type: 'money' },
    { key: 'entered_by', label: 'Entered by', type: 'text' },
    { key: 'job', label: 'Job', type: 'text' },
  ];

  const categoryId = q.category_id ? Number(q.category_id) : null;
  const res = await d1
    .prepare(
      `SELECT t.txn_date, ec.name AS category, t.note, t.method, t.amount_paise,
              t.created_by_name AS entered_by, pj.customer_name AS job_customer
         FROM transactions t
         INNER JOIN expense_categories ec ON ec.id = t.category_id
         LEFT JOIN paperwork_jobs pj ON pj.id = t.job_id
        WHERE t.voided_at IS NULL
          AND t.type = 'income'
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
      entered_by: string;
      job_customer: string | null;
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
      entered_by: r.entered_by,
      job: r.job_customer,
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
      entered_by: null,
      job: null,
    },
  };
}

interface VehicleLogAggRow {
  id: number;
  log_date: string;
  vehicle_no: string;
  driver_id: number;
  driver_name: string;
  start_km: number;
  end_km: number;
  note: string | null;
  fuel_paise: number;
  litres_milli: number;
  other_paise: number;
}

async function listNonCancelledVehicleLogRows(d1: D1Database, q: EpRep01Query) {
  const vehicleFilter = q.vehicle_no ? q.vehicle_no.replace(/\s+/g, '').toUpperCase() : null;
  const driverStaffId = q.staff_id ? Number(q.staff_id) : null;

  const res = await d1
    .prepare(
      `SELECT vl.id, vl.log_date, vl.vehicle_no,
              vl.driver_staff_id AS driver_id, st.name AS driver_name,
              vl.start_km, vl.end_km, vl.note,
              COALESCE(SUM(CASE WHEN ec.system_key = 'petrol' AND t.voided_at IS NULL THEN t.amount_paise ELSE 0 END), 0) AS fuel_paise,
              COALESCE(SUM(CASE WHEN ec.system_key = 'petrol' AND t.voided_at IS NULL THEN COALESCE(t.litres_milli, 0) ELSE 0 END), 0) AS litres_milli,
              COALESCE(SUM(CASE WHEN ec.system_key = 'vehicle' AND t.voided_at IS NULL THEN t.amount_paise ELSE 0 END), 0) AS other_paise
         FROM vehicle_logs vl
         INNER JOIN staff st ON st.id = vl.driver_staff_id
         LEFT JOIN transactions t ON t.vehicle_log_id = vl.id
         LEFT JOIN expense_categories ec ON ec.id = t.category_id
        WHERE vl.voided_at IS NULL
          AND (?1 IS NULL OR vl.log_date >= ?1)
          AND (?2 IS NULL OR vl.log_date <= ?2)
          AND (?3 IS NULL OR vl.vehicle_no = ?3)
          AND (?4 IS NULL OR vl.driver_staff_id = ?4)
        GROUP BY vl.id
        ORDER BY vl.log_date DESC, vl.id DESC`,
    )
    .bind(q.from ?? null, q.to ?? null, vehicleFilter, driverStaffId)
    .all<VehicleLogAggRow>();

  return res.results ?? [];
}

function perKm(totalPaise: number, km: number): number | null {
  return km > 0 ? Math.round(totalPaise / km) : null;
}

export async function buildVehicleLogReport(d1: D1Database, q: EpRep01Query): Promise<BuiltReport> {
  const columns: ReportColumn[] = [
    { key: 'log_date', label: 'Date', type: 'date' },
    { key: 'vehicle', label: 'Vehicle', type: 'text' },
    { key: 'driver', label: 'Driver', type: 'text' },
    { key: 'start_km', label: 'Start km', type: 'number' },
    { key: 'end_km', label: 'End km', type: 'number' },
    { key: 'km', label: 'Km', type: 'number' },
    { key: 'fuel_paise', label: 'Fuel', type: 'money' },
    { key: 'other_paise', label: 'Other expenses', type: 'money' },
    { key: 'total_paise', label: 'Total', type: 'money' },
    { key: 'cost_per_km_paise', label: 'Cost per km', type: 'money' },
    { key: 'litres', label: 'Litres', type: 'number' },
    { key: 'note', label: 'Note', type: 'text' },
  ];

  const rawRows = await listNonCancelledVehicleLogRows(d1, q);
  let sumKm = 0;
  let sumFuel = 0;
  let sumOther = 0;
  let sumLitresMilli = 0;

  const rows: ReportRow[] = rawRows.map((r) => {
    const startKm = Number(r.start_km);
    const endKm = Number(r.end_km);
    const km = endKm - startKm;
    const fuelP = Number(r.fuel_paise);
    const otherP = Number(r.other_paise);
    const litresMilli = Number(r.litres_milli);
    const totalP = fuelP + otherP;

    sumKm += km;
    sumFuel += fuelP;
    sumOther += otherP;
    sumLitresMilli += litresMilli;

    return {
      log_date: r.log_date,
      vehicle: r.vehicle_no,
      driver: r.driver_name,
      start_km: startKm,
      end_km: endKm,
      km,
      fuel_paise: fuelP,
      other_paise: otherP,
      total_paise: totalP,
      cost_per_km_paise: perKm(totalP, km),
      litres: litresMilli / 1000,
      note: r.note,
    };
  });

  const totalAll = sumFuel + sumOther;
  return {
    columns,
    rows,
    totals: {
      log_date: null,
      vehicle: 'Total',
      driver: null,
      start_km: null,
      end_km: null,
      km: sumKm,
      fuel_paise: sumFuel,
      other_paise: sumOther,
      total_paise: totalAll,
      cost_per_km_paise: perKm(totalAll, sumKm),
      litres: sumLitresMilli / 1000,
      note: null,
    },
  };
}

export async function buildDriverExpenseReport(
  d1: D1Database,
  q: EpRep01Query,
): Promise<BuiltReport> {
  const columns: ReportColumn[] = [
    { key: 'driver', label: 'Driver', type: 'text' },
    { key: 'vehicle', label: 'Vehicle', type: 'text' },
    { key: 'entries', label: 'Entries', type: 'number' },
    { key: 'km', label: 'Km', type: 'number' },
    { key: 'fuel_paise', label: 'Fuel', type: 'money' },
    { key: 'litres', label: 'Litres', type: 'number' },
    { key: 'other_paise', label: 'Other expenses', type: 'money' },
    { key: 'total_paise', label: 'Total', type: 'money' },
    { key: 'cost_per_km_paise', label: 'Cost per km', type: 'money' },
  ];

  const rawRows = await listNonCancelledVehicleLogRows(d1, q);
  const byPair = new Map<
    string,
    {
      driver: string;
      vehicle: string;
      entries: number;
      km: number;
      fuel_paise: number;
      litres_milli: number;
      other_paise: number;
    }
  >();

  let sumEntries = 0;
  let sumKm = 0;
  let sumFuel = 0;
  let sumLitresMilli = 0;
  let sumOther = 0;

  for (const r of rawRows) {
    const km = Number(r.end_km) - Number(r.start_km);
    const fuelP = Number(r.fuel_paise);
    const litresM = Number(r.litres_milli);
    const otherP = Number(r.other_paise);

    sumEntries += 1;
    sumKm += km;
    sumFuel += fuelP;
    sumLitresMilli += litresM;
    sumOther += otherP;

    const key = `${r.driver_id}|${r.vehicle_no}`;
    const pair = byPair.get(key) ?? {
      driver: r.driver_name,
      vehicle: r.vehicle_no,
      entries: 0,
      km: 0,
      fuel_paise: 0,
      litres_milli: 0,
      other_paise: 0,
    };
    pair.entries += 1;
    pair.km += km;
    pair.fuel_paise += fuelP;
    pair.litres_milli += litresM;
    pair.other_paise += otherP;
    byPair.set(key, pair);
  }

  const rows: ReportRow[] = Array.from(byPair.values())
    .sort((a, b) => a.driver.localeCompare(b.driver) || a.vehicle.localeCompare(b.vehicle))
    .map((p) => {
      const total = p.fuel_paise + p.other_paise;
      return {
        driver: p.driver,
        vehicle: p.vehicle,
        entries: p.entries,
        km: p.km,
        fuel_paise: p.fuel_paise,
        litres: p.litres_milli / 1000,
        other_paise: p.other_paise,
        total_paise: total,
        cost_per_km_paise: perKm(total, p.km),
      };
    });

  const totalAll = sumFuel + sumOther;
  return {
    columns,
    rows,
    totals: {
      driver: 'Total',
      vehicle: null,
      entries: sumEntries,
      km: sumKm,
      fuel_paise: sumFuel,
      litres: sumLitresMilli / 1000,
      other_paise: sumOther,
      total_paise: totalAll,
      cost_per_km_paise: perKm(totalAll, sumKm),
    },
  };
}

export async function buildPaperworkReport(
  db: BranchDb,
  d1: D1Database,
  q: EpRep01Query,
): Promise<BuiltReport> {
  const columns: ReportColumn[] = [
    { key: 'received_on', label: 'Received on', type: 'date' },
    { key: 'customer', label: 'Customer', type: 'text' },
    { key: 'phone', label: 'Phone', type: 'text' },
    { key: 'vehicle', label: 'Vehicle', type: 'text' },
    { key: 'kind', label: 'Kind', type: 'text' },
    { key: 'status', label: 'Status', type: 'text' },
    { key: 'agreed_paise', label: 'Agreed fee', type: 'money' },
    { key: 'paid_paise', label: 'Paid', type: 'money' },
    { key: 'balance_paise', label: 'Balance', type: 'money' },
  ];

  const [settings, jobsRes] = await Promise.all([
    getBranchSettings(db),
    d1
      .prepare(
        `SELECT j.received_on, j.customer_name, j.phone, j.vehicle_no, j.kind, j.status, j.agreed_fee_paise,
                COALESCE(SUM(CASE WHEN t.voided_at IS NULL THEN t.amount_paise ELSE 0 END), 0) AS paid_paise
           FROM paperwork_jobs j
           LEFT JOIN transactions t ON t.job_id = j.id
          WHERE (?1 IS NULL OR j.received_on >= ?1)
            AND (?2 IS NULL OR j.received_on <= ?2)
          GROUP BY j.id
          ORDER BY j.received_on DESC, j.id DESC`,
      )
      .bind(q.from ?? null, q.to ?? null)
      .all<{
        received_on: string;
        customer_name: string;
        phone: string;
        vehicle_no: string | null;
        kind: string;
        status: string;
        agreed_fee_paise: number;
        paid_paise: number;
      }>(),
  ]);

  const kindLabelMap = new Map(settings.paperwork_kinds.map((k) => [k.code, k.label]));
  let sumAgreed = 0;
  let sumPaid = 0;
  let sumBalance = 0;

  const rows: ReportRow[] = (jobsRes.results ?? []).map((j) => {
    const cancelled = j.status === 'cancelled';
    const agreed = cancelled ? 0 : Number(j.agreed_fee_paise);
    const paid = Number(j.paid_paise);
    const balance = cancelled ? 0 : Math.max(0, Number(j.agreed_fee_paise) - paid);
    sumAgreed += agreed;
    sumPaid += paid;
    sumBalance += balance;

    return {
      received_on: j.received_on,
      customer: j.customer_name,
      phone: j.phone,
      vehicle: j.vehicle_no,
      kind: kindLabelMap.get(j.kind) ?? j.kind,
      status: j.status.charAt(0).toUpperCase() + j.status.slice(1).replace(/_/g, ' '),
      agreed_paise: agreed,
      paid_paise: paid,
      balance_paise: balance,
    };
  });

  return {
    columns,
    rows,
    totals: {
      received_on: null,
      customer: 'Total',
      phone: null,
      vehicle: null,
      kind: null,
      status: null,
      agreed_paise: sumAgreed,
      paid_paise: sumPaid,
      balance_paise: sumBalance,
    },
  };
}
