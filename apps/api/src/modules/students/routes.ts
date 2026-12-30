import {
  archiveStudentRequestSchema,
  bulkCommitRequestSchema,
  bulkValidateRequestSchema,
  createStudentRequestSchema,
  deleteStudentRequestSchema,
  discountRequestSchema,
  enrolRequestSchema,
  epStu23QuerySchema,
  epStu24RequestSchema,
  epStu25RequestSchema,
  instructorStageRequestSchema,
  learnersPassedRequestSchema,
  learnersTestDateRequestSchema,
  searchQuerySchema,
  studentsQuerySchema,
  testDateRequestSchema,
  updateStudentRequestSchema,
} from '@pulikkal/shared/schemas/students';
import { Hono } from 'hono';
import type { AppEnv } from '../../env';
import { parseWithSchema } from '../../lib/errors';
import { parsePositiveId, readJsonBody } from '../../lib/http';
import { branchMiddleware } from '../../middleware/branch';
import { idempotencyMiddleware } from '../../middleware/idempotency';
import { registerRouteMetadata, requireRole } from '../../middleware/role';
import { sessionMiddleware } from '../../middleware/session';
import { listStudentMessages } from '../../wa/outbox';
import { commitBulkStudents, validateBulkStudents } from './import.service';
import { deleteBranchStudent } from './delete.service';
import {
  approvePendingStudent,
  listPendingStudents,
  rejectPendingStudent,
  requestInstructorStudent,
} from './pending.service';
import {
  archiveBranchStudent,
  createBranchStudent,
  getBranchPastFolders,
  getBranchStudentDetail,
  getBranchStudentHistory,
  listBranchStudents,
  markBranchLearnersPassed,
  restoreBranchStudent,
  searchBranchStudents,
  setBranchLearnersTestDates,
  setBranchStudentDiscount,
  setBranchTestDates,
  setInstructorStudentStage,
  updateBranchStudent,
} from './service';

export const studentRoutes = new Hono<AppEnv>();

// EP-DASH-04: GET /api/search
registerRouteMetadata('EP-DASH-04', 'GET', '/api/search', true);
studentRoutes.get(
  '/api/search',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-DASH-04'),
  async (c) => {
    const query = parseWithSchema(searchQuerySchema, c.req.query());
    const result = await searchBranchStudents(c.var.db!, c.var.user!, query);
    return c.json(result, 200);
  },
);

// EP-STU-01: GET /api/students
registerRouteMetadata('EP-STU-01', 'GET', '/api/students', true);
studentRoutes.get(
  '/api/students',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-STU-01'),
  async (c) => {
    const query = parseWithSchema(studentsQuerySchema, c.req.query());
    const result = await listBranchStudents(c.var.db!, c.var.user!, query);
    return c.json(result, 200);
  },
);

// EP-STU-02: POST /api/students
registerRouteMetadata('EP-STU-02', 'POST', '/api/students', true);
studentRoutes.post(
  '/api/students',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-STU-02'),
  idempotencyMiddleware('EP-STU-02'),
  async (c) => {
    const req = parseWithSchema(createStudentRequestSchema, await readJsonBody(c));
    const result = await createBranchStudent(
      c.var.db!,
      c.env.DB_CENTRAL,
      c.var.d1!,
      c.var.branch!,
      c.var.user!,
      c.var.client ?? null,
      c.var.idempotency,
      req,
    );
    return c.json(result, 200);
  },
);

// EP-STU-16: GET /api/students/past/folders
registerRouteMetadata('EP-STU-16', 'GET', '/api/students/past/folders', true);
studentRoutes.get(
  '/api/students/past/folders',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-STU-16'),
  async (c) => {
    const result = await getBranchPastFolders(c.var.db!);
    return c.json(result, 200);
  },
);

// EP-STU-07: POST /api/students/learners-passed (Idem)
registerRouteMetadata('EP-STU-07', 'POST', '/api/students/learners-passed', true);
studentRoutes.post(
  '/api/students/learners-passed',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-STU-07'),
  idempotencyMiddleware('EP-STU-07'),
  async (c) => {
    const req = parseWithSchema(learnersPassedRequestSchema, await readJsonBody(c));
    const result = await markBranchLearnersPassed(
      c.var.db!,
      c.var.d1!,
      c.var.user!,
      c.var.client ?? null,
      c.var.idempotency,
      req,
    );
    return c.json(result, 200);
  },
);

// EP-STU-08: POST /api/students/test-date
registerRouteMetadata('EP-STU-08', 'POST', '/api/students/test-date', true);
studentRoutes.post(
  '/api/students/test-date',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-STU-08'),
  idempotencyMiddleware('EP-STU-08'),
  async (c) => {
    const req = parseWithSchema(testDateRequestSchema, await readJsonBody(c));
    const result = await setBranchTestDates(
      c.var.db!,
      c.var.user!,
      c.var.client ?? null,
      c.var.idempotency,
      req,
    );
    return c.json(result, 200);
  },
);

// EP-STU-21: POST /api/students/learners-test-date
registerRouteMetadata('EP-STU-21', 'POST', '/api/students/learners-test-date', true);
studentRoutes.post(
  '/api/students/learners-test-date',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-STU-21'),
  idempotencyMiddleware('EP-STU-21'),
  async (c) => {
    const req = parseWithSchema(learnersTestDateRequestSchema, await readJsonBody(c));
    const result = await setBranchLearnersTestDates(
      c.var.db!,
      c.var.user!,
      c.var.client ?? null,
      c.var.idempotency,
      req,
    );
    return c.json(result, 200);
  },
);

// EP-STU-09: POST /api/students/bulk/validate
registerRouteMetadata('EP-STU-09', 'POST', '/api/students/bulk/validate', true);
studentRoutes.post(
  '/api/students/bulk/validate',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-STU-09'),
  async (c) => {
    const req = parseWithSchema(bulkValidateRequestSchema, await readJsonBody(c));
    const result = await validateBulkStudents(c.var.db!, req);
    return c.json(result, 200);
  },
);

// EP-STU-10: POST /api/students/bulk/commit
registerRouteMetadata('EP-STU-10', 'POST', '/api/students/bulk/commit', true);
studentRoutes.post(
  '/api/students/bulk/commit',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-STU-10'),
  async (c) => {
    const req = parseWithSchema(bulkCommitRequestSchema, await readJsonBody(c));
    const result = await commitBulkStudents(
      c.var.db!,
      c.var.d1!,
      c.var.branch!,
      c.var.user!,
      c.var.client ?? null,
      req,
    );
    return c.json(result, 200);
  },
);

// EP-STU-19: POST /api/students/enrol (Idem; static route before /:id)
registerRouteMetadata('EP-STU-19', 'POST', '/api/students/enrol', true);
studentRoutes.post(
  '/api/students/enrol',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-STU-19'),
  idempotencyMiddleware('EP-STU-19'),
  async (c) => {
    const req = parseWithSchema(enrolRequestSchema, await readJsonBody(c));
    // D-136: the student waits for approval; only the waiting row is written.
    const result = await requestInstructorStudent(
      c.var.db!,
      c.var.d1!,
      c.var.user!,
      c.var.client ?? null,
      c.var.idempotency,
      req,
    );
    return c.json(result, 200);
  },
);

// EP-STU-23: GET /api/pending-students (BR-STU-23, D-136)
registerRouteMetadata('EP-STU-23', 'GET', '/api/pending-students', true);
studentRoutes.get(
  '/api/pending-students',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-STU-23'),
  async (c) => {
    const query = parseWithSchema(epStu23QuerySchema, c.req.query());
    const result = await listPendingStudents(c.var.d1!, query);
    return c.json(result, 200);
  },
);

// EP-STU-24: POST /api/pending-students/:id/approve (Idem; D-136)
registerRouteMetadata('EP-STU-24', 'POST', '/api/pending-students/:id/approve', true);
studentRoutes.post(
  '/api/pending-students/:id/approve',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-STU-24'),
  idempotencyMiddleware('EP-STU-24'),
  async (c) => {
    const id = parsePositiveId(c.req.param('id'));
    const req = parseWithSchema(epStu24RequestSchema, await readJsonBody(c));
    const result = await approvePendingStudent(
      c.var.db!,
      c.env.DB_CENTRAL,
      c.var.d1!,
      c.var.branch!,
      c.var.user!,
      c.var.client ?? null,
      c.var.idempotency,
      id,
      req,
    );
    return c.json(result, 200);
  },
);

// EP-STU-25: POST /api/pending-students/:id/reject (Idem; D-136)
registerRouteMetadata('EP-STU-25', 'POST', '/api/pending-students/:id/reject', true);
studentRoutes.post(
  '/api/pending-students/:id/reject',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-STU-25'),
  idempotencyMiddleware('EP-STU-25'),
  async (c) => {
    const id = parsePositiveId(c.req.param('id'));
    const req = parseWithSchema(epStu25RequestSchema, await readJsonBody(c));
    const result = await rejectPendingStudent(
      c.var.d1!,
      c.var.user!,
      c.var.client ?? null,
      c.var.idempotency,
      id,
      req,
    );
    return c.json(result, 200);
  },
);

// EP-STU-03: GET /api/students/:id
registerRouteMetadata('EP-STU-03', 'GET', '/api/students/:id', true);
studentRoutes.get(
  '/api/students/:id',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-STU-03'),
  async (c) => {
    const id = parsePositiveId(c.req.param('id'));
    const result = await getBranchStudentDetail(c.var.db!, c.var.user!, id);
    return c.json(result, 200);
  },
);

// EP-STU-04: PATCH /api/students/:id
registerRouteMetadata('EP-STU-04', 'PATCH', '/api/students/:id', true);
studentRoutes.patch(
  '/api/students/:id',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-STU-04'),
  async (c) => {
    const id = parsePositiveId(c.req.param('id'));
    const req = parseWithSchema(updateStudentRequestSchema, await readJsonBody(c));
    const result = await updateBranchStudent(
      c.var.db!,
      c.var.d1!,
      c.var.user!,
      c.var.client ?? null,
      id,
      req,
    );
    return c.json(result, 200);
  },
);

// EP-STU-05: POST /api/students/:id/archive
registerRouteMetadata('EP-STU-05', 'POST', '/api/students/:id/archive', true);
studentRoutes.post(
  '/api/students/:id/archive',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-STU-05'),
  async (c) => {
    const id = parsePositiveId(c.req.param('id'));
    const req = parseWithSchema(archiveStudentRequestSchema, await readJsonBody(c));
    const result = await archiveBranchStudent(
      c.var.db!,
      c.var.user!,
      c.var.client ?? null,
      id,
      req,
    );
    return c.json(result, 200);
  },
);

// EP-STU-06: POST /api/students/:id/restore
registerRouteMetadata('EP-STU-06', 'POST', '/api/students/:id/restore', true);
studentRoutes.post(
  '/api/students/:id/restore',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-STU-06'),
  async (c) => {
    const id = parsePositiveId(c.req.param('id'));
    const result = await restoreBranchStudent(
      c.var.db!,
      c.var.user!,
      c.var.client ?? null,
      id,
    );
    return c.json(result, 200);
  },
);

// EP-STU-14: GET /api/students/:id/history
registerRouteMetadata('EP-STU-14', 'GET', '/api/students/:id/history', true);
studentRoutes.get(
  '/api/students/:id/history',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-STU-14'),
  async (c) => {
    const id = parsePositiveId(c.req.param('id'));
    const result = await getBranchStudentHistory(
      c.var.db!,
      id,
      c.req.query('limit'),
      c.req.query('cursor'),
    );
    return c.json(result, 200);
  },
);

// EP-STU-15: GET /api/students/:id/messages
registerRouteMetadata('EP-STU-15', 'GET', '/api/students/:id/messages', true);
studentRoutes.get(
  '/api/students/:id/messages',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-STU-15'),
  async (c) => {
    const id = parsePositiveId(c.req.param('id'));
    const result = await listStudentMessages(
      c.var.db!,
      c.var.d1!,
      id,
      c.req.query('limit'),
      c.req.query('cursor'),
    );
    return c.json(result, 200);
  },
);

// EP-STU-17: POST /api/students/:id/discount
registerRouteMetadata('EP-STU-17', 'POST', '/api/students/:id/discount', true);
studentRoutes.post(
  '/api/students/:id/discount',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-STU-17'),
  idempotencyMiddleware('EP-STU-17'),
  async (c) => {
    const id = parsePositiveId(c.req.param('id'));
    const req = parseWithSchema(discountRequestSchema, await readJsonBody(c));
    const result = await setBranchStudentDiscount(
      c.var.db!,
      c.var.d1!,
      c.var.user!,
      c.var.client ?? null,
      c.var.idempotency,
      id,
      req,
    );
    return c.json(result, 200);
  },
);

// EP-STU-18: POST /api/students/:id/stage (instructors, any current student of the branch, D-136)
registerRouteMetadata('EP-STU-18', 'POST', '/api/students/:id/stage', true);
studentRoutes.post(
  '/api/students/:id/stage',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-STU-18'),
  async (c) => {
    const id = parsePositiveId(c.req.param('id'));
    const req = parseWithSchema(instructorStageRequestSchema, await readJsonBody(c));
    const result = await setInstructorStudentStage(
      c.var.db!,
      c.var.user!,
      c.var.client ?? null,
      id,
      req,
    );
    return c.json(result, 200);
  },
);

// EP-STU-22: DELETE /api/students/:id
registerRouteMetadata('EP-STU-22', 'DELETE', '/api/students/:id', true);
studentRoutes.delete(
  '/api/students/:id',
  sessionMiddleware,
  branchMiddleware,
  requireRole('EP-STU-22'),
  async (c) => {
    const id = parsePositiveId(c.req.param('id'));
    const req = parseWithSchema(deleteStudentRequestSchema, await readJsonBody(c));
    await deleteBranchStudent(c.var.d1!, c.var.user!, c.var.client ?? null, id, req, c.var.files ?? null);
    return c.body(null, 204);
  },
);
