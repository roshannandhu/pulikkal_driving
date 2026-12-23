import {
  START_KM_MISMATCH,
  epVeh01ResponseSchema,
  epVeh02QuerySchema,
  epVeh02ResponseSchema,
  epVeh03RequestSchema,
  epVeh03ResponseSchema,
  epVeh04RequestSchema,
  epVeh04ResponseSchema,
  errorMessage,
  errorStatus,
  type EpVeh02Query,
  type EpVeh04Request,
  type VehicleLog,
  type VehicleLogTotals,
} from '@pulikkal/shared';
import type { z } from 'zod';
import { appendBranchActivity, type BranchStore } from '../store';
import { addLinkedTransaction, normalizeVehicle, parsePositiveId } from './money';
import { MockHttpError, type RouteEntry } from './types';

// Vehicle log (D-110; docs/05 section 13.1). Of the rules of docs/04 section 11 the mock keeps two
// answers, because the screens must show them (docs/17 section 2.3, rule 1): VEHICLE_LOG_EXISTS and
// the START_KM_MISMATCH question. The two allowed days are checked by the forms.

function forbidden(): MockHttpError {
  return new MockHttpError({
    status: errorStatus('FORBIDDEN'),
    code: 'FORBIDDEN',
    message: errorMessage('FORBIDDEN'),
  });
}

/** BR-VEH-08: cancelled entries are left out; the cost per km is empty when the km run is 0. */
function totalsOf(logs: readonly VehicleLog[]): VehicleLogTotals {
  const totals = { entries: 0, km: 0, fuel_paise: 0, litres_milli: 0, other_paise: 0, total_paise: 0 };
  for (const log of logs) {
    if (log.voided_at !== null) continue;
    totals.entries += 1;
    totals.km += log.km;
    totals.fuel_paise += log.fuel_entry?.amount_paise ?? 0;
    totals.litres_milli += log.fuel_entry?.litres_milli ?? 0;
    totals.other_paise += log.other_expenses.reduce((sum, e) => sum + e.amount_paise, 0);
    totals.total_paise += log.total_paise;
  }
  return {
    ...totals,
    cost_per_km_paise: totals.km > 0 ? Math.round(totals.total_paise / totals.km) : null,
  };
}

function groupBy<K>(logs: readonly VehicleLog[], keyOf: (log: VehicleLog) => K): Map<K, VehicleLog[]> {
  const groups = new Map<K, VehicleLog[]>();
  for (const log of logs) {
    if (log.voided_at !== null) continue;
    const key = keyOf(log);
    groups.set(key, [...(groups.get(key) ?? []), log]);
  }
  return groups;
}

/** The vehicle's latest entry that is not cancelled, whoever entered it; before `beforeDate` when given. */
function latestEntry(branch: BranchStore, vehicleNo: string, beforeDate?: string): VehicleLog | undefined {
  return branch.vehicleLogs
    .filter(
      (log) =>
        log.voided_at === null &&
        log.vehicle.vehicle_no === vehicleNo &&
        (beforeDate === undefined || log.log_date < beforeDate),
    )
    .sort((a, b) => b.log_date.localeCompare(a.log_date) || b.id - a.id)[0];
}

export const vehicleLogRoutes: RouteEntry[] = [
  {
    ep: 'EP-VEH-01',
    method: 'GET',
    path: '/api/vehicle-log/vehicles',
    branchScoped: true,
    response: epVeh01ResponseSchema,
    run({ branch }) {
      const items = branch!.settings.vehicles
        .filter((v) => v.active)
        .map((v) => {
          const last = latestEntry(branch!, v.vehicle_no);
          return {
            vehicle_no: v.vehicle_no,
            label: v.label,
            fuel: v.fuel,
            last_end_km: last?.end_km ?? null,
            last_date: last?.log_date ?? null,
          };
        });
      return { items };
    },
  },
  {
    ep: 'EP-VEH-02',
    method: 'GET',
    path: '/api/vehicle-log',
    branchScoped: true,
    query: epVeh02QuerySchema,
    response: epVeh02ResponseSchema,
    run({ query, branch, user }) {
      const q = query as EpVeh02Query;
      // No check by exclusion (D-109): each role is named.
      const office = user?.role === 'super_admin' || user?.role === 'staff';
      const incharge = user?.role === 'vehicle_incharge';
      if (!office && !incharge) throw forbidden();

      const limit = q.limit ? Number(q.limit) : 50;
      const offset = q.cursor && /^\d+$/.test(q.cursor) ? Number(q.cursor) : 0;
      const voided = q.voided ?? 'no';
      const vehicleNo = normalizeVehicle(q.vehicle_no);
      // The in-charge reads their own entries, whatever `driver_staff_id` says.
      const driverId = incharge ? (user.staff_id ?? -1) : q.driver_staff_id ? Number(q.driver_staff_id) : null;

      const filtered = branch!.vehicleLogs
        .filter((log) => {
          if (q.from && log.log_date < q.from) return false;
          if (q.to && log.log_date > q.to) return false;
          if (vehicleNo && log.vehicle.vehicle_no !== vehicleNo) return false;
          if (driverId !== null && log.driver.id !== driverId) return false;
          if (voided === 'no' && log.voided_at !== null) return false;
          if (voided === 'yes' && log.voided_at === null) return false;
          return true;
        })
        .sort((a, b) => b.log_date.localeCompare(a.log_date) || b.id - a.id);

      const page = filtered.slice(offset, offset + limit).map((log) => structuredClone(log));
      const nextOffset = offset + page.length;

      return {
        items: page,
        next_cursor: nextOffset < filtered.length ? String(nextOffset) : null,
        // For the whole filter, not for the page.
        totals: totalsOf(filtered),
        by_vehicle: office
          ? [...groupBy(filtered, (log) => log.vehicle.vehicle_no).values()]
              .map((logs) => ({ vehicle: { ...logs[0].vehicle }, ...totalsOf(logs) }))
              .sort((a, b) => a.vehicle.vehicle_no.localeCompare(b.vehicle.vehicle_no))
          : null,
        by_driver: office
          ? [...groupBy(filtered, (log) => log.driver.id).values()]
              .map((logs) => ({ driver: { ...logs[0].driver }, ...totalsOf(logs) }))
              .sort((a, b) => a.driver.name.localeCompare(b.driver.name))
          : null,
      };
    },
  },
  {
    ep: 'EP-VEH-03',
    method: 'POST',
    path: '/api/vehicle-log',
    branchScoped: true,
    request: epVeh03RequestSchema,
    response: epVeh03ResponseSchema,
    run({ body, branch, user, now, client }) {
      const b = body as z.output<typeof epVeh03RequestSchema>;
      // The driver is the staff row linked to the in-charge; it is never sent (BR-VEH-02).
      const driver =
        user?.role === 'vehicle_incharge'
          ? branch!.staff.find((s) => s.id === user.staff_id)
          : undefined;
      if (!user || !driver) throw forbidden();

      // Look-up: the fuel type and the label are copied from the vehicle.
      const vehicle = branch!.settings.vehicles.find((v) => v.active && v.vehicle_no === b.vehicle_no);
      if (!vehicle) {
        throw new MockHttpError({
          status: errorStatus('VALIDATION'),
          code: 'VALIDATION',
          message: errorMessage('VALIDATION'),
          fields: { vehicle_no: 'Choose one of the vehicles of this branch.' },
        });
      }

      // BR-VEH-04: one entry for a vehicle and day, whoever entered the first.
      const exists = branch!.vehicleLogs.some(
        (log) =>
          log.voided_at === null &&
          log.vehicle.vehicle_no === vehicle.vehicle_no &&
          log.log_date === b.log_date,
      );
      if (exists) {
        throw new MockHttpError({
          status: errorStatus('VEHICLE_LOG_EXISTS'),
          code: 'VEHICLE_LOG_EXISTS',
          message: errorMessage('VEHICLE_LOG_EXISTS'),
        });
      }

      // BR-VEH-05: asked once; the repeat carries the code in `confirm`. A first entry is not asked.
      const last = latestEntry(branch!, vehicle.vehicle_no, b.log_date);
      if (last && last.end_km !== b.start_km && !b.confirm?.includes(START_KM_MISMATCH)) {
        throw new MockHttpError({
          status: errorStatus('CONFIRM_REQUIRED'),
          code: 'CONFIRM_REQUIRED',
          message: errorMessage('CONFIRM_REQUIRED'),
          confirm: [
            {
              code: START_KM_MISMATCH,
              message: 'The start km is not the last end km of this vehicle.',
              data: { last_end_km: last.end_km, last_date: last.log_date },
            },
          ],
        });
      }

      const createdAt = now.toISOString();
      const others = b.other_expenses ?? [];
      const log: VehicleLog = {
        id: branch!.nextVehicleLogId++,
        log_date: b.log_date,
        vehicle: { vehicle_no: vehicle.vehicle_no, label: vehicle.label },
        driver: { id: driver.id, name: driver.name },
        start_km: b.start_km,
        end_km: b.end_km,
        km: b.end_km - b.start_km,
        fuel: vehicle.fuel,
        fuel_entry: b.fuel
          ? {
              amount_paise: b.fuel.amount_paise,
              litres_milli: b.fuel.litres_milli,
              method: b.fuel.method,
              station: b.fuel.station || null,
            }
          : null,
        other_expenses: others.map((e) => ({ amount_paise: e.amount_paise, note: e.note, method: e.method })),
        total_paise: (b.fuel?.amount_paise ?? 0) + others.reduce((sum, e) => sum + e.amount_paise, 0),
        note: b.note || null,
        created_at: createdAt,
        created_by_name: user.name,
        voided_at: null,
        voided_by_name: null,
        void_reason: null,
      };
      branch!.vehicleLogs.unshift(log);

      // BR-VEH-03: the money of the entry is in `transactions`, each row carrying the entry.
      const linked = {
        link: { kind: 'vehicle_log' as const, id: log.id },
        txn_date: log.log_date,
        created_at: createdAt,
        created_by_name: user.name,
      };
      if (log.fuel_entry) {
        addLinkedTransaction(branch!, {
          ...linked,
          system_key: 'petrol',
          amount_paise: log.fuel_entry.amount_paise,
          method: log.fuel_entry.method,
          vehicle_no: vehicle.vehicle_no,
          litres_milli: log.fuel_entry.litres_milli,
          odometer_km: log.end_km,
          station: log.fuel_entry.station,
        });
      }
      for (const expense of log.other_expenses) {
        addLinkedTransaction(branch!, {
          ...linked,
          system_key: 'vehicle',
          amount_paise: expense.amount_paise,
          method: expense.method,
          note: expense.note,
        });
      }

      appendBranchActivity(branch!, {
        actor: user,
        action: 'vehicle_log.create',
        entity: 'vehicle_logs',
        entity_id: log.id,
        summary: `Vehicle log for ${vehicle.vehicle_no} on ${log.log_date}: ${log.km} km`,
        after: { id: log.id, vehicle_no: vehicle.vehicle_no, km: log.km, total_paise: log.total_paise },
        client,
      });

      return { log: structuredClone(log) };
    },
  },
  {
    ep: 'EP-VEH-04',
    method: 'POST',
    path: '/api/vehicle-log/:id/void',
    branchScoped: true,
    request: epVeh04RequestSchema,
    response: epVeh04ResponseSchema,
    run({ params, body, branch, user, now, client }) {
      const id = parsePositiveId(params.id);
      const log = branch!.vehicleLogs.find((l) => l.id === id);
      if (!log) {
        throw new MockHttpError({
          status: errorStatus('NOT_FOUND'),
          code: 'NOT_FOUND',
          message: 'Entry not found.',
        });
      }
      if (log.voided_at !== null) {
        // As EP-TXN-04 in the mock: a second cancellation changes nothing (ALREADY_VOIDED is the server's).
        return { log: structuredClone(log) };
      }
      const voided = {
        voided_at: now.toISOString(),
        voided_by_name: user?.name ?? 'Staff',
        void_reason: (body as EpVeh04Request).reason,
      };
      Object.assign(log, voided);
      // BR-VEH-06: the entry and every linked row that is not cancelled, together.
      for (const tx of branch!.transactions) {
        if (tx.link?.kind === 'vehicle_log' && tx.link.id === log.id && tx.voided_at === null) {
          Object.assign(tx, voided);
        }
      }

      appendBranchActivity(branch!, {
        actor: user,
        action: 'vehicle_log.void',
        entity: 'vehicle_logs',
        entity_id: log.id,
        summary: `Cancelled the vehicle log of ${log.vehicle.vehicle_no} on ${log.log_date}: ${voided.void_reason}`,
        client,
      });

      return { log: structuredClone(log) };
    },
  },
];
