import { buildApiErrorFromPayload } from './client';
import { testSessionResponseSchema } from './schemas/auth';
import type { TestSessionRequest, TestSessionResponse } from './types';

export interface TestSessionClientOptions {
  baseUrl?: string;
  client: 'web' | 'android';
  fetch?: typeof globalThis.fetch;
  validateResponses?: boolean;
}

/**
 * Local/mock-only test sign-in helper (docs/05 §4, docs/17 §2.6).
 * Kept in its own subpath export ("@pulikkal/shared/test-session") so production
 * bundles never contain the "/api/test/session" literal (T-MOCK-03).
 */
export async function requestTestSession(
  options: TestSessionClientOptions,
  body: TestSessionRequest,
): Promise<TestSessionResponse> {
  const baseUrl = (options.baseUrl ?? '').replace(/\/$/, '');
  const fetchFn =
    options.fetch ?? ((input: RequestInfo | URL, init?: RequestInit) => globalThis.fetch(input, init));
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Client': options.client,
  };
  if (options.client === 'web') {
    headers['X-Requested-With'] = 'pulikkal';
  }

  const res = await fetchFn(`${baseUrl}/api/test/session`, {
    method: 'POST',
    headers,
    credentials: options.client === 'web' ? 'include' : undefined,
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    let payload: unknown = null;
    try {
      payload = await res.json();
    } catch {
      payload = null;
    }
    throw buildApiErrorFromPayload(res.status, payload);
  }

  const data: unknown = await res.json();
  if (options.validateResponses ?? false) {
    return testSessionResponseSchema.parse(data);
  }
  return data as TestSessionResponse;
}
