import fs from 'node:fs';
import { expect, test } from '@playwright/test';
import { watchErrors } from '../support';
import { startFlow } from './start';

// The byte-order mark as a character, written with its code so that the source holds only ASCII.
const BYTE_ORDER_MARK = String.fromCharCode(65279);

test('T-E2E-13: the collections report exports a CSV that starts with a byte-order mark', async ({
  page,
}) => {
  const errors = watchErrors(page);
  await startFlow(page, 'owner@test', '/b/pulikkal/reports/collections');

  const exportButton = page.getByRole('button', { name: 'Export CSV' });
  await expect(exportButton).toBeVisible();
  const [download] = await Promise.all([page.waitForEvent('download'), exportButton.click()]);

  const bytes = fs.readFileSync(await download.path());
  expect(bytes.subarray(0, 3).equals(Buffer.from([0xef, 0xbb, 0xbf]))).toBe(true);
  const text = bytes.toString('utf8');
  const firstLine = (text.startsWith(BYTE_ORDER_MARK) ? text.slice(1) : text).split('\n')[0];
  expect(firstLine.length).toBeGreaterThan(0);

  // The print view of this report needs the browser's print dialog and is checked by hand
  // (frontend-prompt.md, stage F14, "Not verified").
  expect(errors).toEqual([]);
});
