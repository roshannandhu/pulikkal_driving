import { describe, expect, it, vi } from 'vitest';
import { ApiError, createApiClient } from './client';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('typed API client (P0-T08)', () => {
  it('sends X-Branch, X-Client, X-Requested-With and Idempotency-Key when given', async () => {
    const mockFetch = vi.fn(async () =>
      jsonResponse({ ok: true, time: '2026-12-20T04:30:00Z' }),
    );
    const client = createApiClient({
      client: 'web',
      fetch: mockFetch,
      validateResponses: true,
    });

    const data = await client.epAuth06({
      branch: 'pulikkal',
      idempotencyKey: '11111111-1111-4111-8111-111111111111',
    });

    expect(data).toEqual({ ok: true, time: '2026-12-20T04:30:00Z' });
    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [url, init] = mockFetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/health');
    const headers = init.headers as Record<string, string>;
    expect(headers['X-Branch']).toBe('pulikkal');
    expect(headers['X-Client']).toBe('web');
    expect(headers['X-Requested-With']).toBe('pulikkal');
    expect(headers['Idempotency-Key']).toBe('11111111-1111-4111-8111-111111111111');
    expect(init.credentials).toBe('include');
  });

  it('parses answers with the shared schema in dev builds and throws on mismatch', async () => {
    const mockFetch = vi.fn(async () =>
      jsonResponse({ ok: true, time: '2026-12-20T04:30:00Z', unexpected: true }),
    );
    const client = createApiClient({
      client: 'web',
      fetch: mockFetch,
      validateResponses: true,
    });

    await expect(client.epAuth06()).rejects.toThrow();
  });

  it('converts error responses into typed ApiError including CONFIRM_REQUIRED list', async () => {
    const mockFetch = vi.fn(async () =>
      jsonResponse(
        {
          error: {
            code: 'CONFIRM_REQUIRED',
            message: 'Please confirm before continuing.',
            confirm: [
              {
                code: 'DUPLICATE_PHONE',
                message: 'Another active student uses this number.',
                data: { matches: [{ code: 'PLK-00001', name: 'Rahul' }] },
              },
            ],
          },
        },
        409,
      ),
    );
    const client = createApiClient({ client: 'web', fetch: mockFetch });

    try {
      await client.epAdm01();
      expect.unreachable('Should have thrown ApiError');
    } catch (err) {
      expect(err).toBeInstanceOf(ApiError);
      const apiErr = err as ApiError;
      expect(apiErr.status).toBe(409);
      expect(apiErr.code).toBe('CONFIRM_REQUIRED');
      expect(apiErr.confirm).toHaveLength(1);
      expect(apiErr.confirm?.[0].code).toBe('DUPLICATE_PHONE');
      expect(apiErr.confirm?.[0].data).toEqual({ matches: [{ code: 'PLK-00001', name: 'Rahul' }] });
    }
  });

  it('uses Bearer token without credentials include for android client', async () => {
    const mockFetch = vi.fn(async () =>
      jsonResponse({ items: [] }),
    );
    const client = createApiClient({
      client: 'android',
      getToken: () => 'mock.staff.a@test',
      fetch: mockFetch,
    });

    await client.epAdm01();
    const [, init] = mockFetch.mock.calls[0] as unknown as [string, RequestInit];
    const headers = init.headers as Record<string, string>;
    expect(headers['X-Client']).toBe('android');
    expect(headers['X-Requested-With']).toBeUndefined();
    expect(headers['Authorization']).toBe('Bearer mock.staff.a@test');
    expect(init.credentials).toBeUndefined();
  });

  it('handles 204 logout cleanly', async () => {
    const mockFetch = vi.fn(async () => new Response(null, { status: 204 }));
    const client = createApiClient({ client: 'web', fetch: mockFetch });
    const result = await client.epAuth03();
    expect(result).toBeUndefined();
  });

  it('keeps /api/test/session in its own test-session helper module', async () => {
    const { requestTestSession } = await import('./test-session');
    const mockFetch = vi.fn(async () =>
      jsonResponse({
        user: {
          id: 1,
          email: 'owner@test',
          name: 'Owner',
          role: 'super_admin',
          branch_slug: null,
          staff_id: null,
          picture_url: null,
          active: true,
          last_login_at: null,
        },
        home: '/admin',
      }),
    );
    const result = await requestTestSession(
      { client: 'web', fetch: mockFetch, validateResponses: true },
      { email: 'owner@test', client: 'web' },
    );
    expect(result.home).toBe('/admin');
    const [url, init] = mockFetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/test/session');
    expect((init.headers as Record<string, string>)['X-Requested-With']).toBe('pulikkal');
  });

  it('sends student, settings, staff, search, and multipart file requests properly (P2-T01)', async () => {
    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.startsWith('/api/settings')) {
        return jsonResponse({
          profile: {
            name: 'Pulikkal Motor Driving School',
            short_name: 'Pulikkal',
            address: '',
            phone: '',
          },
          class_defaults: { total_classes: 25, hours_per_class: 4 },
        });
      }
      if (url.startsWith('/api/search')) {
        return jsonResponse({ items: [] });
      }
      if (url === '/api/files') {
        return jsonResponse({ key: 'document/2026/12/a.jpg', mime: 'image/jpeg', size_bytes: 5 });
      }
      if (url.startsWith('/api/files/')) {
        return new Response(new Blob(['hello'], { type: 'text/plain' }), { status: 200 });
      }
      if (url.includes('/documents/')) {
        return new Response(null, { status: 204 });
      }
      if (url.startsWith('/api/staff')) {
        return jsonResponse({ items: [] });
      }
      return jsonResponse({ items: [], next_cursor: null });
    });

    const client = createApiClient({ client: 'web', fetch: mockFetch, validateResponses: true });

    await client.epSet01();
    await client.epDash04({ q: 'pri' });
    await client.epStu01({ category: 'learning', limit: '50' });
    await client.epStf01({ instructors: '1' });
    await client.epStu13(2, 9);

    const fileBlob = new Blob(['hello'], { type: 'image/jpeg' });
    const uploaded = await client.epFile01(fileBlob, 'document', 'id.jpg');
    expect(uploaded.key).toBe('document/2026/12/a.jpg');

    const uploadCall = mockFetch.mock.calls.find(([u]) => String(u) === '/api/files') as unknown as [
      string,
      RequestInit,
    ];
    const uploadInit = uploadCall[1];
    expect(uploadInit.body).toBeInstanceOf(FormData);
    expect((uploadInit.headers as Record<string, string>)['Content-Type']).toBeUndefined();

    const downloaded = await client.epFile02('document/2026/12/a.jpg');
    expect(downloaded).toBeInstanceOf(Blob);
    expect(downloaded.size).toBe(5);
  });

  it('sends class, payment, dues, and dashboard requests with schema validation (P3-T01)', async () => {
    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/classes')) {
        return jsonResponse({
          progress: { total_classes: 25, hours_per_class: 4, completed_classes: 13, class_status: 'in_progress' },
          items: [],
        });
      }
      if (url.startsWith('/api/payments?')) {
        return jsonResponse({
          items: [],
          next_cursor: null,
          totals: { received_paise: 0, refunded_paise: 0, voided_paise: 0, count: 0 },
        });
      }
      if (url.startsWith('/api/dues')) {
        return jsonResponse({
          items: [],
          next_cursor: null,
          totals: { students: 0, outstanding_paise: 0 },
        });
      }
      if (url.startsWith('/api/dashboard/instructor')) {
        return jsonResponse({
          students: 0,
          marked_today: 0,
          marked_this_month: 0,
          almost_done: 0,
          items: [],
        });
      }
      return jsonResponse({
        month: {
          fee_income_paise: 0,
          other_income_paise: 0,
          expenses_paise: 0,
          net_paise: 0,
          previous: { fee_income_paise: 0, other_income_paise: 0, expenses_paise: 0, net_paise: 0 },
        },
        now: {
          students_active: 0,
          students_licence_only: 0,
          students_learning: 0,
          outstanding_paise: 0,
          collection_ratio: 0,
          classes_this_month: 0,
          salary_pending_paise: 0,
        },
        tests_soon: [],
        activity: [],
        trend: [],
        expense_breakdown: [],
      });
    });

    const client = createApiClient({ client: 'web', fetch: mockFetch, validateResponses: true });
    await client.epCls01(2);
    await client.epPay01({ voided: 'all' });
    await client.epPay06({ test_within_days: '7' });
    await client.epDash01({ month: '2026-12' });
    await client.epDash02();

    expect(mockFetch).toHaveBeenCalledTimes(5);
  });

  it('sends WhatsApp admin, branch template, log, estimate, and student messages requests (P4-T01)', async () => {
    const mockFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === '/api/admin/wa/senders' && init?.method === 'GET') {
        return jsonResponse({
          items: [],
          gateway: { last_pull_at: null, version: null, online: true },
        });
      }
      if (url === '/api/admin/wa/senders/1' && init?.method === 'DELETE') {
        return new Response(null, { status: 204 });
      }
      if (url === '/api/wa/status') {
        return jsonResponse({
          sender: null,
          gateway_online: true,
          queue: { pending: 0, failed_24h: 0, expired_24h: 0 },
        });
      }
      if (url === '/api/wa/templates') {
        return jsonResponse({ items: [] });
      }
      if (url === '/api/wa/templates/welcome/preview') {
        return jsonResponse({ text: 'preview' });
      }
      if (url.startsWith('/api/wa/estimate')) {
        return jsonResponse({
          count: 30,
          minutes: 10,
          finishes_at: '2026-12-21T10:10:00.000Z',
          spills_to_next_day: false,
        });
      }
      return jsonResponse({ items: [], next_cursor: null });
    });

    const client = createApiClient({ client: 'web', fetch: mockFetch, validateResponses: true });
    await client.epAdm10();
    await client.epAdm17(1);
    await client.epWa01();
    await client.epWa02({ branch: 'branch2' });
    await client.epWa04('welcome', { body: 'Hi {student_name}' });
    await client.epWa06({ status: 'pending' });
    await client.epWa12({ count: '30' });
    await client.epStu15(2);

    const otherBranchCall = mockFetch.mock.calls.find(([u]) => String(u) === '/api/wa/templates');
    expect((otherBranchCall?.[1]?.headers as Record<string, string>)['X-Branch']).toBe('branch2');
    expect(mockFetch).toHaveBeenCalledTimes(8);
  });
});
