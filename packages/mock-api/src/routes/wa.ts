import {
  epWa01ResponseSchema,
  epWa02ResponseSchema,
  epWa03RequestSchema,
  epWa04RequestSchema,
  epWa04ResponseSchema,
  epWa06QuerySchema,
  epWa06ResponseSchema,
  epWa10RequestSchema,
  epWa10ResponseSchema,
  epWa11RequestSchema,
  epWa11ResponseSchema,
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
  type EpWa10Request,
  type EpWa11Request,
  type EpWa12Query,
  type SkipReason,
  type StudentRef,
  type WaTemplateKind,
  epWa13RequestSchema,
  epWa15RequestSchema,
  linkStateSchema,
  type EpWa13Request,
  type EpWa15Request,
  type LinkState,
  type Sender,
} from '@pulikkal/shared';
import {
  computeStudentMoney,
  enqueueMockOutbox,
  findStudentRaw,
  isBranchSenderPaused,
  mockEstimate,
  mockGroupJid,
  toPublicOutboxItem,
  toStudentRef,
} from '../derive';
import { appendAdminAudit, appendBranchActivity } from '../store';
import { MockHttpError, type RouteEntry } from './types';
import { beginLink, newSender, resolveSenderView } from './wa-admin';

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

const NO_LINK_STATE: LinkState = {
  status: 'none',
  link_method: null,
  qr_payload: null,
  pairing_code: null,
  link_expires_at: null,
  phone: null,
  last_error: null,
};

function toLinkState(sender: Sender): LinkState {
  return {
    status: sender.status,
    link_method: sender.link_method,
    qr_payload: sender.qr_payload,
    pairing_code: sender.pairing_code,
    link_expires_at: sender.link_expires_at,
    phone: sender.phone,
    last_error: sender.last_error,
  };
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
              desired: resolved.desired,
              paused: resolved.paused,
              paused_reason: resolved.paused_reason,
              per_hour: resolved.per_hour,
              per_day: resolved.per_day,
              sent_this_hour: resolved.sent_this_hour,
              sent_today: resolved.sent_today,
              adds_per_day: resolved.adds_per_day,
              added_today: resolved.added_today,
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
        learners_test_date: student ? student.learners_test_date : today,
        group_name: `${branch!.settings.profile.short_name} Boys Dec 2026`,
        group_link: 'https://chat.whatsapp.com/mock-invite',
        class_name: 'Road Safety Class',
        class_date: today,
        class_time: '09:00',
        class_place: 'Main Hall',
        extra_classes: 2,
        extra_fee_paise: 100000,
        total_classes: 27,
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
          if (q.related_type && row.related_type !== q.related_type) return false;
          if (q.related_id && row.related_id !== Number(q.related_id)) return false;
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

      const items = filtered
        .slice(offset, offset + limit)
        .map((row) => toPublicOutboxItem(branch!, row));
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
      return toPublicOutboxItem(branch!, row);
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
      return toPublicOutboxItem(branch!, row);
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
      return toPublicOutboxItem(branch!, row);
    },
  },
  {
    ep: 'EP-WA-10',
    method: 'POST',
    path: '/api/wa/announce',
    branchScoped: true,
    request: epWa10RequestSchema,
    response: epWa10ResponseSchema,
    run({ body, branch, store, user, now, client }) {
      const b = branch!;
      const req = body as EpWa10Request;
      const paused = isBranchSenderPaused(b, store);

      if (req.scope === 'group' && req.to_group_chat && req.group_id) {
        const group = b.groups.find((g) => g.id === req.group_id);
        if (!group) {
          throw new MockHttpError({
            status: errorStatus('NOT_FOUND'),
            code: 'NOT_FOUND',
            message: errorMessage('NOT_FOUND'),
          });
        }
        if (!req.dry_run) {
          const text = renderTemplate(
            req.body,
            formatTemplateValues({
              student_name: group.name,
              branch_name: b.settings.profile.name,
              branch_phone: b.settings.profile.phone,
            }),
          );
          const id = b.nextOutboxId++;
          const nowIso = now.toISOString();
          b.outbox.unshift({
            id,
            uid: `${b.code_prefix.toLowerCase()}-msg-${id}`,
            template_kind: 'announcement',
            target_type: 'group',
            target: mockGroupJid(b, group.id),
            student: null,
            body: text,
            priority: 3,
            status: 'pending',
            attempts: 0,
            last_error: null,
            send_after: nowIso,
            expires_at: null,
            sent_at: null,
            delivered_at: null,
            created_at: nowIso,
            created_by_name: user?.name ?? null,
            manual_link: null,
            related_type: 'group',
            related_id: group.id,
          });
          appendBranchActivity(b, {
            actor: user,
            action: 'wa.announce',
            entity: 'groups',
            entity_id: group.id,
            summary: `Queued group announcement for ${group.name}`,
            client,
          });
        }
        return {
          queued: req.dry_run ? 0 : 1,
          skipped: [],
          estimate: mockEstimate(1, now, paused),
        };
      }

      let audienceIds: number[] = [];
      if (req.scope === 'all_active') {
        audienceIds = b.students.filter((s) => s.status === 'active').map((s) => s.id);
      } else if (req.scope === 'group' && req.group_id) {
        audienceIds = b.groupMembers
          .filter((m) => m.group_id === req.group_id)
          .map((m) => m.student_id);
      } else if (req.scope === 'students' && req.student_ids) {
        audienceIds = req.student_ids;
      }

      const skipped: { student: StudentRef; reason: SkipReason }[] = [];
      let eligible = 0;
      for (const sid of new Set(audienceIds)) {
        const student = findStudentRaw(b, sid);
        if (!student) continue;
        if (student.status === 'archived') {
          skipped.push({ student: toStudentRef(student), reason: 'archived' });
          continue;
        }
        if (student.wa_invalid) {
          skipped.push({ student: toStudentRef(student), reason: 'invalid_number' });
          continue;
        }
        if (student.wa_blocked) {
          skipped.push({ student: toStudentRef(student), reason: 'blocked' });
          continue;
        }
        eligible += 1;
        if (!req.dry_run) {
          const text = renderTemplate(
            req.body,
            formatTemplateValues({
              student_name: student.name,
              branch_name: b.settings.profile.name,
              branch_phone: b.settings.profile.phone,
            }),
          );
          const id = b.nextOutboxId++;
          const nowIso = now.toISOString();
          b.outbox.unshift({
            id,
            uid: `${b.code_prefix.toLowerCase()}-msg-${id}`,
            template_kind: 'announcement',
            target_type: 'phone',
            target: student.whatsapp,
            student: toStudentRef(student),
            body: text,
            priority: 3,
            status: 'pending',
            attempts: 0,
            last_error: null,
            send_after: nowIso,
            expires_at: null,
            sent_at: null,
            delivered_at: null,
            created_at: nowIso,
            created_by_name: user?.name ?? null,
            manual_link: `https://wa.me/91${student.whatsapp}?text=${encodeURIComponent(text)}`,
          });
        }
      }

      if (!req.dry_run && eligible > 0) {
        appendBranchActivity(b, {
          actor: user,
          action: 'wa.announce',
          entity: 'outbox',
          entity_id: null,
          summary: `Queued announcement to ${eligible} student(s)`,
          after: { scope: req.scope, queued: eligible },
          client,
        });
      }

      return {
        queued: req.dry_run ? 0 : eligible,
        skipped,
        estimate: mockEstimate(eligible, now, paused),
      };
    },
  },
  {
    ep: 'EP-WA-11',
    method: 'POST',
    path: '/api/wa/send-template',
    branchScoped: true,
    request: epWa11RequestSchema,
    response: epWa11ResponseSchema,
    run({ body, branch, store, user, now, client }) {
      const b = branch!;
      const req = body as EpWa11Request;
      const today = todayIST(now);
      let audienceIds: number[] = [];
      if (req.group_id) {
        audienceIds = b.groupMembers
          .filter((m) => m.group_id === req.group_id)
          .map((m) => m.student_id);
      } else if (req.student_ids) {
        audienceIds = req.student_ids;
      }

      const skipped: { student: StudentRef; reason: SkipReason }[] = [];
      let eligible = 0;

      for (const sid of new Set(audienceIds)) {
        const student = findStudentRaw(b, sid);
        if (!student) continue;
        if (student.status === 'archived') {
          skipped.push({ student: toStudentRef(student), reason: 'archived' });
          continue;
        }
        if (student.wa_invalid) {
          skipped.push({ student: toStudentRef(student), reason: 'invalid_number' });
          continue;
        }
        if (student.wa_blocked) {
          skipped.push({ student: toStudentRef(student), reason: 'blocked' });
          continue;
        }
        const alreadySentToday = b.outbox.some(
          (r) =>
            r.template_kind === req.kind &&
            r.student?.id === student.id &&
            r.status !== 'cancelled' &&
            todayIST(new Date(r.created_at)) === today,
        );
        if (alreadySentToday) {
          skipped.push({ student: toStudentRef(student), reason: 'already_today' });
          continue;
        }
        eligible += 1;
        if (!req.dry_run) {
          const money = computeStudentMoney(b, student);
          const group = b.groups.find((g) => g.id === req.group_id);
          enqueueMockOutbox(b, store, {
            kind: req.kind,
            student,
            values: {
              total_fee_paise: money.total_fee_paise,
              total_paid_paise: money.paid_paise,
              balance_paise: money.balance_paise,
              mock_test_link: b.settings.welcome.mock_test_link,
              group_name: group?.name ?? '',
              group_link: group?.invite_link ?? '',
            },
            actorName: user?.name ?? null,
            related_type: 'student',
            related_id: student.id,
          });
        }
      }

      if (!req.dry_run && eligible > 0) {
        appendBranchActivity(b, {
          actor: user,
          action: 'wa.send_template',
          entity: 'outbox',
          entity_id: null,
          summary: `Queued ${eligible} ${req.kind} message(s)`,
          after: { kind: req.kind, queued: eligible },
          client,
        });
      }

      return {
        queued: req.dry_run ? 0 : eligible,
        skipped,
        estimate: mockEstimate(eligible, now, isBranchSenderPaused(b, store)),
      };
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
  {
    ep: 'EP-WA-13',
    method: 'POST',
    path: '/api/wa/link',
    branchScoped: true,
    request: epWa13RequestSchema,
    response: linkStateSchema,
    run({ body, branch, store, user, now, client }) {
      const req = body as EpWa13Request;
      const centralBranch = store.central.branches.find((b) => b.slug === branch!.slug)!;
      let sender =
        centralBranch.wa_sender_id !== null
          ? store.central.senders.find((x) => x.id === centralBranch.wa_sender_id)
          : undefined;
      if (sender) {
        // BR-WA-07, D-097: a working number is replaced only after the Super Admin logs it out.
        const status = resolveSenderView(sender, store).status;
        if (status === 'connected' || status === 'disconnected') {
          throw new MockHttpError({
            status: errorStatus('WRONG_STATUS'),
            code: 'WRONG_STATUS',
            message: errorMessage('WRONG_STATUS'),
          });
        }
      } else {
        // The branch has no sender: make one with the default limits and give it to this branch.
        sender = newSender(store, `${branch!.settings.profile.short_name} number`);
        store.central.senders.push(sender);
        centralBranch.wa_sender_id = sender.id;
      }
      beginLink(sender, req, now);
      appendAdminAudit({
        actor: user,
        action: 'sender.link',
        entity: 'wa_senders',
        entity_id: sender.id,
        summary: `${user?.name ?? 'Staff'} started linking ${sender.label}`,
        client,
      });
      return toLinkState(resolveSenderView(sender, store));
    },
  },
  {
    ep: 'EP-WA-14',
    method: 'GET',
    path: '/api/wa/link',
    branchScoped: true,
    response: linkStateSchema,
    run({ branch, store }) {
      const centralBranch = store.central.branches.find((b) => b.slug === branch!.slug);
      const sender =
        centralBranch?.wa_sender_id != null
          ? store.central.senders.find((x) => x.id === centralBranch.wa_sender_id)
          : undefined;
      return sender ? toLinkState(resolveSenderView(sender, store)) : { ...NO_LINK_STATE };
    },
  },
  {
    // Rule 21 (D-148): pause or resume the branch's own sender, as EP-ADM-13 with only `paused`.
    ep: 'EP-WA-15',
    method: 'POST',
    path: '/api/wa/pause',
    branchScoped: true,
    request: epWa15RequestSchema,
    response: epWa01ResponseSchema,
    run(ctx) {
      const { body, user, client } = ctx;
      const sender = branchOwnSender(ctx);
      if ((body as EpWa15Request).paused) {
        sender.paused = true;
        sender.paused_reason = 'manual';
      } else {
        sender.paused = false;
        sender.paused_reason = null;
        sender.consecutive_failures = 0;
      }
      appendAdminAudit({
        actor: user,
        action: 'sender.pause',
        entity: 'wa_senders',
        entity_id: sender.id,
        summary: `${user?.name ?? 'Staff'} ${sender.paused ? 'paused' : 'resumed'} ${sender.label}`,
        client,
      });
      return waStatusOf(ctx);
    },
  },
  {
    // Rule 21 (D-148): the mock has no gateway, so the sender is unlinked at once, as its EP-ADM-15 does.
    ep: 'EP-WA-16',
    method: 'POST',
    path: '/api/wa/logout',
    branchScoped: true,
    response: epWa01ResponseSchema,
    run(ctx) {
      const { user, client } = ctx;
      const sender = branchOwnSender(ctx);
      sender.status = 'unlinked';
      sender.desired = 'idle';
      sender.phone = null;
      sender.qr_payload = null;
      sender.pairing_code = null;
      sender.link_expires_at = null;
      sender.link_started_at = null;
      appendAdminAudit({
        actor: user,
        action: 'sender.logout',
        entity: 'wa_senders',
        entity_id: sender.id,
        summary: `${user?.name ?? 'Staff'} disconnected ${sender.label}`,
        client,
      });
      return waStatusOf(ctx);
    },
  },
];

type WaRouteContext = Parameters<RouteEntry['run']>[0];

function waStatusOf(ctx: WaRouteContext) {
  return waRoutes.find((r) => r.ep === 'EP-WA-01')!.run(ctx);
}

/** BR-WA-07 (D-148): the branch's own sender; staff may not act on one another active branch shares. */
function branchOwnSender({ branch, store, user }: WaRouteContext) {
  const centralBranch = store.central.branches.find((b) => b.slug === branch!.slug);
  const sender =
    centralBranch?.wa_sender_id != null
      ? store.central.senders.find((x) => x.id === centralBranch.wa_sender_id)
      : undefined;
  if (!centralBranch || !sender) {
    throw new MockHttpError({
      status: errorStatus('WA_NO_SENDER'),
      code: 'WA_NO_SENDER',
      message: errorMessage('WA_NO_SENDER'),
    });
  }
  const shared = store.central.branches.some(
    (b) => b.slug !== centralBranch.slug && b.active && b.wa_sender_id === sender.id,
  );
  if (shared && user?.role !== 'super_admin') {
    throw new MockHttpError({
      status: errorStatus('FORBIDDEN'),
      code: 'FORBIDDEN',
      message: errorMessage('FORBIDDEN'),
    });
  }
  return sender;
}
