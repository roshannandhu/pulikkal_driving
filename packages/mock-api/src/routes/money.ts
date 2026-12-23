import {
  categorySchema,
  epTxn01QuerySchema,
  epTxn01ResponseSchema,
  epTxn02RequestSchema,
  epTxn02ResponseSchema,
  epTxn03RequestSchema,
  epTxn03ResponseSchema,
  epTxn04RequestSchema,
  epTxn04ResponseSchema,
  epTxn05QuerySchema,
  epTxn05ResponseSchema,
  epTxn06RequestSchema,
  epTxn07RequestSchema,
  epTxn08ResponseSchema,
  errorMessage,
  errorStatus,
  type Category,
  type EpTxn01Query,
  type EpTxn02Request,
  type EpTxn03Request,
  type EpTxn04Request,
  type EpTxn05Query,
  type EpTxn06Request,
  type EpTxn07Request,
  type Transaction,
} from '@pulikkal/shared';
import { appendBranchActivity, type BranchStore } from '../store';
import { MockHttpError, type RouteEntry } from './types';

export function parsePositiveId(raw: string, field = 'id'): number {
  if (!/^[1-9]\d*$/.test(raw)) {
    throw new MockHttpError({
      status: errorStatus('VALIDATION'),
      code: 'VALIDATION',
      message: errorMessage('VALIDATION'),
      fields: { [field]: 'Invalid ID' },
    });
  }
  return Number(raw);
}

/**
 * A row of a vehicle log entry or of a paperwork job is changed only there (BR-VEH-07, BR-JOB-06).
 * One of the answers the mock keeps (docs/17 section 2.3, rule 1), because the money lists show it.
 */
function refuseLinked(tx: Transaction): void {
  if (tx.link !== null) {
    throw new MockHttpError({
      status: errorStatus('LINKED_ENTRY'),
      code: 'LINKED_ENTRY',
      message: errorMessage('LINKED_ENTRY'),
    });
  }
}

export function normalizeVehicle(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw.replace(/\s+/g, '').toUpperCase();
  return cleaned.length > 0 ? cleaned : null;
}

/**
 * Writes one linked money row: the fuel or another expense of a vehicle log entry (in the `petrol` or
 * `vehicle` system category, BR-VEH-03) or a payment of a paperwork job (in `paperwork`, BR-JOB-03).
 * Only the vehicle log and job routes call it; EP-TXN-02 never creates a linked row.
 */
export function addLinkedTransaction(
  branch: BranchStore,
  row: {
    system_key: 'petrol' | 'vehicle' | 'paperwork';
    link: NonNullable<Transaction['link']>;
    amount_paise: number;
    txn_date: string;
    method: Transaction['method'];
    created_at: string;
    created_by_name: string;
    note?: string | null;
    vehicle_no?: string | null;
    litres_milli?: number | null;
    odometer_km?: number | null;
    station?: string | null;
  },
): Transaction {
  const category = branch.categories.find((c) => c.system_key === row.system_key);
  if (!category) {
    throw new MockHttpError({
      status: errorStatus('NOT_FOUND'),
      code: 'NOT_FOUND',
      message: 'Category not found.',
    });
  }
  const tx: Transaction = {
    id: branch.nextTransactionId++,
    type: category.type,
    category: structuredClone(category),
    amount_paise: row.amount_paise,
    txn_date: row.txn_date,
    method: row.method,
    note: row.note ?? null,
    bill_key: null,
    staff: null,
    salary_kind: null,
    salary_month: null,
    vehicle_no: row.vehicle_no ?? null,
    litres_milli: row.litres_milli ?? null,
    odometer_km: row.odometer_km ?? null,
    station: row.station ?? null,
    created_at: row.created_at,
    created_by_name: row.created_by_name,
    updated_at: null,
    voided_at: null,
    voided_by_name: null,
    void_reason: null,
    link: row.link,
  };
  branch.transactions.unshift(tx);
  return tx;
}

export const moneyRoutes: RouteEntry[] = [
  {
    ep: 'EP-TXN-01',
    method: 'GET',
    path: '/api/transactions',
    branchScoped: true,
    query: epTxn01QuerySchema,
    response: epTxn01ResponseSchema,
    run({ query, branch }) {
      const q = query as EpTxn01Query;
      const limit = q.limit ? Number(q.limit) : 50;
      const offset = q.cursor && /^\d+$/.test(q.cursor) ? Number(q.cursor) : 0;
      const voidedFilter = q.voided ?? 'no';
      const needle = q.q?.trim().toLowerCase() ?? '';
      const vehicleNeedle = q.vehicle_no ? normalizeVehicle(q.vehicle_no) : null;

      const filtered = branch!.transactions
        .filter((t) => {
          if (q.type && t.type !== q.type) return false;
          if (q.category_id && t.category.id !== Number(q.category_id)) return false;
          if (q.from && t.txn_date < q.from) return false;
          if (q.to && t.txn_date > q.to) return false;
          if (q.staff_id && t.staff?.id !== Number(q.staff_id)) return false;
          if (vehicleNeedle && normalizeVehicle(t.vehicle_no) !== vehicleNeedle) return false;
          if (voidedFilter === 'no' && t.voided_at !== null) return false;
          if (voidedFilter === 'yes' && t.voided_at === null) return false;
          if (needle) {
            const hay = [
              t.note ?? '',
              t.category.name,
              t.vehicle_no ?? '',
              t.station ?? '',
              t.staff?.name ?? '',
            ]
              .join(' ')
              .toLowerCase();
            if (!hay.includes(needle)) return false;
          }
          return true;
        })
        .sort((a, b) => b.txn_date.localeCompare(a.txn_date) || b.id - a.id);

      let expense_paise = 0;
      let income_paise = 0;
      for (const t of filtered) {
        if (t.voided_at !== null) continue;
        if (t.type === 'expense') expense_paise += t.amount_paise;
        else income_paise += t.amount_paise;
      }

      const page = filtered.slice(offset, offset + limit).map((t) => structuredClone(t));
      const nextOffset = offset + page.length;

      return {
        items: page,
        next_cursor: nextOffset < filtered.length ? String(nextOffset) : null,
        totals: {
          expense_paise,
          income_paise,
          count: filtered.length,
        },
      };
    },
  },
  {
    ep: 'EP-TXN-02',
    method: 'POST',
    path: '/api/transactions',
    branchScoped: true,
    request: epTxn02RequestSchema,
    response: epTxn02ResponseSchema,
    run({ body, branch, user, now }) {
      const b = body as EpTxn02Request;
      const category = branch!.categories.find((c) => c.id === b.category_id);
      if (!category) {
        throw new MockHttpError({
          status: errorStatus('NOT_FOUND'),
          code: 'NOT_FOUND',
          message: 'Category not found.',
        });
      }

      const tx: Transaction = {
        id: branch!.nextTransactionId++,
        type: b.type,
        category: structuredClone(category),
        amount_paise: b.amount_paise,
        txn_date: b.txn_date,
        method: b.method,
        note: b.note?.trim() || null,
        bill_key: b.bill_key?.trim() || null,
        staff: null,
        salary_kind: null,
        salary_month: null,
        vehicle_no: normalizeVehicle(b.vehicle_no),
        litres_milli: b.litres_milli ?? null,
        odometer_km: b.odometer_km ?? null,
        station: b.station?.trim() || null,
        created_at: now.toISOString(),
        created_by_name: user?.name ?? 'Staff',
        updated_at: null,
        voided_at: null,
        voided_by_name: null,
        void_reason: null,
        // A linked row is never created here (docs/05 EP-TXN-02).
        link: null,
      };
      branch!.transactions.unshift(tx);

      appendBranchActivity(branch!, {
        actor: user,
        action: `transaction.${b.type}`,
        entity: 'transactions',
        entity_id: tx.id,
        summary: `Recorded ${category.name} (${b.type}) of ${b.amount_paise} paise`,
        after: { id: tx.id, amount_paise: tx.amount_paise, category: category.name },
      });

      return { transaction: structuredClone(tx) };
    },
  },
  {
    ep: 'EP-TXN-03',
    method: 'PATCH',
    path: '/api/transactions/:id',
    branchScoped: true,
    request: epTxn03RequestSchema,
    response: epTxn03ResponseSchema,
    run({ params, body, branch, user, now }) {
      const id = parsePositiveId(params.id);
      const tx = branch!.transactions.find((t) => t.id === id);
      if (!tx) {
        throw new MockHttpError({
          status: errorStatus('NOT_FOUND'),
          code: 'NOT_FOUND',
          message: 'Entry not found.',
        });
      }
      refuseLinked(tx);
      const b = body as EpTxn03Request;
      if (b.category_id !== undefined) {
        const cat = branch!.categories.find((c) => c.id === b.category_id);
        if (!cat) {
          throw new MockHttpError({
            status: errorStatus('NOT_FOUND'),
            code: 'NOT_FOUND',
            message: 'Category not found.',
          });
        }
        tx.category = structuredClone(cat);
      }
      if (b.amount_paise !== undefined) tx.amount_paise = b.amount_paise;
      if (b.txn_date !== undefined) tx.txn_date = b.txn_date;
      if (b.method !== undefined) tx.method = b.method;
      if (b.note !== undefined) tx.note = b.note ? b.note.trim() : null;
      if (b.bill_key !== undefined) tx.bill_key = b.bill_key ? b.bill_key.trim() : null;
      if (b.vehicle_no !== undefined) tx.vehicle_no = normalizeVehicle(b.vehicle_no);
      if (b.litres_milli !== undefined) tx.litres_milli = b.litres_milli;
      if (b.odometer_km !== undefined) tx.odometer_km = b.odometer_km;
      if (b.station !== undefined) tx.station = b.station ? b.station.trim() : null;
      if (b.salary_month !== undefined) tx.salary_month = b.salary_month;
      tx.updated_at = now.toISOString();

      appendBranchActivity(branch!, {
        actor: user,
        action: 'transaction.update',
        entity: 'transactions',
        entity_id: tx.id,
        summary: `Updated ${tx.category.name} entry #${tx.id}`,
      });

      return { transaction: structuredClone(tx) };
    },
  },
  {
    ep: 'EP-TXN-04',
    method: 'POST',
    path: '/api/transactions/:id/void',
    branchScoped: true,
    request: epTxn04RequestSchema,
    response: epTxn04ResponseSchema,
    run({ params, body, branch, user, now }) {
      const id = parsePositiveId(params.id);
      const tx = branch!.transactions.find((t) => t.id === id);
      if (!tx) {
        throw new MockHttpError({
          status: errorStatus('NOT_FOUND'),
          code: 'NOT_FOUND',
          message: 'Entry not found.',
        });
      }
      refuseLinked(tx);
      const b = body as EpTxn04Request;
      if (tx.voided_at !== null) {
        // A second void changes nothing: the first void keeps its reason and time.
        return { transaction: structuredClone(tx) };
      }
      tx.voided_at = now.toISOString();
      tx.voided_by_name = user?.name ?? 'Staff';
      tx.void_reason = b.reason.trim();

      appendBranchActivity(branch!, {
        actor: user,
        action: 'transaction.void',
        entity: 'transactions',
        entity_id: tx.id,
        summary: `Cancelled ${tx.category.name} entry #${tx.id}: ${tx.void_reason}`,
      });

      return { transaction: structuredClone(tx) };
    },
  },
  {
    ep: 'EP-TXN-05',
    method: 'GET',
    path: '/api/expense-categories',
    branchScoped: true,
    query: epTxn05QuerySchema,
    response: epTxn05ResponseSchema,
    run({ query, branch }) {
      const q = query as EpTxn05Query;
      const items = branch!.categories
        .filter((c) => {
          if (q.active === 'yes' || q.active === '1' || q.active === 'true') return c.active;
          if (q.active === 'no' || q.active === '0' || q.active === 'false') return !c.active;
          return true;
        })
        .sort((a, b) => a.type.localeCompare(b.type) || a.sort_order - b.sort_order || a.id - b.id)
        .map((c) => structuredClone(c));
      return { items };
    },
  },
  {
    ep: 'EP-TXN-06',
    method: 'POST',
    path: '/api/expense-categories',
    branchScoped: true,
    request: epTxn06RequestSchema,
    response: categorySchema,
    run({ body, branch }) {
      const b = body as EpTxn06Request;
      const name = b.name.trim();
      const exists = branch!.categories.some(
        (c) => c.type === b.type && c.name.toLowerCase() === name.toLowerCase(),
      );
      if (exists) {
        throw new MockHttpError({
          status: errorStatus('EXISTS'),
          code: 'EXISTS',
          message: 'A category with this name already exists.',
        });
      }
      const maxOrder = branch!.categories
        .filter((c) => c.type === b.type)
        .reduce((max, c) => Math.max(max, c.sort_order), 0);
      const cat: Category = {
        id: branch!.nextCategoryId++,
        name,
        type: b.type,
        system_key: null,
        active: true,
        sort_order: maxOrder + 1,
      };
      branch!.categories.push(cat);
      return structuredClone(cat);
    },
  },
  {
    ep: 'EP-TXN-07',
    method: 'PATCH',
    path: '/api/expense-categories/:id',
    branchScoped: true,
    request: epTxn07RequestSchema,
    response: categorySchema,
    run({ params, body, branch }) {
      const id = parsePositiveId(params.id);
      const cat = branch!.categories.find((c) => c.id === id);
      if (!cat) {
        throw new MockHttpError({
          status: errorStatus('NOT_FOUND'),
          code: 'NOT_FOUND',
          message: 'Category not found.',
        });
      }
      if (cat.system_key !== null) {
        throw new MockHttpError({
          status: errorStatus('FORBIDDEN'),
          code: 'FORBIDDEN',
          message: 'System categories cannot be changed.',
        });
      }
      const b = body as EpTxn07Request;
      if (b.name !== undefined) {
        const nextName = b.name.trim();
        const dup = branch!.categories.some(
          (c) =>
            c.id !== cat.id &&
            c.type === cat.type &&
            c.name.toLowerCase() === nextName.toLowerCase(),
        );
        if (dup) {
          throw new MockHttpError({
            status: errorStatus('EXISTS'),
            code: 'EXISTS',
            message: 'A category with this name already exists.',
          });
        }
        cat.name = nextName;
      }
      if (b.active !== undefined) cat.active = b.active;
      if (b.sort_order !== undefined) cat.sort_order = b.sort_order;
      return structuredClone(cat);
    },
  },
  {
    ep: 'EP-TXN-08',
    method: 'GET',
    path: '/api/vehicles',
    branchScoped: true,
    response: epTxn08ResponseSchema,
    run({ branch }) {
      const map = new Map<
        string,
        { vehicle_no: string; last_odometer_km: number | null; last_date: string }
      >();
      for (const t of branch!.transactions) {
        if (t.voided_at !== null) continue;
        const vno = normalizeVehicle(t.vehicle_no);
        if (!vno) continue;
        const existing = map.get(vno);
        if (!existing) {
          map.set(vno, { vehicle_no: vno, last_odometer_km: t.odometer_km, last_date: t.txn_date });
          continue;
        }
        const higherOdo =
          t.odometer_km !== null &&
          (existing.last_odometer_km === null || t.odometer_km > existing.last_odometer_km)
            ? t.odometer_km
            : existing.last_odometer_km;
        const latestDate = t.txn_date > existing.last_date ? t.txn_date : existing.last_date;
        map.set(vno, { vehicle_no: vno, last_odometer_km: higherOdo, last_date: latestDate });
      }
      const items = [...map.values()].sort((a, b) => a.vehicle_no.localeCompare(b.vehicle_no));
      return { items };
    },
  },
];
