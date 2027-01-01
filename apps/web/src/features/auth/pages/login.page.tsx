import {
  ApiError,
  type AuthGoogleAndroidResponse,
  type AuthGoogleWebResponse,
} from '@pulikkal/shared';
import { useQueryClient } from '@tanstack/react-query';
import { AlertCircle, Check, Copy, Info } from 'lucide-react';
import { type ComponentType, lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router';
import { LaneBackground } from '../../../components/motion/LaneBackground';
import { LoginBrandIntro, LoginCardIntro } from '../../../components/motion/LoginIntro';
import { OfflineBanner } from '../../../components/shell/OfflineBanner';
import { Button } from '../../../components/ui/Button';
import { Card, CardBody } from '../../../components/ui/Card';
import { Input } from '../../../components/ui/Input';
import { Skeleton } from '../../../components/ui/Skeleton';
import { toast } from '../../../components/ui/Toast';
import {
  androidGoogleSignIn,
  androidNotifySession,
  isAndroidApp,
  setAndroidToken,
} from '../../../lib/android';
import { useIsOffline } from '../../../lib/app-status';
import { isPathAllowedForUser, resetNavigationHistory } from '../../../lib/back-navigation';
import { homeForUser, isPathInsideHome } from '../../../lib/branch-url';
import {
  invokeCancelHandoff,
  invokeStartHandoff,
  isDesktopApp,
} from '../../../lib/desktop';
import { setLastLoginPath } from '../../../lib/storage';
import { NotFoundPage } from '../../errors/pages/not-found.page';
import { useGoogleLogin, useMe, usePublicBranch } from '../api';
import { PasswordSignInForm } from '../components/password-sign-in.form';
import {
  DESKTOP_ONLY_TEXT,
  GOOGLE_LOAD_FAILED_TEXT,
  LOGIN_ERROR_TEXT,
  SESSION_ENDED_TEXT,
} from '../labels';

const isMockMode = import.meta.env.VITE_API_MODE === 'mock';
const isDevOrMock = import.meta.env.DEV || import.meta.env.VITE_API_MODE === 'mock';

const LazyMockBadge = isMockMode
  ? lazy(() => import('../../../dev/mock-badge').then((m) => ({ default: m.MockBadge })))
  : null;

const LazyLocalSignInPanel = isDevOrMock
  ? lazy(() =>
      import('../../../dev/local-sign-in.panel').then((m) => ({
        default: m.LocalSignInPanel as ComponentType<
          import('../../../dev/local-sign-in.panel').LocalSignInPanelProps
        >,
      })),
    )
  : null;

const HANDOFF_SECONDS = 120;
const SCHOOL_NAME = 'Pulikkal Motor Driving School';
const GOOGLE_TIMEOUT_MS = 8_000;

interface GoogleAccountsId {
  initialize(config: {
    client_id: string;
    callback: (response: { credential: string }) => void;
  }): void;
  renderButton(
    element: HTMLElement,
    options: { theme: string; size: string; width: number },
  ): void;
}

interface WindowWithGoogle extends Window {
  google?: { accounts?: { id?: GoogleAccountsId } };
}

function isValidDesktopPort(portRaw: string | null): number | null {
  if (!portRaw || !/^\d+$/.test(portRaw)) return null;
  const num = Number(portRaw);
  if (!Number.isInteger(num) || num < 1024 || num > 65535) return null;
  return num;
}

export interface LoginPageProps {
  variant: 'admin' | 'branch' | 'desktop' | 'app';
}

/**
 * SCR-LOGIN (docs/09 §5, D-127).
 * Four variants share one page component: /admin/login, /b/:slug/login, /desktop-login, /app/login.
 */
export function LoginPage({ variant }: LoginPageProps) {
  const params = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const isOffline = useIsOffline();
  const googleLogin = useGoogleLogin();

  const branchSlugParam = variant === 'branch' ? params.slug ?? '' : null;
  const desktopSlug = variant === 'desktop' ? searchParams.get('slug') || 'admin' : 'admin';
  const desktopPort = variant === 'desktop' ? isValidDesktopPort(searchParams.get('port')) : null;
  const desktopState = variant === 'desktop' ? searchParams.get('state') ?? '' : '';
  const desktopParamsValid =
    variant !== 'desktop' || (desktopPort !== null && desktopState.length >= 43);

  const loginSlug =
    variant === 'app'
      ? 'app'
      : variant === 'admin'
        ? 'admin'
        : variant === 'branch'
          ? branchSlugParam ?? ''
          : desktopSlug;
  const shouldFetchBranch =
    variant === 'branch' || (variant === 'desktop' && desktopParamsValid && desktopSlug !== 'admin');

  const branchQuery = usePublicBranch(shouldFetchBranch ? loginSlug : null);
  const meQuery = useMe();

  const inAndroidShell = isAndroidApp();
  const isAppLogin = variant === 'app';
  const inDesktopShell = variant !== 'desktop' && !isAppLogin && isDesktopApp();
  const [androidGooglePending, setAndroidGooglePending] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(() => {
    const queryErr = searchParams.get('error');
    if (queryErr === 'HANDOFF_INVALID') return LOGIN_ERROR_TEXT.HANDOFF_INVALID;
    return null;
  });
  const noticeText = !errorText && searchParams.get('next') ? SESSION_ENDED_TEXT : null;

  // Desktop .exe shell hand-off state
  const [awaitingBrowser, setAwaitingBrowser] = useState(false);
  const [handoffStateFromShell, setHandoffStateFromShell] = useState<string>('');
  const [showPasteCode, setShowPasteCode] = useState(false);
  const [pastedCode, setPastedCode] = useState('');

  // /desktop-login hand-off result state
  const [handoffCode, setHandoffCode] = useState<string | null>(null);
  const [countdown, setCountdown] = useState(HANDOFF_SECONDS);
  const [copiedCode, setCopiedCode] = useState(false);

  // Google button loading (only outside mock mode and outside desktop .exe)
  const googleContainerRef = useRef<HTMLDivElement | null>(null);
  const [googleLoadFailed, setGoogleLoadFailed] = useState(false);

  const desktopCallbackUrl = useMemo(() => {
    if (!handoffCode || desktopPort === null) return null;
    return `http://127.0.0.1:${desktopPort}/?code=${encodeURIComponent(handoffCode)}&state=${encodeURIComponent(desktopState)}`;
  }, [handoffCode, desktopPort, desktopState]);

  // Countdown for /desktop-login hand-off code (120 s)
  useEffect(() => {
    if (!handoffCode || countdown <= 0) return;
    const timer = window.setInterval(() => {
      setCountdown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [handoffCode, countdown]);

  // Cancel listener if user leaves the page while awaiting browser sign-in in .exe
  useEffect(() => {
    if (!awaitingBrowser) return;
    return () => {
      void invokeCancelHandoff();
    };
  }, [awaitingBrowser]);

  // Load Google button script ONLY when not in mock mode, not in .exe, not in Android app, and valid desktop params
  useEffect(() => {
    if (isMockMode || inDesktopShell || isAppLogin || inAndroidShell || !desktopParamsValid || handoffCode) return;
    const clientId = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) ?? '';
    if (!clientId) {
      setGoogleLoadFailed(true);
      return;
    }

    const win = window as WindowWithGoogle;
    let cancelled = false;

    const timeout = window.setTimeout(() => {
      if (!cancelled && !win.google?.accounts?.id) {
        setGoogleLoadFailed(true);
      }
    }, GOOGLE_TIMEOUT_MS);

    const renderGoogleButton = () => {
      if (cancelled || !win.google?.accounts?.id || !googleContainerRef.current) return;
      window.clearTimeout(timeout);
      win.google.accounts.id.initialize({
        client_id: clientId,
        callback: ({ credential }) => {
          void handleGoogleCredential(credential);
        },
      });
      googleContainerRef.current.innerHTML = '';
      win.google.accounts.id.renderButton(googleContainerRef.current, {
        theme: 'outline',
        size: 'large',
        width: Math.max(
          200,
          Math.min(320, Math.floor(googleContainerRef.current.clientWidth) || 320),
        ),
      });
    };

    if (win.google?.accounts?.id) {
      renderGoogleButton();
      return () => {
        cancelled = true;
        window.clearTimeout(timeout);
      };
    }

    const GSI_SRC = 'https://accounts.google.com/gsi/client';
    let script = document.querySelector<HTMLScriptElement>(`script[src="${GSI_SRC}"]`);
    const onLoad = () => renderGoogleButton();
    const onError = () => {
      if (!cancelled) {
        window.clearTimeout(timeout);
        setGoogleLoadFailed(true);
      }
    };

    if (!script) {
      script = document.createElement('script');
      script.src = GSI_SRC;
      script.async = true;
      script.defer = true;
      script.addEventListener('load', onLoad);
      script.addEventListener('error', onError);
      document.head.appendChild(script);
    } else {
      script.addEventListener('load', onLoad);
      script.addEventListener('error', onError);
    }

    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
      script?.removeEventListener('load', onLoad);
      script?.removeEventListener('error', onError);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inDesktopShell, isAppLogin, inAndroidShell, desktopParamsValid, handoffCode, loginSlug, desktopState]);

  function mapLoginError(err: unknown): string {
    if (err instanceof ApiError) {
      return LOGIN_ERROR_TEXT[err.code] ?? err.message ?? 'Sign-in failed. Try again.';
    }
    return 'No internet connection. Check your connection and try again.';
  }

  // Keep native shell informed when unauthenticated on Android so stale push taps are dropped (D-119 / S27).
  useEffect(() => {
    if (!inAndroidShell || meQuery.isPending || meQuery.data?.user) return;
    androidNotifySession({
      status: 'signed_out',
      role: null,
      branchSlug: null,
      selectedBranchSlug: null,
      branchSlugs: [],
    });
  }, [inAndroidShell, meQuery.data?.user, meQuery.isPending]);

  function resolveSafePostLoginTarget(
    next: string | null,
    user: AuthGoogleWebResponse['user'],
    home: string,
  ): string {
    if (
      next &&
      isPathInsideHome(next, home) &&
      !next.split('?')[0]!.split('/').some((seg) => seg === '.' || seg === '..') &&
      isPathAllowedForUser(next, user)
    ) {
      return next;
    }
    return home;
  }

  function handleWebSuccess(res: AuthGoogleWebResponse) {
    setErrorText(null);
    const loginPath = variant === 'admin' ? '/admin/login' : `/b/${loginSlug}/login`;
    setLastLoginPath(loginPath);
    queryClient.clear();
    resetNavigationHistory();
    const target = resolveSafePostLoginTarget(searchParams.get('next'), res.user, res.home);
    navigate(target, { replace: true });
  }

  async function handleAndroidSuccess(res: AuthGoogleAndroidResponse) {
    setErrorText(null);
    await setAndroidToken(res.token);
    queryClient.clear();
    resetNavigationHistory();
    const target = resolveSafePostLoginTarget(searchParams.get('next'), res.user, res.home);
    navigate(target, { replace: true });
  }

  async function handleAndroidGooglePress() {
    if (androidGooglePending || googleLogin.isPending) return;
    setErrorText(null);
    setAndroidGooglePending(true);
    try {
      let nativeResult;
      try {
        nativeResult = await androidGoogleSignIn();
      } catch {
        setErrorText('Something went wrong. Try again.');
        return;
      }
      if (nativeResult.status === 'cancelled') return;
      if (nativeResult.status === 'error' || !nativeResult.idToken) {
        setErrorText(nativeResult.message || 'Sign-in failed. Try again.');
        return;
      }
      const res = await googleLogin.mutateAsync({
        credential: nativeResult.idToken,
        login_slug: 'app',
        client: 'android',
      });
      if ('token' in res) {
        await handleAndroidSuccess(res);
      } else if (!('handoff_code' in res)) {
        handleWebSuccess(res);
      }
    } catch (err) {
      setErrorText(mapLoginError(err));
    } finally {
      setAndroidGooglePending(false);
    }
  }

  function handleDesktopHandoff(code: string, options?: { autoRedirect?: boolean }) {
    setErrorText(null);
    setHandoffCode(code);
    setCountdown(HANDOFF_SECONDS);
    if (options?.autoRedirect && desktopPort !== null) {
      const target = `http://127.0.0.1:${desktopPort}/?code=${encodeURIComponent(code)}&state=${encodeURIComponent(desktopState)}`;
      window.setTimeout(() => {
        window.location.replace(target);
      }, 1500);
    }
  }

  async function handleGoogleCredential(credential: string) {
    setErrorText(null);
    try {
      const res = await googleLogin.mutateAsync({
        credential,
        login_slug: loginSlug,
        client: variant === 'desktop' ? 'desktop' : 'web',
        state: variant === 'desktop' ? desktopState : undefined,
      });
      if ('handoff_code' in res) {
        handleDesktopHandoff(res.handoff_code, { autoRedirect: true });
      } else if (!('token' in res)) {
        handleWebSuccess(res);
      }
    } catch (err) {
      setErrorText(mapLoginError(err));
    }
  }

  async function handleDesktopShellStart() {
    setErrorText(null);
    try {
      const state = await invokeStartHandoff(loginSlug);
      setHandoffStateFromShell(state);
      setAwaitingBrowser(true);
    } catch {
      setErrorText('Could not open the browser. Try again.');
    }
  }

  async function handleDesktopShellCancel() {
    setAwaitingBrowser(false);
    await invokeCancelHandoff();
  }

  function handlePasteCodeContinue() {
    const code = pastedCode.trim();
    if (!code) return;
    window.location.replace(
      `/api/auth/desktop/finish?code=${encodeURIComponent(code)}&state=${encodeURIComponent(handoffStateFromShell)}`,
    );
  }

  async function handleCopyCode() {
    if (!handoffCode) return;
    try {
      await navigator.clipboard.writeText(handoffCode);
      setCopiedCode(true);
      toast.success('Code copied.');
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      toast.error('Could not copy the code.');
    }
  }

  // Inside the Android APK, always route login pages to unified /app/login (D-127).
  if (inAndroidShell && variant !== 'app') {
    const next = searchParams.get('next');
    return <Navigate to={next ? `/app/login?next=${encodeURIComponent(next)}` : '/app/login'} replace />;
  }

  // Outside the Android APK (and outside dev/mock), /app/login falls back to standard admin login.
  if (isAppLogin && !inAndroidShell && !isDevOrMock) {
    return <Navigate to="/admin/login" replace />;
  }

  // Signed-in users on admin/branch/app login redirect to their home
  if (variant !== 'desktop' && meQuery.isSuccess && meQuery.data?.user) {
    return <Navigate to={homeForUser(meQuery.data.user)} replace />;
  }

  // Unknown branch slug shows SCR-NOT-FOUND (docs/09 §3, SCR-LOGIN)
  if (
    shouldFetchBranch &&
    branchQuery.isError &&
    branchQuery.error instanceof ApiError &&
    branchQuery.error.code === 'NOT_FOUND'
  ) {
    return <NotFoundPage standalone />;
  }

  // D-145: /admin/login signs in everyone, so its line names the school, as /app/login does.
  const areaLabel =
    isAppLogin || loginSlug === 'admin'
      ? SCHOOL_NAME
      : branchQuery.data?.name ?? (branchQuery.isError ? loginSlug : null);

  return (
    <div className="flex min-h-screen flex-col bg-surface">
      <OfflineBanner />

      <div className="grid flex-1 grid-cols-1 md:grid-cols-2 lg:grid-cols-[55fr_45fr]">
        {/* Left panel on desktop / top black band on phones (docs/09 SCR-LOGIN) */}
        <section
          aria-label="Pulikkal Motor Driving School"
          className="relative flex min-h-[40svh] flex-col items-center justify-center overflow-hidden bg-black px-6 py-10 md:min-h-screen"
        >
          <LaneBackground />
          <LoginBrandIntro />
        </section>

        {/* Right panel on desktop / white card section on phones */}
        <main className="flex items-center justify-center bg-bg px-4 py-8 md:bg-surface md:px-8 md:py-12">
          <LoginCardIntro className="w-full max-w-[380px]">
            <Card className="w-full">
              <CardBody>
              {!desktopParamsValid ? (
                <p className="text-[14px] font-medium text-text" role="alert">
                  {DESKTOP_ONLY_TEXT}
                </p>
              ) : (
                <div className="space-y-5">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="text-[22px] font-bold leading-[1.2] tracking-[-0.02em] text-text">
                        Sign in
                      </h2>
                      {LazyMockBadge && (
                        <Suspense fallback={null}>
                          <LazyMockBadge />
                        </Suspense>
                      )}
                    </div>

                    {branchQuery.isPending && shouldFetchBranch ? (
                      <Skeleton shape="custom" className="h-4 w-40" />
                    ) : (
                      <p className="text-[14px] text-text-secondary">{areaLabel ?? SCHOOL_NAME}</p>
                    )}
                  </div>

                  {errorText && (
                    <div
                      role="alert"
                      className="flex items-start gap-2 rounded-sm border border-red-border bg-red-soft px-3 py-2.5 text-[13px] text-danger-text"
                    >
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                      <p className="min-w-0 flex-1 break-words">{errorText}</p>
                    </div>
                  )}

                  {noticeText && (
                    <div
                      role="status"
                      className="flex items-start gap-2 rounded-sm border border-info-border bg-info-soft px-3 py-2.5 text-[13px] text-info"
                    >
                      <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                      <p className="min-w-0 flex-1 break-words">{noticeText}</p>
                    </div>
                  )}

                  {handoffCode ? (
                    <div className="space-y-4" data-testid="desktop-handoff-panel">
                      {countdown <= 0 ? (
                        <div className="space-y-3">
                          <p className="text-[14px] font-semibold text-danger-text" role="alert">
                            Code expired. Sign in again.
                          </p>
                          <Button
                            variant="primary"
                            fullWidth
                            onClick={() => window.location.reload()}
                          >
                            Start again
                          </Button>
                        </div>
                      ) : (
                        <>
                          <p className="text-[14px] font-semibold text-text">
                            Returning to the desktop app…
                          </p>
                          <div className="flex items-center gap-2 rounded-sm border border-border bg-subtle px-3 py-2">
                            <code className="min-w-0 flex-1 truncate font-mono text-[13px] text-text">
                              {handoffCode}
                            </code>
                            <Button
                              variant="secondary"
                              size="sm"
                              compactOnPhone
                              icon={
                                copiedCode ? (
                                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                ) : (
                                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                                )
                              }
                              onClick={() => {
                                void handleCopyCode();
                              }}
                            >
                              {copiedCode ? 'Copied' : 'Copy'}
                            </Button>
                          </div>
                          <p className="text-[12px] text-text-muted">
                            If the app did not continue, paste this code in the app within 2
                            minutes.
                          </p>
                          <p className="tabular text-[13px] font-semibold text-text-secondary">
                            Expires in {countdown} s
                          </p>
                          {desktopCallbackUrl && (
                            <Button asChild variant="primary" fullWidth>
                              <a href={desktopCallbackUrl}>Open the app</a>
                            </Button>
                          )}
                        </>
                      )}
                    </div>
                  ) : isAppLogin ? (
                    <div className="space-y-4">
                      {!isMockMode && (
                        <Button
                          type="button"
                          variant="secondary"
                          fullWidth
                          loading={androidGooglePending || googleLogin.isPending}
                          disabled={isOffline}
                          onClick={() => {
                            void handleAndroidGooglePress();
                          }}
                          data-testid="android-google-sign-in"
                        >
                          Sign in with Google
                        </Button>
                      )}

                      <p className="text-[12px] text-text-muted">
                        Use the Google account the owner registered for you.
                      </p>

                      {!isMockMode && (
                        <div className="flex items-center gap-3 text-[12px] text-text-muted">
                          <span className="h-px flex-1 bg-border" aria-hidden="true" />
                          or
                          <span className="h-px flex-1 bg-border" aria-hidden="true" />
                        </div>
                      )}

                      <PasswordSignInForm
                        variant="app"
                        loginSlug="app"
                        onWebSuccess={handleWebSuccess}
                        onAndroidSuccess={handleAndroidSuccess}
                        onDesktopHandoff={(code) =>
                          handleDesktopHandoff(code, { autoRedirect: true })
                        }
                        onError={(err) => setErrorText(mapLoginError(err))}
                      />

                      {LazyLocalSignInPanel && (
                        <Suspense fallback={<Skeleton shape="stat" className="h-44 w-full" />}>
                          <LazyLocalSignInPanel
                            variant="app"
                            loginSlug="app"
                            onWebSuccess={handleWebSuccess}
                            onAndroidSuccess={handleAndroidSuccess}
                            onDesktopHandoff={(code) =>
                              handleDesktopHandoff(code, { autoRedirect: false })
                            }
                            onError={(err) => setErrorText(mapLoginError(err))}
                          />
                        </Suspense>
                      )}
                    </div>
                  ) : inDesktopShell ? (
                    <div className="space-y-3">
                      {awaitingBrowser ? (
                        <>
                          <p className="text-[14px] text-text-secondary">
                            Continue in your browser…
                          </p>
                          <Button
                            variant="secondary"
                            fullWidth
                            onClick={() => {
                              void handleDesktopShellCancel();
                            }}
                          >
                            Cancel
                          </Button>
                        </>
                      ) : (
                        <Button
                          variant="primary"
                          fullWidth
                          disabled={isOffline}
                          onClick={() => {
                            void handleDesktopShellStart();
                          }}
                        >
                          Sign in with Google
                        </Button>
                      )}

                      <button
                        type="button"
                        onClick={() => setShowPasteCode((prev) => !prev)}
                        className="text-[13px] font-semibold text-text-secondary underline underline-offset-2 hover:text-text"
                      >
                        Enter a code instead
                      </button>

                      {showPasteCode && (
                        <div className="space-y-3 pt-1">
                          <Input
                            label="Sign-in code"
                            value={pastedCode}
                            onChange={(e) => setPastedCode(e.target.value)}
                            placeholder="Paste code from browser"
                          />
                          <Button
                            variant="primary"
                            fullWidth
                            disabled={isOffline || !pastedCode.trim()}
                            onClick={handlePasteCodeContinue}
                          >
                            Continue
                          </Button>
                        </div>
                      )}

                      <p className="text-[12px] text-text-muted">
                        Use the Google account the owner registered for you.
                      </p>

                      {/* D-117: the password form also shows inside the .exe. It signs in as
                          `client: 'web'`, so the session cookie is set in the app's own window. */}
                      <div className="flex items-center gap-3 text-[12px] text-text-muted">
                        <span className="h-px flex-1 bg-border" aria-hidden="true" />
                        or
                        <span className="h-px flex-1 bg-border" aria-hidden="true" />
                      </div>
                      <PasswordSignInForm
                        variant={variant}
                        loginSlug={loginSlug}
                        onWebSuccess={handleWebSuccess}
                        onDesktopHandoff={(code) =>
                          handleDesktopHandoff(code, { autoRedirect: true })
                        }
                        onError={(err) => setErrorText(mapLoginError(err))}
                      />
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {!isMockMode && (
                        <div>
                          {googleLoadFailed ? (
                            <div className="space-y-3 rounded-sm border border-border bg-subtle p-3">
                              <p className="text-[13px] text-text-secondary">
                                {GOOGLE_LOAD_FAILED_TEXT}
                              </p>
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => window.location.reload()}
                              >
                                Reload
                              </Button>
                            </div>
                          ) : (
                            <div
                              ref={googleContainerRef}
                              className="mx-auto flex min-h-[44px] w-full max-w-[320px] items-center justify-center overflow-hidden"
                            />
                          )}
                        </div>
                      )}

                      <p className="text-[12px] text-text-muted">
                        Use the Google account the owner registered for you.
                      </p>

                      {/* D-115: sign-in with a password, under the Google button */}
                      {!isMockMode && (
                        <div className="flex items-center gap-3 text-[12px] text-text-muted">
                          <span className="h-px flex-1 bg-border" aria-hidden="true" />
                          or
                          <span className="h-px flex-1 bg-border" aria-hidden="true" />
                        </div>
                      )}
                      <PasswordSignInForm
                        variant={variant}
                        loginSlug={loginSlug}
                        desktopState={desktopState || undefined}
                        onWebSuccess={handleWebSuccess}
                        onDesktopHandoff={(code) =>
                          handleDesktopHandoff(code, { autoRedirect: true })
                        }
                        onError={(err) => setErrorText(mapLoginError(err))}
                      />

                      {LazyLocalSignInPanel && (
                        <Suspense fallback={<Skeleton shape="stat" className="h-44 w-full" />}>
                          <LazyLocalSignInPanel
                            variant={variant}
                            loginSlug={loginSlug}
                            desktopState={desktopState || undefined}
                            onWebSuccess={handleWebSuccess}
                            onDesktopHandoff={(code) =>
                              handleDesktopHandoff(code, { autoRedirect: false })
                            }
                            onError={(err) => setErrorText(mapLoginError(err))}
                          />
                        </Suspense>
                      )}
                    </div>
                  )}
                </div>
              )}
              </CardBody>
            </Card>
          </LoginCardIntro>
        </main>
      </div>
    </div>
  );
}
