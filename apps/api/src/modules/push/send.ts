import { uid } from '../../lib/ids';
import { findActiveTokensByUserIds } from './receivers';
import type { PushChannel, PushTextSpec } from './text';

export const EXPO_PUSH_SEND_URL = 'https://exp.host/--/api/v2/push/send';
const MAX_EXPO_BATCH_SIZE = 100;
const EXPO_TIMEOUT_MS = 10_000;

export interface PushDataPayload {
  path: string;
  channel: PushChannel;
  branch?: string;
}

export interface ExpoPushMessage {
  to: string;
  title: string;
  body: string;
  data: PushDataPayload;
  channelId: PushChannel;
  sound: 'default';
}

export interface QueuedUserPush {
  userId: number;
  spec: PushTextSpec;
  count: number;
  branchSlug?: string;
}

export function buildPushData(
  spec: PushTextSpec,
  branchSlug?: string,
): PushDataPayload {
  return branchSlug !== undefined
    ? { path: spec.path, branch: branchSlug, channel: spec.channel }
    : { path: spec.path, channel: spec.channel };
}

export async function expandQueuedPushesToTokens(
  centralD1: D1Database,
  queued: QueuedUserPush[],
): Promise<ExpoPushMessage[]> {
  if (queued.length === 0) return [];
  const tokensByUser = await findActiveTokensByUserIds(
    centralD1,
    queued.map((item) => item.userId),
  );
  const messages: ExpoPushMessage[] = [];
  for (const item of queued) {
    const tokens = tokensByUser.get(item.userId);
    if (!tokens || tokens.length === 0) continue;
    const data = buildPushData(item.spec, item.branchSlug);
    const body = item.spec.body(item.count);
    for (const token of tokens) {
      messages.push({
        to: token,
        title: item.spec.title,
        body,
        data,
        channelId: data.channel,
        sound: 'default',
      });
    }
  }
  return messages;
}

export type PushLogFn = (event: string, fields: Record<string, unknown>) => void;

function defaultPushLog(event: string, fields: Record<string, unknown>): void {
  console.error(JSON.stringify({ event, ...fields }));
}

export async function sendExpoPushMessages(options: {
  centralD1: D1Database;
  messages: ExpoPushMessage[];
  branchSlug?: string;
  at: string;
  pushFetch?: typeof fetch;
  logError?: PushLogFn;
}): Promise<void> {
  const { centralD1, messages, branchSlug, at } = options;
  if (messages.length === 0) return;

  const pushFetch = options.pushFetch ?? fetch;
  const logError = options.logError ?? defaultPushLog;
  const scope = branchSlug ?? 'central';
  const deadTokens = new Set<string>();

  for (let i = 0; i < messages.length; i += MAX_EXPO_BATCH_SIZE) {
    const batch = messages.slice(i, i + MAX_EXPO_BATCH_SIZE);
    const requestId = uid();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), EXPO_TIMEOUT_MS);

    try {
      const res = await pushFetch(EXPO_PUSH_SEND_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(batch),
        signal: controller.signal,
      });

      if (!res.ok) {
        logError('push.send_http_error', {
          branch: scope,
          request_id: requestId,
          status: res.status,
        });
        continue;
      }

      const body = (await res.json()) as {
        data?: Array<{
          status?: string;
          details?: { error?: string };
        }>;
      };
      const tickets = Array.isArray(body?.data) ? body.data : [];
      for (let idx = 0; idx < tickets.length && idx < batch.length; idx++) {
        const ticket = tickets[idx];
        const msg = batch[idx];
        if (!ticket || !msg) continue;
        if (ticket.status === 'error') {
          if (ticket.details?.error === 'DeviceNotRegistered') {
            deadTokens.add(msg.to);
          } else {
            logError('push.ticket_error', {
              branch: scope,
              request_id: requestId,
              code: ticket.details?.error ?? 'unknown',
            });
          }
        }
      }
    } catch (err) {
      logError('push.send_failed', {
        branch: scope,
        request_id: requestId,
        error: err instanceof Error ? err.message : String(err),
      });
    } finally {
      clearTimeout(timer);
    }
  }

  if (deadTokens.size > 0) {
    try {
      await centralD1
        .prepare(
          `UPDATE push_tokens
              SET disabled_at = ?1
            WHERE disabled_at IS NULL
              AND token IN (SELECT value FROM json_each(?2))`,
        )
        .bind(at, JSON.stringify(Array.from(deadTokens)))
        .run();
    } catch (err) {
      logError('push.disable_token_failed', {
        branch: scope,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }
}
