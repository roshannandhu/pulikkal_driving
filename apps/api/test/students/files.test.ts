import { env, SELF } from 'cloudflare:test';
import { beforeAll, describe, expect, it } from 'vitest';
import { authHeaders, seedTestDatabases, signInAs } from '../seed';

// Minimal valid 1x1 PNG binary
const PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]);
const PDF_BYTES = new TextEncoder().encode('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n');

describe('Phase 2 Files (EP-FILE-01, EP-FILE-02 · T-FILE-01, T-FILE-02, T-ISO-05)', () => {
  beforeAll(async () => {
    await seedTestDatabases(env);
  });

  it('T-FILE-01 & T-FILE-02 validate magic bytes, size, and purpose, and serve files with private cache headers', async () => {
    const staff = await signInAs('staff.a@test');

    // Reject PDF for payment_qr
    const pdfQrForm = new FormData();
    pdfQrForm.append('purpose', 'payment_qr');
    pdfQrForm.append('file', new File([PDF_BYTES], 'qr.pdf', { type: 'application/pdf' }));
    const pdfQrRes = await SELF.fetch('http://example.com/api/files', {
      method: 'POST',
      headers: authHeaders(staff),
      body: pdfQrForm,
    });
    expect(pdfQrRes.status).toBe(422);
    expect(((await pdfQrRes.json()) as { error: { code: string } }).error.code).toBe('FILE_TYPE');

    // Reject disguised text payload pretending to be PNG
    const spoofForm = new FormData();
    spoofForm.append('purpose', 'bill');
    spoofForm.append('file', new File([new TextEncoder().encode('hello')], 'fake.png', { type: 'image/png' }));
    const spoofRes = await SELF.fetch('http://example.com/api/files', {
      method: 'POST',
      headers: authHeaders(staff),
      body: spoofForm,
    });
    expect(spoofRes.status).toBe(422);

    // Reject > 5 MiB (5,242,881 bytes)
    const oversized = new Uint8Array(5 * 1024 * 1024 + 1);
    oversized.set(PNG_BYTES, 0);
    const bigForm = new FormData();
    bigForm.append('purpose', 'bill');
    bigForm.append('file', new File([oversized], 'big.png', { type: 'image/png' }));
    const bigRes = await SELF.fetch('http://example.com/api/files', {
      method: 'POST',
      headers: authHeaders(staff),
      body: bigForm,
    });
    expect(bigRes.status).toBe(422);
    expect(((await bigRes.json()) as { error: { code: string } }).error.code).toBe('FILE_TOO_LARGE');

    // Valid PNG bill upload + download
    const okForm = new FormData();
    okForm.append('purpose', 'bill');
    okForm.append('file', new File([PNG_BYTES], 'receipt.png', { type: 'image/png' }));
    const upRes = await SELF.fetch('http://example.com/api/files', {
      method: 'POST',
      headers: authHeaders(staff),
      body: okForm,
    });
    expect(upRes.status).toBe(200);
    const uploaded = (await upRes.json()) as { key: string; mime: string; size_bytes: number };
    // The folder is today's IST year and month; this test sets no clock, so any month must pass.
    expect(uploaded.key).toMatch(/^bill\/\d{4}\/\d{2}\/.+\.png$/);
    expect(uploaded.mime).toBe('image/png');
    expect(uploaded.size_bytes).toBe(PNG_BYTES.byteLength);

    const getRes = await SELF.fetch(`http://example.com/api/files/${uploaded.key}`, {
      headers: authHeaders(staff),
    });
    expect(getRes.status).toBe(200);
    expect(getRes.headers.get('Cache-Control')).toBe('private, max-age=300');
    expect(getRes.headers.get('Content-Type')).toBe('image/png');
    const downloaded = new Uint8Array(await getRes.arrayBuffer());
    expect(downloaded).toEqual(PNG_BYTES);

    // T-ISO-05: owner reading that same key from branch2 gets 404 NOT_FOUND
    const owner = await signInAs('owner@test');
    const otherBranchRes = await SELF.fetch(`http://example.com/api/files/${uploaded.key}`, {
      headers: authHeaders(owner, { 'X-Branch': 'branch2' }),
    });
    expect(otherBranchRes.status).toBe(404);
  });
});
