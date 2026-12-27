import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';

const hardwareListeners: Array<() => boolean> = [];

vi.mock('react-native', () => ({
  BackHandler: {
    addEventListener: vi.fn((_event: string, cb: () => boolean) => {
      hardwareListeners.push(cb);
      return {
        remove: vi.fn(() => {
          const idx = hardwareListeners.indexOf(cb);
          if (idx !== -1) hardwareListeners.splice(idx, 1);
        }),
      };
    }),
  },
}));

vi.mock('expo-router', () => ({
  useRouter: vi.fn(),
}));

vi.mock('../session', () => ({
  useSession: vi.fn(),
}));

import {
  goBackOrFallback,
  isMobileRouteAllowedForRole,
  resetToRoute,
  resolveSafeMobileFallback,
  type MobileRouterLike,
} from './back-navigation';

const mobileRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

function makeRouter(opts: { canGoBack: boolean; canDismiss?: boolean }) {
  const calls: string[] = [];
  const router: MobileRouterLike = {
    canGoBack: vi.fn(() => opts.canGoBack),
    back: vi.fn(() => {
      calls.push('back');
    }),
    replace: vi.fn((href: never) => {
      calls.push(`replace:${String(href)}`);
    }),
    ...(opts.canDismiss !== undefined
      ? {
          canDismiss: vi.fn(() => opts.canDismiss!),
          dismissAll: vi.fn(() => {
            calls.push('dismissAll');
          }),
        }
      : {}),
  };
  return { router, calls };
}

afterEach(() => {
  hardwareListeners.length = 0;
  vi.clearAllMocks();
});

describe('mobile back-navigation helper (docs/10 §5, D-109, D-114)', () => {
  it('goes back in history when router.canGoBack() is true', () => {
    const { router, calls } = makeRouter({ canGoBack: true });
    const outcome = goBackOrFallback(router, '/(staff)/(tabs)/students', {
      role: 'staff',
      selectedBranchSlug: 'pulikkal',
    });
    expect(outcome).toBe('back');
    expect(calls).toEqual(['back']);
  });

  it('replaces to the logical parent fallback when there is no history', () => {
    const { router, calls } = makeRouter({ canGoBack: false });
    const outcome = goBackOrFallback(router, '/(staff)/(tabs)/students', {
      role: 'staff',
      selectedBranchSlug: 'pulikkal',
    });
    expect(outcome).toBe('fallback');
    expect(calls).toEqual(['replace:/(staff)/(tabs)/students']);
  });

  it('enforces explicit role safety for all four roles and never allows login/root/dev', () => {
    for (const role of ['super_admin', 'staff', 'instructor', 'vehicle_incharge'] as const) {
      expect(isMobileRouteAllowedForRole('/', role, 'pulikkal')).toBe(false);
      expect(isMobileRouteAllowedForRole('/login', role, 'pulikkal')).toBe(false);
      expect(isMobileRouteAllowedForRole('/dev-kit', role, 'pulikkal')).toBe(false);
    }

    // Super Admin
    expect(isMobileRouteAllowedForRole('/(admin)/overview', 'super_admin', null)).toBe(true);
    expect(isMobileRouteAllowedForRole('/(staff)/(tabs)/students', 'super_admin', 'pulikkal')).toBe(true);
    expect(isMobileRouteAllowedForRole('/(staff)/(tabs)/students', 'super_admin', null)).toBe(false);
    expect(isMobileRouteAllowedForRole('/(instructor)/(tabs)', 'super_admin', 'pulikkal')).toBe(false);
    expect(isMobileRouteAllowedForRole('/(vehicle)/(tabs)', 'super_admin', 'pulikkal')).toBe(false);

    // Branch Staff
    expect(isMobileRouteAllowedForRole('/(staff)/(tabs)/students', 'staff', 'pulikkal')).toBe(true);
    expect(isMobileRouteAllowedForRole('/(admin)/overview', 'staff', 'pulikkal')).toBe(false);
    expect(isMobileRouteAllowedForRole('/(instructor)/(tabs)', 'staff', 'pulikkal')).toBe(false);
    expect(isMobileRouteAllowedForRole('/(vehicle)/(tabs)', 'staff', 'pulikkal')).toBe(false);

    // Instructor
    expect(isMobileRouteAllowedForRole('/(instructor)/(tabs)', 'instructor', 'pulikkal')).toBe(true);
    expect(isMobileRouteAllowedForRole('/(staff)/(tabs)/students', 'instructor', 'pulikkal')).toBe(false);
    expect(isMobileRouteAllowedForRole('/(vehicle)/(tabs)', 'instructor', 'pulikkal')).toBe(false);

    // Vehicle In-charge (D-109)
    expect(isMobileRouteAllowedForRole('/(vehicle)/(tabs)', 'vehicle_incharge', 'pulikkal')).toBe(true);
    expect(isMobileRouteAllowedForRole('/(staff)/(tabs)/money', 'vehicle_incharge', 'pulikkal')).toBe(false);
    expect(isMobileRouteAllowedForRole('/(instructor)/(tabs)', 'vehicle_incharge', 'pulikkal')).toBe(false);

    // Unknown or signed-out role falls back safely to /login
    expect(resolveSafeMobileFallback('/(staff)/(tabs)/students', { role: 'instructor', selectedBranchSlug: 'pulikkal' }))
      .toBe('/(instructor)/(tabs)');
    expect(resolveSafeMobileFallback('/(staff)/(tabs)/money', { role: 'vehicle_incharge', selectedBranchSlug: 'pulikkal' }))
      .toBe('/(vehicle)/(tabs)');
    expect(resolveSafeMobileFallback('/(staff)/(tabs)/students', { role: 'super_admin', selectedBranchSlug: null }))
      .toBe('/(admin)/overview');
    expect(resolveSafeMobileFallback('/(staff)/(tabs)/students', { role: null, selectedBranchSlug: null }))
      .toBe('/login');
  });

  it('resetToRoute dismisses open stacks before replacing on login, logout and branch switch', () => {
    const withStack = makeRouter({ canGoBack: true, canDismiss: true });
    resetToRoute(withStack.router, '/login');
    expect(withStack.calls).toEqual(['dismissAll', 'replace:/login']);

    const withoutStack = makeRouter({ canGoBack: false, canDismiss: false });
    resetToRoute(withoutStack.router, '/(staff)/(tabs)');
    expect(withoutStack.calls).toEqual(['replace:/(staff)/(tabs)']);
  });
});

describe('changed mobile screens back-navigation wiring (D-114)', () => {
  const CHILD_SCREENS: ReadonlyArray<{
    screenId: string;
    relPath: string;
    role: 'staff' | 'instructor';
    fallback: string;
    usesGoBack?: boolean;
  }> = [
    { screenId: 'MOB-STUDENT', relPath: 'app/(staff)/students/[id]/index.tsx', role: 'staff', fallback: '/(staff)/(tabs)/students', usesGoBack: true },
    { screenId: 'MOB-PAYMENT-FORM', relPath: 'app/(staff)/students/[id]/pay.tsx', role: 'staff', fallback: '/(staff)/students/1', usesGoBack: true },
    { screenId: 'MOB-RECEIPT', relPath: 'app/(staff)/payments/[id].tsx', role: 'staff', fallback: '/(staff)/(tabs)/payments', usesGoBack: true },
    { screenId: 'MOB-TXN-FORM', relPath: 'app/(staff)/money/new.tsx', role: 'staff', fallback: '/(staff)/(tabs)/money', usesGoBack: true },
    { screenId: 'MOB-GROUPS (list)', relPath: 'app/(staff)/groups/index.tsx', role: 'staff', fallback: '/(staff)/(tabs)/more' },
    { screenId: 'MOB-GROUPS (detail)', relPath: 'app/(staff)/groups/[id].tsx', role: 'staff', fallback: '/(staff)/groups', usesGoBack: true },
    { screenId: 'MOB-SAFETY (list)', relPath: 'app/(staff)/safety/index.tsx', role: 'staff', fallback: '/(staff)/(tabs)/more' },
    { screenId: 'MOB-SAFETY (detail)', relPath: 'app/(staff)/safety/[id].tsx', role: 'staff', fallback: '/(staff)/safety', usesGoBack: true },
    { screenId: 'MOB-STAFF (list)', relPath: 'app/(staff)/staff/index.tsx', role: 'staff', fallback: '/(staff)/(tabs)/more' },
    { screenId: 'MOB-STAFF (detail)', relPath: 'app/(staff)/staff/[id].tsx', role: 'staff', fallback: '/(staff)/staff', usesGoBack: true },
    { screenId: 'MOB-WA-STATUS', relPath: 'app/(staff)/whatsapp.tsx', role: 'staff', fallback: '/(staff)/(tabs)/more', usesGoBack: true },
    { screenId: 'MOB-PAST-STUDENTS', relPath: 'app/(staff)/past-students.tsx', role: 'staff', fallback: '/(staff)/(tabs)/more' },
    { screenId: 'MOB-JOBS', relPath: 'app/(staff)/paperwork/index.tsx', role: 'staff', fallback: '/(staff)/(tabs)/more' },
    { screenId: 'MOB-JOB', relPath: 'src/screens/JobScreen.tsx', role: 'staff', fallback: '/(staff)/paperwork', usesGoBack: true },
    { screenId: 'MOB-STUDENT-FORM', relPath: 'src/screens/StudentFormScreen.tsx', role: 'staff', fallback: '/(staff)/(tabs)/students', usesGoBack: true },
    { screenId: 'MOB-CLASS-TAP', relPath: 'src/screens/ClassTapScreen.tsx', role: 'instructor', fallback: '/(instructor)/(tabs)', usesGoBack: true },
    { screenId: 'MOB-ENROL', relPath: 'src/screens/EnrolScreen.tsx', role: 'instructor', fallback: '/(instructor)/(tabs)', usesGoBack: true },
  ];

  for (const item of CHILD_SCREENS) {
    it(`${item.screenId}: uses shared back helper with role-safe fallback and no ad hoc router.back()`, () => {
      const source = fs.readFileSync(path.join(mobileRoot, item.relPath), 'utf8');
      expect(source).not.toMatch(/router\.back\(/);
      expect(source).toMatch(/useBackFallback\(/);
      if (item.usesGoBack) {
        expect(source).toMatch(/useGoBack\(/);
      }

      // Verify both history and no-history outcomes with this screen's logical parent fallback.
      expect(isMobileRouteAllowedForRole(item.fallback, item.role, 'pulikkal')).toBe(true);
      const withHistory = makeRouter({ canGoBack: true });
      expect(
        goBackOrFallback(withHistory.router, item.fallback, { role: item.role, selectedBranchSlug: 'pulikkal' }),
      ).toBe('back');
      expect(withHistory.calls).toEqual(['back']);

      const noHistory = makeRouter({ canGoBack: false });
      expect(
        goBackOrFallback(noHistory.router, item.fallback, { role: item.role, selectedBranchSlug: 'pulikkal' }),
      ).toBe('fallback');
      expect(noHistory.calls).toEqual([`replace:${item.fallback}`]);
    });
  }

  it('all three tab navigators set backBehavior="history" so Back returns to the previous tab', () => {
    for (const rel of [
      'app/(staff)/(tabs)/_layout.tsx',
      'app/(instructor)/(tabs)/_layout.tsx',
      'app/(vehicle)/(tabs)/_layout.tsx',
    ]) {
      const source = fs.readFileSync(path.join(mobileRoot, rel), 'utf8');
      expect(source).toContain('backBehavior="history"');
    }
  });

  it('auth and branch transitions use resetToRoute and root layout clears QueryClient on sign-out', () => {
    for (const rel of [
      'app/login.tsx',
      'app/(admin)/overview.tsx',
      'src/screens/MoreScreen.tsx',
      'src/ui/HeaderMeta.tsx',
    ]) {
      const source = fs.readFileSync(path.join(mobileRoot, rel), 'utf8');
      expect(source).toContain('resetToRoute(');
      expect(source).not.toMatch(/router\.replace\(/);
    }

    const rootLayout = fs.readFileSync(path.join(mobileRoot, 'app/_layout.tsx'), 'utf8');
    expect(rootLayout).toContain("session.status === 'signed_out'");
    expect(rootLayout).toContain('queryClient.clear()');
  });
});
