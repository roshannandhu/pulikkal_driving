import { controls, installMockApi } from '@pulikkal/mock-api';
import { ApiError } from '@pulikkal/shared';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppProviders, createAppQueryClient } from '../../app/providers';
import { buildRoutes } from '../../app/router';
import { appStatus } from '../../lib/app-status';
import {
  getBranchShortName,
  getBranchSlugFromPathname,
  isPathInsideHome,
} from '../../lib/branch-url';
import { withIdempotencyRetry } from '../../lib/idempotency';
import { LOGIN_ERROR_TEXT } from '../../features/auth/labels';
import { OfflineBanner } from './OfflineBanner';
import { getBottomNavItems, getSidebarSections, isNavItemActive } from './nav-config';

let currentMockEmail: string | null = null;

function renderAt(path: string, initialUserEmail: string | null = null) {
  currentMockEmail = initialUserEmail;
  installMockApi({
    remember: {
      get: () => currentMockEmail,
      set: (email) => {
        currentMockEmail = email;
      },
    },
  });
  const queryClient = createAppQueryClient();
  const router = createMemoryRouter(buildRoutes(), { initialEntries: [path] });

  const utils = render(
    <AppProviders queryClient={queryClient}>
      <RouterProvider router={router} />
    </AppProviders>,
  );

  return { ...utils, router, queryClient };
}

describe('branch-url helpers', () => {
  it('extracts X-Branch slug ONLY from /b/:slug and excludes login pages', () => {
    expect(getBranchSlugFromPathname('/b/pulikkal')).toBe('pulikkal');
    expect(getBranchSlugFromPathname('/b/branch2/students')).toBe('branch2');
    expect(getBranchSlugFromPathname('/b/pulikkal/login')).toBeNull();
    expect(getBranchSlugFromPathname('/admin')).toBeNull();
    expect(getBranchSlugFromPathname('/admin/users?branch=pulikkal')).toBeNull();
  });

  it('validates safe ?next= paths inside the returned home', () => {
    expect(isPathInsideHome('/b/pulikkal/students', '/b/pulikkal')).toBe(true);
    expect(isPathInsideHome('/b/pulikkal?tab=1', '/b/pulikkal')).toBe(true);
    expect(isPathInsideHome('/b/branch2/students', '/b/pulikkal')).toBe(false);
    expect(isPathInsideHome('//evil.com/b/pulikkal', '/b/pulikkal')).toBe(false);
    expect(isPathInsideHome('https://evil.com', '/b/pulikkal')).toBe(false);
  });

  it('formats short branch names cleanly', () => {
    expect(getBranchShortName({ slug: 'pulikkal', name: 'Pulikkal Motor Driving School' })).toBe(
      'Pulikkal',
    );
    expect(
      getBranchShortName({
        slug: 'branch2',
        name: 'Pulikkal Motor Driving School, Branch 2',
      }),
    ).toBe('Branch 2');
  });
});

describe('nav-config role visibility', () => {
  it('gives instructor ONLY Home and My students (no money, WA, reports, or settings)', () => {
    const sections = getSidebarSections({
      area: 'branch',
      role: 'instructor',
      slug: 'pulikkal',
    });
    const labels = sections.flatMap((s) => s.items.map((i) => i.label));
    expect(labels).toEqual(['Home', 'My students']);

    const bottom = getBottomNavItems({
      area: 'branch',
      role: 'instructor',
      slug: 'pulikkal',
    });
    expect(bottom.map((b) => b.label)).toEqual(['Home', 'My students', 'More']);
  });

  it('hides owner-only branch items from staff', () => {
    const staffLabels = getSidebarSections({
      area: 'branch',
      role: 'staff',
      slug: 'pulikkal',
    }).flatMap((s) => s.items.map((i) => i.label));

    expect(staffLabels).toContain('Students');
    expect(staffLabels).toContain('Payments');
    expect(staffLabels).not.toContain('Automation settings');
    expect(staffLabels).not.toContain('Activity log');
    expect(staffLabels).not.toContain('Owner view');

    const ownerLabels = getSidebarSections({
      area: 'branch',
      role: 'super_admin',
      slug: 'pulikkal',
    }).flatMap((s) => s.items.map((i) => i.label));

    expect(ownerLabels).toContain('Automation settings');
    expect(ownerLabels).toContain('Activity log');
    expect(ownerLabels).toContain('Owner view');
  });

  it('highlights the longest matching nested route accurately', () => {
    const all = [
      '/b/pulikkal',
      '/b/pulikkal/students',
      '/b/pulikkal/students/import',
      '/b/pulikkal/whatsapp',
      '/b/pulikkal/whatsapp/templates',
    ];
    expect(isNavItemActive('/b/pulikkal/students/import', '/b/pulikkal/students', all)).toBe(false);
    expect(isNavItemActive('/b/pulikkal/students/import', '/b/pulikkal/students/import', all)).toBe(
      true,
    );
    expect(isNavItemActive('/b/pulikkal/students', '/b/pulikkal', all)).toBe(false);
    expect(isNavItemActive('/b/pulikkal', '/b/pulikkal', all)).toBe(true);
  });
});

describe('idempotency retry helper', () => {
  it('retries IDEMPOTENCY_CONFLICT up to maxRetries and succeeds on subsequent answer', async () => {
    let calls = 0;
    const result = await withIdempotencyRetry(
      async () => {
        calls += 1;
        if (calls < 3) {
          throw new ApiError({
            status: 409,
            code: 'IDEMPOTENCY_CONFLICT',
            message: 'Request still running',
          });
        }
        return 'ok';
      },
      { delayMs: 5, maxRetries: 3 },
    );

    expect(result).toBe('ok');
    expect(calls).toBe(3);
  });

  it('throws after maxRetries IDEMPOTENCY_CONFLICT errors', async () => {
    let calls = 0;
    await expect(
      withIdempotencyRetry(
        async () => {
          calls += 1;
          throw new ApiError({
            status: 409,
            code: 'IDEMPOTENCY_CONFLICT',
            message: 'Request still running',
          });
        },
        { delayMs: 5, maxRetries: 3 },
      ),
    ).rejects.toMatchObject({ code: 'IDEMPOTENCY_CONFLICT' });
    expect(calls).toBe(4);
  });
});

describe('guards, shell, login, offline and SERVICE_LIMIT', () => {
  const originalFetch = globalThis.fetch;
  const OriginalRequest = globalThis.Request;

  beforeEach(() => {
    // Node 24 undici Request rejects jsdom's AbortSignal inside React Router 7 createMemoryRouter.
    globalThis.Request = class PatchedRequest extends OriginalRequest {
      constructor(input: RequestInfo | URL, init?: RequestInit) {
        if (init && 'signal' in init) {
          const { signal: _sig, ...rest } = init;
          super(input, rest);
        } else {
          super(input, init);
        }
      }
    };
    currentMockEmail = null;
    localStorage.clear();
    appStatus.resetForTests(false);
    controls.set({ data: 'demo', speed: 'instant', offline: false, failNext: null });
    installMockApi({
      remember: {
        get: () => currentMockEmail,
        set: (email) => {
          currentMockEmail = email;
        },
      },
    });
  });

  afterEach(() => {
    globalThis.Request = OriginalRequest;
    globalThis.fetch = originalFetch;
    appStatus.resetForTests(false);
    vi.restoreAllMocks();
  });

  it('redirects unauthenticated branch route to branch login with ?next= and shows session notice', async () => {
    const { router } = renderAt('/b/pulikkal/students', null);

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/b/pulikkal/login');
      expect(router.state.location.search).toBe('?next=%2Fb%2Fpulikkal%2Fstudents');
    });

    expect(await screen.findByText('Please sign in again.')).toBeInTheDocument();
  });

  it('redirects unauthenticated admin route to /admin/login with ?next=', async () => {
    const { router } = renderAt('/admin/users', null);

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/admin/login');
      expect(router.state.location.search).toBe('?next=%2Fadmin%2Fusers');
    });
  });

  it('redirects staff.a@test from /b/branch2 back to /b/pulikkal', async () => {
    const { router } = renderAt('/b/branch2', 'staff.a@test');

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/b/pulikkal');
    });
  });

  it('redirects staff.a@test from /b/pulikkal/whatsapp/settings to /b/pulikkal/whatsapp and /b/pulikkal/audit to /b/pulikkal', async () => {
    const first = renderAt('/b/pulikkal/whatsapp/settings', 'staff.a@test');
    await waitFor(() => {
      expect(first.router.state.location.pathname).toBe('/b/pulikkal/whatsapp');
    });
    first.unmount();

    const second = renderAt('/b/pulikkal/audit', 'staff.a@test');
    await waitFor(() => {
      expect(second.router.state.location.pathname).toBe('/b/pulikkal');
    });
  });

  it('redirects instructor.a@test from /payments, /dues, and /students to /b/pulikkal/my-students', async () => {
    for (const restricted of [
      '/b/pulikkal/payments',
      '/b/pulikkal/dues',
      '/b/pulikkal/students',
    ]) {
      const app = renderAt(restricted, 'instructor.a@test');
      await waitFor(() => {
        expect(app.router.state.location.pathname).toBe('/b/pulikkal/my-students');
      });
      const sidebar = screen.getByTestId('desktop-sidebar');
      expect(within(sidebar).queryByText('Payments')).not.toBeInTheDocument();
      expect(within(sidebar).queryByText('Dues')).not.toBeInTheDocument();
      expect(within(sidebar).queryByText('Settings')).not.toBeInTheDocument();
      expect(within(sidebar).getByText('My students')).toBeInTheDocument();
      app.unmount();
    }
  });

  it('shows SCR-NOT-FOUND for owner@test visiting an unknown branch slug', async () => {
    renderAt('/b/unknown-branch', 'owner@test');
    expect(await screen.findByText(/Page not found/)).toBeInTheDocument();
  });

  it('clears query cache when owner@test switches branch via BranchSwitcher', async () => {
    const { router, queryClient } = renderAt('/b/pulikkal', 'owner@test');
    const clearSpy = vi.spyOn(queryClient, 'clear');

    const switcher = (await screen.findAllByTestId('branch-switcher'))[0];
    fireEvent.keyDown(switcher, { key: 'Enter' });
    const branch2Item = await screen.findByRole('menuitem', { name: 'Branch 2' });
    fireEvent.click(branch2Item);

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/b/branch2');
    });
    expect(clearSpy).toHaveBeenCalled();
  });

  it('shows all SCR-LOGIN desktop validation states and exact error messages', async () => {
    // Invalid desktop params
    const badDesktop = renderAt('/desktop-login', null);
    expect(
      await screen.findByText('This page must be opened from the desktop app.'),
    ).toBeInTheDocument();
    badDesktop.unmount();

    // Valid desktop params + handoff panel
    const validState = 'a'.repeat(43);
    const goodDesktop = renderAt(`/desktop-login?port=12345&state=${validState}&slug=pulikkal`);
    await waitFor(() => {
      expect(screen.getByTestId('local-sign-in-panel')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByTestId('desktop-handoff-panel')).toBeInTheDocument();
    expect(screen.getByText('Returning to the desktop app…')).toBeInTheDocument();
    expect(screen.getByText(/Expires in \d+ s/)).toBeInTheDocument();
    goodDesktop.unmount();

    // Unknown branch slug on login shows SCR-NOT-FOUND
    const unknownBranch = renderAt('/b/does-not-exist/login', null);
    expect(await screen.findByText(/Page not found/)).toBeInTheDocument();
    unknownBranch.unmount();

    // Error table contains all 7 coded login messages
    expect(Object.keys(LOGIN_ERROR_TEXT)).toEqual(
      expect.arrayContaining([
        'NOT_REGISTERED',
        'USER_INACTIVE',
        'WRONG_BRANCH',
        'WRONG_LOGIN_PAGE',
        'GOOGLE_TOKEN_INVALID',
        'RATE_LIMITED',
        'HANDOFF_INVALID',
      ]),
    );
  });

  it('shows OfflineBanner when offline and recovers cleanly', async () => {
    render(
      <AppProviders>
        <OfflineBanner />
      </AppProviders>,
    );

    expect(screen.queryByTestId('offline-banner')).not.toBeInTheDocument();

    act(() => {
      appStatus.markOffline();
    });
    expect(await screen.findByTestId('offline-banner')).toBeInTheDocument();

    act(() => {
      appStatus.markOnline();
    });
    await waitFor(() => {
      expect(screen.queryByTestId('offline-banner')).not.toBeInTheDocument();
    });
  });

  it('swaps the whole app to the daily limit screen on SERVICE_LIMIT', async () => {
    renderAt('/admin/login', null);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
    });

    act(() => {
      appStatus.markServiceLimit();
    });

    expect(
      await screen.findByText(
        "The system has reached today's free usage limit. Contact the owner.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('It will work again after 5:30 am.')).toBeInTheDocument();
  });

  it('shows SCR-NOT-FOUND with sign-in action to a signed-out visitor at an unknown address', async () => {
    renderAt('/no-such-page', null);
    expect(await screen.findByText(/Page not found/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Go to sign-in' })).toBeInTheDocument();
  });

  it('gives the profile button its accessible name from its content', async () => {
    renderAt('/b/pulikkal', 'staff.a@test');
    expect(
      await screen.findByRole('button', { name: 'Profile menu for Priya' }),
    ).toBeInTheDocument();
  });
});
