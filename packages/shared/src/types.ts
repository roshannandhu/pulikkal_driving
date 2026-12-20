import type { z } from 'zod';
import type {
  adminAuditListResponseSchema,
  adminAuditQuerySchema,
  adminBranchSchema,
  adminBranchesListResponseSchema,
  adminCreateBranchRequestSchema,
  adminCreateUserRequestSchema,
  adminUpdateBranchRequestSchema,
  adminUpdateUserRequestSchema,
  adminUsersListResponseSchema,
  adminUsersQuerySchema,
} from './schemas/admin';
import type {
  authGoogleAndroidResponseSchema,
  authGoogleDesktopResponseSchema,
  authGoogleRequestSchema,
  authGoogleResponseSchema,
  authGoogleWebResponseSchema,
  healthResponseSchema,
  meResponseSchema,
  publicBranchResponseSchema,
  testSessionAndroidResponseSchema,
  testSessionRequestSchema,
  testSessionResponseSchema,
  testSessionWebResponseSchema,
} from './schemas/auth';
import type {
  apiErrorBodySchema,
  auditEntrySchema,
  branchRefSchema,
  clientKindSchema,
  confirmItemSchema,
  methodSchema,
  refSchema,
  roleSchema,
  studentRefSchema,
  userSchema,
} from './schemas/common';

export type Role = z.infer<typeof roleSchema>;
export type Method = z.infer<typeof methodSchema>;
export type ClientKind = z.infer<typeof clientKindSchema>;
export type Ref = z.infer<typeof refSchema>;
export type StudentRef = z.infer<typeof studentRefSchema>;
export type BranchRef = z.infer<typeof branchRefSchema>;
export type User = z.infer<typeof userSchema>;
export type ConfirmItem = z.infer<typeof confirmItemSchema>;
export type ApiErrorBody = z.infer<typeof apiErrorBodySchema>;
export type AuditEntry = z.infer<typeof auditEntrySchema>;

export type AuthGoogleRequest = z.infer<typeof authGoogleRequestSchema>;
export type AuthGoogleWebResponse = z.infer<typeof authGoogleWebResponseSchema>;
export type AuthGoogleAndroidResponse = z.infer<typeof authGoogleAndroidResponseSchema>;
export type AuthGoogleDesktopResponse = z.infer<typeof authGoogleDesktopResponseSchema>;
export type AuthGoogleResponse = z.infer<typeof authGoogleResponseSchema>;
export type TestSessionRequest = z.infer<typeof testSessionRequestSchema>;
export type TestSessionWebResponse = z.infer<typeof testSessionWebResponseSchema>;
export type TestSessionAndroidResponse = z.infer<typeof testSessionAndroidResponseSchema>;
export type TestSessionResponse = z.infer<typeof testSessionResponseSchema>;
export type MeResponse = z.infer<typeof meResponseSchema>;
export type PublicBranchResponse = z.infer<typeof publicBranchResponseSchema>;
export type HealthResponse = z.infer<typeof healthResponseSchema>;

export type AdminBranch = z.infer<typeof adminBranchSchema>;
export type AdminBranchesListResponse = z.infer<typeof adminBranchesListResponseSchema>;
export type AdminCreateBranchRequest = z.infer<typeof adminCreateBranchRequestSchema>;
export type AdminUpdateBranchRequest = z.infer<typeof adminUpdateBranchRequestSchema>;
export type AdminUsersQuery = z.infer<typeof adminUsersQuerySchema>;
export type AdminUsersListResponse = z.infer<typeof adminUsersListResponseSchema>;
export type AdminCreateUserRequest = z.infer<typeof adminCreateUserRequestSchema>;
export type AdminUpdateUserRequest = z.infer<typeof adminUpdateUserRequestSchema>;
export type AdminAuditQuery = z.infer<typeof adminAuditQuerySchema>;
export type AdminAuditListResponse = z.infer<typeof adminAuditListResponseSchema>;
