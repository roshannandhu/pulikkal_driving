import {
  cleanIndianPhone,
  epJob01QuerySchema,
  epJob01ResponseSchema,
  epJob02RequestSchema,
  epJob04RequestSchema,
  epJob04ResponseSchema,
  epJob05RequestSchema,
  epJob06RequestSchema,
  errorMessage,
  errorStatus,
  jobDetailResponseSchema,
  jobPaymentResponseSchema,
  todayIST,
  type EpJob01Query,
  type EpJob05Request,
  type EpJob06Request,
  type Job,
  type PaperworkKind,
  type Transaction,
} from '@pulikkal/shared';
import type { z } from 'zod';
import type { StoredJob } from '../seed';
import { appendBranchActivity, type BranchStore } from '../store';
import { addLinkedTransaction, normalizeVehicle, parsePositiveId } from './money';
import { MockHttpError, type RouteEntry } from './types';

// Paperwork jobs (D-108; docs/05 section 13.2). The rules of docs/04 section 12 (the balance of a job,
// the fee against what is paid, the status moves) are checked by the forms and by the real API; here
// they appear only through "fail next" (docs/17 section 2.3, rule 1). No route queues a message.

function paymentsOf(branch: BranchStore, jobId: number): Transaction[] {
  return branch.transactions
    .filter((t) => t.link?.kind === 'job' && t.link.id === jobId)
    .sort((a, b) => b.txn_date.localeCompare(a.txn_date) || b.id - a.id);
}

/** BR-JOB-03: paid is added up when read; the balance of a cancelled job is 0. */
function toJob(branch: BranchStore, stored: StoredJob): Job {
  const paid_paise = paymentsOf(branch, stored.id)
    .filter((t) => t.voided_at === null)
    .reduce((sum, t) => sum + t.amount_paise, 0);
  return {
    ...structuredClone(stored),
    paid_paise,
    balance_paise: stored.status === 'cancelled' ? 0 : Math.max(0, stored.agreed_fee_paise - paid_paise),
  };
}

function findJob(branch: BranchStore, rawId: string): StoredJob {
  const id = parsePositiveId(rawId);
  const job = branch.jobs.find((j) => j.id === id);
  if (!job) {
    throw new MockHttpError({
      status: errorStatus('NOT_FOUND'),
      code: 'NOT_FOUND',
      message: 'Job not found.',
    });
  }
  return job;
}

/** Look-up: the standard fee comes from the kind, which must be one the branch offers. */
function findKind(branch: BranchStore, code: string): PaperworkKind {
  const kind = branch.settings.paperwork_kinds.find((k) => k.active && k.code === code);
  if (!kind) {
    throw new MockHttpError({
      status: errorStatus('VALIDATION'),
      code: 'VALIDATION',
      message: errorMessage('VALIDATION'),
      fields: { kind: 'Choose one of the kinds of paperwork of this branch.' },
    });
  }
  return kind;
}

function addPayment(
  branch: BranchStore,
  job: StoredJob,
  payment: { amount_paise: number; method: Transaction['method']; txn_date: string; note?: string },
  createdAt: string,
  createdByName: string,
): Transaction {
  return addLinkedTransaction(branch, {
    system_key: 'paperwork',
    link: { kind: 'job', id: job.id },
    amount_paise: payment.amount_paise,
    txn_date: payment.txn_date,
    method: payment.method,
    note: payment.note || null,
    created_at: createdAt,
    created_by_name: createdByName,
  });
}

export const jobRoutes: RouteEntry[] = [
  {
    ep: 'EP-JOB-01',
    method: 'GET',
    path: '/api/jobs',
    branchScoped: true,
    query: epJob01QuerySchema,
    response: epJob01ResponseSchema,
    run({ query, branch }) {
      const q = query as EpJob01Query;
      const limit = q.limit ? Number(q.limit) : 50;
      const offset = q.cursor && /^\d+$/.test(q.cursor) ? Number(q.cursor) : 0;
      // BR-JOB-08: the name contains, the phone's digits, the vehicle number.
      const needle = q.q?.trim() ?? '';
      const nameNeedle = needle.toLowerCase();
      const vehicleNeedle = normalizeVehicle(needle);
      const phoneNeedle = /^[\d\s+]+$/.test(needle) ? needle.replace(/\D/g, '') : '';

      const filtered = branch!.jobs
        .filter((job) => {
          if (q.status && job.status !== q.status) return false;
          if (q.kind && job.kind !== q.kind) return false;
          if (q.from && job.received_on < q.from) return false;
          if (q.to && job.received_on > q.to) return false;
          if (!needle) return true;
          return (
            job.customer_name.toLowerCase().includes(nameNeedle) ||
            (vehicleNeedle !== null && (job.vehicle_no ?? '').includes(vehicleNeedle)) ||
            (phoneNeedle !== '' && job.phone.includes(phoneNeedle))
          );
        })
        .sort((a, b) => b.received_on.localeCompare(a.received_on) || b.id - a.id)
        .map((job) => toJob(branch!, job));

      const open = filtered.filter((job) => job.status !== 'cancelled');
      const page = filtered.slice(offset, offset + limit);
      const nextOffset = offset + page.length;
      return {
        items: page,
        next_cursor: nextOffset < filtered.length ? String(nextOffset) : null,
        // For the filter: agreed and balance leave out cancelled jobs; paid counts every job.
        totals: {
          count: filtered.length,
          agreed_paise: open.reduce((sum, job) => sum + job.agreed_fee_paise, 0),
          paid_paise: filtered.reduce((sum, job) => sum + job.paid_paise, 0),
          balance_paise: open.reduce((sum, job) => sum + job.balance_paise, 0),
        },
      };
    },
  },
  {
    ep: 'EP-JOB-02',
    method: 'POST',
    path: '/api/jobs',
    branchScoped: true,
    request: epJob02RequestSchema,
    response: jobDetailResponseSchema,
    run({ body, branch, user, now, client }) {
      const b = body as z.output<typeof epJob02RequestSchema>;
      const kind = findKind(branch!, b.kind);
      const createdAt = now.toISOString();
      const createdByName = user?.name ?? 'Staff';
      const job: StoredJob = {
        id: branch!.nextJobId++,
        customer_name: b.customer_name,
        phone: cleanIndianPhone(b.phone),
        vehicle_no: b.vehicle_no ?? null,
        kind: kind.code,
        agreed_fee_paise: b.agreed_fee_paise ?? kind.fee_paise,
        status: 'received',
        cancel_reason: null,
        received_on: b.received_on ?? todayIST(now),
        note: b.note || null,
        created_at: createdAt,
        created_by_name: createdByName,
        updated_at: null,
      };
      branch!.jobs.unshift(job);
      // The first payment, when there is one, is dated `received_on` (BR-JOB-03).
      if (b.payment) {
        addPayment(branch!, job, { ...b.payment, txn_date: job.received_on }, createdAt, createdByName);
      }

      appendBranchActivity(branch!, {
        actor: user,
        action: 'job.create',
        entity: 'paperwork_jobs',
        entity_id: job.id,
        summary: `Added a paperwork job for ${job.customer_name} (${kind.label})`,
        after: { id: job.id, kind: job.kind, agreed_fee_paise: job.agreed_fee_paise },
        client,
      });

      return { job: toJob(branch!, job), payments: structuredClone(paymentsOf(branch!, job.id)) };
    },
  },
  {
    ep: 'EP-JOB-03',
    method: 'GET',
    path: '/api/jobs/:id',
    branchScoped: true,
    response: jobDetailResponseSchema,
    run({ params, branch }) {
      const job = findJob(branch!, params.id);
      return { job: toJob(branch!, job), payments: structuredClone(paymentsOf(branch!, job.id)) };
    },
  },
  {
    ep: 'EP-JOB-04',
    method: 'PATCH',
    path: '/api/jobs/:id',
    branchScoped: true,
    request: epJob04RequestSchema,
    response: epJob04ResponseSchema,
    run({ params, body, branch, user, now, client }) {
      const job = findJob(branch!, params.id);
      const b = body as z.output<typeof epJob04RequestSchema>;
      // Looked up before anything is changed, so a refused request changes nothing.
      const kind = b.kind !== undefined && b.kind !== job.kind ? findKind(branch!, b.kind) : null;
      const before = structuredClone(job);

      if (b.customer_name !== undefined) job.customer_name = b.customer_name;
      if (b.phone !== undefined) job.phone = cleanIndianPhone(b.phone);
      if (b.vehicle_no !== undefined) job.vehicle_no = b.vehicle_no;
      if (kind) job.kind = kind.code;
      if (b.agreed_fee_paise !== undefined) job.agreed_fee_paise = b.agreed_fee_paise;
      if (b.received_on !== undefined) job.received_on = b.received_on;
      if (b.note !== undefined) job.note = b.note || null;
      const statusChanged = b.status !== undefined && b.status !== job.status;
      if (b.status !== undefined) {
        job.status = b.status;
        // The reason belongs to a cancelled job and to no other (docs/03 section 3.12).
        job.cancel_reason = b.status === 'cancelled' ? (b.cancel_reason ?? null) : null;
      }
      job.updated_at = now.toISOString();

      const changed = (Object.keys(before) as (keyof StoredJob)[]).filter(
        (key) => key !== 'updated_at' && before[key] !== job[key],
      );
      appendBranchActivity(branch!, {
        actor: user,
        // A request that changes the status is `job.status`, with any other changed fields in the same row.
        action: statusChanged ? 'job.status' : 'job.update',
        entity: 'paperwork_jobs',
        entity_id: job.id,
        summary: statusChanged
          ? `Paperwork job of ${job.customer_name}: ${before.status} to ${job.status}`
          : `Updated the paperwork job of ${job.customer_name}`,
        before: Object.fromEntries(changed.map((key) => [key, before[key]])),
        after: Object.fromEntries(changed.map((key) => [key, job[key]])),
        client,
      });

      return { job: toJob(branch!, job) };
    },
  },
  {
    ep: 'EP-JOB-05',
    method: 'POST',
    path: '/api/jobs/:id/payments',
    branchScoped: true,
    request: epJob05RequestSchema,
    response: jobPaymentResponseSchema,
    run({ params, body, branch, user, now, client }) {
      const job = findJob(branch!, params.id);
      const b = body as EpJob05Request;
      const payment = addPayment(
        branch!,
        job,
        { amount_paise: b.amount_paise, method: b.method, txn_date: b.txn_date ?? todayIST(now), note: b.note },
        now.toISOString(),
        user?.name ?? 'Staff',
      );

      appendBranchActivity(branch!, {
        actor: user,
        action: 'job.payment',
        entity: 'transactions',
        entity_id: payment.id,
        summary: `Payment of ${payment.amount_paise} paise for the paperwork job of ${job.customer_name}`,
        after: { job_id: job.id, amount_paise: payment.amount_paise, method: payment.method },
        client,
      });

      return { job: toJob(branch!, job), payment: structuredClone(payment) };
    },
  },
  {
    ep: 'EP-JOB-06',
    method: 'POST',
    path: '/api/jobs/:id/payments/:txnId/void',
    branchScoped: true,
    request: epJob06RequestSchema,
    response: jobPaymentResponseSchema,
    run({ params, body, branch, user, now, client }) {
      const job = findJob(branch!, params.id);
      const txnId = parsePositiveId(params.txnId, 'txnId');
      // NOT_FOUND when the transaction is not a payment of this job.
      const payment = paymentsOf(branch!, job.id).find((t) => t.id === txnId);
      if (!payment) {
        throw new MockHttpError({
          status: errorStatus('NOT_FOUND'),
          code: 'NOT_FOUND',
          message: 'Payment not found.',
        });
      }
      if (payment.voided_at === null) {
        payment.voided_at = now.toISOString();
        payment.voided_by_name = user?.name ?? 'Staff';
        payment.void_reason = (body as EpJob06Request).reason;

        appendBranchActivity(branch!, {
          actor: user,
          action: 'job.payment_void',
          entity: 'transactions',
          entity_id: payment.id,
          summary: `Cancelled a payment of the paperwork job of ${job.customer_name}: ${payment.void_reason}`,
          client,
        });
      }
      // As EP-TXN-04 in the mock: a second cancellation changes nothing (ALREADY_VOIDED is the server's).
      return { job: toJob(branch!, job), payment: structuredClone(payment) };
    },
  },
];
