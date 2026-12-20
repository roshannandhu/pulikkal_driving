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
    <main className="flex min-h-screen flex-col items-center justify-center bg-bg p-8 text-center">
      <div className="mb-7 h-28 w-28 overflow-hidden rounded-full">
        <img
          src="/brand/logo-256.webp"
          alt="Pulikkal Motor Driving School logo"
          width={112}
          height={112}
          className="h-full w-full object-cover"
        />
      </div>
      <h1 className="font-display text-[28px] font-bold uppercase tracking-[0.02em] text-text">
        Pulikkal Motor Driving School
      </h1>
      <p className="mt-2 text-sm text-text-secondary">Since 2011</p>
      <div
        className={`mt-6 rounded-sm border bg-surface px-4 py-2 text-sm shadow-xs ${
          healthQuery.isError
            ? 'border-red-border text-danger-text'
            : 'border-border text-text-secondary'
        }`}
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
      {
        path: '/dev/motion',
        lazy: async () => {
          const { MotionGalleryPage } = await import('../components/motion/gallery.page');
          return { Component: MotionGalleryPage };
        },
      },
      {
        path: '/dev/components',
        lazy: async () => {
          const { ComponentsGalleryPage } = await import('../components/ui/gallery.page');
          return { Component: ComponentsGalleryPage };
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
