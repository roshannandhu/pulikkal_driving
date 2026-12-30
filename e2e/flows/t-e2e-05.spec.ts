import { expect, test } from '@playwright/test';
import { watchErrors } from '../support';
import { startFlow } from './start';

test('T-E2E-05: instructor taps +1 then -1 with reason on A07; only Balance lines show ₹ (D-073, D-136)', async ({
  page,
}) => {
  const errors = watchErrors(page);
  await startFlow(page, 'instructor.a@test', '/b/pulikkal/my-students');

  await expect(page.getByRole('heading', { name: 'Students', level: 1 })).toBeVisible();
  // D-136: every current student of the branch; A07 (Vishnu Raj) was never Arun's.
  const a07 = page.getByTestId('my-student-7');
  await expect(a07.getByRole('button', { name: /\+1 class/i })).toBeVisible();

  // D-073: every ₹ on the page must be inside a "Balance ₹…" line
  const bodyText = await page.locator('#main-content').innerText();
  const rupeeLines = bodyText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.includes('₹'));
  for (const line of rupeeLines) {
    expect(line).toMatch(/^Balance ₹/);
  }

  const countBefore = await a07.locator('[role="progressbar"]').getAttribute('aria-valuenow');
  const beforeNum = Number(countBefore);

  await a07.getByRole('button', { name: /\+1 class/i }).click();
  await expect(async () => {
    const after = await a07.locator('[role="progressbar"]').getAttribute('aria-valuenow');
    expect(Number(after)).toBe(beforeNum + 1);
  }).toPass();

  // At 360 px the toast of +1 lies over A07's buttons, and a hovered toast never leaves: move away first.
  await page.mouse.move(0, 0);
  await expect(page.locator('[data-sonner-toast]')).toHaveCount(0);
  await a07.getByRole('button', { name: /−1|-1/ }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await dialog.getByLabel(/Reason/i).fill('Marked wrong student');
  await dialog.getByRole('button', { name: /Reduce/i }).click();

  await expect(async () => {
    const afterReduce = await a07.locator('[role="progressbar"]').getAttribute('aria-valuenow');
    expect(Number(afterReduce)).toBe(beforeNum);
  }).toPass();

  expect(errors).toEqual([]);
});
