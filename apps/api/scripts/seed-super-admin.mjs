import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

function parseArgs(argv) {
  const opts = {
    email: '',
    name: '',
    local: false,
    remote: false,
    env: '',
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--') continue;
    if (arg === '--email' && i + 1 < argv.length) {
      opts.email = argv[++i];
    } else if (arg === '--name' && i + 1 < argv.length) {
      opts.name = argv[++i];
    } else if (arg === '--env' && i + 1 < argv.length) {
      opts.env = argv[++i];
    } else if (arg === '--local') {
      opts.local = true;
    } else if (arg === '--remote') {
      opts.remote = true;
    }
  }
  return opts;
}

function sqlStr(value) {
  return `'${String(value).replaceAll("'", "''")}'`;
}

const opts = parseArgs(process.argv.slice(2));
const email = opts.email.trim().toLowerCase();
const name = opts.name.trim();

if (!/^[^\s@]+@[^\s@]+$/.test(email)) {
  console.error('Usage: seed-super-admin --email <email> --name "<Name>" [--local | --remote] [--env staging]');
  process.exit(1);
}
if (name.length < 2 || name.length > 80) {
  console.error('Name must be 2 to 80 characters.');
  process.exit(1);
}
if (opts.local && opts.remote) {
  console.error('Pass either --local or --remote, not both.');
  process.exit(1);
}

const dbName = opts.env === 'staging' ? 'pulikkal-central-staging' : 'pulikkal-central';
const modeFlag = opts.local ? '--local' : '--remote';
const sql = `INSERT INTO users (email, name, role, branch_id, staff_id, active, created_at)
VALUES (${sqlStr(email)}, ${sqlStr(name)}, 'super_admin', NULL, NULL, 1, strftime('%Y-%m-%dT%H:%M:%SZ', 'now'));
`;

const tmpFile = path.join(os.tmpdir(), `pulikkal-seed-sa-${Date.now()}.sql`);
fs.writeFileSync(tmpFile, sql, 'utf8');

try {
  const args = ['wrangler', 'd1', 'execute', dbName, modeFlag];
  if (opts.env) {
    args.push('--env', opts.env);
  }
  args.push('--file', tmpFile);
  if (opts.local) {
    // Allow running non-interactively in local dev and scripts.
    args.push('--yes');
  }
  const cmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  execFileSync(cmd, args, { stdio: 'inherit', shell: process.platform === 'win32' });
} finally {
  if (fs.existsSync(tmpFile)) {
    fs.unlinkSync(tmpFile);
  }
}
