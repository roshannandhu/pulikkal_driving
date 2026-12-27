import { colors, space, typeScale } from '@pulikkal/shared/tokens';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { api, bootstrapSession } from '../src/api';
import {
  onlineState,
  useIsOffline,
  useIsServiceLimit,
  useOnlineMonitor,
} from '../src/lib/online';
import { ReduceMotionProvider } from '../src/motion/reduce';
import { useSession } from '../src/session';
import { Banner } from '../src/ui/Banner';
import { Button } from '../src/ui/Button';
import { ToastProvider } from '../src/ui/Toast';
import { fontFamily } from '../src/ui/fonts';

function AppShell({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const session = useSession();
  const isOffline = useIsOffline();
  const isServiceLimit = useIsServiceLimit();

  useEffect(() => {
    void bootstrapSession();
  }, []);

  useEffect(() => {
    if (session.status === 'signed_out') {
      queryClient.clear();
    }
  }, [queryClient, session.status]);

  const checkHealth = useCallback(() => api.epAuth06(), []);
  const handleRecovered = useCallback(() => {
    void queryClient.invalidateQueries();
  }, [queryClient]);

  useOnlineMonitor(checkHealth, handleRecovered);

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
