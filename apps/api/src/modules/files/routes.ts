import { Hono } from 'hono';
import type { AppEnv } from '../../env';
import { AppError } from '../../lib/errors';
import { branchMiddleware } from '../../middleware/branch';
import { registerRouteMetadata, requireRole } from '../../middleware/role';
import { sessionMiddleware } from '../../middleware/session';
import { downloadBranchFile, uploadBranchFile } from './service';

export const fileRoutes = new Hono<AppEnv>();

// EP-FILE-01: POST /api/files
registerRouteMetadata('EP-FILE-01', 'POST', '/api/files', true);
fileRoutes.post(
  '/api/files',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-FILE-01'),
  async (c) => {
    let formData: FormData;
    try {
      formData = await c.req.formData();
    } catch {
      throw new AppError('VALIDATION', { fields: { file: 'Expected multipart form data.' } });
    }
    const result = await uploadBranchFile(c.var.files!, formData);
    return c.json(result, 200);
  },
);

// EP-FILE-02: GET /api/files/*
registerRouteMetadata('EP-FILE-02', 'GET', '/api/files/*', true);
fileRoutes.get(
  '/api/files/*',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-FILE-02'),
  async (c) => {
    const rawKey = c.req.path.slice('/api/files/'.length);
    return downloadBranchFile(c.var.files!, rawKey);
  },
);
