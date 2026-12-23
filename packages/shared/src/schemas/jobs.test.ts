import { describe, expect, it } from 'vitest';
import {
  epJob01QuerySchema,
  epJob01ResponseSchema,
  epJob02RequestSchema,
  epJob04RequestSchema,
  epJob05RequestSchema,
  epJob06RequestSchema,
  jobDetailResponseSchema,
  jobPaymentResponseSchema,
  jobSchema,
  paperworkKindsSettingSchema,
} from './jobs';
import { settingValueSchemas } from './settings';

const rc = { code: 'RC', label: 'RC work', fee_paise: 100000, active: true };

const job = {
  id: 2,
  customer_name: 'Beena Thomas',
  phone: '9847000102',
  vehicle_no: 'KL10BB2222',
  kind: 'RC',
  agreed_fee_paise: 100000,
  paid_paise: 50000,
  balance_paise: 50000,
  status: 'submitted' as const,
  cancel_reason: null,
  received_on: '2026-12-15',
  note: null,
  created_at: '2026-12-15T04:30:00Z',
  created_by_name: 'Priya',
  updated_at: null,
};

const payment = {
  id: 7,
  type: 'income' as const,
  category: { id: 12, name: 'Paperwork', type: 'income' as const, system_key: 'paperwork' as const, active: true, sort_order: 2 },
  amount_paise: 50000,
  txn_date: '2026-12-15',
  method: 'cash' as const,
  note: null,
  bill_key: null,
  staff: null,
  salary_kind: null,
  salary_month: null,
  vehicle_no: null,
  litres_milli: null,
  odometer_km: null,
  station: null,
  created_at: '2026-12-15T04:30:00Z',
  created_by_name: 'Priya',
  updated_at: null,
  voided_at: null,
  voided_by_name: null,
  void_reason: null,
  link: { kind: 'job' as const, id: 2 },
};

const newJob = { customer_name: 'Anil Kumar', phone: '9847000107', kind: 'RC' };

describe('settings.paperwork_kinds (BR-JOB-01, T-JOB-01)', () => {
  it('is a setting key, and takes a new kind', () => {
    expect(settingValueSchemas.paperwork_kinds).toBe(paperworkKindsSettingSchema);
    expect(
      paperworkKindsSettingSchema.safeParse([rc, { code: 'NOC', label: 'NOC', fee_paise: 70000, active: true }]).success,
    ).toBe(true);
    expect(paperworkKindsSettingSchema.safeParse([{ ...rc, fee_paise: 0 }]).success).toBe(true);
  });

  it('refuses a code used twice, a fee below 0, a bad code or label, and unknown keys', () => {
    expect(paperworkKindsSettingSchema.safeParse([rc, rc]).success).toBe(false);
    expect(paperworkKindsSettingSchema.safeParse([{ ...rc, fee_paise: -1 }]).success).toBe(false);
    expect(paperworkKindsSettingSchema.safeParse([{ ...rc, fee_paise: 100_000_001 }]).success).toBe(false);
    for (const code of ['R', 'rc', 'RC WORK', 'ABCDEFGHIJKLM']) {
      expect(paperworkKindsSettingSchema.safeParse([{ ...rc, code }]).success).toBe(false);
    }
    expect(paperworkKindsSettingSchema.safeParse([{ ...rc, label: 'R' }]).success).toBe(false);
    expect(paperworkKindsSettingSchema.safeParse([{ ...rc, extra: 1 }]).success).toBe(false);
  });
});

describe('job shapes (docs/05 section 3 and 13.2)', () => {
  it('accepts a job, a cancelled job and a job with no vehicle, strictly', () => {
    expect(jobSchema.safeParse(job).success).toBe(true);
    expect(jobSchema.safeParse({ ...job, vehicle_no: null }).success).toBe(true);
    expect(
      jobSchema.safeParse({ ...job, status: 'cancelled', cancel_reason: 'Customer took the papers back', balance_paise: 0 })
        .success,
    ).toBe(true);
    expect(jobSchema.safeParse({ ...job, status: 'open' }).success).toBe(false);
    expect(jobSchema.safeParse({ ...job, receipt_no: 'PLK-R-000001' }).success).toBe(false);
  });

  it('the list carries totals for the filter', () => {
    expect(
      epJob01ResponseSchema.safeParse({
        items: [job],
        next_cursor: null,
        totals: { count: 1, agreed_paise: 100000, paid_paise: 50000, balance_paise: 50000 },
      }).success,
    ).toBe(true);
    expect(epJob01ResponseSchema.safeParse({ items: [job], next_cursor: null }).success).toBe(false);
    expect(epJob01QuerySchema.safeParse({ status: 'delivered', kind: 'HP', from: '2026-12-19', to: '2026-12-19', q: 'kl10bb' }).success).toBe(true);
    expect(epJob01QuerySchema.safeParse({ status: 'open' }).success).toBe(false);
    expect(epJob01QuerySchema.safeParse({ branch: 'branch2' }).success).toBe(false);
  });

  it('the job and payment answers carry transactions with their link', () => {
    expect(jobDetailResponseSchema.safeParse({ job, payments: [payment] }).success).toBe(true);
    expect(jobDetailResponseSchema.safeParse({ job, payments: [] }).success).toBe(true);
    expect(jobPaymentResponseSchema.safeParse({ job, payment }).success).toBe(true);
    const { link: _link, ...withoutLink } = payment;
    expect(jobPaymentResponseSchema.safeParse({ job, payment: withoutLink }).success).toBe(false);
  });
});

describe('EP-JOB-02 request (BR-JOB-02, T-JOB-02)', () => {
  it('needs only the name, the phone and the kind', () => {
    expect(epJob02RequestSchema.safeParse(newJob).success).toBe(true);
    expect(epJob02RequestSchema.safeParse({ ...newJob, phone: '09847 000 107' }).success).toBe(true);
    expect(
      epJob02RequestSchema.safeParse({
        ...newJob,
        vehicle_no: 'kl10 aa 1111',
        agreed_fee_paise: 120000,
        received_on: '2026-12-20',
        note: 'Papers in the blue file',
        payment: { amount_paise: 50000, method: 'cash' },
      }).success,
    ).toBe(true);
    expect(epJob02RequestSchema.parse({ ...newJob, vehicle_no: 'kl10 aa 1111' }).vehicle_no).toBe('KL10AA1111');
  });

  it('refuses a 9-digit phone, a short name, a payment of 0, a status and unknown keys', () => {
    expect(epJob02RequestSchema.safeParse({ ...newJob, phone: '984700010' }).success).toBe(false);
    expect(epJob02RequestSchema.safeParse({ ...newJob, customer_name: 'A' }).success).toBe(false);
    expect(epJob02RequestSchema.safeParse({ ...newJob, kind: '' }).success).toBe(false);
    expect(epJob02RequestSchema.safeParse({ ...newJob, agreed_fee_paise: -1 }).success).toBe(false);
    expect(epJob02RequestSchema.safeParse({ ...newJob, payment: { amount_paise: 0, method: 'cash' } }).success).toBe(false);
    expect(epJob02RequestSchema.safeParse({ ...newJob, status: 'delivered' }).success).toBe(false);
    expect(epJob02RequestSchema.safeParse({ ...newJob, student_id: 1 }).success).toBe(false);
  });
});

describe('EP-JOB-04 to EP-JOB-06 requests (BR-JOB-03 to 06)', () => {
  it('a change may carry any of the fields, and a cancellation needs its reason', () => {
    expect(epJob04RequestSchema.safeParse({ agreed_fee_paise: 120000, phone: '9847000199' }).success).toBe(true);
    expect(epJob04RequestSchema.safeParse({ vehicle_no: null, note: null }).success).toBe(true);
    expect(epJob04RequestSchema.safeParse({ status: 'finished' }).success).toBe(true);
    expect(epJob04RequestSchema.safeParse({ status: 'cancelled' }).success).toBe(false);
    expect(epJob04RequestSchema.safeParse({ status: 'cancelled', cancel_reason: 'abc' }).success).toBe(false);
    expect(epJob04RequestSchema.safeParse({ status: 'cancelled', cancel_reason: 'Customer took the papers back' }).success).toBe(true);
    expect(epJob04RequestSchema.safeParse({ paid_paise: 0 }).success).toBe(false);
  });

  it('a payment has an amount above 0 and a method; the date and the note are optional', () => {
    expect(epJob05RequestSchema.safeParse({ amount_paise: 50000, method: 'upi' }).success).toBe(true);
    expect(epJob05RequestSchema.safeParse({ amount_paise: 50000, method: 'upi', txn_date: '2026-12-20', note: 'Balance' }).success).toBe(true);
    expect(epJob05RequestSchema.safeParse({ amount_paise: 0, method: 'upi' }).success).toBe(false);
    expect(epJob05RequestSchema.safeParse({ amount_paise: 50000 }).success).toBe(false);
    expect(epJob05RequestSchema.safeParse({ amount_paise: 50000, method: 'upi', category_id: 11 }).success).toBe(false);
  });

  it('cancelling a payment needs a reason of 5 to 200 characters', () => {
    expect(epJob06RequestSchema.safeParse({ reason: 'abc' }).success).toBe(false);
    expect(epJob06RequestSchema.safeParse({ reason: 'Entered twice' }).success).toBe(true);
  });
});
