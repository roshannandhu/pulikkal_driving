import { beforeEach, describe, expect, it } from 'vitest';
import { controls } from '../controls';
import { handle, matchPath } from '../handle';
import { installMockApi } from '../install';
import { setRememberedUserEmail, setStoreClock } from '../store';

const TEST_CLOCK = () => new Date('2026-12-20T04:30:00Z');
const STAFF_HEADERS = { Authorization: 'Bearer mock.staff.a@test', 'X-Branch': 'pulikkal' };

beforeEach(() => {
  setStoreClock(TEST_CLOCK);
  setRememberedUserEmail(null);
  controls.set({ data: 'seed', speed: 'instant', offline: false, failNext: null });
  controls.reset();
});

describe('F08-S06 file routes and wildcard matchPath', () => {
  it('matches trailing *key wildcard paths', () => {
    expect(matchPath('/api/files/*key', '/api/files/document/2026/12/a.jpg')).toEqual({
      key: 'document/2026/12/a.jpg',
    });
    expect(matchPath('/api/files/*key', '/api/other/a.jpg')).toBeNull();
  });

  it('T-MOCK-01 uploads a file via FormData and downloads it as a Blob with the same size', async () => {
    const uninstall = installMockApi();
    try {
      const content = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]);
      const fd = new FormData();
      fd.append('purpose', 'document');
      fd.append('file', new File([content], 'test.jpg', { type: 'image/jpeg' }));

      const uploadRes = await globalThis.fetch('/api/files', {
        method: 'POST',
        headers: STAFF_HEADERS,
        body: fd,
      });
      expect(uploadRes.status).toBe(200);
      const uploaded = (await uploadRes.json()) as { key: string; mime: string; size_bytes: number };
      expect(uploaded.key.startsWith('document/2026/12/')).toBe(true);
      expect(uploaded.size_bytes).toBe(8);

      const getRes = await globalThis.fetch(`/api/files/${uploaded.key}`, {
        method: 'GET',
        headers: STAFF_HEADERS,
      });
      expect(getRes.status).toBe(200);
      const blob = await getRes.blob();
      expect(blob.size).toBe(8);
    } finally {
      uninstall();
    }
  });

  it('returns 404 NOT_FOUND for an unknown file key', async () => {
    const missing = await handle({
      method: 'GET',
      path: '/api/files/document/2026/12/missing.jpg',
      query: {},
      headers: STAFF_HEADERS,
    });
    expect(missing.status).toBe(404);
  });
});
