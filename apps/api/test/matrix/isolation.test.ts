import { env, SELF } from 'cloudflare:test';
import { beforeAll, describe, expect, it } from 'vitest';
import { getRegisteredRoutes } from '../../src/middleware/role';
import { authHeaders, seedTestDatabases, signInAs } from '../seed';

async function countTableRows(db: D1Database, tables: string[]): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  for (const t of tables) {
    const row = await db.prepare(`SELECT COUNT(*) AS c FROM ${t}`).first<{ c: number }>();
    out[t] = row?.c ?? 0;
  }
  return out;
}

const BRANCH_TABLES_LIST = [
  'settings',
  'counters',
  'idempotency_keys',
  'staff',
  'students',
  'bulk_imports',
  'payments',
  'cash_handovers',
  'cash_handover_items',
  'class_log',
  'groups',
  'group_members',
  'safety_classes',
  'safety_class_attendance',
  'safety_class_groups',
  'expense_categories',
  'transactions',
  'salary_months',
  'wa_templates',
  'wa_outbox',
  'audit_log',
  'vehicle_logs',
  'paperwork_jobs',
];

function samplePath(path: string): string {
  return path
    .replace(':id', '999999')
    .replace(':studentId', '999999')
    .replace(':slug', 'pulikkal')
    .replace(':key', 'profile')
    .replace(':month', '2026-12')
    .replace(':txnId', '999999')
    .replace(':kind', 'expenses')
    .replace('*', 'bill/test.jpg');
}

describe('Isolation matrix (T-ISO-01 to T-ISO-03, T-ISO-10)', () => {
  beforeAll(async () => {
    await seedTestDatabases(env);
  });

  it('T-ISO-01 and T-ISO-02 reject cross-branch X-Branch for staff and instructor with 403 BRANCH_FORBIDDEN and log central audit', async () => {
    const staffSession = await signInAs('staff.a@test', 'web');
    const instructorSession = await signInAs('instructor.a@test', 'web');

    // Include every registered branch-scoped route plus the branch-ping harness route.
    const branchTargets = [
      ...getRegisteredRoutes()
        .filter((r) => r.branchScoped)
        .map((r) => ({ method: r.method, path: r.path })),
      { method: 'GET', path: '/api/test/branch-ping' },
    ];

    // D-129: the two new group endpoints are in the matrix.
    const targetKeys = branchTargets.map((t) => `${t.method} ${t.path}`);
    expect(targetKeys).toContain('POST /api/groups/:id/place-waiting');
    expect(targetKeys).toContain('POST /api/groups/:id/bring-in');

    for (const [label, sess] of [
      ['T-ISO-01 staff.a@test', staffSession],
      ['T-ISO-02 instructor.a@test', instructorSession],
    ] as const) {
      const beforeA = await countTableRows(env.DB_BRANCH_PULIKKAL, BRANCH_TABLES_LIST);
      const beforeB = await countTableRows(env.DB_BRANCH_BRANCH2, BRANCH_TABLES_LIST);
      const auditBefore = await env.DB_CENTRAL.prepare(
        "SELECT COUNT(*) AS c FROM admin_audit_log WHERE action = 'branch.forbidden_attempt'",
      ).first<{ c: number }>();

      for (const target of branchTargets) {
        const res = await SELF.fetch(`http://example.com${samplePath(target.path)}`, {
          method: target.method,
          headers: authHeaders(sess, {
            'X-Branch': 'branch2',
            ...(target.method !== 'GET' ? { 'Content-Type': 'application/json' } : {}),
          }),
          body: target.method === 'GET' ? undefined : JSON.stringify({}),
        });
        expect(res.status, `${label} ${target.method} ${target.path}`).toBe(403);
        const body = (await res.json()) as { error: { code: string } };
        expect(body.error.code).toBe('BRANCH_FORBIDDEN');
      }

      const afterA = await countTableRows(env.DB_BRANCH_PULIKKAL, BRANCH_TABLES_LIST);
      const afterB = await countTableRows(env.DB_BRANCH_BRANCH2, BRANCH_TABLES_LIST);
      expect(afterA).toEqual(beforeA);
      expect(afterB).toEqual(beforeB);

      const auditAfter = await env.DB_CENTRAL.prepare(
        "SELECT COUNT(*) AS c FROM admin_audit_log WHERE action = 'branch.forbidden_attempt'",
      ).first<{ c: number }>();
      expect(auditAfter!.c - auditBefore!.c).toBe(branchTargets.length);
    }
  });

  it('T-ISO-03 returns 400 BRANCH_REQUIRED when Super Admin omits or sends unknown X-Branch', async () => {
    const owner = await signInAs('owner@test', 'web');

    const missingRes = await SELF.fetch('http://example.com/api/test/branch-ping', {
      headers: authHeaders(owner),
    });
    expect(missingRes.status).toBe(400);
    expect(((await missingRes.json()) as { error: { code: string } }).error.code).toBe('BRANCH_REQUIRED');

    const unknownRes = await SELF.fetch('http://example.com/api/test/branch-ping', {
      headers: authHeaders(owner, { 'X-Branch': 'nope' }),
    });
    expect(unknownRes.status).toBe(400);
    expect(((await unknownRes.json()) as { error: { code: string } }).error.code).toBe('BRANCH_REQUIRED');

    const validRes = await SELF.fetch('http://example.com/api/test/branch-ping', {
      headers: authHeaders(owner, { 'X-Branch': 'branch2' }),
    });
    expect(validRes.status).toBe(200);
    expect(await validRes.json()).toEqual({ ok: true, branch: 'branch2' });
  });

  it('T-ISO-10 refuses EP-ADM-02 when Worker does not have the named bindings', async () => {
    const owner = await signInAs('owner@test', 'web');

    const res = await SELF.fetch('http://example.com/api/admin/branches', {
      method: 'POST',
      headers: authHeaders(owner, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        slug: 'branch3',
        name: 'Branch Three',
        code_prefix: 'PM3',
        db_binding: 'DB_BRANCH_MISSING',
        r2_binding: 'FILES_MISSING',
      }),
    });

    expect(res.status).toBe(422);
    const body = (await res.json()) as { error: { code: string } };
    expect(body.error.code).toBe('UNKNOWN_BINDING');
  });
});
