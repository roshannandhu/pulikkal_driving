import { epJob02RequestSchema, epJob05RequestSchema, type PaperworkKind } from '@pulikkal/shared';
import { describe, expect, it } from 'vitest';
import {
  JOB_STATUS_CHIPS,
  activeKinds,
  buildJobBody,
  buildPaymentBody,
  emptyJobForm,
  feeTextOf,
  jobSteps,
  kindLabel,
  markAsLabel,
  mayMoveJob,
  mayTakePayment,
  paidOfText,
  paymentToast,
  reasonError,
  serverJobErrors,
  type JobFormValues,
} from './jobs';

const TODAY = '2026-12-24';
const KINDS: PaperworkKind[] = [
  { code: 'RC', label: 'RC work', fee_paise: 100000, active: true },
  { code: 'HP', label: 'HP cancellation', fee_paise: 100000, active: true },
  { code: 'OLD', label: 'Old kind', fee_paise: 50000, active: false },
];

function form(patch: Partial<JobFormValues> = {}): JobFormValues {
  return {
    ...emptyJobForm(TODAY),
    customerName: 'Anil Kumar',
    phone: '9847000101',
    kind: 'RC',
    agreedFee: '1000',
    ...patch,
  };
}

describe('the list of paperwork jobs (docs/10 MOB-JOBS)', () => {
  it('has the status chips in the order of the document', () => {
    expect(JOB_STATUS_CHIPS.map((c) => c.label)).toEqual([
      'All',
      'Received',
      'Submitted at RTO',
      'Finished',
      'Delivered',
      'Cancelled',
    ]);
  });

  it('labels a kind, offers the active kinds only, and fills the fee of a kind', () => {
    expect(kindLabel(KINDS, 'RC')).toBe('RC work');
    expect(kindLabel(KINDS, 'GONE')).toBe('GONE');
    expect(kindLabel(undefined, 'RC')).toBe('RC');
    expect(activeKinds(KINDS).map((k) => k.code)).toEqual(['RC', 'HP']);
    expect(activeKinds(undefined)).toEqual([]);
    expect(feeTextOf(KINDS[0]!)).toBe('1000');
    expect(feeTextOf({ fee_paise: 125050 })).toBe('1250.50');
    expect(paidOfText({ paid_paise: 50000, agreed_fee_paise: 100000 })).toBe('Paid ₹500 of ₹1,000');
  });
});

describe('adding a job (docs/10 MOB-JOB, BR-JOB-02, BR-JOB-03)', () => {
  it('builds the body with the fee and the date, and no payment when none is typed', () => {
    const built = buildJobBody(form({ vehicleNo: ' kl10 aa 1111 ', note: ' Urgent ' }), TODAY, KINDS);
    expect(built).toEqual({
      body: {
        customer_name: 'Anil Kumar',
        phone: '9847000101',
        kind: 'RC',
        vehicle_no: 'KL10AA1111',
        agreed_fee_paise: 100000,
        received_on: TODAY,
        note: 'Urgent',
      },
    });
    if ('body' in built) expect(epJob02RequestSchema.safeParse(built.body).success).toBe(true);
  });

  it('carries the optional first payment', () => {
    expect(buildJobBody(form({ payAmount: '400', payMethod: 'upi' }), TODAY, KINDS)).toHaveProperty(
      'body.payment',
      { amount_paise: 40000, method: 'upi' },
    );
  });

  it('refuses a first payment above the agreed fee, which the mock does not check (AMOUNT_EXCEEDS_BALANCE)', () => {
    expect(buildJobBody(form({ payAmount: '1000.50' }), TODAY, KINDS)).toEqual({
      errors: { payAmount: 'The amount is more than the remaining balance. Enter a lower amount.' },
    });
    expect(buildJobBody(form({ payAmount: '1000' }), TODAY, KINDS)).toHaveProperty('body');
    expect(buildJobBody(form({ payAmount: '0' }), TODAY, KINDS)).toEqual({
      errors: { payAmount: 'Enter an amount above ₹0.' },
    });
  });

  it('checks the name, the phone, the kind, the fee, the vehicle number and the date', () => {
    expect(
      buildJobBody(
        form({
          customerName: 'A',
          phone: '12345',
          kind: 'OLD',
          agreedFee: '',
          vehicleNo: 'KL1',
          receivedOn: '2026-12-25',
        }),
        TODAY,
        KINDS,
      ),
    ).toEqual({
      errors: {
        customerName: "Enter the customer's name (2 to 80 characters).",
        phone: 'Enter a 10-digit mobile number starting with 6, 7, 8 or 9.',
        vehicleNo: 'Use 4 to 12 letters and digits.',
        kind: 'Choose a kind of paperwork.',
        agreedFee: 'Enter the agreed fee, ₹0 or more.',
        receivedOn: 'The date cannot be after today.',
      },
    });
    expect(buildJobBody(form({ agreedFee: '0' }), TODAY, KINDS)).toHaveProperty('body.agreed_fee_paise', 0);
  });

  it('puts the field errors of a VALIDATION answer on the form', () => {
    expect(serverJobErrors({ customer_name: 'a', 'payment.amount_paise': 'b', other: 'c' })).toEqual({
      customerName: 'a',
      payAmount: 'b',
      note: 'c',
    });
  });
});

describe('one job (docs/10 MOB-JOB, BR-JOB-03, BR-JOB-05)', () => {
  it('offers the next step as one button, later steps behind More, and Cancel job until delivered', () => {
    expect(jobSteps('received')).toEqual({ next: 'submitted', later: ['finished', 'delivered'], canCancel: true });
    expect(jobSteps('submitted')).toEqual({ next: 'finished', later: ['delivered'], canCancel: true });
    expect(jobSteps('finished')).toEqual({ next: 'delivered', later: [], canCancel: true });
    expect(jobSteps('delivered')).toEqual({ next: null, later: [], canCancel: false });
    expect(jobSteps('cancelled')).toEqual({ next: null, later: [], canCancel: false });
    expect(markAsLabel('submitted')).toBe('Mark as submitted at RTO');
    expect(markAsLabel('finished')).toBe('Mark as finished');
    expect(markAsLabel('delivered')).toBe('Mark as delivered');
  });

  it('never sends a move back, out of delivered or out of cancelled (WRONG_STATUS)', () => {
    expect(mayMoveJob({ status: 'received' }, 'finished')).toBe(true);
    expect(mayMoveJob({ status: 'finished' }, 'submitted')).toBe(false);
    expect(mayMoveJob({ status: 'delivered' }, 'cancelled')).toBe(false);
    expect(mayMoveJob({ status: 'cancelled' }, 'received')).toBe(false);
  });

  it('takes a payment above 0 and not above the balance, which the mock does not check', () => {
    const job = { status: 'submitted' as const, balance_paise: 50000 };
    const input = { amount: '500', method: 'cash' as const, date: TODAY };
    const built = buildPaymentBody(input, job, TODAY);
    expect(built).toEqual({ body: { amount_paise: 50000, method: 'cash', txn_date: TODAY } });
    if ('body' in built) expect(epJob05RequestSchema.safeParse(built.body).success).toBe(true);

    expect(buildPaymentBody({ ...input, amount: '500.01' }, job, TODAY)).toEqual({
      errors: { amount: 'The amount is more than the remaining balance. Enter a lower amount.' },
    });
    expect(buildPaymentBody({ ...input, amount: '' }, job, TODAY)).toEqual({
      errors: { amount: 'Enter an amount above ₹0.' },
    });
    expect(buildPaymentBody({ ...input, date: '2026-12-25' }, job, TODAY)).toEqual({
      errors: { date: 'The date cannot be after today.' },
    });
  });

  it('takes no payment on a cancelled job or with nothing left to pay', () => {
    expect(mayTakePayment({ status: 'delivered', balance_paise: 20000 })).toBe(true);
    expect(mayTakePayment({ status: 'received', balance_paise: 0 })).toBe(false);
    expect(mayTakePayment({ status: 'cancelled', balance_paise: 0 })).toBe(false);
    expect(
      buildPaymentBody({ amount: '100', method: 'cash', date: TODAY }, { status: 'cancelled', balance_paise: 0 }, TODAY),
    ).toEqual({ errors: { amount: 'This job has moved on. Pull to refresh.' } });
  });

  it('wants a reason of at least 5 characters, and words the payment toast', () => {
    expect(reasonError(' abc ')).toBe('Give a reason of at least 5 characters.');
    expect(reasonError('Entered twice')).toBeUndefined();
    expect(paymentToast(50000, { balance_paise: 50000 })).toBe('₹500 received. Balance ₹500.');
  });
});
