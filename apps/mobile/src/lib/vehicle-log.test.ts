import { epVeh03RequestSchema } from '@pulikkal/shared';
import { describe, expect, it } from 'vitest';
import {
  LINK_BADGE,
  LINK_CANCEL_TEXT,
  buildLogBody,
  confirmText,
  emptyLogForm,
  formatKm,
  fuelLine,
  kmRangeText,
  kmRun,
  lastEntryHint,
  litresText,
  logDateChips,
  otherLine,
  parseLitresMilli,
  serverLogErrors,
  totalTodayPaise,
  type LogFormValues,
} from './vehicle-log';

const TODAY = '2026-12-24';

function form(patch: Partial<LogFormValues> = {}): LogFormValues {
  return { ...emptyLogForm(TODAY), vehicleNo: 'KL10AB1234', startKm: '45280', endKm: '45330', ...patch };
}

describe('the entry form of the vehicle log (docs/10 MOB-VEHICLE-LOG, BR-VEH-02)', () => {
  it('offers today and yesterday, and no other day', () => {
    expect(logDateChips(TODAY)).toEqual([
      { date: '2026-12-24', label: 'Today' },
      { date: '2026-12-23', label: 'Yesterday' },
    ]);
    expect(buildLogBody(form({ logDate: '2026-12-22' }), TODAY)).toEqual({
      errors: { logDate: 'Choose today or yesterday.' },
    });
    expect(buildLogBody(form({ logDate: '2026-12-25' }), TODAY)).toHaveProperty('errors.logDate');
    expect(buildLogBody(form({ logDate: '2026-12-23' }), TODAY)).toHaveProperty('body.log_date', '2026-12-23');
  });

  it('builds the plain body: a vehicle, two readings, nothing else', () => {
    expect(buildLogBody(form(), TODAY)).toEqual({
      body: { log_date: TODAY, vehicle_no: 'KL10AB1234', start_km: 45280, end_km: 45330 },
    });
  });

  it('needs a vehicle and whole readings, and the end not below the start', () => {
    expect(buildLogBody(form({ vehicleNo: null }), TODAY)).toEqual({ errors: { vehicle: 'Choose a vehicle.' } });
    expect(buildLogBody(form({ startKm: '', endKm: '12.5' }), TODAY)).toEqual({
      errors: { startKm: 'Enter whole kilometres.', endKm: 'Enter whole kilometres.' },
    });
    expect(buildLogBody(form({ endKm: '45279' }), TODAY)).toEqual({
      errors: { endKm: 'The end km cannot be below the start km.' },
    });
    expect(buildLogBody(form({ endKm: '45280' }), TODAY)).toHaveProperty('body.end_km', 45280);
  });

  it('with fuel, needs an amount above 0 and litres above 0, sent as thousandths of a litre', () => {
    expect(buildLogBody(form({ fuelOn: true, fuelAmount: '1000', litres: '' }), TODAY)).toEqual({
      errors: { litres: 'Enter litres above 0 (up to 3 decimals).' },
    });
    expect(buildLogBody(form({ fuelOn: true, fuelAmount: '0', litres: '10' }), TODAY)).toEqual({
      errors: { fuelAmount: 'Amount must be greater than ₹0.' },
    });
    expect(
      buildLogBody(
        form({ fuelOn: true, fuelAmount: '1050', litres: '10.5', fuelMethod: 'upi', station: ' HP Pulikkal ' }),
        TODAY,
      ),
    ).toEqual({
      body: {
        log_date: TODAY,
        vehicle_no: 'KL10AB1234',
        start_km: 45280,
        end_km: 45330,
        fuel: { amount_paise: 105000, litres_milli: 10500, method: 'upi', station: 'HP Pulikkal' },
      },
    });
  });

  it('sends no fuel when the switch is off, whatever was typed before', () => {
    const built = buildLogBody(form({ fuelOn: false, fuelAmount: '500', litres: '' }), TODAY);
    expect(built).not.toHaveProperty('body.fuel');
    expect(built).toHaveProperty('body');
  });

  it('needs an amount above 0 and what it was for on every expense', () => {
    const lines = [
      { amount: '350', note: 'Puncture repair', method: 'cash' as const },
      { amount: '', note: 'x', method: 'cash' as const },
    ];
    expect(buildLogBody(form({ expenses: lines }), TODAY)).toEqual({
      errors: {
        expenses: {
          1: {
            amount: 'Enter a valid amount (up to 2 decimal places).',
            note: 'Say what it was for (2 to 200 characters).',
          },
        },
      },
    });
    expect(buildLogBody(form({ expenses: [lines[0]!], note: ' Tyre shop ' }), TODAY)).toEqual({
      body: {
        log_date: TODAY,
        vehicle_no: 'KL10AB1234',
        start_km: 45280,
        end_km: 45330,
        other_expenses: [{ amount_paise: 35000, note: 'Puncture repair', method: 'cash' }],
        note: 'Tyre shop',
      },
    });
  });

  it('carries the confirm codes of the repeat (BR-VEH-05), and every body passes the shared schema', () => {
    const built = buildLogBody(form({ fuelOn: true, fuelAmount: '1000', litres: '10' }), TODAY, ['START_KM_MISMATCH']);
    expect(built).toHaveProperty('body.confirm', ['START_KM_MISMATCH']);
    if ('body' in built) expect(epVeh03RequestSchema.safeParse(built.body).success).toBe(true);
  });

  it('shows the km run and the total of the day while typing', () => {
    expect(kmRun('45280', '45330')).toBe(50);
    expect(kmRun('45280', '')).toBeNull();
    expect(kmRun('45280', '45000')).toBeNull();
    const values = form({
      fuelOn: true,
      fuelAmount: '1000',
      expenses: [
        { amount: '350', note: '', method: 'cash' },
        { amount: 'abc', note: '', method: 'cash' },
      ],
    });
    expect(totalTodayPaise(values)).toBe(135000);
    expect(totalTodayPaise({ ...values, fuelOn: false })).toBe(35000);
  });

  it('puts the field errors of a VALIDATION answer on the form', () => {
    expect(
      serverLogErrors({
        log_date: 'a',
        end_km: 'b',
        'fuel.litres_milli': 'c',
        'other_expenses.2.note': 'd',
        other: 'e',
      }),
    ).toEqual({ logDate: 'a', endKm: 'b', litres: 'c', note: 'e', expenses: { 2: { note: 'd' } } });
  });
});

describe('the words of the vehicle log', () => {
  it('groups kilometres and trims litres', () => {
    expect(formatKm(45280)).toBe('45,280');
    expect(formatKm(123456)).toBe('1,23,456');
    expect(kmRangeText({ start_km: 45280, end_km: 45330 })).toBe('45,280 to 45,330 km');
    expect(litresText(10500)).toBe('10.5 L');
    expect(litresText(20000)).toBe('20 L');
    expect(parseLitresMilli('10.5')).toBe(10500);
    expect(parseLitresMilli('0')).toBeNull();
    expect(parseLitresMilli('1.2345')).toBeNull();
  });

  it('hints the last entry under Start km', () => {
    expect(lastEntryHint({ last_end_km: 45280, last_date: '2026-12-19' })).toBe(
      'Last entry: 45,280 km on 19 Dec 2026',
    );
    expect(lastEntryHint({ last_end_km: null, last_date: null })).toBe('No earlier entry');
    expect(lastEntryHint(null)).toBe('No earlier entry');
  });

  it('asks about a start km that is not the last end km, with the figures of the soft rule', () => {
    expect(
      confirmText({
        code: 'START_KM_MISMATCH',
        message: 'server words',
        data: { last_end_km: 45280, last_date: '2026-12-19' },
      }),
    ).toBe('The start km is not the last end km of this vehicle (45,280 km on 19 Dec 2026). Save anyway?');
    expect(confirmText({ code: 'START_KM_MISMATCH', message: 'server words' })).toBe(
      'The start km is not the last end km of this vehicle. Save anyway?',
    );
    expect(confirmText({ code: 'SOMETHING_ELSE', message: 'server words' })).toBe('server words');
  });

  it('writes the fuel and other expenses of a row', () => {
    expect(
      fuelLine({ fuel_entry: { amount_paise: 105000, litres_milli: 10500, method: 'upi', station: null } }),
    ).toBe('Fuel ₹1,050 · 10.5 L');
    expect(fuelLine({ fuel_entry: null })).toBeNull();
    expect(
      otherLine({
        other_expenses: [
          { amount_paise: 35000, note: 'Puncture repair', method: 'cash' },
          { amount_paise: 5000, note: 'Air', method: 'cash' },
        ],
      }),
    ).toBe('Other expenses ₹400');
    expect(otherLine({ other_expenses: [] })).toBeNull();
  });

  it('names a linked money row and where it is cancelled (BR-VEH-07, BR-JOB-06)', () => {
    expect(LINK_BADGE).toEqual({ vehicle_log: 'Vehicle log', job: 'Paperwork' });
    expect(LINK_CANCEL_TEXT).toEqual({
      vehicle_log: 'Cancel it from the vehicle log',
      job: 'Cancel it from the paperwork job',
    });
  });
});
