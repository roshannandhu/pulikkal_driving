import { vehicleNoInputSchema } from '@pulikkal/shared/schemas/vehicle-log';
import type {
  ClientKind,
  EpTxn01Query,
  EpTxn02Request,
  EpTxn03Request,
  EpTxn04Request,
  EpTxn05Query,
  EpTxn06Request,
  EpTxn07Request,
  User,
} from '@pulikkal/shared/types';
import type { IdempotencyContext } from '../../env';
import { AppError, rethrowTriggerAppError } from '../../lib/errors';
import { buildIdempotencyD1Insert, parseOffsetCursor, storeIdempotencySummary } from '../../lib/http';
import { uid } from '../../lib/ids';
import { isValidBranchFileKey } from '../../lib/r2';
import { nowISO, todayBusinessDate } from '../../lib/time';
import {
  findCategoryById,
  findTransactionById,
  findTransactionByUid,
  getLatestVehicleOdometer,
  listCategories,
  listPetrolVehicles,
  listTransactionsWithTotals,
  mapCategoryRow,
  mapJoinedTransaction,
} from './queries';

function normalizeVehicleFilter(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const cleaned = raw.replace(/\s+/g, '').toUpperCase();
  return cleaned.length > 0 ? cleaned : undefined;
}

function parseVehicleNoOrThrow(raw: string | null | undefined): string {
  const res = vehicleNoInputSchema.safeParse((raw ?? '').trim());
  if (!res.success) {
    throw new AppError('VALIDATION', {
      fields: { vehicle_no: 'Use 4 to 12 letters and digits.' },
    });
  }
  return res.data;
}

function validateBillKeyOrThrow(raw: string | null | undefined): string | null {
  if (raw === undefined || raw === null) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (!isValidBranchFileKey(trimmed) || !trimmed.startsWith('bill/')) {
    throw new AppError('VALIDATION', { fields: { bill_key: 'Invalid bill photo key.' } });
  }
  return trimmed;
}

function d1InsertBranchAudit(
  d1: D1Database,
  params: {
    actor: User;
    action: string;
    entity: string;
    entityIdSql?: string | null;
    entityId?: number | null;
    summary: string;
    before?: Record<string, unknown> | null;
    after?: Record<string, unknown> | null;
    client: ClientKind | null;
    at: string;
    uidBind?: string;
  },
): D1PreparedStatement {
  const beforeJson = params.before ? JSON.stringify(params.before) : null;
  const afterJson = params.after ? JSON.stringify(params.after) : null;

  if (params.uidBind !== undefined) {
    return d1
      .prepare(
        `INSERT INTO audit_log (at, actor_id, actor_name, actor_role, action, entity, entity_id, student_id, summary, before_json, after_json, client)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, (SELECT id FROM transactions WHERE uid = ?7), NULL, ?8, ?9, ?10, ?11)`,
      )
      .bind(
        params.at,
        params.actor.id,
        params.actor.name,
        params.actor.role,
        params.action,
        params.entity,
        params.uidBind,
        params.summary,
        beforeJson,
        afterJson,
        params.client,
      );
  }

  return d1
    .prepare(
      `INSERT INTO audit_log (at, actor_id, actor_name, actor_role, action, entity, entity_id, student_id, summary, before_json, after_json, client)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, NULL, ?8, ?9, ?10, ?11)`,
    )
    .bind(
      params.at,
      params.actor.id,
      params.actor.name,
      params.actor.role,
      params.action,
      params.entity,
      params.entityId ?? null,
      params.summary,
      beforeJson,
      afterJson,
      params.client,
    );
}

export async function listBranchTransactions(d1: D1Database, query: EpTxn01Query) {
  const limit = query.limit ? Number(query.limit) : 50;
  const offset = parseOffsetCursor(query.cursor);
  return listTransactionsWithTotals(
    d1,
    {
      type: query.type,
      categoryId: query.category_id ? Number(query.category_id) : undefined,
      from: query.from,
      to: query.to,
      staffId: query.staff_id ? Number(query.staff_id) : undefined,
      vehicleNo: normalizeVehicleFilter(query.vehicle_no),
      voided: query.voided ?? 'no',
      q: query.q,
    },
    limit,
    offset,
  );
}

export async function createBranchTransaction(
  d1: D1Database,
  actor: User,
  client: ClientKind | null,
  req: EpTxn02Request,
  idem: IdempotencyContext,
) {
  const today = todayBusinessDate();
  if (req.txn_date > today) {
    throw new AppError('VALIDATION', {
      fields: { txn_date: 'Date cannot be in the future.' },
    });
  }

  const category = await findCategoryById(d1, req.category_id);
  if (!category) {
    throw new AppError('NOT_FOUND', { entity: 'category' });
  }
  if (category.system_key === 'salary') {
    throw new AppError('USE_SALARY_ENDPOINT');
  }
  if (category.system_key === 'paperwork') {
    throw new AppError('CATEGORY_NOT_ALLOWED');
  }
  if (category.active !== 1) {
    throw new AppError('VALIDATION', {
      fields: { category_id: 'This category is switched off.' },
    });
  }
  if (category.type !== req.type) {
    throw new AppError('VALIDATION', {
      fields: { category_id: 'Category type does not match the transaction type.' },
    });
  }

  const billKey = validateBillKeyOrThrow(req.bill_key);
  let vehicleNo: string | null = null;
  let litresMilli: number | null = null;
  let odometerKm: number | null = null;
  let station: string | null = null;

  if (category.system_key === 'petrol') {
    vehicleNo = parseVehicleNoOrThrow(req.vehicle_no);
    if (req.litres_milli === undefined || req.litres_milli <= 0) {
      throw new AppError('VALIDATION', {
        fields: { litres_milli: 'Litres are required for petrol.' },
      });
    }
    litresMilli = req.litres_milli;
    odometerKm = req.odometer_km ?? null;
    station = req.station?.trim() || null;

    if (odometerKm !== null) {
      const latest = await getLatestVehicleOdometer(d1, vehicleNo);
      if (
        latest &&
        odometerKm < latest.odometer_km &&
        !req.confirm?.includes('ODOMETER_LOWER')
      ) {
        throw new AppError('CONFIRM_REQUIRED', {
          confirm: [
            {
              code: 'ODOMETER_LOWER',
              message: `Odometer ${odometerKm} is lower than the last reading ${latest.odometer_km} on ${latest.txn_date}.`,
              data: {
                last_odometer_km: latest.odometer_km,
                last_date: latest.txn_date,
              },
            },
          ],
        });
      }
    }
  }

  const txnUid = uid();
  const at = nowISO();
  const note = req.note?.trim() || null;

  try {
    await d1.batch([
      d1
        .prepare(
          `INSERT INTO transactions (
             uid, type, category_id, amount_paise, txn_date, method, note, bill_r2_key,
             vehicle_no, litres_milli, odometer_km, station,
             created_at, created_by, created_by_name
           ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15)`,
        )
        .bind(
          txnUid,
          req.type,
          category.id,
          req.amount_paise,
          req.txn_date,
          req.method,
          note,
          billKey,
          vehicleNo,
          litresMilli,
          odometerKm,
          station,
          at,
          actor.id,
          actor.name,
        ),
      d1InsertBranchAudit(d1, {
        actor,
        action: 'transaction.create',
        entity: 'transactions',
        uidBind: txnUid,
        summary: `Recorded ${category.name} (${req.type}) of ${req.amount_paise} paise`,
        after: {
          type: req.type,
          category: category.name,
          amount_paise: req.amount_paise,
          txn_date: req.txn_date,
          method: req.method,
        },
        client,
        at,
      }),
      buildIdempotencyD1Insert(d1, idem, actor.id, txnUid, at),
    ]);
  } catch (err) {
    rethrowTriggerAppError(err);
  }

  const created = await findTransactionByUid(d1, txnUid);
  if (!created) throw new AppError('INTERNAL');
  const response = { transaction: mapJoinedTransaction(created) };
  await storeIdempotencySummary(d1, idem, response, 200);
  return response;
}

export async function updateBranchTransaction(
  d1: D1Database,
  actor: User,
  client: ClientKind | null,
  id: number,
  req: EpTxn03Request,
) {
  const existing = await findTransactionById(d1, id);
  if (!existing) {
    throw new AppError('NOT_FOUND', { entity: 'transactions' });
  }
  if (existing.vehicle_log_id !== null || existing.job_id !== null) {
    throw new AppError('LINKED_ENTRY');
  }
  if (existing.voided_at !== null) {
    throw new AppError('ALREADY_VOIDED');
  }

  if (req.salary_month !== undefined && existing.salary_kind === null) {
    throw new AppError('VALIDATION', {
      fields: { salary_month: 'Only salary entries have a salary month.' },
    });
  }

  let nextCatId = existing.category_id;
  let nextCatName = existing.cat_name;
  let nextSystemKey = existing.cat_system_key;

  if (req.category_id !== undefined && req.category_id !== existing.category_id) {
    const newCat = await findCategoryById(d1, req.category_id);
    if (!newCat) {
      throw new AppError('NOT_FOUND', { entity: 'category' });
    }
    if (
      newCat.system_key === 'paperwork' ||
      existing.salary_kind !== null ||
      newCat.system_key === 'salary'
    ) {
      throw new AppError('CATEGORY_NOT_ALLOWED');
    }
    if (newCat.type !== existing.type) {
      throw new AppError('VALIDATION', {
        fields: { category_id: 'Category type does not match the entry type.' },
      });
    }
    if (newCat.active !== 1) {
      throw new AppError('VALIDATION', {
        fields: { category_id: 'This category is switched off.' },
      });
    }
    nextCatId = newCat.id;
    nextCatName = newCat.name;
    nextSystemKey = newCat.system_key;
  }

  const nextTxnDate = req.txn_date ?? existing.txn_date;
  if (nextTxnDate > todayBusinessDate()) {
    throw new AppError('VALIDATION', {
      fields: { txn_date: 'Date cannot be in the future.' },
    });
  }

  const nextAmount = req.amount_paise ?? existing.amount_paise;
  const nextMethod = req.method ?? existing.method;
  const nextNote = req.note !== undefined ? (req.note?.trim() || null) : existing.note;
  const nextBillKey =
    req.bill_key !== undefined ? validateBillKeyOrThrow(req.bill_key) : existing.bill_r2_key;
  const nextSalaryMonth =
    req.salary_month !== undefined ? req.salary_month : existing.salary_month;

  let nextVehicleNo =
    req.vehicle_no !== undefined
      ? req.vehicle_no
        ? parseVehicleNoOrThrow(req.vehicle_no)
        : null
      : existing.vehicle_no;
  let nextLitres = req.litres_milli !== undefined ? req.litres_milli : existing.litres_milli;
  let nextOdometer = req.odometer_km !== undefined ? req.odometer_km : existing.odometer_km;
  let nextStation =
    req.station !== undefined ? (req.station?.trim() || null) : existing.station;

  if (nextSystemKey === 'petrol') {
    nextVehicleNo = parseVehicleNoOrThrow(nextVehicleNo);
    if (!nextLitres || nextLitres <= 0) {
      throw new AppError('VALIDATION', {
        fields: { litres_milli: 'Litres are required for petrol.' },
      });
    }
    if (
      nextOdometer !== null &&
      nextOdometer !== existing.odometer_km
    ) {
      const latest = await getLatestVehicleOdometer(d1, nextVehicleNo, existing.id);
      if (
        latest &&
        nextOdometer < latest.odometer_km &&
        !req.confirm?.includes('ODOMETER_LOWER')
      ) {
        throw new AppError('CONFIRM_REQUIRED', {
          confirm: [
            {
              code: 'ODOMETER_LOWER',
              message: `Odometer ${nextOdometer} is lower than the last reading ${latest.odometer_km} on ${latest.txn_date}.`,
              data: {
                last_odometer_km: latest.odometer_km,
                last_date: latest.txn_date,
              },
            },
          ],
        });
      }
    }
  } else if (nextCatId !== existing.category_id) {
    nextVehicleNo = null;
    nextLitres = null;
    nextOdometer = null;
    nextStation = null;
  }

  const before: Record<string, unknown> = {};
  const after: Record<string, unknown> = {};
  if (nextCatId !== existing.category_id) {
    before.category = existing.cat_name;
    after.category = nextCatName;
  }
  if (nextAmount !== existing.amount_paise) {
    before.amount_paise = existing.amount_paise;
    after.amount_paise = nextAmount;
  }
  if (nextTxnDate !== existing.txn_date) {
    before.txn_date = existing.txn_date;
    after.txn_date = nextTxnDate;
  }
  if (nextMethod !== existing.method) {
    before.method = existing.method;
    after.method = nextMethod;
  }
  if (nextNote !== existing.note) {
    before.note = existing.note;
    after.note = nextNote;
  }
  if (nextSalaryMonth !== existing.salary_month) {
    before.salary_month = existing.salary_month;
    after.salary_month = nextSalaryMonth;
  }

  const at = nowISO();
  try {
    await d1.batch([
      d1
        .prepare(
          `UPDATE transactions
              SET category_id = ?1,
                  amount_paise = ?2,
                  txn_date = ?3,
                  method = ?4,
                  note = ?5,
                  bill_r2_key = ?6,
                  vehicle_no = ?7,
                  litres_milli = ?8,
                  odometer_km = ?9,
                  station = ?10,
                  salary_month = ?11,
                  updated_at = ?12,
                  updated_by = ?13,
                  updated_by_name = ?14
            WHERE id = ?15`,
        )
        .bind(
          nextCatId,
          nextAmount,
          nextTxnDate,
          nextMethod,
          nextNote,
          nextBillKey,
          nextVehicleNo,
          nextLitres,
          nextOdometer,
          nextStation,
          nextSalaryMonth,
          at,
          actor.id,
          actor.name,
          id,
        ),
      d1InsertBranchAudit(d1, {
        actor,
        action: 'transaction.update',
        entity: 'transactions',
        entityId: id,
        summary: `Updated ${nextCatName} entry #${id}`,
        before: Object.keys(before).length > 0 ? before : null,
        after: Object.keys(after).length > 0 ? after : null,
        client,
        at,
      }),
    ]);
  } catch (err) {
    rethrowTriggerAppError(err);
  }

  const updated = await findTransactionById(d1, id);
  if (!updated) throw new AppError('INTERNAL');
  return { transaction: mapJoinedTransaction(updated) };
}

export async function voidBranchTransaction(
  d1: D1Database,
  actor: User,
  client: ClientKind | null,
  id: number,
  req: EpTxn04Request,
) {
  const existing = await findTransactionById(d1, id);
  if (!existing) {
    throw new AppError('NOT_FOUND', { entity: 'transactions' });
  }
  if (existing.vehicle_log_id !== null || existing.job_id !== null) {
    throw new AppError('LINKED_ENTRY');
  }
  if (existing.voided_at !== null) {
    throw new AppError('ALREADY_VOIDED');
  }

  const reason = req.reason.trim();
  const at = nowISO();

  try {
    await d1.batch([
      d1
        .prepare(
          `UPDATE transactions
              SET voided_at = ?1,
                  voided_by = ?2,
                  voided_by_name = ?3,
                  void_reason = ?4
            WHERE id = ?5`,
        )
        .bind(at, actor.id, actor.name, reason, id),
      d1InsertBranchAudit(d1, {
        actor,
        action: 'transaction.void',
        entity: 'transactions',
        entityId: id,
        summary: `Cancelled ${existing.cat_name} entry #${id}: ${reason}`,
        before: {
          amount_paise: existing.amount_paise,
          category: existing.cat_name,
        },
        after: {
          void_reason: reason,
        },
        client,
        at,
      }),
    ]);
  } catch (err) {
    rethrowTriggerAppError(err);
  }

  const updated = await findTransactionById(d1, id);
  if (!updated) throw new AppError('INTERNAL');
  return { transaction: mapJoinedTransaction(updated) };
}

export async function listBranchCategories(d1: D1Database, query: EpTxn05Query) {
  let activeFilter: number | null = null;
  if (query.active === 'yes' || query.active === '1' || query.active === 'true') {
    activeFilter = 1;
  } else if (query.active === 'no' || query.active === '0' || query.active === 'false') {
    activeFilter = 0;
  }
  const rows = await listCategories(d1, activeFilter);
  return { items: rows.map(mapCategoryRow) };
}

export async function createBranchCategory(
  d1: D1Database,
  req: EpTxn06Request,
) {
  const name = req.name.trim();
  const dup = await d1
    .prepare('SELECT id FROM expense_categories WHERE LOWER(name) = LOWER(?1) LIMIT 1')
    .bind(name)
    .first<{ id: number }>();
  if (dup) {
    throw new AppError('EXISTS', {
      fields: { name: 'A category with this name already exists.' },
    });
  }

  const maxRow = await d1
    .prepare('SELECT COALESCE(MAX(sort_order), 0) AS m FROM expense_categories WHERE type = ?1')
    .bind(req.type)
    .first<{ m: number }>();
  const sortOrder = Number(maxRow?.m ?? 0) + 10;

  const inserted = await d1
    .prepare(
      `INSERT INTO expense_categories (name, type, system_key, active, sort_order)
       VALUES (?1, ?2, NULL, 1, ?3)
       RETURNING id, name, type, system_key, active, sort_order`,
    )
    .bind(name, req.type, sortOrder)
    .first<{
      id: number;
      name: string;
      type: string;
      system_key: string | null;
      active: number;
      sort_order: number;
    }>();

  if (!inserted) throw new AppError('INTERNAL');
  return mapCategoryRow(inserted);
}

export async function updateBranchCategory(
  d1: D1Database,
  id: number,
  req: EpTxn07Request,
) {
  const existing = await findCategoryById(d1, id);
  if (!existing) {
    throw new AppError('NOT_FOUND', { entity: 'category' });
  }
  if (existing.system_key !== null) {
    throw new AppError('FORBIDDEN');
  }

  let nextName = existing.name;
  if (req.name !== undefined) {
    nextName = req.name.trim();
    const dup = await d1
      .prepare(
        'SELECT id FROM expense_categories WHERE LOWER(name) = LOWER(?1) AND id <> ?2 LIMIT 1',
      )
      .bind(nextName, id)
      .first<{ id: number }>();
    if (dup) {
      throw new AppError('EXISTS', {
        fields: { name: 'A category with this name already exists.' },
      });
    }
  }

  const nextActive = req.active !== undefined ? (req.active ? 1 : 0) : existing.active;
  const nextOrder = req.sort_order ?? existing.sort_order;

  const updated = await d1
    .prepare(
      `UPDATE expense_categories
          SET name = ?1, active = ?2, sort_order = ?3
        WHERE id = ?4
        RETURNING id, name, type, system_key, active, sort_order`,
    )
    .bind(nextName, nextActive, nextOrder, id)
    .first<{
      id: number;
      name: string;
      type: string;
      system_key: string | null;
      active: number;
      sort_order: number;
    }>();

  if (!updated) throw new AppError('INTERNAL');
  return mapCategoryRow(updated);
}

export async function listBranchPetrolVehicles(d1: D1Database) {
  const items = await listPetrolVehicles(d1);
  return { items };
}
