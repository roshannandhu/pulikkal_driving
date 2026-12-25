import { ERRORS, type ErrorCode } from '@pulikkal/shared/errors';
import type { ConfirmItem } from '@pulikkal/shared/types';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { ZodError } from 'zod';

export interface AppErrorOptions {
  message?: string;
  fields?: Record<string, string>;
  confirm?: ConfirmItem[];
  entity?: string;
  request_id?: string;
}

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: ContentfulStatusCode;
  readonly fields?: Record<string, string>;
  readonly confirm?: ConfirmItem[];
  readonly entity?: string;
  readonly request_id?: string;

  constructor(code: ErrorCode, options: AppErrorOptions = {}) {
    const def = ERRORS[code];
    super(options.message ?? def.message);
    this.name = 'AppError';
    this.code = code;
    this.status = def.status as ContentfulStatusCode;
    this.fields = options.fields;
    this.confirm = options.confirm;
    this.entity = options.entity;
    this.request_id = options.request_id;
  }

  toJSON() {
    return {
      error: {
        code: this.code,
        message: this.message,
        ...(this.fields ? { fields: this.fields } : {}),
        ...(this.confirm ? { confirm: this.confirm } : {}),
        ...(this.entity ? { entity: this.entity } : {}),
        ...(this.request_id ? { request_id: this.request_id } : {}),
      },
    };
  }
}

export function zodErrorToAppError(err: ZodError): AppError {
  const fields: Record<string, string> = {};
  for (const issue of err.issues) {
    if (issue.code === 'unrecognized_keys' && issue.keys.length > 0) {
      for (const key of issue.keys) {
        fields[key] = 'Unknown field';
      }
      continue;
    }
    const key = issue.path.length > 0 ? issue.path.join('.') : '_root';
    if (!fields[key]) {
      fields[key] = issue.message;
    }
  }
  return new AppError('VALIDATION', { fields });
}

export function parseWithSchema<T>(
  schema: { safeParse: (data: unknown) => { success: true; data: T } | { success: false; error: ZodError } },
  input: unknown,
): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw zodErrorToAppError(result.error);
  }
  return result.data;
}

const TRIGGER_ABORT_CODES: readonly ErrorCode[] = [
  'STUDENT_ARCHIVED',
  'AMOUNT_EXCEEDS_BALANCE',
  'REFUND_EXCEEDS_PAID',
  'VOID_WOULD_GO_NEGATIVE',
  'VOID_WOULD_EXCEED_FEE',
  'NOT_A_LEARNING_STUDENT',
  'CLASS_COUNT_OUT_OF_RANGE',
  'WRONG_STATUS',
  'LINKED_ENTRY',
  'FEE_BELOW_PAID',
];

/**
 * Maps SQLite trigger RAISE(ABORT, 'CODE') errors into typed AppErrors (word-boundary match).
 */
export function rethrowTriggerAppError(err: unknown): never {
  if (err instanceof AppError) throw err;
  const msg = err instanceof Error ? err.message : String(err);
  if (/UNIQUE constraint failed:\s*cash_handover_items\.payment_id/i.test(msg)) {
    throw new AppError('WRONG_STATUS');
  }
  for (const code of TRIGGER_ABORT_CODES) {
    const re = new RegExp(`\\b${code}\\b`);
    if (re.test(msg)) {
      throw new AppError(code);
    }
  }
  throw err;
}
