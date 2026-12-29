import { describe, expect, it } from 'vitest';
import {
  decideExitPress,
  EXIT_TOAST,
  EXIT_WINDOW_MS,
  extractBridgeRequestId,
  isSafeBase64Payload,
  MAX_FILE_BASE64_LENGTH,
  MAX_RAW_BRIDGE_MESSAGE_LENGTH,
  normalizeAllowedMimeType,
  parseBridgeMessage,
  sanitizeFileName,
} from './bridge-protocol';

describe('bridge-protocol (D-122, D-127)', () => {
  it('enforces the 2-second double-Back exit window', () => {
    expect(EXIT_TOAST).toBe('Press Back again to exit');
    expect(decideExitPress(1000, null)).toBe('confirm_exit');
    expect(decideExitPress(2500, 1000)).toBe('exit');
    expect(decideExitPress(1000 + EXIT_WINDOW_MS, 1000)).toBe('exit');
    expect(decideExitPress(1000 + EXIT_WINDOW_MS + 1, 1000)).toBe('confirm_exit');
    expect(decideExitPress(900, 1000)).toBe('confirm_exit');
  });

  it('sanitizes filenames against path traversal and special characters', () => {
    expect(sanitizeFileName('Receipt-PLK-R-000123.pdf')).toBe('Receipt-PLK-R-000123.pdf');
    expect(sanitizeFileName('../../etc/passwd')).toBe('passwd');
    expect(sanitizeFileName('C:\\Users\\evil\\..\\Receipt 1 2.pdf')).toBe('Receipt-1-2.pdf');
    expect(sanitizeFileName('folder/Receipt:1.pdf')).toBe('Receipt-1.pdf');
    expect(sanitizeFileName('...hidden.txt')).toBe('hidden.txt');
    expect(sanitizeFileName('')).toBe('pulikkal-file.bin');
    expect(sanitizeFileName(null, 'receipt.pdf')).toBe('receipt.pdf');
  });

  it('enforces strict MIME allowlist and validates base64 payloads', () => {
    expect(normalizeAllowedMimeType('application/pdf')).toBe('application/pdf');
    expect(normalizeAllowedMimeType('text/csv;charset=utf-8')).toBe('text/csv');
    expect(normalizeAllowedMimeType('text/vcard;charset=utf-8')).toBe('text/vcard');
    expect(
      normalizeAllowedMimeType('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'),
    ).toBe('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    expect(normalizeAllowedMimeType('image/jpeg')).toBe('image/jpeg');
    expect(normalizeAllowedMimeType('application/vnd.android.package-archive')).toBeNull();
    expect(normalizeAllowedMimeType('text/html')).toBeNull();

    expect(isSafeBase64Payload('SGVsbG8=')).toBe(true);
    expect(isSafeBase64Payload('')).toBe(false);
    expect(isSafeBase64Payload('not-valid-base64!!!')).toBe(false);
    expect(isSafeBase64Payload('abc')).toBe(false);
    expect(isSafeBase64Payload('A'.repeat(MAX_FILE_BASE64_LENGTH + 4))).toBe(false);
  });

  it('parses valid bridge messages (including get_bootstrap) and drops malformed or disallowed ones', () => {
    expect(parseBridgeMessage(JSON.stringify({ id: '0', type: 'get_bootstrap' }))).toEqual({
      id: '0',
      type: 'get_bootstrap',
    });

    expect(parseBridgeMessage(JSON.stringify({ id: '1', type: 'set_token', payload: { token: 'tok-123' } }))).toEqual({
      id: '1',
      type: 'set_token',
      payload: { token: 'tok-123' },
    });

    expect(
      parseBridgeMessage(
        JSON.stringify({
          id: '3',
          type: 'share_file',
          payload: {
            fileName: '../Receipt PLK.pdf',
            mimeType: 'application/pdf',
            base64: 'SGVs\nbG8=',
            title: 'Receipt',
          },
        }),
      ),
    ).toEqual({
      id: '3',
      type: 'share_file',
      payload: {
        fileName: 'Receipt-PLK.pdf',
        mimeType: 'application/pdf',
        base64: 'SGVsbG8=',
        title: 'Receipt',
      },
    });

    // Reject disallowed APK / HTML MIME types
    expect(
      parseBridgeMessage(
        JSON.stringify({
          id: '3b',
          type: 'share_file',
          payload: {
            fileName: 'evil.apk',
            mimeType: 'application/vnd.android.package-archive',
            base64: 'SGVsbG8=',
          },
        }),
      ),
    ).toBeNull();

    expect(
      parseBridgeMessage(
        JSON.stringify({
          type: 'session_state',
          payload: {
            status: 'signed_in',
            role: 'super_admin',
            branchSlug: null,
            selectedBranchSlug: 'pulikkal',
            branchSlugs: ['pulikkal', 'branch2'],
          },
        }),
      ),
    ).toEqual({
      type: 'session_state',
      payload: {
        status: 'signed_in',
        role: 'super_admin',
        branchSlug: null,
        selectedBranchSlug: 'pulikkal',
        branchSlugs: ['pulikkal', 'branch2'],
      },
    });

    expect(parseBridgeMessage('not json')).toBeNull();
    expect(parseBridgeMessage(JSON.stringify({ id: 'x', type: 'eval_shell' }))).toBeNull();
    expect(parseBridgeMessage(JSON.stringify({ type: 'set_token', payload: { token: 'no-id' } }))).toBeNull();
    expect(parseBridgeMessage(JSON.stringify({ id: '4', type: 'set_token', payload: { token: '' } }))).toBeNull();
    expect(parseBridgeMessage(JSON.stringify({ id: '6', type: 'print_html', payload: { html: '' } }))).toBeNull();
    expect(
      parseBridgeMessage(
        JSON.stringify({ id: '7', type: 'print_html', payload: { html: '<h1>Report</h1><script>alert(1)</script>' } }),
      ),
    ).toBeNull();
    expect(
      parseBridgeMessage(
        JSON.stringify({ id: '8', type: 'print_html', payload: { html: '<!doctype html><html><body>OK</body></html>' } }),
      ),
    ).toEqual({
      id: '8',
      type: 'print_html',
      payload: { html: '<!doctype html><html><body>OK</body></html>' },
    });
  });

  it('extracts request id from rejected or oversized payloads so zero-timeout callers do not hang', () => {
    expect(
      extractBridgeRequestId(
        JSON.stringify({
          id: 'android-9-1700000000',
          type: 'share_file',
          payload: { fileName: 'x.bin', mimeType: 'application/octet-stream', base64: 'SGVsbG8=' },
        }),
      ),
    ).toBe('android-9-1700000000');

    const oversized = `{"id":"android-10-1700000000","type":"share_file","payload":{"base64":"${'A'.repeat(MAX_RAW_BRIDGE_MESSAGE_LENGTH + 100)}"}}`;
    expect(parseBridgeMessage(oversized)).toBeNull();
    expect(extractBridgeRequestId(oversized)).toBe('android-10-1700000000');

    expect(extractBridgeRequestId('not json')).toBeNull();
    expect(extractBridgeRequestId(JSON.stringify({ type: 'back_result' }))).toBeNull();
  });

  it('accepts web_ready (D-130) with no id and no payload', () => {
    expect(parseBridgeMessage(JSON.stringify({ type: 'web_ready' }))).toEqual({ type: 'web_ready' });
  });
});
