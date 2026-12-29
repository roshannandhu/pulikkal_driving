import { type QueryClient } from '@tanstack/react-query';
import { type Role } from '@pulikkal/shared';
import { createBrowserRouter, Navigate, type RouteObject } from 'react-router';
import {
  AdminShellLayout,
  BranchShellLayout,
  NotFoundRoute,
  RequireRole,
  RequireSession,
  RootRedirect,
} from './guards';
import { NotFoundPage } from '../features/errors/pages/not-found.page';
import { clearAndroidToken, isAndroidApp } from '../lib/android';
import { appStatus } from '../lib/app-status';
import { resetNavigationHistory } from '../lib/back-navigation';
import { loginPathForPathname } from '../lib/branch-url';

const SA: readonly Role[] = ['super_admin'];
const SA_ST: readonly Role[] = ['super_admin', 'staff'];
const IN_ONLY: readonly Role[] = ['instructor'];

interface RedirectArgs {
  role: Role;
  branchSlug: string | null;
  urlSlug?: string;
}

/**
 * Where a role that a route does not allow is sent (docs/09 section 3). Every role is named (D-109):
 * none is taken for staff because it is "not an instructor". A Vehicle In-charge always goes home,
 * and never reaches these anyway: BranchGate sends that role home from every route but /b/:slug.
 */
function redirectByRole(
  args: RedirectArgs,
  officePath: (base: string) => string,
): string {
  switch (args.role) {
    case 'super_admin':
    case 'staff':
      return officePath(`/b/${args.urlSlug ?? args.branchSlug ?? ''}`);
    case 'instructor':
      return `/b/${args.branchSlug ?? args.urlSlug ?? ''}/my-students`;
    case 'vehicle_incharge':
      return `/b/${args.branchSlug ?? args.urlSlug ?? ''}`;
  }
}

const redirectToInstructorOrOwnBranch = (args: RedirectArgs) => redirectByRole(args, (base) => base);
const redirectSaStToStudents = (args: RedirectArgs) =>
  redirectByRole(args, (base) => `${base}/students`);
const redirectWaSettings = (args: RedirectArgs) =>
  redirectByRole(args, (base) => `${base}/whatsapp`);
const redirectAudit = redirectToInstructorOrOwnBranch;

const isDevOrMock = import.meta.env.DEV || import.meta.env.VITE_API_MODE === 'mock';

const devRoutes: RouteObject[] = isDevOrMock
  ? [
      {
        path: '/dev',
        element: <Navigate to="/dev/mock" replace />,
      },
      {
        path: '/dev/mock',
        lazy: async () => {
          const { MockControlsPage } = await import('../dev/mock-controls.page');
          return { Component: MockControlsPage };
        },
      },
      {
        path: '/dev/motion',
        lazy: async () => {
          const { MotionGalleryPage } = await import('../components/motion/gallery.page');
          return { Component: MotionGalleryPage };
        },
      },
      {
        path: '/dev/components',
        lazy: async () => {
          const { ComponentsGalleryPage } = await import('../components/ui/gallery.page');
          return { Component: ComponentsGalleryPage };
        },
      },
    ]
  : [];

export function buildRoutes(): RouteObject[] {
  return [
    {
      path: '/',
      element: <RootRedirect />,
    },
    {
      path: '/admin/login',
      lazy: async () => {
        const { LoginPage } = await import('../features/auth/pages/login.page');
        return { Component: () => <LoginPage variant="admin" /> };
      },
    },
    {
      path: '/app/login',
      lazy: async () => {
        const { LoginPage } = await import('../features/auth/pages/login.page');
        return { Component: () => <LoginPage variant="app" /> };
      },
    },
    {
      path: '/b/:slug/login',
      lazy: async () => {
        const { LoginPage } = await import('../features/auth/pages/login.page');
        return { Component: () => <LoginPage variant="branch" /> };
      },
    },
    {
      path: '/desktop-login',
      lazy: async () => {
        const { LoginPage } = await import('../features/auth/pages/login.page');
        return { Component: () => <LoginPage variant="desktop" /> };
      },
    },
    // D-115: public password pages, outside the signed-in shell like the login pages.
    {
      path: '/forgot-password',
      lazy: async () => {
        const { ForgotPasswordPage } = await import('../features/auth/pages/forgot-password.page');
        return { Component: ForgotPasswordPage };
      },
    },
    {
      path: '/reset-password',
      lazy: async () => {
        const { ResetPasswordPage } = await import('../features/auth/pages/reset-password.page');
        return { Component: ResetPasswordPage };
      },
    },
    {
      path: '/admin',
      element: (
        <RequireSession>
          <AdminShellLayout />
        </RequireSession>
      ),
      children: [
        {
          index: true,
          lazy: async () => {
            const { AdminOverviewPage } = await import(
              '../features/admin/pages/admin-overview.page'
            );
            return { Component: AdminOverviewPage };
          },
        },
        {
          path: 'branches',
          lazy: async () => {
            const { AdminBranchesPage } = await import(
              '../features/admin/pages/admin-branches.page'
            );
            return { Component: AdminBranchesPage };
          },
        },
        {
          path: 'users',
          lazy: async () => {
            const { AdminUsersPage } = await import(
              '../features/admin/pages/admin-users.page'
            );
            return { Component: AdminUsersPage };
          },
        },
        {
          path: 'whatsapp',
          lazy: async () => {
            const { AdminWaPage } = await import('../features/admin/pages/admin-wa.page');
            return { Component: AdminWaPage };
          },
        },
        {
          path: 'audit',
          lazy: async () => {
            const { AdminAuditPage } = await import(
              '../features/admin/pages/admin-audit.page'
            );
            return { Component: AdminAuditPage };
          },
        },
        { path: '*', element: <NotFoundPage /> },
      ],
    },
    {
      path: '/b/:slug',
      element: (
        <RequireSession>
          <BranchShellLayout />
        </RequireSession>
      ),
      children: [
        {
          index: true,
          lazy: async () => {
            const { BranchHomePage } = await import('../features/dashboard/pages/branch-home.page');
            return { Component: BranchHomePage };
          },
        },
        {
          path: 'my-students',
          lazy: async () => {
            const { MyStudentsPage } = await import('../features/classes/pages/my-students.page');
            return {
              Component: () => (
                <RequireRole allowed={IN_ONLY} redirectTo={redirectSaStToStudents}>
                  <MyStudentsPage />
                </RequireRole>
              ),
            };
          },
        },
        {
          path: 'students',
          lazy: async () => {
            const { StudentsPage } = await import('../features/students/pages/students.page');
            return {
              Component: () => (
                <RequireRole allowed={SA_ST} redirectTo={redirectToInstructorOrOwnBranch}>
                  <StudentsPage />
                </RequireRole>
              ),
            };
          },
        },
        {
          path: 'past-students',
          lazy: async () => {
            const { PastStudentsPage } =
              await import('../features/students/pages/past-students.page');
            return {
              Component: () => (
                <RequireRole allowed={SA_ST} redirectTo={redirectToInstructorOrOwnBranch}>
                  <PastStudentsPage />
                </RequireRole>
              ),
            };
          },
        },
        {
          path: 'students/import',
          lazy: async () => {
            const { BulkImportPage } = await import('../features/students/pages/bulk-import.page');
            return {
              Component: () => (
                <RequireRole allowed={SA_ST} redirectTo={redirectToInstructorOrOwnBranch}>
                  <BulkImportPage />
                </RequireRole>
              ),
            };
          },
        },
        {
          path: 'students/:id',
          lazy: async () => {
            const { StudentProfilePage } = await import(
              '../features/students/pages/student-profile.page'
            );
            return {
              Component: () => (
                <RequireRole allowed={SA_ST} redirectTo={redirectToInstructorOrOwnBranch}>
                  <StudentProfilePage />
                </RequireRole>
              ),
            };
          },
        },
        {
          path: 'payments',
          lazy: async () => {
            const { PaymentsPage } = await import('../features/payments/pages/payments.page');
            return {
              Component: () => (
                <RequireRole allowed={SA_ST} redirectTo={redirectToInstructorOrOwnBranch}>
                  <PaymentsPage />
                </RequireRole>
              ),
            };
          },
        },
        {
          path: 'payments/:id/receipt',
          lazy: async () => {
            const { ReceiptPage } = await import('../features/payments/pages/receipt.page');
            return {
              Component: () => (
                <RequireRole allowed={SA_ST} redirectTo={redirectToInstructorOrOwnBranch}>
                  <ReceiptPage />
                </RequireRole>
              ),
            };
          },
        },
        {
          path: 'dues',
          lazy: async () => {
            const { DuesPage } = await import('../features/payments/pages/dues.page');
            return {
              Component: () => (
                <RequireRole allowed={SA_ST} redirectTo={redirectToInstructorOrOwnBranch}>
                  <DuesPage />
                </RequireRole>
              ),
            };
          },
        },
        {
          path: 'groups',
          lazy: async () => {
            const { GroupsPage } = await import('../features/groups/pages/groups.page');
            return {
              Component: () => (
                <RequireRole allowed={SA_ST} redirectTo={redirectToInstructorOrOwnBranch}>
                  <GroupsPage />
                </RequireRole>
              ),
            };
          },
        },
        {
          path: 'groups/:id',
          lazy: async () => {
            const { GroupDetailPage } = await import('../features/groups/pages/group-detail.page');
            return {
              Component: () => (
                <RequireRole allowed={SA_ST} redirectTo={redirectToInstructorOrOwnBranch}>
                  <GroupDetailPage />
                </RequireRole>
              ),
            };
          },
        },
        {
          path: 'safety-classes',
          lazy: async () => {
            const { SafetyPage } = await import('../features/safety/pages/safety.page');
            return {
              Component: () => (
                <RequireRole allowed={SA_ST} redirectTo={redirectToInstructorOrOwnBranch}>
                  <SafetyPage />
                </RequireRole>
              ),
            };
          },
        },
        {
          path: 'safety-classes/:id',
          lazy: async () => {
            const { SafetyDetailPage } = await import('../features/safety/pages/safety-detail.page');
            return {
              Component: () => (
                <RequireRole allowed={SA_ST} redirectTo={redirectToInstructorOrOwnBranch}>
                  <SafetyDetailPage />
                </RequireRole>
              ),
            };
          },
        },
        {
          path: 'money',
          lazy: async () => {
            const { MoneyPage } = await import('../features/money/pages/money.page');
            return {
              Component: () => (
                <RequireRole allowed={SA_ST} redirectTo={redirectToInstructorOrOwnBranch}>
                  <MoneyPage />
                </RequireRole>
              ),
            };
          },
        },
        {
          path: 'paperwork',
          lazy: async () => {
            const { JobsPage } = await import('../features/jobs/pages/jobs.page');
            return {
              Component: () => (
                <RequireRole allowed={SA_ST} redirectTo={redirectToInstructorOrOwnBranch}>
                  <JobsPage />
                </RequireRole>
              ),
            };
          },
        },
        {
          path: 'staff',
          lazy: async () => {
            const { StaffPage } = await import('../features/staff/pages/staff.page');
            return {
              Component: () => (
                <RequireRole allowed={SA_ST} redirectTo={redirectToInstructorOrOwnBranch}>
                  <StaffPage />
                </RequireRole>
              ),
            };
          },
        },
        {
          path: 'staff/:id',
          lazy: async () => {
            const { StaffDetailPage } = await import('../features/staff/pages/staff-detail.page');
            return {
              Component: () => (
                <RequireRole allowed={SA_ST} redirectTo={redirectToInstructorOrOwnBranch}>
                  <StaffDetailPage />
                </RequireRole>
              ),
            };
          },
        },
        {
          path: 'whatsapp',
          lazy: async () => {
            const { WaLogPage } = await import('../features/whatsapp/pages/wa-log.page');
            return {
              Component: () => (
                <RequireRole allowed={SA_ST} redirectTo={redirectToInstructorOrOwnBranch}>
                  <WaLogPage />
                </RequireRole>
              ),
            };
          },
        },
        {
          path: 'whatsapp/templates',
          lazy: async () => {
            const { WaTemplatesPage } = await import(
              '../features/whatsapp/pages/wa-templates.page'
            );
            return {
              Component: () => (
                <RequireRole allowed={SA_ST} redirectTo={redirectToInstructorOrOwnBranch}>
                  <WaTemplatesPage />
                </RequireRole>
              ),
            };
          },
        },
        {
          path: 'whatsapp/settings',
          lazy: async () => {
            const { WaSettingsPage } = await import('../features/whatsapp/pages/wa-settings.page');
            return {
              Component: () => (
                <RequireRole allowed={SA} redirectTo={redirectWaSettings}>
                  <WaSettingsPage />
                </RequireRole>
              ),
            };
          },
        },
        {
          path: 'reports',
          lazy: async () => {
            const { ReportsPage } = await import('../features/reports/pages/reports.page');
            return {
              Component: () => (
                <RequireRole allowed={SA_ST} redirectTo={redirectToInstructorOrOwnBranch}>
                  <ReportsPage />
                </RequireRole>
              ),
            };
          },
        },
        {
          path: 'reports/:kind',
          lazy: async () => {
            const { ReportKindPage } = await import('../features/reports/pages/report-kind.page');
            return {
              Component: () => (
                <RequireRole allowed={SA_ST} redirectTo={redirectToInstructorOrOwnBranch}>
                  <ReportKindPage />
                </RequireRole>
              ),
            };
          },
        },
        {
          path: 'settings',
          lazy: async () => {
            const { SettingsPage } = await import('../features/settings/pages/settings.page');
            return {
              Component: () => (
                <RequireRole allowed={SA_ST} redirectTo={redirectToInstructorOrOwnBranch}>
                  <SettingsPage />
                </RequireRole>
              ),
            };
          },
        },
        {
          path: 'audit',
          lazy: async () => {
            const { AuditPage } = await import('../features/audit/pages/audit.page');
            return {
              Component: () => (
                <RequireRole allowed={SA} redirectTo={redirectAudit}>
                  <AuditPage />
                </RequireRole>
              ),
            };
          },
        },
        { path: '*', element: <NotFoundPage /> },
      ],
    },
    ...devRoutes,
    {
      path: '*',
      element: <NotFoundRoute />,
    },
  ];
}

export const router = createBrowserRouter(buildRoutes());

/**
 * Connects mid-session 401 UNAUTHENTICATED responses to cache clearing and
 * redirect to the right login page with ?next=<current path> (docs/09 §2.3).
 */
export function registerUnauthenticatedRedirect(queryClient: QueryClient): () => void {
  const handler = () => {
    const loc = router.state.location;
    const pathname = loc.pathname;
    if (
      pathname === '/admin/login' ||
      pathname === '/app/login' ||
      pathname === '/desktop-login' ||
      /^\/b\/[^/]+\/login\/?$/.test(pathname)
    ) {
      return;
    }
    if (isAndroidApp()) {
      void clearAndroidToken();
    }
    queryClient.clear();
    resetNavigationHistory();
    const loginPath = loginPathForPathname(pathname);
    const next = encodeURIComponent(`${pathname}${loc.search}`);
    void router.navigate(`${loginPath}?next=${next}`, { replace: true });
  };
  appStatus.setUnauthenticatedHandler(handler);
  return () => appStatus.setUnauthenticatedHandler(null);
}
