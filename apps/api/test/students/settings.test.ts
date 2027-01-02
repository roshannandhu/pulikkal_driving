import { env, SELF } from 'cloudflare:test';
import { beforeAll, describe, expect, it } from 'vitest';
import { authHeaders, seedTestDatabases, signInAs } from '../seed';

describe('Phase 2 Settings (EP-SET-01, EP-SET-02 · T-DSH-10)', () => {
  beforeAll(async () => {
    await seedTestDatabases(env);
  });

  it('T-DSH-10 reads all 11 settings keys for staff, saves valid class_defaults with audit, and rejects bad shapes', async () => {
    const staff = await signInAs('staff.a@test');

    const getRes = await SELF.fetch('http://example.com/api/settings', {
      headers: authHeaders(staff),
    });
    expect(getRes.status).toBe(200);
    const bundle = (await getRes.json()) as Record<string, unknown>;
    expect(Object.keys(bundle).sort()).toEqual([
      'class_defaults',
      'fee_reminder',
      'groups',
      'licence_classes',
      'paperwork_kinds',
      'payment_qr',
      'profile',
      'safety_class',
      'test_reminder',
      'vehicles',
      'welcome',
    ]);

    const badRes = await SELF.fetch('http://example.com/api/settings/class_defaults', {
      method: 'PUT',
      headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ road_classes: 0, ground_classes: 5, hours_per_class: 4 }),
    });
    expect(badRes.status).toBe(400);

    const putRes = await SELF.fetch('http://example.com/api/settings/class_defaults', {
      method: 'PUT',
      headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ road_classes: 30, ground_classes: 5, hours_per_class: 3 }),
    });
    expect(putRes.status).toBe(200);
    expect(await putRes.json()).toEqual({ road_classes: 30, ground_classes: 5, hours_per_class: 3 });

    const audit = await env.DB_BRANCH_PULIKKAL.prepare(
      "SELECT action, before_json, after_json FROM audit_log WHERE action = 'settings.update' ORDER BY id DESC LIMIT 1",
    ).first<{ action: string; before_json: string; after_json: string }>();
    expect(audit).not.toBeNull();
    // branch/0012 wrote the seeded value in the new shape (D-147).
    expect(JSON.parse(audit!.before_json)).toEqual({
      class_defaults: { road_classes: 25, ground_classes: 5, hours_per_class: 4 },
    });
    expect(JSON.parse(audit!.after_json)).toEqual({
      class_defaults: { road_classes: 30, ground_classes: 5, hours_per_class: 3 },
    });

    // Restore defaults for other tests
    await SELF.fetch('http://example.com/api/settings/class_defaults', {
      method: 'PUT',
      headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ road_classes: 25, ground_classes: 5, hours_per_class: 4 }),
    });
  });

  it('enforces per-key write permissions and rejects removing used licence class codes', async () => {
    const staff = await signInAs('staff.a@test');
    const owner = await signInAs('owner@test');
    const instructor = await signInAs('instructor.a@test');

    // Staff cannot update owner-only settings keys like groups or fee_reminder
    const forbiddenRes = await SELF.fetch('http://example.com/api/settings/groups', {
      method: 'PUT',
      headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ name_pattern: '{branch} {gender}' }),
    });
    expect(forbiddenRes.status).toBe(403);

    // Owner can save test_reminder
    const reminderRes = await SELF.fetch('http://example.com/api/settings/test_reminder', {
      method: 'PUT',
      headers: authHeaders(owner, {
        'X-Branch': 'pulikkal',
        'Content-Type': 'application/json',
      }),
      body: JSON.stringify({
        enabled: true,
        send_time: '09:00',
      }),
    });
    expect(reminderRes.status).toBe(200);

    // Instructor receives cut-down settings with enrol_options for enabled add-student switches
    const instGet = await SELF.fetch('http://example.com/api/settings', {
      headers: authHeaders(instructor),
    });
    expect(instGet.status).toBe(200);
    const instBody = (await instGet.json()) as Record<string, unknown>;
    expect(Object.keys(instBody).sort()).toEqual([
      'class_defaults',
      'enrol_options',
      'payment_qr',
      'profile',
    ]);
    const options = instBody.enrol_options as { licence_class: string; category: string }[];
    expect(options.some((o) => o.licence_class === 'LMV' && o.category === 'learning_licence')).toBe(
      true,
    );
    expect(options.some((o) => o.licence_class === 'RENEWAL' && o.category === 'learning')).toBe(
      false,
    );
    expect(options.some((o) => o.licence_class === 'RENEWAL' && o.category === 'licence_only')).toBe(
      true,
    );

    // Staff cannot drop LMV from licence_classes because students reference LMV
    const currentRes = await SELF.fetch('http://example.com/api/settings', {
      headers: authHeaders(staff),
    });
    const current = (await currentRes.json()) as {
      licence_classes: { code: string }[];
    };
    const withoutLmv = current.licence_classes.filter((c) => c.code !== 'LMV');
    const dropRes = await SELF.fetch('http://example.com/api/settings/licence_classes', {
      method: 'PUT',
      headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
      body: JSON.stringify(withoutLmv),
    });
    expect(dropRes.status).toBe(400);

    // T-VEH-01 & T-JOB-01: keep used vehicles and paperwork kinds intact while updating/adding
    const currentSettings = current as unknown as {
      vehicles: { vehicle_no: string; label: string; fuel: 'petrol' | 'diesel'; active: boolean }[];
      paperwork_kinds: { code: string; label: string; fee_paise: number; active: boolean }[];
    };

    const badVehDrop = await SELF.fetch('http://example.com/api/settings/vehicles', {
      method: 'PUT',
      headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
      body: JSON.stringify([{ vehicle_no: 'KL10AB1234', label: 'Swift', fuel: 'petrol', active: true }]),
    });
    expect(badVehDrop.status).toBe(400);

    const vehRes = await SELF.fetch('http://example.com/api/settings/vehicles', {
      method: 'PUT',
      headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
      body: JSON.stringify([
        ...currentSettings.vehicles,
        { vehicle_no: 'kl 10 gh 3456', label: 'WagonR', fuel: 'diesel', active: true },
      ]),
    });
    expect(vehRes.status).toBe(200);
    const savedVehicles = (await vehRes.json()) as { vehicle_no: string }[];
    expect(savedVehicles.some((v) => v.vehicle_no === 'KL10GH3456')).toBe(true);

    const badPkDrop = await SELF.fetch('http://example.com/api/settings/paperwork_kinds', {
      method: 'PUT',
      headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
      body: JSON.stringify([{ code: 'RC', label: 'RC work', fee_paise: 100000, active: true }]),
    });
    expect(badPkDrop.status).toBe(400);

    const pkRes = await SELF.fetch('http://example.com/api/settings/paperwork_kinds', {
      method: 'PUT',
      headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
      body: JSON.stringify([
        ...currentSettings.paperwork_kinds,
        { code: 'NOC', label: 'NOC', fee_paise: 70000, active: true },
      ]),
    });
    expect(pkRes.status).toBe(200);

    // payment_qr rejects path traversal
    const badQrRes = await SELF.fetch('http://example.com/api/settings/payment_qr', {
      method: 'PUT',
      headers: authHeaders(staff, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ file_key: 'payment_qr/../secret.png' }),
    });
    expect(badQrRes.status).toBe(400);
  });
});
