/**
 * Single source of truth for endpoint permissions (docs/05-api-reference.md §§4–17).
 * The API role guard, mock API handler, UI visibility checks, and matrix tests all read this table.
 */

import type { Role } from './types';

export type EndpointPermission = 'public' | 'gateway' | readonly Role[];

export const SA: readonly Role[] = ['super_admin'];
export const SA_ST: readonly Role[] = ['super_admin', 'staff'];
const IN_ONLY: readonly Role[] = ['instructor'];
// "SA ST IN" of docs/05 never includes the Vehicle In-charge (D-109).
export const SA_ST_IN: readonly Role[] = ['super_admin', 'staff', 'instructor'];
// Any signed-in user: only EP-AUTH-03, EP-AUTH-04, EP-AUTH-10, EP-AUTH-11 (D-115) and
// EP-PUSH-01, EP-PUSH-02 (D-119).
export const ANY_SIGNED_IN: readonly Role[] = ['super_admin', 'staff', 'instructor', 'vehicle_incharge'];
const SA_ST_VI: readonly Role[] = ['super_admin', 'staff', 'vehicle_incharge'];
const VI_ONLY: readonly Role[] = ['vehicle_incharge'];

export const PERMISSIONS = {
  // Section 4: Public and sign-in (6 endpoints)
  'EP-AUTH-01': 'public',
  'EP-AUTH-02': 'public',
  'EP-AUTH-03': ANY_SIGNED_IN,
  'EP-AUTH-04': ANY_SIGNED_IN,
  'EP-AUTH-05': 'public',
  'EP-AUTH-06': 'public',
  'EP-AUTH-07': 'public',
  'EP-AUTH-08': 'public',
  'EP-AUTH-09': 'public',
  'EP-AUTH-12': 'public',
  'EP-AUTH-13': 'public',
  'EP-AUTH-10': ANY_SIGNED_IN,
  'EP-AUTH-11': ANY_SIGNED_IN,
  'EP-PUSH-01': ANY_SIGNED_IN,
  'EP-PUSH-02': ANY_SIGNED_IN,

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

  // Section 6: Gateway (5 endpoints; EP-GW-03 and 04 are the login-key mirror of D-128; EP-GW-05 the receipt PDF of D-134)
  'EP-GW-01': 'gateway',
  'EP-GW-02': 'gateway',
  'EP-GW-03': 'gateway',
  'EP-GW-04': 'gateway',
  'EP-GW-05': 'gateway',

  // Section 7: Settings, dashboard, search (7 endpoints)
  'EP-SET-01': SA_ST_IN,
  // EP-SET-02 checks per-key write roles in SETTINGS_KEY_ROLES below (docs/03 §3.1)
  'EP-SET-02': SA_ST,
  'EP-SET-03': SA_ST_IN,
  'EP-DASH-01': SA_ST,
  'EP-DASH-02': IN_ONLY,
  'EP-DASH-03': SA_ST,
  'EP-DASH-04': SA_ST_IN,

  // Section 8: Students (21 endpoints; EP-STU-11 to 13 were withdrawn by D-101; EP-STU-23 to 25 by D-136)
  'EP-STU-01': SA_ST_IN,
  'EP-STU-02': SA_ST,
  'EP-STU-03': SA_ST_IN,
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
  // EP-STU-20 removed by D-113.
  'EP-STU-21': SA_ST,
  'EP-STU-22': SA_ST,
  'EP-STU-23': SA_ST,
  'EP-STU-24': SA_ST,
  'EP-STU-25': SA_ST,

  // Section 9: Classes (3 endpoints)
  'EP-CLS-01': SA_ST_IN,
  'EP-CLS-02': SA_ST_IN,
  'EP-CLS-03': SA_ST_IN,

  // Section 10: Payments and dues (16 endpoints; EP-PAY-13 to 15 by D-133, EP-PAY-16 by D-138)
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
  'EP-PAY-13': SA_ST,
  'EP-PAY-14': SA_ST,
  'EP-PAY-15': SA_ST,
  'EP-PAY-16': SA_ST,

  // Section 11: Groups (12 endpoints; EP-GRP-07 removed and EP-GRP-11 added by D-113; EP-GRP-12 and 13 by D-129)
  'EP-GRP-01': SA_ST,
  'EP-GRP-02': SA_ST,
  'EP-GRP-03': SA_ST,
  'EP-GRP-04': SA_ST,
  'EP-GRP-05': SA_ST,
  'EP-GRP-06': SA_ST,
  'EP-GRP-08': SA_ST,
  'EP-GRP-09': SA_ST,
  'EP-GRP-10': SA_ST,
  'EP-GRP-11': SA_ST,
  'EP-GRP-12': SA_ST,
  'EP-GRP-13': SA_ST,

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

  // Section 13.1: Vehicle log (4 endpoints, D-110). Only the in-charge enters the log.
  'EP-VEH-01': SA_ST_VI,
  'EP-VEH-02': SA_ST_VI,
  'EP-VEH-03': VI_ONLY,
  'EP-VEH-04': SA_ST,

  // Section 13.2: Paperwork jobs (6 endpoints, D-108)
  'EP-JOB-01': SA_ST,
  'EP-JOB-02': SA_ST,
  'EP-JOB-03': SA_ST,
  'EP-JOB-04': SA_ST,
  'EP-JOB-05': SA_ST,
  'EP-JOB-06': SA_ST,

  // Section 14: Staff and salary (8 endpoints)
  'EP-STF-01': SA_ST,
  'EP-STF-02': SA_ST,
  'EP-STF-03': SA_ST,
  'EP-STF-04': SA_ST,
  'EP-STF-05': SA_ST,
  'EP-STF-06': SA_ST,
  'EP-STF-07': SA_ST,
  'EP-STF-08': SA_ST,

  // Section 15: Reports (1 endpoint, 15 kinds)
  'EP-REP-01': SA_ST,

  // Section 16: WhatsApp (15 endpoints; EP-WA-05 is unused; EP-WA-15 and 16 since D-148)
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
  'EP-WA-15': SA_ST,
  'EP-WA-16': SA_ST,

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
  vehicles: SA_ST,
  paperwork_kinds: SA_ST,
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
