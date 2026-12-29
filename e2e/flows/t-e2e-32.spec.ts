import fs from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { expectNoSidewaysScroll, goInApp, watchErrors } from '../support';
import { startFlow } from './start';

// The receipt as a PDF file made in the browser (D-039; no server, no library). The mock keeps its
// data only while the page is not reloaded, so every move is in-app.

/** Presses "Download PDF" and returns the saved file. */
async function downloadPdf(page: Page): Promise<{ name: string; bytes: Buffer }> {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download PDF' }).click(),
  ]);
  const path = await download.path();
  expect(path).not.toBeNull();
  return { name: download.suggestedFilename(), bytes: fs.readFileSync(path!) };
}

type Region = [left: number, top: number, right: number, bottom: number];

// Places on the 1748 x 2480 px page (A5 at 300 dpi) where a receipt always has ink: the logo and
// the school name, the big amount, and (on a cancelled receipt only) the diagonal word.
const HEADER: Region = [0, 100, 1748, 420];
const AMOUNT: Region = [1300, 1100, 1700, 1230];
const WATERMARK: Region = [1190, 705, 1420, 860];

/**
 * Takes the picture out of the PDF (from its first JPEG marker to the last), draws it on a canvas in
 * the page and counts, in each region, the pixels that are not white. A blank page has none, though a
 * blank white JPEG of this size is still 70 to 120 KB.
 */
async function inkIn(page: Page, pdf: Buffer, regions: Record<string, Region>) {
  const start = pdf.indexOf(Buffer.from([0xff, 0xd8, 0xff]));
  const end = pdf.lastIndexOf(Buffer.from([0xff, 0xd9]));
  expect(start, 'the PDF holds a JPEG').toBeGreaterThan(0);
  expect(end).toBeGreaterThan(start);
  const jpeg = pdf.subarray(start, end + 2).toString('base64');
  return page.evaluate(
    async ({ jpeg, regions }) => {
      const image = new Image();
      image.src = `data:image/jpeg;base64,${jpeg}`;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(image, 0, 0);
      const ink: Record<string, number> = {};
      for (const [name, [left, top, right, bottom]] of Object.entries(regions)) {
        const data = ctx.getImageData(left, top, right - left, bottom - top).data;
        let count = 0;
        for (let i = 0; i < data.length; i += 4) {
          if (data[i]! < 235 || data[i + 1]! < 235 || data[i + 2]! < 235) count += 1;
        }
        ink[name] = count;
      }
      return { width: image.naturalWidth, height: image.naturalHeight, ink };
    },
    { jpeg, regions },
  );
}

async function expectPdf(
  page: Page,
  file: { name: string; bytes: Buffer },
  receiptNo: string,
  cancelled: boolean,
): Promise<void> {
  expect(file.name).toBe(`Receipt-${receiptNo}.pdf`);
  expect(file.bytes.subarray(0, 5).toString('latin1')).toBe('%PDF-');
  expect(file.bytes.subarray(-6).toString('latin1')).toContain('%%EOF');

  const picture = await inkIn(page, file.bytes, {
    header: HEADER,
    amount: AMOUNT,
    watermark: WATERMARK,
  });
  expect([picture.width, picture.height]).toEqual([1748, 2480]);
  // Measured on Chrome: header about 57 000, amount about 4 400 to 5 000, the word about 14 800.
  expect(picture.ink.header, 'the logo and the school name are drawn').toBeGreaterThan(20_000);
  expect(picture.ink.amount, 'the amount is drawn').toBeGreaterThan(1_500);
  if (cancelled) {
    expect(picture.ink.watermark, 'the word CANCELLED is drawn').toBeGreaterThan(5_000);
  } else {
    expect(picture.ink.watermark, 'no watermark on a receipt that stands').toBeLessThan(50);
  }
}

test('T-E2E-32: a receipt downloads as a PDF file (payment, refund and cancelled)', async ({
  page,
}) => {
  const errors = watchErrors(page);
  const phone = (page.viewportSize()?.width ?? 1280) < 768;
  await startFlow(page, 'staff.a@test', '/b/pulikkal/payments/2/receipt');
  await expect(page.getByText('PLK-R-000002')).toBeVisible();

  // The four controls are there at every width; on a phone each is 44 px or more both ways.
  // Share is a button, or the "Share on WhatsApp" link where the browser has no share sheet.
  const controls = {
    Back: page.getByRole('button', { name: 'Back', exact: true }),
    'Download PDF': page.getByRole('button', { name: 'Download PDF', exact: true }),
    Share: page
      .getByRole('button', { name: 'Share', exact: true })
      .or(page.getByRole('link', { name: /^Share( on WhatsApp)?$/ })),
    Print: page.getByRole('button', { name: 'Print', exact: true }),
  };
  for (const [name, control] of Object.entries(controls)) {
    await expect(control, `${name} is shown`).toBeVisible();
    if (phone) {
      const box = await control.boundingBox();
      expect(box?.width ?? 0, `${name} is at least 44 px wide`).toBeGreaterThanOrEqual(44);
      expect(box?.height ?? 0, `${name} is at least 44 px tall`).toBeGreaterThanOrEqual(44);
    }
  }
  await expectNoSidewaysScroll(page);

  // A payment.
  await expectPdf(page, await downloadPdf(page), 'PLK-R-000002', false);
  await expect(page.getByText('Saved Receipt-PLK-R-000002.pdf.').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Download PDF' })).toBeEnabled();
  await expectNoSidewaysScroll(page);

  // A refund.
  await goInApp(page, '/b/pulikkal/payments/10/receipt');
  await expect(page.getByText('REFUND RECEIPT')).toBeVisible();
  await expectPdf(page, await downloadPdf(page), 'PLK-R-000010', false);

  // A cancelled payment: cancelled through the mock API first, then opened.
  const status = await page.evaluate(async () => {
    const res = await fetch('/api/payments/1/void', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer mock.staff.a@test',
        'X-Branch': 'pulikkal',
      },
      body: JSON.stringify({ reason: 'Wrong student selected' }),
    });
    return res.status;
  });
  expect(status).toBe(200);
  await goInApp(page, '/b/pulikkal/payments/1/receipt');
  await expect(page.getByText('CANCELLED', { exact: true })).toBeVisible();
  await expectPdf(page, await downloadPdf(page), 'PLK-R-000001', true);
  await expectNoSidewaysScroll(page);

  expect(errors).toEqual([]);
});
