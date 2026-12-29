/**
 * The fake Gmail of T-AUTH-20, 21, 25 and 32 (D-132): the two Google URLs `lib/mail.ts` calls,
 * and the way back from the `raw` it posts to the headers and the UTF-8 text of the message.
 */
export const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
export const GMAIL_SEND_URL = 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send';

const TEST_CLIENT_ID = 'test-google-client-id.apps.googleusercontent.com';
export const FAKE_ACCESS_TOKEN = 'stub-gmail-access-token';
/** Spread into the test Env. GOOGLE_WEB_CLIENT_ID comes from vitest.config.ts. */
export const FAKE_GMAIL_ENV = {
  GMAIL_CLIENT_SECRET: 'stub-gmail-client-secret',
  GMAIL_REFRESH_TOKEN: 'stub-gmail-refresh-token',
  MAIL_FROM: 'Pulikkal Motor Driving School <pulikkalmotors@gmail.com>',
};

export interface SentEmail {
  from: string;
  to: string[];
  /** Decoded: RFC 2047 words are read back to text. */
  subject: string;
  /** The decoded body, with the CRLF line ends of the message. */
  text: string;
  /** The whole RFC 2822 message as it was posted (headers, blank line, base64 body). */
  message: string;
  /** Header name in lower case to its unfolded value. */
  headers: Record<string, string>;
}

function utf8FromBase64(b64: string): string {
  return new TextDecoder().decode(Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0)));
}

/** Decodes the JSON body of a `users.messages.send` call. Throws when `raw` is not base64url. */
export function decodeRawMail(sendBody: unknown): SentEmail {
  const { raw } = JSON.parse(String(sendBody)) as { raw: string };
  if (!/^[A-Za-z0-9_-]+$/.test(raw)) throw new Error('raw is not base64url');
  const message = utf8FromBase64(raw.replaceAll('-', '+').replaceAll('_', '/'));
  const blank = message.indexOf('\r\n\r\n');
  if (blank < 0) throw new Error('No blank line between the headers and the body');

  const headers: Record<string, string> = {};
  for (const line of message.slice(0, blank).replace(/\r\n(?=[ \t])/g, '').split('\r\n')) {
    const colon = line.indexOf(':');
    headers[line.slice(0, colon).toLowerCase()] = line.slice(colon + 1).trim();
  }
  const subject = (headers.subject ?? '').includes('=?UTF-8?B?')
    ? (headers.subject ?? '')
        .split(/\s+/)
        .map((word) => utf8FromBase64(word.slice('=?UTF-8?B?'.length, -'?='.length)))
        .join('')
    : (headers.subject ?? '');

  return {
    from: headers.from ?? '',
    to: [headers.to ?? ''],
    subject,
    text: utf8FromBase64(message.slice(blank + 4).replaceAll('\r\n', '')),
    message,
    headers,
  };
}

export interface FakeGmail {
  sent: SentEmail[];
  tokenCalls: number;
  behavior: 'ok' | 'token500' | 'send500' | 'throw';
}

export function newFakeGmail(): FakeGmail {
  return { sent: [], tokenCalls: 0, behavior: 'ok' };
}

/**
 * Answers the two Gmail URLs as Google would for FAKE_GMAIL_ENV: a token only for the right client ID,
 * client secret and refresh token, and a send only with that token. Null for any other URL.
 */
export function answerFakeGmail(
  gmail: FakeGmail,
  url: string,
  init: RequestInit | undefined,
): Response | null {
  if (url !== GOOGLE_TOKEN_URL && url !== GMAIL_SEND_URL) return null;
  if (gmail.behavior === 'throw') throw new Error('simulated gmail network error');

  if (url === GOOGLE_TOKEN_URL) {
    gmail.tokenCalls += 1;
    if (gmail.behavior === 'token500') return new Response('{}', { status: 500 });
    const form = new URLSearchParams(String(init?.body ?? ''));
    const right =
      init?.method === 'POST' &&
      form.get('grant_type') === 'refresh_token' &&
      form.get('client_id') === TEST_CLIENT_ID &&
      form.get('client_secret') === FAKE_GMAIL_ENV.GMAIL_CLIENT_SECRET &&
      form.get('refresh_token') === FAKE_GMAIL_ENV.GMAIL_REFRESH_TOKEN;
    if (!right) return new Response(JSON.stringify({ error: 'invalid_grant' }), { status: 400 });
    return new Response(
      JSON.stringify({ access_token: FAKE_ACCESS_TOKEN, expires_in: 3599, token_type: 'Bearer' }),
      { status: 200 },
    );
  }

  if (new Headers(init?.headers).get('Authorization') !== `Bearer ${FAKE_ACCESS_TOKEN}`) {
    return new Response('{}', { status: 401 });
  }
  if (gmail.behavior === 'send500') return new Response('{}', { status: 500 });
  gmail.sent.push(decodeRawMail(init?.body));
  return new Response(JSON.stringify({ id: `msg_${gmail.sent.length}` }), { status: 200 });
}
