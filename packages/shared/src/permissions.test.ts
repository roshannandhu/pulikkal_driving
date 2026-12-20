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
  it('has exactly 104 unique endpoint IDs matching docs/05', () => {
    const docIds = parseEndpointIdsFromDocs();
    const keys = Object.keys(PERMISSIONS);

    expect(docIds.size).toBe(104);
    expect(keys.length).toBe(104);
    expect(new Set(keys).size).toBe(104);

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

    expect(Object.keys(SETTINGS_KEY_ROLES).sort()).toEqual([
      'class_defaults',
      'fee_reminder',
      'groups',
      'licence_classes',
      'profile',
      'safety_class',
      'welcome',
    ]);
    expect(canWriteSettingKey('profile', 'staff')).toBe(true);
    expect(canWriteSettingKey('fee_reminder', 'staff')).toBe(false);
    expect(canWriteSettingKey('fee_reminder', 'super_admin')).toBe(true);
  });
});
