import { expect, test } from '@playwright/test';
import { SCREENS, SIZES } from './screens';
import {
  expectFrameLayout,
  expectNoAxeIssues,
  expectNoSidewaysScroll,
  expectTouchTargets,
  openScreen,
  saveScreenshot,
  watchErrors,
} from './support';

/**
 * Scripted screen check (docs/13 §8): every screen of e2e/screens.ts at every width.
 * It covers T-UI-01 (no sideways scroll), T-UI-02 (layout mode of the app frame),
 * T-UI-03 (touch targets on phones) and T-UI-16 (axe), and saves a picture of each screen.
 * What it cannot judge (does it look right, long content, keyboard order, the states) stays with
 * the owner's eyes and the component tests.
 */
for (const screen of SCREENS) {
  for (const size of SIZES) {
    test(`${screen.id} ${screen.name} @ ${size.width}px`, async ({ page }) => {
      const errors = watchErrors(page);
      await page.setViewportSize({ width: size.width, height: size.height });
      await openScreen(page, screen);

      await saveScreenshot(page, `${screen.id}-${screen.name}-${size.width}.png`);

      await expectNoSidewaysScroll(page);
      if (screen.frame) await expectFrameLayout(page, size.width);
      if (size.width < 768 && screen.touch !== false) await expectTouchTargets(page);
      await expectNoAxeIssues(page);
      expect.soft(errors, 'errors in the browser while the screen was open').toEqual([]);
    });
  }
}
