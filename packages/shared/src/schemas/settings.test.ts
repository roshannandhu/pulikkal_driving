import { describe, expect, it } from 'vitest';
import {
  classDefaultsSettingSchema,
  groupsSettingSchema,
  licenceClassesSettingSchema,
  paymentQrSettingSchema,
  profileSettingSchema,
  settingKeySchema,
  settingValueSchemas,
  settingsResponseSchema,
} from './settings';

describe('settings schemas (P2-T01)', () => {
  it('accepts valid seeded settings and rejects unknown keys', () => {
    expect(
      profileSettingSchema.safeParse({
        name: 'Pulikkal Motor Driving School',
        short_name: 'Pulikkal',
        address: 'Main Road',
        phone: '+91 483 270 1234',
      }).success,
    ).toBe(true);

    expect(
      profileSettingSchema.safeParse({
        name: 'Pulikkal',
        short_name: 'Pulikkal',
        address: '',
        phone: '',
        extra: 1,
      }).success,
    ).toBe(false);

    expect(classDefaultsSettingSchema.safeParse({ total_classes: 25, hours_per_class: 4 }).success).toBe(
      true,
    );
    expect(classDefaultsSettingSchema.safeParse({ total_classes: 0, hours_per_class: 4 }).success).toBe(
      false,
    );
  });

  it('requires at least one active licence class and unique codes', () => {
    expect(
      licenceClassesSettingSchema.safeParse([
        {
          code: 'LMV',
          label: 'LMV (Car)',
          fee_learning_licence_paise: 950000,
          fee_learning_paise: 700000,
          fee_licence_only_paise: 350000,
          extra_class_fee_paise: 50000,
          active: false,
        },
      ]).success,
    ).toBe(false);

    expect(
      licenceClassesSettingSchema.safeParse([
        {
          code: 'LMV',
          label: 'LMV (Car)',
          fee_learning_licence_paise: 950000,
          fee_learning_paise: 700000,
          fee_licence_only_paise: 350000,
          extra_class_fee_paise: 50000,
          active: true,
        },
        {
          code: 'LMV',
          label: 'Duplicate',
          fee_learning_licence_paise: 950000,
          fee_learning_paise: 700000,
          fee_licence_only_paise: 350000,
          extra_class_fee_paise: 50000,
          active: true,
        },
      ]).success,
    ).toBe(false);
  });

  it('requires {gender} in groups pattern and allows instructor subset in settings response', () => {
    expect(
      groupsSettingSchema.safeParse({ name_pattern: '{branch} {month}', first_member_phone: '' })
        .success,
    ).toBe(false);
    expect(
      settingsResponseSchema.safeParse({
        profile: {
          name: 'Pulikkal Motor Driving School',
          short_name: 'Pulikkal',
          address: '',
          phone: '',
        },
        class_defaults: { total_classes: 25, hours_per_class: 4 },
      }).success,
    ).toBe(true);
  });
});

describe('the branch UPI QR and the extra class fee (BR-FEE-16, D-073)', () => {
  it('the QR setting is a key under payment_qr/ or null, and payment_qr is a setting key', () => {
    expect(settingKeySchema.safeParse('payment_qr').success).toBe(true);
    expect(settingValueSchemas.payment_qr.safeParse({ file_key: null }).success).toBe(true);
    expect(
      settingValueSchemas.payment_qr.safeParse({ file_key: 'payment_qr/2026/12/a.png' }).success,
    ).toBe(true);
    expect(
      settingValueSchemas.payment_qr.safeParse({ file_key: 'document/2026/12/a.png' }).success,
    ).toBe(false);
    expect(settingValueSchemas.payment_qr.safeParse({ file_key: '' }).success).toBe(false);
    expect(paymentQrSettingSchema.safeParse({ file_key: null, extra: true }).success).toBe(false);
  });

  it('the settings answer may carry the QR setting, and a licence class without its extra class fee is refused', () => {
    expect(
      settingsResponseSchema.safeParse({
        profile: { name: 'Pulikkal Motor Driving School', short_name: 'Pulikkal', address: '', phone: '' },
        class_defaults: { total_classes: 25, hours_per_class: 4 },
        payment_qr: { file_key: null },
      }).success,
    ).toBe(true);
    expect(
      licenceClassesSettingSchema.safeParse([
        {
          code: 'LMV',
          label: 'LMV (Car)',
          fee_learning_licence_paise: 950000,
          fee_learning_paise: 700000,
          fee_licence_only_paise: 350000,
          active: true,
        },
      ]).success,
    ).toBe(false);
  });
});
