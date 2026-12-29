import fs from 'node:fs';
import path from 'node:path';

// Shared by ops/render/deploy.mjs and ops/render/uptimerobot.mjs (D-128, docs/15 section 7A).

export const RENDER_API = 'https://api.render.com/v1';

/** Reads the operator keys from the gitignored root `.env`; real environment variables win. */
export function loadRootDotEnv() {
  const envPath = path.resolve('.env');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    if (!process.env[key]) process.env[key] = trimmed.slice(eq + 1).trim();
  }
}

export function requireEnv(name) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is missing. Put it in the root .env file (gitignored).`);
  return value;
}

export function serviceName(targetEnv) {
  return targetEnv === 'production' ? 'pulikkal-wa-gateway' : `pulikkal-wa-gateway-${targetEnv}`;
}

export async function render(method, pathName, body) {
  const res = await fetch(`${RENDER_API}${pathName}`, {
    method,
    headers: {
      Authorization: `Bearer ${requireEnv('RENDER_API_KEY')}`,
      Accept: 'application/json',
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Render ${method} ${pathName} answered ${res.status}: ${text.slice(0, 500)}`);
  return text ? JSON.parse(text) : null;
}

export async function findService(name) {
  const list = await render('GET', `/services?name=${encodeURIComponent(name)}&limit=20`);
  return list.map((entry) => entry.service).find((service) => service.name === name) ?? null;
}

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
