import { controls, installMockApi, type MockDataSet } from '@pulikkal/mock-api';
import { render } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, vi } from 'vitest';
import { AppProviders, createAppQueryClient } from './app/providers';
import { buildRoutes } from './app/router';
import { toast } from './components/ui/Toast';
import { appStatus } from './lib/app-status';

let currentMockEmail: string | null = null;

export function setupMockApp(data: MockDataSet = 'demo'): void {
  const originalFetch = globalThis.fetch;
  const OriginalRequest = globalThis.Request;

  beforeEach(() => {
    if (typeof globalThis.ResizeObserver === 'undefined') {
      globalThis.ResizeObserver = class ResizeObserver {
        observe() {}
        unobserve() {}
        disconnect() {}
      };
    }
    if (typeof Element !== 'undefined' && !Element.prototype.scrollIntoView) {
      Element.prototype.scrollIntoView = function scrollIntoView() {};
    }
    // Node 24 undici Request rejects jsdom's AbortSignal inside React Router 7 createMemoryRouter.
    globalThis.Request = class PatchedRequest extends OriginalRequest {
      constructor(input: RequestInfo | URL, init?: RequestInit) {
        if (init && 'signal' in init) {
          const { signal: _sig, ...rest } = init;
          super(input, rest);
        } else {
          super(input, init);
        }
      }
    };
    currentMockEmail = null;
    localStorage.clear();
    appStatus.resetForTests(false);
    controls.set({ data, speed: 'instant', offline: false, failNext: null });
    controls.reset();
    installMockApi({
      remember: {
        get: () => currentMockEmail,
        set: (email) => {
          currentMockEmail = email;
        },
      },
    });
  });

  afterEach(() => {
    toast.dismiss();
    globalThis.Request = OriginalRequest;
    globalThis.fetch = originalFetch;
    appStatus.resetForTests(false);
    vi.restoreAllMocks();
  });
}

export function renderAt(path: string, userEmail: string | null = null) {
  currentMockEmail = userEmail;
  installMockApi({
    remember: {
      get: () => currentMockEmail,
      set: (email) => {
        currentMockEmail = email;
      },
    },
  });
  // The API client reads X-Branch from window.location; keep it in step with the memory router.
  window.history.pushState({}, '', path);
  const queryClient = createAppQueryClient();
  const router = createMemoryRouter(buildRoutes(), { initialEntries: [path] });

  const utils = render(
    <AppProviders queryClient={queryClient}>
      <RouterProvider router={router} />
    </AppProviders>,
  );

  return { ...utils, router, queryClient };
}
