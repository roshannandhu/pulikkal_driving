/**
 * Pure bridge protocol validation, file safety helpers, and D-122 double-Back exit state machine (D-127).
 * Zero React Native / Expo imports so Vitest runs every rule directly in Node.
 */

export const EXIT_WINDOW_MS = 2000;
export const EXIT_TOAST = 'Press Back again to exit';

/** Max base64 payload (~15 MB decoded) so malformed bridge messages cannot exhaust phone memory. */
export const MAX_FILE_BASE64_LENGTH = 20 * 1024 * 1024;
export const MAX_RAW_BRIDGE_MESSAGE_LENGTH = MAX_FILE_BASE64_LENGTH + 32_768;
export const MAX_PRINT_HTML_LENGTH = 5 * 1024 * 1024;

/** Allowlist of MIME types the driving school app exports or views (PDF, Excel, CSV, vCard, bill images). */
export const ALLOWED_SHARE_MIME_TYPES = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/csv',
  'text/vcard',
  'text/x-vcard',
  'image/jpeg',
  'image/png',
  'image/webp',
]);

export type ExitDecision = 'confirm_exit' | 'exit';

export function decideExitPress(
  now: number,
  lastPressAt: number | null,
  windowMs = EXIT_WINDOW_MS,
): ExitDecision {
  if (lastPressAt === null) return 'confirm_exit';
  const gap = now - lastPressAt;
  return gap >= 0 && gap <= windowMs ? 'exit' : 'confirm_exit';
}

/**
 * Keeps only safe filename characters `[A-Za-z0-9._-]`, collapses path traversal sequences,
 * and ensures a non-empty basename for writing into Android cache storage.
 */
export function sanitizeFileName(raw: unknown, fallback = 'pulikkal-file.bin'): string {
  if (typeof raw !== 'string') return fallback;
  const base = raw.split(/[\\/]/).pop()?.trim() ?? '';
  const cleaned = base
    .replace(/[^A-Za-z0-9._-]/g, '-')
    .replace(/\.{2,}/g, '.')
    .replace(/^\.+/, '')
    .slice(0, 120);
  return cleaned.length > 0 ? cleaned : fallback;
}

export function normalizeAllowedMimeType(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const base = raw.split(';')[0]?.trim().toLowerCase() ?? '';
  return ALLOWED_SHARE_MIME_TYPES.has(base) ? base : null;
}

const BASE64_RE = /^[A-Za-z0-9+/]*={0,2}$/;

export function compactBase64Payload(raw: unknown): string | null {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > MAX_FILE_BASE64_LENGTH) {
    return null;
  }
  const compact = raw.replace(/\s+/g, '');
  if (compact.length === 0 || compact.length % 4 !== 0 || compact.length > MAX_FILE_BASE64_LENGTH) {
    return null;
  }
  return BASE64_RE.test(compact) ? compact : null;
}

export function isSafeBase64Payload(raw: unknown): raw is string {
  return compactBase64Payload(raw) !== null;
}

export type BridgeInboundMessage =
  | { id: string; type: 'get_bootstrap' }
  | { id: string; type: 'set_token'; payload: { token: string } }
  | { id: string; type: 'clear_token' }
  | { id: string; type: 'google_sign_in' }
  | { id: string; type: 'push_status' }
  | { id: string; type: 'push_request_token' }
  | { id: string; type: 'push_save_state'; payload: { choice: 'on' | 'off'; token?: string | null } }
  | { id: string; type: 'push_get_stored_token' }
  | { id: string; type: 'push_clear_stored_token' }
  | { id: string; type: 'open_notification_settings' }
  | { id: string; type: 'update_info' }
  | { id: string; type: 'update_check' }
  | { id: string; type: 'update_restart' }
  | {
      id: string;
      type: 'share_file';
      payload: {
        fileName: string;
        mimeType: string;
        base64: string;
        title?: string;
      };
    }
  | { id: string; type: 'print_pdf'; payload: { fileName: string; base64: string } }
  | { id: string; type: 'print_html'; payload: { html: string } }
  | { type: 'back_result'; payload: { result: 'handled' | 'confirm_exit' } }
  | { type: 'web_ready' }
  | {
      type: 'session_state';
      payload: {
        status: 'signed_in' | 'signed_out';
        role: string | null;
        branchSlug: string | null;
        branchSlugs: string[];
        selectedBranchSlug: string | null;
      };
    };

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function asId(v: unknown): string | null {
  return typeof v === 'string' && v.length > 0 && v.length <= 80 ? v : null;
}

const REQUEST_ID_FALLBACK_RE = /"id"\s*:\s*"([A-Za-z0-9._:-]{1,80})"/;

/**
 * Extracts the RPC request `id` from a rejected message so the native shell can reply with an
 * error instead of silently dropping it and leaving zero-timeout callers pending forever.
 */
export function extractBridgeRequestId(raw: unknown): string | null {
  if (typeof raw !== 'string' || raw.length === 0) return null;
  if (raw.length <= MAX_RAW_BRIDGE_MESSAGE_LENGTH) {
    try {
      const parsed = JSON.parse(raw) as unknown;
      return isRecord(parsed) ? asId(parsed.id) : null;
    } catch {
      return null;
    }
  }
  // Oversized message: never run JSON.parse; inspect only the small head/tail window for `"id"`.
  const head = raw.slice(0, 512);
  const tail = raw.slice(-512);
  const match = REQUEST_ID_FALLBACK_RE.exec(head) ?? REQUEST_ID_FALLBACK_RE.exec(tail);
  return match ? asId(match[1]) : null;
}

/**
 * Parses and strictly validates an inbound JSON string posted from the WebView.
 * Returns null for oversized payloads, malformed JSON, unknown types, or invalid payloads.
 */
export function parseBridgeMessage(raw: string): BridgeInboundMessage | null {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > MAX_RAW_BRIDGE_MESSAGE_LENGTH) {
    return null;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord(parsed) || typeof parsed.type !== 'string') return null;

  const type = parsed.type;
  const payload = isRecord(parsed.payload) ? parsed.payload : undefined;

  // D-130: the website's first screen is drawn. No id, no payload; the shell takes its start-up cover away.
  if (type === 'web_ready') return { type: 'web_ready' };

  if (type === 'back_result') {
    const result = payload?.result;
    if (result === 'handled' || result === 'confirm_exit') {
      return { type: 'back_result', payload: { result } };
    }
    return null;
  }

  if (type === 'session_state') {
    if (!payload) return null;
    const status = payload.status;
    if (status !== 'signed_in' && status !== 'signed_out') return null;
    const role = typeof payload.role === 'string' ? payload.role : null;
    const branchSlug = typeof payload.branchSlug === 'string' ? payload.branchSlug : null;
    const selectedBranchSlug =
      typeof payload.selectedBranchSlug === 'string' ? payload.selectedBranchSlug : branchSlug;
    const branchSlugs = Array.isArray(payload.branchSlugs)
      ? payload.branchSlugs.filter((s): s is string => typeof s === 'string')
      : [];
    return {
      type: 'session_state',
      payload: { status, role, branchSlug, branchSlugs, selectedBranchSlug },
    };
  }

  const id = asId(parsed.id);
  if (!id) return null;

  switch (type) {
    case 'get_bootstrap':
    case 'clear_token':
    case 'google_sign_in':
    case 'push_status':
    case 'push_request_token':
    case 'push_get_stored_token':
    case 'push_clear_stored_token':
    case 'open_notification_settings':
    case 'update_info':
    case 'update_check':
    case 'update_restart':
      return { id, type };

    case 'set_token': {
      const token = payload?.token;
      if (typeof token !== 'string' || token.length < 1 || token.length > 4096) return null;
      return { id, type: 'set_token', payload: { token } };
    }

    case 'push_save_state': {
      const choice = payload?.choice;
      if (choice !== 'on' && choice !== 'off') return null;
      const token =
        typeof payload?.token === 'string'
          ? payload.token
          : payload?.token === null
            ? null
            : undefined;
      return { id, type: 'push_save_state', payload: { choice, token } };
    }

    case 'share_file': {
      if (!payload) return null;
      const base64 = compactBase64Payload(payload.base64);
      const mimeType = normalizeAllowedMimeType(payload.mimeType);
      if (!base64 || !mimeType) return null;
      const fileName = sanitizeFileName(payload.fileName);
      const title = typeof payload.title === 'string' ? payload.title.slice(0, 120) : undefined;
      return {
        id,
        type: 'share_file',
        payload: { fileName, mimeType, base64, title },
      };
    }

    case 'print_pdf': {
      if (!payload) return null;
      const base64 = compactBase64Payload(payload.base64);
      if (!base64) return null;
      const fileName = sanitizeFileName(payload.fileName, 'receipt.pdf');
      return { id, type: 'print_pdf', payload: { fileName, base64 } };
    }

    case 'print_html': {
      const html = payload?.html;
      if (
        typeof html !== 'string' ||
        html.length === 0 ||
        html.length > MAX_PRINT_HTML_LENGTH ||
        /<script\b/i.test(html)
      ) {
        return null;
      }
      return { id, type: 'print_html', payload: { html } };
    }

    default:
      return null;
  }
}
