import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';
import { MotionProvider } from '../components/motion/MotionProvider';
import { Toaster } from '../components/ui/Toast';

export function AppProviders({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            retry: 1,
            refetchOnWindowFocus: false,
          },
        },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <MotionProvider>
        {children}
        <Toaster />
      </MotionProvider>
    </QueryClientProvider>
  );
}
