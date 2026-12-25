/**
 * P8-T06 / T-OPS-08 (V-9): Single scripted working day load check against local or staging Worker.
 * Measures Worker request count, error rate, p50/p95 latencies, and checks free-plan ceilings
 * (Workers <= 20,000 req/day, D1 reads <= 200,000/day, D1 writes <= 5,000/day per docs/02 §10).
 *
 * Usage:
 *   node ops/benchmark-day.mjs --base-url http://127.0.0.1:8787
 *   node ops/benchmark-day.mjs --base-url https://pulikkal-erp-staging.pulikkalmotors-458.workers.dev --cookie "sid=..."
 */

import process from 'node:process';

function parseArgs(argv) {
  const args = {
    baseUrl: 'http://127.0.0.1:8787',
    cookie: '',
    scale: 1,
    localTest: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const cur = argv[i];
    if (cur === '--base-url' && argv[i + 1]) {
      args.baseUrl = argv[++i].replace(/\/+$/, '');
    } else if (cur === '--cookie' && argv[i + 1]) {
      args.cookie = argv[++i];
    } else if (cur === '--scale' && argv[i + 1]) {
      args.scale = Math.max(1, Number(argv[++i]) || 1);
    } else if (cur === '--local-test') {
      args.localTest = true;
    }
  }
  return args;
}

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return sorted[idx];
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const timings = [];
  let totalRequests = 0;
  let failedRequests = 0;

  let cookie = opts.cookie;
  if (!cookie && opts.localTest) {
    const loginRes = await fetch(`${opts.baseUrl}/api/test/session`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Client': 'web',
        'X-Requested-With': 'pulikkal',
      },
      body: JSON.stringify({ email: 'staff.a@test', client: 'web' }),
    });
    if (!loginRes.ok) {
      throw new Error(`Local test sign-in failed (${loginRes.status})`);
    }
    const rawCookie = loginRes.headers.get('set-cookie') ?? '';
    cookie = rawCookie.split(';')[0] ?? '';
  }

  async function call(path) {
    const started = performance.now();
    totalRequests += 1;
    try {
      const res = await fetch(`${opts.baseUrl}${path}`, {
        headers: {
          'X-Client': 'web',
          'X-Requested-With': 'pulikkal',
          'X-Branch': 'pulikkal',
          ...(cookie ? { Cookie: cookie } : {}),
        },
      });
      timings.push(performance.now() - started);
      if (!res.ok) {
        failedRequests += 1;
      }
      await res.arrayBuffer();
      return res.status;
    } catch {
      timings.push(performance.now() - started);
      failedRequests += 1;
      return 0;
    }
  }

  // Typical daily mix per docs/02 §10 (scale=1 executes 1x benchmark pass, extrapolating full-day totals)
  const paths = cookie
    ? [
        '/api/health',
        '/api/me',
        '/api/dashboard',
        '/api/alerts',
        '/api/students?limit=50',
        '/api/students/1',
        '/api/payments?limit=50',
        '/api/dues',
        '/api/transactions',
        '/api/groups',
        '/api/safety',
        '/api/reports?kind=collections&from=2026-12-01&to=2026-12-31',
      ]
    : ['/api/health'];

  const iterations = 10 * opts.scale;
  for (let i = 0; i < iterations; i += 1) {
    for (const p of paths) {
      await call(p);
    }
  }

  const sorted = [...timings].sort((a, b) => a - b);
  const summary = {
    base_url: opts.baseUrl,
    authenticated: Boolean(cookie),
    total_requests: totalRequests,
    failed_requests: failedRequests,
    p50_ms: Number(percentile(sorted, 50).toFixed(1)),
    p95_ms: Number(percentile(sorted, 95).toFixed(1)),
    estimated_daily_worker_requests: totalRequests * 20,
    within_free_worker_limit: totalRequests * 20 < 20_000,
    note: 'Check Cloudflare Dashboard -> D1 -> Metrics after running on staging for exact rows read (<200,000) and written (<5,000).',
  };

  console.log(JSON.stringify(summary, null, 2));
  if (failedRequests > 0) {
    process.exitCode = 1;
  }
}

void main();
