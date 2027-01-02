import { z } from 'zod';
import {
  auditEntrySchema,
  branchRefSchema,
  createListResponseSchema,
  emailSchema,
  isoDateSchema,
  monthSchema,
  positiveIntIdSchema,
  roleSchema,
  userSchema,
} from './common';
import { newPasswordSchema } from './auth';
import { alertSchema, monthFiguresSchema, nowFiguresSchema } from './dashboard';
import { senderSchema } from './wa';

export const adminBranchSchema = branchRefSchema
  .extend({
    active: z.boolean(),
    wa_sender_id: positiveIntIdSchema.nullable(),
    db_binding: z.string().min(1),
    r2_binding: z.string().min(1),
  })
  .strict();

export const adminBranchesListResponseSchema = z
  .object({
    items: z.array(adminBranchSchema),
  })
  .strict();

export const adminCreateBranchRequestSchema = z
  .object({
    slug: z
      .string()
      .trim()
      .regex(/^[a-z0-9-]{2,20}$/, 'Slug must be 2 to 20 lowercase letters, numbers or hyphens'),
    name: z.string().trim().min(2).max(80),
    code_prefix: z
      .string()
      .trim()
      .regex(
        /^[A-Z][A-Z0-9]{1,3}$/,
        'Code prefix must be 2 to 4 uppercase letters or digits starting with a letter',
      ),
    db_binding: z.string().trim().min(1).max(80),
    r2_binding: z.string().trim().min(1).max(80),
  })
  .strict();

export const adminUpdateBranchRequestSchema = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    wa_sender_id: positiveIntIdSchema.nullable().optional(),
    active: z.boolean().optional(),
  })
  .strict();

export const adminUsersQuerySchema = z
  .object({
    branch_id: z.string().regex(/^[1-9]\d*$/).optional(),
    role: roleSchema.optional(),
    active: z.enum(['0', '1', 'true', 'false']).optional(),
  })
  .strict();

export const adminUsersListResponseSchema = z
  .object({
    items: z.array(userSchema),
  })
  .strict();

// D-149: the phone and salary of a staff record made with a login, as EP-STF-02 takes them.
const newStaffPhoneSchema = z.string().trim().min(10).max(20);
const newStaffSalarySchema = z.number().int().min(0).max(100_000_000);

/**
 * D-149 (docs/05 EP-ADM-05, EP-ADM-06): a branch login's staff record is a picked one (`staff_id`) or a new
 * one (`phone`, with an optional salary), never both. `required`: one of them must be sent (adding a login).
 */
function checkStaffRecordChoice(
  data: { staff_id?: number | null; phone?: string; monthly_salary_paise?: number },
  ctx: z.RefinementCtx,
  required: boolean,
): void {
  if (data.staff_id != null && data.phone !== undefined) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['staff_id'], message: 'Choose a staff record or a new one, not both' });
  }
  if (data.monthly_salary_paise !== undefined && data.phone === undefined) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['phone'], message: 'Enter the phone of the new staff record' });
  }
  if (required && data.staff_id == null && data.phone === undefined) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['staff_id'], message: 'Choose the staff record for this role' });
  }
}

export const adminCreateUserRequestSchema = z
  .object({
    email: emailSchema.transform((v) => v.toLowerCase()),
    name: z.string().trim().min(2).max(80),
    role: roleSchema,
    branch_id: positiveIntIdSchema.nullable().optional(),
    staff_id: positiveIntIdSchema.nullable().optional(),
    // D-149: or a new staff record made in the same step, from the name, this phone and salary.
    phone: newStaffPhoneSchema.optional(),
    monthly_salary_paise: newStaffSalarySchema.optional(),
    // D-121: a starting password. The person is asked to choose their own at first sign-in.
    password: newPasswordSchema.optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    checkStaffRecordChoice(data, ctx, data.role !== 'super_admin');
    if (data.role !== 'super_admin' && !data.branch_id) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['branch_id'],
        message: 'Choose a branch for this role',
      });
    }
    if (data.role === 'super_admin' && data.branch_id != null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['branch_id'],
        message: 'Owner accounts are not tied to a single branch',
      });
    }
  });

export const adminUpdateUserRequestSchema = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    role: roleSchema.optional(),
    branch_id: positiveIntIdSchema.nullable().optional(),
    staff_id: positiveIntIdSchema.nullable().optional(),
    // D-149: a new staff record in the user's branch, linked in place of the old one.
    phone: newStaffPhoneSchema.optional(),
    monthly_salary_paise: newStaffSalarySchema.optional(),
    active: z.boolean().optional(),
    // D-121: a new starting password for another person. It also clears a lock and signs them out.
    new_password: newPasswordSchema.optional(),
  })
  .strict()
  .superRefine((data, ctx) => checkStaffRecordChoice(data, ctx, false));

export const adminAuditQuerySchema = z
  .object({
    from: isoDateSchema.optional(),
    to: isoDateSchema.optional(),
    action: z.string().trim().min(1).max(80).optional(),
    cursor: z.string().min(1).optional(),
    limit: z
      .string()
      .regex(/^\d+$/)
      .refine((v) => Number(v) >= 1 && Number(v) <= 200, 'Limit must be between 1 and 200')
      .optional(),
  })
  .strict();

export const adminAuditListResponseSchema = createListResponseSchema(auditEntrySchema);

// EP-ADM-07: GET /api/admin/overview?month=YYYY-MM
export const epAdm07QuerySchema = z
  .object({
    month: monthSchema.optional(),
  })
  .strict();

export const adminOverviewBranchSchema = z
  .object({
    branch: branchRefSchema,
    month: monthFiguresSchema,
    now: nowFiguresSchema,
    alerts: z.array(alertSchema),
  })
  .strict();

export const adminOverviewVoidsSchema = z
  .object({
    count: z.number().int().min(0),
    amount_paise: z.number().int().min(0),
  })
  .strict();

export const epAdm07ResponseSchema = z
  .object({
    month: monthSchema,
    branches: z.array(adminOverviewBranchSchema),
    combined: z
      .object({
        month: monthFiguresSchema,
        now: nowFiguresSchema,
      })
      .strict(),
    senders: z.array(senderSchema),
    voids: adminOverviewVoidsSchema,
  })
  .strict();
