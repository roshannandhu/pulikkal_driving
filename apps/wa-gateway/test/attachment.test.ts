import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { FakeWaProvider } from '../src/fake-provider';
import { GatewayJournal } from '../src/journal';
import { createLogger } from '../src/logger';
import { GatewayPuller } from '../src/puller';
import { SessionManager } from '../src/sessions';

// D-134, BR-WA-65, docs/06 §4.3 and §4.4: the receipt PDF of a payment_received job. T-GW-20 to T-GW-22.
const API = 'http://127.0.0.1:8787/api';
const MEDIA_URL =
  'http://127.0.0.1:8787/api/gateway/media/msg-pdf?branch=pulikkal&lease_token=lease-pdf';
const CAPTION = 'നമസ്കാരം അനു, പേയ്‌മെന്റ് ലഭിച്ചു. രസീത് നമ്പർ: PLK-R-000123';
const PDF = new TextEncoder().encode('%PDF-1.7\n... a receipt ...\n%%EOF');
const now = new Date('2026-12-20T04:30:00.000Z');
const dirs: string[] = [];

afterEach(() => {
  for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

type MediaAnswer = () => Promise<Response>;

/** One pull with a receipt job (and, when asked, a text job after it), served by a fake API. */
function setup(media: MediaAnswer, opts: { withTextJob?: boolean; mediaUrl?: string } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pulikkal-gw-pdf-'));
  dirs.push(dir);
  const provider = new FakeWaProvider({
    initialConnectedSenders: [{ senderId: 1, phone: '919847000000' }],
  });
  const journal = new GatewayJournal(path.join(dir, 'journal.sqlite'));
  const lines: string[] = [];
  const logger = createLogger('info', (l) => lines.push(l));
  const sessions = new SessionManager(provider, logger, [1], () => now);
  const acks: Record<string, unknown>[] = [];
  const mediaCalls: { url: string; auth: string | null; redirect?: RequestRedirect }[] = [];
  const jobs = [
    {
      uid: 'msg-pdf',
      branch: 'pulikkal',
      lease_token: 'lease-pdf',
      job: 'message',
      target_type: 'phone',
      target: '919847000002',
      body: CAPTION,
      expires_at: '2026-12-21T04:30:00.000Z',
      attachment: {
        url: opts.mediaUrl ?? MEDIA_URL,
        filename: 'Receipt-PLK-R-000123.pdf',
        mime: 'application/pdf',
      },
    },
    ...(opts.withTextJob
      ? [
          {
            uid: 'msg-text',
            branch: 'pulikkal',
            lease_token: 'lease-text',
            job: 'message',
            target_type: 'phone',
            target: '919847000003',
            body: 'ബാക്കി തുക ഓർമ്മപ്പെടുത്തൽ',
            expires_at: '2026-12-21T04:30:00.000Z',
            attachment: null,
          },
        ]
      : []),
  ];
  const fetchImpl: typeof fetch = async (url, init) => {
    const target = String(url);
    if (target.endsWith('/gateway/pull')) {
      return Response.json({
        server_time: now.toISOString(),
        poll_after_s: 15,
        senders: [
          {
            sender_id: 1,
            desired: 'idle',
            link_method: null,
            link_phone: null,
            gap_min_s: 10,
            gap_max_s: 30,
            jobs,
          },
        ],
      });
    }
    if (target.includes('/gateway/media/')) {
      mediaCalls.push({ url: target, auth: new Headers(init?.headers).get('Authorization'), redirect: init?.redirect });
      const signal = init?.signal;
      return Promise.race([
        media(),
        new Promise<Response>((_, reject) =>
          signal?.addEventListener('abort', () => reject(new Error('aborted'))),
        ),
      ]);
    }
    acks.push(JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>);
    return Response.json({ ok: true });
  };
  const sleeps: number[] = [];
  const puller = new GatewayPuller(
    {
      apiBaseUrl: API,
      gatewaySecret: 'test-secret',
      fetchImpl,
      nowFn: () => now,
      sleepFn: async (ms) => {
        sleeps.push(ms);
      },
      randomFn: () => 0,
      mediaTimeoutMs: 50,
    },
    { provider, journal, sessions, logger },
  );
  return { provider, journal, puller, acks, mediaCalls, lines, sleeps };
}

const pdfAnswer: MediaAnswer = async () =>
  new Response(PDF, { status: 200, headers: { 'Content-Type': 'application/pdf' } });

describe('Receipt PDF in the gateway (D-134)', () => {
  it('T-GW-20: a job with an attachment is sent once as a document with the text as its caption', async () => {
    const { provider, journal, puller, acks, mediaCalls, sleeps } = setup(pdfAnswer, {
      withTextJob: true,
    });
    await puller.tick();

    // D-139: a redirect is refused, so the secret never follows one to another host.
    expect(mediaCalls).toEqual([{ url: MEDIA_URL, auth: 'Bearer test-secret', redirect: 'error' }]);
    expect(provider.sentDocuments).toHaveLength(1);
    expect(provider.sentDocuments[0]).toMatchObject({
      senderId: 1,
      target: { type: 'phone', value: '919847000002' },
      fileName: 'Receipt-PLK-R-000123.pdf',
      mimetype: 'application/pdf',
      caption: CAPTION,
    });
    expect(Array.from(provider.sentDocuments[0]!.bytes)).toEqual(Array.from(PDF));
    // The receipt job sends no text; the text job after it goes as text, one gap between the two.
    expect(provider.sentMessages.map((m) => m.target.value)).toEqual(['919847000003']);
    expect(sleeps).toEqual([10_000]);
    const documentId = provider.sentDocuments[0]!.messageId;
    expect(journal.getSent('msg-pdf')?.wa_message_id).toBe(documentId);
    expect(acks[0]).toEqual({
      uid: 'msg-pdf',
      branch: 'pulikkal',
      lease_token: 'lease-pdf',
      result: 'sent',
      wa_message_id: documentId,
    });
    journal.close();
  });

  const failures: [string, MediaAnswer, string][] = [
    ['404', async () => new Response('not found', { status: 404 }), 'HTTP 404'],
    ['500', async () => new Response('boom', { status: 500 }), 'HTTP 500'],
    ['a time-out', () => new Promise<Response>(() => {}), 'timeout'],
    [
      '3 MB',
      async () => new Response(new Uint8Array(3 * 1024 * 1024).fill(37), { status: 200 }),
      'too large',
    ],
    [
      // D-139: no Content-Length and no end: reading stops past 2 MB instead of running to the time-out.
      'an endless body with no length',
      async () =>
        new Response(
          new ReadableStream<Uint8Array>({
            pull(controller) {
              controller.enqueue(new Uint8Array(64 * 1024).fill(37));
            },
          }),
          { status: 200 },
        ),
      'too large',
    ],
    [
      'a body that is not a PDF',
      async () => new Response('<html>login</html>', { status: 200 }),
      'not a PDF',
    ],
  ];

  for (const [name, answer, reason] of failures) {
    it(`T-GW-21: with ${name} on the media call the text goes alone and the job is acked sent`, async () => {
      const { provider, journal, puller, acks, lines } = setup(answer);
      await puller.tick();

      expect(provider.sentDocuments).toHaveLength(0);
      expect(provider.sentMessages).toHaveLength(1);
      expect(provider.sentMessages[0]).toMatchObject({
        target: { type: 'phone', value: '919847000002' },
        body: CAPTION,
      });
      expect(acks).toEqual([
        {
          uid: 'msg-pdf',
          branch: 'pulikkal',
          lease_token: 'lease-pdf',
          result: 'sent',
          wa_message_id: provider.sentMessages[0]!.messageId,
        },
      ]);
      const failed = lines
        .map((l) => JSON.parse(l) as Record<string, unknown>)
        .filter((l) => l.event === 'job.attachment_failed');
      expect(failed).toHaveLength(1);
      expect(failed[0]).toMatchObject({ uid: 'msg-pdf', branch: 'pulikkal', reason });
      expect(lines.join('\n')).not.toContain('നമസ്കാരം');
      journal.close();
    });
  }

  it('T-GW-21: the secret is never sent to another host; a failing sendDocument acks as a failed send', async () => {
    const other = setup(pdfAnswer, {
      mediaUrl: 'https://elsewhere.example/api/gateway/media/msg-pdf?branch=pulikkal&lease_token=x',
    });
    await other.puller.tick();
    expect(other.mediaCalls).toEqual([]);
    expect(other.provider.sentMessages).toHaveLength(1);
    expect(other.acks[0]).toMatchObject({ result: 'sent' });
    other.journal.close();

    const { provider, journal, puller, acks } = setup(pdfAnswer);
    provider.nextSendError = 'TIMEOUT';
    await puller.tick();
    expect(provider.sentDocuments).toHaveLength(0);
    expect(provider.sentMessages).toHaveLength(0);
    expect(journal.getSent('msg-pdf')).toBeNull();
    expect(acks).toEqual([
      {
        uid: 'msg-pdf',
        branch: 'pulikkal',
        lease_token: 'lease-pdf',
        result: 'failed',
        error_code: 'TIMEOUT',
        error: 'Simulated TIMEOUT',
      },
    ]);
    journal.close();
  });

  it('T-GW-22: the fake provider records a document to a phone, and the type refuses a group target', async () => {
    const provider = new FakeWaProvider({
      initialConnectedSenders: [{ senderId: 1, phone: '919847000000' }],
    });
    const doc = {
      bytes: PDF,
      fileName: 'Receipt-PLK-R-000123.pdf',
      mimetype: 'application/pdf' as const,
      caption: CAPTION,
    };
    const res = await provider.sendDocument(1, { type: 'phone', value: '919847000002' }, doc);
    expect(res.messageId).toMatch(/^fake-msg-/);
    expect(provider.sentDocuments).toEqual([
      {
        senderId: 1,
        target: { type: 'phone', value: '919847000002' },
        ...doc,
        messageId: res.messageId,
      },
    ]);
    // @ts-expect-error a document goes to a phone only (docs/06 §4.4)
    await provider.sendDocument(1, { type: 'group', value: '120363000000000001@g.us' }, doc);
  });
});
