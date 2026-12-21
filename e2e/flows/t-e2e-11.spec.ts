import { expect, test } from '@playwright/test';
import { goInApp, watchErrors } from '../support';
import { startFlow } from './start';
import { switchUser } from './users';

test('T-E2E-11: link a number by QR, remind a student, then open the message in WhatsApp', async ({
  page,
}) => {
  const errors = watchErrors(page);
  await startFlow(page, 'owner@test', '/admin/whatsapp');

  // The owner links the number again. The mock stands in for the fake gateway: the number is
  // connected 8 seconds after the request, and the dialog then says "Linked to".
  await page.getByRole('button', { name: 'Link again' }).first().click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText(/Linked to/i)).toBeVisible({ timeout: 20_000 });
  await page.keyboard.press('Escape');

  // Staff queues a balance reminder for the first student who owes money.
  await switchUser(page, 'staff.a@test');
  await goInApp(page, '/b/pulikkal/dues');
  await page.getByRole('button', { name: 'Remind', exact: true }).first().click();

  // The message log shows the queued message, with its status and the WhatsApp action.
  await goInApp(page, '/b/pulikkal/whatsapp');
  await expect(page.getByText(/Waiting/i).first()).toBeVisible();

  // "Open in WhatsApp" opens the message's wa.me link in a new window. The window is stubbed, so
  // the link is read without leaving the test page.
  await page.evaluate(() => {
    const opened: string[] = [];
    (window as unknown as { __opened: string[] }).__opened = opened;
    window.open = ((url?: string | URL) => {
      opened.push(String(url));
      return null;
    }) as typeof window.open;
  });
  await page.getByRole('button', { name: 'Open in WhatsApp' }).first().click();
  const opened = await page.evaluate(() => (window as unknown as { __opened: string[] }).__opened);
  expect(opened).toHaveLength(1);
  expect(opened[0]).toMatch(/^https:\/\/wa\.me\/91/);

  expect(errors).toEqual([]);
});
