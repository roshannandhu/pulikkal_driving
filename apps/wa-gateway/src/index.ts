import fs from 'node:fs';
import path from 'node:path';
import type http from 'node:http';
import { useSqliteAuthState } from 'baileys';
import { BaileysWaProvider, type AuthStateHandle, type BaileysProviderOptions } from './baileys-provider';
import { FakeWaProvider } from './fake-provider';
import { GatewayJournal } from './journal';
import { createLogger, type LogLevel } from './logger';
import type { WaProvider } from './provider';
import { GatewayPuller } from './puller';
import { startHealthServer } from './health';
import { RemoteState, parseStateKey, senderIdFromDbPath } from './remote-state';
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

const SHUTDOWN_WAIT_MS = 20_000;

function withTimeout(work: Promise<unknown>, ms: number): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    timer.unref?.();
    void work.catch(() => undefined).then(() => {
      clearTimeout(timer);
      resolve();
    });
  });
}

/**
 * The process as it runs in production: the optional health port (`PORT`), the optional
 * login-key mirror (`STATE_STORE=api`, D-128), then `startGatewayFromEnv` and the pull loop.
 * `stop()` lets the job in hand finish and uploads the last key changes before it returns.
 */
export async function startGateway(
  env: NodeJS.ProcessEnv = process.env,
  options: StartGatewayOptions & { fetchImpl?: typeof fetch } = {},
): Promise<ReturnType<typeof startGatewayFromEnv> & { health: http.Server | null; shutdown: () => Promise<void> }> {
  const stateStore = env.STATE_STORE ?? 'disk';
  if (stateStore !== 'disk' && stateStore !== 'api') {
    throw new Error(`Unsupported STATE_STORE="${stateStore}". Expected "disk" or "api".`);
  }
  const useRemote = stateStore === 'api' && (env.WA_PROVIDER ?? 'baileys') === 'baileys';
  // Checked before anything starts: a wrong key must stop the process, not unlink the numbers.
  const stateKey = useRemote ? parseStateKey(env.GATEWAY_STATE_KEY) : null;
  if (!env.GATEWAY_SECRET) {
    throw new Error('GATEWAY_SECRET is required to start @pulikkal/wa-gateway');
  }

  const logger = createLogger((env.LOG_LEVEL as LogLevel | undefined) ?? 'info');
  const health = env.PORT ? startHealthServer(Number(env.PORT), logger) : null;

  let stopped = false;
  let remote: RemoteState | null = null;
  let baileysOptions = options.baileysOptions;
  if (stateKey) {
    const dataDir = env.DATA_DIR ?? path.resolve(process.cwd(), '.data');
    const openBase: (dbPath: string) => Promise<AuthStateHandle> =
      options.baileysOptions?.openAuthState ??
      ((dbPath) => useSqliteAuthState({ dbPath, driver: 'node:sqlite' }));
    const state = new RemoteState({
      apiBaseUrl: env.API_BASE_URL ?? 'http://127.0.0.1:8787/api',
      gatewaySecret: env.GATEWAY_SECRET,
      stateKey,
      logger,
      fetchImpl: options.fetchImpl,
    });
    remote = state;
    await state.hydrateWithRetry(dataDir, openBase, () => stopped);
    baileysOptions = {
      ...options.baileysOptions,
      openAuthState: async (dbPath) => state.wrap(senderIdFromDbPath(dbPath), await openBase(dbPath)),
      onAuthRemoved: (senderId) => {
        options.baileysOptions?.onAuthRemoved?.(senderId);
        state.clearSender(senderId);
      },
    };
  }

  const gw = startGatewayFromEnv(env, { baileysOptions });
  void gw.puller.startLoop();

  const shutdown = async () => {
    if (stopped) return;
    stopped = true;
    gw.puller.stop();
    await withTimeout(gw.puller.whenIdle(), SHUTDOWN_WAIT_MS);
    if (remote) await withTimeout(remote.flush(), 8_000);
    gw.stop();
    health?.close();
  };

  return { ...gw, health, shutdown };
}

const isEntrypoint =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  (process.argv[1]?.endsWith('index.ts') || process.argv[1]?.endsWith('index.js'));

if (isEntrypoint) {
  const gateway = await startGateway();
  const onSignal = () => {
    void gateway.shutdown().then(() => process.exit(0));
  };
  process.on('SIGINT', onSignal);
  process.on('SIGTERM', onSignal);
}
