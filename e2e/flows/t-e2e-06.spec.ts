import { expect, test } from '@playwright/test';
import { watchErrors } from '../support';
import { startFlow } from './start';

test('T-E2E-06: bulk import 10 rows (8 valid, 1 invalid, 1 duplicate)', async ({ page }) => {
  const errors = watchErrors(page);
  await startFlow(page, 'staff.a@test', '/b/pulikkal/students/import');

  await expect(page.getByRole('heading', { name: /Import/i })).toBeVisible();

  const csvLines = [
    'Name,Mobile,Gender',
    'Student One,9847200001,male',
    'Student Two,9847200002,female',
    'Student Three,9847200003,male',
    'Student Four,9847200004,female',
    'Student Five,9847200005,male',
    'Student Six,9847200006,female',
    'Student Seven,9847200007,male',
    'Student Eight,9847200008,female',
    'Bad Phone,984712345,male',
    'Duplicate One,9847200001,male',
  ];

  await page.locator('input[type="file"]').setInputFiles({
    name: 'ten-students.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(csvLines.join('\n'), 'utf8'),
  });

  await page.getByRole('button', { name: 'Next' }).click();
  // Columns step — auto-mapped Name and WhatsApp number
  await expect(page.getByRole('button', { name: 'Next' })).toBeEnabled();
  await page.getByRole('button', { name: 'Next' }).click();

  // Check step — preview shows 8 valid, 1 invalid, 1 duplicate
  await expect(page.getByText('Check rows')).toBeVisible();
  await expect(
    page.getByText('Valid', { exact: true }).locator('..').getByText('8', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText('Invalid', { exact: true }).locator('..').getByText('1', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText('Duplicates', { exact: true }).locator('..').getByText('1', { exact: true }),
  ).toBeVisible();

  // Commit import
  await page.getByRole('button', { name: /^Import/i }).click();
  await expect(
    page.getByText('Imported', { exact: true }).locator('..').getByText('8', { exact: true }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});
