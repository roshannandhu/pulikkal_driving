// Role routing and role words of the Android app (docs/10 §4 step 6, §5, MOB-MORE; D-109).
// Every role is named one by one. Nothing here, and nothing that calls it, takes "not an instructor"
// to mean staff: a role that is not named gets no route and no office link.
import type { Role } from '@pulikkal/shared';

export type HomeRoute =
  | '/(admin)/overview'
  | '/(staff)/(tabs)'
  | '/(instructor)/(tabs)'
  | '/(vehicle)/(tabs)';

export const NO_APP_ROLE_TEXT = 'This account cannot use the app';

/** The first screen of a role, or null for a role the app does not know (it goes to MOB-LOGIN). */
export function homeRouteOf(role: string | null | undefined): HomeRoute | null {
  switch (role) {
    case 'super_admin':
      return '/(admin)/overview';
    case 'staff':
      return '/(staff)/(tabs)';
    case 'instructor':
      return '/(instructor)/(tabs)';
    case 'vehicle_incharge':
      return '/(vehicle)/(tabs)';
    default:
      return null;
  }
}

/** Branch Staff and the Super Admin: the two roles of the staff tabs and of the links in More. */
export function isOfficeRole(role: string | null | undefined): boolean {
  return role === 'staff' || role === 'super_admin';
}

/** The `(staff)` guard: staff, and a Super Admin who has chosen a branch. Nobody else. */
export function mayOpenStaffTabs(role: string | null | undefined, selectedBranchSlug: string | null): boolean {
  return role === 'staff' || (role === 'super_admin' && Boolean(selectedBranchSlug));
}

export const ROLE_LABELS: Record<Role, string> = {
  super_admin: 'Owner',
  staff: 'Branch staff',
  instructor: 'Instructor',
  vehicle_incharge: 'Vehicle In-charge',
};
