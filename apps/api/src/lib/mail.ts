import type { Env } from '../env';

const RESEND_EMAILS_URL = 'https://api.resend.com/emails';
const DEFAULT_MAIL_FROM = 'Pulikkal Motor Driving School <onboarding@resend.dev>';

export interface SendMailInput {
  to: string;
  subject: string;
  text: string;
  requestId: string;
}

/**
 * Sends a plain-text email through Resend via plain fetch (docs/02 §6.7, D-115).
 * Never throws: logs failure with requestId and status (never the API key, token or link)
 * and returns false.
 */
export async function sendMail(
  env: Pick<Env, 'RESEND_API_KEY' | 'MAIL_FROM'>,
  input: SendMailInput,
  fetchFn: typeof fetch = globalThis.fetch,
): Promise<boolean> {
  const apiKey = env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    console.warn(`[${input.requestId}] Mail not sent: RESEND_API_KEY is not configured`);
    return false;
  }

  const from = env.MAIL_FROM?.trim() || DEFAULT_MAIL_FROM;

  try {
    const res = await fetchFn(RESEND_EMAILS_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [input.to],
        subject: input.subject,
        text: input.text,
      }),
    });

    if (!res.ok) {
      console.error(`[${input.requestId}] Resend email failed with status ${res.status}`);
      return false;
    }

    return true;
  } catch (err) {
    const reason = err instanceof Error ? err.name : 'Error';
    console.error(`[${input.requestId}] Resend email fetch error: ${reason}`);
    return false;
  }
}
