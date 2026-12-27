import { expect, test } from '@playwright/test';
import { goInApp, signInBeforeLoad, watchErrors } from '../support';
import { signOutInApp, startFlow } from './start';

function backControl(page: import('@playwright/test').Page) {
  return page
    .locator('main')
    .getByRole('button', { name: /^Back(\b|$)/i })
    .first();
}

async function openAlerts(page: import('@playwright/test').Page) {
  const buttons = page.getByRole('button', { name: /Alerts/i });
  const count = await buttons.count();
  for (let i = 0; i < count; i += 1) {
    const candidate = buttons.nth(i);
    if (await candidate.isVisible()) {
      await candidate.click();
      return;
    }
  }
  throw new Error('No visible Alerts button found');
}

test.describe('Back navigation (D-114)', () => {
  test('dashboard alert -> target & student profile -> Back returns to dashboard', async ({
    page,
  }) => {
    const errors = watchErrors(page);
    await startFlow(page, 'staff.a@test', '/b/pulikkal');
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();

    // Open Alerts drawer from dashboard; browser Back closes drawer without leaving dashboard
    await openAlerts(page);
    const drawer = page.getByRole('dialog');
    await expect(drawer).toBeVisible();
    await page.goBack();
    await expect(drawer).toBeHidden();
    await expect(page).toHaveURL(/\/b\/pulikkal$/);

    // Re-open Alerts drawer and follow the first linked alert (dues with test_within_days=7)
    await openAlerts(page);
    await expect(page.getByRole('dialog')).toBeVisible();
    const alertButton = page.getByRole('dialog').locator('ul button:not([disabled])').first();
    await expect(alertButton).toBeVisible();
    await alertButton.click();
    await expect(page).not.toHaveURL(/\/b\/pulikkal\/?$/);
    const alertTargetUrl = new URL(page.url());
    const alertTargetPathAndSearch = alertTargetUrl.pathname + alertTargetUrl.search;

    // Follow a student from the alert target -> profile -> on-screen Back returns to alert target (keeping query!)
    const studentFromAlert = page.locator('main a[href^="/b/pulikkal/students/"]').first();
    await expect(studentFromAlert).toBeVisible();
    await studentFromAlert.click();
    await expect(page).toHaveURL(/\/b\/pulikkal\/students\/\d+/);
    await expect(backControl(page)).toBeVisible();
    await backControl(page).click();
    await expect(page).toHaveURL(
      new RegExp(`${alertTargetPathAndSearch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`),
    );

    // Browser Back from the alert target returns to dashboard
    await page.goBack();
    await expect(page).toHaveURL(/\/b\/pulikkal$/);

    // Dashboard test list -> student profile -> on-screen Back returns to dashboard (not fixed /students)
    const testStudentLink = page.locator('main a[href^="/b/pulikkal/students/"]').first();
    await expect(testStudentLink).toBeVisible();
    await testStudentLink.click();
    await expect(page).toHaveURL(/\/b\/pulikkal\/students\/\d+/);
    await expect(backControl(page)).toBeVisible();
    await backControl(page).click();
    await expect(page).toHaveURL(/\/b\/pulikkal$/);
    expect(errors).toEqual([]);
  });

  test('Students list with a filter -> student profile -> on-screen Back & browser Back keep the filter', async ({
    page,
  }) => {
    const errors = watchErrors(page);
    await startFlow(page, 'staff.a@test', '/b/pulikkal/students?stage=learners_passed');
    await expect(page).toHaveURL(/\/b\/pulikkal\/students\?stage=learners_passed/);

    const firstItem = page.locator('main tbody tr, main [role="listitem"]').first();
    await expect(firstItem).toBeVisible();
    await firstItem.click();
    await expect(page).toHaveURL(/\/b\/pulikkal\/students\/\d+/);

    // On-screen Back returns to filtered list with ?stage=learners_passed kept
    await expect(backControl(page)).toBeVisible();
    await backControl(page).click();
    await expect(page).toHaveURL(/\/b\/pulikkal\/students\?stage=learners_passed/);

    // Browser Back also keeps the filter
    await page.locator('main tbody tr, main [role="listitem"]').first().click();
    await expect(page).toHaveURL(/\/b\/pulikkal\/students\/\d+/);
    await page.goBack();
    await expect(page).toHaveURL(/\/b\/pulikkal\/students\?stage=learners_passed/);
    expect(errors).toEqual([]);
  });

  test('Groups -> group detail -> student profile -> Back -> Groups; profile -> group chip -> Back', async ({
    page,
  }) => {
    const errors = watchErrors(page);
    await startFlow(page, 'staff.a@test', '/b/pulikkal/groups');
    await expect(page.getByRole('heading', { name: 'Groups' })).toBeVisible();

    // Open Girls group (id 2, which has members in "To add" on both phone and desktop)
    const girlsOpenBtn = page.locator('main').getByRole('button', { name: 'Open' }).nth(1);
    await expect(girlsOpenBtn).toBeVisible();
    await girlsOpenBtn.click();
    await expect(page).toHaveURL(/\/b\/pulikkal\/groups\/2$/);

    // Click a student inside the group -> profile -> Back returns to Group 2 (not /students)
    const studentInGroup = page.locator('main a[href^="/b/pulikkal/students/"]').first();
    await expect(studentInGroup).toBeVisible();
    await studentInGroup.click();
    await expect(page).toHaveURL(/\/b\/pulikkal\/students\/\d+/);
    await expect(backControl(page)).toBeVisible();
    await backControl(page).click();
    await expect(page).toHaveURL(/\/b\/pulikkal\/groups\/2$/);

    // Back from group detail returns to /groups
    await expect(backControl(page)).toBeVisible();
    await backControl(page).click();
    await expect(page).toHaveURL(/\/b\/pulikkal\/groups$/);

    // Student 2 profile -> group chip -> Group 1 -> Back returns to Student 2 profile (not /groups)
    await goInApp(page, '/b/pulikkal/students/2');
    await expect(page).toHaveURL(/\/b\/pulikkal\/students\/2$/);
    const groupChip = page.locator('main a[href^="/b/pulikkal/groups/"]').first();
    await expect(groupChip).toBeVisible();
    await groupChip.click();
    await expect(page).toHaveURL(/\/b\/pulikkal\/groups\/1$/);
    await expect(backControl(page)).toBeVisible();
    await backControl(page).click();
    await expect(page).toHaveURL(/\/b\/pulikkal\/students\/2$/);
    expect(errors).toEqual([]);
  });

  test('enrol student -> save -> Back does not return to the form; dialog closes on Back first', async ({
    page,
  }) => {
    const errors = watchErrors(page);
    await startFlow(page, 'staff.a@test', '/b/pulikkal');
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();

    // Opening a dialog on filtered Students does not mutate URL; browser Back closes dialog without leaving Students
    await goInApp(page, '/b/pulikkal/students?stage=enrolled');
    await expect(page.getByRole('heading', { name: 'Students' })).toBeVisible();
    await page.locator('main').getByRole('button', { name: /Add student/i }).first().click();
    const studentsDialog = page.getByRole('dialog');
    await expect(studentsDialog).toBeVisible();
    await expect(page).toHaveURL(/\/b\/pulikkal\/students\?stage=enrolled$/);
    await page.goBack();
    await expect(studentsDialog).toBeHidden();
    await expect(page).toHaveURL(/\/b\/pulikkal\/students\?stage=enrolled$/);

    // Dashboard -> Add student (/students?new=1) -> Save -> Back returns to Dashboard (never returns to finished form)
    await goInApp(page, '/b/pulikkal');
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
    await page.locator('main').getByRole('button', { name: /Add student/i }).first().click();
    await expect(page).toHaveURL(/\/b\/pulikkal\/students\?new=1/);

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByLabel(/^Name/i).fill('Back Test Student');
    await dialog.getByLabel(/WhatsApp/i).fill('9847777666');
    await dialog.getByRole('radio', { name: /^Male$/i }).click();
    await dialog.getByLabel(/Date of birth/i).fill('2001-03-15');
    await dialog.getByRole('button', { name: /Save/i }).click();

    await expect(page).toHaveURL(/\/b\/pulikkal\/students\/\d+/);
    await expect(page.getByRole('heading', { name: 'Back Test Student' })).toBeVisible();

    await page.goBack();
    await expect(page).toHaveURL(/\/b\/pulikkal$/);
    await expect(page.getByRole('dialog')).toBeHidden();
    expect(errors).toEqual([]);
  });

  test('login -> Back does not return to login; logout -> Back shows login, not a signed-in page', async ({
    page,
  }) => {
    const errors = watchErrors(page);
    await page.clock.install({ time: new Date('2026-12-20T04:30:00Z') });
    await page.goto('/b/pulikkal/login');

    const form = page.getByTestId('local-sign-in-panel');
    await expect(form).toBeVisible();
    await form.getByLabel('Sign in as').selectOption('staff.a@test');
    await form.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/b\/pulikkal\/?$/);
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();

    // Back after login must NOT return to /login (login entry was replaced; Back leaves to pre-app about:blank)
    await page.goBack();
    await expect(page).not.toHaveURL(/\/login/);

    // Return to signed-in app, visit Students, then sign out
    await page.goForward();
    await expect(page).toHaveURL(/\/b\/pulikkal\/?$/);
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
    await goInApp(page, '/b/pulikkal/students');
    await expect(page.getByRole('heading', { name: 'Students' })).toBeVisible();
    await signOutInApp(page);
    await expect(page).toHaveURL(/\/login/);

    // Back after logout must show login, never a signed-in page
    await page.goBack();
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeHidden();
    await expect(page.getByRole('heading', { name: 'Students' })).toBeHidden();

    // Role switch safety: Owner visits /admin/users, signs out, Staff signs in -> Back never opens /admin/users
    await page.goto('/admin/login');
    const ownerForm = page.getByTestId('local-sign-in-panel');
    await expect(ownerForm).toBeVisible();
    await ownerForm.getByLabel('Sign in as').selectOption('owner@test');
    await ownerForm.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/admin\/?$/);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await goInApp(page, '/admin/users');
    await expect(page).toHaveURL(/\/admin\/users$/);
    await expect(page.getByRole('heading', { name: /Users/i })).toBeVisible();
    await signOutInApp(page);
    await expect(page).toHaveURL(/\/login/);

    await page.goto('/b/pulikkal/login');
    const staffForm = page.getByTestId('local-sign-in-panel');
    await expect(staffForm).toBeVisible();
    await staffForm.getByLabel('Sign in as').selectOption('staff.a@test');
    await staffForm.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/b\/pulikkal\/?$/);
    await page.goBack();
    await expect(page).not.toHaveURL(/\/admin\/users/);
    expect(errors).toEqual([]);
  });

  test('direct-opened detail screens with no history fall back to their logical parent', async ({
    page,
  }) => {
    const errors = watchErrors(page);
    await startFlow(page, 'staff.a@test');

    const receiptTab = await page.context().newPage();
    await receiptTab.clock.install({ time: new Date('2026-12-20T04:30:00Z') });
    await signInBeforeLoad(receiptTab, 'staff.a@test');
    await receiptTab.goto('/b/pulikkal/payments/1/receipt');
    await expect(receiptTab.getByRole('button', { name: /^Back$/i })).toBeVisible();
    await receiptTab.getByRole('button', { name: /^Back$/i }).click();
    await expect(receiptTab).toHaveURL(/\/b\/pulikkal\/payments$/);
    await receiptTab.close();

    const profileTab = await page.context().newPage();
    await profileTab.clock.install({ time: new Date('2026-12-20T04:30:00Z') });
    await signInBeforeLoad(profileTab, 'staff.a@test');
    await profileTab.goto('/b/pulikkal/students/1');
    await expect(backControl(profileTab)).toBeVisible();
    await backControl(profileTab).click();
    await expect(profileTab).toHaveURL(/\/b\/pulikkal\/students$/);
    await profileTab.close();

    const groupTab = await page.context().newPage();
    await groupTab.clock.install({ time: new Date('2026-12-20T04:30:00Z') });
    await signInBeforeLoad(groupTab, 'staff.a@test');
    await groupTab.goto('/b/pulikkal/groups/1');
    await expect(backControl(groupTab)).toBeVisible();
    await backControl(groupTab).click();
    await expect(groupTab).toHaveURL(/\/b\/pulikkal\/groups$/);
    await groupTab.close();

    expect(errors).toEqual([]);
  });
});
