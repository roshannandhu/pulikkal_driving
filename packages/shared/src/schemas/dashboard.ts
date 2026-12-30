import { z } from 'zod';
import { auditEntrySchema, monthSchema } from './common';
import { pendingStudentLiteSchema, studentLiteSchema, studentRowSchema } from './students';

export const previousMonthFiguresSchema = z
  .object({
    fee_income_paise: z.number().int(),
    other_income_paise: z.number().int(),
    expenses_paise: z.number().int(),
    net_paise: z.number().int(),
  })
  .strict();

export const monthFiguresSchema = previousMonthFiguresSchema
  .extend({
    previous: previousMonthFiguresSchema,
  })
  .strict();

export const nowFiguresSchema = z
  .object({
    // Current students only: active and not past (BR-STU-15, BR-DSH-02).
    students_active: z.number().int().min(0),
    students_learning_licence: z.number().int().min(0),
    students_learning: z.number().int().min(0),
    students_licence_only: z.number().int().min(0),
    outstanding_paise: z.number().int().min(0),
    collection_ratio: z.number().min(0).max(1),
    classes_this_month: z.number().int().min(0),
    salary_pending_paise: z.number().int().min(0),
  })
  .strict();

export const dashboardTrendItemSchema = z
  .object({
    month: monthSchema,
    fee_income_paise: z.number().int(),
    expenses_paise: z.number().int().min(0),
  })
  .strict();

export const dashboardExpenseBreakdownItemSchema = z
  .object({
    category: z.string().min(1),
    amount_paise: z.number().int().min(0),
  })
  .strict();

export const epDash01QuerySchema = z
  .object({
    month: monthSchema.optional(),
  })
  .strict();

export const epDash01ResponseSchema = z
  .object({
    month: monthFiguresSchema,
    now: nowFiguresSchema,
    // BR-DSH-08, D-107: every active student with that test from today to today + 7, by date then name.
    tests: z
      .object({
        learners: z.array(studentRowSchema),
        driving: z.array(studentRowSchema),
      })
      .strict(),
    activity: z.array(auditEntrySchema),
    trend: z.array(dashboardTrendItemSchema),
    expense_breakdown: z.array(dashboardExpenseBreakdownItemSchema),
  })
  .strict();

// Instructor dashboard (BR-DSH-04, D-136): every current student of the branch, the classes this instructor
// marked, and the students this instructor added that wait for approval (oldest first).
export const epDash02ResponseSchema = z
  .object({
    students: z.number().int().min(0),
    marked_today: z.number().int().min(0),
    marked_this_month: z.number().int().min(0),
    almost_done: z.number().int().min(0),
    items: z.array(studentLiteSchema),
    pending: z.array(pendingStudentLiteSchema),
  })
  .strict();

export const alertLevelSchema = z.enum(['info', 'warning', 'danger']);

export const alertSchema = z
  .object({
    code: z.string().min(1),
    level: alertLevelSchema,
    count: z.number().int().min(0).nullable(),
    message: z.string().min(1),
    link: z.string().nullable(),
  })
  .strict();

// EP-DASH-03: GET /api/alerts
export const epDash03ResponseSchema = z
  .object({
    items: z.array(alertSchema),
  })
  .strict();
