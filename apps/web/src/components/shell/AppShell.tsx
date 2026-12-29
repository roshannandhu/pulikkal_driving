import { SA_ST, SA_ST_IN, type BranchRef, type User } from '@pulikkal/shared';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Outlet, useLocation, useNavigate, useSearchParams } from 'react-router';
import { PageTransition } from '../motion/PageTransition';
import { ForcedPasswordDialog } from '../../features/auth/components/forced-password.dialog';
import { useAlerts } from '../../features/dashboard/api';
import { RouteErrorBoundary } from '../../features/errors/components/RouteErrorBoundary';
import { isAndroidApp } from '../../lib/android';
import { OverlayBackBlocker, useTrackNavigation } from '../../lib/back-navigation';
import { homeForUser } from '../../lib/branch-url';
import { type IdempotencyKeys } from '../../lib/idempotency';
import { BottomNav } from './BottomNav';
import { OfflineBanner } from './OfflineBanner';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';

const LazyAndroidPushPrompt = lazy(() =>
  import('./AndroidPushPrompt').then((m) => ({ default: m.AndroidPushPrompt })),
);

const LazyCommandMenu = lazy(() =>
  import('./CommandMenu').then((m) => ({ default: m.CommandMenu })),
);

const LazyAlertsDrawer = lazy(() =>
  import('./AlertsDrawer').then((m) => ({ default: m.AlertsDrawer })),
);

const LazyPaymentFormDialog = lazy(() =>
  import('../../features/payments/components/payment-form.dialog').then((m) => ({
    default: m.PaymentFormDialog,
  })),
);

export interface AppShellProps {
  area: 'admin' | 'branch';
  user: User;
  slug?: string;
  branches: BranchRef[];
}

/**
 * SCR-SHELL (docs/09 §5): wraps every signed-in route.
 */
export function AppShell({ area, user, slug, branches }: AppShellProps) {
  const payKeys = useRef<IdempotencyKeys>(new Map());
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const homePath = homeForUser(user);
  useTrackNavigation(user);

  // Each control names the roles it serves (D-109); a Vehicle In-charge gets none of the three.
  const inBranch = area === 'branch' && Boolean(slug);
  const canSeeAlerts = inBranch && SA_ST.includes(user.role);
  const canSearch = inBranch && SA_ST_IN.includes(user.role);
  const alertsQuery = useAlerts(slug ?? '', canSeeAlerts);
  const alertsBadgeCount = (alertsQuery.data?.items ?? []).filter(
    (a) => a.level === 'warning' || a.level === 'danger',
  ).length;

  const payParam = searchParams.get('pay');
  const canRecordPayment = inBranch && SA_ST.includes(user.role);
  const isPayOpen = canRecordPayment && payParam !== null;
  const fixedPayStudentId =
    payParam && payParam !== '1' && /^[1-9]\d*$/.test(payParam) ? Number(payParam) : null;

  function closePayDialog() {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('pay');
        return next;
      },
      { replace: true },
    );
  }

  useEffect(() => {
    if (!canSearch) return;
    function onKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [canSearch]);

  return (
    <div className="min-h-screen bg-bg">
      <OverlayBackBlocker />
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-(--z-toast) focus:rounded-sm focus:bg-black focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to content
      </a>

      <Sidebar
        area={area}
        user={user}
        slug={slug}
        branches={branches}
        mobileOpen={mobileMenuOpen}
        onMobileOpenChange={setMobileMenuOpen}
      />

      <div className="flex min-h-screen min-w-0 flex-col lg:pl-[var(--sidebar-w)]">
        <TopBar
          area={area}
          user={user}
          slug={slug}
          branches={branches}
          onOpenMenu={() => setMobileMenuOpen(true)}
          onOpenCommandMenu={canSearch ? () => setCommandOpen(true) : undefined}
          alertsCount={alertsBadgeCount}
          onOpenAlerts={canSeeAlerts ? () => setAlertsOpen(true) : undefined}
        />

        <OfflineBanner />

        <main
          id="main-content"
          className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-5 pb-[calc(var(--bottomnav-h)+env(safe-area-inset-bottom)+24px)] md:px-6 md:py-6 md:pb-8 lg:px-7 lg:py-7"
        >
          <RouteErrorBoundary
            homePath={homePath}
            resetKey={location.pathname}
            onGoHome={() => navigate(homePath, { replace: true })}
          >
            <PageTransition key={location.pathname}>
              <Outlet />
            </PageTransition>
          </RouteErrorBoundary>
        </main>
      </div>

      <BottomNav
        area={area}
        role={user.role}
        slug={slug}
        onOpenMore={() => setMobileMenuOpen(true)}
      />

      {canSearch && slug && commandOpen && (
        <Suspense fallback={null}>
          <LazyCommandMenu
            open={commandOpen}
            onOpenChange={setCommandOpen}
            slug={slug}
            role={user.role}
          />
        </Suspense>
      )}

      {canSeeAlerts && slug && alertsOpen && (
        <Suspense fallback={null}>
          <LazyAlertsDrawer
            slug={slug}
            open={alertsOpen}
            onOpenChange={setAlertsOpen}
          />
        </Suspense>
      )}

      {isPayOpen && slug && (
        <Suspense fallback={null}>
          <LazyPaymentFormDialog
            open={isPayOpen}
            onOpenChange={(open) => {
              if (!open) closePayDialog();
            }}
            slug={slug}
            fixedStudentId={fixedPayStudentId}
            keys={payKeys.current}
          />
        </Suspense>
      )}

      {/* D-121: every role chooses their own password after the office set one. */}
      <ForcedPasswordDialog />

      {/* D-119, D-127: Android push session sync and one-time alerts prompt (lazy; never loaded on web/desktop). */}
      {isAndroidApp() && (
        <Suspense fallback={null}>
          <LazyAndroidPushPrompt />
        </Suspense>
      )}
    </div>
  );
}
