import type { ConfirmItem } from '@pulikkal/shared';
import { describe, expect, it } from 'vitest';
import {
  DISCOUNT_TEXT,
  LICENCE_DATE_TEXT,
  LICENCE_NO_TEXT,
  NAME_TEXT,
  FEE_BELOW_PAID_TEXT,
  PAID_TEXT,
  PHONE_TEXT,
  REASON_TEXT,
  amountsOf,
  buildAddBody,
  buildDiscountBody,
  buildEditBody,
  buildStageBody,
  duplicateStudentsOf,
  initialValues,
  type Category,
  type EditableStudent,
  type FormValues,
} from './student-form';

const TODAY = '2026-12-21';
const EARLIEST_ENROL = '2025-12-21'; // 365 days before TODAY
const STANDARD = 950000; // ₹9,500: the standard fee of the chosen class for the type (BR-STU-05)

function addValues(overrides: Partial<FormValues> = {}): FormValues {
  return {
    name: 'Anu Kumar',
    whatsapp: '98470 55000',
    gender: 'female',
    licenceClass: 'LMV',
    enrolDate: '2026-12-20',
    discount: '',
    discountReason: '',
    instructorId: null,
    paid: '',
    method: null,
    reference: '',
    altPhone: '',
    dob: '',
    address: '',
    appNo: '',
    notes: '',
    stage: 'enrolled',
    licenceNo: '',
    licenceIssuedOn: '',
    ...overrides,
  };
}

const add = (v: FormValues, category: Category = 'learning_licence') =>
  buildAddBody(v, category, TODAY, EARLIEST_ENROL, STANDARD);

const student: EditableStudent = {
  category: 'learning_licence',
  name: 'Anu Kumar',
  whatsapp: '9847055000',
  alt_phone: null,
  gender: 'female',
  dob: null,
  address: null,
  licence_class: 'LMV',
  licence_app_no: null,
  licence_no: null,
  licence_issued_on: null,
  enrol_date: '2026-12-20',
  stage: 'enrolled',
  instructor: null,
  notes: null,
};

describe('buildAddBody (docs/10 MOB-STUDENT-FORM, BR-STU-02 to BR-STU-06, BR-FEE-18)', () => {
  it('builds the body of a valid student and sends no fee (D-095)', () => {
    expect(add(addValues())).toEqual({
      body: {
        category: 'learning_licence',
        name: 'Anu Kumar',
        whatsapp: '9847055000',
        gender: 'female',
        licence_class: 'LMV',
        enrol_date: '2026-12-20',
      },
    });
  });

  it('refuses a name of 1 character or 81, and accepts 2 or 80', () => {
    const named = (name: string) => add(addValues({ name }), 'licence_only');
    expect(named('A')).toEqual({ errors: { name: NAME_TEXT } });
    expect(named('A'.repeat(81))).toEqual({ errors: { name: NAME_TEXT } });
    expect(named('AB')).toHaveProperty('body');
    expect(named('A'.repeat(80))).toHaveProperty('body');
  });

  it('refuses a WhatsApp number that is not an Indian mobile number', () => {
    expect(add(addValues({ whatsapp: '1234567890' }))).toEqual({ errors: { whatsapp: PHONE_TEXT } });
  });

  it('cleans +91 and spaces from the WhatsApp number (BR-STU-03)', () => {
    expect(add(addValues({ whatsapp: '+91 98470 55000' }))).toEqual({
      body: expect.objectContaining({ whatsapp: '9847055000' }),
    });
  });

  it('carries the instructor of the two types with classes only (D-090)', () => {
    for (const category of ['learning_licence', 'learning'] as const) {
      expect(add(addValues({ instructorId: 7 }), category)).toEqual({
        body: expect.objectContaining({ category, instructor_staff_id: 7 }),
      });
    }
    const licenceOnly = add(addValues({ instructorId: 7 }), 'licence_only');
    if (!('body' in licenceOnly)) throw new Error('expected a body');
    expect(licenceOnly.body).not.toHaveProperty('instructor_staff_id');
  });

  it('sends a discount with its reason, and needs the reason once the discount is above 0', () => {
    expect(add(addValues({ discount: '500', discountReason: 'Family discount' }))).toEqual({
      body: expect.objectContaining({ discount_paise: 50000, discount_reason: 'Family discount' }),
    });
    expect(add(addValues({ discount: '500', discountReason: 'abc' }))).toEqual({
      errors: { discountReason: REASON_TEXT },
    });
    // A discount of 0 needs no reason and is not sent.
    const zero = add(addValues({ discount: '0' }));
    if (!('body' in zero)) throw new Error('expected a body');
    expect(zero.body).not.toHaveProperty('discount_paise');
  });

  it('refuses a discount above the standard fee and accepts one equal to it', () => {
    expect(add(addValues({ discount: '9,501', discountReason: 'Too much' }))).toEqual({
      errors: { discount: DISCOUNT_TEXT },
    });
    expect(add(addValues({ discount: '9,500', discountReason: 'Free of charge' }))).toHaveProperty('body');
    expect(add(addValues({ discount: 'abc', discountReason: 'Typo' }))).toEqual({
      errors: { discount: DISCOUNT_TEXT },
    });
  });

  it('sends a first payment with its method and reference', () => {
    expect(add(addValues({ paid: '2,000', method: 'upi', reference: 'UPI-1' }))).toEqual({
      body: expect.objectContaining({
        initial_payment: { amount_paise: 200000, method: 'upi', reference: 'UPI-1' },
      }),
    });
  });

  it('refuses a first payment above the fee to pay and accepts one equal to it (D-088, D-095)', () => {
    const pay = (paid: string, extra: Partial<FormValues> = {}) =>
      add(addValues({ paid, method: 'cash', ...extra }));
    expect(pay('9,501')).toEqual({ errors: { paid: PAID_TEXT } });
    expect(pay('9,500')).toHaveProperty('body');
    // With a discount of ₹500 the fee to pay is ₹9,000.
    const discounted = { discount: '500', discountReason: 'Family discount' };
    expect(pay('9,001', discounted)).toEqual({ errors: { paid: PAID_TEXT } });
    expect(pay('9,000', discounted)).toHaveProperty('body');
  });
});

describe('amountsOf (BR-FEE-18)', () => {
  it('gives the fee to pay from the standard fee and the discount', () => {
    expect(amountsOf(addValues(), STANDARD)).toEqual({ discountPaise: 0, paidPaise: null, feeToPay: STANDARD });
    expect(amountsOf(addValues({ discount: '500', paid: '1,000' }), STANDARD)).toEqual({
      discountPaise: 50000,
      paidPaise: 100000,
      feeToPay: 900000,
    });
    expect(amountsOf(addValues({ discount: '99,999' }), STANDARD).feeToPay).toBeNull();
    expect(amountsOf(addValues(), null).feeToPay).toBeNull();
  });
});

describe('buildEditBody (docs/05 EP-STU-04, BR-STU-07, D-091)', () => {
  it('sends only the fields that changed', () => {
    expect(
      buildEditBody(
        { ...initialValues(student, TODAY), name: 'Anu Kumari', licenceClass: 'MCWG' },
        student,
        TODAY,
      ),
    ).toEqual({ body: { name: 'Anu Kumari', licence_class: 'MCWG' } });
  });

  it('sends an empty body when nothing changed', () => {
    expect(buildEditBody(initialValues(student, TODAY), student, TODAY)).toEqual({ body: {} });
  });

  it('refuses a name of 1 character', () => {
    expect(buildEditBody({ ...initialValues(student, TODAY), name: 'A' }, student, TODAY)).toEqual({
      errors: { name: NAME_TEXT },
    });
  });

  it('asks the licence number and date when the stage becomes Licence issued', () => {
    const issued = { ...initialValues(student, TODAY), stage: 'licence_issued' as const };
    expect(buildEditBody({ ...issued, licenceNo: 'KL10 2026 1', licenceIssuedOn: '2026-12-21' }, student, TODAY)).toEqual({
      body: { stage: 'licence_issued', licence_no: 'KL10 2026 1', licence_issued_on: '2026-12-21' },
    });
    // The number is optional; the date is not.
    expect(buildEditBody({ ...issued, licenceIssuedOn: '2026-12-21' }, student, TODAY)).toEqual({
      body: { stage: 'licence_issued', licence_issued_on: '2026-12-21' },
    });
    expect(buildEditBody(issued, student, TODAY)).toEqual({ errors: { licenceIssuedOn: LICENCE_DATE_TEXT } });
    expect(buildEditBody({ ...issued, licenceIssuedOn: '2026-12-22' }, student, TODAY)).toEqual({
      errors: { licenceIssuedOn: LICENCE_DATE_TEXT },
    });
    expect(buildEditBody({ ...issued, licenceIssuedOn: '2026-12-19' }, student, TODAY)).toEqual({
      errors: { licenceIssuedOn: LICENCE_DATE_TEXT },
    });
    expect(
      buildEditBody({ ...issued, licenceNo: 'K'.repeat(31), licenceIssuedOn: '2026-12-21' }, student, TODAY),
    ).toEqual({ errors: { licenceNo: LICENCE_NO_TEXT } });
  });

  it('a Learning student has no stage, no licence fields; the instructor is kept for types with classes', () => {
    const learning: EditableStudent = { ...student, category: 'learning' };
    const changed = { ...initialValues(learning, TODAY), stage: 'licence_issued' as const, instructorId: 4 };
    expect(buildEditBody(changed, learning, TODAY)).toEqual({ body: { instructor_staff_id: 4 } });

    const licenceOnly: EditableStudent = { ...student, category: 'licence_only' };
    expect(buildEditBody({ ...initialValues(licenceOnly, TODAY), instructorId: 4 }, licenceOnly, TODAY)).toEqual({
      body: {},
    });
  });
});

describe('duplicateStudentsOf (docs/05 EP-STU-02, D-088)', () => {
  it('lists the students of a DUPLICATE_PHONE item and skips malformed entries', () => {
    const item: ConfirmItem = {
      code: 'DUPLICATE_PHONE',
      message: 'This number is already used by PLK-00012 Anu (Learning + Licence). Save anyway?',
      data: {
        students: [
          { code: 'PLK-00012', name: 'Anu', category: 'learning_licence' },
          { code: 'PLK-00013', name: 'Bindu', category: 'learning' },
          { code: 'PLK-00014', name: 'Chitra', category: 'licence_only' },
          { code: 'PLK-00007', name: 'Ravi' },
          { code: 'PLK-00008', name: 'Sunil', category: 'unknown' },
        ],
      },
    };
    expect(duplicateStudentsOf(item)).toEqual([
      { code: 'PLK-00012', name: 'Anu', category: 'learning_licence' },
      { code: 'PLK-00013', name: 'Bindu', category: 'learning' },
      { code: 'PLK-00014', name: 'Chitra', category: 'licence_only' },
    ]);
  });

  it('gives no students for another confirm code or for an item without data', () => {
    expect(duplicateStudentsOf({ code: 'SAME_DAY_CLASS', message: 'Save anyway?' })).toEqual([]);
    expect(duplicateStudentsOf({ code: 'DUPLICATE_PHONE', message: 'Save anyway?' })).toEqual([]);
  });
});

describe('buildStageBody (docs/10 MOB-STUDENT-PROFILE, D-091)', () => {
  it('sends the stage alone for a stage that has no licence', () => {
    expect(buildStageBody({ stage: 'test_passed', licenceNo: '', licenceIssuedOn: '' }, student, TODAY)).toEqual({
      body: { stage: 'test_passed' },
    });
  });

  it('asks the date for Licence issued and takes the licence number', () => {
    const input = { stage: 'licence_issued' as const, licenceNo: ' KL10 2026 5 ', licenceIssuedOn: '2026-12-21' };
    expect(buildStageBody(input, student, TODAY)).toEqual({
      body: { stage: 'licence_issued', licence_no: 'KL10 2026 5', licence_issued_on: '2026-12-21' },
    });
    expect(buildStageBody({ ...input, licenceIssuedOn: '' }, student, TODAY)).toEqual({
      errors: { licenceIssuedOn: LICENCE_DATE_TEXT },
    });
    expect(buildStageBody({ ...input, licenceIssuedOn: '2026-12-22' }, student, TODAY)).toEqual({
      errors: { licenceIssuedOn: LICENCE_DATE_TEXT },
    });
    expect(buildStageBody({ ...input, licenceNo: 'K'.repeat(31) }, student, TODAY)).toEqual({
      errors: { licenceNo: LICENCE_NO_TEXT },
    });
  });

  it('gives an empty body when nothing changed', () => {
    expect(buildStageBody({ stage: 'enrolled', licenceNo: '', licenceIssuedOn: '' }, student, TODAY)).toEqual({ body: {} });
  });
});

describe('buildDiscountBody (docs/10 MOB-STUDENT-PROFILE, BR-FEE-18, D-095)', () => {
  // Fee to pay ₹9,000 after a discount of ₹500, so the fee before discount is ₹9,500; ₹3,000 paid.
  const money = { total_fee_paise: 900000, paid_paise: 300000 };

  it('sends the whole discount with its reason', () => {
    expect(buildDiscountBody({ discount: '1,000', reason: 'Family discount' }, money, 50000)).toEqual({
      body: { discount_paise: 100000, reason: 'Family discount' },
    });
  });

  it('removes the discount with 0 and needs no reason', () => {
    expect(buildDiscountBody({ discount: '0', reason: '' }, money, 50000)).toEqual({ body: { discount_paise: 0 } });
    expect(buildDiscountBody({ discount: '', reason: '' }, money, 50000)).toEqual({ body: { discount_paise: 0 } });
  });

  it('needs a reason above 0, and refuses more than the fee before discount', () => {
    expect(buildDiscountBody({ discount: '500', reason: 'abc' }, money, 50000)).toEqual({
      errors: { discountReason: REASON_TEXT },
    });
    expect(buildDiscountBody({ discount: '9,501', reason: 'Too much' }, money, 50000)).toEqual({
      errors: { discount: DISCOUNT_TEXT },
    });
    expect(buildDiscountBody({ discount: '9,500', reason: 'Free of charge' }, { ...money, paid_paise: 0 }, 50000)).toEqual({
      body: { discount_paise: 950000, reason: 'Free of charge' },
    });
  });

  it('never lets the fee to pay fall below what is paid', () => {
    // ₹9,500 before, ₹6,600 off leaves ₹2,900, which is less than the ₹3,000 paid.
    expect(buildDiscountBody({ discount: '6,600', reason: 'Large discount' }, money, 50000)).toEqual({
      errors: { discount: FEE_BELOW_PAID_TEXT },
    });
  });
});
