import { adminRoutes } from './admin';
import { authRoutes } from './auth';
import { fileRoutes } from './files';
import { settingsRoutes } from './settings';
import { staffRoutes } from './staff';
import { studentRoutes } from './students';
import type { RouteEntry } from './types';

export const ROUTES: RouteEntry[] = [
  ...authRoutes,
  ...adminRoutes,
  ...settingsRoutes,
  ...staffRoutes,
  ...studentRoutes,
  ...fileRoutes,
];
