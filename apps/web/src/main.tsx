import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router';
import './styles/globals.css';
import { AppProviders, createAppQueryClient } from './app/providers';
import { registerUnauthenticatedRedirect, router } from './app/router';
import { preloadRoutesWhenIdle } from './lib/preload-routes';
import { persistQueries } from './lib/query-persist';
import { androidNotifyReady, hydrateAndroidBridge, isAndroidApp } from './lib/android';
import { reloadOnStaleChunk } from './lib/reload-on-stale-chunk';

reloadOnStaleChunk();

const MOCK_USER_STORAGE_KEY = 'pm.mock.user';

async function bootstrap() {
  if (import.meta.env.VITE_API_MODE === 'mock') {
    const { installMockApi } = await import('@pulikkal/mock-api');
    installMockApi({
      remember: {
        get() {
          try {
            return sessionStorage.getItem(MOCK_USER_STORAGE_KEY);
          } catch {
            return null;
          }
        },
        set(email) {
          try {
            if (email) {
              sessionStorage.setItem(MOCK_USER_STORAGE_KEY, email);
            } else {
              sessionStorage.removeItem(MOCK_USER_STORAGE_KEY);
            }
          } catch {
            // sessionStorage may be unavailable in restricted contexts
          }
        },
      },
    });
  }

  if (isAndroidApp()) {
    await hydrateAndroidBridge();
  }

  const queryClient = createAppQueryClient();
  // D-130: the first screens come from the copy kept on this device (not in mock mode, whose data is a demo).
  if (import.meta.env.VITE_API_MODE !== 'mock') persistQueries(queryClient);
  registerUnauthenticatedRedirect(queryClient);
  if (isAndroidApp()) {
    const { registerAndroidBridge } = await import('./lib/android-shell');
    registerAndroidBridge(router, queryClient);
  }

  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <AppProviders queryClient={queryClient}>
        <RouterProvider router={router} />
      </AppProviders>
    </StrictMode>,
  );

  // D-135: the other pages' scripts are fetched in the background, so opening a page never waits for its file.
  preloadRoutesWhenIdle(router.routes);

  // Two frames later the first screen is on the glass: the Android shell may take its start-up cover away.
  if (isAndroidApp()) {
    requestAnimationFrame(() => requestAnimationFrame(androidNotifyReady));
  }
}

void bootstrap();
