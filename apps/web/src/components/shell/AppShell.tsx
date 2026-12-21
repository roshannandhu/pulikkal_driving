import type { BranchRef, User } from '@pulikkal/shared';
import { lazy, Suspense, useEffect, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router';
import { PageTransition } from '../motion/PageTransition';
import { RouteErrorBoundary } from '../../features/errors/components/RouteErrorBoundary';
import { homeForUser } from '../../lib/branch-url';
import { BottomNav } from './BottomNav';
import { OfflineBanner } from './OfflineBanner';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';

const LazyCommandMenu = lazy(() =>
  import('./CommandMenu').then((m) => ({ default: m.CommandMenu })),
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
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const homePath = homeForUser(user);

  useEffect(() => {
    if (area !== 'branch') return;
    function onKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [area]);

  return (
    <div className="min-h-screen bg-bg">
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
          onOpenCommandMenu={area === 'branch' ? () => setCommandOpen(true) : undefined}
        />

        <OfflineBanner />

        <main
          id="main-content"
          className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-5 pb-[calc(var(--bottomnav-h)+env(safe-area-inset-bottom)+24px)] md:px-6 md:py-6 md:pb-8 lg:px-7 lg:py-7"
        >
          <RouteErrorBoundary
            homePath={homePath}
            resetKey={location.pathname}
            onGoHome={() => navigate(homePath)}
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

      {area === 'branch' && slug && commandOpen && (
        <Suspense fallback={null}>
          <LazyCommandMenu
            open={commandOpen}
            onOpenChange={setCommandOpen}
            slug={slug}
            role={user.role}
          />
        </Suspense>
      )}
    </div>
  );
}
