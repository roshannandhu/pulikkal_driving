import { adminRoutes } from './admin';
import { auditRoutes } from './audit';
import { authRoutes } from './auth';
import { classRoutes } from './classes';
import { dashboardRoutes } from './dashboard';
import { fileRoutes } from './files';
import { groupRoutes } from './groups';
import { jobRoutes } from './jobs';
import { moneyRoutes } from './money';
import { paymentRoutes } from './payments';
import { reportRoutes } from './reports';
import { safetyRoutes } from './safety';
import { settingsRoutes } from './settings';
import { staffRoutes } from './staff';
import { studentRoutes } from './students';
import { vehicleLogRoutes } from './vehicle-log';
import type { RouteEntry } from './types';
import { waRoutes } from './wa';
import { waAdminRoutes } from './wa-admin';

export const ROUTES: RouteEntry[] = [
  ...authRoutes,
  ...adminRoutes,
  ...waAdminRoutes,
  ...settingsRoutes,
  ...dashboardRoutes,
  ...staffRoutes,
  ...studentRoutes,
  ...groupRoutes,
  ...safetyRoutes,
  ...classRoutes,
  ...paymentRoutes,
  ...moneyRoutes,
  ...vehicleLogRoutes,
  ...jobRoutes,
  ...reportRoutes,
  ...waRoutes,
  ...auditRoutes,
  ...fileRoutes,
];
