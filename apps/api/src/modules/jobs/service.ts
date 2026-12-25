import { cleanIndianPhone, isValidIndianPhone } from '@pulikkal/shared/phone';
import type {
  ClientKind,
  EpJob01Query,
  EpJob02Request,
  EpJob04Request,
  EpJob05Request,
  EpJob06Request,
  JobStatus,
  User,
} from '@pulikkal/shared/types';
import type { BranchDb } from '../../db/client';
import type { IdempotencyContext } from '../../env';
import { AppError, rethrowTriggerAppError } from '../../lib/errors';
import { buildIdempotencyD1Insert, parseOffsetCursor, storeIdempotencySummary } from '../../lib/http';
import { uid } from '../../lib/ids';
import { nowISO, todayBusinessDate } from '../../lib/time';
import { getBranchSettings } from '../settings/service';
import {
  findCategoryBySystemKey,
  findTransactionById,
  findTransactionByUid,
  mapJoinedTransaction,
} from '../transactions/queries';
import {
  findJobById,
  findJobByUid,
  listJobPayments,
  listJobsWithTotals,
  mapJobRow,
} from './queries';

const STATUS_ORDER: Record<'received' | 'submitted' | 'finished' | 'delivered', number> = {
  received: 0,
  submitted: 1,
  finished: 2,
  delivered: 3,
};

function cleanPhoneOrThrow(raw: string): string {
  const cleaned = cleanIndianPhone(raw);
  if (!isValidIndianPhone(cleaned)) {
    throw new AppError('VALIDATION', {
      fields: { phone: 'Enter a valid 10-digit Indian mobile number.' },
    });
  }
  return cleaned;
}

export async function listBranchJobs(d1: D1Database, query: EpJob01Query) {
  const limit = query.limit ? Number(query.limit) : 50;
  const offset = parseOffsetCursor(query.cursor);
  return listJobsWithTotals(
    d1,
    {
      status: query.status,
      kind: query.kind,
      from: query.from,
      to: query.to,
      q: query.q,
    },
    limit,
    offset,
  );
}

export async function createPaperworkJob(
  db: BranchDb,
  d1: D1Database,
  actor: User,
  client: ClientKind | null,
  req: EpJob02Request,
  idem: IdempotencyContext,
) {
  const settings = await getBranchSettings(db);
  const kindObj = settings.paperwork_kinds.find((k) => k.active && k.code === req.kind);
  if (!kindObj) {
    throw new AppError('VALIDATION', {
      fields: { kind: 'Choose an active paperwork kind of this branch.' },
    });
  }

  const phone = cleanPhoneOrThrow(req.phone);
  const today = todayBusinessDate();
  const receivedOn = req.received_on ?? today;
  if (receivedOn > today) {
    throw new AppError('VALIDATION', {
      fields: { received_on: 'Date received cannot be in the future.' },
    });
  }

  const agreedFeePaise = req.agreed_fee_paise ?? kindObj.fee_paise;
  if (req.payment && req.payment.amount_paise > agreedFeePaise) {
    throw new AppError('AMOUNT_EXCEEDS_BALANCE');
  }

  const paperworkCat = await findCategoryBySystemKey(d1, 'paperwork');
  if (!paperworkCat) {
    throw new AppError('INTERNAL');
  }

  const jobUid = uid();
  const at = nowISO();
  const note = req.note?.trim() || null;

  const statements: D1PreparedStatement[] = [
    d1
      .prepare(
        `INSERT INTO paperwork_jobs (
           uid, customer_name, phone, vehicle_no, kind, agreed_fee_paise, status,
           cancel_reason, received_on, note, created_at, created_by, created_by_name
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, 'received', NULL, ?7, ?8, ?9, ?10, ?11)`,
      )
      .bind(
        jobUid,
        req.customer_name,
        phone,
        req.vehicle_no ?? null,
        kindObj.code,
        agreedFeePaise,
        receivedOn,
        note,
        at,
        actor.id,
        actor.name,
      ),
  ];

  if (req.payment) {
    statements.push(
      d1
        .prepare(
          `INSERT INTO transactions (
             uid, type, category_id, amount_paise, txn_date, method, note, job_id,
             created_at, created_by, created_by_name
           ) VALUES (?1, 'income', ?2, ?3, ?4, ?5, NULL, (SELECT id FROM paperwork_jobs WHERE uid = ?6), ?7, ?8, ?9)`,
        )
        .bind(
          uid(),
          paperworkCat.id,
          req.payment.amount_paise,
          receivedOn,
          req.payment.method,
          jobUid,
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
         VALUES (?1, ?2, ?3, ?4, 'job.create', 'paperwork_jobs', (SELECT id FROM paperwork_jobs WHERE uid = ?5), NULL, ?6, NULL, ?7, ?8)`,
      )
      .bind(
        at,
        actor.id,
        actor.name,
        actor.role,
        jobUid,
        `Added paperwork job for ${req.customer_name} (${kindObj.label})`,
        JSON.stringify({
          customer_name: req.customer_name,
          kind: kindObj.code,
          agreed_fee_paise: agreedFeePaise,
        }),
        client,
      ),
    buildIdempotencyD1Insert(d1, idem, actor.id, jobUid, at),
  );

  try {
    await d1.batch(statements);
  } catch (err) {
    rethrowTriggerAppError(err);
  }

  const createdRow = await findJobByUid(d1, jobUid);
  if (!createdRow) throw new AppError('INTERNAL');
  const paymentRows = await listJobPayments(d1, createdRow.id);
  const response = {
    job: mapJobRow(createdRow),
    payments: paymentRows.map(mapJoinedTransaction),
  };
  await storeIdempotencySummary(d1, idem, response, 200);
  return response;
}

export async function getPaperworkJobDetail(d1: D1Database, id: number) {
  const row = await findJobById(d1, id);
  if (!row) {
    throw new AppError('NOT_FOUND', { entity: 'paperwork_jobs' });
  }
  const paymentRows = await listJobPayments(d1, id);
  return {
    job: mapJobRow(row),
    payments: paymentRows.map(mapJoinedTransaction),
  };
}

export async function updatePaperworkJob(
  db: BranchDb,
  d1: D1Database,
  actor: User,
  client: ClientKind | null,
  id: number,
  req: EpJob04Request,
) {
  const existing = await findJobById(d1, id);
  if (!existing) {
    throw new AppError('NOT_FOUND', { entity: 'paperwork_jobs' });
  }
  if (existing.status === 'cancelled') {
    throw new AppError('WRONG_STATUS');
  }

  const nextPhone = req.phone !== undefined ? cleanPhoneOrThrow(req.phone) : existing.phone;
  const nextName = req.customer_name ?? existing.customer_name;
  const nextVehicle = req.vehicle_no !== undefined ? req.vehicle_no : existing.vehicle_no;
  let nextKind = existing.kind;
  if (req.kind !== undefined && req.kind !== existing.kind) {
    const settings = await getBranchSettings(db);
    const kindObj = settings.paperwork_kinds.find((k) => k.active && k.code === req.kind);
    if (!kindObj) {
      throw new AppError('VALIDATION', {
        fields: { kind: 'Choose an active paperwork kind of this branch.' },
      });
    }
    nextKind = kindObj.code;
  }

  const nextReceivedOn = req.received_on ?? existing.received_on;
  if (nextReceivedOn > todayBusinessDate()) {
    throw new AppError('VALIDATION', {
      fields: { received_on: 'Date received cannot be in the future.' },
    });
  }

  const paidPaise = Number(existing.paid_paise ?? 0);
  const nextAgreed = req.agreed_fee_paise ?? existing.agreed_fee_paise;
  if (nextAgreed < paidPaise) {
    throw new AppError('FEE_BELOW_PAID');
  }

  const nextNote = req.note !== undefined ? (req.note?.trim() || null) : existing.note;

  const currentStatus = existing.status as JobStatus;
  let nextStatus: JobStatus = currentStatus;
  let nextCancelReason = existing.cancel_reason;
  const statusChanged = req.status !== undefined && req.status !== currentStatus;

  if (req.status !== undefined && req.status !== currentStatus) {
    if (currentStatus === 'delivered') {
      throw new AppError('WRONG_STATUS');
    }
    if (req.status === 'cancelled') {
      if (!req.cancel_reason || req.cancel_reason.trim().length < 5) {
        throw new AppError('VALIDATION', {
          fields: { cancel_reason: 'Enter a reason (at least 5 characters).' },
        });
      }
      nextStatus = 'cancelled';
      nextCancelReason = req.cancel_reason.trim();
    } else {
      const fromOrder = STATUS_ORDER[currentStatus as keyof typeof STATUS_ORDER];
      const toOrder = STATUS_ORDER[req.status as keyof typeof STATUS_ORDER];
      if (toOrder < fromOrder) {
        throw new AppError('WRONG_STATUS');
      }
      nextStatus = req.status;
      nextCancelReason = null;
    }
  }

  const before: Record<string, unknown> = {};
  const after: Record<string, unknown> = {};
  if (nextName !== existing.customer_name) {
    before.customer_name = existing.customer_name;
    after.customer_name = nextName;
  }
  if (nextPhone !== existing.phone) {
    before.phone = existing.phone;
    after.phone = nextPhone;
  }
  if (nextVehicle !== existing.vehicle_no) {
    before.vehicle_no = existing.vehicle_no;
    after.vehicle_no = nextVehicle;
  }
  if (nextKind !== existing.kind) {
    before.kind = existing.kind;
    after.kind = nextKind;
  }
  if (nextAgreed !== existing.agreed_fee_paise) {
    before.agreed_fee_paise = existing.agreed_fee_paise;
    after.agreed_fee_paise = nextAgreed;
  }
  if (nextReceivedOn !== existing.received_on) {
    before.received_on = existing.received_on;
    after.received_on = nextReceivedOn;
  }
  if (nextNote !== existing.note) {
    before.note = existing.note;
    after.note = nextNote;
  }
  if (nextStatus !== currentStatus) {
    before.status = currentStatus;
    after.status = nextStatus;
    if (nextCancelReason !== existing.cancel_reason) {
      before.cancel_reason = existing.cancel_reason;
      after.cancel_reason = nextCancelReason;
    }
  }

  const at = nowISO();
  try {
    await d1.batch([
      d1
        .prepare(
          `UPDATE paperwork_jobs
              SET customer_name = ?1,
                  phone = ?2,
                  vehicle_no = ?3,
                  kind = ?4,
                  agreed_fee_paise = ?5,
                  received_on = ?6,
                  note = ?7,
                  status = ?8,
                  cancel_reason = ?9,
                  updated_at = ?10,
                  updated_by = ?11,
                  updated_by_name = ?12
            WHERE id = ?13`,
        )
        .bind(
          nextName,
          nextPhone,
          nextVehicle,
          nextKind,
          nextAgreed,
          nextReceivedOn,
          nextNote,
          nextStatus,
          nextCancelReason,
          at,
          actor.id,
          actor.name,
          id,
        ),
      d1
        .prepare(
          `INSERT INTO audit_log (at, actor_id, actor_name, actor_role, action, entity, entity_id, student_id, summary, before_json, after_json, client)
           VALUES (?1, ?2, ?3, ?4, ?5, 'paperwork_jobs', ?6, NULL, ?7, ?8, ?9, ?10)`,
        )
        .bind(
          at,
          actor.id,
          actor.name,
          actor.role,
          statusChanged ? 'job.status' : 'job.update',
          id,
          statusChanged
            ? `Paperwork job of ${nextName}: ${currentStatus} to ${nextStatus}`
            : `Updated paperwork job of ${nextName}`,
          Object.keys(before).length > 0 ? JSON.stringify(before) : null,
          Object.keys(after).length > 0 ? JSON.stringify(after) : null,
          client,
        ),
    ]);
  } catch (err) {
    rethrowTriggerAppError(err);
  }

  const updated = await findJobById(d1, id);
  if (!updated) throw new AppError('INTERNAL');
  return { job: mapJobRow(updated) };
}

export async function recordJobPayment(
  d1: D1Database,
  actor: User,
  client: ClientKind | null,
  id: number,
  req: EpJob05Request,
  idem: IdempotencyContext,
) {
  const existing = await findJobById(d1, id);
  if (!existing) {
    throw new AppError('NOT_FOUND', { entity: 'paperwork_jobs' });
  }
  if (existing.status === 'cancelled') {
    throw new AppError('WRONG_STATUS');
  }

  const today = todayBusinessDate();
  const txnDate = req.txn_date ?? today;
  if (txnDate > today) {
    throw new AppError('VALIDATION', {
      fields: { txn_date: 'Payment date cannot be in the future.' },
    });
  }

  const jobObj = mapJobRow(existing);
  if (req.amount_paise > jobObj.balance_paise) {
    throw new AppError('AMOUNT_EXCEEDS_BALANCE');
  }

  const paperworkCat = await findCategoryBySystemKey(d1, 'paperwork');
  if (!paperworkCat) {
    throw new AppError('INTERNAL');
  }

  const txnUid = uid();
  const at = nowISO();
  const note = req.note?.trim() || null;

  try {
    await d1.batch([
      d1
        .prepare(
          `INSERT INTO transactions (
             uid, type, category_id, amount_paise, txn_date, method, note, job_id,
             created_at, created_by, created_by_name
           ) VALUES (?1, 'income', ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)`,
        )
        .bind(
          txnUid,
          paperworkCat.id,
          req.amount_paise,
          txnDate,
          req.method,
          note,
          id,
          at,
          actor.id,
          actor.name,
        ),
      d1
        .prepare(
          `INSERT INTO audit_log (at, actor_id, actor_name, actor_role, action, entity, entity_id, student_id, summary, before_json, after_json, client)
           VALUES (?1, ?2, ?3, ?4, 'job.payment', 'transactions', (SELECT id FROM transactions WHERE uid = ?5), NULL, ?6, NULL, ?7, ?8)`,
        )
        .bind(
          at,
          actor.id,
          actor.name,
          actor.role,
          txnUid,
          `Payment of ${req.amount_paise} paise for paperwork job of ${existing.customer_name}`,
          JSON.stringify({
            job_id: id,
            amount_paise: req.amount_paise,
            method: req.method,
          }),
          client,
        ),
      buildIdempotencyD1Insert(d1, idem, actor.id, txnUid, at),
    ]);
  } catch (err) {
    rethrowTriggerAppError(err);
  }

  const [updatedJob, createdTxn] = await Promise.all([
    findJobById(d1, id),
    findTransactionByUid(d1, txnUid),
  ]);
  if (!updatedJob || !createdTxn) throw new AppError('INTERNAL');
  const response = {
    job: mapJobRow(updatedJob),
    payment: mapJoinedTransaction(createdTxn),
  };
  await storeIdempotencySummary(d1, idem, response, 200);
  return response;
}

export async function voidJobPayment(
  d1: D1Database,
  actor: User,
  client: ClientKind | null,
  id: number,
  txnId: number,
  req: EpJob06Request,
) {
  const existingJob = await findJobById(d1, id);
  if (!existingJob) {
    throw new AppError('NOT_FOUND', { entity: 'paperwork_jobs' });
  }

  const paymentRow = await findTransactionById(d1, txnId);
  if (!paymentRow || paymentRow.job_id !== id) {
    throw new AppError('NOT_FOUND', { entity: 'transactions' });
  }
  if (paymentRow.voided_at !== null) {
    throw new AppError('ALREADY_VOIDED');
  }

  const reason = req.reason.trim();
  const at = nowISO();

  try {
    await d1.batch([
      d1
        .prepare(
          `UPDATE transactions
              SET voided_at = ?1, voided_by = ?2, voided_by_name = ?3, void_reason = ?4
            WHERE id = ?5`,
        )
        .bind(at, actor.id, actor.name, reason, txnId),
      d1
        .prepare(
          `INSERT INTO audit_log (at, actor_id, actor_name, actor_role, action, entity, entity_id, student_id, summary, before_json, after_json, client)
           VALUES (?1, ?2, ?3, ?4, 'job.payment_void', 'transactions', ?5, NULL, ?6, ?7, ?8, ?9)`,
        )
        .bind(
          at,
          actor.id,
          actor.name,
          actor.role,
          txnId,
          `Cancelled payment of ${paymentRow.amount_paise} paise for paperwork job of ${existingJob.customer_name}: ${reason}`,
          JSON.stringify({ job_id: id, amount_paise: paymentRow.amount_paise }),
          JSON.stringify({ void_reason: reason }),
          client,
        ),
    ]);
  } catch (err) {
    rethrowTriggerAppError(err);
  }

  const [updatedJob, updatedPayment] = await Promise.all([
    findJobById(d1, id),
    findTransactionById(d1, txnId),
  ]);
  if (!updatedJob || !updatedPayment) throw new AppError('INTERNAL');
  return {
    job: mapJobRow(updatedJob),
    payment: mapJoinedTransaction(updatedPayment),
  };
}
