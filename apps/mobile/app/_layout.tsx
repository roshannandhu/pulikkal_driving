import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { ReduceMotionProvider } from '../src/motion/reduce';
import { ToastProvider } from '../src/ui/Toast';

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
    <GestureHandlerRootView style={{ flex: 1 }}>
      <QueryClientProvider client={queryClient}>
        <ReduceMotionProvider>
          <ToastProvider>
            <StatusBar style="dark" />
            <Stack screenOptions={{ headerTitle: 'Pulikkal Motor' }}>
              <Stack.Screen name="index" options={{ headerTitle: 'Pulikkal Motor' }} />
              <Stack.Screen name="dev-kit" options={{ headerTitle: 'Component kit' }} />
            </Stack>
          </ToastProvider>
        </ReduceMotionProvider>
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}
