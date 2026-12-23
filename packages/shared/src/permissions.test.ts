import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PERMISSIONS, SETTINGS_KEY_ROLES, canWriteSettingKey, isRoleAllowed } from './permissions';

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
  it('has exactly 117 unique endpoint IDs matching docs/05', () => {
    const docIds = parseEndpointIdsFromDocs();
    const keys = Object.keys(PERMISSIONS);

    expect(docIds.size).toBe(117);
    expect(keys.length).toBe(117);
    expect(new Set(keys).size).toBe(117);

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

    // Stage F21 (D-103): everyone who can mark a pass reads the group first; only the office adds on WhatsApp.
    for (const role of ['super_admin', 'staff', 'instructor'] as const) {
      expect(isRoleAllowed('EP-STU-20', role)).toBe(true);
    }
    expect(isRoleAllowed('EP-GRP-10', 'super_admin')).toBe(true);
    expect(isRoleAllowed('EP-GRP-10', 'staff')).toBe(true);
    expect(isRoleAllowed('EP-GRP-10', 'instructor')).toBe(false);

    // Stage F22 (D-106): the office sets the learner's test date; an instructor does not.
    expect(isRoleAllowed('EP-STU-21', 'super_admin')).toBe(true);
    expect(isRoleAllowed('EP-STU-21', 'staff')).toBe(true);
    expect(isRoleAllowed('EP-STU-21', 'instructor')).toBe(false);

    expect(Object.keys(SETTINGS_KEY_ROLES).sort()).toEqual([
      'class_defaults',
      'fee_reminder',
      'groups',
      'licence_classes',
      'payment_qr',
      'profile',
      'safety_class',
      'test_reminder',
      'welcome',
    ]);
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
});
