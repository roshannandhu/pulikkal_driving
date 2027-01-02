import { expect, test } from '@playwright/test';
import { goInApp, watchErrors } from '../support';
import { startFlow } from './start';
import { switchUser } from './users';

test('T-E2E-14: owner edits a template and sees the preview; staff changes the class defaults; a new student gets the new class count', async ({
  page,
}) => {
  const errors = watchErrors(page);
  await startFlow(page, 'owner@test', '/b/pulikkal/whatsapp/templates');

  // The owner picks the Welcome template, adds a marker to its text, and sees the preview change.
  await page
    .getByRole('button', { name: /^Welcome/ })
    .first()
    .click();
  const text = page.getByLabel('Message text');
  const original = await text.inputValue();
  await text.fill(`${original} [flow-14]`);
  await expect(page.getByText('[flow-14]').first()).toBeVisible({ timeout: 5_000 });
  await page.getByRole('button', { name: 'Save', exact: true }).first().click();
  await expect(page.getByText(/Saved/i).first()).toBeVisible();

  // Staff changes the number of classes for new students who take classes.
  await switchUser(page, 'staff.a@test');
  await goInApp(page, '/b/pulikkal/settings');
  // D-147: road classes; the 5 ground classes of the defaults stay, so 35 in all.
  await page.getByLabel('Road classes').fill('30');
  // The card's own Save: the nearest box around its heading that holds a Save button.
  await page
    .getByRole('heading', { name: 'Classes for new students who take classes' })
    .locator('xpath=ancestor::div[.//button[normalize-space()="Save"]][1]')
    .getByRole('button', { name: 'Save', exact: true })
    .click();
  await expect(page.getByText(/Saved/i).first()).toBeVisible();

  // A student of a type with classes added afterwards starts with the new count. The form opens on
  // Learning + Licence (D-090).
  await goInApp(page, '/b/pulikkal/students?new=1');
  await expect(
    page.getByRole('dialog').getByRole('radio', { name: 'Learning + Licence' }),
  ).toBeChecked();
  await page.getByLabel(/^Name/).fill('Flow Fourteen');
  await page.getByLabel(/WhatsApp number/i).fill('9847077777');
  await page.getByRole('dialog').getByRole('radio', { name: 'Male' }).first().click();
  await page.getByLabel(/Date of birth/).fill('2004-05-14');
  await page.getByRole('button', { name: 'Save student' }).click();
  await expect(page).toHaveURL(/\/b\/pulikkal\/students\/\d+/);
  await expect(page.getByText(/\b0\s*\/\s*35\b/).first()).toBeVisible();

  expect(errors).toEqual([]);
});
