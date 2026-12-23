import { PERMISSIONS, type EndpointId } from '@pulikkal/shared/permissions';
import type { Hono, MiddlewareHandler } from 'hono';
import type { AppEnv } from '../env';
import { AppError } from '../lib/errors';

export interface RegisteredRoute {
  ep: EndpointId | null;
  method: string;
  path: string;
  branchScoped: boolean;
}

const routeRegistry = new Map<string, RegisteredRoute>();

function routeKey(method: string, path: string): string {
  return `${method.toUpperCase()} ${path}`;
}

export function registerRouteMetadata(
  ep: EndpointId | null,
  method: string,
  path: string,
  branchScoped: boolean,
): void {
  if (ep !== null && !(ep in PERMISSIONS)) {
    throw new Error(`Unknown endpoint ID "${ep}" for ${method} ${path}`);
  }
  routeRegistry.set(routeKey(method, path), {
    ep,
    method: method.toUpperCase(),
    path,
    branchScoped,
  });
}

export function getRegisteredRoutes(): RegisteredRoute[] {
  return Array.from(routeRegistry.values());
}

export function resetRegisteredRoutesForTest(): void {
  routeRegistry.clear();
}

export function requireRole(ep: EndpointId): MiddlewareHandler<AppEnv> {
  if (!(ep in PERMISSIONS)) {
    throw new Error(`Cannot register route with unknown endpoint ID: ${String(ep)}`);
  }

  return async (c, next) => {
    const perm = PERMISSIONS[ep];
    if (perm === 'public') {
      await next();
      return;
    }
    if (perm === 'gateway') {
      throw new AppError('UNAUTHENTICATED');
    }

    const user = c.var.user;
    if (!user) {
      throw new AppError('UNAUTHENTICATED');
    }

    if (!perm.includes(user.role)) {
      throw new AppError('FORBIDDEN');
    }

    await next();
  };
}

/**
 * Fails at startup if any concrete route on the Hono app was registered without an endpoint ID
 * (except local /api/test/* routes, docs/13 §3 & P1-T06).
 */
export function assertAllRoutesHaveEndpointId(app: Hono<AppEnv>): void {
  for (const route of app.routes) {
    const method = route.method.toUpperCase();
    if (route.path.includes('*')) {
      continue;
    }
    if (route.path.startsWith('/api/test/')) {
      continue;
    }
    const meta = routeRegistry.get(routeKey(method, route.path));
    if (!meta || meta.ep === null) {
      throw new Error(`Route ${method} ${route.path} was registered without an endpoint ID in permissions.ts`);
    }
  }
}
