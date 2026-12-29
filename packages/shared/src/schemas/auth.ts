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

// D-115: sign-in with a password. `login` is the Gmail address or the user ID.
export const USERNAME_PATTERN = /^[a-z0-9._]{4,20}$/;
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 72;

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(USERNAME_PATTERN, 'Use 4 to 20 characters: letters, numbers, dot or underscore.');

export const newPasswordSchema = z
  .string()
  .min(PASSWORD_MIN, `Use at least ${PASSWORD_MIN} characters.`)
  .max(PASSWORD_MAX, `Use at most ${PASSWORD_MAX} characters.`);

const loginIdSchema = z.string().trim().toLowerCase().min(1).max(254);

// EP-AUTH-07: POST /api/auth/password. The answer has the shapes of EP-AUTH-01.
export const authPasswordRequestSchema = z
  .object({
    login: loginIdSchema,
    password: z.string().min(1).max(PASSWORD_MAX),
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

// EP-AUTH-08: POST /api/auth/forgot. The answer is the same whether the account exists or not.
export const authForgotRequestSchema = z.object({ login: loginIdSchema }).strict();
export const authOkResponseSchema = z.object({ ok: z.literal(true) }).strict();

// EP-AUTH-12: POST /api/auth/code (D-131). The answer is the same whether the address is listed or not.
export const authCodeRequestSchema = z.object({ email: emailSchema.toLowerCase() }).strict();

// EP-AUTH-13: POST /api/auth/code/verify (D-131). The answer has the shapes of EP-AUTH-01.
export const authCodeVerifyRequestSchema = z
  .object({
    email: emailSchema.toLowerCase(),
    code: z
      .string()
      .transform((v) => v.replace(/\s+/g, ''))
      .pipe(z.string().regex(/^\d{6}$/, 'Enter the 6 digits from the email.')),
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

// EP-AUTH-09: POST /api/auth/reset. `token` comes from the emailed link.
export const authResetRequestSchema = z
  .object({ token: z.string().min(20).max(200), new_password: newPasswordSchema })
  .strict();

// EP-AUTH-10: PUT /api/me/password. `current_password` is left out only when no password is set yet.
export const mePasswordRequestSchema = z
  .object({
    current_password: z.string().min(1).max(PASSWORD_MAX).optional(),
    new_password: newPasswordSchema,
  })
  .strict();

// EP-AUTH-11: PUT /api/me/username. null removes the user ID.
export const meUsernameRequestSchema = z.object({ username: usernameSchema.nullable() }).strict();
export const meUsernameResponseSchema = z.object({ username: z.string().nullable() }).strict();

// EP-PUSH-01: PUT /api/me/push-token (D-119). `token` is this phone's Expo push token; sending it
// again is harmless. EP-PUSH-02: DELETE /api/me/push-token removes it at sign-out.
const pushTokenSchema = z.string().trim().min(10).max(200);
export const pushTokenRequestSchema = z
  .object({ token: pushTokenSchema, device_label: z.string().trim().min(1).max(60).optional() })
  .strict();
export const pushTokenDeleteRequestSchema = z.object({ token: pushTokenSchema }).strict();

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
    // D-115: the signed-in person's user ID, and whether a password is set.
    username: z.string().nullable(),
    has_password: z.boolean(),
    // D-121: the password was set by the admin; the app asks for a new one before anything else.
    // Optional so that a server from before this change still passes; absent means false.
    must_change_password: z.boolean().optional(),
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
