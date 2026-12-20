import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router';
import './main.css';
import { AppProviders } from './app/providers';
import { router } from './app/router';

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

  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <AppProviders>
        <RouterProvider router={router} />
      </AppProviders>
    </StrictMode>,
  );
}

void bootstrap();
