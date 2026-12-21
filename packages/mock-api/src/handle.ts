import { cleanIndianPhone, errorMessage, errorStatus, isRoleAllowed } from '@pulikkal/shared';
import type { ZodError } from 'zod';
import { controls } from './controls';
import { ROUTES } from './routes/index';
import {
  MockHttpError,
  type MockAnswer,
  type MockRequest,
  type RouteEntry,
  assertNoMoneyFieldsForInstructor,
  isBlobLike,
} from './routes/types';
import { findUserByEmail, getStore } from './store';

function getHeader(headers: Record<string, string>, name: string): string | undefined {
  const target = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === target) return v;
  }
  return undefined;
}

export function matchPath(pattern: string, path: string): Record<string, string> | null {
  const patternParts = pattern.split('/').filter(Boolean);
  const pathParts = path.split('/').filter(Boolean);

  const lastPattern = patternParts[patternParts.length - 1];
  if (lastPattern?.startsWith('*')) {
    const prefixLen = patternParts.length - 1;
    if (pathParts.length < prefixLen) return null;
    const params: Record<string, string> = {};
    for (let i = 0; i < prefixLen; i++) {
      const p = patternParts[i];
      let actual: string;
      try {
        actual = decodeURIComponent(pathParts[i]);
      } catch {
        return null;
      }
      if (p.startsWith(':')) {
        params[p.slice(1)] = actual;
      } else if (p !== actual) {
        return null;
      }
    }
    const restParts: string[] = [];
    for (let i = prefixLen; i < pathParts.length; i++) {
      try {
        restParts.push(decodeURIComponent(pathParts[i]));
      } catch {
        return null;
      }
    }
    params[lastPattern.slice(1)] = restParts.join('/');
    return params;
  }

  if (patternParts.length !== pathParts.length) return null;

  const params: Record<string, string> = {};
  for (let i = 0; i < patternParts.length; i++) {
    const p = patternParts[i];
    let actual: string;
    try {
      actual = decodeURIComponent(pathParts[i]);
    } catch {
      return null;
    }
    if (p.startsWith(':')) {
      params[p.slice(1)] = actual;
    } else if (p !== actual) {
      return null;
    }
  }
  return params;
}

function errorAnswer(
  status: number,
  code: string,
  message: string,
  extra?: {
    fields?: Record<string, string>;
    confirm?: { code: string; message: string; data?: Record<string, unknown> }[];
  },
): MockAnswer {
  return {
    status,
    headers: { 'Content-Type': 'application/json' },
    body: {
      error: {
        code,
        message,
        ...(extra?.fields ? { fields: extra.fields } : {}),
        ...(extra?.confirm ? { confirm: extra.confirm } : {}),
      },
    },
  };
}

function zodFields(error: ZodError): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join('.') || '_';
    if (!fields[key]) fields[key] = issue.message;
  }
  return fields;
}

async function waitForSpeed(): Promise<void> {
  const speed = controls.get().speed;
  if (speed === 'instant') return;
  const ms = speed === 'slow' ? 2000 : 150 + Math.floor(Math.random() * 250);
  await new Promise((resolve) => setTimeout(resolve, ms));
}

function extractConfirmedCodes(body: unknown): string[] | undefined {
  if (body && typeof body === 'object' && 'confirm' in body) {
    const val = (body as Record<string, unknown>).confirm;
    if (Array.isArray(val) && val.every((x) => typeof x === 'string')) {
      return val;
    }
  }
  return undefined;
}

/** D-088, BR-STU-04: the active students of the branch named by X-Branch whose number is in the request. */
function duplicatePhoneStudents(request: MockRequest): { code: string; name: string; category: string }[] {
  const whatsapp = (request.body as { whatsapp?: unknown } | null | undefined)?.whatsapp;
  const branch = getStore().branches.get(getHeader(request.headers, 'x-branch') ?? '');
  if (!branch || typeof whatsapp !== 'string') return [];
  const phone = cleanIndianPhone(whatsapp);
  return branch.students
    .filter((s) => s.status === 'active' && s.whatsapp === phone)
    .map((s) => ({ code: s.code, name: s.name, category: s.category }));
}

/**
 * Pure request handler executing the exact seven steps of docs/17 §2.2.
 * No fetch, no DOM, no storage.
 */
export async function handleWithRoutes(
  request: MockRequest,
  routes: readonly RouteEntry[],
): Promise<MockAnswer> {
  const method = request.method.toUpperCase();
  const isMutation = method !== 'GET' && method !== 'HEAD';

  // Step 1: Controls
  if (controls.get().offline) {
    throw new TypeError('Failed to fetch');
  }
  await waitForSpeed();

  const failRule = controls.consumeFailNext(
    isMutation ? 'save' : 'load',
    extractConfirmedCodes(request.body),
  );
  if (failRule) {
    if (failRule.code === 'CONFIRM_REQUIRED' && failRule.soft && failRule.soft.length > 0) {
      return errorAnswer(
        errorStatus('CONFIRM_REQUIRED'),
        'CONFIRM_REQUIRED',
        errorMessage('CONFIRM_REQUIRED'),
        {
          confirm: failRule.soft.map((code) => ({
            code,
            message: `Please confirm ${code} before continuing.`,
            data: code === 'DUPLICATE_PHONE' ? { students: duplicatePhoneStudents(request) } : {},
          })),
        },
      );
    }
    return errorAnswer(
      errorStatus(failRule.code),
      failRule.code,
      errorMessage(failRule.code),
    );
  }

  // Step 2: Route
  let matchedRoute: RouteEntry | null = null;
  let matchedParams: Record<string, string> = {};
  for (const route of routes) {
    if (route.method !== method) continue;
    const params = matchPath(route.path, request.path);
    if (params) {
      matchedRoute = route;
      matchedParams = params;
      break;
    }
  }
  if (!matchedRoute) {
    return errorAnswer(errorStatus('NOT_FOUND'), 'NOT_FOUND', errorMessage('NOT_FOUND'));
  }

  const store = getStore();

  // Step 3: Session
  let user = null;
  if (!matchedRoute.public) {
    const authHeader = getHeader(request.headers, 'authorization');
    let email: string | null = null;
    if (authHeader !== undefined) {
      if (!authHeader.startsWith('Bearer mock.')) {
        return errorAnswer(
          errorStatus('UNAUTHENTICATED'),
          'UNAUTHENTICATED',
          errorMessage('UNAUTHENTICATED'),
        );
      }
      email = authHeader.slice('Bearer mock.'.length).trim();
    } else if (store.rememberedUserEmail) {
      email = store.rememberedUserEmail;
    }

    if (!email) {
      return errorAnswer(
        errorStatus('UNAUTHENTICATED'),
        'UNAUTHENTICATED',
        errorMessage('UNAUTHENTICATED'),
      );
    }
    const found = findUserByEmail(email);
    if (!found || !found.active) {
      return errorAnswer(
        errorStatus('UNAUTHENTICATED'),
        'UNAUTHENTICATED',
        errorMessage('UNAUTHENTICATED'),
      );
    }
    user = found;
  }

  // Step 4: Role (fail closed if a non-public route omits `ep`)
  if (!matchedRoute.public) {
    if (!matchedRoute.ep || !user || !isRoleAllowed(matchedRoute.ep, user.role)) {
      return errorAnswer(errorStatus('FORBIDDEN'), 'FORBIDDEN', errorMessage('FORBIDDEN'));
    }
  }

  // Step 5: Branch (header X-Branch ONLY — never body or query)
  let branch = null;
  if (matchedRoute.branchScoped && user) {
    const requestedSlug = getHeader(request.headers, 'x-branch')?.trim() || null;
    if (user.role === 'super_admin') {
      if (!requestedSlug) {
        return errorAnswer(
          errorStatus('BRANCH_REQUIRED'),
          'BRANCH_REQUIRED',
          errorMessage('BRANCH_REQUIRED'),
        );
      }
      const centralBranch = store.central.branches.find((b) => b.slug === requestedSlug && b.active);
      const branchStore = store.branches.get(requestedSlug);
      if (!centralBranch || !branchStore) {
        return errorAnswer(
          errorStatus('BRANCH_REQUIRED'),
          'BRANCH_REQUIRED',
          errorMessage('BRANCH_REQUIRED'),
        );
      }
      branch = branchStore;
    } else {
      if (requestedSlug && requestedSlug !== user.branch_slug) {
        return errorAnswer(
          errorStatus('BRANCH_FORBIDDEN'),
          'BRANCH_FORBIDDEN',
          errorMessage('BRANCH_FORBIDDEN'),
        );
      }
      const ownSlug = user.branch_slug ?? '';
      const centralBranch = store.central.branches.find((b) => b.slug === ownSlug && b.active);
      branch = centralBranch ? (store.branches.get(ownSlug) ?? null) : null;
      if (!branch) {
        return errorAnswer(
          errorStatus('BRANCH_FORBIDDEN'),
          'BRANCH_FORBIDDEN',
          errorMessage('BRANCH_FORBIDDEN'),
        );
      }
    }
  }

  // Step 6: Request validation
  let parsedQuery: unknown = request.query;
  if (matchedRoute.query) {
    const result = matchedRoute.query.safeParse(request.query);
    if (!result.success) {
      return errorAnswer(errorStatus('VALIDATION'), 'VALIDATION', errorMessage('VALIDATION'), {
        fields: zodFields(result.error),
      });
    }
    parsedQuery = result.data;
  }

  let parsedBody: unknown = request.body;
  if (matchedRoute.request) {
    const result = matchedRoute.request.safeParse(request.body);
    if (!result.success) {
      return errorAnswer(errorStatus('VALIDATION'), 'VALIDATION', errorMessage('VALIDATION'), {
        fields: zodFields(result.error),
      });
    }
    parsedBody = result.data;
  }

  // Step 7: Run
  let output: unknown;
  try {
    output = await matchedRoute.run({
      params: matchedParams,
      query: parsedQuery,
      body: parsedBody,
      user,
      branch,
      store,
      now: store.clock(),
      client: getHeader(request.headers, 'x-client') ?? null,
    });
  } catch (err) {
    if (err instanceof MockHttpError) {
      return errorAnswer(err.status, err.code, err.message, {
        fields: err.fields,
        confirm: err.confirm,
      });
    }
    return errorAnswer(errorStatus('INTERNAL'), 'INTERNAL', errorMessage('INTERNAL'));
  }

  if (matchedRoute.status === 204) {
    return { status: 204 };
  }

  if (matchedRoute.branchScoped) {
    try {
      assertNoMoneyFieldsForInstructor(user?.role, output, matchedRoute.ep);
    } catch {
      return errorAnswer(errorStatus('INTERNAL'), 'INTERNAL', errorMessage('INTERNAL'));
    }
  }

  if (matchedRoute.response && !isBlobLike(output)) {
    matchedRoute.response.parse(output);
  }

  if (isBlobLike(output)) {
    return {
      status: matchedRoute.status ?? 200,
      headers: { 'Content-Type': output.type || 'application/octet-stream' },
      body: output,
    };
  }

  return {
    status: matchedRoute.status ?? 200,
    headers: { 'Content-Type': 'application/json' },
    body: output,
  };
}

export async function handle(request: MockRequest): Promise<MockAnswer> {
  return handleWithRoutes(request, ROUTES);
}
