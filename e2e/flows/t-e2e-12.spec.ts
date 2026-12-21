import { expect, test } from '@playwright/test';
import { watchErrors } from '../support';
import { startFlow } from './start';

test('T-E2E-12: staff of pulikkal is sent home from another branch, and a call for another branch is refused', async ({
  page,
}) => {
  const errors = watchErrors(page);
  await startFlow(page, 'staff.a@test', '/b/branch2/students');

  // The browser lands on the staff member's own branch and shows no code of the other branch.
  await page.waitForURL(/\/b\/pulikkal\/?$/);
  await expect(page.getByText(/PM2-\d{5}/)).toHaveCount(0);

  // A call from the page that names the other branch is refused by the server.
  const answer = await page.evaluate(async () => {
    const res = await fetch('/api/students', { headers: { 'X-Branch': 'branch2' } });
    return { status: res.status, body: (await res.json()) as { error: { code: string } } };
  });
  expect(answer.status).toBe(403);
  expect(answer.body.error.code).toBe('BRANCH_FORBIDDEN');

  expect(errors).toEqual([]);
});
