import type { ClientKind, Role } from '@pulikkal/shared/types';
import type { SQL } from 'drizzle-orm';
import { adminAuditLog } from '../db/central.schema';
import { auditLog } from '../db/branch.schema';
import type { BranchDb, CentralDb } from '../db/client';
import { nowISO } from './time';

export interface AdminAuditParams {
  actorId: number | null;
  actorName: string;
  action: string;
  entity: string;
  entityId?: number | SQL<unknown> | null;
  summary: string;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  at?: string;
}

export function insertAdminAuditQuery(db: CentralDb, params: AdminAuditParams) {
  return db.insert(adminAuditLog).values({
    at: params.at ?? nowISO(),
    actor_id: params.actorId,
    actor_name: params.actorName,
    action: params.action,
    entity: params.entity,
    entity_id: params.entityId ?? null,
    summary: params.summary,
    before_json: params.before ? JSON.stringify(params.before) : null,
    after_json: params.after ? JSON.stringify(params.after) : null,
  });
}

export interface BranchAuditParams {
  actorId: number | null;
  actorName: string;
  actorRole: Role | 'system' | 'gateway';
  action: string;
  entity: string;
  entityId?: number | SQL<unknown> | null;
  studentId?: number | SQL<unknown> | null;
  summary: string;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  client?: ClientKind | null;
  at?: string;
}

export function insertBranchAuditQuery(db: BranchDb, params: BranchAuditParams) {
  return db.insert(auditLog).values({
    at: params.at ?? nowISO(),
    actor_id: params.actorId,
    actor_name: params.actorName,
    actor_role: params.actorRole,
    action: params.action,
    entity: params.entity,
    entity_id: params.entityId ?? null,
    student_id: params.studentId ?? null,
    summary: params.summary,
    before_json: params.before ? JSON.stringify(params.before) : null,
    after_json: params.after ? JSON.stringify(params.after) : null,
    client: params.client ?? null,
  });
}
