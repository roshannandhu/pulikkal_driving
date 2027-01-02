import { describe, expect, it } from 'vitest';
import { categorySystemKeySchema, transactionLinkSchema } from './money';
import { settingValueSchemas, settingsResponseSchema } from './settings';
import {
  epVeh01ResponseSchema,
  epVeh02QuerySchema,
  epVeh02ResponseSchema,
  epVeh03RequestSchema,
  epVeh04RequestSchema,
  vehicleLogSchema,
  vehiclesSettingSchema,
} from './vehicle-log';

const swift = { vehicle_no: 'KL10AB1234', label: 'Swift', fuel: 'petrol' as const, active: true };

const log = {
  id: 9,
  log_date: '2026-12-20',
  vehicle: { vehicle_no: 'KL10AB1234', label: 'Swift' },
  driver: { id: 3, name: 'Ravi' },
  start_km: 45280,
  end_km: 45330,
  km: 50,
  fuel: 'petrol' as const,
  fuel_entry: { amount_paise: 100000, litres_milli: 10000, method: 'cash' as const, station: null },
  other_expenses: [{ amount_paise: 15000, note: 'Air and wash', method: 'cash' as const }],
  total_paise: 115000,
  note: null,
  created_at: '2026-12-20T04:30:00Z',
  created_by_name: 'Ravi',
  voided_at: null,
  voided_by_name: null,
  void_reason: null,
};

const totals = {
  entries: 1,
  km: 50,
  fuel_paise: 100000,
  litres_milli: 10000,
  other_paise: 15000,
  total_paise: 115000,
  cost_per_km_paise: 2300,
};

const entry = { log_date: '2026-12-20', vehicle_no: 'KL10AB1234', start_km: 45280, end_km: 45330 };

describe('settings.vehicles (BR-VEH-01, T-VEH-01)', () => {
  it('may be empty, and is a setting key', () => {
    expect(vehiclesSettingSchema.safeParse([]).success).toBe(true);
    expect(settingValueSchemas.vehicles).toBe(vehiclesSettingSchema);
  });

  it('stores a number upper case without spaces', () => {
    const parsed = vehiclesSettingSchema.parse([{ ...swift, vehicle_no: 'kl 10 gh 3456', fuel: 'diesel' }]);
    expect(parsed[0].vehicle_no).toBe('KL10GH3456');
  });

  it('refuses the same number twice, also when only the spelling differs', () => {
    expect(vehiclesSettingSchema.safeParse([swift, swift]).success).toBe(false);
    expect(vehiclesSettingSchema.safeParse([swift, { ...swift, vehicle_no: 'kl10 ab1234' }]).success).toBe(false);
  });

  it('refuses a bad number, label or fuel, and unknown keys', () => {
    for (const vehicle_no of ['KL1', 'KL10AB1234567', 'KL-10-AB']) {
      expect(vehiclesSettingSchema.safeParse([{ ...swift, vehicle_no }]).success).toBe(false);
    }
    expect(vehiclesSettingSchema.safeParse([{ ...swift, label: 'S' }]).success).toBe(false);
    expect(vehiclesSettingSchema.safeParse([{ ...swift, label: 'x'.repeat(41) }]).success).toBe(false);
    expect(vehiclesSettingSchema.safeParse([{ ...swift, fuel: 'cng' }]).success).toBe(false);
    expect(vehiclesSettingSchema.safeParse([{ ...swift, extra: 1 }]).success).toBe(false);
  });

  it('is carried by the settings answer for the office and left out for an instructor', () => {
    const base = {
      profile: { name: 'Pulikkal Motor Driving School', short_name: 'Pulikkal', address: '', phone: '' },
      class_defaults: { road_classes: 25, ground_classes: 5, hours_per_class: 4 },
    };
    expect(settingsResponseSchema.safeParse(base).success).toBe(true);
    expect(settingsResponseSchema.safeParse({ ...base, vehicles: [swift], paperwork_kinds: [] }).success).toBe(true);
  });
});

describe('vehicle log shapes (docs/05 section 3 and 13.1)', () => {
  it('accepts an entry, a cancelled entry and one with no money, strictly', () => {
    expect(vehicleLogSchema.safeParse(log).success).toBe(true);
    expect(vehicleLogSchema.safeParse({ ...log, fuel_entry: null, other_expenses: [], total_paise: 0 }).success).toBe(true);
    expect(
      vehicleLogSchema.safeParse({
        ...log,
        voided_at: '2026-12-20T05:00:00Z',
        voided_by_name: 'Priya',
        void_reason: 'Entered twice',
      }).success,
    ).toBe(true);
    expect(vehicleLogSchema.safeParse({ ...log, extra: 1 }).success).toBe(false);
  });

  it('EP-VEH-01 lists vehicles with the last end km, or null when there is none', () => {
    expect(
      epVeh01ResponseSchema.safeParse({
        items: [
          { vehicle_no: 'KL10AB1234', label: 'Swift', fuel: 'petrol', last_end_km: 45280, last_date: '2026-12-19' },
          { vehicle_no: 'KL10GH3456', label: 'New', fuel: 'diesel', last_end_km: null, last_date: null },
        ],
      }).success,
    ).toBe(true);
    expect(epVeh01ResponseSchema.safeParse({ items: [{ ...swift }] }).success).toBe(false);
  });

  it('EP-VEH-02 carries totals and the two lists, which are null for the in-charge', () => {
    const office = {
      items: [log],
      next_cursor: null,
      totals,
      by_vehicle: [{ vehicle: log.vehicle, ...totals }],
      by_driver: [{ driver: log.driver, ...totals }],
    };
    expect(epVeh02ResponseSchema.safeParse(office).success).toBe(true);
    expect(epVeh02ResponseSchema.safeParse({ ...office, by_vehicle: null, by_driver: null }).success).toBe(true);
    expect(
      epVeh02ResponseSchema.safeParse({ ...office, totals: { ...totals, km: 0, cost_per_km_paise: null } }).success,
    ).toBe(true);
    // The two lists are always present: a missing one is not the same as null.
    expect(epVeh02ResponseSchema.safeParse({ items: [log], next_cursor: null, totals }).success).toBe(false);
  });

  it('EP-VEH-02 query takes the documented filters only', () => {
    expect(
      epVeh02QuerySchema.safeParse({
        from: '2026-12-01',
        to: '2026-12-31',
        vehicle_no: 'KL10CD5678',
        driver_staff_id: '2',
        voided: 'all',
      }).success,
    ).toBe(true);
    expect(epVeh02QuerySchema.safeParse({ voided: 'maybe' }).success).toBe(false);
    expect(epVeh02QuerySchema.safeParse({ driver_staff_id: '0' }).success).toBe(false);
    expect(epVeh02QuerySchema.safeParse({ limit: '201' }).success).toBe(false);
    expect(epVeh02QuerySchema.safeParse({ branch: 'branch2' }).success).toBe(false);
  });
});

describe('EP-VEH-03 request (BR-VEH-02, T-VEH-03)', () => {
  it('accepts the entry of the example, and cleans the vehicle number', () => {
    const parsed = epVeh03RequestSchema.parse({
      ...entry,
      vehicle_no: 'kl10 ab 1234',
      fuel: { amount_paise: 100000, litres_milli: 10000, method: 'cash' },
      other_expenses: [{ amount_paise: 15000, note: 'Air and wash', method: 'cash' }],
      confirm: ['START_KM_MISMATCH'],
    });
    expect(parsed.vehicle_no).toBe('KL10AB1234');
    expect(epVeh03RequestSchema.safeParse(entry).success).toBe(true);
    expect(epVeh03RequestSchema.safeParse({ ...entry, end_km: 45280 }).success).toBe(true);
  });

  it('refuses an end km below the start km, on the end km field', () => {
    const result = epVeh03RequestSchema.safeParse({ ...entry, end_km: 45279 });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.issues[0].path).toEqual(['end_km']);
    expect(epVeh03RequestSchema.safeParse({ ...entry, start_km: -1 }).success).toBe(false);
    expect(epVeh03RequestSchema.safeParse({ ...entry, start_km: 1.5 }).success).toBe(false);
  });

  it('refuses fuel without litres or with an amount of 0', () => {
    expect(epVeh03RequestSchema.safeParse({ ...entry, fuel: { amount_paise: 100000, method: 'cash' } }).success).toBe(false);
    expect(
      epVeh03RequestSchema.safeParse({ ...entry, fuel: { amount_paise: 100000, litres_milli: 0, method: 'cash' } }).success,
    ).toBe(false);
    expect(
      epVeh03RequestSchema.safeParse({ ...entry, fuel: { amount_paise: 0, litres_milli: 10000, method: 'cash' } }).success,
    ).toBe(false);
  });

  it('refuses an expense without a note, and more than 10 expenses', () => {
    const expense = { amount_paise: 15000, note: 'Air and wash', method: 'cash' };
    expect(
      epVeh03RequestSchema.safeParse({ ...entry, other_expenses: [{ amount_paise: 15000, method: 'cash' }] }).success,
    ).toBe(false);
    expect(epVeh03RequestSchema.safeParse({ ...entry, other_expenses: [{ ...expense, note: ' a ' }] }).success).toBe(false);
    expect(epVeh03RequestSchema.safeParse({ ...entry, other_expenses: Array(10).fill(expense) }).success).toBe(true);
    expect(epVeh03RequestSchema.safeParse({ ...entry, other_expenses: Array(11).fill(expense) }).success).toBe(false);
  });

  it('does not take the fuel type, the driver or a branch: they are the server\'s', () => {
    expect(epVeh03RequestSchema.safeParse({ ...entry, fuel: 'petrol' }).success).toBe(false);
    expect(epVeh03RequestSchema.safeParse({ ...entry, driver_staff_id: 2 }).success).toBe(false);
    expect(epVeh03RequestSchema.safeParse({ ...entry, branch: 'branch2' }).success).toBe(false);
    expect(epVeh03RequestSchema.safeParse({ ...entry, log_date: '2026-02-30' }).success).toBe(false);
  });
});

describe('cancelling an entry and linked rows (BR-VEH-06, BR-VEH-07)', () => {
  it('needs a reason of 5 to 200 characters after trimming', () => {
    expect(epVeh04RequestSchema.safeParse({ reason: 'abc' }).success).toBe(false);
    expect(epVeh04RequestSchema.safeParse({ reason: '  abc  ' }).success).toBe(false);
    expect(epVeh04RequestSchema.safeParse({ reason: 'Entered twice' }).success).toBe(true);
    expect(epVeh04RequestSchema.safeParse({ reason: 'x'.repeat(201) }).success).toBe(false);
  });

  it('a transaction link names a vehicle log entry or a job', () => {
    expect(transactionLinkSchema.safeParse({ kind: 'vehicle_log', id: 1 }).success).toBe(true);
    expect(transactionLinkSchema.safeParse({ kind: 'job', id: 2 }).success).toBe(true);
    expect(transactionLinkSchema.safeParse({ kind: 'student', id: 2 }).success).toBe(false);
    expect(transactionLinkSchema.safeParse({ kind: 'job' }).success).toBe(false);
  });

  it('there are four system categories', () => {
    expect(categorySystemKeySchema.options).toEqual(['salary', 'petrol', 'vehicle', 'paperwork']);
  });
});
