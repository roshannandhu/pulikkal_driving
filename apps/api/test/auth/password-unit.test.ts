import { describe, expect, it, vi } from 'vitest';
import { sendMail } from '../../src/lib/mail';
import { hashPassword, PBKDF2_ITERATIONS, verifyPassword } from '../../src/lib/password';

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

describe('lib/mail.ts unit tests (D-115)', () => {
  it('returns true on 2xx and sends expected JSON payload to Resend', async () => {
    const mockFetch = vi.fn(async () => new Response(JSON.stringify({ id: 'email_1' }), { status: 200 }));
    const ok = await sendMail(
      { RESEND_API_KEY: 'test-key-value', MAIL_FROM: 'School <onboarding@resend.dev>' },
      {
        to: 'staff.a@test',
        subject: 'Reset your password - Pulikkal Motor Driving School',
        text: 'Link: http://localhost:5173/reset-password?token=secret-tok',
        requestId: 'req-ok-1',
      },
      mockFetch as unknown as typeof fetch,
    );

    expect(ok).toBe(true);
    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [url, init] = mockFetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.resend.com/emails');
    expect(init.method).toBe('POST');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer test-key-value');
    expect(JSON.parse(String(init.body))).toEqual({
      from: 'School <onboarding@resend.dev>',
      to: ['staff.a@test'],
      subject: 'Reset your password - Pulikkal Motor Driving School',
      text: 'Link: http://localhost:5173/reset-password?token=secret-tok',
    });
  });

  it('returns false without throwing on 500, thrown fetch, or missing key, and never logs key or token', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const secretToken = 'SUPER_SECRET_RESET_TOKEN_999';
      const secretKey = 'SUPER_SECRET_API_KEY_999';

      const fail500 = await sendMail(
        { RESEND_API_KEY: secretKey, MAIL_FROM: undefined },
        { to: 'staff.a@test', subject: 'Subj', text: `token=${secretToken}`, requestId: 'req-500' },
        (async () => new Response('boom', { status: 500 })) as unknown as typeof fetch,
      );
      expect(fail500).toBe(false);

      const failThrow = await sendMail(
        { RESEND_API_KEY: secretKey, MAIL_FROM: undefined },
        { to: 'staff.a@test', subject: 'Subj', text: `token=${secretToken}`, requestId: 'req-throw' },
        (async () => {
          throw new Error(`network fail with ${secretToken}`);
        }) as unknown as typeof fetch,
      );
      expect(failThrow).toBe(false);

      const failNoKey = await sendMail(
        { RESEND_API_KEY: undefined, MAIL_FROM: undefined },
        { to: 'staff.a@test', subject: 'Subj', text: `token=${secretToken}`, requestId: 'req-nokey' },
      );
      expect(failNoKey).toBe(false);

      const allLogs = [
        ...errorSpy.mock.calls.flat().map(String),
        ...warnSpy.mock.calls.flat().map(String),
      ].join('\n');
      expect(allLogs).toContain('req-500');
      expect(allLogs).toContain('req-throw');
      expect(allLogs).toContain('req-nokey');
      expect(allLogs).not.toContain(secretToken);
      expect(allLogs).not.toContain(secretKey);
    } finally {
      errorSpy.mockRestore();
      warnSpy.mockRestore();
    }
  });
});
