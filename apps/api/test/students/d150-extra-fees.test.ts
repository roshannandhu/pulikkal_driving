import { env, SELF } from 'cloudflare:test';
import { beforeAll, describe, expect, it } from 'vitest';
import { authHeaders, seedTestDatabases, signInAs } from '../seed';

type Session = Awaited<ReturnType<typeof signInAs>>;
type LicenceClass = {
  code: string;
  retest_fee_paise?: number;
  reissue_fee_paise?: number;
} & Record<string, unknown>;

function send(session: Session, method: string, path: string, body?: unknown) {
  return SELF.fetch(`http://example.com${path}`, {
    method,
    headers: authHeaders(session, { 'Content-Type': 'application/json' }),
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function licenceClasses(session: Session) {
  const res = await send(session, 'GET', '/api/settings');
  return ((await res.json()) as { licence_classes: LicenceClass[] }).licence_classes;
}

describe('Retest fee and learner reissue fee (D-150: T-FEE-40)', () => {
  beforeAll(async () => {
    await seedTestDatabases(env);
  });

  it('T-FEE-40 reads 0 when never set, saves the two prices, and keeps them when an item leaves them out', async () => {
    const staff = await signInAs('staff.a@test');
    const first = await licenceClasses(staff);
    for (const c of first) {
      expect(c).toMatchObject({ retest_fee_paise: 0, reissue_fee_paise: 0 });
    }

    const priced = first.map((c) =>
      c.code === 'LMV' ? { ...c, retest_fee_paise: 70000, reissue_fee_paise: 60000 } : c,
    );
    expect((await send(staff, 'PUT', '/api/settings/licence_classes', priced)).status).toBe(200);
    expect((await licenceClasses(staff)).find((c) => c.code === 'LMV')).toMatchObject({
      retest_fee_paise: 70000,
      reissue_fee_paise: 60000,
    });

    // A screen from before D-150 sends the items without the two fields: the prices stay.
    const bare = priced.map(({ retest_fee_paise: _r, reissue_fee_paise: _s, ...rest }) => rest);
    expect((await send(staff, 'PUT', '/api/settings/licence_classes', bare)).status).toBe(200);
    expect((await licenceClasses(staff)).find((c) => c.code === 'LMV')).toMatchObject({
      retest_fee_paise: 70000,
      reissue_fee_paise: 60000,
    });
  });

  it('BR-FEE-20 adds a retest fee as a fee change with its reason', async () => {
    const staff = await signInAs('staff.a@test');
    const before = (await (await send(staff, 'GET', '/api/students/2')).json()) as {
      student: { money: { total_fee_paise: number } };
    };
    const fee = before.student.money.total_fee_paise;
    const res = await send(staff, 'PATCH', '/api/students/2', {
      total_fee_paise: fee + 70000,
      fee_change_reason: 'Retest fee',
    });
    expect(res.status).toBe(200);
    const after = (await res.json()) as { student: { money: { total_fee_paise: number } } };
    expect(after.student.money.total_fee_paise).toBe(fee + 70000);
    const audit = await env.DB_BRANCH_PULIKKAL.prepare(
      "SELECT after_json FROM audit_log WHERE student_id = 2 AND action = 'student.fee_change' ORDER BY id DESC LIMIT 1",
    ).first<{ after_json: string }>();
    expect(JSON.parse(audit!.after_json)).toMatchObject({
      total_fee_paise: fee + 70000,
      fee_change_reason: 'Retest fee',
    });
  });
});
