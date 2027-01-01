import type { ClientKind, User } from '@pulikkal/shared/types';
import type { BranchDb } from './db/client';

export interface Env {
  DB_CENTRAL: D1Database;
  DB_BRANCH_PULIKKAL: D1Database;
  DB_BRANCH_BRANCH2: D1Database;
  FILES_PULIKKAL: R2Bucket;
  FILES_BRANCH2: R2Bucket;
  ENV?: string;
  APP_ORIGIN: string;
  GOOGLE_WEB_CLIENT_ID?: string;
  SESSION_COOKIE_NAME: string;
  GATEWAY_SECRET?: string;
  /** D-146: the Render gateway's health address, called at every 5-minute run; unset for a VPS. */
  GATEWAY_HEALTH_URL?: string;
  GMAIL_CLIENT_SECRET?: string;
  GMAIL_REFRESH_TOKEN?: string;
  MAIL_FROM?: string;
  AUTH_RATE_LIMIT?: RateLimit;
}

export interface BranchContext {
  id: number;
  slug: string;
  name: string;
  code_prefix: string;
  db_binding: string;
  r2_binding: string;
  wa_sender_id: number | null;
}

export interface SessionContext {
  id: number;
  client: ClientKind;
  branchId: number | null;
}

export interface IdempotencyContext {
  key: string;
  route: string;
  bodyHash: string;
  insertStatement: (
    d1: D1Database,
    responseBody: unknown,
    status?: number,
    refUid?: string | null,
  ) => D1PreparedStatement;
}

export type Variables = {
  user?: User;
  session?: SessionContext;
  branch?: BranchContext;
  db?: BranchDb;
  d1?: D1Database;
  files?: R2Bucket;
  client?: ClientKind | null;
  idempotency?: IdempotencyContext;
};

export type AppEnv = {
  Bindings: Env;
  Variables: Variables;
};
