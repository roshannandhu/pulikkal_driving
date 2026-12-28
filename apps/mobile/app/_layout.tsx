import { colors, space, typeScale } from '@pulikkal/shared/tokens';
import { focusManager, QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { Stack, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { api, bootstrapSession } from '../src/api';
import { UPDATES_ON, updateChecker } from '../src/lib/app-update-native';
import { resetToRoute } from '../src/lib/back-navigation';
import { useHardwareBack } from '../src/lib/use-hardware-back';
import {
  onlineState,
  useIsOffline,
  useIsServiceLimit,
  useOnlineMonitor,
} from '../src/lib/online';
import { decidePushTap } from '../src/lib/push';
import { listenForPushTaps } from '../src/lib/push-native';
import { ReduceMotionProvider } from '../src/motion/reduce';
import { ForcedPasswordSheet } from '../src/screens/ForcedPasswordSheet';
import { PushPrompt } from '../src/screens/PushPrompt';
import { setSelectedBranch, useSession } from '../src/session';
import { Banner } from '../src/ui/Banner';
import { Button } from '../src/ui/Button';
import { ToastProvider } from '../src/ui/Toast';
import { fontFamily } from '../src/ui/fonts';

function AppShell({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const session = useSession();
  const isOffline = useIsOffline();
  // D-119: the data of a tapped notification, kept until the session is known.
  const [pushTap, setPushTap] = useState<{ data: unknown } | null>(null);
  const isServiceLimit = useIsServiceLimit();

  useEffect(() => {
    void bootstrapSession();
  }, []);

  useEffect(() => {
    if (session.status === 'signed_out') {
      queryClient.clear();
    }
  }, [queryClient, session.status]);

  // D-118: check for an update on launch and on every return to the foreground (once an hour at most).
  // The update is downloaded in the background and used from the next cold start; nothing reloads here.
  useEffect(() => {
    if (!UPDATES_ON) return;
    void updateChecker.check(false);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void updateChecker.check(false);
    });
    return () => sub.remove();
  }, []);

  // docs/10 section 9: queries are read again when the app returns to the front (stale ones only, 30 s).
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      focusManager.setFocused(state === 'active');
    });
    return () => sub.remove();
  }, []);

  // D-119: a tap on a notification. Without a project ID nothing is listened to.
  useEffect(() => {
    let stop: (() => void) | null = null;
    let live = true;
    void listenForPushTaps((data) => setPushTap({ data }))
      .then((remove) => {
        if (live) stop = remove;
        else remove();
      })
      .catch(() => {});
    return () => {
      live = false;
      stop?.();
    };
  }, []);

  useEffect(() => {
    if (!pushTap) return;
    const decision = decidePushTap(pushTap.data, {
      status: session.status,
      role: session.user?.role,
      branchSlug: session.user?.branch_slug ?? null,
      branchSlugs: session.branches.map((b) => b.slug),
      selectedBranchSlug: session.selectedBranchSlug,
    });
    if (decision.action === 'wait') return;
    setPushTap(null);
    if (decision.action !== 'open') return;
    void (async () => {
      if (decision.selectBranch) {
        // The same steps as the Super Admin's own branch switch (MOB-ADMIN-OVERVIEW).
        queryClient.removeQueries({ queryKey: ['b'] });
        await setSelectedBranch(decision.selectBranch);
        resetToRoute(router, '/(staff)/(tabs)');
      }
      router.push(decision.path as never);
    })();
  }, [pushTap, queryClient, router, session]);

  const checkHealth = useCallback(() => api.epAuth06(), []);
  const handleRecovered = useCallback(() => {
    void queryClient.invalidateQueries();
  }, [queryClient]);

  useOnlineMonitor(checkHealth, handleRecovered);
  useHardwareBack(); // D-122: the one hardware Back rule

  if (isServiceLimit) {
    return (
      <View style={styles.limitScreen}>
        <Text style={styles.limitText} maxFontSizeMultiplier={1.3}>
          The system has reached today&apos;s free usage limit. Contact the owner.
        </Text>
        <Button
          label="Retry"
          variant="primary"
          onPress={() => {
            onlineState.resetServiceLimit();
            void queryClient.invalidateQueries();
          }}
        />
      </View>
    );
  }

  return (
    <View style={styles.shell}>
      {isOffline ? (
        <SafeAreaView edges={['top']} style={styles.bannerSafe}>
          <Banner message="No internet connection" tone="danger" />
        </SafeAreaView>
      ) : null}
      <View style={styles.content}>{children}</View>
      <PushPrompt />
      <ForcedPasswordSheet />
    </View>
  );
}

export default function RootLayout() {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            retry: 1,
          },
          mutations: {
            retry: 0,
            networkMode: 'always',
          },
        },
      }),
  );

  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <ReduceMotionProvider>
            <ToastProvider>
              <StatusBar style="light" />
              <AppShell>
                <Stack screenOptions={{ headerShown: false }}>
                  <Stack.Screen name="index" />
                  <Stack.Screen name="login" />
                  <Stack.Screen name="forgot-password" />
                  <Stack.Screen
                    name="dev-kit"
                    options={{
                      headerShown: true,
                      headerTitle: 'Component kit',
                    }}
                  />
                  <Stack.Screen name="(admin)" />
                  <Stack.Screen name="(staff)" />
                  <Stack.Screen name="(instructor)" />
                  <Stack.Screen name="(vehicle)" />
                </Stack>
              </AppShell>
            </ToastProvider>
          </ReduceMotionProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  shell: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  bannerSafe: {
    backgroundColor: colors.red,
  },
  content: {
    flex: 1,
  },
  limitScreen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: space[6],
    gap: space[4],
    backgroundColor: colors.bg,
  },
  limitText: {
    fontFamily: fontFamily.sansSemiBold,
    fontSize: typeScale.cardTitle.sizePhone,
    fontWeight: '600',
    color: colors.text,
    textAlign: 'center',
  },
});
