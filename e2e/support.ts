import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, type Page } from '@playwright/test';
import { USERS, type ScreenCase } from './screens';

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const AXE_SOURCE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');

/** Screenshots for the owner to look at. The folder is not committed. */
export const SCREENSHOT_DIR = path.resolve(here, '..', 'docs', 'reports', 'screens');

/** Session storage key under which the mock remembers the signed-in user (docs/17 §2.3, rule 7). */
const MOCK_USER_KEY = 'pm.mock.user';

interface MockWindow {
  __mock?: { set(values: Record<string, unknown>): unknown };
  axe?: {
    run(
      context: Document,
      options: Record<string, unknown>,
    ): Promise<{
      violations: {
        id: string;
        impact: string | null;
        help: string;
        nodes: { target: unknown[] }[];
      }[];
    }>;
  };
}

/** Collects script errors and console errors from the moment it is called. */
export function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(`page error: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console error: ${message.text()}`);
  });
  return errors;
}

/**
 * Signs a sample user in before the app starts, by setting what the mock remembers.
 * Against the real API (pnpm e2e, backend track) this is replaced by the local test sign-in route.
 */
export async function signInBeforeLoad(page: Page, email: string): Promise<void> {
  await page.addInitScript(
    ([key, value]) => {
      window.sessionStorage.setItem(key, value);
    },
    [MOCK_USER_KEY, email] as const,
  );
}

/** Moves to another address without reloading, so the mock keeps its data and its controls. */
export async function goInApp(page: Page, to: string): Promise<void> {
  await page.evaluate((target) => {
    const prevIdx = typeof window.history.state?.idx === 'number' ? window.history.state.idx : 0;
    const key = Math.random().toString(36).slice(2, 10);
    window.history.pushState({ usr: null, key, idx: prevIdx + 1 }, '', target);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }, to);
}

/**
 * Ticks a row of a list. On a phone the selection bar of the students list covers the lower half of
 * the screen once a row is ticked (five actions since D-106), and Playwright's own scrolling then lands
 * under it, so the row is first brought up under the top bar.
 */
export async function tickRow(page: Page, id: number): Promise<void> {
  const box = page.getByRole('checkbox', { name: new RegExp(`^Select row ${id}$`) });
  await box.evaluate((el) => {
    (el as HTMLElement).style.scrollMarginTop = '96px';
    el.scrollIntoView({ block: 'start' });
  });
  await box.click();
}

async function setMock(page: Page, values: Record<string, unknown>): Promise<void> {
  await page.evaluate((v) => {
    (window as unknown as MockWindow).__mock?.set(v);
  }, values);
}

/** Opens a screen as its user, with its data set, and waits until it has rendered. */
export async function openScreen(page: Page, screen: ScreenCase): Promise<void> {
  if (screen.as) {
    await signInBeforeLoad(page, USERS[screen.as]);
  }

  if ((screen.data && screen.data !== 'demo') || screen.state) {
    // The data set and the controls live in memory, so set them on a neutral page and then move
    // inside the app without a reload.
    await page.goto('/dev/mock');
    await page.waitForFunction(() => '__mock' in window);
    if (screen.data && screen.data !== 'demo') {
      await setMock(page, { data: screen.data });
    }
    if (screen.state === 'limit') {
      // The first request (the session check) answers with the daily limit.
      await setMock(page, { failNext: { on: 'load', code: 'SERVICE_LIMIT' } });
    }
    if (screen.state === 'offline') {
      // Load the app while online, so the session is known; then go offline and open the path.
      await goInApp(page, screen.as === 'owner' ? '/admin' : '/b/pulikkal');
      await expect(page.locator('#main-content h1').first()).toBeVisible();
      await setMock(page, { offline: true });
    }
    await goInApp(page, screen.path);
  } else {
    await page.goto(screen.path);
  }

  await expect(page.locator(screen.ready).first()).toBeVisible();
  // Let fonts and late queries settle before anything is measured.
  await page.evaluate(() => document.fonts.ready);
  await page.waitForLoadState('networkidle');
}

/** T-UI-01: the page does not scroll sideways. */
export async function expectNoSidewaysScroll(page: Page): Promise<void> {
  const size = await page.evaluate(() => ({
    content: document.documentElement.scrollWidth,
    window: window.innerWidth,
  }));
  expect
    .soft(size.content, 'T-UI-01: the page is wider than the window')
    .toBeLessThanOrEqual(size.window + 1);
}

/** T-UI-02: bottom navigation below 768 px, drawer from 768 to 1023 px, fixed sidebar from 1024 px. */
export async function expectFrameLayout(page: Page, width: number): Promise<void> {
  const bottomNav = page.getByTestId('bottom-nav');
  const sidebar = page.getByTestId('desktop-sidebar');
  const menuButton = page.getByLabel('Open navigation menu');

  if (width < 768) {
    await expect.soft(bottomNav, 'T-UI-02: bottom navigation on a phone').toBeVisible();
    await expect.soft(sidebar, 'T-UI-02: no fixed sidebar on a phone').toBeHidden();
  } else if (width < 1024) {
    await expect.soft(bottomNav, 'T-UI-02: no bottom navigation on a tablet').toBeHidden();
    await expect.soft(sidebar, 'T-UI-02: no fixed sidebar on a tablet').toBeHidden();
    await expect.soft(menuButton, 'T-UI-02: menu button on a tablet').toBeVisible();
  } else {
    await expect.soft(sidebar, 'T-UI-02: fixed sidebar on a desktop').toBeVisible();
    await expect.soft(bottomNav, 'T-UI-02: no bottom navigation on a desktop').toBeHidden();
    await expect.soft(menuButton, 'T-UI-02: no menu button on a desktop').toBeHidden();
  }
}

/**
 * T-UI-03: on a phone every control can be hit in an area of at least 44 × 44 px.
 * A control with a label is measured together with its label: the whole row is its hit area
 * (docs/07 §5.2, CMP-Checkbox). An area smaller than 44 px is then tested by asking the browser
 * what is under four points 21 px from its centre, so invisible padding added with a
 * pseudo-element counts (docs/07 §5.1, rule 5), and a neighbour lying over it does not.
 * Links inside a sentence are left out.
 */
export async function expectTouchTargets(page: Page): Promise<void> {
  const tooSmall = await page.evaluate(() => {
    const selector = [
      'button',
      '[role="button"]',
      'a[href]',
      'input:not([type="hidden"])',
      'select',
      'textarea',
      '[role="tab"]',
      '[role="switch"]',
      '[role="checkbox"]',
      '[role="radio"]',
      '[role="menuitem"]',
    ].join(',');

    const found: string[] = [];
    for (const el of Array.from(document.querySelectorAll<HTMLElement>(selector))) {
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') continue;
      if (el.closest('[aria-hidden="true"], [inert]')) continue;
      if (el.tagName === 'A' && style.display === 'inline') continue;

      el.scrollIntoView({ block: 'center', inline: 'center' });
      const box = el.getBoundingClientRect();
      // Nothing drawn, or drawn for screen readers only (a skip link, a file input behind its button).
      if (box.width <= 1 || box.height <= 1) continue;

      // A control with a label is hit anywhere on the label as well: a checkbox row, for example.
      const label =
        el.closest('label') ??
        (el.id ? document.querySelector<HTMLElement>(`label[for="${CSS.escape(el.id)}"]`) : null);
      const counts = (hit: Element | null) =>
        hit !== null && (hit === el || el.contains(hit) || (label !== null && label.contains(hit)));

      // An area passes when it is 44 px each way, or when the four points around its centre all
      // land on the control or its label.
      const passes = (left: number, top: number, right: number, bottom: number) => {
        const cx = (left + right) / 2;
        const cy = (top + bottom) / 2;
        const wideEnough =
          right - left >= 44 ||
          (counts(document.elementFromPoint(cx - 21, cy)) &&
            counts(document.elementFromPoint(cx + 21, cy)));
        const tallEnough =
          bottom - top >= 44 ||
          (counts(document.elementFromPoint(cx, cy - 21)) &&
            counts(document.elementFromPoint(cx, cy + 21)));
        return wideEnough && tallEnough;
      };
      // The control's own area (with any invisible padding), or else the control and its label together.
      if (passes(box.left, box.top, box.right, box.bottom)) continue;
      if (label) {
        const area = label.getBoundingClientRect();
        if (
          passes(
            Math.min(box.left, area.left),
            Math.min(box.top, area.top),
            Math.max(box.right, area.right),
            Math.max(box.bottom, area.bottom),
          )
        ) {
          continue;
        }
      }

      const name = (
        el.getAttribute('aria-label') ??
        el.textContent ??
        el.getAttribute('name') ??
        ''
      )
        .trim()
        .replace(/\s+/g, ' ')
        .slice(0, 40);
      found.push(
        `${el.tagName.toLowerCase()} "${name}" ${Math.round(box.width)}×${Math.round(box.height)}`,
      );
    }
    window.scrollTo(0, 0);
    return found;
  });

  expect.soft(tooSmall, 'T-UI-03: controls smaller than 44 × 44 px on a phone').toEqual([]);
}

/** T-UI-16: axe finds no serious or critical issue. */
export async function expectNoAxeIssues(page: Page): Promise<void> {
  await page.evaluate(AXE_SOURCE);
  const issues = await page.evaluate(async () => {
    const axe = (window as unknown as MockWindow).axe;
    if (!axe) return ['axe did not load'];
    const result = await axe.run(document, { resultTypes: ['violations'] });
    return result.violations
      .filter((v) => v.impact === 'serious' || v.impact === 'critical')
      .map(
        (v) =>
          `${v.id} (${v.impact}): ${v.help} → ${v.nodes
            .slice(0, 3)
            .map((n) => n.target.join(' '))
            .join(' | ')}`,
      );
  });
  expect.soft(issues, 'T-UI-16: axe found serious or critical issues').toEqual([]);
}

/** Saves a full-page picture for the owner. */
export async function saveScreenshot(page: Page, fileName: string): Promise<void> {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, fileName), fullPage: true });
}
