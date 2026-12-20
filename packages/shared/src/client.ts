import type { z } from 'zod';
import { errorMessage, type ErrorCode } from './errors';
import {
  adminAuditListResponseSchema,
  adminBranchSchema,
  adminBranchesListResponseSchema,
  adminUsersListResponseSchema,
} from './schemas/admin';
import {
  authGoogleResponseSchema,
  healthResponseSchema,
  meResponseSchema,
  publicBranchResponseSchema,
  testSessionResponseSchema,
} from './schemas/auth';
import { apiErrorBodySchema, userSchema } from './schemas/common';
import type {
  AdminAuditListResponse,
  AdminAuditQuery,
  AdminBranch,
  AdminBranchesListResponse,
  AdminCreateBranchRequest,
  AdminCreateUserRequest,
  AdminUpdateBranchRequest,
  AdminUpdateUserRequest,
  AdminUsersListResponse,
  AdminUsersQuery,
  AuthGoogleRequest,
  AuthGoogleResponse,
  ClientKind,
  ConfirmItem,
  HealthResponse,
  MeResponse,
  PublicBranchResponse,
  TestSessionRequest,
  TestSessionResponse,
  User,
} from './types';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fields?: Record<string, string>;
  readonly confirm?: ConfirmItem[];
  readonly entity?: string;
  readonly requestId?: string;

  constructor(options: {
    status: number;
    code: string;
    message: string;
    fields?: Record<string, string>;
    confirm?: ConfirmItem[];
    entity?: string;
    requestId?: string;
  }) {
    super(options.message);
    this.name = 'ApiError';
    this.status = options.status;
    this.code = options.code;
    this.fields = options.fields;
    this.confirm = options.confirm;
    this.entity = options.entity;
    this.requestId = options.requestId;
  }
}

export interface RequestOptions {
  branch?: string | null;
  idempotencyKey?: string;
  signal?: AbortSignal;
}

export interface ApiClientOptions {
  baseUrl?: string;
  client: ClientKind;
  fetch?: typeof globalThis.fetch;
  getBranch?: () => string | null | undefined;
  getToken?: () => string | null | undefined;
  validateResponses?: boolean;
}

function buildQueryString(params?: Record<string, string | number | boolean | undefined>): string {
  if (!params) return '';
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') {
      search.set(key, String(value));
    }
  }
  const str = search.toString();
  return str ? `?${str}` : '';
}

function normalizeBaseUrl(baseUrl: string): string {
  return baseUrl.endsWith('/') ? baseUrl.slice(0, -1) : baseUrl;
}

function buildApiErrorFromPayload(status: number, payload: unknown): ApiError {
  const parsed = apiErrorBodySchema.safeParse(payload);
  if (parsed.success) {
    const err = parsed.data.error;
    return new ApiError({
      status,
      code: err.code,
      message: err.message,
      fields: err.fields,
      confirm: err.confirm,
      entity: err.entity,
      requestId: err.request_id,
    });
  }

  let fallbackCode: ErrorCode = 'INTERNAL';
  if (status === 401) fallbackCode = 'UNAUTHENTICATED';
  else if (status === 403) fallbackCode = 'FORBIDDEN';
  else if (status === 404) fallbackCode = 'NOT_FOUND';
  else if (status === 429) fallbackCode = 'RATE_LIMITED';
  else if (status === 503) fallbackCode = 'SERVICE_LIMIT';

  return new ApiError({
    status,
    code: fallbackCode,
    message: errorMessage(fallbackCode),
  });
}

export function createApiClient(options: ApiClientOptions) {
  const baseUrl = normalizeBaseUrl(options.baseUrl ?? '');
  const fetchFn = options.fetch ?? ((input: RequestInfo | URL, init?: RequestInit) => globalThis.fetch(input, init));
  const shouldValidate = options.validateResponses ?? false;

  async function request<T>(args: {
    method: string;
    path: string;
    query?: Record<string, string | number | boolean | undefined>;
    body?: unknown;
    schema?: z.ZodType<T>;
    requestOptions?: RequestOptions;
    allowNoContent?: boolean;
  }): Promise<T> {
    const url = `${baseUrl}${args.path}${buildQueryString(args.query)}`;
    const headers: Record<string, string> = {
      'X-Client': options.client,
    };

    if (options.client === 'web' || options.client === 'desktop') {
      headers['X-Requested-With'] = 'pulikkal';
    }

    const branch =
      args.requestOptions?.branch !== undefined
        ? args.requestOptions.branch
        : options.getBranch?.();
    if (branch) {
      headers['X-Branch'] = branch;
    }

    if (args.requestOptions?.idempotencyKey) {
      headers['Idempotency-Key'] = args.requestOptions.idempotencyKey;
    }

    const token = options.getToken?.();
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const init: RequestInit = {
      method: args.method,
      headers,
      signal: args.requestOptions?.signal,
    };

    if (!token) {
      init.credentials = 'include';
    }

    if (args.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(args.body);
    }

    const res = await fetchFn(url, init);

    if (!res.ok) {
      let payload: unknown = null;
      try {
        payload = await res.json();
      } catch {
        payload = null;
      }
      throw buildApiErrorFromPayload(res.status, payload);
    }

    if (args.allowNoContent || res.status === 204) {
      return undefined as T;
    }

    const data: unknown = await res.json();
    if (shouldValidate && args.schema) {
      return args.schema.parse(data);
    }
    return data as T;
  }

  return {
    // Public and sign-in (docs/05 §4)
    epAuth01(body: AuthGoogleRequest, requestOptions?: RequestOptions): Promise<AuthGoogleResponse> {
      return request({
        method: 'POST',
        path: '/api/auth/google',
        body,
        schema: authGoogleResponseSchema,
        requestOptions,
      });
    },
    testSession(
      body: TestSessionRequest,
      requestOptions?: RequestOptions,
    ): Promise<TestSessionResponse> {
      return request({
        method: 'POST',
        path: '/api/test/session',
        body,
        schema: testSessionResponseSchema,
        requestOptions,
      });
    },
    epAuth03(requestOptions?: RequestOptions): Promise<void> {
      return request({
        method: 'POST',
        path: '/api/auth/logout',
        allowNoContent: true,
        requestOptions,
      });
    },
    epAuth04(requestOptions?: RequestOptions): Promise<MeResponse> {
      return request({
        method: 'GET',
        path: '/api/me',
        schema: meResponseSchema,
        requestOptions,
      });
    },
    epAuth05(slug: string, requestOptions?: RequestOptions): Promise<PublicBranchResponse> {
      return request({
        method: 'GET',
        path: `/api/public/branches/${encodeURIComponent(slug)}`,
        schema: publicBranchResponseSchema,
        requestOptions,
      });
    },
    epAuth06(requestOptions?: RequestOptions): Promise<HealthResponse> {
      return request({
        method: 'GET',
        path: '/api/health',
        schema: healthResponseSchema,
        requestOptions,
      });
    },

    // Central admin (docs/05 §5)
    epAdm01(requestOptions?: RequestOptions): Promise<AdminBranchesListResponse> {
      return request({
        method: 'GET',
        path: '/api/admin/branches',
        schema: adminBranchesListResponseSchema,
        requestOptions,
      });
    },
    epAdm02(
      body: AdminCreateBranchRequest,
      requestOptions?: RequestOptions,
    ): Promise<AdminBranch> {
      return request({
        method: 'POST',
        path: '/api/admin/branches',
        body,
        schema: adminBranchSchema,
        requestOptions,
      });
    },
    epAdm03(
      id: number,
      body: AdminUpdateBranchRequest,
      requestOptions?: RequestOptions,
    ): Promise<AdminBranch> {
      return request({
        method: 'PATCH',
        path: `/api/admin/branches/${id}`,
        body,
        schema: adminBranchSchema,
        requestOptions,
      });
    },
    epAdm04(
      query?: AdminUsersQuery,
      requestOptions?: RequestOptions,
    ): Promise<AdminUsersListResponse> {
      return request({
        method: 'GET',
        path: '/api/admin/users',
        query,
        schema: adminUsersListResponseSchema,
        requestOptions,
      });
    },
    epAdm05(body: AdminCreateUserRequest, requestOptions?: RequestOptions): Promise<User> {
      return request({
        method: 'POST',
        path: '/api/admin/users',
        body,
        schema: userSchema,
        requestOptions,
      });
    },
    epAdm06(
      id: number,
      body: AdminUpdateUserRequest,
      requestOptions?: RequestOptions,
    ): Promise<User> {
      return request({
        method: 'PATCH',
        path: `/api/admin/users/${id}`,
        body,
        schema: userSchema,
        requestOptions,
      });
    },
    epAdm08(
      query?: AdminAuditQuery,
      requestOptions?: RequestOptions,
    ): Promise<AdminAuditListResponse> {
      return request({
        method: 'GET',
        path: '/api/admin/audit',
        query,
        schema: adminAuditListResponseSchema,
        requestOptions,
      });
    },
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
