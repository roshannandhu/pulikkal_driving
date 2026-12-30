import { z } from 'zod';
import { isoDateSchema, positiveIntIdSchema, roleSchema } from './common';
import { studentCategorySchema } from './students';

// The five switches of BR-STU-18 (D-093), as the apps see them. Taking fees and the three add-student types
// are on for an instructor unless the Super Admin switches them off; extra classes are off until switched
// on (D-136). Only the Super Admin changes them. `add_students` lists the types whose switch is on.
export const instructorPermissionsSchema = z
  .object({
    collect_fees: z.boolean(),
    add_extra_classes: z.boolean(),
    add_students: z
      .array(studentCategorySchema)
      .refine((items) => new Set(items).size === items.length, 'Each type can be listed only once.'),
  })
  .strict();

export const staffSchema = z
  .object({
    id: positiveIntIdSchema,
    name: z.string().trim().min(2).max(80),
    phone: z.string().trim().min(10).max(20),
    designation: z.string().trim().min(2).max(60),
    is_instructor: z.boolean(),
    monthly_salary_paise: z.number().int().min(0).max(100_000_000),
    join_date: isoDateSchema.nullable(),
    address: z.string().trim().max(300).nullable(),
    notes: z.string().trim().max(1000).nullable(),
    user_id: positiveIntIdSchema.nullable(),
    active: z.boolean(),
    permissions: instructorPermissionsSchema,
  })
  .strict();

// D-136: "Students assigned" is gone (no student is given an instructor), so a list item is a Staff.
export const staffListItemSchema = staffSchema;

export const staffQuerySchema = z
  .object({
    active: z.enum(['0', '1', 'true', 'false']).optional(),
    instructors: z.enum(['0', '1', 'true', 'false']).optional(),
  })
  .strict();

export const staffListResponseSchema = z
  .object({
    items: z.array(staffListItemSchema),
  })
  .strict();

export const createStaffRequestSchema = z
  .object({
    name: z.string().trim().min(2).max(80),
    phone: z.string().trim().min(10).max(20),
    designation: z.string().trim().min(2).max(60),
    is_instructor: z.boolean(),
    monthly_salary_paise: z.number().int().min(0).max(100_000_000),
    join_date: isoDateSchema.optional(),
    address: z.string().trim().max(300).optional(),
    notes: z.string().trim().max(1000).optional(),
  })
  .strict();

export const updateStaffRequestSchema = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    phone: z.string().trim().min(10).max(20).optional(),
    designation: z.string().trim().min(2).max(60).optional(),
    is_instructor: z.boolean().optional(),
    monthly_salary_paise: z.number().int().min(0).max(100_000_000).optional(),
    join_date: isoDateSchema.nullable().optional(),
    address: z.string().trim().max(300).nullable().optional(),
    notes: z.string().trim().max(1000).nullable().optional(),
    active: z.boolean().optional(),
    // Super Admin only (BR-STU-18): the API answers FORBIDDEN to Branch Staff.
    permissions: instructorPermissionsSchema.partial().optional(),
  })
  .strict();

export const staffLoginInfoSchema = z
  .object({
    email: z.string().min(1),
    role: roleSchema,
    active: z.boolean(),
  })
  .strict();

export const staffDetailResponseSchema = z
  .object({
    staff: staffSchema,
    login: staffLoginInfoSchema.nullable(),
  })
  .strict();
