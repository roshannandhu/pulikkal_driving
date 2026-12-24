import { epWa02ResponseSchema, epWa04ResponseSchema, templateKindSchema, waTemplateSchema } from '@pulikkal/shared/schemas/wa';
import { TEMPLATE_DEFAULTS } from '@pulikkal/shared/template-defaults';
import { findUnknownVariables, formatTemplateValues, renderTemplate, variablesFor } from '@pulikkal/shared/templates';
import type { ClientKind, EpWa03Request, EpWa04Request, User, WaTemplate, WaTemplateKind } from '@pulikkal/shared/types';
import { eq } from 'drizzle-orm';
import { waTemplates } from '../db/branch.schema';
import type { BranchDb } from '../db/client';
import { AppError } from '../lib/errors';
import { nowISO, todayBusinessDate } from '../lib/time';
import { getBranchSettings } from '../modules/settings/service';
import { computeStudentMoney } from '../modules/students/mappers';
import { findStudentRawById } from '../modules/students/queries';

const KIND_ORDER = new Map<string, number>(
  Object.keys(TEMPLATE_DEFAULTS).map((k, idx) => [k, idx]),
);

function toPublicTemplate(row: {
  kind: string;
  body: string;
  enabled: number;
  updated_at: string;
  updated_by_name: string | null;
}): WaTemplate {
  const kind = templateKindSchema.parse(row.kind);
  return waTemplateSchema.parse({
    kind,
    body: row.body,
    enabled: row.enabled === 1,
    variables: variablesFor(kind),
    updated_at: row.updated_at,
    updated_by_name: row.updated_by_name,
  });
}

export async function listBranchTemplates(db: BranchDb) {
  const rows = await db.select().from(waTemplates);
  rows.sort((a, b) => (KIND_ORDER.get(a.kind) ?? 999) - (KIND_ORDER.get(b.kind) ?? 999));
  return epWa02ResponseSchema.parse({
    items: rows.map(toPublicTemplate),
  });
}

export async function updateBranchTemplate(
  db: BranchDb,
  d1: D1Database,
  actor: User,
  client: ClientKind | null,
  rawKind: string,
  req: EpWa03Request,
): Promise<WaTemplate> {
  const parsedKind = templateKindSchema.safeParse(rawKind);
  if (!parsedKind.success) {
    throw new AppError('NOT_FOUND', { entity: 'template' });
  }
  const kind: WaTemplateKind = parsedKind.data;

  const existing = await db.select().from(waTemplates).where(eq(waTemplates.kind, kind)).limit(1);
  if (!existing[0]) {
    throw new AppError('NOT_FOUND', { entity: 'template' });
  }

  const unknown = findUnknownVariables(kind, req.body);
  if (unknown.length > 0) {
    throw new AppError('TEMPLATE_UNKNOWN_VARIABLE', {
      fields: { body: `Unknown variable(s): ${unknown.join(', ')}` },
      message: `Unknown variable(s): ${unknown.join(', ')}`,
    });
  }

  const at = nowISO();
  const enabledInt = req.enabled ? 1 : 0;

  await d1.batch([
    d1
      .prepare(
        `UPDATE wa_templates
            SET body = ?1,
                enabled = ?2,
                updated_at = ?3,
                updated_by = ?4,
                updated_by_name = ?5
          WHERE kind = ?6`,
      )
      .bind(req.body, enabledInt, at, actor.id, actor.name, kind),
    d1
      .prepare(
        `INSERT INTO audit_log (
          at, actor_id, actor_name, actor_role, action, entity, entity_id, student_id,
          summary, before_json, after_json, client
        ) VALUES (?1, ?2, ?3, ?4, 'template.update', 'wa_templates', NULL, NULL, ?5, ?6, ?7, ?8)`,
      )
      .bind(
        at,
        actor.id,
        actor.name,
        actor.role,
        `Updated WhatsApp template ${kind}`,
        JSON.stringify({
          kind,
          body: existing[0].body,
          enabled: existing[0].enabled === 1,
        }),
        JSON.stringify({
          kind,
          body: req.body,
          enabled: req.enabled,
        }),
        client,
      ),
  ]);

  const updated = await db.select().from(waTemplates).where(eq(waTemplates.kind, kind)).limit(1);
  if (!updated[0]) {
    throw new AppError('INTERNAL');
  }
  return toPublicTemplate(updated[0]);
}

export async function previewBranchTemplate(
  db: BranchDb,
  d1: D1Database,
  rawKind: string,
  req: EpWa04Request,
) {
  const parsedKind = templateKindSchema.safeParse(rawKind);
  if (!parsedKind.success) {
    throw new AppError('NOT_FOUND', { entity: 'template' });
  }
  const kind: WaTemplateKind = parsedKind.data;

  const [tplRows, settings, prefixRow] = await Promise.all([
    db.select().from(waTemplates).where(eq(waTemplates.kind, kind)).limit(1),
    getBranchSettings(db),
    d1.prepare('SELECT code FROM students ORDER BY id ASC LIMIT 1').first<{ code: string }>(),
  ]);

  const rawBody = req.body ?? tplRows[0]?.body ?? '';
  const today = todayBusinessDate();
  const samplePrefix = prefixRow?.code ? prefixRow.code.split('-')[0] : 'PLK';

  let student = null;
  if (req.student_id !== undefined) {
    student = await findStudentRawById(db, req.student_id);
    if (!student) {
      throw new AppError('NOT_FOUND', { entity: 'student' });
    }
  }

  const money = student ? computeStudentMoney(student.total_fee_paise, student.paid_paise) : null;
  const values = formatTemplateValues({
    student_name: student?.name ?? 'Rahul Kumar',
    student_code: student?.code ?? `${samplePrefix}-00042`,
    branch_name: settings.profile.name,
    branch_phone: settings.profile.phone || '9847000000',
    total_fee_paise: money?.total_fee_paise ?? 1000000,
    total_paid_paise: money?.paid_paise ?? 500000,
    balance_paise: money?.balance_paise ?? 500000,
    amount_paise: 500000,
    receipt_no: `${samplePrefix}-R-000042`,
    paid_on: today,
    method: 'upi',
    mock_test_link: settings.welcome.mock_test_link,
    test_date: student?.test_date ?? today,
    learners_test_date: student?.learners_test_date ?? today,
    group_name: `${settings.profile.short_name} Boys Dec 2026`,
    group_link: 'https://chat.whatsapp.com/sample-invite',
    class_name: settings.safety_class.default_name,
    class_date: today,
    class_time: settings.safety_class.reminders[0]?.time ?? '09:00',
    class_place: settings.safety_class.default_place,
    extra_classes: 2,
    extra_fee_paise: 100000,
    total_classes: student?.total_classes ?? 27,
  });

  return epWa04ResponseSchema.parse({
    text: renderTemplate(rawBody, values),
  });
}
