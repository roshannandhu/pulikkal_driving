import {
  canWriteSettingKey,
  errorMessage,
  errorStatus,
  settingKeySchema,
  settingValueSchemas,
  settingsResponseSchema,
  type LicenceClassItem,
  type SettingKey,
} from '@pulikkal/shared';
import { enrolOptionsFor, instructorPermissionsOf } from '../derive';
import { appendBranchActivity } from '../store';
import { MockHttpError, type RouteEntry } from './types';

export const settingsRoutes: RouteEntry[] = [
  {
    ep: 'EP-SET-01',
    method: 'GET',
    path: '/api/settings',
    branchScoped: true,
    response: settingsResponseSchema,
    run({ branch, user }) {
      const s = branch!.settings;
      if (user?.role === 'instructor') {
        // BR-STU-19: the standard fees of the types this instructor may add, and nothing more.
        const allowed = instructorPermissionsOf(branch, user).add_students;
        return {
          profile: structuredClone(s.profile),
          class_defaults: structuredClone(s.class_defaults),
          payment_qr: structuredClone(s.payment_qr),
          ...(allowed.length > 0 ? { enrol_options: enrolOptionsFor(branch!, allowed) } : {}),
        };
      }
      // No check by exclusion (D-109): the whole of the settings goes to the office only.
      if (user?.role !== 'super_admin' && user?.role !== 'staff') {
        throw new MockHttpError({
          status: errorStatus('FORBIDDEN'),
          code: 'FORBIDDEN',
          message: errorMessage('FORBIDDEN'),
        });
      }
      return structuredClone(s);
    },
  },
  {
    ep: 'EP-SET-03',
    method: 'GET',
    path: '/api/settings/payment-qr',
    branchScoped: true,
    run({ branch }) {
      const key = branch!.settings.payment_qr.file_key;
      if (!key) {
        throw new MockHttpError({
          status: errorStatus('NOT_FOUND'),
          code: 'NOT_FOUND',
          message: errorMessage('NOT_FOUND'),
        });
      }
      const blob = branch!.files.get(key);
      if (!blob) {
        throw new MockHttpError({
          status: errorStatus('NOT_FOUND'),
          code: 'NOT_FOUND',
          message: errorMessage('NOT_FOUND'),
        });
      }
      return blob;
    },
  },
  {
    ep: 'EP-SET-02',
    method: 'PUT',
    path: '/api/settings/:key',
    branchScoped: true,
    run({ params, body, branch, user, client }) {
      const keyResult = settingKeySchema.safeParse(params.key);
      if (!keyResult.success) {
        throw new MockHttpError({
          status: errorStatus('NOT_FOUND'),
          code: 'NOT_FOUND',
          message: errorMessage('NOT_FOUND'),
        });
      }
      const key: SettingKey = keyResult.data;

      if (!user || !canWriteSettingKey(key, user.role)) {
        throw new MockHttpError({
          status: errorStatus('FORBIDDEN'),
          code: 'FORBIDDEN',
          message: errorMessage('FORBIDDEN'),
        });
      }

      const valueResult = settingValueSchemas[key].safeParse(body);
      if (!valueResult.success) {
        const fields: Record<string, string> = {};
        for (const issue of valueResult.error.issues) {
          const k = issue.path.join('.') || '_';
          if (!fields[k]) fields[k] = issue.message;
        }
        throw new MockHttpError({
          status: errorStatus('VALIDATION'),
          code: 'VALIDATION',
          message: errorMessage('VALIDATION'),
          fields,
        });
      }

      // D-129: saving `groups` without `auto_check` stores false, so it always reads back.
      let saved: unknown =
        key === 'groups' ? { auto_check: false, ...(valueResult.data as object) } : valueResult.data;
      // Rule 23 (D-150): a licence class saved without its retest or reissue fee keeps the stored one.
      if (key === 'licence_classes') {
        const byCode = new Map(branch!.settings.licence_classes.map((c) => [c.code, c]));
        saved = (saved as LicenceClassItem[]).map((c) => ({
          ...c,
          retest_fee_paise: c.retest_fee_paise ?? byCode.get(c.code)?.retest_fee_paise ?? 0,
          reissue_fee_paise: c.reissue_fee_paise ?? byCode.get(c.code)?.reissue_fee_paise ?? 0,
        }));
      }
      const before = structuredClone(branch!.settings[key]);
      (branch!.settings as Record<string, unknown>)[key] = structuredClone(saved);

      appendBranchActivity(branch!, {
        actor: user,
        action: 'settings.update',
        entity: 'settings',
        entity_id: null,
        summary: `Updated branch setting: ${key}`,
        before: { [key]: before },
        after: { [key]: saved },
        client,
      });

      return structuredClone(saved);
    },
  },
];
