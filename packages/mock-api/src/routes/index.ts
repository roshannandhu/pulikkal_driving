import { adminRoutes } from './admin';
import { authRoutes } from './auth';
import type { RouteEntry } from './types';

export const ROUTES: RouteEntry[] = [...authRoutes, ...adminRoutes];
