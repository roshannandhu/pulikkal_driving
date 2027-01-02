import type { z } from 'zod';
import { errorMessage, type ErrorCode } from './errors';
import {
  adminAuditListResponseSchema,
  adminBranchSchema,
  adminBranchesListResponseSchema,
  adminUsersListResponseSchema,
  epAdm07ResponseSchema,
} from './schemas/admin';
import {
  authGoogleResponseSchema,
  authOkResponseSchema,
  meUsernameResponseSchema,
  healthResponseSchema,
  meResponseSchema,
  publicBranchResponseSchema,
} from './schemas/auth';
import { epAud01ResponseSchema } from './schemas/audit';
import {
  epCls01ResponseSchema,
  epCls02ResponseSchema,
  epCls03ResponseSchema,
} from './schemas/classes';
import { apiErrorBodySchema, userSchema } from './schemas/common';
import {
  epJob01ResponseSchema,
  epJob04ResponseSchema,
  jobDetailResponseSchema,
  jobPaymentResponseSchema,
} from './schemas/jobs';
import {
  epVeh01ResponseSchema,
  epVeh02ResponseSchema,
  epVeh03ResponseSchema,
  epVeh04ResponseSchema,
} from './schemas/vehicle-log';
import {
  epDash01ResponseSchema,
  epDash02ResponseSchema,
  epDash03ResponseSchema,
} from './schemas/dashboard';
import { fileUploadResponseSchema } from './schemas/files';
import {
  epGrp01ResponseSchema,
  epGrp02ResponseSchema,
  epGrp03ResponseSchema,
  epGrp04ResponseSchema,
  epGrp05ResponseSchema,
  epGrp11ResponseSchema,
  epGrp08ResponseSchema,
  epGrp09ResponseSchema,
  epGrp10ResponseSchema,
  epGrp12DryRunResponseSchema,
  epGrp12RunResponseSchema,
  epGrp13DryRunResponseSchema,
  epGrp13RunResponseSchema,
} from './schemas/groups';
import {
  categorySchema,
  epTxn01ResponseSchema,
  epTxn02ResponseSchema,
  epTxn03ResponseSchema,
  epTxn04ResponseSchema,
  epTxn05ResponseSchema,
  epTxn08ResponseSchema,
} from './schemas/money';
import {
  duesListResponseSchema,
  epPay07ResponseSchema,
  epPay08ResponseSchema,
  epPay09ResponseSchema,
  epPay10ResponseSchema,
  epPay11ResponseSchema,
  epPay12ResponseSchema,
  epPay13ResponseSchema,
  epPay14ResponseSchema,
  epPay15ResponseSchema,
  epStu24ResponseSchema,
  paymentsListResponseSchema,
  receiptResponseSchema,
  recordPaymentResponseSchema,
  voidPaymentResponseSchema,
} from './schemas/payments';
import { epRep01ResponseSchema } from './schemas/reports';
import {
  epStf05ResponseSchema,
  epStf07ResponseSchema,
  epStf08ResponseSchema,
  salaryMonthSchema,
} from './schemas/salary';
import {
  epSaf01ResponseSchema,
  epSaf02ResponseSchema,
  epSaf03ResponseSchema,
  epSaf04ResponseSchema,
  epSaf05ResponseSchema,
  epSaf06ResponseSchema,
  epSaf08ResponseSchema,
  epSaf09ResponseSchema,
  epSaf10ResponseSchema,
} from './schemas/safety';
import { settingsResponseSchema, settingValueSchemas } from './schemas/settings';
import {
  staffDetailResponseSchema,
  staffListResponseSchema,
  staffSchema,
} from './schemas/staff';
import {
  bulkCommitResponseSchema,
  bulkValidateResponseSchema,
  createStudentResponseSchema,
  learnersPassedResponseSchema,
  searchResponseSchema,
  studentDetailResponseSchema,
  studentHistoryListResponseSchema,
  studentMessagesListResponseSchema,
  studentStaffResponseSchema,
  studentsListResponseSchema,
  updateStudentResponseSchema,
  testDateResponseSchema,
  learnersTestDateResponseSchema,
  enrolResponseSchema,
  epStu23ResponseSchema,
  epStu25ResponseSchema,
  instructorStageResponseSchema,
  pastFoldersResponseSchema,
} from './schemas/students';
import {
  epAdm10ResponseSchema,
  epAdm16ResponseSchema,
  epWa01ResponseSchema,
  epWa02ResponseSchema,
  epWa04ResponseSchema,
  epWa06ResponseSchema,
  epWa10ResponseSchema,
  epWa11ResponseSchema,
  estimateSchema,
  outboxItemSchema,
  senderSchema,
  waTemplateSchema,
  linkStateSchema,
} from './schemas/wa';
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
  ArchiveStudentRequest,
  DeleteStudentRequest,
  AuthCodeRequest,
  AuthCodeVerifyRequest,
  AuthForgotRequest,
  AuthGoogleRequest,
  AuthGoogleResponse,
  AuthOkResponse,
  AuthPasswordRequest,
  AuthResetRequest,
  MePasswordRequest,
  MeUsernameRequest,
  MeUsernameResponse,
  PushTokenDeleteRequest,
  PushTokenRequest,
  BulkCommitRequest,
  BulkCommitResponse,
  BulkValidateRequest,
  BulkValidateResponse,
  Category,
  ClientKind,
  ConfirmItem,
  CreateStaffRequest,
  CreateStudentRequest,
  CreateStudentResponse,
  DuesListResponse,
  DuesQuery,
  EpAdm07Query,
  EpAdm07Response,
  EpAdm10Response,
  EpAdm11Request,
  EpAdm13Request,
  EpAdm14Request,
  EpAdm16Request,
  EpAdm16Response,
  EpAud01Query,
  EpAud01Response,
  EpCls01Response,
  EpCls02Request,
  EpCls02Response,
  EpCls03Request,
  EpCls03Response,
  EpPay09Request,
  EpPay09Response,
  EpPay10Response,
  EpPay11Request,
  EpPay11Response,
  EpPay12Query,
  EpPay12Response,
  EpPay13Query,
  EpPay13Response,
  EpPay14Response,
  EpPay15Request,
  EpStu23Query,
  EpStu23Response,
  EpStu24Request,
  EpStu24Response,
  EpStu25Request,
  EpStu25Response,
  EpPay15Response,
  EpDash01Query,
  EpDash01Response,
  EpDash02Response,
  EpDash03Response,
  EpGrp01Query,
  EpGrp01Response,
  EpGrp02Request,
  EpGrp02Response,
  EpGrp03Response,
  EpGrp04Request,
  EpGrp04Response,
  EpGrp05Request,
  EpGrp05Response,
  EpGrp11Response,
  EpGrp12DryRunResponse,
  EpGrp12RunResponse,
  EpGrp13DryRunResponse,
  EpGrp13RunResponse,
  EpGrp08Request,
  EpGrp08Response,
  EpPay07Response,
  EpPay08Request,
  EpPay08Response,
  EpRep01Query,
  EpRep01Response,
  EpSaf01Query,
  EpSaf01Response,
  EpSaf02Request,
  EpSaf02Response,
  EpSaf03Response,
  EpSaf04Request,
  EpSaf04Response,
  EpSaf05Request,
  EpSaf05Response,
  EpSaf06Request,
  EpSaf06Response,
  EpSaf08Request,
  EpSaf08Response,
  EpSaf09Request,
  EpSaf09Response,
  EpSaf10Query,
  EpSaf10Response,
  EpStf05Query,
  EpStf05Response,
  EpStf06Request,
  EpStf07Request,
  EpStf07Response,
  EpStf08Query,
  EpStf08Response,
  EpTxn01Query,
  EpTxn01Response,
  EpTxn02Request,
  EpTxn02Response,
  EpTxn03Request,
  EpTxn03Response,
  EpTxn04Request,
  EpTxn04Response,
  EpTxn05Query,
  EpTxn05Response,
  EpTxn06Request,
  EpTxn07Request,
  EpTxn08Response,
  EpJob01Query,
  EpJob01Response,
  EpJob02Request,
  EpJob04Request,
  EpJob04Response,
  EpJob05Request,
  EpJob06Request,
  EpVeh01Response,
  EpVeh02Query,
  EpVeh02Response,
  EpVeh03Request,
  EpVeh03Response,
  EpVeh04Request,
  EpVeh04Response,
  JobDetailResponse,
  JobPaymentResponse,
  EpWa01Response,
  EpWa02Response,
  EpWa03Request,
  EpWa04Request,
  EpWa04Response,
  EpWa06Query,
  EpWa06Response,
  EpWa10Request,
  EpWa10Response,
  EpWa11Request,
  EpWa11Response,
  EpWa12Query,
  Estimate,
  FilePurpose,
  FileUploadResponse,
  HealthResponse,
  LearnersPassedRequest,
  LearnersPassedResponse,
  MeResponse,
  OutboxItem,
  PaymentsListResponse,
  PaymentsQuery,
  PublicBranchResponse,
  ReceiptResponse,
  RecordPaymentRequest,
  RecordPaymentResponse,
  RecordRefundRequest,
  ReportKind,
  SalaryMonth,
  SearchQuery,
  SearchResponse,
  Sender,
  SettingKey,
  SettingsResponse,
  SettingValueMap,
  Staff,
  StaffDetailResponse,
  StaffListResponse,
  StaffQuery,
  StudentDetailResponse,
  StudentHistoryListResponse,
  StudentMessagesListResponse,
  StudentsListResponse,
  StudentsQuery,
  StudentStaffResponse,
  UpdateStudentResponse,
  TestDateRequest,
  LearnersTestDateRequest,
  LearnersTestDateResponse,
  TestDateResponse,
  UpdateStaffRequest,
  UpdateStudentRequest,
  User,
  VoidPaymentRequest,
  VoidPaymentResponse,
  WaTemplate,
  WaTemplateKind,
  DiscountRequest,
  EnrolRequest,
  EnrolResponse,
  EpGrp09Request,
  EpGrp09Response,
  EpGrp10Request,
  EpGrp10Response,
  EpWa13Request,
  EpWa15Request,
  InstructorStageRequest,
  InstructorStageResponse,
  LinkState,
  PastFoldersResponse,
} from './types';

/** What the password screens say when the server has no password sign-in yet (see `passwordCall`). */
export const PASSWORD_OFF_TEXT =
  'Password sign-in is not switched on yet. Sign in with the Google button.';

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

/**
 * EP-AUTH-07, 08 and 09 never answer NOT_FOUND (docs/05). A server from before backend stage B12
 * has no such routes and does, which the screens would show as "This record no longer exists".
 * ponytail: drop this once every server has stage B12.
 */
async function passwordCall<T>(call: Promise<T>): Promise<T> {
  try {
    return await call;
  } catch (err) {
    if (err instanceof ApiError && err.code === 'NOT_FOUND') {
      throw new ApiError({ status: 409, code: 'WRONG_STATUS', message: PASSWORD_OFF_TEXT });
    }
    throw err;
  }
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

export function buildApiErrorFromPayload(status: number, payload: unknown): ApiError {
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
    formData?: FormData;
    asBlob?: boolean;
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

    if (args.formData !== undefined) {
      init.body = args.formData;
    } else if (args.body !== undefined) {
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

    if (args.asBlob) {
      return (await res.blob()) as T;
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
    // D-115: password sign-in, reset and the person's own credentials.
    epAuth07(body: AuthPasswordRequest, requestOptions?: RequestOptions): Promise<AuthGoogleResponse> {
      return passwordCall(
        request({
          method: 'POST',
          path: '/api/auth/password',
          body,
          schema: authGoogleResponseSchema,
          requestOptions,
        }),
      );
    },
    epAuth08(body: AuthForgotRequest, requestOptions?: RequestOptions): Promise<AuthOkResponse> {
      return passwordCall(
        request({
          method: 'POST',
          path: '/api/auth/forgot',
          body,
          schema: authOkResponseSchema,
          requestOptions,
        }),
      );
    },
    epAuth09(body: AuthResetRequest, requestOptions?: RequestOptions): Promise<AuthOkResponse> {
      return passwordCall(
        request({
          method: 'POST',
          path: '/api/auth/reset',
          body,
          schema: authOkResponseSchema,
          requestOptions,
        }),
      );
    },
    // D-131: sign in with a code emailed to the person.
    epAuth12(body: AuthCodeRequest, requestOptions?: RequestOptions): Promise<AuthOkResponse> {
      return passwordCall(
        request({
          method: 'POST',
          path: '/api/auth/code',
          body,
          schema: authOkResponseSchema,
          requestOptions,
        }),
      );
    },
    epAuth13(body: AuthCodeVerifyRequest, requestOptions?: RequestOptions): Promise<AuthGoogleResponse> {
      return passwordCall(
        request({
          method: 'POST',
          path: '/api/auth/code/verify',
          body,
          schema: authGoogleResponseSchema,
          requestOptions,
        }),
      );
    },
    epAuth10(body: MePasswordRequest, requestOptions?: RequestOptions): Promise<AuthOkResponse> {
      return request({
        method: 'PUT',
        path: '/api/me/password',
        body,
        schema: authOkResponseSchema,
        requestOptions,
      });
    },
    epAuth11(body: MeUsernameRequest, requestOptions?: RequestOptions): Promise<MeUsernameResponse> {
      return request({
        method: 'PUT',
        path: '/api/me/username',
        body,
        schema: meUsernameResponseSchema,
        requestOptions,
      });
    },
    epPush01(body: PushTokenRequest, requestOptions?: RequestOptions): Promise<AuthOkResponse> {
      return request({
        method: 'PUT',
        path: '/api/me/push-token',
        body,
        schema: authOkResponseSchema,
        requestOptions,
      });
    },
    epPush02(body: PushTokenDeleteRequest, requestOptions?: RequestOptions): Promise<AuthOkResponse> {
      return request({
        method: 'DELETE',
        path: '/api/me/push-token',
        body,
        schema: authOkResponseSchema,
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
    epAdm07(query?: EpAdm07Query, requestOptions?: RequestOptions): Promise<EpAdm07Response> {
      return request({
        method: 'GET',
        path: '/api/admin/overview',
        query,
        schema: epAdm07ResponseSchema,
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
    epAdm10(requestOptions?: RequestOptions): Promise<EpAdm10Response> {
      return request({
        method: 'GET',
        path: '/api/admin/wa/senders',
        schema: epAdm10ResponseSchema,
        requestOptions,
      });
    },
    epAdm11(body: EpAdm11Request, requestOptions?: RequestOptions): Promise<Sender> {
      return request({
        method: 'POST',
        path: '/api/admin/wa/senders',
        body,
        schema: senderSchema,
        requestOptions,
      });
    },
    epAdm12(id: number, requestOptions?: RequestOptions): Promise<Sender> {
      return request({
        method: 'GET',
        path: `/api/admin/wa/senders/${id}`,
        schema: senderSchema,
        requestOptions,
      });
    },
    epAdm13(id: number, body: EpAdm13Request, requestOptions?: RequestOptions): Promise<Sender> {
      return request({
        method: 'PATCH',
        path: `/api/admin/wa/senders/${id}`,
        body,
        schema: senderSchema,
        requestOptions,
      });
    },
    epAdm14(id: number, body: EpAdm14Request, requestOptions?: RequestOptions): Promise<Sender> {
      return request({
        method: 'POST',
        path: `/api/admin/wa/senders/${id}/link`,
        body,
        schema: senderSchema,
        requestOptions,
      });
    },
    epAdm15(id: number, requestOptions?: RequestOptions): Promise<Sender> {
      return request({
        method: 'POST',
        path: `/api/admin/wa/senders/${id}/logout`,
        schema: senderSchema,
        requestOptions,
      });
    },
    epAdm16(body: EpAdm16Request, requestOptions?: RequestOptions): Promise<EpAdm16Response> {
      return request({
        method: 'POST',
        path: '/api/admin/wa/pause-all',
        body,
        schema: epAdm16ResponseSchema,
        requestOptions,
      });
    },
    epAdm17(id: number, requestOptions?: RequestOptions): Promise<void> {
      return request({
        method: 'DELETE',
        path: `/api/admin/wa/senders/${id}`,
        allowNoContent: true,
        requestOptions,
      });
    },

    // Settings and search (docs/05 §7)
    epSet01(requestOptions?: RequestOptions): Promise<SettingsResponse> {
      return request({
        method: 'GET',
        path: '/api/settings',
        schema: settingsResponseSchema,
        requestOptions,
      });
    },
    // EP-SET-03: the branch's UPI QR picture (docs/05 §7, BR-FEE-16, D-073). Answers the picture.
    epSet03(requestOptions?: RequestOptions): Promise<Blob> {
      return request({
        method: 'GET',
        path: '/api/settings/payment-qr',
        asBlob: true,
        requestOptions,
      });
    },
    epSet02<K extends SettingKey>(
      key: K,
      value: SettingValueMap[K],
      requestOptions?: RequestOptions,
    ): Promise<SettingValueMap[K]> {
      return request({
        method: 'PUT',
        path: `/api/settings/${key}`,
        body: value,
        schema: settingValueSchemas[key] as unknown as z.ZodType<SettingValueMap[K]>,
        requestOptions,
      });
    },
    // Dashboards (docs/05 §7)
    epDash01(query?: EpDash01Query, requestOptions?: RequestOptions): Promise<EpDash01Response> {
      return request({
        method: 'GET',
        path: '/api/dashboard',
        query,
        schema: epDash01ResponseSchema,
        requestOptions,
      });
    },
    epDash02(requestOptions?: RequestOptions): Promise<EpDash02Response> {
      return request({
        method: 'GET',
        path: '/api/dashboard/instructor',
        schema: epDash02ResponseSchema,
        requestOptions,
      });
    },
    epDash04(query: SearchQuery, requestOptions?: RequestOptions): Promise<SearchResponse> {
      return request({
        method: 'GET',
        path: '/api/search',
        query,
        schema: searchResponseSchema,
        requestOptions,
      });
    },

    // Students (docs/05 §8)
    epStu01(
      query?: StudentsQuery,
      requestOptions?: RequestOptions,
    ): Promise<StudentsListResponse> {
      return request({
        method: 'GET',
        path: '/api/students',
        query,
        schema: studentsListResponseSchema,
        requestOptions,
      });
    },
    epStu02(
      body: CreateStudentRequest,
      requestOptions?: RequestOptions,
    ): Promise<CreateStudentResponse> {
      return request({
        method: 'POST',
        path: '/api/students',
        body,
        schema: createStudentResponseSchema,
        requestOptions,
      });
    },
    epStu03(id: number, requestOptions?: RequestOptions): Promise<StudentDetailResponse> {
      return request({
        method: 'GET',
        path: `/api/students/${id}`,
        schema: studentDetailResponseSchema,
        requestOptions,
      });
    },
    epStu04(
      id: number,
      body: UpdateStudentRequest,
      requestOptions?: RequestOptions,
    ): Promise<UpdateStudentResponse> {
      return request({
        method: 'PATCH',
        path: `/api/students/${id}`,
        body,
        schema: updateStudentResponseSchema,
        requestOptions,
      });
    },
    epStu05(
      id: number,
      body: ArchiveStudentRequest,
      requestOptions?: RequestOptions,
    ): Promise<StudentStaffResponse> {
      return request({
        method: 'POST',
        path: `/api/students/${id}/archive`,
        body,
        schema: studentStaffResponseSchema,
        requestOptions,
      });
    },
    epStu06(id: number, requestOptions?: RequestOptions): Promise<StudentStaffResponse> {
      return request({
        method: 'POST',
        path: `/api/students/${id}/restore`,
        schema: studentStaffResponseSchema,
        requestOptions,
      });
    },
    // D-120: deletes the student with all their records. It cannot be undone.
    epStu22(id: number, body: DeleteStudentRequest, requestOptions?: RequestOptions): Promise<void> {
      return request({
        method: 'DELETE',
        path: `/api/students/${id}`,
        body,
        allowNoContent: true,
        requestOptions,
      });
    },
    epStu07(
      body: LearnersPassedRequest,
      requestOptions?: RequestOptions,
    ): Promise<LearnersPassedResponse> {
      return request({
        method: 'POST',
        path: '/api/students/learners-passed',
        body,
        schema: learnersPassedResponseSchema,
        requestOptions,
      });
    },
    epStu08(body: TestDateRequest, requestOptions?: RequestOptions): Promise<TestDateResponse> {
      return request({
        method: 'POST',
        path: '/api/students/test-date',
        body,
        schema: testDateResponseSchema,
        requestOptions,
      });
    },
    epStu09(
      body: BulkValidateRequest,
      requestOptions?: RequestOptions,
    ): Promise<BulkValidateResponse> {
      return request({
        method: 'POST',
        path: '/api/students/bulk/validate',
        body,
        schema: bulkValidateResponseSchema,
        requestOptions,
      });
    },
    epStu10(
      body: BulkCommitRequest,
      requestOptions?: RequestOptions,
    ): Promise<BulkCommitResponse> {
      return request({
        method: 'POST',
        path: '/api/students/bulk/commit',
        body,
        schema: bulkCommitResponseSchema,
        requestOptions,
      });
    },
    epStu14(
      id: number,
      query?: { cursor?: string },
      requestOptions?: RequestOptions,
    ): Promise<StudentHistoryListResponse> {
      return request({
        method: 'GET',
        path: `/api/students/${id}/history`,
        query,
        schema: studentHistoryListResponseSchema,
        requestOptions,
      });
    },
    epStu16(requestOptions?: RequestOptions): Promise<PastFoldersResponse> {
      return request({
        method: 'GET',
        path: '/api/students/past/folders',
        schema: pastFoldersResponseSchema,
        requestOptions,
      });
    },
    epStu17(
      id: number,
      body: DiscountRequest,
      requestOptions?: RequestOptions,
    ): Promise<StudentStaffResponse> {
      return request({
        method: 'POST',
        path: `/api/students/${id}/discount`,
        body,
        schema: studentStaffResponseSchema,
        requestOptions,
      });
    },
    epStu18(
      id: number,
      body: InstructorStageRequest,
      requestOptions?: RequestOptions,
    ): Promise<InstructorStageResponse> {
      return request({
        method: 'POST',
        path: `/api/students/${id}/stage`,
        body,
        schema: instructorStageResponseSchema,
        requestOptions,
      });
    },
    epStu19(body: EnrolRequest, requestOptions?: RequestOptions): Promise<EnrolResponse> {
      return request({
        method: 'POST',
        path: '/api/students/enrol',
        body,
        schema: enrolResponseSchema,
        requestOptions,
      });
    },
    // EP-STU-23: the students added by instructors that wait for approval (BR-STU-23, D-136).
    epStu23(query?: EpStu23Query, requestOptions?: RequestOptions): Promise<EpStu23Response> {
      return request({
        method: 'GET',
        path: '/api/pending-students',
        query,
        schema: epStu23ResponseSchema,
        requestOptions,
      });
    },
    // EP-STU-24: approve one with the corrected form and the discount. Idem.
    epStu24(
      id: number,
      body: EpStu24Request,
      requestOptions?: RequestOptions,
    ): Promise<EpStu24Response> {
      return request({
        method: 'POST',
        path: `/api/pending-students/${id}/approve`,
        body,
        schema: epStu24ResponseSchema,
        requestOptions,
      });
    },
    // EP-STU-25: reject one with a reason. Idem.
    epStu25(
      id: number,
      body: EpStu25Request,
      requestOptions?: RequestOptions,
    ): Promise<EpStu25Response> {
      return request({
        method: 'POST',
        path: `/api/pending-students/${id}/reject`,
        body,
        schema: epStu25ResponseSchema,
        requestOptions,
      });
    },
    epStu21(
      body: LearnersTestDateRequest,
      requestOptions?: RequestOptions,
    ): Promise<LearnersTestDateResponse> {
      return request({
        method: 'POST',
        path: '/api/students/learners-test-date',
        body,
        schema: learnersTestDateResponseSchema,
        requestOptions,
      });
    },
    epStu15(
      id: number,
      query?: { cursor?: string },
      requestOptions?: RequestOptions,
    ): Promise<StudentMessagesListResponse> {
      return request({
        method: 'GET',
        path: `/api/students/${id}/messages`,
        query,
        schema: studentMessagesListResponseSchema,
        requestOptions,
      });
    },

    // Classes (docs/05 §9)
    epCls01(id: number, requestOptions?: RequestOptions): Promise<EpCls01Response> {
      return request({
        method: 'GET',
        path: `/api/students/${id}/classes`,
        schema: epCls01ResponseSchema,
        requestOptions,
      });
    },
    epCls02(
      id: number,
      body: EpCls02Request,
      requestOptions?: RequestOptions,
    ): Promise<EpCls02Response> {
      return request({
        method: 'POST',
        path: `/api/students/${id}/classes`,
        body,
        schema: epCls02ResponseSchema,
        requestOptions,
      });
    },

    // EP-CLS-03: add extra classes with their fee (docs/05 §9, BR-CLS-11, D-073). Idem.
    epCls03(
      id: number,
      body: EpCls03Request,
      requestOptions?: RequestOptions,
    ): Promise<EpCls03Response> {
      return request({
        method: 'POST',
        path: `/api/students/${id}/extra-classes`,
        body,
        schema: epCls03ResponseSchema,
        requestOptions,
      });
    },

    // Payments and dues (docs/05 §10)
    epPay01(query?: PaymentsQuery, requestOptions?: RequestOptions): Promise<PaymentsListResponse> {
      return request({
        method: 'GET',
        path: '/api/payments',
        query,
        schema: paymentsListResponseSchema,
        requestOptions,
      });
    },
    epPay02(
      id: number,
      body: RecordPaymentRequest,
      requestOptions?: RequestOptions,
    ): Promise<RecordPaymentResponse> {
      return request({
        method: 'POST',
        path: `/api/students/${id}/payments`,
        body,
        schema: recordPaymentResponseSchema,
        requestOptions,
      });
    },
    // EP-PAY-09: an instructor sends a fee taken from a current student for approval (BR-FEE-15, D-133). Idem.
    epPay09(
      id: number,
      body: EpPay09Request,
      requestOptions?: RequestOptions,
    ): Promise<EpPay09Response> {
      return request({
        method: 'POST',
        path: `/api/students/${id}/collect`,
        body,
        schema: epPay09ResponseSchema,
        requestOptions,
      });
    },
    // EP-PAY-10: cash taken by instructors and not yet handed in (BR-FEE-17).
    epPay10(requestOptions?: RequestOptions): Promise<EpPay10Response> {
      return request({
        method: 'GET',
        path: '/api/cash-with-instructors',
        schema: epPay10ResponseSchema,
        requestOptions,
      });
    },
    // EP-PAY-11: the office marks cash received from an instructor (BR-FEE-17). Idem.
    epPay11(body: EpPay11Request, requestOptions?: RequestOptions): Promise<EpPay11Response> {
      return request({
        method: 'POST',
        path: '/api/cash-handovers',
        body,
        schema: epPay11ResponseSchema,
        requestOptions,
      });
    },
    // EP-PAY-12: the cash hand-overs, newest first (BR-FEE-17).
    epPay12(query?: EpPay12Query, requestOptions?: RequestOptions): Promise<EpPay12Response> {
      return request({
        method: 'GET',
        path: '/api/cash-handovers',
        query,
        schema: epPay12ResponseSchema,
        requestOptions,
      });
    },
    // EP-PAY-13: the collections of instructors that wait for approval (BR-FEE-19, D-133).
    epPay13(query?: EpPay13Query, requestOptions?: RequestOptions): Promise<EpPay13Response> {
      return request({
        method: 'GET',
        path: '/api/pending-collections',
        query,
        schema: epPay13ResponseSchema,
        requestOptions,
      });
    },
    // EP-PAY-14: approve one: the payment, its message and, for cash, the hand-over. Idem, no body.
    epPay14(id: number, requestOptions?: RequestOptions): Promise<EpPay14Response> {
      return request({
        method: 'POST',
        path: `/api/pending-collections/${id}/approve`,
        schema: epPay14ResponseSchema,
        requestOptions,
      });
    },
    // EP-PAY-15: reject one with a reason. Idem.
    epPay15(
      id: number,
      body: EpPay15Request,
      requestOptions?: RequestOptions,
    ): Promise<EpPay15Response> {
      return request({
        method: 'POST',
        path: `/api/pending-collections/${id}/reject`,
        body,
        schema: epPay15ResponseSchema,
        requestOptions,
      });
    },
    /** D-138: the receipt PDF the browser made, kept for the payment's WhatsApp message. 204, no body. */
    epPay16(id: number, file: Blob, fileName: string, requestOptions?: RequestOptions): Promise<void> {
      const formData = new FormData();
      formData.append('file', file, fileName);
      return request({
        method: 'POST',
        path: `/api/payments/${id}/receipt-pdf`,
        formData,
        allowNoContent: true,
        requestOptions,
      });
    },
    epPay03(
      id: number,
      body: RecordRefundRequest,
      requestOptions?: RequestOptions,
    ): Promise<RecordPaymentResponse> {
      return request({
        method: 'POST',
        path: `/api/students/${id}/refunds`,
        body,
        schema: recordPaymentResponseSchema,
        requestOptions,
      });
    },
    epPay04(id: number, requestOptions?: RequestOptions): Promise<ReceiptResponse> {
      return request({
        method: 'GET',
        path: `/api/payments/${id}`,
        schema: receiptResponseSchema,
        requestOptions,
      });
    },
    epPay05(
      id: number,
      body: VoidPaymentRequest,
      requestOptions?: RequestOptions,
    ): Promise<VoidPaymentResponse> {
      return request({
        method: 'POST',
        path: `/api/payments/${id}/void`,
        body,
        schema: voidPaymentResponseSchema,
        requestOptions,
      });
    },
    epPay06(query?: DuesQuery, requestOptions?: RequestOptions): Promise<DuesListResponse> {
      return request({
        method: 'GET',
        path: '/api/dues',
        query,
        schema: duesListResponseSchema,
        requestOptions,
      });
    },
    epPay07(id: number, requestOptions?: RequestOptions): Promise<EpPay07Response> {
      return request({
        method: 'POST',
        path: `/api/students/${id}/remind`,
        schema: epPay07ResponseSchema,
        requestOptions,
      });
    },
    epPay08(body: EpPay08Request, requestOptions?: RequestOptions): Promise<EpPay08Response> {
      return request({
        method: 'POST',
        path: '/api/dues/remind',
        body,
        schema: epPay08ResponseSchema,
        requestOptions,
      });
    },

    // Groups (docs/05 §11)
    epGrp01(
      query?: EpGrp01Query,
      requestOptions?: RequestOptions,
    ): Promise<EpGrp01Response> {
      return request({
        method: 'GET',
        path: '/api/groups',
        query,
        schema: epGrp01ResponseSchema,
        requestOptions,
      });
    },
    epGrp02(body: EpGrp02Request, requestOptions?: RequestOptions): Promise<EpGrp02Response> {
      return request({
        method: 'POST',
        path: '/api/groups/batch',
        body,
        schema: epGrp02ResponseSchema,
        requestOptions,
      });
    },
    epGrp03(id: number, requestOptions?: RequestOptions): Promise<EpGrp03Response> {
      return request({
        method: 'GET',
        path: `/api/groups/${id}`,
        schema: epGrp03ResponseSchema,
        requestOptions,
      });
    },
    epGrp04(
      id: number,
      body: EpGrp04Request,
      requestOptions?: RequestOptions,
    ): Promise<EpGrp04Response> {
      return request({
        method: 'PATCH',
        path: `/api/groups/${id}`,
        body,
        schema: epGrp04ResponseSchema,
        requestOptions,
      });
    },
    epGrp05(
      id: number,
      body: EpGrp05Request,
      requestOptions?: RequestOptions,
    ): Promise<EpGrp05Response> {
      return request({
        method: 'POST',
        path: `/api/groups/${id}/members`,
        body,
        schema: epGrp05ResponseSchema,
        requestOptions,
      });
    },
    epGrp06(id: number, studentId: number, requestOptions?: RequestOptions): Promise<void> {
      return request({
        method: 'DELETE',
        path: `/api/groups/${id}/members/${studentId}`,
        allowNoContent: true,
        requestOptions,
      });
    },
    epGrp08(
      id: number,
      body: EpGrp08Request,
      requestOptions?: RequestOptions,
    ): Promise<EpGrp08Response> {
      return request({
        method: 'POST',
        path: `/api/groups/${id}/send-invites`,
        body,
        schema: epGrp08ResponseSchema,
        requestOptions,
      });
    },
    epGrp09(
      id: number,
      body: EpGrp09Request,
      requestOptions?: RequestOptions,
    ): Promise<EpGrp09Response> {
      return request({
        method: 'POST',
        path: `/api/groups/${id}/members/mark-added`,
        body,
        schema: epGrp09ResponseSchema,
        requestOptions,
      });
    },
    epGrp10(
      id: number,
      body: EpGrp10Request,
      requestOptions?: RequestOptions,
    ): Promise<EpGrp10Response> {
      return request({
        method: 'POST',
        path: `/api/groups/${id}/wa-add`,
        body,
        schema: epGrp10ResponseSchema,
        requestOptions,
      });
    },
    epGrp11(id: number, requestOptions?: RequestOptions): Promise<EpGrp11Response> {
      return request({
        method: 'POST',
        path: `/api/groups/${id}/check-members`,
        schema: epGrp11ResponseSchema,
        requestOptions,
      });
    },
    // "Place waiting students" (BR-GRP-15, D-129). The answer depends on `dry_run`: `true` gives the list
    // to confirm, `false` gives what was done.
    epGrp12<D extends boolean>(
      id: number,
      body: { dry_run: D },
      requestOptions?: RequestOptions,
    ): Promise<D extends true ? EpGrp12DryRunResponse : EpGrp12RunResponse> {
      return request<EpGrp12DryRunResponse | EpGrp12RunResponse>({
        method: 'POST',
        path: `/api/groups/${id}/place-waiting`,
        body,
        schema: body.dry_run ? epGrp12DryRunResponseSchema : epGrp12RunResponseSchema,
        requestOptions,
      }) as Promise<D extends true ? EpGrp12DryRunResponse : EpGrp12RunResponse>;
    },
    // "Bring in {n} not joined" (BR-GRP-16, D-129). Same shape rule as `epGrp12`.
    epGrp13<D extends boolean>(
      id: number,
      body: { dry_run: D },
      requestOptions?: RequestOptions,
    ): Promise<D extends true ? EpGrp13DryRunResponse : EpGrp13RunResponse> {
      return request<EpGrp13DryRunResponse | EpGrp13RunResponse>({
        method: 'POST',
        path: `/api/groups/${id}/bring-in`,
        body,
        schema: body.dry_run ? epGrp13DryRunResponseSchema : epGrp13RunResponseSchema,
        requestOptions,
      }) as Promise<D extends true ? EpGrp13DryRunResponse : EpGrp13RunResponse>;
    },

    // Road Safety Class (docs/05 §12)
    epSaf01(query?: EpSaf01Query, requestOptions?: RequestOptions): Promise<EpSaf01Response> {
      return request({
        method: 'GET',
        path: '/api/safety-classes',
        query,
        schema: epSaf01ResponseSchema,
        requestOptions,
      });
    },
    epSaf02(body: EpSaf02Request, requestOptions?: RequestOptions): Promise<EpSaf02Response> {
      return request({
        method: 'POST',
        path: '/api/safety-classes',
        body,
        schema: epSaf02ResponseSchema,
        requestOptions,
      });
    },
    epSaf03(id: number, requestOptions?: RequestOptions): Promise<EpSaf03Response> {
      return request({
        method: 'GET',
        path: `/api/safety-classes/${id}`,
        schema: epSaf03ResponseSchema,
        requestOptions,
      });
    },
    epSaf04(
      id: number,
      body: EpSaf04Request,
      requestOptions?: RequestOptions,
    ): Promise<EpSaf04Response> {
      return request({
        method: 'PATCH',
        path: `/api/safety-classes/${id}`,
        body,
        schema: epSaf04ResponseSchema,
        requestOptions,
      });
    },
    epSaf05(
      id: number,
      body: EpSaf05Request,
      requestOptions?: RequestOptions,
    ): Promise<EpSaf05Response> {
      return request({
        method: 'POST',
        path: `/api/safety-classes/${id}/cancel`,
        body,
        schema: epSaf05ResponseSchema,
        requestOptions,
      });
    },
    epSaf06(
      id: number,
      body: EpSaf06Request,
      requestOptions?: RequestOptions,
    ): Promise<EpSaf06Response> {
      return request({
        method: 'POST',
        path: `/api/safety-classes/${id}/invitees`,
        body,
        schema: epSaf06ResponseSchema,
        requestOptions,
      });
    },
    epSaf07(id: number, studentId: number, requestOptions?: RequestOptions): Promise<void> {
      return request({
        method: 'DELETE',
        path: `/api/safety-classes/${id}/invitees/${studentId}`,
        allowNoContent: true,
        requestOptions,
      });
    },
    epSaf08(
      id: number,
      body: EpSaf08Request,
      requestOptions?: RequestOptions,
    ): Promise<EpSaf08Response> {
      return request({
        method: 'PUT',
        path: `/api/safety-classes/${id}/attendance`,
        body,
        schema: epSaf08ResponseSchema,
        requestOptions,
      });
    },
    epSaf09(
      id: number,
      body: EpSaf09Request,
      requestOptions?: RequestOptions,
    ): Promise<EpSaf09Response> {
      return request({
        method: 'POST',
        path: `/api/safety-classes/${id}/copy`,
        body,
        schema: epSaf09ResponseSchema,
        requestOptions,
      });
    },
    epSaf10(query?: EpSaf10Query, requestOptions?: RequestOptions): Promise<EpSaf10Response> {
      return request({
        method: 'GET',
        path: '/api/safety-classes/candidates',
        query,
        schema: epSaf10ResponseSchema,
        requestOptions,
      });
    },

    // Staff records (docs/05 §14; salary endpoints come in Stage F12)
    epStf01(query?: StaffQuery, requestOptions?: RequestOptions): Promise<StaffListResponse> {
      return request({
        method: 'GET',
        path: '/api/staff',
        query,
        schema: staffListResponseSchema,
        requestOptions,
      });
    },
    epStf02(body: CreateStaffRequest, requestOptions?: RequestOptions): Promise<Staff> {
      return request({
        method: 'POST',
        path: '/api/staff',
        body,
        schema: staffSchema,
        requestOptions,
      });
    },
    epStf03(id: number, requestOptions?: RequestOptions): Promise<StaffDetailResponse> {
      return request({
        method: 'GET',
        path: `/api/staff/${id}`,
        schema: staffDetailResponseSchema,
        requestOptions,
      });
    },
    epStf04(
      id: number,
      body: UpdateStaffRequest,
      requestOptions?: RequestOptions,
    ): Promise<Staff> {
      return request({
        method: 'PATCH',
        path: `/api/staff/${id}`,
        body,
        schema: staffSchema,
        requestOptions,
      });
    },

    // WhatsApp (docs/05 §16)
    epWa01(requestOptions?: RequestOptions): Promise<EpWa01Response> {
      return request({
        method: 'GET',
        path: '/api/wa/status',
        schema: epWa01ResponseSchema,
        requestOptions,
      });
    },
    epWa02(requestOptions?: RequestOptions): Promise<EpWa02Response> {
      return request({
        method: 'GET',
        path: '/api/wa/templates',
        schema: epWa02ResponseSchema,
        requestOptions,
      });
    },
    epWa03(
      kind: WaTemplateKind,
      body: EpWa03Request,
      requestOptions?: RequestOptions,
    ): Promise<WaTemplate> {
      return request({
        method: 'PUT',
        path: `/api/wa/templates/${kind}`,
        body,
        schema: waTemplateSchema,
        requestOptions,
      });
    },
    epWa04(
      kind: WaTemplateKind,
      body: EpWa04Request,
      requestOptions?: RequestOptions,
    ): Promise<EpWa04Response> {
      return request({
        method: 'POST',
        path: `/api/wa/templates/${kind}/preview`,
        body,
        schema: epWa04ResponseSchema,
        requestOptions,
      });
    },
    epWa06(query?: EpWa06Query, requestOptions?: RequestOptions): Promise<EpWa06Response> {
      return request({
        method: 'GET',
        path: '/api/wa/outbox',
        query,
        schema: epWa06ResponseSchema,
        requestOptions,
      });
    },
    epWa07(id: number, requestOptions?: RequestOptions): Promise<OutboxItem> {
      return request({
        method: 'POST',
        path: `/api/wa/outbox/${id}/retry`,
        schema: outboxItemSchema,
        requestOptions,
      });
    },
    epWa08(id: number, requestOptions?: RequestOptions): Promise<OutboxItem> {
      return request({
        method: 'POST',
        path: `/api/wa/outbox/${id}/cancel`,
        schema: outboxItemSchema,
        requestOptions,
      });
    },
    epWa09(id: number, requestOptions?: RequestOptions): Promise<OutboxItem> {
      return request({
        method: 'POST',
        path: `/api/wa/outbox/${id}/mark-sent`,
        schema: outboxItemSchema,
        requestOptions,
      });
    },
    epWa10(body: EpWa10Request, requestOptions?: RequestOptions): Promise<EpWa10Response> {
      return request({
        method: 'POST',
        path: '/api/wa/announce',
        body,
        schema: epWa10ResponseSchema,
        requestOptions,
      });
    },
    epWa11(body: EpWa11Request, requestOptions?: RequestOptions): Promise<EpWa11Response> {
      return request({
        method: 'POST',
        path: '/api/wa/send-template',
        body,
        schema: epWa11ResponseSchema,
        requestOptions,
      });
    },
    epWa12(query: EpWa12Query, requestOptions?: RequestOptions): Promise<Estimate> {
      return request({
        method: 'GET',
        path: '/api/wa/estimate',
        query,
        schema: estimateSchema,
        requestOptions,
      });
    },
    epWa13(body: EpWa13Request, requestOptions?: RequestOptions): Promise<LinkState> {
      return request({
        method: 'POST',
        path: '/api/wa/link',
        body,
        schema: linkStateSchema,
        requestOptions,
      });
    },
    epWa14(requestOptions?: RequestOptions): Promise<LinkState> {
      return request({
        method: 'GET',
        path: '/api/wa/link',
        schema: linkStateSchema,
        requestOptions,
      });
    },

    // D-148: branch staff pause or resume, and disconnect, the branch's own number.
    epWa15(body: EpWa15Request, requestOptions?: RequestOptions): Promise<EpWa01Response> {
      return request({
        method: 'POST',
        path: '/api/wa/pause',
        body,
        schema: epWa01ResponseSchema,
        requestOptions,
      });
    },
    epWa16(requestOptions?: RequestOptions): Promise<EpWa01Response> {
      return request({
        method: 'POST',
        path: '/api/wa/logout',
        schema: epWa01ResponseSchema,
        requestOptions,
      });
    },

    // Money (docs/05 §13)
    epTxn01(query?: EpTxn01Query, requestOptions?: RequestOptions): Promise<EpTxn01Response> {
      return request({
        method: 'GET',
        path: '/api/transactions',
        query,
        schema: epTxn01ResponseSchema,
        requestOptions,
      });
    },
    epTxn02(body: EpTxn02Request, requestOptions?: RequestOptions): Promise<EpTxn02Response> {
      return request({
        method: 'POST',
        path: '/api/transactions',
        body,
        schema: epTxn02ResponseSchema,
        requestOptions,
      });
    },
    epTxn03(
      id: number,
      body: EpTxn03Request,
      requestOptions?: RequestOptions,
    ): Promise<EpTxn03Response> {
      return request({
        method: 'PATCH',
        path: `/api/transactions/${id}`,
        body,
        schema: epTxn03ResponseSchema,
        requestOptions,
      });
    },
    epTxn04(
      id: number,
      body: EpTxn04Request,
      requestOptions?: RequestOptions,
    ): Promise<EpTxn04Response> {
      return request({
        method: 'POST',
        path: `/api/transactions/${id}/void`,
        body,
        schema: epTxn04ResponseSchema,
        requestOptions,
      });
    },
    epTxn05(query?: EpTxn05Query, requestOptions?: RequestOptions): Promise<EpTxn05Response> {
      return request({
        method: 'GET',
        path: '/api/expense-categories',
        query,
        schema: epTxn05ResponseSchema,
        requestOptions,
      });
    },
    epTxn06(body: EpTxn06Request, requestOptions?: RequestOptions): Promise<Category> {
      return request({
        method: 'POST',
        path: '/api/expense-categories',
        body,
        schema: categorySchema,
        requestOptions,
      });
    },
    epTxn07(id: number, body: EpTxn07Request, requestOptions?: RequestOptions): Promise<Category> {
      return request({
        method: 'PATCH',
        path: `/api/expense-categories/${id}`,
        body,
        schema: categorySchema,
        requestOptions,
      });
    },
    epTxn08(requestOptions?: RequestOptions): Promise<EpTxn08Response> {
      return request({
        method: 'GET',
        path: '/api/vehicles',
        schema: epTxn08ResponseSchema,
        requestOptions,
      });
    },

    // Vehicle log (docs/05 §13.1, D-110)
    epVeh01(requestOptions?: RequestOptions): Promise<EpVeh01Response> {
      return request({
        method: 'GET',
        path: '/api/vehicle-log/vehicles',
        schema: epVeh01ResponseSchema,
        requestOptions,
      });
    },
    epVeh02(query?: EpVeh02Query, requestOptions?: RequestOptions): Promise<EpVeh02Response> {
      return request({
        method: 'GET',
        path: '/api/vehicle-log',
        query,
        schema: epVeh02ResponseSchema,
        requestOptions,
      });
    },
    epVeh03(body: EpVeh03Request, requestOptions?: RequestOptions): Promise<EpVeh03Response> {
      return request({
        method: 'POST',
        path: '/api/vehicle-log',
        body,
        schema: epVeh03ResponseSchema,
        requestOptions,
      });
    },
    epVeh04(
      id: number,
      body: EpVeh04Request,
      requestOptions?: RequestOptions,
    ): Promise<EpVeh04Response> {
      return request({
        method: 'POST',
        path: `/api/vehicle-log/${id}/void`,
        body,
        schema: epVeh04ResponseSchema,
        requestOptions,
      });
    },

    // Paperwork jobs (docs/05 §13.2, D-108)
    epJob01(query?: EpJob01Query, requestOptions?: RequestOptions): Promise<EpJob01Response> {
      return request({
        method: 'GET',
        path: '/api/jobs',
        query,
        schema: epJob01ResponseSchema,
        requestOptions,
      });
    },
    epJob02(body: EpJob02Request, requestOptions?: RequestOptions): Promise<JobDetailResponse> {
      return request({
        method: 'POST',
        path: '/api/jobs',
        body,
        schema: jobDetailResponseSchema,
        requestOptions,
      });
    },
    epJob03(id: number, requestOptions?: RequestOptions): Promise<JobDetailResponse> {
      return request({
        method: 'GET',
        path: `/api/jobs/${id}`,
        schema: jobDetailResponseSchema,
        requestOptions,
      });
    },
    epJob04(
      id: number,
      body: EpJob04Request,
      requestOptions?: RequestOptions,
    ): Promise<EpJob04Response> {
      return request({
        method: 'PATCH',
        path: `/api/jobs/${id}`,
        body,
        schema: epJob04ResponseSchema,
        requestOptions,
      });
    },
    epJob05(
      id: number,
      body: EpJob05Request,
      requestOptions?: RequestOptions,
    ): Promise<JobPaymentResponse> {
      return request({
        method: 'POST',
        path: `/api/jobs/${id}/payments`,
        body,
        schema: jobPaymentResponseSchema,
        requestOptions,
      });
    },
    epJob06(
      id: number,
      txnId: number,
      body: EpJob06Request,
      requestOptions?: RequestOptions,
    ): Promise<JobPaymentResponse> {
      return request({
        method: 'POST',
        path: `/api/jobs/${id}/payments/${txnId}/void`,
        body,
        schema: jobPaymentResponseSchema,
        requestOptions,
      });
    },

    epDash03(requestOptions?: RequestOptions): Promise<EpDash03Response> {
      return request({
        method: 'GET',
        path: '/api/alerts',
        schema: epDash03ResponseSchema,
        requestOptions,
      });
    },
    // Salary (docs/05 §14)
    epStf05(
      id: number,
      query?: EpStf05Query,
      requestOptions?: RequestOptions,
    ): Promise<EpStf05Response> {
      return request({
        method: 'GET',
        path: `/api/staff/${id}/salary`,
        query,
        schema: epStf05ResponseSchema,
        requestOptions,
      });
    },
    epStf06(
      id: number,
      month: string,
      body: EpStf06Request,
      requestOptions?: RequestOptions,
    ): Promise<SalaryMonth> {
      return request({
        method: 'PUT',
        path: `/api/staff/${id}/salary/${month}`,
        body,
        schema: salaryMonthSchema,
        requestOptions,
      });
    },
    epStf07(
      id: number,
      body: EpStf07Request,
      requestOptions?: RequestOptions,
    ): Promise<EpStf07Response> {
      return request({
        method: 'POST',
        path: `/api/staff/${id}/salary-payments`,
        body,
        schema: epStf07ResponseSchema,
        requestOptions,
      });
    },
    epStf08(query?: EpStf08Query, requestOptions?: RequestOptions): Promise<EpStf08Response> {
      return request({
        method: 'GET',
        path: '/api/salary',
        query,
        schema: epStf08ResponseSchema,
        requestOptions,
      });
    },
    // Reports (docs/05 §15)
    epRep01(
      kind: ReportKind,
      query?: EpRep01Query,
      requestOptions?: RequestOptions,
    ): Promise<EpRep01Response> {
      return request({
        method: 'GET',
        path: `/api/reports/${kind}`,
        query,
        schema: epRep01ResponseSchema,
        requestOptions,
      });
    },
    // Branch audit (docs/05 §17)
    epAud01(query?: EpAud01Query, requestOptions?: RequestOptions): Promise<EpAud01Response> {
      return request({
        method: 'GET',
        path: '/api/audit',
        query,
        schema: epAud01ResponseSchema,
        requestOptions,
      });
    },
    // Files (docs/05 §17)
    epFile01(
      file: Blob,
      purpose: FilePurpose,
      fileName: string,
      requestOptions?: RequestOptions,
    ): Promise<FileUploadResponse> {
      const formData = new FormData();
      formData.append('file', file, fileName);
      formData.append('purpose', purpose);
      return request({
        method: 'POST',
        path: '/api/files',
        formData,
        schema: fileUploadResponseSchema,
        requestOptions,
      });
    },
    epFile02(key: string, requestOptions?: RequestOptions): Promise<Blob> {
      return request({
        method: 'GET',
        path: `/api/files/${key}`,
        asBlob: true,
        requestOptions,
      });
    },
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
