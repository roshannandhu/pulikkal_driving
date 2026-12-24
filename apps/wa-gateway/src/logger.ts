export type LogLevel = 'debug' | 'info' | 'warn' | 'error' | 'silent';

const LEVEL_RANK: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
  silent: 99,
};

/**
 * Masks any phone number so only the last 4 digits appear in logs (docs/06 §4.3, T-GW-08).
 */
export function maskPhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, '');
  if (digits.length <= 4) return `***${digits}`;
  return `***${digits.slice(-4)}`;
}

const FORBIDDEN_LOG_KEYS = new Set(['body', 'text', 'message', 'message_body', 'secret']);

function sanitizeMeta(meta?: Record<string, unknown>): Record<string, unknown> {
  if (!meta) return {};
  const clean: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(meta)) {
    if (FORBIDDEN_LOG_KEYS.has(key.toLowerCase())) continue;
    if ((key === 'phone' || key === 'target') && typeof val === 'string') {
      clean[key] = val.includes('@g.us') ? val : maskPhone(val);
      continue;
    }
    clean[key] = val;
  }
  return clean;
}

export interface GatewayLogger {
  debug(event: string, meta?: Record<string, unknown>): void;
  info(event: string, meta?: Record<string, unknown>): void;
  warn(event: string, meta?: Record<string, unknown>): void;
  error(event: string, meta?: Record<string, unknown>): void;
}

export function createLogger(
  level: LogLevel = 'info',
  sink: (line: string) => void = (line) => console.log(line),
): GatewayLogger {
  const minRank = LEVEL_RANK[level] ?? LEVEL_RANK.info;

  const emit = (lvl: Exclude<LogLevel, 'silent'>, event: string, meta?: Record<string, unknown>) => {
    if (LEVEL_RANK[lvl] < minRank) return;
    const record = {
      at: new Date().toISOString(),
      level: lvl,
      event,
      ...sanitizeMeta(meta),
    };
    sink(JSON.stringify(record));
  };

  return {
    debug: (event, meta) => emit('debug', event, meta),
    info: (event, meta) => emit('info', event, meta),
    warn: (event, meta) => emit('warn', event, meta),
    error: (event, meta) => emit('error', event, meta),
  };
}
