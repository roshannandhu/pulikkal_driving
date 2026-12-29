import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetMailTokenCacheForTests, sendMail } from '../../src/lib/mail';
import { hashPassword, PBKDF2_ITERATIONS, verifyPassword } from '../../src/lib/password';
import { DEFAULT_TEST_CLOCK, resetTestClock, setTestClock } from '../../src/lib/time';
import { decodeRawMail, GMAIL_SEND_URL, GOOGLE_TOKEN_URL, type SentEmail } from './fake-gmail';

describe('lib/password.ts unit tests (D-115)', () => {
  it('hashes with pbkdf2$100000$<16-byte-salt>$<32-byte-hash> and verifies matching passwords', async () => {
    const h1 = await hashPassword('pulikkal123');
    const h2 = await hashPassword('pulikkal123');

    expect(h1).not.toBe(h2);
    const parts = h1.split('$');
    expect(parts).toHaveLength(4);
    expect(parts[0]).toBe('pbkdf2');
    expect(parts[1]).toBe(String(PBKDF2_ITERATIONS));
    expect(atob(parts[2]).length).toBe(16);
    expect(atob(parts[3]).length).toBe(32);

    expect(await verifyPassword('pulikkal123', h1)).toBe(true);
    expect(await verifyPassword('pulikkal123', h2)).toBe(true);
    expect(await verifyPassword('wrong-password', h1)).toBe(false);
    expect(await verifyPassword('pulikkal123 ', h1)).toBe(false);
  });

  it('returns false and never throws for malformed stored hashes', async () => {
    const validSalt = `${'A'.repeat(22)}==`;
    const validHash = `${'A'.repeat(43)}=`;
    const broken = [
      '',
      'not-a-hash',
      'pbkdf2$100000$onlythree',
      `scrypt$100000$${validSalt}$${validHash}`,
      `pbkdf2$0$${validSalt}$${validHash}`,
      `pbkdf2$abc$${validSalt}$${validHash}`,
      `pbkdf2$999999$${validSalt}$${validHash}`,
      `pbkdf2$100000$!!!notbase64!!!$${validHash}`,
      `pbkdf2$100000$$${validHash}`,
      `pbkdf2$100000$${validSalt}$`,
    ];

    for (const stored of broken) {
      await expect(verifyPassword('pulikkal123', stored)).resolves.toBe(false);
    }
  });
});

describe('lib/mail.ts unit tests (D-132, the Gmail API)', () => {
  const CLIENT_SECRET = 'UNIT_CLIENT_SECRET_999';
  const REFRESH_TOKEN = 'UNIT_REFRESH_TOKEN_999';
  const RESET_TOKEN = 'UNIT_RESET_TOKEN_999';
  const MAIL_ENV = {
    GOOGLE_WEB_CLIENT_ID: 'unit-client-id.apps.googleusercontent.com',
    GMAIL_CLIENT_SECRET: CLIENT_SECRET,
    GMAIL_REFRESH_TOKEN: REFRESH_TOKEN,
    MAIL_FROM: 'Pulikkal Motor Driving School <school@test>',
  };
  const NEVER_LOGGED = [CLIENT_SECRET, REFRESH_TOKEN, RESET_TOKEN, 'ACCESS_TOKEN_', 'reset-password', '482913'];

  const mail = (requestId: string) => ({
    to: 'staff.a@test',
    subject: 'Reset your password - Pulikkal Motor Driving School',
    text: `Hello Priya,\n\nhttp://localhost:5173/reset-password?token=${RESET_TOKEN}\n\nYour code is 482913.`,
    requestId,
  });

  /**
   * A fake of the two Google URLs. The n-th token call answers ACCESS_TOKEN_<n> for 3599 seconds;
   * `sendStatuses[i]` is the status of the i-th send (200 when not given).
   */
  function fakeGoogle(
    options: { tokenStatus?: number; tokenBody?: unknown; sendStatuses?: number[] } = {},
  ) {
    const tokenRequests: RequestInit[] = [];
    const sends: { bearer: string | null; contentType: string | null; mail: SentEmail }[] = [];
    const fetchFn = (async (url: string, init: RequestInit) => {
      if (url === GOOGLE_TOKEN_URL) {
        tokenRequests.push(init);
        const body = options.tokenBody ?? {
          access_token: `ACCESS_TOKEN_${tokenRequests.length}`,
          expires_in: 3599,
          token_type: 'Bearer',
        };
        return new Response(JSON.stringify(body), { status: options.tokenStatus ?? 200 });
      }
      if (url === GMAIL_SEND_URL) {
        const headers = new Headers(init.headers);
        sends.push({
          bearer: headers.get('Authorization'),
          contentType: headers.get('Content-Type'),
          mail: decodeRawMail(init.body),
        });
        return new Response('{}', { status: options.sendStatuses?.[sends.length - 1] ?? 200 });
      }
      throw new Error(`Unexpected fetch to ${url}`);
    }) as unknown as typeof fetch;
    return { tokenRequests, sends, fetchFn };
  }

  let logLines: string[];

  beforeEach(() => {
    resetMailTokenCacheForTests();
    setTestClock(DEFAULT_TEST_CLOCK);
    logLines = [];
    const record = (...args: unknown[]) => {
      logLines.push(args.map(String).join(' '));
    };
    vi.spyOn(console, 'error').mockImplementation(record);
    vi.spyOn(console, 'warn').mockImplementation(record);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    resetTestClock();
  });

  it('asks Google for an access token with the refresh token, then posts the RFC 2822 message as base64url', async () => {
    const google = fakeGoogle();
    expect(await sendMail(MAIL_ENV, mail('req-ok'), google.fetchFn)).toBe(true);

    expect(google.tokenRequests).toHaveLength(1);
    const tokenRequest = google.tokenRequests[0]!;
    expect(tokenRequest.method).toBe('POST');
    expect(new Headers(tokenRequest.headers).get('Content-Type')).toBe(
      'application/x-www-form-urlencoded',
    );
    expect(Object.fromEntries(new URLSearchParams(String(tokenRequest.body)))).toEqual({
      grant_type: 'refresh_token',
      client_id: MAIL_ENV.GOOGLE_WEB_CLIENT_ID,
      client_secret: CLIENT_SECRET,
      refresh_token: REFRESH_TOKEN,
    });

    expect(google.sends).toHaveLength(1);
    const sent = google.sends[0]!;
    expect(sent.bearer).toBe('Bearer ACCESS_TOKEN_1');
    expect(sent.contentType).toBe('application/json');
    expect(sent.mail.headers).toEqual({
      from: MAIL_ENV.MAIL_FROM,
      to: 'staff.a@test',
      subject: 'Reset your password - Pulikkal Motor Driving School',
      'mime-version': '1.0',
      'content-type': 'text/plain; charset=UTF-8',
      'content-transfer-encoding': 'base64',
    });
    expect(sent.mail.text).toBe(mail('req-ok').text.replaceAll('\n', '\r\n'));
    expect(logLines).toEqual([]);
  });

  it('sends a UTF-8 body in 76-character base64 lines and a non-ASCII subject as RFC 2047 words', async () => {
    const google = fakeGoogle();
    // Malayalam (3 bytes a letter) and one 4-byte character, long enough for several words and lines.
    const subject = 'പുളിക്കൽ മോട്ടോർ ഡ്രൈവിംഗ് സ്കൂൾ \u{1F697} നിങ്ങളുടെ സൈൻ-ഇൻ കോഡ്';
    const text = `നമസ്കാരം പ്രിയ,\n\nകോഡ്: 482913 \u{1F697}\n${'ഇത് ഒരു തവണ മാത്രം പ്രവർത്തിക്കും. '.repeat(4)}`;
    expect(
      await sendMail(MAIL_ENV, { to: 'staff.a@test', subject, text, requestId: 'req-utf8' }, google.fetchFn),
    ).toBe(true);

    const sent = google.sends[0]!.mail;
    expect(sent.subject).toBe(subject);
    expect(sent.text).toBe(text.replaceAll('\n', '\r\n'));

    // Every line of the posted message is plain ASCII and at most 76 characters long.
    const lines = sent.message.split('\r\n');
    for (const line of lines) {
      expect(line).toMatch(/^[\x20-\x7e]{0,76}$/);
    }
    const subjectLines = lines.filter((line) => line.includes('=?UTF-8?B?'));
    expect(subjectLines.length).toBeGreaterThan(1);
    for (const line of subjectLines) {
      expect(line).toMatch(/^(Subject: | )=\?UTF-8\?B\?[A-Za-z0-9+/]+=*\?=$/);
    }
    const bodyLines = lines.slice(lines.indexOf('') + 1);
    expect(bodyLines.length).toBeGreaterThan(1);
    for (const line of bodyLines.slice(0, -1)) {
      expect(line).toHaveLength(76);
    }
  });

  it('keeps the access token in memory until 60 seconds before it expires', async () => {
    const google = fakeGoogle();
    const at = (seconds: number) =>
      setTestClock(new Date(Date.parse(DEFAULT_TEST_CLOCK) + seconds * 1000));

    expect(await sendMail(MAIL_ENV, mail('req-a'), google.fetchFn)).toBe(true);
    expect(await sendMail(MAIL_ENV, mail('req-b'), google.fetchFn)).toBe(true);
    // expires_in is 3599 seconds, so the token is kept for 3539.
    at(3538);
    expect(await sendMail(MAIL_ENV, mail('req-c'), google.fetchFn)).toBe(true);
    expect(google.tokenRequests).toHaveLength(1);
    expect(google.sends.map((s) => s.bearer)).toEqual(Array(3).fill('Bearer ACCESS_TOKEN_1'));

    at(3539);
    expect(await sendMail(MAIL_ENV, mail('req-d'), google.fetchFn)).toBe(true);
    expect(google.tokenRequests).toHaveLength(2);
    expect(google.sends[3]!.bearer).toBe('Bearer ACCESS_TOKEN_2');
  });

  it('returns false and sends nothing when the token endpoint refuses or answers without a token', async () => {
    const refused = fakeGoogle({ tokenStatus: 400, tokenBody: { error: 'invalid_grant' } });
    expect(await sendMail(MAIL_ENV, mail('req-token-400'), refused.fetchFn)).toBe(false);
    expect(refused.sends).toHaveLength(0);

    const empty = fakeGoogle({ tokenBody: { token_type: 'Bearer' } });
    expect(await sendMail(MAIL_ENV, mail('req-token-empty'), empty.fetchFn)).toBe(false);
    expect(empty.sends).toHaveLength(0);

    expect(logLines).toEqual([
      '[req-token-400] Gmail token request failed with status 400',
      '[req-token-empty] Gmail token request answered without an access token',
    ]);
  });

  it('returns false when the send answers 500, without a second try', async () => {
    const google = fakeGoogle({ sendStatuses: [500] });
    expect(await sendMail(MAIL_ENV, mail('req-500'), google.fetchFn)).toBe(false);
    expect(google.tokenRequests).toHaveLength(1);
    expect(google.sends).toHaveLength(1);
    expect(logLines).toEqual(['[req-500] Gmail send failed with status 500']);
  });

  it('on a 401 from the send drops the kept token and tries once more with a fresh one', async () => {
    const google = fakeGoogle({ sendStatuses: [200, 401, 200] });
    expect(await sendMail(MAIL_ENV, mail('req-first'), google.fetchFn)).toBe(true);
    expect(await sendMail(MAIL_ENV, mail('req-retry'), google.fetchFn)).toBe(true);
    expect(google.tokenRequests).toHaveLength(2);
    expect(google.sends.map((s) => s.bearer)).toEqual([
      'Bearer ACCESS_TOKEN_1',
      'Bearer ACCESS_TOKEN_1',
      'Bearer ACCESS_TOKEN_2',
    ]);
    // The fresh token is the one kept for the next send.
    expect(await sendMail(MAIL_ENV, mail('req-next'), google.fetchFn)).toBe(true);
    expect(google.tokenRequests).toHaveLength(2);
    expect(google.sends[3]!.bearer).toBe('Bearer ACCESS_TOKEN_2');
    expect(logLines).toEqual([]);

    // A second 401 is a failure: one retry, not more.
    resetMailTokenCacheForTests();
    const refused = fakeGoogle({ sendStatuses: [401, 401] });
    expect(await sendMail(MAIL_ENV, mail('req-401'), refused.fetchFn)).toBe(false);
    expect(refused.tokenRequests).toHaveLength(2);
    expect(refused.sends).toHaveLength(2);
    expect(logLines).toEqual(['[req-401] Gmail send failed with status 401']);
  });

  it('returns false without a fetch when the client ID, the client secret or the refresh token is missing', async () => {
    const google = fakeGoogle();
    for (const name of ['GOOGLE_WEB_CLIENT_ID', 'GMAIL_CLIENT_SECRET', 'GMAIL_REFRESH_TOKEN'] as const) {
      expect(
        await sendMail({ ...MAIL_ENV, [name]: undefined }, mail(`req-no-${name}`), google.fetchFn),
      ).toBe(false);
      expect(
        await sendMail({ ...MAIL_ENV, [name]: '  ' }, mail(`req-blank-${name}`), google.fetchFn),
      ).toBe(false);
    }
    expect(google.tokenRequests).toHaveLength(0);
    expect(google.sends).toHaveLength(0);
    expect(logLines).toHaveLength(6);
    for (const line of logLines) {
      expect(line).toMatch(/^\[req-(no|blank)-[A-Z_]+\] Mail not sent: .+ is not configured$/);
    }
  });

  it('never throws and never logs a secret, a token, the code or the link', async () => {
    const throwing = (async () => {
      throw new Error(`network down ${CLIENT_SECRET} ${REFRESH_TOKEN} ${RESET_TOKEN}`);
    }) as unknown as typeof fetch;

    expect(await sendMail(MAIL_ENV, mail('req-throw'), throwing)).toBe(false);
    // This refusal carries an access token in its body; it must not reach the log either.
    expect(
      await sendMail(MAIL_ENV, mail('req-token-400'), fakeGoogle({ tokenStatus: 400 }).fetchFn),
    ).toBe(false);
    expect(
      await sendMail(MAIL_ENV, mail('req-500'), fakeGoogle({ sendStatuses: [500] }).fetchFn),
    ).toBe(false);
    expect(
      await sendMail(MAIL_ENV, mail('req-401'), fakeGoogle({ sendStatuses: [401, 401] }).fetchFn),
    ).toBe(false);
    expect(
      await sendMail({ ...MAIL_ENV, GMAIL_REFRESH_TOKEN: undefined }, mail('req-nokey')),
    ).toBe(false);

    const allLogs = logLines.join('\n');
    for (const requestId of ['req-throw', 'req-token-400', 'req-500', 'req-401', 'req-nokey']) {
      expect(allLogs).toContain(`[${requestId}] `);
    }
    for (const secret of NEVER_LOGGED) {
      expect(allLogs).not.toContain(secret);
    }
  });
});
