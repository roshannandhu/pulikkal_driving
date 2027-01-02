import { z } from 'zod';
import { paperworkKindsSettingSchema } from './jobs';
import { enrolOptionSchema } from './students';
import { vehiclesSettingSchema } from './vehicle-log';

const timeHHMMSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Expected time in HH:MM');

export const settingKeySchema = z.enum([
  'profile',
  'class_defaults',
  'licence_classes',
  'fee_reminder',
  'test_reminder',
  'safety_class',
  'welcome',
  'groups',
  'payment_qr',
  'vehicles',
  'paperwork_kinds',
]);

export const profileSettingSchema = z
  .object({
    name: z.string().trim().min(2).max(80),
    short_name: z.string().trim().min(2).max(20),
    address: z.string().trim().max(200),
    phone: z
      .string()
      .trim()
      .refine(
        (v) => v === '' || /^\+?[\d\s]{6,20}$/.test(v) && v.replace(/\D/g, '').length >= 6 && v.replace(/\D/g, '').length <= 15,
        'Enter a phone number (6 to 15 digits; spaces and + are allowed).',
      ),
  })
  .strict();

// D-147: road classes and ground classes (the H and 8 tracks) for a new student who takes classes.
export const classDefaultsSettingSchema = z
  .object({
    road_classes: z.number().int().min(1).max(100),
    ground_classes: z.number().int().min(0).max(100),
    hours_per_class: z.number().int().min(1).max(12),
  })
  .strict()
  .refine((v) => v.road_classes + v.ground_classes <= 100, {
    message: 'Road and ground classes together may not pass 100.',
    path: ['ground_classes'],
  });

export const licenceClassItemSchema = z
  .object({
    code: z
      .string()
      .trim()
      .regex(/^[A-Z0-9_]{2,12}$/, 'Use 2 to 12 capital letters, digits or underscores.'),
    label: z.string().trim().min(2).max(40),
    // One standard fee for each student type (D-090). 0 means the type is not offered for this class.
    fee_learning_licence_paise: z.number().int().min(0).max(100_000_000),
    fee_learning_paise: z.number().int().min(0).max(100_000_000),
    fee_licence_only_paise: z.number().int().min(0).max(100_000_000),
    extra_class_fee_paise: z.number().int().min(0).max(100_000_000),
    // D-150: retest and learner's reissue fees; left out on a save, the stored ones are kept.
    retest_fee_paise: z.number().int().min(0).max(100_000_000).optional(),
    reissue_fee_paise: z.number().int().min(0).max(100_000_000).optional(),
    active: z.boolean(),
  })
  .strict();

export const licenceClassesSettingSchema = z
  .array(licenceClassItemSchema)
  .min(1)
  .superRefine((items, ctx) => {
    const seen = new Set<string>();
    let activeCount = 0;
    items.forEach((item, idx) => {
      if (seen.has(item.code)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [idx, 'code'],
          message: 'Each code can be used only once.',
        });
      }
      seen.add(item.code);
      if (item.active) activeCount += 1;
    });
    if (activeCount === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Keep at least one class active.',
      });
    }
  });

export const feeReminderSettingSchema = z
  .object({
    enabled: z.boolean(),
    days_before: z
      .array(z.number().int().min(0).max(30))
      .max(5)
      .refine((arr) => new Set(arr).size === arr.length, 'Each day can be listed only once.'),
    send_time: timeHHMMSchema,
  })
  .strict();

// The reminder of the day before a learner's test and a driving test (BR-WA-63, D-107).
export const testReminderSettingSchema = z
  .object({
    enabled: z.boolean(),
    send_time: timeHHMMSchema,
  })
  .strict();

export const reminderItemSchema = z
  .object({
    days_before: z.number().int().min(0).max(7),
    time: timeHHMMSchema,
  })
  .strict();

export const safetyClassSettingSchema = z
  .object({
    default_name: z.string().trim().min(2).max(60),
    default_place: z.string().trim().max(200),
    reminders: z.array(reminderItemSchema).max(4),
  })
  .strict();

export const welcomeSettingSchema = z
  .object({
    send_on_enrol: z.boolean(),
    mock_test_link: z
      .string()
      .trim()
      .max(200)
      .refine(
        (v) => v === '' || v.startsWith('https://'),
        'Enter an https:// link or leave it empty.',
      ),
  })
  .strict();

export const groupsSettingSchema = z
  .object({
    name_pattern: z
      .string()
      .trim()
      .min(1)
      .max(60)
      .refine((v) => v.includes('{gender}'), 'Pattern must contain {gender}.'),
    // The daily "Check who joined" (BR-WA-64, D-129). Off at first; the Super Admin switches it on once
    // V-21 is proved. Left out it means false: a stored value from before D-129 has none.
    auto_check: z.boolean().optional(),
  })
  .strict();

// The branch's UPI QR picture (BR-FEE-16, D-073): a file key under payment_qr/, or null.
export const paymentQrSettingSchema = z
  .object({
    file_key: z
      .string()
      .min(1)
      .regex(/^payment_qr\//, 'Expected a key under payment_qr/')
      .nullable(),
  })
  .strict();

export const settingValueSchemas = {
  profile: profileSettingSchema,
  class_defaults: classDefaultsSettingSchema,
  licence_classes: licenceClassesSettingSchema,
  fee_reminder: feeReminderSettingSchema,
  test_reminder: testReminderSettingSchema,
  safety_class: safetyClassSettingSchema,
  welcome: welcomeSettingSchema,
  groups: groupsSettingSchema,
  payment_qr: paymentQrSettingSchema,
  vehicles: vehiclesSettingSchema,
  paperwork_kinds: paperworkKindsSettingSchema,
} as const;

export const settingsResponseSchema = z
  .object({
    profile: profileSettingSchema,
    class_defaults: classDefaultsSettingSchema,
    licence_classes: licenceClassesSettingSchema.optional(),
    fee_reminder: feeReminderSettingSchema.optional(),
    test_reminder: testReminderSettingSchema.optional(),
    safety_class: safetyClassSettingSchema.optional(),
    welcome: welcomeSettingSchema.optional(),
    groups: groupsSettingSchema.optional(),
    payment_qr: paymentQrSettingSchema.optional(),
    // D-110, D-108: the office only; an instructor never receives them.
    vehicles: vehiclesSettingSchema.optional(),
    paperwork_kinds: paperworkKindsSettingSchema.optional(),
    // BR-STU-19: only for an instructor who may add students; never stored, built for the answer.
    enrol_options: z.array(enrolOptionSchema).optional(),
  })
  .strict();
