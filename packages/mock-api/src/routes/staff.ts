import {
  cleanIndianPhone,
  createStaffRequestSchema,
  epStf05QuerySchema,
  epStf05ResponseSchema,
  epStf06RequestSchema,
  epStf07RequestSchema,
  epStf07ResponseSchema,
  epStf08QuerySchema,
  epStf08ResponseSchema,
  errorMessage,
  errorStatus,
  isValidIndianPhone,
  monthOf,
  monthSchema,
  salaryMonthSchema,
  staffDetailResponseSchema,
  staffListResponseSchema,
  staffQuerySchema,
  staffSchema,
  todayIST,
  updateStaffRequestSchema,
  type CreateStaffRequest,
  type EpStf05Query,
  type EpStf06Request,
  type EpStf07Request,
  type EpStf08Query,
  type SalaryMonth,
  type Staff,
  type StaffQuery,
  type Transaction,
  type UpdateStaffRequest,
} from '@pulikkal/shared';
import { appendBranchActivity, type BranchStore } from '../store';
import { MockHttpError, type RouteEntry } from './types';

function nextMonthOf(month: string): string {
  const [yStr, mStr] = month.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  if (m === 12) return `${y + 1}-01`;
  return `${y}-${String(m + 1).padStart(2, '0')}`;
}

export function computeSalaryMonth(
  branch: BranchStore,
  staff: Staff,
  month: string,
): SalaryMonth {
  const override = branch.salaryOverrides.get(`${staff.id}:${month}`);
  const payable_paise = override ? override.payable_paise : staff.monthly_salary_paise;
  const note = override ? override.note : null;

  const payments = branch.transactions
    .filter(
      (t) =>
        t.category.system_key === 'salary' &&
        t.staff?.id === staff.id &&
        t.salary_month === month,
    )
    .sort((a, b) => b.txn_date.localeCompare(a.txn_date) || b.id - a.id)
    .map((t) => structuredClone(t));

  let paid_paise = 0;
  let bonus_paise = 0;
  for (const p of payments) {
    if (p.voided_at !== null) continue;
    if (p.salary_kind === 'bonus') bonus_paise += p.amount_paise;
    else paid_paise += p.amount_paise;
  }

  return {
    month,
    payable_paise,
    paid_paise,
    pending_paise: payable_paise - paid_paise,
    bonus_paise,
    note,
    payments,
  };
}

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

/** BR-STU-18: the switches have no effect, and are shown off, for a staff member who is not an instructor. */
function staffView(s: Staff): Staff {
  const view = structuredClone(s);
  if (!view.is_instructor) view.permissions = { collect_fees: false, add_extra_classes: false, add_students: [] };
  return view;
}

/** BR-STU-18, D-136, D-139: every new staff row: taking fees and the three add-student types on, extra classes off. */
function INSTRUCTOR_DEFAULT_PERMISSIONS(): Staff['permissions'] {
  return {
    collect_fees: true,
    add_extra_classes: false,
    add_students: ['learning_licence', 'learning', 'licence_only'],
  };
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
        .map((s) => staffView(s));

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
      return staffView(createMockStaff(branch!, user, client, body as CreateStaffRequest));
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
        staff: staffView(staff),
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
      if (req.permissions !== undefined && user?.role !== 'super_admin') {
        throw new MockHttpError({
          status: errorStatus('FORBIDDEN'),
          code: 'FORBIDDEN',
          message: errorMessage('FORBIDDEN'),
        });
      }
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
      // BR-STU-18 (D-139): turning "Is an instructor" off and on keeps the stored switches.
      if (req.is_instructor !== undefined) staff.is_instructor = req.is_instructor;
      if (req.monthly_salary_paise !== undefined) {
        staff.monthly_salary_paise = req.monthly_salary_paise;
      }
      if (req.join_date !== undefined) staff.join_date = req.join_date;
      if (req.address !== undefined) staff.address = req.address;
      if (req.notes !== undefined) staff.notes = req.notes;
      if (req.active !== undefined) staff.active = req.active;

      if (req.permissions !== undefined) {
        // BR-STU-18, D-093: only the Super Admin switches an instructor's permissions.
        const before = structuredClone(staff.permissions);
        staff.permissions = {
          collect_fees: req.permissions.collect_fees ?? staff.permissions.collect_fees,
          add_extra_classes: req.permissions.add_extra_classes ?? staff.permissions.add_extra_classes,
          add_students: req.permissions.add_students
            ? [...req.permissions.add_students]
            : staff.permissions.add_students,
        };
        appendBranchActivity(branch!, {
          actor: user,
          action: 'staff.permissions',
          entity: 'staff',
          entity_id: staff.id,
          summary: `Changed what ${staff.name} may do`,
          before,
          after: structuredClone(staff.permissions),
          client,
        });
      }

      appendBranchActivity(branch!, {
        actor: user,
        action: 'staff.update',
        entity: 'staff',
        entity_id: staff.id,
        summary: `Updated staff member ${staff.name}`,
        client,
      });

      return staffView(staff);
    },
  },
  {
    ep: 'EP-STF-05',
    method: 'GET',
    path: '/api/staff/:id/salary',
    branchScoped: true,
    query: epStf05QuerySchema,
    response: epStf05ResponseSchema,
    run({ params, query, branch, now }) {
      const id = parsePositiveId(params.id);
      const staff = branch!.staff.find((s) => s.id === id);
      if (!staff) {
        throw new MockHttpError({
          status: errorStatus('NOT_FOUND'),
          code: 'NOT_FOUND',
          message: errorMessage('NOT_FOUND'),
        });
      }
      const q = query as EpStf05Query;
      const currentMonth = monthOf(todayIST(now));
      const year = q.year ?? currentMonth.slice(0, 4);
      const joinMonth = staff.join_date ? monthOf(staff.join_date) : `${year}-01`;
      const joinYear = joinMonth.slice(0, 4);
      if (year < joinYear) {
        return { staff: staffView(staff), months: [] };
      }

      const startMonth = joinYear === year ? Number(joinMonth.slice(5, 7)) : 1;
      const maxAllowed = nextMonthOf(currentMonth);
      const endLimitMonth = `${year}-12` < maxAllowed ? `${year}-12` : maxAllowed;
      const endMonth = endLimitMonth.startsWith(`${year}-`) ? Number(endLimitMonth.slice(5, 7)) : 0;

      const months: SalaryMonth[] = [];
      for (let m = startMonth; m <= endMonth; m += 1) {
        const key = `${year}-${String(m).padStart(2, '0')}`;
        months.push(computeSalaryMonth(branch!, staff, key));
      }

      return { staff: staffView(staff), months };
    },
  },
  {
    ep: 'EP-STF-06',
    method: 'PUT',
    path: '/api/staff/:id/salary/:month',
    branchScoped: true,
    request: epStf06RequestSchema,
    response: salaryMonthSchema,
    run({ params, body, branch, user, client }) {
      const id = parsePositiveId(params.id);
      const monthParsed = monthSchema.safeParse(params.month);
      if (!monthParsed.success) {
        throw new MockHttpError({
          status: errorStatus('VALIDATION'),
          code: 'VALIDATION',
          message: errorMessage('VALIDATION'),
          fields: { month: 'Expected month in YYYY-MM format.' },
        });
      }
      const month = monthParsed.data;
      const staff = branch!.staff.find((s) => s.id === id);
      if (!staff) {
        throw new MockHttpError({
          status: errorStatus('NOT_FOUND'),
          code: 'NOT_FOUND',
          message: errorMessage('NOT_FOUND'),
        });
      }
      const req = body as EpStf06Request;
      branch!.salaryOverrides.set(`${staff.id}:${month}`, {
        payable_paise: req.payable_paise,
        note: req.note?.trim() || null,
      });

      appendBranchActivity(branch!, {
        actor: user,
        action: 'salary.payable',
        entity: 'staff',
        entity_id: staff.id,
        summary: `Updated payable salary for ${staff.name} (${month})`,
        after: { month, payable_paise: req.payable_paise },
        client,
      });

      return computeSalaryMonth(branch!, staff, month);
    },
  },
  {
    ep: 'EP-STF-07',
    method: 'POST',
    path: '/api/staff/:id/salary-payments',
    branchScoped: true,
    request: epStf07RequestSchema,
    response: epStf07ResponseSchema,
    run({ params, body, branch, user, now, client }) {
      const id = parsePositiveId(params.id);
      const staff = branch!.staff.find((s) => s.id === id);
      if (!staff) {
        throw new MockHttpError({
          status: errorStatus('NOT_FOUND'),
          code: 'NOT_FOUND',
          message: errorMessage('NOT_FOUND'),
        });
      }
      const salaryCat = branch!.categories.find((c) => c.system_key === 'salary');
      if (!salaryCat) {
        throw new MockHttpError({
          status: errorStatus('NOT_FOUND'),
          code: 'NOT_FOUND',
          message: 'Salary category not found.',
        });
      }
      const req = body as EpStf07Request;
      const tx: Transaction = {
        id: branch!.nextTransactionId++,
        type: 'expense',
        category: structuredClone(salaryCat),
        amount_paise: req.amount_paise,
        txn_date: req.txn_date,
        method: req.method,
        note: req.note?.trim() || null,
        bill_key: null,
        staff: { id: staff.id, name: staff.name },
        salary_kind: req.salary_kind,
        salary_month: req.salary_month,
        vehicle_no: null,
        litres_milli: null,
        odometer_km: null,
        station: null,
        created_at: now.toISOString(),
        created_by_name: user?.name ?? 'Staff',
        updated_at: null,
        voided_at: null,
        voided_by_name: null,
        void_reason: null,
        link: null,
      };
      branch!.transactions.unshift(tx);

      appendBranchActivity(branch!, {
        actor: user,
        action: `salary.${req.salary_kind}`,
        entity: 'transactions',
        entity_id: tx.id,
        summary: `Paid ${req.salary_kind} to ${staff.name} for ${req.salary_month}`,
        after: { amount_paise: req.amount_paise, salary_month: req.salary_month },
        client,
      });

      return {
        transaction: structuredClone(tx),
        month: computeSalaryMonth(branch!, staff, req.salary_month),
      };
    },
  },
  {
    ep: 'EP-STF-08',
    method: 'GET',
    path: '/api/salary',
    branchScoped: true,
    query: epStf08QuerySchema,
    response: epStf08ResponseSchema,
    run({ query, branch, now }) {
      const q = query as EpStf08Query;
      const month = q.month ?? monthOf(todayIST(now));

      const items = branch!.staff
        .filter((s) => {
          if (s.active) return true;
          return branch!.transactions.some(
            (t) =>
              t.voided_at === null &&
              t.category.system_key === 'salary' &&
              t.staff?.id === s.id &&
              t.salary_month === month,
          );
        })
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((s) => {
          const sm = computeSalaryMonth(branch!, s, month);
          return {
            staff: staffView(s),
            payable_paise: sm.payable_paise,
            paid_paise: sm.paid_paise,
            pending_paise: sm.pending_paise,
            bonus_paise: sm.bonus_paise,
          };
        });

      const totals = {
        payable_paise: items.reduce((sum, i) => sum + i.payable_paise, 0),
        paid_paise: items.reduce((sum, i) => sum + i.paid_paise, 0),
        pending_paise: items.reduce((sum, i) => sum + i.pending_paise, 0),
        bonus_paise: items.reduce((sum, i) => sum + i.bonus_paise, 0),
      };

      return { month, items, totals };
    },
  },
];

/**
 * EP-STF-02, and a staff record made with a login (rule 22, D-149): a new row with the switches every new
 * row gets (BR-STU-18) and its activity row.
 */
export function createMockStaff(
  branch: BranchStore,
  user: Parameters<typeof appendBranchActivity>[1]['actor'],
  client: Parameters<typeof appendBranchActivity>[1]['client'],
  req: CreateStaffRequest,
): Staff {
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
    id: branch.nextStaffId++,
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
    // BR-STU-18 (D-136, D-139): stored on for every new row; they count once it is an instructor.
    permissions: INSTRUCTOR_DEFAULT_PERMISSIONS(),
  };
  branch.staff.push(staff);

  appendBranchActivity(branch, {
    actor: user,
    action: 'staff.create',
    entity: 'staff',
    entity_id: staff.id,
    summary: `Added staff member ${staff.name}`,
    after: { name: staff.name, designation: staff.designation },
    client,
  });

  return staff;
}
