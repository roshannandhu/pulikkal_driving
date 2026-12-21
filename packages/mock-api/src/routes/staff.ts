import {
  cleanIndianPhone,
  createStaffRequestSchema,
  errorMessage,
  errorStatus,
  isValidIndianPhone,
  staffDetailResponseSchema,
  staffListResponseSchema,
  staffQuerySchema,
  staffSchema,
  updateStaffRequestSchema,
  type CreateStaffRequest,
  type Staff,
  type StaffQuery,
  type UpdateStaffRequest,
} from '@pulikkal/shared';
import { appendBranchActivity } from '../store';
import { MockHttpError, type RouteEntry } from './types';

function parsePositiveId(raw: string): number {
  if (!/^[1-9]\d*$/.test(raw)) {
    throw new MockHttpError({
      status: errorStatus('VALIDATION'),
      code: 'VALIDATION',
      message: errorMessage('VALIDATION'),
      fields: { id: 'Invalid ID' },
    });
  }
  return Number(raw);
}

export const staffRoutes: RouteEntry[] = [
  {
    ep: 'EP-STF-01',
    method: 'GET',
    path: '/api/staff',
    branchScoped: true,
    query: staffQuerySchema,
    response: staffListResponseSchema,
    run({ branch, query }) {
      const q = query as StaffQuery;
      const activeFilter =
        q.active === undefined ? undefined : q.active === '1' || q.active === 'true';
      const instructorsFilter =
        q.instructors === undefined
          ? undefined
          : q.instructors === '1' || q.instructors === 'true';

      const items = branch!.staff
        .filter((s) => (activeFilter === undefined ? true : s.active === activeFilter))
        .filter((s) => (instructorsFilter === undefined ? true : s.is_instructor === instructorsFilter))
        .map((s) => ({
          ...s,
          students_assigned: branch!.students.filter(
            (st) => st.status === 'active' && st.instructor?.id === s.id,
          ).length,
        }));

      return { items };
    },
  },
  {
    ep: 'EP-STF-02',
    method: 'POST',
    path: '/api/staff',
    branchScoped: true,
    request: createStaffRequestSchema,
    response: staffSchema,
    run({ body, branch, user, client }) {
      const req = body as CreateStaffRequest;
      const phone = cleanIndianPhone(req.phone);
      if (!isValidIndianPhone(phone)) {
        throw new MockHttpError({
          status: errorStatus('VALIDATION'),
          code: 'VALIDATION',
          message: errorMessage('VALIDATION'),
          fields: { phone: 'Enter a valid 10-digit Indian mobile number.' },
        });
      }

      const staff: Staff = {
        id: branch!.nextStaffId++,
        name: req.name,
        phone,
        designation: req.designation,
        is_instructor: req.is_instructor,
        monthly_salary_paise: req.monthly_salary_paise,
        join_date: req.join_date ?? null,
        address: req.address ?? null,
        notes: req.notes ?? null,
        user_id: null,
        active: true,
      };
      branch!.staff.push(staff);

      appendBranchActivity(branch!, {
        actor: user,
        action: 'staff.create',
        entity: 'staff',
        entity_id: staff.id,
        summary: `Added staff member ${staff.name}`,
        after: { name: staff.name, designation: staff.designation },
        client,
      });

      return structuredClone(staff);
    },
  },
  {
    ep: 'EP-STF-03',
    method: 'GET',
    path: '/api/staff/:id',
    branchScoped: true,
    response: staffDetailResponseSchema,
    run({ params, branch, store }) {
      const id = parsePositiveId(params.id);
      const staff = branch!.staff.find((s) => s.id === id);
      if (!staff) {
        throw new MockHttpError({
          status: errorStatus('NOT_FOUND'),
          code: 'NOT_FOUND',
          message: errorMessage('NOT_FOUND'),
        });
      }
      const loginUser = staff.user_id
        ? store.central.users.find((u) => u.id === staff.user_id)
        : undefined;
      return {
        staff: structuredClone(staff),
        login: loginUser
          ? { email: loginUser.email, role: loginUser.role, active: loginUser.active }
          : null,
      };
    },
  },
  {
    ep: 'EP-STF-04',
    method: 'PATCH',
    path: '/api/staff/:id',
    branchScoped: true,
    request: updateStaffRequestSchema,
    response: staffSchema,
    run({ params, body, branch, user, client }) {
      const id = parsePositiveId(params.id);
      const staff = branch!.staff.find((s) => s.id === id);
      if (!staff) {
        throw new MockHttpError({
          status: errorStatus('NOT_FOUND'),
          code: 'NOT_FOUND',
          message: errorMessage('NOT_FOUND'),
        });
      }

      const req = body as UpdateStaffRequest;
      if (req.phone !== undefined) {
        const phone = cleanIndianPhone(req.phone);
        if (!isValidIndianPhone(phone)) {
          throw new MockHttpError({
            status: errorStatus('VALIDATION'),
            code: 'VALIDATION',
            message: errorMessage('VALIDATION'),
            fields: { phone: 'Enter a valid 10-digit Indian mobile number.' },
          });
        }
        staff.phone = phone;
      }
      if (req.name !== undefined) staff.name = req.name;
      if (req.designation !== undefined) staff.designation = req.designation;
      if (req.is_instructor !== undefined) staff.is_instructor = req.is_instructor;
      if (req.monthly_salary_paise !== undefined) {
        staff.monthly_salary_paise = req.monthly_salary_paise;
      }
      if (req.join_date !== undefined) staff.join_date = req.join_date;
      if (req.address !== undefined) staff.address = req.address;
      if (req.notes !== undefined) staff.notes = req.notes;
      if (req.active !== undefined) staff.active = req.active;

      appendBranchActivity(branch!, {
        actor: user,
        action: 'staff.update',
        entity: 'staff',
        entity_id: staff.id,
        summary: `Updated staff member ${staff.name}`,
        client,
      });

      return structuredClone(staff);
    },
  },
];
