import type { EnrolOption } from '@pulikkal/shared';
import { describe, expect, it } from 'vitest';
import {
  ENROL_AMOUNT_TEXT,
  buildEnrolBody,
  enrolClassesFor,
  enrolTypes,
  type EnrolInput,
} from './enrol';
import { CLASS_TEXT, DOB_TEXT, GENDER_TEXT, NAME_TEXT, PHONE_TEXT } from './student-form';

const options: EnrolOption[] = [
  { licence_class: 'LMV', label: 'LMV (Car)', category: 'learning', standard_fee_paise: 700000 },
  { licence_class: 'LMV', label: 'LMV (Car)', category: 'licence_only', standard_fee_paise: 350000 },
  { licence_class: 'LMV', label: 'LMV (Car)', category: 'learning_licence', standard_fee_paise: 950000 },
  { licence_class: 'MCWG', label: 'MCWG (Two-wheeler)', category: 'learning_licence', standard_fee_paise: 600000 },
];

function input(overrides: Partial<EnrolInput> = {}): EnrolInput {
  return {
    category: 'learning_licence',
    name: 'Kiran Nair',
    whatsapp: '98470 77777',
    gender: 'male',
    dob: '2004-05-14',
    licenceClass: 'LMV',
    amount: '',
    method: 'cash',
    reference: '',
    ...overrides,
  };
}

describe('enrolTypes and enrolClassesFor (docs/10 MOB-ENROL, D-094)', () => {
  it('lists the allowed types once, Learning + Licence first', () => {
    expect(enrolTypes(options)).toEqual(['learning_licence', 'learning', 'licence_only']);
    expect(enrolTypes([])).toEqual([]);
    expect(enrolTypes(options.filter((o) => o.category === 'learning'))).toEqual(['learning']);
  });

  it('gives the classes offered for a type', () => {
    expect(enrolClassesFor(options, 'learning_licence').map((o) => o.licence_class)).toEqual(['LMV', 'MCWG']);
    expect(enrolClassesFor(options, 'licence_only').map((o) => o.licence_class)).toEqual(['LMV']);
  });
});

describe('buildEnrolBody (EP-STU-19, BR-STU-19)', () => {
  it('builds the body without a payment, and cleans the number', () => {
    expect(buildEnrolBody(input(), 950000)).toEqual({
      body: {
        category: 'learning_licence',
        name: 'Kiran Nair',
        whatsapp: '9847077777',
        gender: 'male',
        dob: '2004-05-14',
        licence_class: 'LMV',
      },
    });
  });

  it('sends the money taken now with its method, and the reference only for UPI', () => {
    expect(buildEnrolBody(input({ amount: '2,000' }), 950000)).toEqual({
      body: expect.objectContaining({ payment: { amount_paise: 200000, method: 'cash' } }),
    });
    expect(buildEnrolBody(input({ amount: '2,000', method: 'upi', reference: 'UPI-9' }), 950000)).toEqual({
      body: expect.objectContaining({ payment: { amount_paise: 200000, method: 'upi', reference: 'UPI-9' } }),
    });
    const cash = buildEnrolBody(input({ amount: '500', method: 'cash', reference: 'ignored' }), 950000);
    if (!('body' in cash)) throw new Error('expected a body');
    expect(cash.body.payment).toEqual({ amount_paise: 50000, method: 'cash' });
  });

  it('takes an amount from ₹1 up to the fee and no more', () => {
    expect(buildEnrolBody(input({ amount: '9,500' }), 950000)).toHaveProperty('body');
    expect(buildEnrolBody(input({ amount: '9,501' }), 950000)).toEqual({ errors: { amount: ENROL_AMOUNT_TEXT } });
    expect(buildEnrolBody(input({ amount: '0' }), 950000)).toEqual({ errors: { amount: ENROL_AMOUNT_TEXT } });
    expect(buildEnrolBody(input({ amount: 'abc' }), 950000)).toEqual({ errors: { amount: ENROL_AMOUNT_TEXT } });
  });

  it('names every field that is missing', () => {
    expect(
      buildEnrolBody(input({ name: 'A', whatsapp: '123', gender: null, dob: '', licenceClass: null }), null),
    ).toEqual({
      errors: {
        name: NAME_TEXT,
        whatsapp: PHONE_TEXT,
        gender: GENDER_TEXT,
        dob: DOB_TEXT,
        licenceClass: CLASS_TEXT,
      },
    });
  });

  it('asks the date of birth (D-105)', () => {
    expect(buildEnrolBody(input({ dob: '' }), 950000)).toEqual({ errors: { dob: DOB_TEXT } });
  });
});
