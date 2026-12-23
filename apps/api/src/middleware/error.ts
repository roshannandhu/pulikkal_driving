import { ERRORS, type ErrorCode } from '@pulikkal/shared/errors';
import type { Context } from 'hono';
import type { AppEnv } from '../env';
import { AppError } from '../lib/errors';
import { uid } from '../lib/ids';
import { applySecurityHeaders } from './headers';

const ERROR_CODES = Object.keys(ERRORS) as ErrorCode[];
const ERROR_CODE_REGEXES = ERROR_CODES.map((code) => [code, new RegExp(`\\b${code}\\b`)] as const);

function matchDbErrorCode(message: string): ErrorCode | null {
  if (!/D1_ERROR|SQLITE_|RAISE/i.test(message)) {
    return null;
  }
  for (const [code, regex] of ERROR_CODE_REGEXES) {
    if (regex.test(message)) {
      return code;
    }
  }
  return null;
}

function isServiceLimitError(message: string): boolean {
  return (
    /D1_LIMIT/i.test(message) ||
    /daily.*limit/i.test(message) ||
    /exceeded.*quota/i.test(message) ||
    /quota.*exceeded/i.test(message)
  );
}

export function handleAppError(err: unknown, c: Context<AppEnv>): Response {
  let res: Response;
  if (err instanceof AppError) {
    res = c.json(err.toJSON(), err.status);
  } else {
    const message = err instanceof Error ? err.message : String(err);

    if (isServiceLimitError(message)) {
      const appErr = new AppError('SERVICE_LIMIT');
      res = c.json(appErr.toJSON(), appErr.status);
    } else {
      const dbCode = matchDbErrorCode(message);
      if (dbCode) {
        const appErr = new AppError(dbCode);
        res = c.json(appErr.toJSON(), appErr.status);
      } else {
        const requestId = uid();
        console.error(`[${requestId}] Unhandled error:`, message);
        const internal = new AppError('INTERNAL', { request_id: requestId });
        res = c.json(internal.toJSON(), internal.status);
      }
    }
  }

  applySecurityHeaders(c.req.path, res.headers);
  return res;
}
