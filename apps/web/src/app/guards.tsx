import { ApiError, type Role } from '@pulikkal/shared';
import { useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useEffect, useRef } from 'react';
import { Navigate, useLocation, useParams } from 'react-router';
import { AppShell } from '../components/shell/AppShell';
import { EmptyState } from '../components/ui/EmptyState';
import { ProgressRing } from '../components/ui/ProgressRing';
import { useMe } from '../features/auth/api';
import { NotFoundPage } from '../features/errors/pages/not-found.page';
import { homeForUser, loginPathForPathname } from '../lib/branch-url';
import { getLastLoginPath } from '../lib/storage';
import { AlertTriangle } from 'lucide-react';

/**
 * App-start loader (docs/07 §9): 112 px logo on black, the same picture as the intro of index.html.
 * The spinner ring is drawn only when the wait passes 3 seconds (D-135; `boot-late` is in index.html).
 */
export function AppStartLoader() {
  return (
    <div
      className="flex min-h-screen flex-col items-center justify-center bg-black"
      data-testid="app-start-loader"
    >
      <div className="relative flex h-40 w-40 items-center justify-center">
        <div className="boot-late">
          <ProgressRing variant="spinner" size="lg" onDark label="Checking session" />
        </div>
        <div className="absolute h-28 w-28 overflow-hidden rounded-full">
          <img
            src="/brand/logo-256.webp"
            alt="Pulikkal Motor Driving School"
            width={112}
            height={112}
            className="h-full w-full object-cover"
          />
        </div>
      </div>
    </div>
  );
}

/**
 * Root / redirect (docs/09 §3).
 */
export function RootRedirect() {
  const meQuery = useMe();

  if (meQuery.isPending) {
    return <AppStartLoader />;
  }

  if (meQuery.isSuccess && meQuery.data?.user) {
    return <Navigate to={homeForUser(meQuery.data.user)} replace />;
  }

  return <Navigate to={getLastLoginPath()} replace />;
}

/**
 * Guard 1: RequireSession (docs/09 §3).
 * No session → login page of the current area with ?next=<current path>.
 */
export function RequireSession({ children }: { children: ReactNode }) {
  const meQuery = useMe();
  const location = useLocation();

  if (meQuery.isPending) {
    return <AppStartLoader />;
  }

  if (meQuery.isError) {
    const isUnauth =
      meQuery.error instanceof ApiError && meQuery.error.code === 'UNAUTHENTICATED';
    if (isUnauth) {
      const loginPath = loginPathForPathname(location.pathname);
      const next = encodeURIComponent(`${location.pathname}${location.search}`);
      return <Navigate to={`${loginPath}?next=${next}`} replace />;
    }

    return (
      <main className="flex min-h-screen items-center justify-center bg-bg px-4">
        <div className="w-full max-w-md rounded-md border border-border bg-surface shadow-xs">
          <EmptyState
            icon={<AlertTriangle />}
            message="Could not check your session. Check your internet connection and try again."
            primaryAction={{
              label: 'Try again',
              onClick: () => void meQuery.refetch(),
            }}
          />
        </div>
      </main>
    );
  }

  return <>{children}</>;
}

/**
 * Guard 2: BranchGate (docs/09 §3).
 * - ST / IN whose branch is not :slug → /b/<own slug>
 * - SA whose slug is not in ['me'].branches → SCR-NOT-FOUND
 * - A Vehicle In-charge on any route but /b/:slug itself → /b/<own slug> (D-109).
 * - Clears query cache when URL slug switches between branches.
 */
export function BranchGate({ children }: { children: ReactNode }) {
  const { slug } = useParams();
  const meQuery = useMe();
  const queryClient = useQueryClient();
  const { pathname } = useLocation();
  const prevSlugRef = useRef<string | undefined>(slug);

  useEffect(() => {
    if (prevSlugRef.current && slug && prevSlugRef.current !== slug) {
      queryClient.clear();
    }
    prevSlugRef.current = slug;
  }, [slug, queryClient]);

  const data = meQuery.data;
  if (!data || !slug) {
    return <AppStartLoader />;
  }

  const { user, branches } = data;

  if (user.role !== 'super_admin' && user.branch_slug !== slug) {
    return <Navigate to={homeForUser(user)} replace />;
  }

  if (user.role === 'super_admin' && !branches.some((b) => b.slug === slug)) {
    return <NotFoundPage standalone />;
  }

  // The vehicle log at /b/:slug is the only signed-in route of a Vehicle In-charge (D-109).
  if (user.role === 'vehicle_incharge' && pathname.replace(/\/+$/, '') !== `/b/${slug}`) {
    return <Navigate to={homeForUser(user)} replace />;
  }

  return <>{children}</>;
}

/**
 * Guard 3: RequireRole (docs/09 §3).
 */
export function RequireRole({
  allowed,
  redirectTo,
  children,
}: {
  allowed: readonly Role[];
  redirectTo?: (args: { role: Role; branchSlug: string | null; urlSlug?: string }) => string;
  children: ReactNode;
}) {
  const meQuery = useMe();
  const { slug } = useParams();
  const user = meQuery.data?.user;

  if (!user) {
    return <AppStartLoader />;
  }

  if (!allowed.includes(user.role)) {
    const target = redirectTo
      ? redirectTo({ role: user.role, branchSlug: user.branch_slug, urlSlug: slug })
      : homeForUser(user);
    return <Navigate to={target} replace />;
  }

  return <>{children}</>;
}

/**
 * Connected shell wrapper for /admin/* routes (SA only).
 */
export function AdminShellLayout() {
  const meQuery = useMe();
  const data = meQuery.data;
  if (!data) return <AppStartLoader />;

  return (
    <RequireRole allowed={['super_admin']}>
      <AppShell area="admin" user={data.user} branches={data.branches} />
    </RequireRole>
  );
}

/**
 * Connected shell wrapper for /b/:slug/* routes.
 */
export function BranchShellLayout() {
  const { slug } = useParams();
  const meQuery = useMe();
  const data = meQuery.data;
  if (!data) return <AppStartLoader />;

  return (
    <BranchGate>
      <AppShell area="branch" user={data.user} slug={slug} branches={data.branches} />
    </BranchGate>
  );
}

/**
 * Fallback route wrapper: inside shell when signed in, standalone otherwise.
 */
export function NotFoundRoute() {
  const meQuery = useMe();
  if (meQuery.isPending) {
    return <AppStartLoader />;
  }
  return <NotFoundPage standalone={!meQuery.isSuccess} />;
}
