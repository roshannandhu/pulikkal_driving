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
  testReminderSettingSchema,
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

    expect(classDefaultsSettingSchema.safeParse({ road_classes: 25, ground_classes: 5, hours_per_class: 4 }).success).toBe(
      true,
    );
    expect(classDefaultsSettingSchema.safeParse({ road_classes: 90, ground_classes: 20, hours_per_class: 4 }).success).toBe(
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
      groupsSettingSchema.safeParse({ name_pattern: '{branch} {month}' })
        .success,
    ).toBe(false);
    // D-129: `auto_check` is optional (left out means false), a boolean when given, and nothing else is allowed.
    const pattern = '{branch} {gender} {month} {year}';
    expect(groupsSettingSchema.safeParse({ name_pattern: pattern }).success).toBe(true);
    expect(groupsSettingSchema.safeParse({ name_pattern: pattern, auto_check: true }).success).toBe(true);
    expect(groupsSettingSchema.safeParse({ name_pattern: pattern, auto_check: false }).success).toBe(true);
    expect(groupsSettingSchema.safeParse({ name_pattern: pattern, auto_check: 'yes' }).success).toBe(false);
    expect(groupsSettingSchema.safeParse({ name_pattern: pattern, auto_check: null }).success).toBe(false);
    expect(groupsSettingSchema.safeParse({ name_pattern: pattern, first_member: 1 }).success).toBe(false);
    expect(settingValueSchemas.groups.safeParse({ name_pattern: pattern, auto_check: true }).success).toBe(true);
    expect(
      settingsResponseSchema.safeParse({
        profile: {
          name: 'Pulikkal Motor Driving School',
          short_name: 'Pulikkal',
          address: '',
          phone: '',
        },
        class_defaults: { road_classes: 25, ground_classes: 5, hours_per_class: 4 },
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
      settingValueSchemas.payment_qr.safeParse({ file_key: 'bill/2026/12/a.png' }).success,
    ).toBe(false);
    expect(settingValueSchemas.payment_qr.safeParse({ file_key: '' }).success).toBe(false);
    expect(paymentQrSettingSchema.safeParse({ file_key: null, extra: true }).success).toBe(false);
  });

  it('the settings answer may carry the QR setting, and a licence class without its extra class fee is refused', () => {
    expect(
      settingsResponseSchema.safeParse({
        profile: { name: 'Pulikkal Motor Driving School', short_name: 'Pulikkal', address: '', phone: '' },
        class_defaults: { road_classes: 25, ground_classes: 5, hours_per_class: 4 },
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

describe('the test reminder setting (BR-WA-63, D-107)', () => {
  it('is a setting key with a switch and a send time, and nothing else', () => {
    expect(settingKeySchema.safeParse('test_reminder').success).toBe(true);
    expect(settingKeySchema.options).toHaveLength(11);
    expect(settingValueSchemas.test_reminder).toBe(testReminderSettingSchema);
    expect(testReminderSettingSchema.safeParse({ enabled: true, send_time: '18:00' }).success).toBe(true);
    expect(testReminderSettingSchema.safeParse({ enabled: false, send_time: '06:30' }).success).toBe(true);
    expect(testReminderSettingSchema.safeParse({ enabled: true, send_time: '25:00' }).success).toBe(false);
    expect(testReminderSettingSchema.safeParse({ enabled: true, send_time: '6:00' }).success).toBe(false);
    expect(testReminderSettingSchema.safeParse({ enabled: true }).success).toBe(false);
    expect(
      testReminderSettingSchema.safeParse({ enabled: true, send_time: '18:00', days_before: [1] }).success,
    ).toBe(false);
  });

  it('may be in the settings answer, and is left out for an instructor', () => {
    const profile = { name: 'Pulikkal Motor Driving School', short_name: 'Pulikkal', address: '', phone: '' };
    const class_defaults = { road_classes: 25, ground_classes: 5, hours_per_class: 4 };
    expect(
      settingsResponseSchema.safeParse({
        profile,
        class_defaults,
        test_reminder: { enabled: true, send_time: '18:00' },
      }).success,
    ).toBe(true);
    expect(settingsResponseSchema.safeParse({ profile, class_defaults }).success).toBe(true);
  });
});

describe('retest and reissue fees of a licence class (D-150)', () => {
  const lmv = {
    code: 'LMV',
    label: 'LMV (Car)',
    fee_learning_licence_paise: 950000,
    fee_learning_paise: 700000,
    fee_licence_only_paise: 350000,
    extra_class_fee_paise: 50000,
    active: true,
  };
  it('takes the two prices, or none of them, and refuses a negative one', async () => {
    const { licenceClassItemSchema } = await import('./settings');
    expect(licenceClassItemSchema.safeParse(lmv).success).toBe(true);
    expect(
      licenceClassItemSchema.safeParse({ ...lmv, retest_fee_paise: 70000, reissue_fee_paise: 60000 }).success,
    ).toBe(true);
    expect(licenceClassItemSchema.safeParse({ ...lmv, retest_fee_paise: -1 }).success).toBe(false);
    expect(licenceClassItemSchema.safeParse({ ...lmv, reissue_fee_paise: 1.5 }).success).toBe(false);
  });
});
