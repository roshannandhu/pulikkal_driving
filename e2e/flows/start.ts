import { expect, type Page } from '@playwright/test';
import { goInApp, signInBeforeLoad } from '../support';

interface MockWindow {
  __mock?: { set(values: Record<string, unknown>): unknown };
}

/**
 * Starts an end-to-end flow on mock mode with a fixed IST clock (2026-12-20 10:00 IST)
 * and the `seed` dataset (frontend-prompt.md F14-S01).
 */
export async function startFlow(
  page: Page,
  email: string | null,
  path?: string,
  data: 'seed' | 'demo' | 'empty' = 'seed',
): Promise<void> {
  await page.clock.install({ time: new Date('2026-12-20T04:30:00Z') });
  if (email) {
    await signInBeforeLoad(page, email);
  }
  await page.goto('/dev/mock');
  await page.waitForFunction(() => '__mock' in window);
  await page.evaluate((dataset) => {
    (window as unknown as MockWindow).__mock?.set({ data: dataset, speed: 'instant' });
  }, data);
  if (path) {
    await goInApp(page, path);
    await page.waitForLoadState('networkidle');
  }
}

/**
 * Signs out through the TopBar profile menu (>= 768 px) or BottomNav More drawer (< 768 px).
 */
export async function signOutInApp(page: Page): Promise<void> {
  const topbarAvatar = page.getByTestId('topbar-avatar-button');
  if (await topbarAvatar.isVisible()) {
    await topbarAvatar.click();
  } else {
    const moreBtn = page.getByTestId('bottom-nav').getByRole('button', { name: /More/i });
    await moreBtn.click();
    const drawer = page.getByTestId('drawer-sidebar');
    await expect(drawer).toBeVisible();
    await drawer.getByTestId('sidebar-user-button').click();
  }
  await page.getByRole('menuitem', { name: /Sign out/i }).click();
}
