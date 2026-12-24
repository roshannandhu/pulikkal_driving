import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

function loadApiDotEnv() {
  const envPath = path.resolve('apps/api/.env');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const value = trimmed.slice(eqIdx + 1).trim();
    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

function parseArgs(argv) {
  let targetEnv = 'staging';
  let skipTests = false;
  let dryRun = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--env' && i + 1 < argv.length) {
      targetEnv = argv[++i];
    } else if (arg === '--skip-tests') {
      skipTests = true;
    } else if (arg === '--dry-run') {
      dryRun = true;
    }
  }

  if (targetEnv !== 'staging' && targetEnv !== 'production') {
    throw new Error(`Unsupported target environment "${targetEnv}". Use --env staging or --env production.`);
  }

  return { targetEnv, skipTests, dryRun };
}

function run(cmd, args, cwd = process.cwd(), extraEnv = {}) {
  const execCmd = process.platform === 'win32' ? 'cmd.exe' : cmd;
  const execArgs =
    process.platform === 'win32'
      ? ['/d', '/c', cmd === 'node' ? 'node' : `${cmd}.cmd`, ...args]
      : args;
  execFileSync(execCmd, execArgs, {
    cwd,
    stdio: 'inherit',
    shell: false,
    env: { ...process.env, CI: 'true', ...extraEnv },
  });
}

function stripJsoncComments(source) {
  let out = '';
  let inString = false;
  let escaped = false;
  let inLineComment = false;
  let inBlockComment = false;

  for (let i = 0; i < source.length; i += 1) {
    const ch = source[i];
    const next = source[i + 1];

    if (inLineComment) {
      if (ch === '\n') {
        inLineComment = false;
        out += ch;
      }
      continue;
    }
    if (inBlockComment) {
      if (ch === '*' && next === '/') {
        inBlockComment = false;
        i += 1;
      }
      continue;
    }
    if (inString) {
      out += ch;
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
      out += ch;
      continue;
    }
    if (ch === '/' && next === '/') {
      inLineComment = true;
      i += 1;
      continue;
    }
    if (ch === '/' && next === '*') {
      inBlockComment = true;
      i += 1;
      continue;
    }
    out += ch;
  }
  return out;
}

function readGoogleClientIdFromWrangler(isStaging) {
  const raw = fs.readFileSync(path.resolve('apps/api/wrangler.jsonc'), 'utf8');
  const parsed = JSON.parse(stripJsoncComments(raw));
  const vars = isStaging ? parsed.env?.staging?.vars : parsed.vars;
  return String(vars?.GOOGLE_WEB_CLIENT_ID ?? '').trim();
}

loadApiDotEnv();
const { targetEnv, skipTests, dryRun } = parseArgs(process.argv.slice(2));
const isStaging = targetEnv === 'staging';

if (!process.env.VITE_GOOGLE_CLIENT_ID) {
  const clientId = readGoogleClientIdFromWrangler(isStaging);
  if (clientId && !clientId.includes('<GOOGLE_WEB_CLIENT_ID>')) {
    process.env.VITE_GOOGLE_CLIENT_ID = clientId;
  }
}

if (!dryRun) {
  const wranglerRaw = fs.readFileSync(path.resolve('apps/api/wrangler.jsonc'), 'utf8');
  if (wranglerRaw.includes('https://<staging address>') || wranglerRaw.includes('<GOOGLE_WEB_CLIENT_ID>')) {
    throw new Error(
      'Refusing remote deploy while apps/api/wrangler.jsonc still contains placeholder APP_ORIGIN or GOOGLE_WEB_CLIENT_ID.',
    );
  }
}
const wranglerEnvArgs = isStaging ? ['--env', 'staging'] : [];
const dbs = isStaging
  ? ['pulikkal-central-staging', 'pulikkal-branch-pulikkal-staging', 'pulikkal-branch-branch2-staging']
  : ['pulikkal-central', 'pulikkal-branch-pulikkal', 'pulikkal-branch-branch2'];

if (!skipTests) {
  console.log('1. Running workspace tests...');
  run('pnpm', ['test']);
}

if (!dryRun) {
  console.log(`2. Applying D1 migrations (${targetEnv}, central then branches)...`);
  const apiDir = path.resolve('apps/api');
  for (const db of dbs) {
    run('npx', ['wrangler', 'd1', 'migrations', 'apply', db, ...wranglerEnvArgs, '--remote'], apiDir);
  }
}

console.log('3. Building web app...');
if (!process.env.VITE_GOOGLE_CLIENT_ID) {
  console.warn('Warning: VITE_GOOGLE_CLIENT_ID is not set in environment; Google button will not initialize.');
}
run('pnpm', ['--filter', 'web', 'build']);
run('node', ['ops/check-web-build.mjs']);

console.log(`4. Deploying Worker and static assets (${targetEnv}${dryRun ? ', dry-run' : ''})...`);
const deployArgs = ['wrangler', 'deploy', ...wranglerEnvArgs];
if (dryRun) {
  deployArgs.push('--dry-run');
}
run('npx', deployArgs, path.resolve('apps/api'));
