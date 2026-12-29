import Constants from 'expo-constants';
import * as Linking from 'expo-linking';
import * as SecureStore from 'expo-secure-store';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  BackHandler,
  Image,
  Keyboard,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  ToastAndroid,
  View,
} from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  WebView,
  type WebViewMessageEvent,
  type WebViewNavigation,
} from 'react-native-webview';
import { restartForUpdate, updateChecker, UPDATES_ON } from './src/lib/app-update-native';
import {
  decideExitPress,
  EXIT_TOAST,
  extractBridgeRequestId,
  parseBridgeMessage,
} from './src/lib/bridge-protocol';
import {
  printBase64Pdf,
  printHtmlDocument,
  purgeShareCache,
  shareBase64File,
} from './src/lib/file-share-native';
import { signInWithGoogleNative, signOutFromGoogleNative } from './src/lib/google-signin';
import { googleSignInErrorText } from './src/lib/google-signin-error';
import type { PushTapSession } from './src/lib/push';
import {
  clearStoredPushToken,
  getNativePushStatus,
  listenForPushTaps,
  PUSH_PROJECT_ID,
  readStoredPushToken,
  requestAndroidPushToken,
  savePushChoice,
  saveStoredPushToken,
} from './src/lib/push-native';
import { resolvePushTapToWebPath } from './src/lib/push-web-path';
import {
  nextCover,
  SLOW_START_TEXT,
  START_WATCHDOG_MS,
  type CoverEvent,
  type CoverState,
} from './src/lib/start-cover';
import {
  classifyNavigationRequest,
  isAllowedBridgeOrigin,
  isApiSubresourceUrl,
  resolveAppOrigin,
} from './src/lib/web-origin';

const SESSION_TOKEN_KEY = 'pm.token';
const APP_VERSION = Constants.expoConfig?.version ?? '0.2.2';
const GOOGLE_WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ?? '';
const BACK_FALLBACK_TIMEOUT_MS = 1500;
const COVER_QUIET_MS = 3000;

const APP_ORIGIN = resolveAppOrigin({
  webUrl: process.env.EXPO_PUBLIC_WEB_URL,
  apiBaseUrl: process.env.EXPO_PUBLIC_API_BASE_URL,
  apiMode: process.env.EXPO_PUBLIC_API_MODE,
  allowHttp: __DEV__ || process.env.EXPO_PUBLIC_API_MODE === 'mock',
});

// eslint-disable-next-line @typescript-eslint/no-require-imports
const SCHOOL_LOGO = require('./assets/logo.png') as number;

function showExitToast(): void {
  if (Platform.OS === 'android') {
    ToastAndroid.show(EXIT_TOAST, ToastAndroid.SHORT);
  }
}

/**
 * Non-secret shell metadata injected before page scripts run, strictly origin-gated.
 * The 30-day Bearer token is NEVER embedded here: apps/web fetches it via the origin-checked
 * `get_bootstrap` RPC over ReactNativeWebView.postMessage.
 */
function buildBootstrapScript(): string {
  const originLiteral = JSON.stringify(APP_ORIGIN);
  const payload = JSON.stringify({
    version: APP_VERSION,
    pushConfigured: Boolean(PUSH_PROJECT_ID),
    updatesEnabled: UPDATES_ON,
  });
  return `(function(){if(window.location.origin!==${originLiteral})return;window.__PULIKKAL_ANDROID__=${payload};})();true;`;
}

function WebViewShell() {
  const insets = useSafeAreaInsets();
  const webViewRef = useRef<WebView<object> | null>(null);

  // D-130: the start-up cover. Its rules are in src/lib/start-cover.ts.
  const [cover, setCover] = useState<CoverState>({ phase: 'booting', error: null });
  const phase = cover.phase;
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const coverEvent = useCallback((event: CoverEvent) => setCover((c) => nextCover(c, event)), []);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [errorText, setErrorText] = useState<string>(
    'No internet connection. Check your connection and try again.',
  );
  const [initialUrl, setInitialUrl] = useState<string>(`${APP_ORIGIN}/app/login`);
  const [webViewKey, setWebViewKey] = useState(0);
  // D-135: the cover is the logo alone, the same picture as the website's intro under it. The spinner and
  // "Loading…" are drawn only when a start passes 3 seconds.
  const [coverSlow, setCoverSlow] = useState(false);
  useEffect(() => {
    if (phase !== 'booting' && phase !== 'loading') {
      setCoverSlow(false);
      return undefined;
    }
    const timer = setTimeout(() => setCoverSlow(true), COVER_QUIET_MS);
    return () => clearTimeout(timer);
  }, [phase]);

  const latestTokenRef = useRef<string | null>(null);
  const lastBackExitPressRef = useRef<number | null>(null);
  const backFallbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingPushTapRef = useRef<unknown>(null);
  const sessionRef = useRef<PushTapSession>({
    status: 'loading',
    role: null,
    branchSlug: null,
    branchSlugs: [],
    selectedBranchSlug: null,
  });

  const sendToWeb = useCallback((message: Record<string, unknown>) => {
    const originLiteral = JSON.stringify(APP_ORIGIN);
    const serialized = JSON.stringify(message);
    const script = `(function(){if(window.location.origin!==${originLiteral})return;window.__pulikkalAndroidReceive&&window.__pulikkalAndroidReceive(${serialized});})();true;`;
    webViewRef.current?.injectJavaScript(script);
  }, []);

  const replyToWeb = useCallback(
    (id: string, ok: boolean, result?: unknown, error?: string) => {
      sendToWeb({ kind: 'response', id, ok, result, error });
    },
    [sendToWeb],
  );

  const emitWebEvent = useCallback(
    (event: string, payload?: unknown) => {
      sendToWeb({ kind: 'event', event, payload });
    },
    [sendToWeb],
  );

  const handleExitPress = useCallback(() => {
    const now = Date.now();
    const decision = decideExitPress(now, lastBackExitPressRef.current);
    if (decision === 'exit') {
      lastBackExitPressRef.current = null;
      BackHandler.exitApp();
      return;
    }
    lastBackExitPressRef.current = now;
    showExitToast();
  }, []);

  const flushPendingPushTap = useCallback(() => {
    if (pendingPushTapRef.current === null) return;
    const tapData = pendingPushTapRef.current;
    const decision = resolvePushTapToWebPath(tapData, sessionRef.current);
    if (decision.action === 'wait') return;
    pendingPushTapRef.current = null;
    if (decision.action === 'open') {
      emitWebEvent('navigate', { path: decision.webPath });
    }
  }, [emitWebEvent]);

  // Boot: read the stored session token once. Nothing else runs before the WebView is mounted (D-130).
  useEffect(() => {
    let cancelled = false;
    void SecureStore.getItemAsync(SESSION_TOKEN_KEY)
      .catch(() => null)
      .then((token) => {
        if (cancelled) return;
        const clean = typeof token === 'string' && token.length > 0 ? token : null;
        latestTokenRef.current = clean;
        if (clean === null) {
          sessionRef.current = {
            status: 'signed_out',
            role: null,
            branchSlug: null,
            branchSlugs: [],
            selectedBranchSlug: null,
          };
          flushPendingPushTap();
          setInitialUrl(`${APP_ORIGIN}/app/login`);
        } else {
          setInitialUrl(`${APP_ORIGIN}/`);
        }
        coverEvent('token_read');
      });
    return () => {
      cancelled = true;
    };
  }, [flushPendingPushTap, coverEvent]);

  // Watchdog (D-130): a load that neither says web_ready nor ends in START_WATCHDOG_MS gets the error cover.
  useEffect(() => {
    if (phase !== 'loading') return;
    const timer = setTimeout(() => coverEvent('timeout'), START_WATCHDOG_MS);
    return () => clearTimeout(timer);
  }, [phase, webViewKey, coverEvent]);

  // Work that is not needed for the first screen waits until it is on the glass (D-130).
  const deferredRan = useRef(false);
  useEffect(() => {
    if (phase !== 'ready' || deferredRan.current) return;
    deferredRan.current = true;
    void purgeShareCache();
    if (UPDATES_ON) void updateChecker.check(false);
  }, [phase]);

  // Listen for EAS OTA update state changes (the first check runs once the first screen is shown).
  useEffect(() => {
    if (!UPDATES_ON) return;
    return updateChecker.subscribe(() => {
      emitWebEvent('update_state', { state: updateChecker.getState() });
    });
  }, [emitWebEvent]);

  // Refresh active web queries and check for updates when the app returns to foreground.
  useEffect(() => {
    let previous = AppState.currentState;
    const sub = AppState.addEventListener('change', (nextState) => {
      if (previous !== 'active' && nextState === 'active') {
        emitWebEvent('app_foreground');
        emitWebEvent('push_state_changed');
        if (UPDATES_ON) {
          void updateChecker.check(false);
        }
      }
      previous = nextState;
    });
    return () => sub.remove();
  }, [emitWebEvent]);

  // Relay Android keyboard visibility so BottomNav hides cleanly under softwareKeyboardLayoutMode="resize".
  useEffect(() => {
    const showSub = Keyboard.addListener('keyboardDidShow', (e) => {
      // Edge-to-edge (Android 16): the window is not resized, so the keyboard's height is taken from the page.
      setKeyboardHeight(e.endCoordinates.height);
      emitWebEvent('keyboard_visibility', { open: true });
    });
    const hideSub = Keyboard.addListener('keyboardDidHide', () => {
      setKeyboardHeight(0);
      emitWebEvent('keyboard_visibility', { open: false });
    });
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [emitWebEvent]);

  // Listen for taps on push notifications (cold start and while open).
  useEffect(() => {
    let stop: (() => void) | null = null;
    let active = true;
    void listenForPushTaps((data) => {
      if (!active || data == null) return;
      pendingPushTapRef.current = data;
      flushPendingPushTap();
    }).then((cleanup) => {
      if (!active) {
        cleanup();
      } else {
        stop = cleanup;
      }
    });
    return () => {
      active = false;
      stop?.();
    };
  }, [flushPendingPushTap]);

  // Hardware Back button (D-122, D-127): always route through the web shell when ready,
  // and never close on a single accidental press.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (phase !== 'ready') {
        handleExitPress();
        return true;
      }
      if (backFallbackTimerRef.current) {
        clearTimeout(backFallbackTimerRef.current);
      }
      backFallbackTimerRef.current = setTimeout(() => {
        backFallbackTimerRef.current = null;
        handleExitPress();
      }, BACK_FALLBACK_TIMEOUT_MS);
      emitWebEvent('hardware_back');
      return true;
    });
    return () => {
      sub.remove();
      if (backFallbackTimerRef.current) {
        clearTimeout(backFallbackTimerRef.current);
        backFallbackTimerRef.current = null;
      }
    };
  }, [emitWebEvent, handleExitPress, phase]);

  const webViewSource = useMemo(() => ({ uri: initialUrl }), [initialUrl]);
  const injectedBeforeLoad = useMemo(() => buildBootstrapScript(), []);

  const handleRetry = useCallback(() => {
    setInitialUrl(latestTokenRef.current ? `${APP_ORIGIN}/` : `${APP_ORIGIN}/app/login`);
    coverEvent('retry');
    setWebViewKey((k) => k + 1);
  }, [coverEvent]);

  const enforceOriginFailsafe = useCallback(
    (url: string | undefined) => {
      if (!url || url === 'about:blank' || url.startsWith('chrome-error://')) return;
      if (phaseRef.current === 'error') return;
      if (!isAllowedBridgeOrigin(url, APP_ORIGIN)) {
        webViewRef.current?.stopLoading();
        handleRetry();
      }
    },
    [handleRetry],
  );

  const handleShouldStartLoad = useCallback((request: WebViewNavigation) => {
    const decision = classifyNavigationRequest(request.url, APP_ORIGIN);
    if (decision === 'allow') return true;
    if (decision === 'external') {
      void Linking.openURL(request.url).catch(() => {});
    }
    return false;
  }, []);

  const handleMessage = useCallback(
    async (event: WebViewMessageEvent) => {
      // Security boundary: ignore any message whose sender origin is not our exact APP_ORIGIN.
      if (!isAllowedBridgeOrigin(event.nativeEvent.url, APP_ORIGIN)) {
        return;
      }
      const msg = parseBridgeMessage(event.nativeEvent.data);
      if (!msg) {
        const rejectedId = extractBridgeRequestId(event.nativeEvent.data);
        if (rejectedId) {
          replyToWeb(rejectedId, false, undefined, 'Unsupported file type or payload.');
        }
        return;
      }

      if (msg.type === 'web_ready') {
        coverEvent('web_ready');
        return;
      }

      if (msg.type === 'back_result') {
        if (backFallbackTimerRef.current) {
          clearTimeout(backFallbackTimerRef.current);
          backFallbackTimerRef.current = null;
        }
        if (msg.payload.result === 'confirm_exit') {
          handleExitPress();
        }
        return;
      }

      if (msg.type === 'session_state') {
        sessionRef.current = {
          status: msg.payload.status,
          role: msg.payload.role,
          branchSlug: msg.payload.branchSlug,
          branchSlugs: msg.payload.branchSlugs,
          selectedBranchSlug: msg.payload.selectedBranchSlug,
        };
        flushPendingPushTap();
        return;
      }

      try {
        switch (msg.type) {
          case 'get_bootstrap': {
            replyToWeb(msg.id, true, {
              token: latestTokenRef.current,
              version: APP_VERSION,
              pushConfigured: Boolean(PUSH_PROJECT_ID),
              updatesEnabled: UPDATES_ON,
            });
            return;
          }

          case 'set_token': {
            latestTokenRef.current = msg.payload.token;
            await SecureStore.setItemAsync(SESSION_TOKEN_KEY, msg.payload.token);
            replyToWeb(msg.id, true, { ok: true });
            return;
          }

          case 'clear_token': {
            latestTokenRef.current = null;
            sessionRef.current = {
              status: 'signed_out',
              role: null,
              branchSlug: null,
              branchSlugs: [],
              selectedBranchSlug: null,
            };
            flushPendingPushTap();
            await SecureStore.deleteItemAsync(SESSION_TOKEN_KEY).catch(() => {});
            replyToWeb(msg.id, true, { ok: true });
            // Run Play Services sign-out and cache purge asynchronously so logout navigation never stalls.
            void signOutFromGoogleNative();
            void purgeShareCache();
            return;
          }

          case 'google_sign_in': {
            if (!GOOGLE_WEB_CLIENT_ID) {
              replyToWeb(msg.id, true, {
                status: 'error',
                message:
                  'Google sign-in is not set up for this build. Sign in with your Gmail and password.',
              });
              return;
            }
            try {
              const res = await signInWithGoogleNative(GOOGLE_WEB_CLIENT_ID);
              replyToWeb(msg.id, true, res);
            } catch (err) {
              const mapped = googleSignInErrorText(err);
              replyToWeb(msg.id, true, {
                status: 'error',
                message: mapped ?? 'Google sign-in failed. Try again or sign in with password.',
              });
            }
            return;
          }

          case 'push_status': {
            const status = await getNativePushStatus();
            replyToWeb(msg.id, true, status);
            return;
          }

          case 'push_request_token': {
            const result = await requestAndroidPushToken();
            replyToWeb(msg.id, true, result);
            return;
          }

          case 'push_save_state': {
            await savePushChoice(msg.payload.choice);
            if (typeof msg.payload.token === 'string' && msg.payload.token.length > 0) {
              await saveStoredPushToken(msg.payload.token);
            } else if (msg.payload.token === null) {
              await clearStoredPushToken();
            }
            replyToWeb(msg.id, true, { ok: true });
            emitWebEvent('push_state_changed');
            return;
          }

          case 'push_get_stored_token': {
            const token = await readStoredPushToken();
            replyToWeb(msg.id, true, { token });
            return;
          }

          case 'push_clear_stored_token': {
            await clearStoredPushToken();
            replyToWeb(msg.id, true, { ok: true });
            return;
          }

          case 'open_notification_settings': {
            await Linking.openSettings();
            replyToWeb(msg.id, true, { ok: true });
            return;
          }

          case 'update_info': {
            replyToWeb(msg.id, true, {
              enabled: UPDATES_ON,
              version: APP_VERSION,
              state: updateChecker.getState(),
            });
            return;
          }

          case 'update_check': {
            const state = await updateChecker.check(true);
            replyToWeb(msg.id, true, {
              enabled: UPDATES_ON,
              version: APP_VERSION,
              state,
            });
            return;
          }

          case 'update_restart': {
            replyToWeb(msg.id, true, { ok: true });
            await restartForUpdate();
            return;
          }

          case 'share_file': {
            await shareBase64File({
              fileName: msg.payload.fileName,
              mimeType: msg.payload.mimeType,
              base64: msg.payload.base64,
              title: msg.payload.title,
            });
            replyToWeb(msg.id, true, { ok: true });
            return;
          }

          case 'print_pdf': {
            await printBase64Pdf(msg.payload);
            replyToWeb(msg.id, true, { ok: true });
            return;
          }

          case 'print_html': {
            await printHtmlDocument(msg.payload.html);
            replyToWeb(msg.id, true, { ok: true });
            return;
          }
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Action failed.';
        replyToWeb(msg.id, false, undefined, message);
      }
    },
    [emitWebEvent, flushPendingPushTap, handleExitPress, replyToWeb, coverEvent],
  );

  return (
    <View style={styles.root}>
      <StatusBar style="light" />

      {/* Top safe-area inset matching the black TopBar and login banner */}
      <View style={{ height: insets.top, backgroundColor: '#111318' }} />

      <View style={styles.webContainer}>
        {phase !== 'booting' && (
          <WebView<object>
            key={webViewKey}
            ref={webViewRef}
            source={webViewSource}
            style={styles.webView}
            injectedJavaScriptBeforeContentLoaded={injectedBeforeLoad}
            onShouldStartLoadWithRequest={handleShouldStartLoad}
            onLoadStart={(e: { nativeEvent: { url?: string } }) => {
              enforceOriginFailsafe(e.nativeEvent.url);
            }}
            onNavigationStateChange={(nav: WebViewNavigation) => {
              enforceOriginFailsafe(nav.url);
            }}
            onMessage={(e: WebViewMessageEvent) => {
              void handleMessage(e);
            }}
            onLoadEnd={() => coverEvent('load_end')}
            onError={() => {
              setErrorText('No internet connection. Check your connection and try again.');
              coverEvent('load_failed');
            }}
            onHttpError={(syntheticEvent: { nativeEvent: { statusCode: number; url: string } }) => {
              const { statusCode, url } = syntheticEvent.nativeEvent;
              // Only replace the page with the native error overlay if the initial shell load itself fails.
              // Once ready, apps/web handles all /api/* 5xx errors inline with its own banners and toasts.
              if (
                phase !== 'ready' &&
                statusCode >= 500 &&
                isAllowedBridgeOrigin(url, APP_ORIGIN) &&
                !isApiSubresourceUrl(url, APP_ORIGIN)
              ) {
                setErrorText('The server could not be reached right now. Try again in a moment.');
                coverEvent('load_failed');
              }
            }}
            onRenderProcessGone={() => {
              handleRetry();
            }}
            javaScriptEnabled
            domStorageEnabled
            allowFileAccess={false}
            allowFileAccessFromFileURLs={false}
            allowUniversalAccessFromFileURLs={false}
            mixedContentMode="never"
            javaScriptCanOpenWindowsAutomatically={false}
            thirdPartyCookiesEnabled={false}
            setSupportMultipleWindows={false}
            allowsBackForwardNavigationGestures={false}
            overScrollMode="never"
            textZoom={100}
            androidLayerType="hardware"
            setBuiltInZoomControls
            setDisplayZoomControls={false}
            applicationNameForUserAgent={`PulikkalAndroid/${APP_VERSION}`}
          />
        )}

        {(phase === 'booting' || phase === 'loading') && (
          <View style={styles.overlayDark}>
            <Image source={SCHOOL_LOGO} style={[styles.logo, styles.logoAlone]} resizeMode="cover" />
            {coverSlow && (
              <View style={styles.coverLate}>
                <ActivityIndicator size="large" color="#D91E2A" style={styles.spinner} />
                <Text style={styles.brandSub}>Loading…</Text>
              </View>
            )}
          </View>
        )}

        {phase === 'error' && (
          <View style={styles.overlayDark}>
            <Image source={SCHOOL_LOGO} style={styles.logo} resizeMode="cover" />
            <Text style={styles.brandTitle}>PULIKKAL MOTOR</Text>
            <Text style={styles.errorBody}>{cover.error === 'timeout' ? SLOW_START_TEXT : errorText}</Text>
            <Pressable
              accessibilityRole="button"
              onPress={handleRetry}
              style={({ pressed }) => [styles.retryButton, pressed && styles.retryButtonPressed]}
            >
              <Text style={styles.retryButtonText}>Try again</Text>
            </Pressable>
            <Text style={styles.versionFoot}>v{APP_VERSION}</Text>
          </View>
        )}
      </View>

      {/* Bottom safe-area inset matching BottomNav surface so Android system navbar never covers tabs */}
      <View
        style={{
          // With the keyboard open this space is the keyboard, so the page's visible part ends above it (W4).
          height: Math.max(insets.bottom, keyboardHeight),
          backgroundColor: phase === 'ready' ? '#FFFFFF' : '#111318',
        }}
      />
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <WebViewShell />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#111318',
  },
  webContainer: {
    flex: 1,
    backgroundColor: '#F6F7F9',
  },
  webView: {
    flex: 1,
    backgroundColor: '#F6F7F9',
  },
  overlayDark: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: '#111318',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  logo: {
    width: 112,
    height: 112,
    borderRadius: 56,
    marginBottom: 20,
  },
  logoAlone: {
    marginBottom: 0,
  },
  coverLate: {
    position: 'absolute',
    top: '50%',
    left: 0,
    right: 0,
    marginTop: 84,
    alignItems: 'center',
  },
  spinner: {
    marginBottom: 16,
  },
  brandTitle: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: 1.4,
    marginBottom: 6,
  },
  brandSub: {
    color: '#9CA3AF',
    fontSize: 14,
  },
  errorBody: {
    color: '#E5E7EB',
    fontSize: 15,
    textAlign: 'center',
    lineHeight: 22,
    marginTop: 8,
    marginBottom: 24,
    maxWidth: 320,
  },
  retryButton: {
    backgroundColor: '#D91E2A',
    minHeight: 48,
    minWidth: 180,
    paddingHorizontal: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  retryButtonPressed: {
    opacity: 0.88,
  },
  retryButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },
  versionFoot: {
    color: '#6B7280',
    fontSize: 12,
    marginTop: 28,
  },
});
