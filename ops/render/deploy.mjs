import { execFileSync, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { findService, loadRootDotEnv, render, serviceName, sleep } from './common.mjs';

/**
 * WhatsApp gateway on a free Render web service (D-128, docs/15 section 7A).
 *
 *   node ops/render/deploy.mjs                      create the staging service, or deploy it again
 *   node ops/render/deploy.mjs --rotate-secret      new GATEWAY_SECRET in the Worker and on Render
 *   node ops/render/deploy.mjs --restart            restart the service
 *   node ops/render/deploy.mjs --status | --logs    read only
 *   --env production --api-base-url https://<APP_DOMAIN>/api     the production service
 *   --branch <name>                                 the Git branch Render builds (default: current)
 *
 * The first run makes two secrets and stores them nowhere on this PC:
 *   GATEWAY_SECRET     -> the Worker (wrangler secret put) and the Render environment
 *   GATEWAY_STATE_KEY  -> the Render environment only. If it is lost, the numbers are linked again.
 */

const REPO = 'https://github.com/roshannandhu/pulikkal_driving';
const STAGING_API = 'https://pulikkal-erp-staging.pulikkalmotors-458.workers.dev/api';
const PNPM = 'pnpm@12';
const BUILD_COMMAND = [
  `npm install -g ${PNPM}`,
  'pnpm install --frozen-lockfile --prod=false --filter . --filter @pulikkal/wa-gateway...',
  'pnpm --filter @pulikkal/wa-gateway build',
].join(' && ');
const START_COMMAND = 'node apps/wa-gateway/dist/index.js';
const FAILED = new Set(['build_failed', 'update_failed', 'canceled', 'pre_deploy_failed', 'deactivated']);

function parseArgs(argv) {
  const args = { env: 'staging', branch: null, apiBaseUrl: null, mode: 'deploy', rotate: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--env') args.env = argv[++i];
    else if (arg === '--branch') args.branch = argv[++i];
    else if (arg === '--api-base-url') args.apiBaseUrl = argv[++i];
    else if (arg === '--rotate-secret') args.rotate = true;
    else if (arg === '--restart' || arg === '--status' || arg === '--logs') args.mode = arg.slice(2);
    else throw new Error(`Unknown argument "${arg}"`);
  }
  if (args.env !== 'staging' && args.env !== 'production') {
    throw new Error('Use --env staging or --env production.');
  }
  args.apiBaseUrl ??= args.env === 'staging' ? STAGING_API : null;
  if (!args.apiBaseUrl) throw new Error('--env production needs --api-base-url https://<APP_DOMAIN>/api');
  if (!/^https:\/\/.+\/api$/.test(args.apiBaseUrl)) throw new Error('--api-base-url must be https and end in /api');
  return args;
}

function setWorkerSecret(targetEnv, value) {
  const wranglerArgs = ['wrangler', 'secret', 'put', 'GATEWAY_SECRET'];
  if (targetEnv === 'staging') wranglerArgs.push('--env', 'staging');
  const res = spawnSync('npx', wranglerArgs, {
    cwd: path.resolve('apps/api'),
    input: `${value}\n`,
    stdio: ['pipe', 'inherit', 'inherit'],
    shell: true,
  });
  if (res.status !== 0) throw new Error('wrangler secret put GATEWAY_SECRET failed');
}

async function waitForDeploy(serviceId, deployId) {
  let last = '';
  for (let i = 0; i < 120; i += 1) {
    const deploy = await render('GET', `/services/${serviceId}/deploys/${deployId}`);
    if (deploy.status !== last) {
      last = deploy.status;
      console.log(`  deploy ${deployId}: ${last}`);
    }
    if (last === 'live') return;
    if (FAILED.has(last)) throw new Error(`Deploy ended as "${last}". Read the log: node ops/render/deploy.mjs --logs`);
    await sleep(10_000);
  }
  throw new Error('Deploy did not go live within 20 minutes.');
}

async function waitForHealth(url) {
  for (let i = 0; i < 30; i += 1) {
    try {
      const res = await fetch(`${url}/healthz`);
      if (res.ok && (await res.json()).ok === true) {
        console.log(`  ${url}/healthz answers 200`);
        return;
      }
    } catch {
      // not up yet
    }
    await sleep(5_000);
  }
  throw new Error(`${url}/healthz did not answer 200 within 150 seconds.`);
}

async function printLogs(service) {
  const query = new URLSearchParams({ ownerId: service.ownerId, resource: service.id, limit: '100', direction: 'backward' });
  const { logs } = await render('GET', `/logs?${query}`);
  for (const line of logs.reverse()) console.log(`${line.timestamp}  ${line.message}`);
}

async function main() {
  loadRootDotEnv();
  const args = parseArgs(process.argv.slice(2));
  const name = serviceName(args.env);
  let service = await findService(name);

  if (args.mode !== 'deploy') {
    if (!service) throw new Error(`No Render service named ${name}.`);
    if (args.mode === 'logs') return printLogs(service);
    if (args.mode === 'restart') {
      await render('POST', `/services/${service.id}/restart`);
      console.log(`Restart asked for ${name}.`);
      return waitForHealth(service.serviceDetails.url);
    }
    const [latest] = await render('GET', `/services/${service.id}/deploys?limit=1`);
    console.log(JSON.stringify({
      name,
      id: service.id,
      url: service.serviceDetails.url,
      branch: service.branch,
      plan: service.serviceDetails.plan,
      suspended: service.suspended,
      last_deploy: latest?.deploy?.status ?? null,
    }, null, 2));
    return undefined;
  }

  let deployId;
  if (!service) {
    const branch = args.branch ?? execFileSync('git', ['branch', '--show-current'], { encoding: 'utf8' }).trim();
    const [{ owner }] = await render('GET', '/owners?limit=1');
    const gatewaySecret = randomBytes(32).toString('base64');
    console.log(`Setting GATEWAY_SECRET on the ${args.env} Worker...`);
    setWorkerSecret(args.env, gatewaySecret);

    console.log(`Creating Render service ${name} from branch ${branch}...`);
    const created = await render('POST', '/services', {
      type: 'web_service',
      name,
      ownerId: owner.id,
      repo: REPO,
      branch,
      autoDeployTrigger: 'off',
      envVars: [
        { key: 'NODE_VERSION', value: '22' },
        { key: 'API_BASE_URL', value: args.apiBaseUrl },
        { key: 'STATE_STORE', value: 'api' },
        { key: 'WA_PROVIDER', value: 'baileys' },
        { key: 'DATA_DIR', value: '/tmp/wa-gateway' },
        { key: 'LOG_LEVEL', value: 'info' },
        { key: 'MAX_JOBS', value: '5' },
        { key: 'GATEWAY_SECRET', value: gatewaySecret },
        { key: 'GATEWAY_STATE_KEY', value: randomBytes(32).toString('base64') },
      ],
      serviceDetails: {
        runtime: 'node',
        plan: 'free',
        region: 'singapore',
        healthCheckPath: '/healthz',
        envSpecificDetails: { buildCommand: BUILD_COMMAND, startCommand: START_COMMAND },
      },
    });
    service = created.service;
    deployId = created.deployId;
  } else {
    if (args.rotate) {
      const gatewaySecret = randomBytes(32).toString('base64');
      setWorkerSecret(args.env, gatewaySecret);
      await render('PUT', `/services/${service.id}/env-vars/GATEWAY_SECRET`, { value: gatewaySecret });
      console.log('GATEWAY_SECRET replaced in the Worker and on Render.');
    }
    if (args.branch && args.branch !== service.branch) {
      await render('PATCH', `/services/${service.id}`, { branch: args.branch });
    }
    const triggered = await render('POST', `/services/${service.id}/deploys`, {});
    deployId = triggered?.id ?? (await render('GET', `/services/${service.id}/deploys?limit=1`))[0].deploy.id;
  }

  console.log(`Service ${service.id}  ${service.serviceDetails.url}`);
  await waitForDeploy(service.id, deployId);
  await waitForHealth(service.serviceDetails.url);
  console.log('Done. Next: node ops/render/uptimerobot.mjs' + (args.env === 'production' ? ' --env production' : ''));
  return undefined;
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
