import type { EndpointId, ErrorCode, Role } from '@pulikkal/shared';
import type { z } from 'zod';
import type { BranchStore, MockStore } from '../store';
import type { StoredUser } from '../seed';

export interface MockRequest {
  method: string;
  path: string;
  query: Record<string, string>;
  headers: Record<string, string>;
  body?: unknown;
}

export interface MockAnswer {
  status: number;
  headers?: Record<string, string>;
  body?: unknown;
}

export interface RouteContext {
  params: Record<string, string>;
  query: unknown;
  body: unknown;
  user: StoredUser | null;
  branch: BranchStore | null;
  store: MockStore;
  now: Date;
  client: string | null;
}

export interface RouteEntry {
  /** Endpoint ID from docs/05. `null` only for the local test sign-in route. */
  ep: EndpointId | null;
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  path: string;
  public?: boolean;
  branchScoped?: boolean;
  request?: z.ZodTypeAny;
  query?: z.ZodTypeAny;
  response?: z.ZodTypeAny;
  status?: number;
  run(context: RouteContext): unknown | Promise<unknown>;
}

export class MockHttpError extends Error {
  readonly status: number;
  readonly code: ErrorCode;
  readonly fields?: Record<string, string>;
  readonly confirm?: { code: string; message: string; data?: Record<string, unknown> }[];

  constructor(options: {
    status: number;
    code: ErrorCode;
    message: string;
    fields?: Record<string, string>;
    confirm?: { code: string; message: string; data?: Record<string, unknown> }[];
  }) {
    super(options.message);
    this.name = 'MockHttpError';
    this.status = options.status;
    this.code = options.code;
    this.fields = options.fields;
    this.confirm = options.confirm;
  }
}

export function isFormDataLike(v: unknown): v is FormData {
  return (
    typeof v === 'object' &&
    v !== null &&
    typeof (v as FormData).get === 'function' &&
    typeof (v as FormData).append === 'function'
  );
}

export function isBlobLike(v: unknown): v is Blob {
  return (
    typeof v === 'object' &&
    v !== null &&
    typeof (v as Blob).size === 'number' &&
    typeof (v as Blob).type === 'string' &&
    typeof (v as Blob).slice === 'function'
  );
}

/**
 * The only money fields an instructor may receive (D-073): balance & extra class fee on students, the total of
 * the student's requests that wait for approval (D-133), plus the endpoint's own single amount on EP-PAY-09 and EP-CLS-03.
 */
const INSTRUCTOR_MONEY_FIELDS: ReadonlySet<string> = new Set([
  'balance_paise',
  'extra_class_fee_paise',
  'pending_collection_paise',
]);
const INSTRUCTOR_ENDPOINT_MONEY_FIELDS: Readonly<Partial<Record<EndpointId, ReadonlySet<string>>>> = {
  'EP-PAY-09': new Set(['amount_paise', 'balance_paise', 'pending_collection_paise']),
  'EP-CLS-03': new Set(['added_fee_paise', 'balance_paise']),
  // D-094, D-136: the money taken with a student who waits for approval, and the standard fees of `enrol_options`.
  'EP-STU-19': new Set(['amount_paise']),
  // D-136: the students' money fields, and the money the instructor took with a student who waits.
  'EP-DASH-02': new Set(['balance_paise', 'extra_class_fee_paise', 'pending_collection_paise', 'amount_paise']),
  'EP-SET-01': new Set(['standard_fee_paise']),
};

/**
 * Contract helper for branch routes:
 * guarantees instructor answers contain no money field (any key ending `_paise`) except the ones
 * allowed by D-073 for that endpoint.
 */
export function assertNoMoneyFieldsForInstructor(
  role: Role | undefined,
  payload: unknown,
  ep?: EndpointId | null,
): void {
  if (role !== 'instructor' || payload == null) return;
  const allowed = (ep && INSTRUCTOR_ENDPOINT_MONEY_FIELDS[ep]) || INSTRUCTOR_MONEY_FIELDS;
  const seen = new Set<object>();
  function walk(value: unknown, path: string): void {
    if (value == null || typeof value !== 'object') return;
    if (seen.has(value)) return;
    seen.add(value);
    if (Array.isArray(value)) {
      value.forEach((item, idx) => walk(item, `${path}[${idx}]`));
      return;
    }
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (key.endsWith('_paise') && !allowed.has(key)) {
        throw new Error(`Instructor response leaked money field at ${path}.${key}`);
      }
      walk(val, `${path}.${key}`);
    }
  }
  walk(payload, '$');
}
