import type { MiddlewareHandler } from 'hono';
import type { AppEnv } from '../env';
import { AppError } from '../lib/errors';
import { parseCookie } from '../lib/session';

const CSP_VALUE = [
  "default-src 'self'",
  "script-src 'self' https://accounts.google.com/gsi/client",
  'frame-src https://accounts.google.com/gsi/',
  "connect-src 'self' https://accounts.google.com/gsi/",
  "style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style",
  "img-src 'self' data: blob: https://lh3.googleusercontent.com",
  "font-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
].join('; ');

export function applySecurityHeaders(path: string, headers: Headers): void {
  headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  headers.set('X-Frame-Options', 'DENY');
  headers.set('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()');
  headers.set('Content-Security-Policy', CSP_VALUE);

  if (path.startsWith('/api/') && !headers.has('Cache-Control')) {
    headers.set('Cache-Control', 'no-store');
  }
}

export const securityHeadersMiddleware: MiddlewareHandler<AppEnv> = async (c, next) => {
  try {
    // Cross-site protection for cookie-authenticated non-GET requests (docs/05 §1, docs/12 §5 S4, T-AUTH-07).
    const method = c.req.method.toUpperCase();
    if (method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS') {
      const authHeader = c.req.header('Authorization');
      const isBearer = Boolean(authHeader && /^Bearer\s+\S+/i.test(authHeader));
      const cookieName = c.env.SESSION_COOKIE_NAME || 'sid';
      const hasSessionCookie = Boolean(parseCookie(c.req.header('Cookie'), cookieName));

      if (hasSessionCookie && !isBearer) {
        const xRequestedWith = c.req.header('X-Requested-With');
        const origin = c.req.header('Origin');
        const expectedOrigin = c.env.APP_ORIGIN;

        if (xRequestedWith !== 'pulikkal' || !origin || origin !== expectedOrigin) {
          throw new AppError('CSRF');
        }
      }
    }

    await next();
  } finally {
    if (c.res) {
      applySecurityHeaders(c.req.path, c.res.headers);
    }
  }
};
