import { colors } from '@pulikkal/shared/tokens';
import { useQuery } from '@tanstack/react-query';
import { type RouteObject, createBrowserRouter } from 'react-router';
import { api } from '../lib/api';

function PlaceholderPage() {
  const healthQuery = useQuery({
    queryKey: ['health'],
    queryFn: () => api.epAuth06(),
    retry: false,
  });

  return (
    <main
      className="flex min-h-screen flex-col items-center justify-center p-8 text-center"
      style={{ backgroundColor: colors.bg }}
    >
      <div className="mb-7 h-28 w-28 overflow-hidden rounded-full">
        <img
          src="/brand/logo-256.webp"
          alt="Pulikkal Motor Driving School logo"
          width={112}
          height={112}
          className="h-full w-full object-cover"
        />
      </div>
      <h1 className="text-2xl font-bold tracking-tight" style={{ color: colors.text }}>
        Pulikkal Motor Driving School
      </h1>
      <p className="mt-2 text-sm" style={{ color: colors.textSecondary }}>
        Since 2011
      </p>
      <div
        className="mt-6 rounded-lg border px-4 py-2 text-sm"
        style={{
          backgroundColor: colors.surface,
          borderColor: healthQuery.isError ? colors.redBorder : colors.border,
          color: healthQuery.isError ? colors.dangerText : colors.textSecondary,
        }}
        role="status"
      >
        {healthQuery.isPending && 'Checking server connection…'}
        {healthQuery.isSuccess && `Server answered · ${healthQuery.data.time}`}
        {healthQuery.isError &&
          `Could not reach the server: ${healthQuery.error instanceof Error ? healthQuery.error.message : 'Request failed.'}`}
      </div>
    </main>
  );
}

const isDevOrMock = import.meta.env.DEV || import.meta.env.VITE_API_MODE === 'mock';

const devRoutes: RouteObject[] = isDevOrMock
  ? [
      {
        path: '/dev',
        lazy: async () => {
          const { DevPlaceholderPage } = await import('../dev/dev-placeholder.page');
          return { Component: DevPlaceholderPage };
        },
      },
    ]
  : [];

export const router = createBrowserRouter([
  {
    path: '/',
    element: <PlaceholderPage />,
  },
  ...devRoutes,
]);
