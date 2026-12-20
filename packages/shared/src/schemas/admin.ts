import { z } from 'zod';
import {
  auditEntrySchema,
  branchRefSchema,
  createListResponseSchema,
  emailSchema,
  isoDateSchema,
  positiveIntIdSchema,
  roleSchema,
  userSchema,
} from './common';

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

export const adminCreateUserRequestSchema = z
  .object({
    email: emailSchema.transform((v) => v.toLowerCase()),
    name: z.string().trim().min(2).max(80),
    role: roleSchema,
    branch_id: positiveIntIdSchema.nullable().optional(),
    staff_id: positiveIntIdSchema.nullable().optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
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
    if (data.role === 'instructor' && !data.staff_id) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['staff_id'],
        message: 'Choose the staff record for this instructor',
      });
    }
  });

export const adminUpdateUserRequestSchema = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    role: roleSchema.optional(),
    branch_id: positiveIntIdSchema.nullable().optional(),
    staff_id: positiveIntIdSchema.nullable().optional(),
    active: z.boolean().optional(),
  })
  .strict();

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
