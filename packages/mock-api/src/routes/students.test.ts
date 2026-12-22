import { beforeEach, describe, expect, it } from 'vitest';
import { duplicatePhoneConfirmItemSchema } from '@pulikkal/shared';
import { controls } from '../controls';
import { handle } from '../handle';
import { getStore, setRememberedUserEmail, setStoreClock } from '../store';

const TEST_CLOCK = () => new Date('2026-12-20T04:30:00Z');
const STAFF_HEADERS = { Authorization: 'Bearer mock.staff.a@test', 'X-Branch': 'pulikkal' };
const INST_HEADERS = { Authorization: 'Bearer mock.instructor.a@test', 'X-Branch': 'pulikkal' };

beforeEach(() => {
  setStoreClock(TEST_CLOCK);
  setRememberedUserEmail(null);
  controls.set({ data: 'seed', speed: 'instant', offline: false, failNext: null });
  controls.reset();
});

describe('F08-S05 & F08-S06 student routes', () => {
  it('T-MOCK-01 runs student and search routes across seed, demo, and empty', async () => {
    for (const dataset of ['seed', 'demo', 'empty'] as const) {
      controls.set({ data: dataset, speed: 'instant', offline: false, failNext: null });

      const list = await handle({
        method: 'GET',
        path: '/api/students',
        query: {},
        headers: STAFF_HEADERS,
      });
      expect(list.status).toBe(200);
      // A09 is archived; A14, A15 and A16 are past students (BR-STU-15).
      const expectedActive = dataset === 'empty' ? 0 : 12;
      expect((list.body as { items: unknown[] }).items).toHaveLength(expectedActive);

      const search = await handle({
        method: 'GET',
        path: '/api/search',
        query: { q: 'PLK' },
        headers: STAFF_HEADERS,
      });
      expect(search.status).toBe(200);

      // Add a student with ₹2,000 initial payment
      const created = await handle({
        method: 'POST',
        path: '/api/students',
        query: {},
        headers: STAFF_HEADERS,
        body: {
          category: 'learning_licence',
          name: 'Test Student',
          whatsapp: '+91 98470 99999',
          gender: 'male',
          licence_class: 'LMV',
          enrol_date: '2026-12-20',
          instructor_staff_id: 1,
          initial_payment: { amount_paise: 200000, method: 'upi', reference: 'UPI123' },
        },
      });
      expect(created.status).toBe(200);
      const createdBody = created.body as {
        student: { id: number; money: { paid_paise: number; balance_paise: number } };
        payment: { receipt_no: string } | null;
      };
      // D-095: the fee is the standard fee of LMV for Learning + Licence, ₹9,500.
      expect(createdBody.student.money.paid_paise).toBe(200000);
      expect(createdBody.student.money.balance_paise).toBe(750000);
      expect(createdBody.payment?.receipt_no).toBe(
        dataset === 'empty' ? 'PLK-R-000001' : dataset === 'demo' ? 'PLK-R-000017' : 'PLK-R-000014',
      );

      const sid = createdBody.student.id;
      const detail = await handle({
        method: 'GET',
        path: `/api/students/${sid}`,
        query: {},
        headers: STAFF_HEADERS,
      });
      expect(detail.status).toBe(200);

      const patched = await handle({
        method: 'PATCH',
        path: `/api/students/${sid}`,
        query: {},
        headers: STAFF_HEADERS,
        body: { name: 'Updated Student' },
      });
      expect(patched.status).toBe(200);
      expect((patched.body as { student: { name: string } }).student.name).toBe('Updated Student');

      const testDateRes = await handle({
        method: 'POST',
        path: '/api/students/test-date',
        query: {},
        headers: STAFF_HEADERS,
        body: { student_ids: [sid], test_date: '2027-01-20' },
      });
      expect(testDateRes.status).toBe(200);
      expect((testDateRes.body as { updated: number }).updated).toBe(1);

      const archived = await handle({
        method: 'POST',
        path: `/api/students/${sid}/archive`,
        query: {},
        headers: STAFF_HEADERS,
        body: { reason: 'Temporary leave' },
      });
      expect(archived.status).toBe(200);
      expect((archived.body as { student: { status: string } }).student.status).toBe('archived');

      const restored = await handle({
        method: 'POST',
        path: `/api/students/${sid}/restore`,
        query: {},
        headers: STAFF_HEADERS,
      });
      expect(restored.status).toBe(200);
      expect((restored.body as { student: { status: string } }).student.status).toBe('active');

      const docAdded = await handle({
        method: 'POST',
        path: `/api/students/${sid}/documents`,
        query: {},
        headers: STAFF_HEADERS,
        body: { kind: 'id_proof', key: 'document/2026/12/test.jpg', file_name: 'aadhaar.jpg' },
      });
      expect(docAdded.status).toBe(200);
      const docId = (docAdded.body as { id: number }).id;

      const docList = await handle({
        method: 'GET',
        path: `/api/students/${sid}/documents`,
        query: {},
        headers: STAFF_HEADERS,
      });
      expect(docList.status).toBe(200);
      expect((docList.body as { items: unknown[] }).items).toHaveLength(1);

      const docDel = await handle({
        method: 'DELETE',
        path: `/api/students/${sid}/documents/${docId}`,
        query: {},
        headers: STAFF_HEADERS,
      });
      expect(docDel.status).toBe(204);

      const docListAfter = await handle({
        method: 'GET',
        path: `/api/students/${sid}/documents`,
        query: {},
        headers: STAFF_HEADERS,
      });
      expect((docListAfter.body as { items: unknown[] }).items).toHaveLength(0);

      const history = await handle({
        method: 'GET',
        path: `/api/students/${sid}/history`,
        query: {},
        headers: STAFF_HEADERS,
      });
      expect(history.status).toBe(200);
      expect((history.body as { items: unknown[] }).items.length).toBeGreaterThanOrEqual(4);
    }
  });

  it('supports instructor isolation (own students only, money only as balance_paise and extra_class_fee_paise, FORBIDDEN on others)', async () => {
    const instList = await handle({
      method: 'GET',
      path: '/api/students',
      query: {},
      headers: INST_HEADERS,
    });
    expect(instList.status).toBe(200);
    // D-073: the only money fields an instructor's student carries are balance_paise and extra_class_fee_paise.
    const json = JSON.stringify(instList.body)
      .replaceAll('balance_paise', '')
      .replaceAll('extra_class_fee_paise', '');
    expect(json).not.toContain('_paise');

    // A07 belongs to Suresh (id 2) -> FORBIDDEN for Arun (staff_id 1)
    const other = await handle({
      method: 'GET',
      path: '/api/students/7',
      query: {},
      headers: INST_HEADERS,
    });
    expect(other.status).toBe(403);

    // A02 belongs to Arun -> allowed as StudentLite
    const own = await handle({
      method: 'GET',
      path: '/api/students/2',
      query: {},
      headers: INST_HEADERS,
    });
    expect(own.status).toBe(200);
    expect(
      JSON.stringify(own.body)
        .replaceAll('balance_paise', '')
        .replaceAll('extra_class_fee_paise', ''),
    ).not.toContain('_paise');
  });

  it('validates and commits bulk import rows (duplicate detection against A01)', async () => {
    const validate = await handle({
      method: 'POST',
      path: '/api/students/bulk/validate',
      query: {},
      headers: STAFF_HEADERS,
      body: {
        category: 'learning',
        opening: false,
        rows: [
          { row_no: 1, name: 'Duplicate Student', whatsapp: '9847011201', gender: 'male', licence_class: 'LMV' },
          { row_no: 2, name: 'Bad Phone', whatsapp: '12345' },
          { row_no: 3, name: 'Fresh Student', whatsapp: '9847077777', gender: 'female', licence_class: 'LMV' },
        ],
      },
    });
    expect(validate.status).toBe(200);
    const summary = (validate.body as { summary: { valid: number; duplicate: number; invalid: number } }).summary;
    expect(summary.duplicate).toBe(1);
    expect(summary.invalid).toBe(1);
    expect(summary.valid).toBe(1);

    const commit = await handle({
      method: 'POST',
      path: '/api/students/bulk/commit',
      query: {},
      headers: STAFF_HEADERS,
      body: {
        import_uid: 'imp-1',
        file_name: 'test.csv',
        category: 'learning',
        opening: false,
        send_welcome: true,
        include_duplicates: false,
        total_rows: 3,
        rows: [
          { row_no: 1, name: 'Duplicate Student', whatsapp: '9847011201', gender: 'male', licence_class: 'LMV' },
          { row_no: 2, name: 'Bad Phone', whatsapp: '12345' },
          { row_no: 3, name: 'Fresh Student', whatsapp: '9847077777', gender: 'female', licence_class: 'LMV' },
        ],
      },
    });
    expect(commit.status).toBe(200);
    const cb = commit.body as { imported: number; skipped: unknown[]; queued: number };
    expect(cb.imported).toBe(1);
    expect(cb.skipped).toHaveLength(2);
    expect(cb.queued).toBe(1);
  });

  it('keeps rows with missing licence_class valid with default class, and warns on missing gender (D-074)', async () => {
    const res = await handle({
      method: 'POST',
      path: '/api/students/bulk/validate',
      query: {},
      headers: STAFF_HEADERS,
      body: {
        category: 'learning',
        opening: false,
        rows: [
          { row_no: 1, name: 'Default Class', whatsapp: '9847088881', gender: 'male' },
          { row_no: 2, name: 'No Gender', whatsapp: '9847088882', licence_class: 'LMV' },
        ],
      },
    });
    expect(res.status).toBe(200);
    const body = res.body as {
      rows: { status: string; messages: string[]; normalised: { licence_class?: string } }[];
      summary: { valid: number; warning: number; duplicate: number; invalid: number };
    };
    expect(body.summary).toEqual({ valid: 1, warning: 1, duplicate: 0, invalid: 0 });
    expect(body.rows[0].status).toBe('valid');
    expect(body.rows[0].normalised.licence_class).toBe('LMV');
    expect(body.rows[1].status).toBe('warning');
    expect(body.rows[1].messages).toContain('Gender is missing.');
  });

  it('D-088: the DUPLICATE_PHONE confirm item lists the active students with the same number, from the seed', async () => {
    const seedStudent = getStore().branches.get('pulikkal')!.students.find((s) => s.id === 2)!;
    controls.set({ failNext: { on: 'save', code: 'CONFIRM_REQUIRED', soft: ['DUPLICATE_PHONE'] } });
    const createWith = (whatsapp: string) =>
      handle({
        method: 'POST',
        path: '/api/students',
        query: {},
        headers: STAFF_HEADERS,
        body: {
          category: 'learning_licence',
          name: 'Second Phone',
          whatsapp,
          gender: 'male',
          licence_class: 'LMV',
          enrol_date: '2026-12-20',
        },
      });

    // Student 2 has the number 9847011202; the request writes it with +91 and spaces
    const match = await createWith('+91 98470 11202');
    expect(match.status).toBe(409);
    const item = (match.body as { error: { confirm: unknown[] } }).error.confirm[0];
    expect(duplicatePhoneConfirmItemSchema.safeParse(item).success).toBe(true);
    expect(item).toMatchObject({
      code: 'DUPLICATE_PHONE',
      data: {
        students: [{ code: seedStudent.code, name: seedStudent.name, category: seedStudent.category }],
      },
    });

    // Student 9 has the number 9847011209 and is archived in the seed, so nobody is listed
    const archived = await createWith('9847011209');
    const archivedError = (archived.body as { error: { confirm: { data: { students: unknown[] } }[] } }).error;
    expect(archivedError.confirm[0].data.students).toEqual([]);
  });
});
