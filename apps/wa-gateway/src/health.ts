import http from 'node:http';
import type { GatewayLogger } from './logger';

/**
 * The one inbound route of the gateway, opened only when `PORT` is set (D-128): a host such as
 * Render needs a listening port, and a monitor calls it to keep the service awake.
 * It answers nothing about senders, jobs or secrets.
 */
export function startHealthServer(port: number, logger: GatewayLogger): http.Server {
  const server = http.createServer((req, res) => {
    const ok = (req.method === 'GET' || req.method === 'HEAD') && req.url?.split('?')[0] === '/healthz';
    res.writeHead(ok ? 200 : 404, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(req.method === 'HEAD' ? undefined : ok ? '{"ok":true}' : '{"ok":false}');
  });
  server.listen(port, () => logger.info('health.listening', { port }));
  return server;
}
