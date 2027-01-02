import { describe, expect, it, vi } from 'vitest';
import { ApiError, PASSWORD_OFF_TEXT, createApiClient } from './client';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('typed API client for fees by instructors, extra classes and the UPI QR (D-073)', () => {
  const key = '11111111-1111-4111-8111-111111111111';

  it('EP-CLS-03 posts the extra classes with its key and parses the answer', async () => {
    const mockFetch = vi.fn(async () =>
      jsonResponse({
        progress: { total_classes: 27, hours_per_class: 4, completed_classes: 25, ground_total: 0, ground_completed: 0, class_status: 'in_progress' },
        added_fee_paise: 100000,
        balance_paise: 650000,
        message: 'queued',
      }),
    );
    const client = createApiClient({ client: 'web', fetch: mockFetch, validateResponses: true });

    const answer = await client.epCls03(4, { count: 2 }, { idempotencyKey: key });

    expect(answer.added_fee_paise).toBe(100000);
    const [url, init] = mockFetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/students/4/extra-classes');
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual({ count: 2 });
    expect((init.headers as Record<string, string>)['Idempotency-Key']).toBe(key);
  });

  it('EP-PAY-09 sends a fee taken by an instructor for approval and parses the request (D-133)', async () => {
    const mockFetch = vi.fn(async () =>
      jsonResponse({
        request: { uid: 'pc-1', amount_paise: 200000, method: 'cash', requested_at: '2026-12-21T05:00:00Z' },
        pending_collection_paise: 200000,
        balance_paise: 500000,
      }),
    );
    const client = createApiClient({ client: 'web', fetch: mockFetch, validateResponses: true });

    const answer = await client.epPay09(2, { amount_paise: 200000, method: 'cash' }, { idempotencyKey: key });

    expect(answer.request.uid).toBe('pc-1');
    expect(answer.pending_collection_paise).toBe(200000);
    const [url, init] = mockFetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/students/2/collect');
    expect(JSON.parse(String(init.body))).toEqual({ amount_paise: 200000, method: 'cash' });
  });

  it('EP-PAY-13 to 15 list, approve and reject the collections that wait (D-133)', async () => {
    const collection = {
      id: 7,
      uid: 'pc-7',
      student: { id: 2, code: 'PLK-00002', name: 'Rahul', whatsapp: '9847000002' },
      instructor: { id: 1, name: 'Arun' },
      amount_paise: 200000,
      method: 'cash',
      reference: null,
      requested_at: '2026-12-21T05:00:00Z',
      status: 'pending',
      decided_at: null,
      decided_by_name: null,
      reject_reason: null,
      payment: null,
      balance_paise: 500000,
    };
    const mockFetch = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({ items: [collection], next_cursor: null, totals: { count: 1, amount_paise: 200000 } }),
      )
      .mockResolvedValueOnce(
        jsonResponse({ collection: { ...collection, status: 'rejected', decided_at: '2026-12-21T06:00:00Z', decided_by_name: 'Priya', reject_reason: 'Wrong amount' } }),
      );
    const client = createApiClient({ client: 'web', fetch: mockFetch, validateResponses: true });

    const list = await client.epPay13({ status: 'pending' });
    expect(list.totals).toEqual({ count: 1, amount_paise: 200000 });
    expect((mockFetch.mock.calls[0] as unknown as [string])[0]).toBe('/api/pending-collections?status=pending');

    const rejected = await client.epPay15(7, { reason: 'Wrong amount' }, { idempotencyKey: key });
    expect(rejected.collection.status).toBe('rejected');
    const [url, init] = mockFetch.mock.calls[1] as unknown as [string, RequestInit];
    expect(url).toBe('/api/pending-collections/7/reject');
    expect(JSON.parse(String(init.body))).toEqual({ reason: 'Wrong amount' });

    mockFetch.mockResolvedValueOnce(jsonResponse({ nonsense: true }));
    await expect(client.epPay14(7, { idempotencyKey: key })).rejects.toBeTruthy();
    const [approveUrl, approveInit] = mockFetch.mock.calls[2] as unknown as [string, RequestInit];
    expect(approveUrl).toBe('/api/pending-collections/7/approve');
    expect(approveInit.method).toBe('POST');
  });

  it('EP-PAY-10 reads the cash that instructors still hold', async () => {
    const mockFetch = vi.fn(async () => jsonResponse({ items: [], total_paise: 0 }));
    const client = createApiClient({ client: 'web', fetch: mockFetch, validateResponses: true });

    await client.epPay10();

    const [url, init] = mockFetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/cash-with-instructors');
    expect(init.method).toBe('GET');
  });

  it('EP-PAY-11 posts a hand-over, and EP-PAY-12 reads the hand-overs filtered by instructor', async () => {
    const handover = {
      id: 1,
      instructor: { id: 1, name: 'Arun' },
      amount_paise: 200000,
      count: 1,
      received_on: '2026-12-21',
      note: null,
      created_at: '2026-12-21T05:00:00Z',
      created_by_name: 'Priya',
      deleted_paise: 0,
    };
    const mockFetch = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ handover }))
      .mockResolvedValueOnce(jsonResponse({ items: [handover], next_cursor: null }));
    const client = createApiClient({ client: 'web', fetch: mockFetch, validateResponses: true });

    await client.epPay11({ instructor_staff_id: 1, payment_ids: [7] }, { idempotencyKey: key });
    await client.epPay12({ instructor_staff_id: '1' });

    const [postUrl, postInit] = mockFetch.mock.calls[0] as unknown as [string, RequestInit];
    const [listUrl] = mockFetch.mock.calls[1] as unknown as [string];
    expect(postUrl).toBe('/api/cash-handovers');
    expect(postInit.method).toBe('POST');
    expect(listUrl).toBe('/api/cash-handovers?instructor_staff_id=1');
  });

  it('EP-SET-03 answers the branch QR picture as a file', async () => {
    const mockFetch = vi.fn(
      async () => new Response(new Blob(['qr']), { status: 200, headers: { 'Content-Type': 'image/png' } }),
    );
    const client = createApiClient({ client: 'web', fetch: mockFetch, validateResponses: true });

    const picture = await client.epSet03();

    expect(picture).toBeInstanceOf(Blob);
    const [url] = mockFetch.mock.calls[0] as unknown as [string];
    expect(url).toBe('/api/settings/payment-qr');
  });
});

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
          class_defaults: { road_classes: 25, ground_classes: 5, hours_per_class: 4 },
        });
      }
      if (url.startsWith('/api/search')) {
        return jsonResponse({ items: [] });
      }
      if (url === '/api/files') {
        return jsonResponse({ key: 'bill/2026/12/a.jpg', mime: 'image/jpeg', size_bytes: 5 });
      }
      if (url.startsWith('/api/files/')) {
        return new Response(new Blob(['hello'], { type: 'text/plain' }), { status: 200 });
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

    const fileBlob = new Blob(['hello'], { type: 'image/jpeg' });
    const uploaded = await client.epFile01(fileBlob, 'bill', 'bill.jpg');
    expect(uploaded.key).toBe('bill/2026/12/a.jpg');

    const uploadCall = mockFetch.mock.calls.find(([u]) => String(u) === '/api/files') as unknown as [
      string,
      RequestInit,
    ];
    const uploadInit = uploadCall[1];
    expect(uploadInit.body).toBeInstanceOf(FormData);
    expect((uploadInit.headers as Record<string, string>)['Content-Type']).toBeUndefined();

    const downloaded = await client.epFile02('bill/2026/12/a.jpg');
    expect(downloaded).toBeInstanceOf(Blob);
    expect(downloaded.size).toBe(5);
  });

  it('sends class, payment, dues, and dashboard requests with schema validation (P3-T01)', async () => {
    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/classes')) {
        return jsonResponse({
          progress: { total_classes: 25, hours_per_class: 4, completed_classes: 13, ground_total: 0, ground_completed: 0, class_status: 'in_progress' },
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
          pending: [],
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
          students_learning_licence: 0,
          students_learning: 0,
          students_licence_only: 0,
          outstanding_paise: 0,
          collection_ratio: 0,
          classes_this_month: 0,
          salary_pending_paise: 0,
        },
        tests: { learners: [], driving: [] },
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

  it('sends group requests with schema validation (P5-T01)', async () => {
    const group = {
      id: 1,
      name: 'December 2026 · Male',
      gender: 'male',
      start_date: '2026-12-01',
      end_date: '2026-12-31',
      wa_status: 'ready',
      invite_link: 'https://chat.whatsapp.com/abc',
      wa_error: null, members_checked_at: null,
      archived: false,
      member_count: 3,
      invited_count: 1,
      added_count: 0,
      waiting_count: 2,
      direct_add: true,
    };
    const estimate = {
      count: 1,
      minutes: 1,
      finishes_at: '2026-12-21T10:01:00.000Z',
      spills_to_next_day: false,
    };
    const queued = { queued: 1, skipped: [], estimate };

    const mockFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method;
      if (url === '/api/groups?archived=yes' && method === 'GET') {
        return jsonResponse({ items: [group], unplaced: 2 });
      }
      if (url === '/api/groups/batch' && method === 'POST') {
        return jsonResponse({ groups: [group, { ...group, id: 2, gender: 'female' }], placed: 4 });
      }
      if (url === '/api/groups/1' && method === 'GET') {
        return jsonResponse({ group, members: [] });
      }
      if (url === '/api/groups/1' && method === 'PATCH') {
        return jsonResponse({ group, brought_in: 0 });
      }
      if (url === '/api/groups/1/members' && method === 'POST') {
        return jsonResponse({ added: 1, moved: 0 });
      }
      if (url === '/api/groups/1/members/2' && method === 'DELETE') {
        return new Response(null, { status: 204 });
      }
      if (url === '/api/groups/1/check-members' && method === 'POST') {
        return jsonResponse({ group, queued: true });
      }
      if (url === '/api/groups/1/send-invites' && method === 'POST') {
        return jsonResponse(queued);
      }
      throw new Error(`Unexpected ${method} ${url}`);
    });

    const client = createApiClient({ client: 'web', fetch: mockFetch, validateResponses: true });
    await client.epGrp01({ archived: 'yes' });
    await client.epGrp02({
      start_date: '2026-12-01',
      end_date: '2026-12-31',
      male_invite_link: 'https://chat.whatsapp.com/boys',
      female_invite_link: 'https://chat.whatsapp.com/girls',
    });
    await client.epGrp03(1);
    await client.epGrp04(1, { archived: true });
    await client.epGrp05(1, { student_ids: [2, 3] });
    await client.epGrp06(1, 2);
    await client.epGrp11(1);
    await client.epGrp08(1, { student_ids: [2], dry_run: true });

    expect(mockFetch).toHaveBeenCalledTimes(8);
    const calls = mockFetch.mock.calls as unknown as [string, RequestInit][];
    expect(calls[0][0]).toBe('/api/groups?archived=yes');
    expect(calls[0][1].method).toBe('GET');
    expect(calls[1][0]).toBe('/api/groups/batch');
    expect(calls[1][1].method).toBe('POST');
    expect(JSON.parse(String(calls[1][1].body))).toEqual({
      start_date: '2026-12-01',
      end_date: '2026-12-31',
      male_invite_link: 'https://chat.whatsapp.com/boys',
      female_invite_link: 'https://chat.whatsapp.com/girls',
    });
    expect(calls[2][0]).toBe('/api/groups/1');
    expect(calls[2][1].method).toBe('GET');
    expect(calls[3][0]).toBe('/api/groups/1');
    expect(calls[3][1].method).toBe('PATCH');
    expect(JSON.parse(String(calls[3][1].body))).toEqual({ archived: true });
    expect(calls[4][0]).toBe('/api/groups/1/members');
    expect(calls[4][1].method).toBe('POST');
    expect(JSON.parse(String(calls[4][1].body))).toEqual({ student_ids: [2, 3] });
    expect(calls[5][0]).toBe('/api/groups/1/members/2');
    expect(calls[5][1].method).toBe('DELETE');
    expect(calls[6][0]).toBe('/api/groups/1/check-members');
    expect(calls[6][1].method).toBe('POST');
    expect(calls[7][0]).toBe('/api/groups/1/send-invites');
    expect(calls[7][1].method).toBe('POST');
    expect(JSON.parse(String(calls[7][1].body))).toEqual({ student_ids: [2], dry_run: true });
  });

  it('sends Road Safety Class, reminder and announcement requests (P5-T01)', async () => {
    const safetyClass = {
      id: 1,
      name: 'Road Safety Class · December',
      class_date: '2026-12-15',
      start_time: '10:00',
      place: 'Pulikkal Hall',
      note: null,
      reminders: [{ days_before: 1, time: '09:30' }],
      status: 'scheduled',
      copied_from_id: null,
      counts: { invited: 5, present: 3, absent: 1 },
      groups: [{ id: 1, name: 'Pulikkal Boys Dec 2026' }],
    };
    const attendance = {
      student: { id: 2, code: 'PLK-00002', name: 'Rahul', whatsapp: '919876543210' },
      status: 'present',
      marked_at: '2026-12-15T05:00:00Z',
      marked_by_name: 'Priya',
    };
    const estimate = {
      count: 1,
      minutes: 1,
      finishes_at: '2026-12-21T10:01:00.000Z',
      spills_to_next_day: false,
    };
    const queued = { queued: 1, skipped: [], estimate };

    const mockFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method;
      if (url === '/api/safety-classes?status=scheduled' && method === 'GET') {
        return jsonResponse({ items: [safetyClass], next_cursor: null });
      }
      if (url === '/api/safety-classes' && method === 'POST') {
        return jsonResponse({
          safety_class: safetyClass,
          invited: 1,
          left_out: [],
          estimate,
        });
      }
      if (url === '/api/safety-classes/1' && method === 'GET') {
        return jsonResponse({
          safety_class: safetyClass,
          attendance: [attendance],
          reminders_sent: [{ index: 0, queued: 1, sent: 1, failed: 0, expired: 0 }],
        });
      }
      if (url === '/api/safety-classes/1' && method === 'PATCH') {
        return jsonResponse({ safety_class: safetyClass, notified: queued });
      }
      if (url === '/api/safety-classes/1/cancel' && method === 'POST') {
        return jsonResponse({ safety_class: { ...safetyClass, status: 'cancelled' }, notified: null });
      }
      if (url === '/api/safety-classes/1/invitees' && method === 'POST') {
        return jsonResponse({ invited: 1, left_out: [] });
      }
      if (url === '/api/safety-classes/1/invitees/2' && method === 'DELETE') {
        return new Response(null, { status: 204 });
      }
      if (url === '/api/safety-classes/1/attendance' && method === 'PUT') {
        return jsonResponse({ safety_class: safetyClass, attendance: [attendance] });
      }
      if (url === '/api/safety-classes/1/copy' && method === 'POST') {
        return jsonResponse({ safety_class: safetyClass, invited: 1 });
      }
      if (url === '/api/safety-classes/candidates?group_ids=1%2C2' && method === 'GET') {
        return jsonResponse({ items: [] });
      }
      if (url === '/api/students/2/remind' && method === 'POST') {
        return jsonResponse({ message: 'queued' });
      }
      if (url === '/api/dues/remind' && method === 'POST') {
        return jsonResponse(queued);
      }
      if (url === '/api/wa/announce' && method === 'POST') {
        return jsonResponse(queued);
      }
      if (url === '/api/wa/send-template' && method === 'POST') {
        return jsonResponse(queued);
      }
      throw new Error(`Unexpected ${method} ${url}`);
    });

    const client = createApiClient({ client: 'web', fetch: mockFetch, validateResponses: true });
    await client.epSaf01({ status: 'scheduled' });
    await client.epSaf02({ class_date: '2026-12-15', start_time: '10:00' });
    await client.epSaf03(1);
    await client.epSaf04(1, { notify: true });
    await client.epSaf05(1, { notify: false });
    await client.epSaf06(1, { group_ids: [1], include_attended: false });
    await client.epSaf07(1, 2);
    await client.epSaf08(1, { marks: [{ student_id: 2, status: 'present' }] });
    await client.epSaf09(1, { class_date: '2027-01-10', start_time: '11:00' });
    await client.epSaf10({ group_ids: '1,2' });
    await client.epPay07(2);
    await client.epPay08({ scope: 'all', dry_run: true });
    await client.epWa10({ body: 'Class tomorrow', scope: 'all_active', dry_run: true });
    await client.epWa11({ kind: 'welcome', student_ids: [2], dry_run: true });

    expect(mockFetch).toHaveBeenCalledTimes(14);
    const calls = mockFetch.mock.calls as unknown as [string, RequestInit][];
    expect(calls[0][0]).toBe('/api/safety-classes?status=scheduled');
    expect(calls[0][1].method).toBe('GET');
    expect(calls[1][0]).toBe('/api/safety-classes');
    expect(calls[1][1].method).toBe('POST');
    expect(JSON.parse(String(calls[1][1].body))).toEqual({
      class_date: '2026-12-15',
      start_time: '10:00',
    });
    expect(calls[2][0]).toBe('/api/safety-classes/1');
    expect(calls[2][1].method).toBe('GET');
    expect(calls[3][0]).toBe('/api/safety-classes/1');
    expect(calls[3][1].method).toBe('PATCH');
    expect(JSON.parse(String(calls[3][1].body))).toEqual({ notify: true });
    expect(calls[4][0]).toBe('/api/safety-classes/1/cancel');
    expect(calls[4][1].method).toBe('POST');
    expect(JSON.parse(String(calls[4][1].body))).toEqual({ notify: false });
    expect(calls[5][0]).toBe('/api/safety-classes/1/invitees');
    expect(calls[5][1].method).toBe('POST');
    expect(JSON.parse(String(calls[5][1].body))).toEqual({
      group_ids: [1],
      include_attended: false,
    });
    expect(calls[6][0]).toBe('/api/safety-classes/1/invitees/2');
    expect(calls[6][1].method).toBe('DELETE');
    expect(calls[7][0]).toBe('/api/safety-classes/1/attendance');
    expect(calls[7][1].method).toBe('PUT');
    expect(JSON.parse(String(calls[7][1].body))).toEqual({
      marks: [{ student_id: 2, status: 'present' }],
    });
    expect(calls[8][0]).toBe('/api/safety-classes/1/copy');
    expect(calls[8][1].method).toBe('POST');
    expect(JSON.parse(String(calls[8][1].body))).toEqual({
      class_date: '2027-01-10',
      start_time: '11:00',
    });
    expect(calls[9][0]).toBe('/api/safety-classes/candidates?group_ids=1%2C2');
    expect(calls[9][1].method).toBe('GET');
    expect(calls[10][0]).toBe('/api/students/2/remind');
    expect(calls[10][1].method).toBe('POST');
    expect(calls[11][0]).toBe('/api/dues/remind');
    expect(calls[11][1].method).toBe('POST');
    expect(JSON.parse(String(calls[11][1].body))).toEqual({ scope: 'all', dry_run: true });
    expect(calls[12][0]).toBe('/api/wa/announce');
    expect(calls[12][1].method).toBe('POST');
    expect(JSON.parse(String(calls[12][1].body))).toEqual({
      body: 'Class tomorrow',
      scope: 'all_active',
      dry_run: true,
    });
    expect(calls[13][0]).toBe('/api/wa/send-template');
    expect(calls[13][1].method).toBe('POST');
    expect(JSON.parse(String(calls[13][1].body))).toEqual({
      kind: 'welcome',
      student_ids: [2],
      dry_run: true,
    });
  });

  it('sends money, category and vehicle requests (P6-T01)', async () => {
    const category = {
      id: 2,
      name: 'Petrol',
      type: 'expense',
      system_key: 'petrol',
      active: true,
      sort_order: 2,
    };
    const transaction = {
      id: 1,
      type: 'expense',
      category,
      amount_paise: 150000,
      txn_date: '2026-12-10',
      method: 'cash',
      note: null,
      bill_key: null,
      staff: null,
      salary_kind: null,
      salary_month: null,
      vehicle_no: 'KL10AB1234',
      litres_milli: 14500,
      odometer_km: 12450,
      station: 'HP Pump',
      created_at: '2026-12-10T06:00:00Z',
      created_by_name: 'Priya',
      updated_at: null,
      voided_at: null,
      voided_by_name: null,
      void_reason: null,
      link: null,
    };

    const mockFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method;
      if (url.startsWith('/api/transactions?') && method === 'GET') {
        return jsonResponse({
          items: [transaction],
          next_cursor: null,
          totals: { expense_paise: 150000, income_paise: 0, count: 1 },
        });
      }
      if (url === '/api/transactions' && method === 'POST') {
        return jsonResponse({ transaction });
      }
      if (url === '/api/transactions/1' && method === 'PATCH') {
        return jsonResponse({ transaction });
      }
      if (url === '/api/transactions/1/void' && method === 'POST') {
        return jsonResponse({ transaction });
      }
      if (url.startsWith('/api/expense-categories') && method === 'GET') {
        return jsonResponse({ items: [category] });
      }
      if (url === '/api/expense-categories' && method === 'POST') {
        return jsonResponse(category);
      }
      if (url === '/api/expense-categories/2' && method === 'PATCH') {
        return jsonResponse(category);
      }
      if (url === '/api/vehicles' && method === 'GET') {
        return jsonResponse({
          items: [{ vehicle_no: 'KL10AB1234', last_odometer_km: 12450, last_date: '2026-12-10' }],
        });
      }
      throw new Error(`Unexpected ${method} ${url}`);
    });

    const client = createApiClient({ client: 'web', fetch: mockFetch, validateResponses: true });
    await client.epTxn01({ type: 'expense' });
    await client.epTxn02({
      type: 'expense',
      category_id: 2,
      amount_paise: 150000,
      txn_date: '2026-12-10',
      method: 'cash',
    });
    await client.epTxn03(1, { note: 'Updated' });
    await client.epTxn04(1, { reason: 'Duplicate entry' });
    await client.epTxn05({ active: 'yes' });
    await client.epTxn06({ name: 'Tea', type: 'expense' });
    await client.epTxn07(2, { sort_order: 3 });
    await client.epTxn08();

    expect(mockFetch).toHaveBeenCalledTimes(8);
  });

  it('sends salary, report, alert, overview and audit requests (P6-T01)', async () => {
    const staff = {
      id: 1,
      name: 'Arun',
      phone: '9847000011',
      designation: 'Instructor',
      is_instructor: true,
      monthly_salary_paise: 1800000,
      join_date: '2025-01-01',
      address: null,
      notes: null,
      user_id: 3,
      active: true,
      permissions: { collect_fees: false, add_extra_classes: false, add_students: [] },
    };
    const salaryMonth = {
      month: '2026-12',
      payable_paise: 1800000,
      paid_paise: 0,
      pending_paise: 1800000,
      bonus_paise: 0,
      note: null,
      payments: [],
    };
    const tx = {
      id: 1,
      type: 'expense',
      category: {
        id: 1,
        name: 'Salary',
        type: 'expense',
        system_key: 'salary',
        active: true,
        sort_order: 1,
      },
      amount_paise: 500000,
      txn_date: '2026-12-10',
      method: 'cash',
      note: null,
      bill_key: null,
      staff: { id: 1, name: 'Arun' },
      salary_kind: 'advance',
      salary_month: '2026-12',
      vehicle_no: null,
      litres_milli: null,
      odometer_km: null,
      station: null,
      created_at: '2026-12-10T06:00:00Z',
      created_by_name: 'Priya',
      updated_at: null,
      voided_at: null,
      voided_by_name: null,
      void_reason: null,
      link: null,
    };
    const monthFigs = {
      fee_income_paise: 0,
      other_income_paise: 0,
      expenses_paise: 0,
      net_paise: 0,
      previous: {
        fee_income_paise: 0,
        other_income_paise: 0,
        expenses_paise: 0,
        net_paise: 0,
      },
    };
    const nowFigs = {
      students_active: 0,
      students_learning_licence: 0,
      students_learning: 0,
      students_licence_only: 0,
      outstanding_paise: 0,
      collection_ratio: 0,
      classes_this_month: 0,
      salary_pending_paise: 0,
    };

    const mockFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method;
      if (url.startsWith('/api/staff/1/salary?year=2026') && method === 'GET') {
        return jsonResponse({ staff, months: [salaryMonth] });
      }
      if (url === '/api/staff/1/salary/2026-12' && method === 'PUT') {
        return jsonResponse(salaryMonth);
      }
      if (url === '/api/staff/1/salary-payments' && method === 'POST') {
        return jsonResponse({ transaction: tx, month: salaryMonth });
      }
      if (url.startsWith('/api/salary?month=2026-12') && method === 'GET') {
        return jsonResponse({
          month: '2026-12',
          items: [],
          totals: { payable_paise: 0, paid_paise: 0, pending_paise: 0, bonus_paise: 0 },
        });
      }
      if (url.startsWith('/api/reports/collections') && method === 'GET') {
        return jsonResponse({
          kind: 'collections',
          from: '2026-12-01',
          to: '2026-12-20',
          columns: [],
          rows: [],
          totals: null,
        });
      }
      if (url === '/api/alerts' && method === 'GET') {
        return jsonResponse({ items: [] });
      }
      if (url === '/api/admin/overview?month=2026-12' && method === 'GET') {
        return jsonResponse({
          month: '2026-12',
          branches: [],
          combined: { month: monthFigs, now: nowFigs },
          senders: [],
          voids: { count: 0, amount_paise: 0 },
        });
      }
      if (url === '/api/audit?entity=payments' && method === 'GET') {
        return jsonResponse({ items: [], next_cursor: null });
      }
      throw new Error(`Unexpected ${method} ${url}`);
    });

    const client = createApiClient({ client: 'web', fetch: mockFetch, validateResponses: true });
    await client.epStf05(1, { year: '2026' });
    await client.epStf06(1, '2026-12', { payable_paise: 1800000, note: 'Same' });
    await client.epStf07(1, {
      salary_kind: 'advance',
      salary_month: '2026-12',
      amount_paise: 500000,
      method: 'cash',
      txn_date: '2026-12-10',
    });
    await client.epStf08({ month: '2026-12' });
    await client.epRep01('collections', { from: '2026-12-01', to: '2026-12-20' });
    await client.epDash03();
    await client.epAdm07({ month: '2026-12' });
    await client.epAud01({ entity: 'payments' });

    expect(mockFetch).toHaveBeenCalledTimes(8);
  });
});

describe('typed API client for stage F20 (D-090 to D-097)', () => {
  const key = '22222222-2222-4222-8222-222222222222';
  const student = {
    id: 2,
    code: 'PLK-00002',
    category: 'learning_licence',
    name: 'Ameer Khan',
    whatsapp: '9847011002',
    alt_phone: null,
    gender: 'male',
    dob: null,
    address: null,
    licence_class: 'LMV',
    licence_app_no: null,
    stage: 'learners_passed',
    enrol_date: '2026-12-01',
    learners_test_date: null,
    learners_passed_on: '2026-12-05',
    test_date: null,
    instructor: { id: 1, name: 'Arun' },
    licence_no: null,
    licence_issued_on: null,
    money: { total_fee_paise: 900000, paid_paise: 500000, balance_paise: 400000, payment_status: 'partial' },
    discount_paise: 100000,
    discount_reason: 'Family',
    classes: { total_classes: 25, hours_per_class: 4, completed_classes: 12, ground_total: 0, ground_completed: 0, class_status: 'in_progress' },
    past: false,
    wa_blocked: false,
    wa_invalid: false,
    notes: null,
    status: 'active',
    archived_at: null,
    archived_reason: null,
    group: null,
    safety: { state: 'none', date: null },
    created_at: '2026-12-01T04:30:00Z',
    created_by_name: 'Priya',
  };
  const lite = {
    id: 2,
    code: 'PLK-00002',
    category: 'learning_licence',
    name: 'Ameer Khan',
    whatsapp: '9847011002',
    alt_phone: null,
    gender: 'male',
    licence_class: 'LMV',
    stage: 'licence_issued',
    learners_test_date: null,
    learners_passed_on: '2026-08-02',
    test_date: null,
    classes: { total_classes: 25, hours_per_class: 4, completed_classes: 25, ground_total: 0, ground_completed: 0, class_status: 'completed' },
    balance_paise: 0,
    extra_class_fee_paise: 50000,
    pending_collection_paise: 0,
  };

  function mock(answer: unknown) {
    return vi.fn(async () => jsonResponse(answer));
  }
  function call(fn: ReturnType<typeof mock>): [string, RequestInit] {
    return fn.mock.calls[0] as unknown as [string, RequestInit];
  }

  it('EP-STU-16 reads the past-student folders', async () => {
    const fetchMock = mock({ items: [{ instructor: null, count: 1 }], total: 1 });
    const client = createApiClient({ client: 'web', fetch: fetchMock, validateResponses: true });
    const answer = await client.epStu16();
    expect(answer.total).toBe(1);
    const [url, init] = call(fetchMock);
    expect(url).toBe('/api/students/past/folders');
    expect(init.method).toBe('GET');
  });

  it('EP-STU-17 posts the discount with its key', async () => {
    const fetchMock = mock({ student });
    const client = createApiClient({ client: 'web', fetch: fetchMock, validateResponses: true });
    await client.epStu17(2, { discount_paise: 100000, reason: 'Family' }, { idempotencyKey: key });
    const [url, init] = call(fetchMock);
    expect(url).toBe('/api/students/2/discount');
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual({ discount_paise: 100000, reason: 'Family' });
    expect((init.headers as Record<string, string>)['Idempotency-Key']).toBe(key);
  });

  it('EP-STU-18 posts the stage of an own student and parses the past flag', async () => {
    const fetchMock = mock({ student: lite, past: true });
    const client = createApiClient({ client: 'android', fetch: fetchMock, validateResponses: true });
    const answer = await client.epStu18(2, { stage: 'licence_issued', licence_no: 'KL1' });
    expect(answer.past).toBe(true);
    const [url, init] = call(fetchMock);
    expect(url).toBe('/api/students/2/stage');
    expect(JSON.parse(String(init.body))).toEqual({ stage: 'licence_issued', licence_no: 'KL1' });
  });

  it('EP-STU-19 posts a new student by an instructor with its key; the answer is the waiting entry (D-136)', async () => {
    const fetchMock = mock({
      pending_student: {
        id: 4,
        name: 'Rahul Kumar',
        category: 'learning_licence',
        licence_class: 'LMV',
        requested_at: '2026-12-20T04:30:00Z',
        payment: { amount_paise: 200000, method: 'cash' },
      },
    });
    const client = createApiClient({ client: 'android', fetch: fetchMock, validateResponses: true });
    const body = {
      category: 'learning_licence' as const,
      name: 'Rahul Kumar',
      whatsapp: '9847011223',
      gender: 'male' as const,
      dob: '2004-05-14',
      licence_class: 'LMV',
      enrol_date: '2026-12-20',
      payment: { amount_paise: 200000, method: 'cash' as const },
    };
    const answer = await client.epStu19(body, { idempotencyKey: key });
    expect(answer.pending_student.payment?.amount_paise).toBe(200000);
    const [url, init] = call(fetchMock);
    expect(url).toBe('/api/students/enrol');
    expect(JSON.parse(String(init.body))).toEqual(body);
    expect((init.headers as Record<string, string>)['Idempotency-Key']).toBe(key);
  });

  it('EP-STU-23 to 25 list, approve and reject students added by instructors (D-136)', async () => {
    const pending = {
      id: 4,
      uid: 'ps-4',
      instructor: { id: 1, name: 'Arun' },
      requested_at: '2026-12-19T04:30:00Z',
      form: {
        category: 'learning_licence',
        name: 'Rahul Kumar',
        whatsapp: '9847011223',
        gender: 'male',
        dob: '2004-05-14',
        licence_class: 'LMV',
        enrol_date: '2026-12-19',
      },
      status: 'pending',
      decided_at: null,
      decided_by_name: null,
      reject_reason: null,
      student: null,
    };
    const listMock = mock({ items: [pending], next_cursor: null, totals: { count: 1 } });
    const client = createApiClient({ client: 'web', fetch: listMock, validateResponses: true });
    const list = await client.epStu23({ status: 'pending' });
    expect(list.items[0]?.form.name).toBe('Rahul Kumar');
    expect(call(listMock)[0]).toBe('/api/pending-students?status=pending');

    const rejectMock = mock({
      pending_student: { ...pending, status: 'rejected', decided_at: '2026-12-20T05:00:00Z', decided_by_name: 'Priya', reject_reason: 'Duplicate entry' },
    });
    const rejectClient = createApiClient({ client: 'web', fetch: rejectMock, validateResponses: true });
    const rejected = await rejectClient.epStu25(4, { reason: 'Duplicate entry' }, { idempotencyKey: key });
    expect(rejected.pending_student.status).toBe('rejected');
    const [url, init] = call(rejectMock);
    expect(url).toBe('/api/pending-students/4/reject');
    expect(JSON.parse(String(init.body))).toEqual({ reason: 'Duplicate entry' });
  });

  it('EP-GRP-09 marks members as added', async () => {
    const group = {
      id: 1, name: 'Pulikkal Boys Dec 2026', gender: 'male', start_date: '2026-12-01', end_date: '2026-12-31',
      wa_status: 'ready', invite_link: 'https://chat.whatsapp.com/abc', wa_error: null, members_checked_at: null, archived: false,
      member_count: 1, invited_count: 0, added_count: 1, waiting_count: 0, direct_add: true,
    };
    const fetchMock = mock({
      group,
      members: [
        {
          student: { id: 2, code: 'PLK-00002', name: 'Ameer Khan', whatsapp: '9847011002' },
          source: 'learners_passed',
          added_at: '2026-12-05T05:00:00Z',
          added_by_name: 'Priya',
          invite_sent_at: null,
          wa_added_at: '2026-12-06T05:00:00Z',
          add_queued_at: null,
          add_error: null,
          state: 'in_group',
          wrong_gender: false,
        },
      ],
    });
    const client = createApiClient({ client: 'web', fetch: fetchMock, validateResponses: true });
    const answer = await client.epGrp09(1, { student_ids: [2], added: true });
    expect(answer.members[0].wa_added_at).not.toBeNull();
    const [url, init] = call(fetchMock);
    expect(url).toBe('/api/groups/1/members/mark-added');
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual({ student_ids: [2], added: true });
  });

  it('EP-GRP-10 queues the direct add with its key (D-103); EP-GRP-11 checks who joined (D-113)', async () => {
    const group = {
      id: 1, name: 'Pulikkal Boys Dec 2026', gender: 'male', start_date: '2026-12-01', end_date: '2026-12-31',
      wa_status: 'ready', invite_link: 'https://chat.whatsapp.com/abc', wa_error: null, members_checked_at: null, archived: false,
      member_count: 2, invited_count: 0, added_count: 0, waiting_count: 1, direct_add: true,
    };
    const member = {
      student: { id: 2, code: 'PLK-00002', name: 'Ameer Khan', whatsapp: '9847011002' },
      source: 'learners_passed',
      added_at: '2026-12-05T05:00:00Z',
      added_by_name: 'Priya',
      invite_sent_at: null,
      wa_added_at: null,
      add_queued_at: '2026-12-06T05:00:00Z',
      add_error: null,
      state: 'adding',
      wrong_gender: false,
    };
    const addMock = mock({
      group,
      members: [member],
      queued: 1,
      skipped: [{ student: { id: 3, code: 'PLK-00003', name: 'Sneha', whatsapp: '9847011003' }, reason: 'limit_reached' }],
    });
    const client = createApiClient({ client: 'web', fetch: addMock, validateResponses: true });
    const answer = await client.epGrp10(1, { student_ids: [2, 3] }, { idempotencyKey: key });
    expect(answer.queued).toBe(1);
    expect(answer.skipped[0].reason).toBe('limit_reached');
    expect(answer.members[0].add_queued_at).not.toBeNull();
    const [url, init] = call(addMock);
    expect(url).toBe('/api/groups/1/wa-add');
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual({ student_ids: [2, 3] });
    expect((init.headers as Record<string, string>)['Idempotency-Key']).toBe(key);

    const checkMock = mock({ group, queued: true });
    const checker = createApiClient({ client: 'web', fetch: checkMock, validateResponses: true });
    expect((await checker.epGrp11(1)).queued).toBe(true);
    const [checkUrl, checkInit] = call(checkMock);
    expect(checkUrl).toBe('/api/groups/1/check-members');
    expect(checkInit.method).toBe('POST');
  });

  it('EP-GRP-12 and EP-GRP-13 send dry_run and parse the answer of each mode (D-129)', async () => {
    const student = { id: 2, code: 'PLK-00002', name: 'Ameer Khan', whatsapp: '9847011002' };
    const estimate = { count: 1, minutes: 1, finishes_at: '2026-12-21T10:01:00.000Z', spills_to_next_day: false };
    const steps = { adding: 0, link_sent: 1, waiting_for_group: 0, limit_reached: 0, needs_staff: 0, in_group: 0 };

    const placeDry = mock({ count: 1, students: [student] });
    const dry = await createApiClient({ client: 'web', fetch: placeDry, validateResponses: true }).epGrp12(
      1,
      { dry_run: true },
      { idempotencyKey: key },
    );
    expect(dry.students[0].code).toBe('PLK-00002');
    const [placeUrl, placeInit] = call(placeDry);
    expect(placeUrl).toBe('/api/groups/1/place-waiting');
    expect(placeInit.method).toBe('POST');
    expect(JSON.parse(String(placeInit.body))).toEqual({ dry_run: true });
    expect((placeInit.headers as Record<string, string>)['Idempotency-Key']).toBe(key);

    const placeReal = mock({ placed: 1, steps, remaining: 0 });
    const real = await createApiClient({ client: 'web', fetch: placeReal, validateResponses: true }).epGrp12(
      1,
      { dry_run: false },
      { idempotencyKey: key },
    );
    expect(real.steps.link_sent).toBe(1);
    expect(JSON.parse(String(call(placeReal)[1].body))).toEqual({ dry_run: false });
    // A dry-run answer to a real call is not the contract: the schema of the mode asked for is used.
    await expect(
      createApiClient({ client: 'web', fetch: mock({ count: 1, students: [student] }), validateResponses: true }).epGrp12(
        1,
        { dry_run: false },
        { idempotencyKey: key },
      ),
    ).rejects.toThrow();

    const skipped = [{ student, reason: 'already_today' }];
    const bringDry = mock({ adds: [], links: [student], skipped, remaining: 0, estimate });
    const dry13 = await createApiClient({ client: 'web', fetch: bringDry, validateResponses: true }).epGrp13(
      1,
      { dry_run: true },
      { idempotencyKey: key },
    );
    expect(dry13.links).toHaveLength(1);
    expect(dry13.estimate.count).toBe(1);
    const [bringUrl, bringInit] = call(bringDry);
    expect(bringUrl).toBe('/api/groups/1/bring-in');
    expect(JSON.parse(String(bringInit.body))).toEqual({ dry_run: true });

    const real13 = await createApiClient({
      client: 'web',
      fetch: mock({ adds_queued: 0, links_queued: 1, skipped, remaining: 0 }),
      validateResponses: true,
    }).epGrp13(1, { dry_run: false }, { idempotencyKey: key });
    expect(real13.links_queued).toBe(1);
    expect(real13.skipped[0].reason).toBe('already_today');
  });

  it('EP-STU-04 answers the student and group_mismatch (D-129)', async () => {
    const withMismatch = mock({
      student: student,
      group_mismatch: {
        current: { id: 1, name: 'Pulikkal Boys Dec 2026' },
        suggested: { id: 2, name: 'Pulikkal Girls Dec 2026' },
      },
    });
    const answer = await createApiClient({ client: 'web', fetch: withMismatch, validateResponses: true }).epStu04(
      2,
      { gender: 'female' },
      { idempotencyKey: key },
    );
    expect(answer.group_mismatch?.suggested?.name).toBe('Pulikkal Girls Dec 2026');
    const [url, init] = call(withMismatch);
    expect(url).toBe('/api/students/2');
    expect(init.method).toBe('PATCH');
    await expect(
      createApiClient({ client: 'web', fetch: mock({ student: student }), validateResponses: true }).epStu04(
        2,
        { name: 'Ameer' },
        { idempotencyKey: key },
      ),
    ).rejects.toThrow();
  });

  it('EP-STU-21 posts the learner\'s test date, or null, with its key (D-106)', async () => {
    const fetchMock = mock({
      updated: 1,
      skipped: [{ student: { id: 11, code: 'PLK-00011', name: 'Vishnu', whatsapp: '9847011011' }, reason: 'no_app_no' }],
    });
    const client = createApiClient({ client: 'web', fetch: fetchMock, validateResponses: true });
    const answer = await client.epStu21(
      { student_ids: [1, 11], learners_test_date: '2026-12-27' },
      { idempotencyKey: key },
    );
    expect(answer.updated).toBe(1);
    expect(answer.skipped[0].reason).toBe('no_app_no');
    const [url, init] = call(fetchMock);
    expect(url).toBe('/api/students/learners-test-date');
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual({ student_ids: [1, 11], learners_test_date: '2026-12-27' });
    expect((init.headers as Record<string, string>)['Idempotency-Key']).toBe(key);

    const clearMock = mock({ updated: 1, skipped: [] });
    const clearer = createApiClient({ client: 'android', fetch: clearMock, validateResponses: true });
    await clearer.epStu21({ student_ids: [1], learners_test_date: null });
    expect(JSON.parse(String(call(clearMock)[1].body))).toEqual({ student_ids: [1], learners_test_date: null });
  });

  it('EP-WA-13 starts linking the branch number and EP-WA-14 reads its state', async () => {
    const state = {
      status: 'pairing',
      link_method: 'code',
      qr_payload: null,
      pairing_code: 'ABCD1234',
      link_expires_at: '2026-12-22T10:01:00.000Z',
      phone: '919847000001',
      last_error: null,
    };
    const fetchMock = mock(state);
    const client = createApiClient({ client: 'web', fetch: fetchMock, validateResponses: true });
    const started = await client.epWa13({ method: 'code', phone: '919847000001' });
    expect(started.pairing_code).toBe('ABCD1234');
    const [url, init] = call(fetchMock);
    expect(url).toBe('/api/wa/link');
    expect(init.method).toBe('POST');

    const readMock = mock({ ...state, status: 'none', link_method: null, pairing_code: null, link_expires_at: null, phone: null });
    const reader = createApiClient({ client: 'web', fetch: readMock, validateResponses: true });
    expect((await reader.epWa14()).status).toBe('none');
    expect(call(readMock)[1].method).toBe('GET');
  });

  it('EP-AUTH-04 carries the instructor permissions, or null', async () => {
    const user = {
      id: 3, email: 'instructor.a@test', name: 'Arun', role: 'instructor', branch_slug: 'pulikkal',
      staff_id: 1, picture_url: null, active: true, last_login_at: null,
    };
    const fetchMock = mock({
      user,
      branches: [],
      instructor: { collect_fees: true, add_extra_classes: false, add_students: ['learning'] },
      username: 'arun',
      has_password: true,
    });
    const client = createApiClient({ client: 'android', fetch: fetchMock, validateResponses: true });
    expect((await client.epAuth04()).instructor?.add_students).toEqual(['learning']);

    const staffMock = mock({ user: { ...user, role: 'staff' }, branches: [], instructor: null, username: null, has_password: false });
    const staffClient = createApiClient({ client: 'web', fetch: staffMock, validateResponses: true });
    expect((await staffClient.epAuth04()).instructor).toBeNull();
  });
});

describe('typed API client for the vehicle log and paperwork jobs (D-108, D-110)', () => {
  const key = '22222222-2222-4222-8222-222222222222';
  const log = {
    id: 9,
    log_date: '2026-12-20',
    vehicle: { vehicle_no: 'KL10AB1234', label: 'Swift' },
    driver: { id: 3, name: 'Ravi' },
    start_km: 45280,
    end_km: 45330,
    km: 50,
    fuel: 'petrol',
    fuel_entry: { amount_paise: 100000, litres_milli: 10000, method: 'cash', station: null },
    other_expenses: [{ amount_paise: 15000, note: 'Air and wash', method: 'cash' }],
    total_paise: 115000,
    note: null,
    created_at: '2026-12-20T04:30:00Z',
    created_by_name: 'Ravi',
    voided_at: null,
    voided_by_name: null,
    void_reason: null,
  };
  const totals = {
    entries: 1,
    km: 50,
    fuel_paise: 100000,
    litres_milli: 10000,
    other_paise: 15000,
    total_paise: 115000,
    cost_per_km_paise: 2300,
  };
  const job = {
    id: 2,
    customer_name: 'Beena Thomas',
    phone: '9847000102',
    vehicle_no: 'KL10BB2222',
    kind: 'RC',
    agreed_fee_paise: 100000,
    paid_paise: 50000,
    balance_paise: 50000,
    status: 'submitted',
    cancel_reason: null,
    received_on: '2026-12-15',
    note: null,
    created_at: '2026-12-15T04:30:00Z',
    created_by_name: 'Priya',
    updated_at: null,
  };
  const payment = {
    id: 7,
    type: 'income',
    category: { id: 12, name: 'Paperwork', type: 'income', system_key: 'paperwork', active: true, sort_order: 2 },
    amount_paise: 50000,
    txn_date: '2026-12-15',
    method: 'cash',
    note: null,
    bill_key: null,
    staff: null,
    salary_kind: null,
    salary_month: null,
    vehicle_no: null,
    litres_milli: null,
    odometer_km: null,
    station: null,
    created_at: '2026-12-15T04:30:00Z',
    created_by_name: 'Priya',
    updated_at: null,
    voided_at: null,
    voided_by_name: null,
    void_reason: null,
    link: { kind: 'job', id: 2 },
  };

  it('calls the four vehicle log endpoints with their paths, bodies and key', async () => {
    const mockFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method;
      if (url === '/api/vehicle-log/vehicles' && method === 'GET') {
        return jsonResponse({
          items: [{ vehicle_no: 'KL10AB1234', label: 'Swift', fuel: 'petrol', last_end_km: 45280, last_date: '2026-12-19' }],
        });
      }
      if (url.startsWith('/api/vehicle-log?') && method === 'GET') {
        return jsonResponse({ items: [log], next_cursor: null, totals, by_vehicle: null, by_driver: null });
      }
      if (url === '/api/vehicle-log' && method === 'POST') return jsonResponse({ log });
      if (url === '/api/vehicle-log/9/void' && method === 'POST') return jsonResponse({ log });
      throw new Error(`Unexpected ${method} ${url}`);
    });
    const client = createApiClient({ client: 'web', fetch: mockFetch, validateResponses: true });

    expect((await client.epVeh01()).items[0].last_end_km).toBe(45280);
    const list = await client.epVeh02({ from: '2026-12-01', to: '2026-12-31', voided: 'all' });
    expect(list.by_vehicle).toBeNull();
    expect(list.by_driver).toBeNull();
    const body = {
      log_date: '2026-12-20',
      vehicle_no: 'KL10AB1234',
      start_km: 45280,
      end_km: 45330,
      fuel: { amount_paise: 100000, litres_milli: 10000, method: 'cash' as const },
      other_expenses: [{ amount_paise: 15000, note: 'Air and wash', method: 'cash' as const }],
      confirm: ['START_KM_MISMATCH'],
    };
    expect((await client.epVeh03(body, { idempotencyKey: key })).log.km).toBe(50);
    await client.epVeh04(9, { reason: 'Entered twice' });

    const calls = mockFetch.mock.calls as unknown as [string, RequestInit][];
    expect(calls).toHaveLength(4);
    expect(calls[1][0]).toBe('/api/vehicle-log?from=2026-12-01&to=2026-12-31&voided=all');
    expect(JSON.parse(String(calls[2][1].body))).toEqual(body);
    expect((calls[2][1].headers as Record<string, string>)['Idempotency-Key']).toBe(key);
    expect(JSON.parse(String(calls[3][1].body))).toEqual({ reason: 'Entered twice' });
  });

  it('calls the six paperwork endpoints with their paths, bodies and key', async () => {
    const mockFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method;
      if (url.startsWith('/api/jobs?') && method === 'GET') {
        return jsonResponse({
          items: [job],
          next_cursor: null,
          totals: { count: 1, agreed_paise: 100000, paid_paise: 50000, balance_paise: 50000 },
        });
      }
      if (url === '/api/jobs' && method === 'POST') return jsonResponse({ job, payments: [payment] });
      if (url === '/api/jobs/2' && method === 'GET') return jsonResponse({ job, payments: [payment] });
      if (url === '/api/jobs/2' && method === 'PATCH') return jsonResponse({ job });
      if (url === '/api/jobs/2/payments' && method === 'POST') return jsonResponse({ job, payment });
      if (url === '/api/jobs/2/payments/7/void' && method === 'POST') return jsonResponse({ job, payment });
      throw new Error(`Unexpected ${method} ${url}`);
    });
    const client = createApiClient({ client: 'web', fetch: mockFetch, validateResponses: true });

    expect((await client.epJob01({ status: 'submitted', q: 'kl10bb' })).totals.balance_paise).toBe(50000);
    const created = await client.epJob02(
      { customer_name: 'Beena Thomas', phone: '9847000102', kind: 'RC', payment: { amount_paise: 50000, method: 'cash' } },
      { idempotencyKey: key },
    );
    expect(created.payments[0].link).toEqual({ kind: 'job', id: 2 });
    expect((await client.epJob03(2)).job.status).toBe('submitted');
    await client.epJob04(2, { status: 'cancelled', cancel_reason: 'Customer took the papers back' });
    await client.epJob05(2, { amount_paise: 50000, method: 'upi' }, { idempotencyKey: key });
    expect((await client.epJob06(2, 7, { reason: 'Entered twice' })).payment.id).toBe(7);

    const calls = mockFetch.mock.calls as unknown as [string, RequestInit][];
    expect(calls).toHaveLength(6);
    expect(calls[0][0]).toBe('/api/jobs?status=submitted&q=kl10bb');
    expect((calls[1][1].headers as Record<string, string>)['Idempotency-Key']).toBe(key);
    expect(JSON.parse(String(calls[3][1].body))).toEqual({
      status: 'cancelled',
      cancel_reason: 'Customer took the papers back',
    });
    expect((calls[4][1].headers as Record<string, string>)['Idempotency-Key']).toBe(key);
  });

  it('turns VEHICLE_LOG_EXISTS, LINKED_ENTRY and the START_KM_MISMATCH question into a typed ApiError', async () => {
    const answers = [
      jsonResponse({ error: { code: 'VEHICLE_LOG_EXISTS', message: 'x' } }, 409),
      jsonResponse({ error: { code: 'LINKED_ENTRY', message: 'x' } }, 422),
      jsonResponse(
        {
          error: {
            code: 'CONFIRM_REQUIRED',
            message: 'x',
            confirm: [
              { code: 'START_KM_MISMATCH', message: 'x', data: { last_end_km: 45280, last_date: '2026-12-19' } },
            ],
          },
        },
        409,
      ),
    ];
    const mockFetch = vi.fn(async () => answers.shift()!);
    const client = createApiClient({ client: 'web', fetch: mockFetch, validateResponses: true });
    const entry = { log_date: '2026-12-20', vehicle_no: 'KL10AB1234', start_km: 45300, end_km: 45330 };

    const exists = await client.epVeh03(entry).catch((e: unknown) => e);
    expect(exists).toBeInstanceOf(ApiError);
    expect((exists as ApiError).code).toBe('VEHICLE_LOG_EXISTS');
    expect((exists as ApiError).status).toBe(409);

    const linked = await client.epTxn04(1, { reason: 'Entered twice' }).catch((e: unknown) => e);
    expect((linked as ApiError).code).toBe('LINKED_ENTRY');
    expect((linked as ApiError).status).toBe(422);

    const ask = await client.epVeh03(entry).catch((e: unknown) => e);
    expect((ask as ApiError).code).toBe('CONFIRM_REQUIRED');
    expect((ask as ApiError).confirm?.[0]).toMatchObject({
      code: 'START_KM_MISMATCH',
      data: { last_end_km: 45280, last_date: '2026-12-19' },
    });
  });
});

describe('password calls on a server with no password sign-in yet', () => {
  const notFound = () =>
    jsonResponse({ error: { code: 'NOT_FOUND', message: 'This record could not be found.' } }, 404);

  it('says that password sign-in is not switched on, not that a record is gone', async () => {
    const client = createApiClient({ client: 'web', fetch: vi.fn(async () => notFound()) });
    const calls = [
      () => client.epAuth07({ login: 'a@b.c', password: 'secret-password', login_slug: 'pulikkal', client: 'web' }),
      () => client.epAuth08({ login: 'a@b.c' }),
      () => client.epAuth09({ token: 'x'.repeat(40), new_password: 'secret-password' }),
    ];
    for (const call of calls) {
      const err = await call().catch((e: unknown) => e);
      expect(err).toBeInstanceOf(ApiError);
      expect(err).toMatchObject({ status: 409, code: 'WRONG_STATUS', message: PASSWORD_OFF_TEXT });
    }
  });

  it('leaves NOT_FOUND alone on every other call', async () => {
    const client = createApiClient({ client: 'web', fetch: vi.fn(async () => notFound()) });
    const err = await client.epStu03(1).catch((e: unknown) => e);
    expect(err).toMatchObject({ status: 404, code: 'NOT_FOUND' });
  });
});
