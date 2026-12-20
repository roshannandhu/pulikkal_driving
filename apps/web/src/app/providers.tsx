import { ApiError } from '@pulikkal/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';
import { MotionProvider } from '../components/motion/MotionProvider';
import { Toaster } from '../components/ui/Toast';
import { AppStatusBridge } from '../lib/app-status';

export function createAppQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        refetchOnWindowFocus: false,
        retry: (failureCount, error) => {
          // Never auto-retry server answers; retry network failures up to 2 times (docs/09 §2.3).
          if (error instanceof ApiError) return false;
          return failureCount < 2;
        },
      },
      mutations: {
        retry: false,
      },
    },
  });
}

export function AppProviders({
  children,
  queryClient: providedClient,
}: {
  children: ReactNode;
  queryClient?: QueryClient;
}) {
  const [queryClient] = useState(() => providedClient ?? createAppQueryClient());

  return (
    <QueryClientProvider client={queryClient}>
      <MotionProvider>
        <AppStatusBridge>{children}</AppStatusBridge>
        <Toaster />
      </MotionProvider>
    </QueryClientProvider>
  );
}
