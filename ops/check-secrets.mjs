import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/**
 * Matches 32-byte base64 strings produced by `openssl rand -base64 32` (43 chars + '='),
 * PEM private keys, Cloudflare tokens, and non-placeholder GATEWAY_SECRET assignments (docs/12 §9).
 */
const BASE64_32_BYTE_RE = /(?<![A-Za-z0-9+/])[A-Za-z0-9+/]{43}=(?![A-Za-z0-9+/=])/;
const PRIVATE_KEY_RE = /-----BEGIN (?:RSA |EC |OPENSSH |PGP )?PRIVATE KEY-----/;
const CLOUDFLARE_TOKEN_RE = /(?<![A-Za-z0-9_-])cfat_[A-Za-z0-9_-]{20,}(?![A-Za-z0-9_-])/;
const GATEWAY_SECRET_ASSIGN_RE = /GATEWAY_SECRET\s*[:=]\s*['"]?([A-Za-z0-9+/=_-]{16,})['"]?/i;

const ALLOWED_GATEWAY_PLACEHOLDERS = new Set(['local-dev-secret']);

export function findSecretViolations(content, filePath = '') {
  const normalized = String(filePath).replaceAll('\\', '/').replace(/^\.\//, '');
  const violations = [];
  const lines = content.split(/\r?\n/);

  lines.forEach((line, idx) => {
    const lineNo = idx + 1;

    if (BASE64_32_BYTE_RE.test(line)) {
      violations.push({
        line: lineNo,
        kind: 'gateway_secret_base64',
        message: 'Possible 32-byte base64 secret (GATEWAY_SECRET format)',
      });
    }

    if (PRIVATE_KEY_RE.test(line)) {
      violations.push({
        line: lineNo,
        kind: 'private_key',
        message: 'Private key header detected',
      });
    }

    if (CLOUDFLARE_TOKEN_RE.test(line)) {
      violations.push({
        line: lineNo,
        kind: 'cloudflare_token',
        message: 'Possible Cloudflare API token detected',
      });
    }

    if (!/(?:^|\/)docs\//.test(normalized)) {
      const m = GATEWAY_SECRET_ASSIGN_RE.exec(line);
      if (m && !ALLOWED_GATEWAY_PLACEHOLDERS.has(m[1])) {
        violations.push({
          line: lineNo,
          kind: 'gateway_secret_assignment',
          message: 'Hardcoded GATEWAY_SECRET value detected',
        });
      }
    }
  });

  return violations;
}

function listStagedFiles() {
  const out = execFileSync('git', ['diff', '--cached', '--name-only', '--diff-filter=ACM'], {
    encoding: 'utf8',
  });
  return out
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function readStagedFile(filePath) {
  // Node's default limit is 1 MB; the icon files are larger.
  return execFileSync('git', ['show', `:${filePath}`], { maxBuffer: 64 * 1024 * 1024 });
}

function main() {
  const args = process.argv.slice(2);
  const staged = args.includes('--staged');
  const targets = staged
    ? listStagedFiles()
    : args.filter((a) => !a.startsWith('-'));

  const findings = [];
  for (const filePath of targets) {
    const buf = staged ? readStagedFile(filePath) : fs.readFileSync(filePath);
    if (buf.includes(0)) {
      continue;
    }
    const text = buf.toString('utf8');
    for (const v of findSecretViolations(text, filePath)) {
      findings.push({ filePath, ...v });
    }
  }

  if (findings.length > 0) {
    console.error('Secret check failed (docs/12 §9). Commit refused:');
    for (const f of findings) {
      console.error(`  ${f.filePath}:${f.line} [${f.kind}] ${f.message}`);
    }
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main();
}
