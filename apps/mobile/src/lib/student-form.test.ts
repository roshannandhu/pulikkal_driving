import type { ConfirmItem } from '@pulikkal/shared';
import { describe, expect, it } from 'vitest';
import {
  NAME_TEXT,
  PAID_TEXT,
  PHONE_TEXT,
  buildAddBody,
  buildEditBody,
  duplicateStudentsOf,
  initialValues,
  type EditableStudent,
  type FormValues,
} from './student-form';

const TODAY = '2026-12-21';
const EARLIEST_ENROL = '2025-12-21'; // 365 days before TODAY

function addValues(overrides: Partial<FormValues> = {}): FormValues {
  return {
    name: 'Anu Kumar',
    whatsapp: '98470 55000',
    gender: 'female',
    licenceClass: 'LMV',
    enrolDate: '2026-12-20',
    fee: '25,000',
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
    ...overrides,
  };
}

const student: EditableStudent = {
  name: 'Anu Kumar',
  whatsapp: '9847055000',
  alt_phone: null,
  gender: 'female',
  dob: null,
  address: null,
  licence_class: 'LMV',
  licence_app_no: null,
  enrol_date: '2026-12-20',
  stage: 'enrolled',
  instructor: null,
  notes: null,
};

describe('buildAddBody (docs/10 MOB-STUDENT-FORM, BR-STU-02 to BR-STU-06)', () => {
  it('builds the body of a valid Licence Only student', () => {
    expect(buildAddBody(addValues(), 'licence_only', TODAY, EARLIEST_ENROL)).toEqual({
      body: {
        category: 'licence_only',
        name: 'Anu Kumar',
        whatsapp: '9847055000',
        gender: 'female',
        licence_class: 'LMV',
        enrol_date: '2026-12-20',
        total_fee_paise: 2500000,
      },
    });
  });

  it('refuses a name of 1 character or 81, and accepts 2 or 80', () => {
    const add = (name: string) => buildAddBody(addValues({ name }), 'licence_only', TODAY, EARLIEST_ENROL);
    expect(add('A')).toEqual({ errors: { name: NAME_TEXT } });
    expect(add('A'.repeat(81))).toEqual({ errors: { name: NAME_TEXT } });
    expect(add('AB')).toHaveProperty('body');
    expect(add('A'.repeat(80))).toHaveProperty('body');
  });

  it('refuses a WhatsApp number that is not an Indian mobile number', () => {
    expect(
      buildAddBody(addValues({ whatsapp: '1234567890' }), 'licence_only', TODAY, EARLIEST_ENROL),
    ).toEqual({ errors: { whatsapp: PHONE_TEXT } });
  });

  it('cleans +91 and spaces from the WhatsApp number (BR-STU-03)', () => {
    expect(
      buildAddBody(addValues({ whatsapp: '+91 98470 55000' }), 'licence_only', TODAY, EARLIEST_ENROL),
    ).toEqual({ body: expect.objectContaining({ whatsapp: '9847055000' }) });
  });

  it('carries the instructor of a Learning student only', () => {
    expect(buildAddBody(addValues({ instructorId: 7 }), 'learning', TODAY, EARLIEST_ENROL)).toEqual({
      body: expect.objectContaining({ category: 'learning', instructor_staff_id: 7 }),
    });
    const licenceOnly = buildAddBody(addValues({ instructorId: 7 }), 'licence_only', TODAY, EARLIEST_ENROL);
    if (!('body' in licenceOnly)) throw new Error('expected a body');
    expect(licenceOnly.body).not.toHaveProperty('instructor_staff_id');
  });

  it('sends a first payment with its method and reference', () => {
    expect(
      buildAddBody(
        addValues({ paid: '2,000', method: 'upi', reference: 'UPI-1' }),
        'licence_only',
        TODAY,
        EARLIEST_ENROL,
      ),
    ).toEqual({
      body: expect.objectContaining({
        initial_payment: { amount_paise: 200000, method: 'upi', reference: 'UPI-1' },
      }),
    });
  });

  it('refuses a first payment above the total fee and accepts one equal to it (D-088)', () => {
    const pay = (paid: string) =>
      buildAddBody(addValues({ paid, method: 'cash' }), 'licence_only', TODAY, EARLIEST_ENROL);
    expect(pay('25,001')).toEqual({ errors: { paid: PAID_TEXT } });
    expect(pay('25,000')).toHaveProperty('body');
  });
});

describe('buildEditBody (docs/05 EP-STU-04, BR-STU-07)', () => {
  it('sends only the fields that changed', () => {
    expect(
      buildEditBody(
        { ...initialValues(student, TODAY), name: 'Anu Kumari', licenceClass: 'MCWG' },
        student,
      ),
    ).toEqual({ body: { name: 'Anu Kumari', licence_class: 'MCWG' } });
  });

  it('sends an empty body when nothing changed', () => {
    expect(buildEditBody(initialValues(student, TODAY), student)).toEqual({ body: {} });
  });

  it('refuses a name of 1 character', () => {
    expect(buildEditBody({ ...initialValues(student, TODAY), name: 'A' }, student)).toEqual({
      errors: { name: NAME_TEXT },
    });
  });
});

describe('duplicateStudentsOf (docs/05 EP-STU-02, D-088)', () => {
  it('lists the students of a DUPLICATE_PHONE item and skips malformed entries', () => {
    const item: ConfirmItem = {
      code: 'DUPLICATE_PHONE',
      message: 'This number is already used by PLK-00012 Anu (Learning). Save anyway?',
      data: {
        students: [
          { code: 'PLK-00012', name: 'Anu', category: 'learning' },
          { code: 'PLK-00007', name: 'Ravi' },
        ],
      },
    };
    expect(duplicateStudentsOf(item)).toEqual([{ code: 'PLK-00012', name: 'Anu', category: 'learning' }]);
  });

  it('gives no students for another confirm code or for an item without data', () => {
    expect(duplicateStudentsOf({ code: 'SAME_DAY_CLASS', message: 'Save anyway?' })).toEqual([]);
    expect(duplicateStudentsOf({ code: 'DUPLICATE_PHONE', message: 'Save anyway?' })).toEqual([]);
  });
});
