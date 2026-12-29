import { findService, loadRootDotEnv, requireEnv, serviceName } from './common.mjs';

/**
 * One UptimeRobot HTTP monitor on the gateway's health address, every 5 minutes, so the free
 * Render service is never idle for 15 minutes and does not sleep (D-128, docs/15 section 7A).
 *
 *   node ops/render/uptimerobot.mjs [--env production]     create the monitor, or show it
 */

async function uptimeRobot(method, fields = {}) {
  const res = await fetch(`https://api.uptimerobot.com/v2/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Cache-Control': 'no-cache' },
    body: new URLSearchParams({ api_key: requireEnv('UPTIMEROBOT_API_KEY'), format: 'json', ...fields }),
  });
  const body = await res.json();
  if (body.stat !== 'ok') throw new Error(`UptimeRobot ${method} failed: ${JSON.stringify(body.error ?? body)}`);
  return body;
}

const STATUS = { 0: 'paused', 1: 'not checked yet', 2: 'up', 8: 'seems down', 9: 'down' };

async function main() {
  loadRootDotEnv();
  const targetEnv = process.argv.includes('--env') ? process.argv[process.argv.indexOf('--env') + 1] : 'staging';
  const name = serviceName(targetEnv);
  const service = await findService(name);
  if (!service) throw new Error(`No Render service named ${name}. Run node ops/render/deploy.mjs first.`);
  const url = `${service.serviceDetails.url}/healthz`;

  let { monitors } = await uptimeRobot('getMonitors');
  let monitor = monitors.find((m) => m.url === url);
  if (!monitor) {
    await uptimeRobot('newMonitor', { friendly_name: name, url, type: '1', interval: '300' });
    ({ monitors } = await uptimeRobot('getMonitors'));
    monitor = monitors.find((m) => m.url === url);
    console.log('Monitor created.');
  }
  console.log(JSON.stringify({
    id: monitor.id,
    name: monitor.friendly_name,
    url: monitor.url,
    interval_s: monitor.interval,
    status: STATUS[monitor.status] ?? monitor.status,
  }, null, 2));
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
