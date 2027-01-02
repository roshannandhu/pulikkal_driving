import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ANY_SIGNED_IN,
  PERMISSIONS,
  SA_ST_IN,
  SETTINGS_KEY_ROLES,
  canWriteSettingKey,
  isRoleAllowed,
  type EndpointId,
} from './permissions';

function parseEndpointIdsFromDocs(): Set<string> {
  const docPath = resolve(import.meta.dirname, '../../../docs/05-api-reference.md');
  const content = readFileSync(docPath, 'utf8');
  const sectionsMatch = content.match(/## 4\. Public and sign-in([\s\S]*?)## 18\. Endpoint count/);
  if (!sectionsMatch) {
    throw new Error('Could not locate sections 4 to 17 in docs/05-api-reference.md');
  }

  const ids = new Set<string>();
  for (const line of sectionsMatch[1].split(/\r?\n/)) {
    const headingMatch = /^### (EP-[A-Z]+-\d+)\b/.exec(line);
    if (headingMatch) ids.add(headingMatch[1]);
    const tableMatch = /^\|\s*(EP-[A-Z]+-\d+)\s*\|/.exec(line);
    if (tableMatch) ids.add(tableMatch[1]);
  }
  return ids;
}

describe('permissions.ts contract with docs/05 §§4–17', () => {
  it('has exactly 150 unique endpoint IDs matching docs/05 (148 before D-148, 147 before D-138)', () => {
    const docIds = parseEndpointIdsFromDocs();
    const keys = Object.keys(PERMISSIONS);

    expect(docIds.size).toBe(150);
    expect(keys.length).toBe(150);
    expect(new Set(keys).size).toBe(150);

    for (const id of docIds) {
      expect(PERMISSIONS).toHaveProperty(id);
    }
    for (const key of keys) {
      expect(docIds.has(key)).toBe(true);
    }
  });

  it('matches documented role rules across roles and settings keys', () => {
    expect(isRoleAllowed('EP-AUTH-06', 'instructor')).toBe(true);
    expect(isRoleAllowed('EP-GW-01', 'super_admin')).toBe(false);
    expect(isRoleAllowed('EP-ADM-01', 'super_admin')).toBe(true);
    expect(isRoleAllowed('EP-ADM-01', 'staff')).toBe(false);
    expect(isRoleAllowed('EP-DASH-01', 'staff')).toBe(true);
    expect(isRoleAllowed('EP-DASH-01', 'instructor')).toBe(false);
    expect(isRoleAllowed('EP-DASH-02', 'instructor')).toBe(true);
    expect(isRoleAllowed('EP-DASH-02', 'staff')).toBe(false);
    expect(isRoleAllowed('EP-DASH-02', 'super_admin')).toBe(false);
    expect(isRoleAllowed('EP-PAY-01', 'instructor')).toBe(false);
    expect(isRoleAllowed('EP-WA-03', 'super_admin')).toBe(true);
    expect(isRoleAllowed('EP-WA-03', 'staff')).toBe(false);
    expect(isRoleAllowed('EP-AUD-01', 'super_admin')).toBe(true);
    expect(isRoleAllowed('EP-AUD-01', 'staff')).toBe(false);
    expect(isRoleAllowed('EP-STF-01', 'instructor')).toBe(false);
    expect(isRoleAllowed('EP-SET-03', 'super_admin')).toBe(true);
    expect(isRoleAllowed('EP-SET-03', 'staff')).toBe(true);
    expect(isRoleAllowed('EP-SET-03', 'instructor')).toBe(true);
    expect(isRoleAllowed('EP-CLS-03', 'super_admin')).toBe(true);
    expect(isRoleAllowed('EP-CLS-03', 'staff')).toBe(true);
    expect(isRoleAllowed('EP-CLS-03', 'instructor')).toBe(true);
    expect(isRoleAllowed('EP-PAY-09', 'instructor')).toBe(true);
    expect(isRoleAllowed('EP-PAY-09', 'staff')).toBe(false);
    expect(isRoleAllowed('EP-PAY-09', 'super_admin')).toBe(false);
    expect(isRoleAllowed('EP-PAY-10', 'super_admin')).toBe(true);
    expect(isRoleAllowed('EP-PAY-10', 'staff')).toBe(true);
    expect(isRoleAllowed('EP-PAY-10', 'instructor')).toBe(false);
    expect(isRoleAllowed('EP-PAY-11', 'super_admin')).toBe(true);
    expect(isRoleAllowed('EP-PAY-11', 'staff')).toBe(true);
    expect(isRoleAllowed('EP-PAY-11', 'instructor')).toBe(false);
    expect(isRoleAllowed('EP-PAY-12', 'super_admin')).toBe(true);
    expect(isRoleAllowed('EP-PAY-12', 'staff')).toBe(true);
    expect(isRoleAllowed('EP-PAY-12', 'instructor')).toBe(false);

    // Stage F20 (D-091 to D-097)
    for (const ep of ['EP-STU-16', 'EP-STU-17', 'EP-GRP-09', 'EP-WA-13', 'EP-WA-14'] as const) {
      expect(isRoleAllowed(ep, 'super_admin')).toBe(true);
      expect(isRoleAllowed(ep, 'staff')).toBe(true);
      expect(isRoleAllowed(ep, 'instructor')).toBe(false);
    }
    for (const ep of ['EP-STU-18', 'EP-STU-19'] as const) {
      expect(isRoleAllowed(ep, 'instructor')).toBe(true);
      expect(isRoleAllowed(ep, 'staff')).toBe(false);
      expect(isRoleAllowed(ep, 'super_admin')).toBe(false);
    }

    // D-113: only the office checks who joined a group and adds on WhatsApp.
    expect(isRoleAllowed('EP-GRP-11', 'super_admin')).toBe(true);
    expect(isRoleAllowed('EP-GRP-11', 'staff')).toBe(true);
    expect(isRoleAllowed('EP-GRP-11', 'instructor')).toBe(false);
    expect(isRoleAllowed('EP-GRP-10', 'super_admin')).toBe(true);
    expect(isRoleAllowed('EP-GRP-10', 'staff')).toBe(true);
    expect(isRoleAllowed('EP-GRP-10', 'instructor')).toBe(false);

    // D-129: only the office places waiting students and brings in everyone not joined.
    for (const ep of ['EP-GRP-12', 'EP-GRP-13'] as const) {
      expect(isRoleAllowed(ep, 'super_admin')).toBe(true);
      expect(isRoleAllowed(ep, 'staff')).toBe(true);
      expect(isRoleAllowed(ep, 'instructor')).toBe(false);
      expect(isRoleAllowed(ep, 'vehicle_incharge')).toBe(false);
    }

    // Stage F22 (D-106): the office sets the learner's test date; an instructor does not.
    expect(isRoleAllowed('EP-STU-21', 'super_admin')).toBe(true);
    expect(isRoleAllowed('EP-STU-21', 'staff')).toBe(true);
    expect(isRoleAllowed('EP-STU-21', 'instructor')).toBe(false);
    // D-120: deleting a student is for the office only.
    expect(isRoleAllowed('EP-STU-22', 'super_admin')).toBe(true);
    expect(isRoleAllowed('EP-STU-22', 'staff')).toBe(true);
    expect(isRoleAllowed('EP-STU-22', 'instructor')).toBe(false);
    expect(isRoleAllowed('EP-STU-22', 'vehicle_incharge')).toBe(false);

    expect(Object.keys(SETTINGS_KEY_ROLES).sort()).toEqual([
      'class_defaults',
      'fee_reminder',
      'groups',
      'licence_classes',
      'paperwork_kinds',
      'payment_qr',
      'profile',
      'safety_class',
      'test_reminder',
      'vehicles',
      'welcome',
    ]);
    // D-110, D-108: the office edits the vehicles and the kinds of paperwork; nobody else does.
    for (const key of ['vehicles', 'paperwork_kinds'] as const) {
      expect(canWriteSettingKey(key, 'super_admin')).toBe(true);
      expect(canWriteSettingKey(key, 'staff')).toBe(true);
      expect(canWriteSettingKey(key, 'instructor')).toBe(false);
      expect(canWriteSettingKey(key, 'vehicle_incharge')).toBe(false);
    }
    expect(canWriteSettingKey('profile', 'staff')).toBe(true);
    expect(canWriteSettingKey('payment_qr', 'staff')).toBe(true);
    expect(canWriteSettingKey('payment_qr', 'super_admin')).toBe(true);
    expect(canWriteSettingKey('payment_qr', 'instructor')).toBe(false);
    expect(canWriteSettingKey('fee_reminder', 'staff')).toBe(false);
    expect(canWriteSettingKey('fee_reminder', 'super_admin')).toBe(true);
    // D-107: the test reminder is the Super Admin's only.
    expect(canWriteSettingKey('test_reminder', 'staff')).toBe(false);
    expect(canWriteSettingKey('test_reminder', 'instructor')).toBe(false);
    expect(canWriteSettingKey('test_reminder', 'super_admin')).toBe(true);
  });

  // T-ROLE-18 (D-109): the unit half. A role added later gets nothing by default.
  it('lists exactly seven endpoints for the Vehicle In-charge (D-109, D-115)', () => {
    const ids = (Object.keys(PERMISSIONS) as EndpointId[]).filter((ep) => {
      const perm = PERMISSIONS[ep];
      return Array.isArray(perm) && perm.includes('vehicle_incharge');
    });
    expect(ids.sort()).toEqual(['EP-AUTH-03', 'EP-AUTH-04', 'EP-AUTH-10', 'EP-AUTH-11', 'EP-PUSH-01', 'EP-PUSH-02', 'EP-VEH-01', 'EP-VEH-02', 'EP-VEH-03']);
    for (const ep of ids) expect(isRoleAllowed(ep, 'vehicle_incharge')).toBe(true);

    // "SA ST IN" never includes the new role; "any signed-in" is used on the sign-in endpoints and the person's own password and user ID only.
    expect(SA_ST_IN).toEqual(['super_admin', 'staff', 'instructor']);
    expect(ANY_SIGNED_IN).toEqual(['super_admin', 'staff', 'instructor', 'vehicle_incharge']);
    const anySignedIn = (Object.keys(PERMISSIONS) as EndpointId[]).filter(
      (ep) => PERMISSIONS[ep] === ANY_SIGNED_IN,
    );
    expect(anySignedIn).toEqual(['EP-AUTH-03', 'EP-AUTH-04', 'EP-AUTH-10', 'EP-AUTH-11', 'EP-PUSH-01', 'EP-PUSH-02']);
  });

  it('gives the vehicle log and paperwork endpoints the roles of docs/05 section 13 (D-108, D-110)', () => {
    for (const ep of ['EP-VEH-01', 'EP-VEH-02'] as const) {
      expect(PERMISSIONS[ep]).toEqual(['super_admin', 'staff', 'vehicle_incharge']);
    }
    // Only the in-charge enters the log; only the office cancels an entry.
    expect(PERMISSIONS['EP-VEH-03']).toEqual(['vehicle_incharge']);
    expect(PERMISSIONS['EP-VEH-04']).toEqual(['super_admin', 'staff']);
    for (const n of [1, 2, 3, 4, 5, 6]) {
      expect(PERMISSIONS[`EP-JOB-0${n}` as EndpointId]).toEqual(['super_admin', 'staff']);
    }
    for (const ep of ['EP-SET-01', 'EP-SET-03', 'EP-DASH-04', 'EP-STU-01', 'EP-CLS-01'] as const) {
      expect(isRoleAllowed(ep, 'instructor')).toBe(true);
      expect(isRoleAllowed(ep, 'vehicle_incharge')).toBe(false);
    }
  });
});
