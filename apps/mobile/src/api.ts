import { createApiClient } from '@pulikkal/shared';

export const IS_MOCK_MODE = process.env.EXPO_PUBLIC_API_MODE === 'mock';

let mockInstalled = false;

function ensureStructuredClone(): void {
  if (typeof globalThis.structuredClone !== 'function') {
    globalThis.structuredClone = <T>(value: T): T =>
      value === undefined ? value : (JSON.parse(JSON.stringify(value)) as T);
  }
}

export async function ensureMockInstalled(): Promise<void> {
  if (!IS_MOCK_MODE || mockInstalled) return;
  mockInstalled = true;
  ensureStructuredClone();
  const { installMockApi } = await import('@pulikkal/mock-api');
  installMockApi();
}

async function mockAwareFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  if (IS_MOCK_MODE) {
    await ensureMockInstalled();
  }
  return globalThis.fetch(input, init);
}

export const api = createApiClient({
  client: 'android',
  baseUrl: process.env.EXPO_PUBLIC_API_BASE_URL ?? '',
  getToken: () => null,
  getBranch: () => null,
  validateResponses: __DEV__ || IS_MOCK_MODE,
  fetch: mockAwareFetch,
});
