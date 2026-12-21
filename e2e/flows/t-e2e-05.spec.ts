import { expect, test } from '@playwright/test';
import { watchErrors } from '../support';
import { startFlow } from './start';

test('T-E2E-05: instructor taps +1 then -1 with reason; only Balance lines show ₹ (D-073)', async ({
  page,
}) => {
  const errors = watchErrors(page);
  await startFlow(page, 'instructor.a@test', '/b/pulikkal/my-students');

  await expect(page.getByRole('heading', { name: /My students/i })).toBeVisible();
  await expect(page.getByRole('button', { name: /\+1 class/i }).first()).toBeVisible();

  // D-073: every ₹ on the page must be inside a "Balance ₹…" line
  const bodyText = await page.locator('#main-content').innerText();
  const rupeeLines = bodyText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.includes('₹'));
  for (const line of rupeeLines) {
    expect(line).toMatch(/^Balance ₹/);
  }

  const countBefore = await page
    .locator('[role="progressbar"]')
    .first()
    .getAttribute('aria-valuenow');
  const beforeNum = Number(countBefore);

  await page
    .getByRole('button', { name: /\+1 class/i })
    .first()
    .click();
  await expect(async () => {
    const after = await page.locator('[role="progressbar"]').first().getAttribute('aria-valuenow');
    expect(Number(after)).toBe(beforeNum + 1);
  }).toPass();

  await page.getByRole('button', { name: /−1|-1/ }).first().click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await dialog.getByLabel(/Reason/i).fill('Marked wrong student');
  await dialog.getByRole('button', { name: /Reduce/i }).click();

  await expect(async () => {
    const afterReduce = await page
      .locator('[role="progressbar"]')
      .first()
      .getAttribute('aria-valuenow');
    expect(Number(afterReduce)).toBe(beforeNum);
  }).toPass();

  expect(errors).toEqual([]);
});
