import { addDays } from '@pulikkal/shared/dates';
import type {
  ClientKind,
  EpVeh02Query,
  EpVeh03Request,
  EpVeh04Request,
  User,
} from '@pulikkal/shared/types';
import type { BranchDb } from '../../db/client';
import type { IdempotencyContext } from '../../env';
import { AppError, rethrowTriggerAppError } from '../../lib/errors';
import { buildIdempotencyD1Insert, parseOffsetCursor, storeIdempotencySummary } from '../../lib/http';
import { uid } from '../../lib/ids';
import { nowISO, todayBusinessDate } from '../../lib/time';
import { getBranchSettings } from '../settings/service';
import { findStaffById } from '../staff/queries';
import { findCategoryBySystemKey } from '../transactions/queries';
import {
  buildVehicleLogEntity,
  findActiveVehicleLogByDay,
  findLatestEntryBeforeDate,
  findVehicleLogById,
  findVehicleLogByUid,
  getLatestVehicleLogForPicker,
  listLinkedTransactionsForLog,
  queryVehicleLogListAndBreakdowns,
} from './queries';

function normalizeVehicleFilter(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const cleaned = raw.replace(/\s+/g, '').toUpperCase();
  return cleaned.length > 0 ? cleaned : undefined;
}

export async function listVehiclesForLog(db: BranchDb, d1: D1Database) {
  const settings = await getBranchSettings(db);
  const activeVehicles = settings.vehicles.filter((v) => v.active);
  const latestMap = await getLatestVehicleLogForPicker(
    d1,
    activeVehicles.map((v) => v.vehicle_no),
  );

  return {
    items: activeVehicles.map((v) => {
      const latest = latestMap.get(v.vehicle_no);
      return {
        vehicle_no: v.vehicle_no,
        label: v.label,
        fuel: v.fuel,
        last_end_km: latest ? latest.last_end_km : null,
        last_date: latest ? latest.last_date : null,
      };
    }),
  };
}

export async function listVehicleLogs(
  db: BranchDb,
  d1: D1Database,
  actor: User,
  query: EpVeh02Query,
) {
  const isOffice = actor.role === 'super_admin' || actor.role === 'staff';
  const isIncharge = actor.role === 'vehicle_incharge';
  if (!isOffice && !isIncharge) {
    throw new AppError('FORBIDDEN');
  }

  const settings = await getBranchSettings(db);
  const limit = query.limit ? Number(query.limit) : 50;
  const offset = parseOffsetCursor(query.cursor);

  const driverStaffId = isIncharge
    ? (actor.staff_id ?? -1)
    : query.driver_staff_id
      ? Number(query.driver_staff_id)
      : undefined;

  return queryVehicleLogListAndBreakdowns(
    d1,
    {
      from: query.from,
      to: query.to,
      vehicleNo: normalizeVehicleFilter(query.vehicle_no),
      driverStaffId,
      voided: query.voided ?? 'no',
    },
    settings.vehicles,
    isOffice,
    limit,
    offset,
  );
}

export async function createVehicleLogEntry(
  db: BranchDb,
  d1: D1Database,
  actor: User,
  client: ClientKind | null,
  req: EpVeh03Request,
  idem: IdempotencyContext,
) {
  if (actor.role !== 'vehicle_incharge' || actor.staff_id === null) {
    throw new AppError('FORBIDDEN');
  }

  const driver = await findStaffById(db, actor.staff_id);
  if (!driver) {
    throw new AppError('FORBIDDEN');
  }

  const today = todayBusinessDate();
  const yesterday = addDays(today, -1);
  if (req.log_date !== today && req.log_date !== yesterday) {
    throw new AppError('VALIDATION', {
      fields: { log_date: 'Entries can only be logged for today or yesterday.' },
    });
  }

  const settings = await getBranchSettings(db);
  const vehicle = settings.vehicles.find((v) => v.active && v.vehicle_no === req.vehicle_no);
  if (!vehicle) {
    throw new AppError('VALIDATION', {
      fields: { vehicle_no: 'Choose an active vehicle of this branch.' },
    });
  }

  const existingDay = await findActiveVehicleLogByDay(d1, vehicle.vehicle_no, req.log_date);
  if (existingDay) {
    throw new AppError('VEHICLE_LOG_EXISTS');
  }

  const previousEntry = await findLatestEntryBeforeDate(d1, vehicle.vehicle_no, req.log_date);
  if (
    previousEntry &&
    previousEntry.end_km !== req.start_km &&
    !req.confirm?.includes('START_KM_MISMATCH')
  ) {
    throw new AppError('CONFIRM_REQUIRED', {
      confirm: [
        {
          code: 'START_KM_MISMATCH',
          message: `The start km (${req.start_km}) does not match the last end km (${previousEntry.end_km} on ${previousEntry.log_date}).`,
          data: {
            last_end_km: previousEntry.end_km,
            last_date: previousEntry.log_date,
          },
        },
      ],
    });
  }

  const [petrolCat, vehicleCat] = await Promise.all([
    findCategoryBySystemKey(d1, 'petrol'),
    findCategoryBySystemKey(d1, 'vehicle'),
  ]);
  if (!petrolCat || !vehicleCat) {
    throw new AppError('INTERNAL');
  }

  const logUid = uid();
  const at = nowISO();
  const note = req.note?.trim() || null;
  const km = req.end_km - req.start_km;
  const others = req.other_expenses ?? [];
  const totalPaise =
    (req.fuel?.amount_paise ?? 0) +
    others.reduce((sum, exp) => sum + exp.amount_paise, 0);

  const statements: D1PreparedStatement[] = [
    d1
      .prepare(
        `INSERT INTO vehicle_logs (
           uid, log_date, vehicle_no, driver_staff_id, start_km, end_km, fuel, note,
           created_at, created_by, created_by_name
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)`,
      )
      .bind(
        logUid,
        req.log_date,
        vehicle.vehicle_no,
        driver.id,
        req.start_km,
        req.end_km,
        vehicle.fuel,
        note,
        at,
        actor.id,
        actor.name,
      ),
  ];

  if (req.fuel) {
    statements.push(
      d1
        .prepare(
          `INSERT INTO transactions (
             uid, type, category_id, amount_paise, txn_date, method, note,
             vehicle_no, litres_milli, odometer_km, station, vehicle_log_id,
             created_at, created_by, created_by_name
           ) VALUES (?1, 'expense', ?2, ?3, ?4, ?5, NULL, ?6, ?7, ?8, ?9, (SELECT id FROM vehicle_logs WHERE uid = ?10), ?11, ?12, ?13)`,
        )
        .bind(
          uid(),
          petrolCat.id,
          req.fuel.amount_paise,
          req.log_date,
          req.fuel.method,
          vehicle.vehicle_no,
          req.fuel.litres_milli,
          req.end_km,
          req.fuel.station?.trim() || null,
          logUid,
          at,
          actor.id,
          actor.name,
        ),
    );
  }

  for (const exp of others) {
    statements.push(
      d1
        .prepare(
          `INSERT INTO transactions (
             uid, type, category_id, amount_paise, txn_date, method, note,
             vehicle_log_id, created_at, created_by, created_by_name
           ) VALUES (?1, 'expense', ?2, ?3, ?4, ?5, ?6, (SELECT id FROM vehicle_logs WHERE uid = ?7), ?8, ?9, ?10)`,
        )
        .bind(
          uid(),
          vehicleCat.id,
          exp.amount_paise,
          req.log_date,
          exp.method,
          exp.note.trim(),
          logUid,
          at,
          actor.id,
          actor.name,
        ),
    );
  }

  statements.push(
    d1
      .prepare(
        `INSERT INTO audit_log (at, actor_id, actor_name, actor_role, action, entity, entity_id, student_id, summary, before_json, after_json, client)
         VALUES (?1, ?2, ?3, ?4, 'vehicle_log.create', 'vehicle_logs', (SELECT id FROM vehicle_logs WHERE uid = ?5), NULL, ?6, NULL, ?7, ?8)`,
      )
      .bind(
        at,
        actor.id,
        actor.name,
        actor.role,
        logUid,
        `Vehicle log for ${vehicle.vehicle_no} on ${req.log_date}: ${km} km`,
        JSON.stringify({
          vehicle_no: vehicle.vehicle_no,
          log_date: req.log_date,
          km,
          total_paise: totalPaise,
        }),
        client,
      ),
    buildIdempotencyD1Insert(d1, idem, actor.id, logUid, at),
  );

  try {
    await d1.batch(statements);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/UNIQUE constraint failed/i.test(msg) && /vehicle_logs/i.test(msg)) {
      throw new AppError('VEHICLE_LOG_EXISTS');
    }
    rethrowTriggerAppError(err);
  }

  const createdRow = await findVehicleLogByUid(d1, logUid);
  if (!createdRow) throw new AppError('INTERNAL');
  const linkedTxns = await listLinkedTransactionsForLog(d1, createdRow.id);
  const labelMap = new Map(settings.vehicles.map((v) => [v.vehicle_no, v.label]));
  const response = { log: buildVehicleLogEntity(createdRow, linkedTxns, labelMap) };
  await storeIdempotencySummary(d1, idem, response, 200);
  return response;
}

export async function voidVehicleLogEntry(
  db: BranchDb,
  d1: D1Database,
  actor: User,
  client: ClientKind | null,
  id: number,
  req: EpVeh04Request,
) {
  const existing = await findVehicleLogById(d1, id);
  if (!existing) {
    throw new AppError('NOT_FOUND', { entity: 'vehicle_logs' });
  }
  if (existing.voided_at !== null) {
    throw new AppError('ALREADY_VOIDED');
  }

  const reason = req.reason.trim();
  const at = nowISO();

  await d1.batch([
    d1
      .prepare(
        `UPDATE vehicle_logs
            SET voided_at = ?1, voided_by = ?2, voided_by_name = ?3, void_reason = ?4
          WHERE id = ?5`,
      )
      .bind(at, actor.id, actor.name, reason, id),
    d1
      .prepare(
        `UPDATE transactions
            SET voided_at = ?1, voided_by = ?2, voided_by_name = ?3, void_reason = ?4
          WHERE vehicle_log_id = ?5 AND voided_at IS NULL`,
      )
      .bind(at, actor.id, actor.name, reason, id),
    d1
      .prepare(
        `INSERT INTO audit_log (at, actor_id, actor_name, actor_role, action, entity, entity_id, student_id, summary, before_json, after_json, client)
         VALUES (?1, ?2, ?3, ?4, 'vehicle_log.void', 'vehicle_logs', ?5, NULL, ?6, NULL, ?7, ?8)`,
      )
      .bind(
        at,
        actor.id,
        actor.name,
        actor.role,
        id,
        `Cancelled vehicle log for ${existing.vehicle_no} on ${existing.log_date}: ${reason}`,
        JSON.stringify({ void_reason: reason }),
        client,
      ),
  ]);

  const [updatedRow, linkedTxns, settings] = await Promise.all([
    findVehicleLogById(d1, id),
    listLinkedTransactionsForLog(d1, id),
    getBranchSettings(db),
  ]);
  if (!updatedRow) throw new AppError('INTERNAL');
  const labelMap = new Map(settings.vehicles.map((v) => [v.vehicle_no, v.label]));
  return { log: buildVehicleLogEntity(updatedRow, linkedTxns, labelMap) };
}
