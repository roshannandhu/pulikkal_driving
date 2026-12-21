import { expect, test } from '@playwright/test';
import { goInApp, watchErrors } from '../support';
import { signOutInApp, startFlow } from './start';

test('T-E2E-01: sign in as staff, view dashboard, sign out, redirect back to login', async ({
  page,
}) => {
  const errors = watchErrors(page);
  await startFlow(page, null, '/b/pulikkal/login');

  const form = page.getByTestId('local-sign-in-panel');
  await expect(form).toBeVisible();
  await form.getByLabel('Sign in as').selectOption('staff.a@test');
  await form.getByRole('button', { name: 'Sign in' }).click();

  await expect(page).toHaveURL(/\/b\/pulikkal\/?$/);
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
  await expect(page.getByText('Fee income')).toBeVisible();

  await signOutInApp(page);
  await expect(page).toHaveURL(/\/b\/pulikkal\/login/);

  await goInApp(page, '/b/pulikkal/students');
  await expect(page).toHaveURL(/\/b\/pulikkal\/login/);
  expect(errors).toEqual([]);
});
