/**
 * Single source of truth for endpoint permissions (docs/05-api-reference.md §§4–17).
 * The API role guard, mock API handler, UI visibility checks, and matrix tests all read this table.
 */

import type { Role } from './types';

export type EndpointPermission = 'public' | 'gateway' | readonly Role[];

const SA: readonly Role[] = ['super_admin'];
const SA_ST: readonly Role[] = ['super_admin', 'staff'];
const IN_ONLY: readonly Role[] = ['instructor'];
const ALL: readonly Role[] = ['super_admin', 'staff', 'instructor'];

export const PERMISSIONS = {
  // Section 4: Public and sign-in (6 endpoints)
  'EP-AUTH-01': 'public',
  'EP-AUTH-02': 'public',
  'EP-AUTH-03': ALL,
  'EP-AUTH-04': ALL,
  'EP-AUTH-05': 'public',
  'EP-AUTH-06': 'public',

  // Section 5: Super Admin central data (16 endpoints; EP-ADM-09 is unused)
  'EP-ADM-01': SA,
  'EP-ADM-02': SA,
  'EP-ADM-03': SA,
  'EP-ADM-04': SA,
  'EP-ADM-05': SA,
  'EP-ADM-06': SA,
  'EP-ADM-07': SA,
  'EP-ADM-08': SA,
  'EP-ADM-10': SA,
  'EP-ADM-11': SA,
  'EP-ADM-12': SA,
  'EP-ADM-13': SA,
  'EP-ADM-14': SA,
  'EP-ADM-15': SA,
  'EP-ADM-16': SA,
  'EP-ADM-17': SA,

  // Section 6: Gateway (2 endpoints)
  'EP-GW-01': 'gateway',
  'EP-GW-02': 'gateway',

  // Section 7: Settings, dashboard, search (7 endpoints)
  'EP-SET-01': ALL,
  // EP-SET-02 checks per-key write roles in SETTINGS_KEY_ROLES below (docs/03 §3.1)
  'EP-SET-02': SA_ST,
  'EP-SET-03': ALL,
  'EP-DASH-01': SA_ST,
  'EP-DASH-02': IN_ONLY,
  'EP-DASH-03': SA_ST,
  'EP-DASH-04': ALL,

  // Section 8: Students (18 endpoints; EP-STU-11 to 13 were withdrawn by D-101)
  'EP-STU-01': ALL,
  'EP-STU-02': SA_ST,
  'EP-STU-03': ALL,
  'EP-STU-04': SA_ST,
  'EP-STU-05': SA_ST,
  'EP-STU-06': SA_ST,
  'EP-STU-07': SA_ST,
  'EP-STU-08': SA_ST,
  'EP-STU-09': SA_ST,
  'EP-STU-10': SA_ST,
  'EP-STU-14': SA_ST,
  'EP-STU-15': SA_ST,
  'EP-STU-16': SA_ST,
  'EP-STU-17': SA_ST,
  'EP-STU-18': IN_ONLY,
  'EP-STU-19': IN_ONLY,
  // An instructor gets only the suggested group (BR-GRP-12, D-103).
  'EP-STU-20': ALL,
  'EP-STU-21': SA_ST,

  // Section 9: Classes (3 endpoints)
  'EP-CLS-01': ALL,
  'EP-CLS-02': ALL,
  'EP-CLS-03': ALL,

  // Section 10: Payments and dues (12 endpoints)
  'EP-PAY-01': SA_ST,
  'EP-PAY-02': SA_ST,
  'EP-PAY-03': SA_ST,
  'EP-PAY-04': SA_ST,
  'EP-PAY-05': SA_ST,
  'EP-PAY-06': SA_ST,
  'EP-PAY-07': SA_ST,
  'EP-PAY-08': SA_ST,
  'EP-PAY-09': IN_ONLY,
  'EP-PAY-10': SA_ST,
  'EP-PAY-11': SA_ST,
  'EP-PAY-12': SA_ST,

  // Section 11: Groups (10 endpoints)
  'EP-GRP-01': SA_ST,
  'EP-GRP-02': SA_ST,
  'EP-GRP-03': SA_ST,
  'EP-GRP-04': SA_ST,
  'EP-GRP-05': SA_ST,
  'EP-GRP-06': SA_ST,
  'EP-GRP-07': SA_ST,
  'EP-GRP-08': SA_ST,
  'EP-GRP-09': SA_ST,
  'EP-GRP-10': SA_ST,

  // Section 12: Road Safety Class (10 endpoints)
  'EP-SAF-01': SA_ST,
  'EP-SAF-02': SA_ST,
  'EP-SAF-03': SA_ST,
  'EP-SAF-04': SA_ST,
  'EP-SAF-05': SA_ST,
  'EP-SAF-06': SA_ST,
  'EP-SAF-07': SA_ST,
  'EP-SAF-08': SA_ST,
  'EP-SAF-09': SA_ST,
  'EP-SAF-10': SA_ST,

  // Section 13: Money (8 endpoints)
  'EP-TXN-01': SA_ST,
  'EP-TXN-02': SA_ST,
  'EP-TXN-03': SA_ST,
  'EP-TXN-04': SA_ST,
  'EP-TXN-05': SA_ST,
  'EP-TXN-06': SA_ST,
  'EP-TXN-07': SA_ST,
  'EP-TXN-08': SA_ST,

  // Section 14: Staff and salary (8 endpoints)
  'EP-STF-01': SA_ST,
  'EP-STF-02': SA_ST,
  'EP-STF-03': SA_ST,
  'EP-STF-04': SA_ST,
  'EP-STF-05': SA_ST,
  'EP-STF-06': SA_ST,
  'EP-STF-07': SA_ST,
  'EP-STF-08': SA_ST,

  // Section 15: Reports (1 endpoint, 11 kinds)
  'EP-REP-01': SA_ST,

  // Section 16: WhatsApp (13 endpoints; EP-WA-05 is unused)
  'EP-WA-01': SA_ST,
  'EP-WA-02': SA_ST,
  'EP-WA-03': SA,
  'EP-WA-04': SA_ST,
  'EP-WA-06': SA_ST,
  'EP-WA-07': SA_ST,
  'EP-WA-08': SA_ST,
  'EP-WA-09': SA_ST,
  'EP-WA-10': SA_ST,
  'EP-WA-11': SA_ST,
  'EP-WA-12': SA_ST,
  'EP-WA-13': SA_ST,
  'EP-WA-14': SA_ST,

  // Section 17: Files and audit (3 endpoints)
  'EP-FILE-01': SA_ST,
  'EP-FILE-02': SA_ST,
  'EP-AUD-01': SA,
} as const satisfies Record<string, EndpointPermission>;

export type EndpointId = keyof typeof PERMISSIONS;

/**
 * Per-key write roles for EP-SET-02 (docs/03-data-model.md §3.1).
 */
export const SETTINGS_KEY_ROLES = {
  profile: SA_ST,
  class_defaults: SA_ST,
  licence_classes: SA_ST,
  payment_qr: SA_ST,
  fee_reminder: SA,
  test_reminder: SA,
  safety_class: SA,
  welcome: SA,
  groups: SA,
} as const satisfies Record<string, readonly Role[]>;

export type SettingsKey = keyof typeof SETTINGS_KEY_ROLES;

export function isRoleAllowed(ep: EndpointId, role: Role): boolean {
  const perm = PERMISSIONS[ep];
  if (perm === 'public') return true;
  if (perm === 'gateway') return false;
  return perm.includes(role);
}

export function canWriteSettingKey(key: SettingsKey, role: Role): boolean {
  return SETTINGS_KEY_ROLES[key].includes(role);
}
