import type { Env } from '../env';
import { now } from './time';

const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GMAIL_SEND_URL = 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send';
const DEFAULT_MAIL_FROM = 'Pulikkal Motor Driving School <pulikkalmotors@gmail.com>';
const TOKEN_MARGIN_MS = 60 * 1000;
/** 39 bytes are 52 base64 characters: "Subject: =?UTF-8?B?…?=" stays inside the 76 of RFC 2047. */
const SUBJECT_WORD_BYTES = 39;

export interface SendMailInput {
  to: string;
  subject: string;
  text: string;
  requestId: string;
}

type MailEnv = Pick<
  Env,
  'GOOGLE_WEB_CLIENT_ID' | 'GMAIL_CLIENT_SECRET' | 'GMAIL_REFRESH_TOKEN' | 'MAIL_FROM'
>;

let cachedToken: { value: string; expiresAtMs: number } | null = null;

export function resetMailTokenCacheForTests(): void {
  cachedToken = null;
}

function base64Utf8(text: string): string {
  let binary = '';
  for (const b of new TextEncoder().encode(text)) {
    binary += String.fromCharCode(b);
  }
  return btoa(binary);
}

/** RFC 2047: a subject that is not plain ASCII becomes UTF-8 base64 encoded-words, split between characters. */
function encodeSubject(subject: string): string {
  if (/^[\x20-\x7e]*$/.test(subject)) return subject;
  const encoder = new TextEncoder();
  const words: string[] = [];
  let word = '';
  for (const char of subject) {
    if (word && encoder.encode(word + char).length > SUBJECT_WORD_BYTES) {
      words.push(word);
      word = '';
    }
    word += char;
  }
  words.push(word);
  return words.map((w) => `=?UTF-8?B?${base64Utf8(w)}?=`).join('\r\n ');
}

/** The RFC 2822 message, base64url, as `users.messages.send` takes it in `raw`. */
function buildRawMessage(from: string, input: SendMailInput): string {
  const oneLine = (value: string) => value.replace(/[\r\n]+/g, ' ');
  const body = base64Utf8(input.text.replace(/\r?\n/g, '\r\n'));
  const message = [
    `From: ${oneLine(from)}`,
    `To: ${oneLine(input.to)}`,
    `Subject: ${encodeSubject(input.subject)}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    (body.match(/.{1,76}/g) ?? []).join('\r\n'),
  ].join('\r\n');
  return base64Utf8(message).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

/** The access token, from the Worker's memory until 60 seconds before it expires; null (and a log line) when Google refuses. */
async function getAccessToken(
  credentials: { clientId: string; clientSecret: string; refreshToken: string },
  requestId: string,
  fetchFn: typeof fetch,
): Promise<string | null> {
  const nowMs = now().getTime();
  if (cachedToken && nowMs < cachedToken.expiresAtMs) return cachedToken.value;

  const res = await fetchFn(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      client_id: credentials.clientId,
      client_secret: credentials.clientSecret,
      refresh_token: credentials.refreshToken,
    }).toString(),
  });
  if (!res.ok) {
    console.error(`[${requestId}] Gmail token request failed with status ${res.status}`);
    return null;
  }

  const body = (await res.json().catch(() => null)) as {
    access_token?: unknown;
    expires_in?: unknown;
  } | null;
  if (typeof body?.access_token !== 'string' || !body.access_token) {
    console.error(`[${requestId}] Gmail token request answered without an access token`);
    return null;
  }
  const lifetimeMs = typeof body.expires_in === 'number' ? body.expires_in * 1000 : 0;
  cachedToken = { value: body.access_token, expiresAtMs: nowMs + lifetimeMs - TOKEN_MARGIN_MS };
  return body.access_token;
}

/**
 * Sends a plain-text email through the Gmail API with plain fetch, from the owner's Gmail (docs/02 §6.7, D-132).
 * Never throws: logs the failure with requestId and status (never a secret, a token, a code or a link)
 * and returns false.
 */
export async function sendMail(
  env: MailEnv,
  input: SendMailInput,
  fetchFn: typeof fetch = globalThis.fetch,
): Promise<boolean> {
  const clientId = env.GOOGLE_WEB_CLIENT_ID?.trim();
  const clientSecret = env.GMAIL_CLIENT_SECRET?.trim();
  const refreshToken = env.GMAIL_REFRESH_TOKEN?.trim();
  if (!clientId || !clientSecret || !refreshToken) {
    console.warn(
      `[${input.requestId}] Mail not sent: GOOGLE_WEB_CLIENT_ID, GMAIL_CLIENT_SECRET or GMAIL_REFRESH_TOKEN is not configured`,
    );
    return false;
  }
  const credentials = { clientId, clientSecret, refreshToken };

  try {
    const raw = buildRawMessage(env.MAIL_FROM?.trim() || DEFAULT_MAIL_FROM, input);
    const post = (accessToken: string) =>
      fetchFn(GMAIL_SEND_URL, {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ raw }),
      });

    let accessToken = await getAccessToken(credentials, input.requestId, fetchFn);
    if (!accessToken) return false;
    let res = await post(accessToken);
    if (res.status === 401) {
      // The kept token was refused: drop it and try once more with a fresh one.
      cachedToken = null;
      accessToken = await getAccessToken(credentials, input.requestId, fetchFn);
      if (!accessToken) return false;
      res = await post(accessToken);
    }

    if (!res.ok) {
      console.error(`[${input.requestId}] Gmail send failed with status ${res.status}`);
      return false;
    }
    return true;
  } catch (err) {
    const reason = err instanceof Error ? err.name : 'Error';
    console.error(`[${input.requestId}] Gmail fetch error: ${reason}`);
    return false;
  }
}
