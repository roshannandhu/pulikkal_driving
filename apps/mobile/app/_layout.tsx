import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';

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
    <QueryClientProvider client={queryClient}>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerTitle: 'Pulikkal Motor' }}>
        <Stack.Screen name="index" options={{ headerTitle: 'Pulikkal Motor' }} />
        <Stack.Screen name="dev-kit" options={{ headerTitle: 'Component kit' }} />
      </Stack>
    </QueryClientProvider>
  );
}
