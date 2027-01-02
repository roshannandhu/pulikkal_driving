import { canWriteSettingKey, type SettingsKey } from '@pulikkal/shared/permissions';
import {
  settingKeySchema,
  settingsResponseSchema,
  settingValueSchemas,
} from '@pulikkal/shared/schemas/settings';
import {
  isCategoryOffered,
  standardFeePaise,
  STUDENT_CATEGORIES,
} from '@pulikkal/shared/student-rules';
import type {
  ClassDefaultsSetting,
  ClientKind,
  EnrolOption,
  FeeReminderSetting,
  GroupsSetting,
  LicenceClassItem,
  PaperworkKind,
  PaymentQrSetting,
  ProfileSetting,
  SafetyClassSetting,
  StudentCategory,
  TestReminderSetting,
  User,
  Vehicle,
  WelcomeSetting,
} from '@pulikkal/shared/types';
import type { BranchDb } from '../../db/client';
import { insertBranchAuditQuery } from '../../lib/audit';
import { AppError, zodErrorToAppError } from '../../lib/errors';
import { getBranchFileResponse, isValidBranchFileKey } from '../../lib/r2';
import { nowISO } from '../../lib/time';
import {
  findInstructorSwitchRow,
  findSettingRow,
  listSettingRows,
  listUsedLicenceClassCodes,
  listUsedPaperworkCodes,
  listUsedVehicleNumbers,
  upsertSettingQuery,
} from './queries';

export interface BranchSettingsBundle {
  profile: ProfileSetting;
  class_defaults: ClassDefaultsSetting;
  licence_classes: LicenceClassItem[];
  fee_reminder: FeeReminderSetting;
  test_reminder: TestReminderSetting;
  safety_class: SafetyClassSetting;
  welcome: WelcomeSetting;
  groups: GroupsSetting;
  payment_qr: PaymentQrSetting;
  vehicles: Vehicle[];
  paperwork_kinds: PaperworkKind[];
}

const DEFAULT_PAPERWORK_KINDS: PaperworkKind[] = [
  { code: 'OWNERSHIP', label: 'Ownership change', fee_paise: 150000, active: true },
  { code: 'RC', label: 'RC work', fee_paise: 100000, active: true },
  { code: 'HP', label: 'HP (hypothecation)', fee_paise: 100000, active: true },
  { code: 'LIC_RENEWAL', label: 'Licence renewal', fee_paise: 80000, active: true },
  { code: 'BRAKE', label: 'Brake', fee_paise: 50000, active: true },
  { code: 'FITNESS', label: 'Fitness', fee_paise: 100000, active: true },
];

const DEFAULT_SETTINGS: BranchSettingsBundle = {
  profile: {
    name: 'Pulikkal Motor Driving School',
    short_name: 'Pulikkal',
    address: '',
    phone: '',
  },
  // D-147: 25 road classes and 5 ground classes (H and 8 tracks).
  class_defaults: { road_classes: 25, ground_classes: 5, hours_per_class: 4 },
  licence_classes: [],
  fee_reminder: { enabled: true, days_before: [7, 3, 1], send_time: '10:00' },
  test_reminder: { enabled: true, send_time: '18:00' },
  safety_class: {
    default_name: 'Road Safety Class',
    default_place: '',
    // D-143: one reminder; with the first message a class tells its groups twice.
    reminders: [{ days_before: 1, time: '18:00' }],
  },
  welcome: {
    send_on_enrol: true,
    mock_test_link: 'https://play.google.com/store/apps/details?id=co.infotura.leads',
  },
  groups: { name_pattern: '{branch} {gender} {month} {year}', auto_check: false },
  payment_qr: { file_key: null },
  vehicles: [],
  paperwork_kinds: DEFAULT_PAPERWORK_KINDS,
};

/** D-150 (docs/03 section 3.1): a licence class stored before D-150 has no retest or reissue fee; it reads 0. */
function withExtraFees(item: LicenceClassItem): LicenceClassItem {
  return { ...item, retest_fee_paise: item.retest_fee_paise ?? 0, reissue_fee_paise: item.reissue_fee_paise ?? 0 };
}

/**
 * D-147 (docs/03 section 3.1): a value stored before D-147, `{ total_classes, hours_per_class }`, reads as
 * road = its total and ground 5 until the branch saves its settings; no migration rewrites it.
 */
export function normalizeClassDefaults(raw: unknown): ClassDefaultsSetting {
  const v = raw as
    | { road_classes?: number; ground_classes?: number; total_classes?: number; hours_per_class?: number }
    | undefined;
  if (!v || typeof v.hours_per_class !== 'number') return DEFAULT_SETTINGS.class_defaults;
  if (typeof v.road_classes === 'number') {
    return {
      road_classes: v.road_classes,
      ground_classes: typeof v.ground_classes === 'number' ? v.ground_classes : 0,
      hours_per_class: v.hours_per_class,
    };
  }
  if (typeof v.total_classes === 'number') {
    return { road_classes: v.total_classes, ground_classes: 5, hours_per_class: v.hours_per_class };
  }
  return DEFAULT_SETTINGS.class_defaults;
}

function parseSettingJson(key: SettingsKey, valueJson: string): unknown {
  try {
    return JSON.parse(valueJson);
  } catch {
    throw new AppError('INTERNAL');
  }
}

export async function getBranchSettings(db: BranchDb): Promise<BranchSettingsBundle> {
  const rows = await listSettingRows(db);
  const map = new Map<string, unknown>();
  for (const row of rows) {
    if (row.key in settingValueSchemas) {
      map.set(row.key, parseSettingJson(row.key as SettingsKey, row.value_json));
    }
  }

  // D-129: a stored `groups` value from before `auto_check` has none; it reads as false (03 section 3.1).
  const rawGroups = map.get('groups') as { name_pattern?: string; auto_check?: boolean } | undefined;
  const normalizedGroups: GroupsSetting =
    rawGroups && typeof rawGroups.name_pattern === 'string'
      ? { name_pattern: rawGroups.name_pattern, auto_check: rawGroups.auto_check === true }
      : DEFAULT_SETTINGS.groups;

  return {
    profile: (map.get('profile') as ProfileSetting | undefined) ?? DEFAULT_SETTINGS.profile,
    class_defaults: normalizeClassDefaults(map.get('class_defaults')),
    licence_classes: (
      (map.get('licence_classes') as LicenceClassItem[] | undefined) ?? DEFAULT_SETTINGS.licence_classes
    ).map(withExtraFees),
    fee_reminder:
      (map.get('fee_reminder') as FeeReminderSetting | undefined) ?? DEFAULT_SETTINGS.fee_reminder,
    test_reminder:
      (map.get('test_reminder') as TestReminderSetting | undefined) ??
      DEFAULT_SETTINGS.test_reminder,
    safety_class:
      (map.get('safety_class') as SafetyClassSetting | undefined) ?? DEFAULT_SETTINGS.safety_class,
    welcome: (map.get('welcome') as WelcomeSetting | undefined) ?? DEFAULT_SETTINGS.welcome,
    groups: normalizedGroups,
    payment_qr:
      (map.get('payment_qr') as PaymentQrSetting | undefined) ?? DEFAULT_SETTINGS.payment_qr,
    vehicles: (map.get('vehicles') as Vehicle[] | undefined) ?? DEFAULT_SETTINGS.vehicles,
    paperwork_kinds:
      (map.get('paperwork_kinds') as PaperworkKind[] | undefined) ??
      DEFAULT_SETTINGS.paperwork_kinds,
  };
}

export async function getSettingsForUser(db: BranchDb, actor: User) {
  const bundle = await getBranchSettings(db);

  if (actor.role === 'instructor') {
    let enrolOptions: EnrolOption[] | undefined;
    if (actor.staff_id !== null) {
      const staffRow = await findInstructorSwitchRow(db, actor.staff_id);
      if (staffRow && staffRow.active === 1 && staffRow.is_instructor === 1) {
        const allowedCategories: StudentCategory[] = [];
        if (staffRow.can_add_learning_licence === 1) allowedCategories.push('learning_licence');
        if (staffRow.can_add_learning === 1) allowedCategories.push('learning');
        if (staffRow.can_add_licence_only === 1) allowedCategories.push('licence_only');

        if (allowedCategories.length > 0) {
          enrolOptions = [];
          for (const cls of bundle.licence_classes) {
            if (!cls.active) continue;
            for (const category of STUDENT_CATEGORIES) {
              if (!allowedCategories.includes(category)) continue;
              if (!isCategoryOffered(cls, category)) continue;
              enrolOptions.push({
                licence_class: cls.code,
                label: cls.label,
                category,
                standard_fee_paise: standardFeePaise(cls, category),
              });
            }
          }
        }
      }
    }

    return settingsResponseSchema.parse({
      profile: bundle.profile,
      class_defaults: bundle.class_defaults,
      payment_qr: bundle.payment_qr,
      ...(enrolOptions ? { enrol_options: enrolOptions } : {}),
    });
  }

  if (actor.role !== 'super_admin' && actor.role !== 'staff') {
    throw new AppError('FORBIDDEN');
  }

  return settingsResponseSchema.parse(bundle);
}

export async function updateBranchSetting(
  db: BranchDb,
  d1: D1Database,
  actor: User,
  client: ClientKind | null,
  rawKey: string,
  rawBody: unknown,
) {
  const keyParsed = settingKeySchema.safeParse(rawKey);
  if (!keyParsed.success) {
    throw new AppError('NOT_FOUND', { entity: 'settings' });
  }
  const key = keyParsed.data;

  if (!canWriteSettingKey(key, actor.role)) {
    throw new AppError('FORBIDDEN');
  }

  const schema = settingValueSchemas[key];
  const parsedResult = schema.safeParse(rawBody);
  if (!parsedResult.success) {
    throw zodErrorToAppError(parsedResult.error);
  }
  // D-129: saving `groups` without `auto_check` stores false, so the value always reads back whole.
  let parsedValue: unknown =
    key === 'groups'
      ? { auto_check: false, ...(parsedResult.data as GroupsSetting) }
      : parsedResult.data;
  // D-150: a licence class saved without its retest or reissue fee keeps the stored one (0 for a new code),
  // so a screen from before D-150 cannot clear them.
  if (key === 'licence_classes') {
    const storedRow = await findSettingRow(db, key);
    const stored = storedRow ? (parseSettingJson(key, storedRow.value_json) as LicenceClassItem[]) : [];
    const byCode = new Map(stored.map((c) => [c.code, c]));
    parsedValue = (parsedValue as LicenceClassItem[]).map((c) => ({
      ...c,
      retest_fee_paise: c.retest_fee_paise ?? byCode.get(c.code)?.retest_fee_paise ?? 0,
      reissue_fee_paise: c.reissue_fee_paise ?? byCode.get(c.code)?.reissue_fee_paise ?? 0,
    }));
  }

  // Guard immutable codes that already have rows referencing them.
  if (key === 'licence_classes') {
    const nextList = parsedValue as LicenceClassItem[];
    const nextCodes = new Set(nextList.map((c) => c.code));
    const usedCodes = await listUsedLicenceClassCodes(d1);
    const missing = usedCodes.find((code) => !nextCodes.has(code));
    if (missing) {
      throw new AppError('VALIDATION', {
        fields: {
          licence_classes: `Cannot remove licence class ${missing} because students already use it.`,
        },
      });
    }
  } else if (key === 'vehicles') {
    const nextVehicles = parsedValue as Vehicle[];
    const nextNos = new Set(nextVehicles.map((v) => v.vehicle_no));
    const usedNos = await listUsedVehicleNumbers(d1);
    const missing = usedNos.find((no) => !nextNos.has(no));
    if (missing) {
      throw new AppError('VALIDATION', {
        fields: {
          vehicles: `Cannot remove vehicle ${missing} because entries already use it.`,
        },
      });
    }
  } else if (key === 'payment_qr') {
    const nextQr = parsedValue as PaymentQrSetting;
    if (
      nextQr.file_key !== null &&
      (!isValidBranchFileKey(nextQr.file_key) || !nextQr.file_key.startsWith('payment_qr/'))
    ) {
      throw new AppError('VALIDATION', {
        fields: { file_key: 'Invalid payment QR file key.' },
      });
    }
  } else if (key === 'paperwork_kinds') {
    const nextKinds = parsedValue as PaperworkKind[];
    const nextCodes = new Set(nextKinds.map((k) => k.code));
    const usedCodes = await listUsedPaperworkCodes(d1);
    const missing = usedCodes.find((c) => !nextCodes.has(c));
    if (missing) {
      throw new AppError('VALIDATION', {
        fields: {
          paperwork_kinds: `Cannot remove paperwork kind ${missing} because jobs already use it.`,
        },
      });
    }
  }

  const existingRow = await findSettingRow(db, key);
  const beforeRaw = existingRow
    ? parseSettingJson(key, existingRow.value_json)
    : DEFAULT_SETTINGS[key];
  const beforeValue =
    key === 'groups' && beforeRaw && typeof beforeRaw === 'object'
      ? {
          name_pattern:
            (beforeRaw as GroupsSetting).name_pattern ?? DEFAULT_SETTINGS.groups.name_pattern,
          auto_check: (beforeRaw as GroupsSetting).auto_check === true,
        }
      : beforeRaw;

  const at = nowISO();
  await db.batch([
    upsertSettingQuery(db, {
      key,
      valueJson: JSON.stringify(parsedValue),
      updatedAt: at,
      updatedBy: actor.id,
      updatedByName: actor.name,
    }),
    insertBranchAuditQuery(db, {
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'settings.update',
      entity: 'settings',
      entityId: null,
      studentId: null,
      summary: `Updated ${key} settings`,
      before: { [key]: beforeValue },
      after: { [key]: parsedValue },
      client,
      at,
    }),
  ]);

  return parsedValue;
}

export async function getBranchPaymentQrResponse(
  db: BranchDb,
  files: R2Bucket,
): Promise<Response> {
  const row = await findSettingRow(db, 'payment_qr');
  const qr = row ? (parseSettingJson('payment_qr', row.value_json) as PaymentQrSetting) : DEFAULT_SETTINGS.payment_qr;
  if (!qr.file_key || !isValidBranchFileKey(qr.file_key)) {
    throw new AppError('NOT_FOUND', { entity: 'payment_qr' });
  }
  const res = await getBranchFileResponse(files, qr.file_key);
  if (!res) {
    throw new AppError('NOT_FOUND', { entity: 'payment_qr' });
  }
  return res;
}
