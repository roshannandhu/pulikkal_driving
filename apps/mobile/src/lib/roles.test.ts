import { describe, expect, it } from 'vitest';
import { ROLE_LABELS, homeRouteOf, isOfficeRole, mayOpenStaffTabs } from './roles';

describe('role routing (docs/10 §4 step 6, D-109)', () => {
  it('names the four roles one by one', () => {
    expect(homeRouteOf('super_admin')).toBe('/(admin)/overview');
    expect(homeRouteOf('staff')).toBe('/(staff)/(tabs)');
    expect(homeRouteOf('instructor')).toBe('/(instructor)/(tabs)');
    expect(homeRouteOf('vehicle_incharge')).toBe('/(vehicle)/(tabs)');
  });

  it('gives a role that is not named no route, never the staff tabs', () => {
    expect(homeRouteOf('accountant')).toBeNull();
    expect(homeRouteOf(undefined)).toBeNull();
    expect(homeRouteOf(null)).toBeNull();
  });
});

describe('who is office staff (docs/10 §5, MOB-MORE, D-109)', () => {
  it('is staff and the Super Admin only', () => {
    expect(isOfficeRole('staff')).toBe(true);
    expect(isOfficeRole('super_admin')).toBe(true);
    expect(isOfficeRole('instructor')).toBe(false);
    expect(isOfficeRole('vehicle_incharge')).toBe(false);
    expect(isOfficeRole('accountant')).toBe(false);
    expect(isOfficeRole(undefined)).toBe(false);
  });

  it('lets staff, and a Super Admin with a chosen branch, into the staff tabs and nobody else', () => {
    expect(mayOpenStaffTabs('staff', 'pulikkal')).toBe(true);
    expect(mayOpenStaffTabs('super_admin', 'pulikkal')).toBe(true);
    expect(mayOpenStaffTabs('super_admin', null)).toBe(false);
    expect(mayOpenStaffTabs('instructor', 'pulikkal')).toBe(false);
    expect(mayOpenStaffTabs('vehicle_incharge', 'pulikkal')).toBe(false);
    expect(mayOpenStaffTabs('accountant', 'pulikkal')).toBe(false);
  });

  it('reads the role as MOB-MORE says', () => {
    expect(ROLE_LABELS).toEqual({
      super_admin: 'Owner',
      staff: 'Branch staff',
      instructor: 'Instructor',
      vehicle_incharge: 'Vehicle In-charge',
    });
  });
});
