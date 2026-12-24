import { eq, sql } from 'drizzle-orm';
import { settings, staff } from '../../db/branch.schema';
import type { BranchDb } from '../../db/client';

export async function listSettingRows(db: BranchDb) {
  return db.select().from(settings);
}

export async function findSettingRow(db: BranchDb, key: string) {
  const rows = await db.select().from(settings).where(eq(settings.key, key)).limit(1);
  return rows[0] ?? null;
}

export async function findInstructorSwitchRow(db: BranchDb, staffId: number) {
  const rows = await db
    .select({
      id: staff.id,
      is_instructor: staff.is_instructor,
      active: staff.active,
      can_add_learning_licence: staff.can_add_learning_licence,
      can_add_learning: staff.can_add_learning,
      can_add_licence_only: staff.can_add_licence_only,
    })
    .from(staff)
    .where(eq(staff.id, staffId))
    .limit(1);
  return rows[0] ?? null;
}

export async function listUsedLicenceClassCodes(d1: D1Database): Promise<string[]> {
  const res = await d1
    .prepare('SELECT DISTINCT licence_class FROM students')
    .all<{ licence_class: string }>();
  return res.results.map((r) => r.licence_class);
}

async function tableExists(d1: D1Database, tableName: string): Promise<boolean> {
  const row = await d1
    .prepare("SELECT 1 AS ok FROM sqlite_master WHERE type = 'table' AND name = ?1 LIMIT 1")
    .bind(tableName)
    .first<{ ok: number }>();
  return row?.ok === 1;
}

export async function listUsedVehicleNumbers(d1: D1Database): Promise<string[]> {
  const set = new Set<string>();
  if (await tableExists(d1, 'vehicle_logs')) {
    const vl = await d1
      .prepare('SELECT DISTINCT vehicle_no FROM vehicle_logs')
      .all<{ vehicle_no: string }>();
    for (const row of vl.results ?? []) {
      set.add(row.vehicle_no);
    }
  }
  const tx = await d1
    .prepare('SELECT DISTINCT vehicle_no FROM transactions WHERE vehicle_no IS NOT NULL')
    .all<{ vehicle_no: string }>();
  for (const row of tx.results ?? []) {
    set.add(row.vehicle_no);
  }
  return Array.from(set);
}

export async function listUsedPaperworkCodes(d1: D1Database): Promise<string[]> {
  if (!(await tableExists(d1, 'paperwork_jobs'))) {
    return [];
  }
  const res = await d1
    .prepare('SELECT DISTINCT kind FROM paperwork_jobs')
    .all<{ kind: string }>();
  return (res.results ?? []).map((r) => r.kind);
}

export function upsertSettingQuery(
  db: BranchDb,
  params: {
    key: string;
    valueJson: string;
    updatedAt: string;
    updatedBy: number;
    updatedByName: string;
  },
) {
  return db
    .insert(settings)
    .values({
      key: params.key,
      value_json: params.valueJson,
      updated_at: params.updatedAt,
      updated_by: params.updatedBy,
      updated_by_name: params.updatedByName,
    })
    .onConflictDoUpdate({
      target: settings.key,
      set: {
        value_json: sql`excluded.value_json`,
        updated_at: sql`excluded.updated_at`,
        updated_by: sql`excluded.updated_by`,
        updated_by_name: sql`excluded.updated_by_name`,
      },
    });
}
