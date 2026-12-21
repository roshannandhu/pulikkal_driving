import { adminRoutes } from './admin';
import { authRoutes } from './auth';
import { classRoutes } from './classes';
import { dashboardRoutes } from './dashboard';
import { fileRoutes } from './files';
import { paymentRoutes } from './payments';
import { settingsRoutes } from './settings';
import { staffRoutes } from './staff';
import { studentRoutes } from './students';
import type { RouteEntry } from './types';

export const ROUTES: RouteEntry[] = [
  ...authRoutes,
  ...adminRoutes,
  ...settingsRoutes,
  ...dashboardRoutes,
  ...staffRoutes,
  ...studentRoutes,
  ...classRoutes,
  ...paymentRoutes,
  ...fileRoutes,
];
