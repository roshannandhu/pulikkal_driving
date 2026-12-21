import {
  epWa01ResponseSchema,
  epWa02ResponseSchema,
  epWa03RequestSchema,
  epWa04RequestSchema,
  epWa04ResponseSchema,
  epWa06QuerySchema,
  epWa06ResponseSchema,
  epWa12QuerySchema,
  errorMessage,
  errorStatus,
  estimateSchema,
  formatTemplateValues,
  outboxItemSchema,
  renderTemplate,
  templateKindSchema,
  todayIST,
  waTemplateSchema,
  type EpWa03Request,
  type EpWa04Request,
  type EpWa06Query,
  type EpWa12Query,
  type WaTemplateKind,
} from '@pulikkal/shared';
import { computeStudentMoney, findStudentRaw } from '../derive';
import { MockHttpError, type RouteEntry } from './types';
import { resolveSenderView } from './wa-admin';

function parsePositiveId(raw: string): number {
  if (!/^[1-9]\d*$/.test(raw)) {
    throw new MockHttpError({
      status: errorStatus('VALIDATION'),
      code: 'VALIDATION',
      message: errorMessage('VALIDATION'),
      fields: { id: 'Invalid ID' },
    });
  }
  return Number(raw);
}

function parseTemplateKind(raw: string): WaTemplateKind {
  const parsed = templateKindSchema.safeParse(raw);
  if (!parsed.success) {
    throw new MockHttpError({
      status: errorStatus('NOT_FOUND'),
      code: 'NOT_FOUND',
      message: errorMessage('NOT_FOUND'),
    });
  }
  return parsed.data;
}

export const waRoutes: RouteEntry[] = [
  {
    ep: 'EP-WA-01',
    method: 'GET',
    path: '/api/wa/status',
    branchScoped: true,
    response: epWa01ResponseSchema,
    run({ branch, store }) {
      const centralBranch = store.central.branches.find((b) => b.slug === branch!.slug);
      const rawSender =
        centralBranch?.wa_sender_id != null
          ? store.central.senders.find((s) => s.id === centralBranch.wa_sender_id)
          : undefined;
      const resolved = rawSender ? resolveSenderView(rawSender, store) : null;

      let pending = 0;
      let failed_24h = 0;
      let expired_24h = 0;
      for (const row of branch!.outbox) {
        if (row.status === 'pending' || row.status === 'leased') pending += 1;
        else if (row.status === 'failed') failed_24h += 1;
        else if (row.status === 'expired') expired_24h += 1;
      }

      return {
        sender: resolved
          ? {
              label: resolved.label,
              phone: resolved.phone,
              status: resolved.status,
              paused: resolved.paused,
              paused_reason: resolved.paused_reason,
              per_hour: resolved.per_hour,
              per_day: resolved.per_day,
              sent_this_hour: resolved.sent_this_hour,
              sent_today: resolved.sent_today,
              send_from_min: resolved.send_from_min,
              send_to_min: resolved.send_to_min,
            }
          : null,
        gateway_online: true,
        queue: { pending, failed_24h, expired_24h },
      };
    },
  },
  {
    ep: 'EP-WA-02',
    method: 'GET',
    path: '/api/wa/templates',
    branchScoped: true,
    response: epWa02ResponseSchema,
    run({ branch }) {
      return { items: structuredClone(branch!.templates) };
    },
  },
  {
    ep: 'EP-WA-03',
    method: 'PUT',
    path: '/api/wa/templates/:kind',
    branchScoped: true,
    request: epWa03RequestSchema,
    response: waTemplateSchema,
    run({ params, body, branch, store, user }) {
      const kind = parseTemplateKind(params.kind);
      const req = body as EpWa03Request;
      const tpl = branch!.templates.find((t) => t.kind === kind);
      if (!tpl) {
        throw new MockHttpError({
          status: errorStatus('NOT_FOUND'),
          code: 'NOT_FOUND',
          message: errorMessage('NOT_FOUND'),
        });
      }
      tpl.body = req.body;
      tpl.enabled = req.enabled;
      tpl.updated_at = store.clock().toISOString();
      tpl.updated_by_name = user?.name ?? 'Owner';
      return structuredClone(tpl);
    },
  },
  {
    ep: 'EP-WA-04',
    method: 'POST',
    path: '/api/wa/templates/:kind/preview',
    branchScoped: true,
    request: epWa04RequestSchema,
    response: epWa04ResponseSchema,
    run({ params, body, branch, now }) {
      const kind = parseTemplateKind(params.kind);
      const req = body as EpWa04Request;
      const tpl = branch!.templates.find((t) => t.kind === kind);
      const rawBody = req.body ?? tpl?.body ?? '';
      const today = todayIST(now);

      const student = req.student_id ? findStudentRaw(branch!, req.student_id) : undefined;
      if (req.student_id && !student) {
        throw new MockHttpError({
          status: errorStatus('NOT_FOUND'),
          code: 'NOT_FOUND',
          message: errorMessage('NOT_FOUND'),
        });
      }

      const money = student ? computeStudentMoney(branch!, student) : null;
      const values = formatTemplateValues({
        student_name: student?.name ?? 'Rahul Kumar',
        student_code: student?.code ?? `${branch!.code_prefix}-00042`,
        branch_name: branch!.settings.profile.name,
        branch_phone: branch!.settings.profile.phone || '9847000000',
        total_fee_paise: money?.total_fee_paise ?? 1000000,
        total_paid_paise: money?.paid_paise ?? 500000,
        balance_paise: money?.balance_paise ?? 500000,
        amount_paise: 500000,
        receipt_no: `${branch!.code_prefix}-R-000042`,
        paid_on: today,
        method: 'upi',
        mock_test_link: branch!.settings.welcome.mock_test_link,
        test_date: student ? student.test_date : today,
        group_name: `${branch!.settings.profile.short_name} Boys Dec 2026`,
        group_link: 'https://chat.whatsapp.com/mock-invite',
        class_name: 'Road Safety Class',
        class_date: today,
        class_time: '09:00',
        class_place: 'Main Hall',
      });

      return { text: renderTemplate(rawBody, values) };
    },
  },
  {
    ep: 'EP-WA-06',
    method: 'GET',
    path: '/api/wa/outbox',
    branchScoped: true,
    query: epWa06QuerySchema,
    response: epWa06ResponseSchema,
    run({ query, branch }) {
      const q = query as EpWa06Query;
      const limit = q.limit ? Number(q.limit) : 50;
      const offset = q.cursor && /^\d+$/.test(q.cursor) ? Number(q.cursor) : 0;
      const needle = q.q?.trim().toLowerCase() ?? '';

      const filtered = branch!.outbox
        .filter((row) => {
          if (q.status && row.status !== q.status) return false;
          if (q.template_kind && row.template_kind !== q.template_kind) return false;
          if (q.student_id && row.student?.id !== Number(q.student_id)) return false;
          const day = todayIST(new Date(row.created_at));
          if (q.from && day < q.from) return false;
          if (q.to && day > q.to) return false;
          if (needle) {
            const hay =
              `${row.student?.name ?? ''} ${row.student?.code ?? ''} ${row.target} ${row.body}`.toLowerCase();
            if (!hay.includes(needle)) return false;
          }
          return true;
        })
        .sort((a, b) => b.id - a.id);

      const items = filtered.slice(offset, offset + limit).map((r) => structuredClone(r));
      const next_cursor = offset + limit < filtered.length ? String(offset + limit) : null;
      return { items, next_cursor };
    },
  },
  {
    ep: 'EP-WA-07',
    method: 'POST',
    path: '/api/wa/outbox/:id/retry',
    branchScoped: true,
    response: outboxItemSchema,
    run({ params, branch }) {
      const id = parsePositiveId(params.id);
      const row = branch!.outbox.find((r) => r.id === id);
      if (!row) {
        throw new MockHttpError({
          status: errorStatus('NOT_FOUND'),
          code: 'NOT_FOUND',
          message: errorMessage('NOT_FOUND'),
        });
      }
      row.status = 'pending';
      row.last_error = null;
      return structuredClone(row);
    },
  },
  {
    ep: 'EP-WA-08',
    method: 'POST',
    path: '/api/wa/outbox/:id/cancel',
    branchScoped: true,
    response: outboxItemSchema,
    run({ params, branch }) {
      const id = parsePositiveId(params.id);
      const row = branch!.outbox.find((r) => r.id === id);
      if (!row) {
        throw new MockHttpError({
          status: errorStatus('NOT_FOUND'),
          code: 'NOT_FOUND',
          message: errorMessage('NOT_FOUND'),
        });
      }
      row.status = 'cancelled';
      return structuredClone(row);
    },
  },
  {
    ep: 'EP-WA-09',
    method: 'POST',
    path: '/api/wa/outbox/:id/mark-sent',
    branchScoped: true,
    response: outboxItemSchema,
    run({ params, branch, store }) {
      const id = parsePositiveId(params.id);
      const row = branch!.outbox.find((r) => r.id === id);
      if (!row) {
        throw new MockHttpError({
          status: errorStatus('NOT_FOUND'),
          code: 'NOT_FOUND',
          message: errorMessage('NOT_FOUND'),
        });
      }
      row.status = 'sent_manual';
      row.sent_at = store.clock().toISOString();
      return structuredClone(row);
    },
  },
  {
    ep: 'EP-WA-12',
    method: 'GET',
    path: '/api/wa/estimate',
    branchScoped: true,
    query: epWa12QuerySchema,
    response: estimateSchema,
    run({ query, branch, store }) {
      const q = query as EpWa12Query;
      const count = Number(q.count);
      const centralBranch = store.central.branches.find((b) => b.slug === branch!.slug);
      const sender =
        centralBranch?.wa_sender_id != null
          ? store.central.senders.find((s) => s.id === centralBranch.wa_sender_id)
          : undefined;
      if (!sender) {
        throw new MockHttpError({
          status: errorStatus('WA_NO_SENDER'),
          code: 'WA_NO_SENDER',
          message: errorMessage('WA_NO_SENDER'),
        });
      }
      const now = store.clock();
      if (sender.paused) {
        return {
          count,
          minutes: -1,
          finishes_at: now.toISOString(),
          spills_to_next_day: false,
        };
      }
      const minutes = Math.max(1, Math.ceil((count * 20) / 60));
      const finishesAt = new Date(now.getTime() + minutes * 60_000);
      return {
        count,
        minutes,
        finishes_at: finishesAt.toISOString(),
        spills_to_next_day: todayIST(finishesAt) !== todayIST(now),
      };
    },
  },
];
