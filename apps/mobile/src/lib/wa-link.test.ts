import type { LinkState } from '@pulikkal/shared';
import { describe, expect, it } from 'vitest';
import { LINK_PHONE_TEXT, buildCodeLinkBody, canConnectWithCode, codeStepOf } from './wa-link';

const state = (overrides: Partial<LinkState>): LinkState => ({
  status: 'pairing',
  link_method: 'code',
  qr_payload: null,
  pairing_code: null,
  link_expires_at: null,
  phone: null,
  last_error: null,
  ...overrides,
});

describe('canConnectWithCode (D-097)', () => {
  it('allows it with no sender, a sender that is not linked, or one that is logged out', () => {
    expect(canConnectWithCode(null)).toBe(true);
    expect(canConnectWithCode('unlinked')).toBe(true);
    expect(canConnectWithCode('logged_out')).toBe(true);
  });

  it('refuses while a number is connected, disconnected or being paired', () => {
    expect(canConnectWithCode('connected')).toBe(false);
    expect(canConnectWithCode('disconnected')).toBe(false);
    expect(canConnectWithCode('pairing')).toBe(false);
  });
});

describe('buildCodeLinkBody (EP-WA-13)', () => {
  it('takes digits with the country code, dropping spaces and a plus sign', () => {
    expect(buildCodeLinkBody('919847012345')).toEqual({ body: { method: 'code', phone: '919847012345' } });
    expect(buildCodeLinkBody('+91 98470 12345')).toEqual({ body: { method: 'code', phone: '919847012345' } });
  });

  it('refuses letters, too few digits and an empty field', () => {
    for (const text of ['', '91', '98470abc45', '1234567890123456']) {
      expect(buildCodeLinkBody(text)).toEqual({ error: LINK_PHONE_TEXT });
    }
  });
});

describe('codeStepOf', () => {
  it('names what the sheet shows', () => {
    expect(codeStepOf(undefined)).toBe('waiting');
    expect(codeStepOf(state({}))).toBe('waiting');
    expect(codeStepOf(state({ pairing_code: 'ABCD1234' }))).toBe('code');
    expect(codeStepOf(state({ status: 'connected', phone: '919847012345' }))).toBe('connected');
    expect(codeStepOf(state({ status: 'unlinked' }))).toBe('expired');
  });
});
