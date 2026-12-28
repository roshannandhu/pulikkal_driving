import { expect, type Page, test } from '@playwright/test';
import { goInApp, watchErrors } from '../support';

async function signInLocal(page: Page, loginPath: string, email: string): Promise<void> {
  await page.goto(loginPath);
  const panel = page.getByTestId('local-sign-in-panel');
  await expect(panel).toBeVisible();
  await panel.getByLabel('Sign in as').selectOption(email);
  await panel.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/b\/pulikkal\/?$/);
}

async function switchUserReal(page: Page, email: string): Promise<void> {
  const status = await page.evaluate(async (targetEmail) => {
    const res = await fetch('/api/test/session', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'pulikkal',
      },
      body: JSON.stringify({ email: targetEmail, client: 'web' }),
    });
    return res.status;
  }, email);
  expect(status).toBe(200);
  await page.goto('/b/pulikkal');
  await expect(page).toHaveURL(/\/b\/pulikkal\/?$/);
}

test.describe('Phase 3 real API checks (P3-T09..T15, T21, T22, T24)', () => {
  test('T-E2E-03, T-E2E-04, T-E2E-05, T-E2E-15, T-E2E-17 against real local API', async ({
    page,
  }, testInfo) => {
    test.setTimeout(180_000);
    const errors = watchErrors(page);
    const widthSuffix = testInfo.project.name.includes('360')
      ? '36'
      : testInfo.project.name.includes('768')
        ? '76'
        : '12';

    // 1. T-E2E-03 & T-E2E-04: staff records payment, previews print receipt, cancels with reason
    await signInLocal(page, '/b/pulikkal/login', 'staff.a@test');
    errors.length = 0;

    // Create a clean student for T-E2E-03/04 so each width starts at exact ₹9,500 fee / ₹9,500 balance
    const stuRes = await page.evaluate(async (suffix) => {
      const res = await fetch('/api/students', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'pulikkal',
          'Idempotency-Key': `e2e-p3-pay-${suffix}-${Date.now()}`,
        },
        body: JSON.stringify({
          category: 'learning_licence',
          name: `PayCheck ${suffix}`,
          whatsapp: `98477${suffix}001`,
          gender: 'female',
          dob: '2002-01-19',
          licence_class: 'LMV',
          enrol_date: '2026-12-20',
          instructor_staff_id: 1,
        }),
      });
      return res.json() as Promise<{ student: { id: number } }>;
    }, widthSuffix);
    const payStuId = stuRes.student.id;

    await goInApp(page, `/b/pulikkal/students/${payStuId}`);
    await expect(page.getByRole('heading', { name: `PayCheck ${widthSuffix}` })).toBeVisible();

    await page.getByRole('button', { name: 'Take payment' }).click();
    const payDialog = page.getByRole('dialog');
    await expect(payDialog).toBeVisible();
    await payDialog.getByLabel(/Amount/i).fill('1000');
    await payDialog.getByRole('button', { name: 'Save payment' }).click();

    const receiptNo = (await payDialog.getByText(/PLK-R-\d+/).textContent())?.trim() ?? '';
    expect(receiptNo).toMatch(/PLK-R-\d+/);

    const receiptHref = await payDialog.getByRole('link', { name: 'Print receipt' }).getAttribute('href');
    expect(receiptHref).toMatch(/\/b\/pulikkal\/payments\/\d+\/receipt/);
    await payDialog.getByRole('button', { name: 'Done' }).click();
    await expect(payDialog).toBeHidden();
    await page.waitForTimeout(100);

    await goInApp(page, receiptHref!);
    await expect(page.locator('.print-receipt')).toBeVisible();
    await expect(page.getByText(receiptNo).first()).toBeVisible();

    await page.emulateMedia({ media: 'print' });
    await expect(page.locator('header[data-shell-chrome="true"]')).toBeHidden();
    await expect(page.getByTestId('bottom-nav')).toBeHidden();
    await expect(page.getByTestId('desktop-sidebar')).toBeHidden();
    await page.emulateMedia({ media: 'screen' });

    // Cancel that payment with reason -> balance restored to ₹9,500
    await goInApp(page, `/b/pulikkal/students/${payStuId}`);
    await page.getByRole('tab', { name: 'Payments' }).click();
    await expect(page.getByText(receiptNo).first()).toBeVisible();
    await page.getByRole('button', { name: 'Cancel' }).first().click();

    const cancelDialog = page.getByRole('dialog');
    await expect(cancelDialog).toBeVisible();
    await cancelDialog.getByLabel(/Reason/i).fill('Duplicate cash entry');
    await cancelDialog.getByRole('button', { name: /Cancel payment/i }).click();
    await expect(page.getByText('Cancelled').first()).toBeVisible();
    await expect(page.locator('.line-through').first()).toBeVisible();
    await expect(page.getByText('₹9,500').first()).toBeVisible();

    // Prepare a fresh 0/25 student (for T-E2E-05 +1/-1) and a 1/1 student (for T-E2E-15) assigned to Arun
    const classStuName = `ClassStu ${widthSuffix}`;
    const extraStuName = `ExtraCls ${widthSuffix}`;
    const extraStuCode = await page.evaluate(
      async ({ suffix, className, name }) => {
        await fetch('/api/students', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'pulikkal',
            'Idempotency-Key': `e2e-p3-clsstu-${suffix}-${Date.now()}`,
          },
          body: JSON.stringify({
            category: 'learning_licence',
            name: className,
            whatsapp: `98477${suffix}003`,
            gender: 'male',
            dob: '2001-05-11',
            licence_class: 'LMV',
            enrol_date: '2026-12-20',
            instructor_staff_id: 1,
          }),
        });
        const createRes = await fetch('/api/students', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'pulikkal',
            'Idempotency-Key': `e2e-p3-ext-${suffix}-${Date.now()}`,
          },
          body: JSON.stringify({
            category: 'learning_licence',
            name,
            whatsapp: `98477${suffix}002`,
            gender: 'male',
            dob: '2001-05-10',
            licence_class: 'LMV',
            enrol_date: '2026-12-20',
            instructor_staff_id: 1,
          }),
        });
        const created = (await createRes.json()) as { student: { id: number; code: string } };
        const id = created.student.id;
        await fetch(`/api/students/${id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'pulikkal' },
          body: JSON.stringify({ total_classes: 1, classes_change_reason: 'Setup 1-class package' }),
        });
        await fetch(`/api/students/${id}/classes`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'pulikkal',
            'Idempotency-Key': `e2e-p3-cls-${suffix}-${Date.now()}`,
          },
          body: JSON.stringify({ action: 'complete' }),
        });
        return created.student.code;
      },
      { suffix: widthSuffix, className: classStuName, name: extraStuName },
    );

    // 2. T-E2E-05 & T-E2E-15 step 1-2: Instructor +1/-1, D-073 rupee line rule, extra class + cash collect
    await switchUserReal(page, 'instructor.a@test');
    await expect(page.getByRole('heading', { name: /Arun|Dashboard/i }).first()).toBeVisible();
    await goInApp(page, '/b/pulikkal/my-students');
    await expect(page.getByRole('heading', { name: /My students/i })).toBeVisible();

    const bodyText = await page.locator('#main-content').innerText();
    const rupeeLines = bodyText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.includes('₹'));
    for (const line of rupeeLines) {
      expect(line).toMatch(/^Balance ₹/);
    }

    // +1 and reload persistence check then -1 on dedicated fresh student
    const classRing = page.getByLabel(`Class progress for ${classStuName}`);
    const beforeVal = Number(await classRing.getAttribute('aria-valuenow'));
    await page.getByRole('button', { name: `+1 class for ${classStuName}` }).click();
    await expect(async () => {
      expect(Number(await classRing.getAttribute('aria-valuenow'))).toBe(beforeVal + 1);
    }).toPass();

    await page.reload();
    await expect(page.getByRole('heading', { name: /My students/i })).toBeVisible();
    expect(Number(await page.getByLabel(`Class progress for ${classStuName}`).getAttribute('aria-valuenow'))).toBe(
      beforeVal + 1,
    );

    await page.getByRole('button', { name: `−1 class for ${classStuName}` }).click();
    const reduceDialog = page.getByRole('dialog');
    await expect(reduceDialog).toBeVisible();
    await reduceDialog.getByLabel(/Reason/i).fill('Marked wrong student');
    await reduceDialog.getByRole('button', { name: /Reduce/i }).click();
    await expect(async () => {
      expect(Number(await page.getByLabel(`Class progress for ${classStuName}`).getAttribute('aria-valuenow'))).toBe(
        beforeVal,
      );
    }).toPass();

    // T-E2E-15: Add extra class & collect ₹500 cash on ExtraCls
    await page.getByRole('button', { name: `Add extra classes for ${extraStuName}` }).click();
    const extraDialog = page.getByRole('dialog', { name: `Extra classes for ${extraStuName}` });
    await expect(extraDialog).toBeVisible();
    await extraDialog.getByRole('button', { name: 'Add classes', exact: true }).click();
    await expect(extraDialog).toBeHidden();
    await expect(page.getByText(new RegExp(`1 extra class added for ${extraStuName}\\. Fee \\+₹500\\.`)).first()).toBeVisible();

    await page.getByText(extraStuCode).click();
    const drawer = page.getByRole('dialog', { name: new RegExp(extraStuName) });
    await expect(drawer).toBeVisible();
    await drawer.getByRole('button', { name: 'Take payment', exact: true }).click();
    const collectDialog = page.getByRole('dialog', { name: `Collect from ${extraStuName}` });
    await expect(collectDialog).toBeVisible();
    await collectDialog.getByLabel(/Amount/i).fill('500');
    await collectDialog.getByRole('button', { name: 'Save payment', exact: true }).click();
    await expect(collectDialog).toBeHidden();
    await expect(
      page.getByText(new RegExp(`₹500 received from ${extraStuName}\\. Receipt PLK-R-\\d+`)).first(),
    ).toBeVisible();
    await expect(drawer.getByText('Balance ₹9,500')).toBeVisible();
    await drawer.getByRole('button', { name: 'Close' }).click();
    await expect(drawer).toBeHidden();

    // 3. T-E2E-15 step 3: Staff marks cash received on SCR-PAYMENTS
    await switchUserReal(page, 'staff.a@test');
    await goInApp(page, '/b/pulikkal/payments');
    await expect(page.getByRole('heading', { name: 'Cash with instructors' })).toBeVisible();
    await page.getByRole('button', { name: 'Mark received', exact: true }).click();
    const handoverDialog = page.getByRole('dialog', { name: 'Cash from Arun' });
    await expect(handoverDialog).toBeVisible();
    await handoverDialog.getByRole('button', { name: 'Mark ₹500 received', exact: true }).click();
    await expect(handoverDialog).toBeHidden();
    await expect(page.getByText('₹500 from Arun marked received.').first()).toBeVisible();

    // 4. T-E2E-17: Owner disables Take fees -> Arun adds student with cash & sees no Collect -> Staff marks received -> Owner re-enables
    await switchUserReal(page, 'owner@test');
    await goInApp(page, '/b/pulikkal/staff/1');
    await expect(page.getByRole('heading', { name: 'What Arun may do' })).toBeVisible();
    const collectSwitch = page.getByRole('switch', { name: 'Take fees from own students' });
    await expect(collectSwitch).toBeChecked();
    await collectSwitch.click();
    await expect(page.getByText('Taking fees is now off for Arun.').first()).toBeVisible();

    await switchUserReal(page, 'instructor.a@test');
    await goInApp(page, '/b/pulikkal/my-students');
    await page.getByRole('button', { name: 'Add student', exact: true }).click();
    const addDialog = page.getByRole('dialog', { name: 'Add student' });
    await expect(addDialog).toBeVisible();
    await addDialog.getByLabel(/^Name/i).fill(`Flow17 ${widthSuffix}`);
    await addDialog.getByLabel(/WhatsApp number/i).fill(`98477${widthSuffix}017`);
    await addDialog.getByRole('radio', { name: 'Male', exact: true }).click();
    await addDialog.getByLabel(/Date of birth/).fill('2004-05-14');
    await expect(addDialog.getByTestId('standard-fee')).toContainText('₹9,500');
    await addDialog.getByLabel(/Amount taken now/i).fill('2000');
    await addDialog.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(addDialog).toBeHidden();
    await expect(
      page.getByText(new RegExp(`Flow17 ${widthSuffix} added \\(PLK-\\d+\\)\\. Balance ₹7,500\\. Receipt PLK-R-\\d+`)).first(),
    ).toBeVisible();

    await page.getByText('PLK-00002').click();
    const noCollectDrawer = page.getByRole('dialog', { name: /Ananya Krishnan/i });
    await expect(noCollectDrawer).toBeVisible();
    await expect(noCollectDrawer.getByRole('button', { name: 'Take payment', exact: true })).toHaveCount(0);
    await noCollectDrawer.getByRole('button', { name: 'Close' }).click();

    await switchUserReal(page, 'staff.a@test');
    await goInApp(page, '/b/pulikkal/payments');
    await expect(page.getByRole('heading', { name: 'Cash with instructors' })).toBeVisible();
    await page.getByRole('button', { name: 'Mark received', exact: true }).click();
    const handoverDialog2 = page.getByRole('dialog', { name: 'Cash from Arun' });
    await expect(handoverDialog2).toBeVisible();
    await handoverDialog2.getByRole('button', { name: 'Mark ₹2,000 received', exact: true }).click();
    await expect(handoverDialog2).toBeHidden();

    // Restore Arun's Take fees switch ON so subsequent projects start in default state
    await switchUserReal(page, 'owner@test');
    await goInApp(page, '/b/pulikkal/staff/1');
    await expect(page.getByRole('heading', { name: 'What Arun may do' })).toBeVisible();
    await page.getByRole('switch', { name: 'Take fees from own students' }).click();
    await expect(page.getByRole('switch', { name: 'Take fees from own students' })).toBeChecked();

    // Allowed unbuilt B08 calls on /staff/1 (salary & alerts)
    const unexpectedErrors = errors.filter((e) => !e.includes('status of 404'));
    expect(unexpectedErrors).toEqual([]);
  });
});
