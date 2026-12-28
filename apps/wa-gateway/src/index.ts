import fs from 'node:fs';
import path from 'node:path';
import { BaileysWaProvider, type BaileysProviderOptions } from './baileys-provider';
import { FakeWaProvider } from './fake-provider';
import { GatewayJournal } from './journal';
import { createLogger, type LogLevel } from './logger';
import type { WaProvider } from './provider';
import { GatewayPuller } from './puller';
import { SessionManager } from './sessions';

const SAVED_SESSION_FILE_RE = /^sender-([1-9]\d*)\.sqlite$/;

/**
 * Merges configured sender IDs with every saved `sender-<N>.sqlite` session in `dataDir`
 * so restarting the gateway restores all linked branches even when `SENDER_IDS` is left at `1` (`06` §4.3, T-GW-13).
 */
export function discoverSavedSenderIds(dataDir: string, configuredIds: number[]): number[] {
  const ids = new Set<number>(configuredIds.length > 0 ? configuredIds : [1]);
  if (fs.existsSync(dataDir)) {
    for (const entry of fs.readdirSync(dataDir)) {
      const match = SAVED_SESSION_FILE_RE.exec(entry);
      if (!match) continue;
      const senderId = Number(match[1]);
      if (Number.isInteger(senderId) && senderId > 0) {
        ids.add(senderId);
      }
    }
  }
  return Array.from(ids).sort((a, b) => a - b);
}

export interface StartGatewayOptions {
  baileysOptions?: Omit<BaileysProviderOptions, 'dataDir' | 'logger'>;
}

export function startGatewayFromEnv(
  env: NodeJS.ProcessEnv = process.env,
  options: StartGatewayOptions = {},
): {
  puller: GatewayPuller;
  journal: GatewayJournal;
  provider: WaProvider;
  sessions: SessionManager;
  stop: () => void;
} {
  const apiBaseUrl = env.API_BASE_URL ?? 'http://127.0.0.1:8787/api';
  const gatewaySecret = env.GATEWAY_SECRET ?? '';
  if (!gatewaySecret) {
    throw new Error('GATEWAY_SECRET is required to start @pulikkal/wa-gateway');
  }

  const providerKind = env.WA_PROVIDER ?? 'baileys';
  if (providerKind !== 'fake' && providerKind !== 'baileys') {
    throw new Error(
      `Unsupported WA_PROVIDER="${providerKind}". Expected "baileys" or "fake".`,
    );
  }

  const dataDir = env.DATA_DIR ?? path.resolve(process.cwd(), '.data');
  const logLevel = (env.LOG_LEVEL as LogLevel | undefined) ?? 'info';
  const maxJobs = env.MAX_JOBS ? Number(env.MAX_JOBS) : 5;
  const senderIds = (env.SENDER_IDS ?? '1')
    .split(',')
    .map((x) => Number(x.trim()))
    .filter((n) => Number.isInteger(n) && n > 0);
  const trackedIds = discoverSavedSenderIds(dataDir, senderIds);
  const crashAfterSend = env.CRASH_AFTER_SEND === '1';

  const logger = createLogger(logLevel);
  const journal = new GatewayJournal(path.join(dataDir, 'journal.sqlite'));

  let provider: WaProvider;
  let closeProvider: () => void = () => {};
  if (providerKind === 'fake') {
    provider = new FakeWaProvider({
      autoConnectDelayMs: env.FAKE_AUTO_CONNECT_MS ? Number(env.FAKE_AUTO_CONNECT_MS) : 1200,
      initialConnectedSenders:
        env.FAKE_INITIAL_CONNECTED === '0'
          ? []
          : trackedIds.map((id) => ({ senderId: id, phone: '919847000000' })),
    });
  } else {
    const baileysProvider = new BaileysWaProvider({
      dataDir,
      logger,
      ...options.baileysOptions,
    });
    baileysProvider.restoreSavedSessions(trackedIds);
    provider = baileysProvider;
    closeProvider = () => baileysProvider.close();
  }

  const sessions = new SessionManager(provider, logger, trackedIds);
  const puller = new GatewayPuller(
    {
      apiBaseUrl,
      gatewaySecret,
      maxJobs,
      crashAfterSend,
    },
    { provider, journal, sessions, logger },
  );

  logger.info('gateway.start', {
    provider: providerKind,
    max_jobs: maxJobs,
    senders: sessions.listTrackedIds(),
  });

  const stop = () => {
    puller.stop();
    closeProvider();
    journal.close();
  };

  return { puller, journal, provider, sessions, stop };
}

const isEntrypoint =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  (process.argv[1]?.endsWith('index.ts') || process.argv[1]?.endsWith('index.js'));

if (isEntrypoint) {
  const { puller, stop } = startGatewayFromEnv();
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
  void puller.startLoop();
}
