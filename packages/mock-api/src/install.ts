import { controls } from './controls';
import { handle } from './handle';
import { isBlobLike, isFormDataLike } from './routes/types';
import { setRememberSync, setRememberedUserEmail } from './store';

export interface InstallMockApiOptions {
  remember?: {
    get(): string | null;
    set(email: string | null): void;
  };
}

let installedOriginalFetch: typeof globalThis.fetch | null = null;

function headersToRecord(input?: HeadersInit): Record<string, string> {
  const result: Record<string, string> = {};
  if (!input) return result;
  const h = new Headers(input);
  h.forEach((value, key) => {
    result[key] = value;
  });
  return result;
}

/**
 * Replaces globalThis.fetch so every request whose path starts with /api/ is
 * answered by handle(), while all other requests pass through to the real fetch.
 * Returns an uninstall function.
 */
export function installMockApi(options?: InstallMockApiOptions): () => void {
  if (options?.remember) {
    const initial = options.remember.get();
    setRememberedUserEmail(initial);
    setRememberSync((email) => options.remember?.set(email));
  } else {
    setRememberSync(null);
  }

  if (typeof window !== 'undefined') {
    (window as unknown as { __mock?: typeof controls }).__mock = controls;
  }

  const originalFetch = installedOriginalFetch ?? globalThis.fetch.bind(globalThis);
  installedOriginalFetch = originalFetch;

  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const rawUrl =
      typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const base =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : 'http://localhost';
    const parsedUrl = new URL(rawUrl, base);

    if (!parsedUrl.pathname.startsWith('/api/')) {
      return originalFetch(input, init);
    }

    const method = (
      init?.method ?? (typeof input === 'object' && 'method' in input ? input.method : 'GET')
    ).toUpperCase();

    const headers = headersToRecord(
      init?.headers ?? (typeof input === 'object' && 'headers' in input ? input.headers : undefined),
    );

    const query: Record<string, string> = {};
    parsedUrl.searchParams.forEach((value, key) => {
      query[key] = value;
    });

    let body: unknown = undefined;
    if (isFormDataLike(init?.body)) {
      body = init.body;
    } else {
      let rawBody: string | undefined;
      if (typeof init?.body === 'string') {
        rawBody = init.body;
      } else if (init?.body === undefined && input instanceof Request && method !== 'GET' && method !== 'HEAD') {
        const contentType = input.headers.get('content-type') ?? '';
        if (contentType.includes('multipart/form-data')) {
          body = await input.clone().formData();
        } else {
          rawBody = await input.clone().text();
        }
      }

      if (rawBody !== undefined && rawBody.length > 0) {
        try {
          body = JSON.parse(rawBody);
        } catch {
          body = rawBody;
        }
      }
    }

    const answer = await handle({
      method,
      path: parsedUrl.pathname,
      query,
      headers,
      body,
    });

    if (answer.status === 204) {
      return new Response(null, { status: 204, headers: answer.headers });
    }

    if (isBlobLike(answer.body)) {
      return new Response(answer.body, {
        status: answer.status,
        headers: answer.headers,
      });
    }

    return new Response(JSON.stringify(answer.body), {
      status: answer.status,
      headers: {
        'Content-Type': 'application/json',
        ...answer.headers,
      },
    });
  };

  return () => {
    if (installedOriginalFetch) {
      globalThis.fetch = installedOriginalFetch;
      installedOriginalFetch = null;
    }
    setRememberSync(null);
  };
}
