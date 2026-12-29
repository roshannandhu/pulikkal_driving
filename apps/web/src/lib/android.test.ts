import type { BranchRef, MeResponse, User } from '@pulikkal/shared';
import { QueryClient } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  androidNotifyReady,
  clearAndroidToken,
  getAndroidToken,
  hydrateAndroidBridge,
  inferShareMimeType,
  isAndroidApp,
  resetAndroidBridgeForTests,
  setAndroidToken,
} from './android';
import { registerAndroidBridge, type AndroidBridgeRouter } from './android-shell';
import {
  decideAndroidWebBack,
  resetNavigationHistory,
  resetOverlayStackForTests,
} from './back-navigation';
import { downloadBlob } from './csv-export';
import { queryKeys } from './query-keys';

interface PostedMessage {
  id?: string;
  type: string;
  payload?: Record<string, unknown>;
}

function installFakeAndroidShell(opts: {
  initialToken?: string | null;
  onPost?: (msg: PostedMessage) => void;
} = {}) {
  const posted: PostedMessage[] = [];
  const win = window as unknown as {
    __PULIKKAL_ANDROID__?: Record<string, unknown>;
    ReactNativeWebView?: { postMessage: (raw: string) => void };
    __pulikkalAndroidReceive?: (msg: unknown) => void;
  };
  win.__PULIKKAL_ANDROID__ = {
    version: '0.2.0',
    initialToken: opts.initialToken ?? null,
    pushConfigured: true,
    updatesEnabled: true,
  };
  win.ReactNativeWebView = {
    postMessage(raw: string) {
      const parsed = JSON.parse(raw) as PostedMessage;
      posted.push(parsed);
      opts.onPost?.(parsed);
      if (parsed.id) {
        if (parsed.type === 'get_bootstrap') {
          win.__pulikkalAndroidReceive?.({
            kind: 'response',
            id: parsed.id,
            ok: true,
            result: {
              token: opts.initialToken ?? null,
              version: '0.2.0',
              pushConfigured: true,
              updatesEnabled: true,
            },
          });
        } else if (
          parsed.type === 'set_token' ||
          parsed.type === 'clear_token' ||
          parsed.type === 'share_file'
        ) {
          win.__pulikkalAndroidReceive?.({ kind: 'response', id: parsed.id, ok: true, result: { ok: true } });
        }
      }
    },
  };
  return { posted, win };
}

function uninstallFakeAndroidShell() {
  resetAndroidBridgeForTests();
  const win = window as unknown as {
    __PULIKKAL_ANDROID__?: unknown;
    ReactNativeWebView?: unknown;
  };
  delete win.__PULIKKAL_ANDROID__;
  delete win.ReactNativeWebView;
}

const BRANCHES: BranchRef[] = [
  { id: 1, slug: 'pulikkal', name: 'Pulikkal', code_prefix: 'PLK' },
  { id: 2, slug: 'branch2', name: 'Karradu', code_prefix: 'KRD' },
];

function makeUser(role: User['role'], branchSlug: string | null): User {
  return {
    id: 1,
    email: 'test@test',
    name: 'Test User',
    role,
    branch_slug: branchSlug,
    staff_id: null,
    picture_url: null,
    active: true,
    last_login_at: null,
  };
}

describe('android WebView bridge (D-127)', () => {
  afterEach(() => {
    uninstallFakeAndroidShell();
    resetNavigationHistory();
    resetOverlayStackForTests();
    localStorage.clear();
  });

  it('hydrates token into closure memory via origin-checked get_bootstrap RPC and clears on logout', async () => {
    expect(isAndroidApp()).toBe(false);
    expect(getAndroidToken()).toBeNull();

    const { posted, win } = installFakeAndroidShell({ initialToken: 'secret-token-123' });
    delete win.__PULIKKAL_ANDROID__!.initialToken;
    resetAndroidBridgeForTests();
    await hydrateAndroidBridge();

    expect(isAndroidApp()).toBe(true);
    expect(getAndroidToken()).toBe('secret-token-123');
    expect(posted.some((m) => m.type === 'get_bootstrap')).toBe(true);
    // Token must NOT remain readable on window or localStorage
    expect(win.__PULIKKAL_ANDROID__?.initialToken).toBeUndefined();
    expect(localStorage.length).toBe(0);

    await setAndroidToken('rotated-token-456');
    expect(getAndroidToken()).toBe('rotated-token-456');
    expect(posted.some((m) => m.type === 'set_token' && m.payload?.token === 'rotated-token-456')).toBe(true);

    await clearAndroidToken();
    expect(getAndroidToken()).toBeNull();
    expect(posted.some((m) => m.type === 'clear_token')).toBe(true);
  });

  it('tells the shell the first screen is drawn, with a fire-and-forget web_ready, and only inside the shell (D-130)', () => {
    androidNotifyReady();
    const { posted } = installFakeAndroidShell();
    expect(posted).toEqual([]);
    androidNotifyReady();
    expect(posted).toEqual([{ type: 'web_ready' }]);
  });

  it('routes downloadBlob through native share_file when inside Android shell and infers missing MIME types', async () => {
    expect(inferShareMimeType('report.xlsx', '')).toBe(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    expect(inferShareMimeType('Receipt.pdf', 'application/octet-stream')).toBe('application/pdf');
    expect(inferShareMimeType('rows.csv', 'text/csv;charset=utf-8')).toBe('text/csv');
    expect(inferShareMimeType('bill.jpg', '')).toBe('image/jpeg');

    const { posted } = installFakeAndroidShell();
    await downloadBlob('pulikkal-past-students-2026-12-20.xlsx', new Blob(['XLSX-BYTES']));

    const share = posted.find((m) => m.type === 'share_file');
    expect(share).toBeDefined();
    expect(share?.payload?.fileName).toBe('pulikkal-past-students-2026-12-20.xlsx');
    expect(share?.payload?.mimeType).toBe(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    expect(typeof share?.payload?.base64).toBe('string');
    expect((share?.payload?.base64 as string).length).toBeGreaterThan(0);
  });

  it('decides D-122 hardware Back accurately for all four roles and overlays', () => {
    const owner = makeUser('super_admin', null);
    const staff = makeUser('staff', 'pulikkal');
    const instructor = makeUser('instructor', 'pulikkal');
    const vehicle = makeUser('vehicle_incharge', 'pulikkal');

    // 1. Forced password blocks Back completely
    expect(
      decideAndroidWebBack({
        pathname: '/b/pulikkal/students',
        user: staff,
        branches: BRANCHES,
        mustChangePassword: true,
        hasOverlay: true,
        canGoBack: true,
      }),
    ).toEqual({ action: 'ignore' });

    // 2. Open overlay closes first
    expect(
      decideAndroidWebBack({
        pathname: '/b/pulikkal/students',
        user: staff,
        branches: BRANCHES,
        mustChangePassword: false,
        hasOverlay: true,
        canGoBack: true,
      }),
    ).toEqual({ action: 'close_overlay' });

    // 3. In-app history goes back
    expect(
      decideAndroidWebBack({
        pathname: '/b/pulikkal/students/1',
        user: staff,
        branches: BRANCHES,
        mustChangePassword: false,
        hasOverlay: false,
        canGoBack: true,
      }),
    ).toEqual({ action: 'history_back' });

    // 4. Non-home tab with empty history jumps to branch Home
    expect(
      decideAndroidWebBack({
        pathname: '/b/pulikkal/students',
        user: staff,
        branches: BRANCHES,
        mustChangePassword: false,
        hasOverlay: false,
        canGoBack: false,
      }),
    ).toEqual({ action: 'replace', target: '/b/pulikkal' });

    // 5. Super Admin on branch Home ALWAYS returns to /admin even when another branch sits in history
    expect(
      decideAndroidWebBack({
        pathname: '/b/branch2',
        user: owner,
        branches: BRANCHES,
        mustChangePassword: false,
        hasOverlay: false,
        canGoBack: true,
      }),
    ).toEqual({ action: 'replace', target: '/admin' });

    // 5b. Inner branch screen with empty history returns to its documented logical parent (D-114/D-122 row 4)
    expect(
      decideAndroidWebBack({
        pathname: '/b/pulikkal/students/42',
        user: staff,
        branches: BRANCHES,
        mustChangePassword: false,
        hasOverlay: false,
        canGoBack: false,
      }),
    ).toEqual({ action: 'replace', target: '/b/pulikkal/students' });
    expect(
      decideAndroidWebBack({
        pathname: '/b/pulikkal/payments/12/receipt',
        user: staff,
        branches: BRANCHES,
        mustChangePassword: false,
        hasOverlay: false,
        canGoBack: false,
      }),
    ).toEqual({ action: 'replace', target: '/b/pulikkal/payments' });
    expect(
      decideAndroidWebBack({
        pathname: '/b/pulikkal/reports/collections',
        user: staff,
        branches: BRANCHES,
        mustChangePassword: false,
        hasOverlay: false,
        canGoBack: false,
      }),
    ).toEqual({ action: 'replace', target: '/b/pulikkal/reports' });

    // 6. Super Admin on /admin/users returns to /admin
    expect(
      decideAndroidWebBack({
        pathname: '/admin/users',
        user: owner,
        branches: BRANCHES,
        mustChangePassword: false,
        hasOverlay: false,
        canGoBack: false,
      }),
    ).toEqual({ action: 'replace', target: '/admin' });

    // 7. Staff / Instructor / Vehicle In-charge on branch Home, Super Admin on /admin, and /app/login -> confirm_exit
    for (const [pathname, user] of [
      ['/b/pulikkal', staff],
      ['/b/pulikkal', instructor],
      ['/b/pulikkal', vehicle],
      ['/admin', owner],
      ['/app/login', null],
    ] as const) {
      expect(
        decideAndroidWebBack({
          pathname,
          user,
          branches: BRANCHES,
          mustChangePassword: false,
          hasOverlay: false,
          canGoBack: false,
        }),
      ).toEqual({ action: 'confirm_exit' });
    }

    // 8. Forgot password returns to /app/login
    expect(
      decideAndroidWebBack({
        pathname: '/forgot-password',
        user: null,
        branches: [],
        mustChangePassword: false,
        hasOverlay: false,
        canGoBack: false,
      }),
    ).toEqual({ action: 'replace', target: '/app/login' });
  });

  it('wires registerAndroidBridge for hardware_back, app_foreground, and role-safe push navigation', () => {
    const { posted, win } = installFakeAndroidShell({ initialToken: 'tok' });
    const qc = new QueryClient();
    const staff = makeUser('staff', 'pulikkal');
    const me: MeResponse = {
      user: staff,
      branches: [BRANCHES[0]],
      instructor: null,
      username: 'staff.a',
      has_password: true,
      must_change_password: false,
    };
    qc.setQueryData(queryKeys.me, me);

    const navigate = vi.fn();
    let currentPath = '/b/pulikkal';
    const router: AndroidBridgeRouter = {
      get state() {
        return { location: { pathname: currentPath, search: '' } };
      },
      navigate,
    };

    const invalidateSpy = vi.spyOn(qc, 'invalidateQueries');
    const cleanup = registerAndroidBridge(router, qc);

    // Hardware back on branch Home -> confirm_exit
    win.__pulikkalAndroidReceive?.({ kind: 'event', event: 'hardware_back' });
    expect(posted.find((m) => m.type === 'back_result')).toEqual({
      type: 'back_result',
      payload: { result: 'confirm_exit' },
    });

    // Foreground event invalidates active queries
    win.__pulikkalAndroidReceive?.({ kind: 'event', event: 'app_foreground' });
    expect(invalidateSpy).toHaveBeenCalledWith({ refetchType: 'active' });

    // Push navigate: cross-branch or admin path blocked; own branch allowed
    win.__pulikkalAndroidReceive?.({ kind: 'event', event: 'navigate', payload: { path: '/admin' } });
    win.__pulikkalAndroidReceive?.({ kind: 'event', event: 'navigate', payload: { path: '/b/branch2/students' } });
    expect(navigate).not.toHaveBeenCalled();

    win.__pulikkalAndroidReceive?.({ kind: 'event', event: 'navigate', payload: { path: '/b/pulikkal/students' } });
    expect(navigate).toHaveBeenCalledWith('/b/pulikkal/students');

    // Non-home route back goes to branch Home
    currentPath = '/b/pulikkal/students';
    win.__pulikkalAndroidReceive?.({ kind: 'event', event: 'hardware_back' });
    expect(navigate).toHaveBeenCalledWith('/b/pulikkal', { replace: true });

    cleanup();
  });
});
