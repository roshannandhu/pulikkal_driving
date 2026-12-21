import { describe, expect, it } from 'vitest';
import {
  classDefaultsSettingSchema,
  groupsSettingSchema,
  licenceClassesSettingSchema,
  profileSettingSchema,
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
          fee_licence_only_paise: 350000,
          fee_learning_paise: 950000,
          active: false,
        },
      ]).success,
    ).toBe(false);

    expect(
      licenceClassesSettingSchema.safeParse([
        {
          code: 'LMV',
          label: 'LMV (Car)',
          fee_licence_only_paise: 350000,
          fee_learning_paise: 950000,
          active: true,
        },
        {
          code: 'LMV',
          label: 'Duplicate',
          fee_licence_only_paise: 350000,
          fee_learning_paise: 950000,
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
