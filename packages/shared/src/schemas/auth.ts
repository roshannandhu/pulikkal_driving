import { z } from 'zod';
import { branchRefSchema, clientKindSchema, emailSchema, userSchema } from './common';
import { instructorPermissionsSchema } from './staff';

export const authGoogleRequestSchema = z
  .object({
    credential: z.string().min(1),
    login_slug: z.string().min(1),
    client: clientKindSchema,
    state: z.string().optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.client === 'desktop' && (!data.state || data.state.length < 43)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['state'],
        message: 'State must be at least 43 characters for desktop sign-in',
      });
    }
    if (data.login_slug === 'app' && data.client !== 'android') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['login_slug'],
        message: 'login_slug "app" is only accepted for the Android client',
      });
    }
  });

export const authGoogleWebResponseSchema = z
  .object({
    user: userSchema,
    home: z.string(),
  })
  .strict();

export const authGoogleAndroidResponseSchema = z
  .object({
    user: userSchema,
    token: z.string().min(1),
    home: z.string(),
  })
  .strict();

export const authGoogleDesktopResponseSchema = z
  .object({
    handoff_code: z.string().min(1),
  })
  .strict();

export const authGoogleResponseSchema = z.union([
  authGoogleAndroidResponseSchema,
  authGoogleWebResponseSchema,
  authGoogleDesktopResponseSchema,
]);

export const testSessionRequestSchema = z
  .object({
    email: emailSchema,
    client: z.enum(['web', 'android']).default('web'),
  })
  .strict();

export const testSessionWebResponseSchema = authGoogleWebResponseSchema;
export const testSessionAndroidResponseSchema = authGoogleAndroidResponseSchema;
export const testSessionResponseSchema = z.union([
  testSessionAndroidResponseSchema,
  testSessionWebResponseSchema,
]);

export const meResponseSchema = z
  .object({
    user: userSchema,
    branches: z.array(branchRefSchema),
    // BR-STU-18: the signed-in instructor's switches; null for the other roles.
    instructor: instructorPermissionsSchema.nullable(),
  })
  .strict();

export const publicBranchResponseSchema = z
  .object({
    slug: z.string(),
    name: z.string(),
  })
  .strict();

export const healthResponseSchema = z
  .object({
    ok: z.literal(true),
    time: z.string(),
  })
  .strict();
