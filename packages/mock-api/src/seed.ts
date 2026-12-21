import {
  addDays,
  todayIST,
  type AdminBranch,
  type AuditEntry,
  type ClassProgress,
  type ClassStatus,
  type Payment,
  type PaymentStatus,
  type Role,
  type SettingsResponse,
  type Staff,
  type Student,
  type StudentCategory,
  type StudentDocument,
  type StudentGender,
  type StudentSafety,
  type StudentStage,
  type StudentStatus,
  type Ref,
} from '@pulikkal/shared';
import type { MockDataSet } from './controls';
import type { StoredClassEntry } from './derive';

export interface StoredUser {
  id: number;
  email: string;
  name: string;
  role: Role;
  branch_id: number | null;
  branch_slug: string | null;
  staff_id: number | null;
  picture_url: string | null;
  active: boolean;
  last_login_at: string | null;
}

export interface BranchSeed {
  slug: string;
  name: string;
  code_prefix: string;
  students: Student[];
  staff: Staff[];
  settings: Required<SettingsResponse>;
  payments: Payment[];
  classLog: StoredClassEntry[];
  documents: StoredDocument[];
  activity: AuditEntry[];
  files: Map<string, Blob>;
  counters: {
    student: number;
    receipt: number;
  };
  nextStudentId: number;
  nextStaffId: number;
  nextPaymentId: number;
  nextClassEntryId: number;
  nextDocumentId: number;
  nextActivityId: number;
}

export interface StoredDocument extends StudentDocument {
  student_id: number;
  deleted_at: string | null;
}

export interface MockSeedData {
  branches: AdminBranch[];
  users: StoredUser[];
  adminAudit: AuditEntry[];
  branchStores: Record<string, BranchSeed>;
}

const SEED_TIMESTAMP = '2026-12-20T04:30:00Z';

function computePaymentStatus(totalFeePaise: number, paidPaise: number): PaymentStatus {
  if (totalFeePaise === 0) return 'no_fee';
  if (paidPaise === 0) return 'pending';
  if (paidPaise >= totalFeePaise) return 'paid';
  return 'partial';
}

function computeClassStatus(completed: number, total: number): ClassStatus {
  if (completed <= 0) return 'not_started';
  if (completed >= total) return 'completed';
  if (completed >= Math.floor(total * 0.8)) return 'almost';
  return 'in_progress';
}

function makeDefaultSettings(branchName: string, shortName: string): Required<SettingsResponse> {
  return {
    profile: {
      name: branchName,
      short_name: shortName,
      address: '',
      phone: '',
    },
    class_defaults: {
      total_classes: 25,
      hours_per_class: 4,
    },
    licence_classes: [
      {
        code: 'LMV',
        label: 'LMV (Car)',
        fee_licence_only_paise: 350000,
        fee_learning_paise: 950000,
        active: true,
      },
      {
        code: 'MCWG',
        label: 'MCWG (Two-wheeler)',
        fee_licence_only_paise: 280000,
        fee_learning_paise: 600000,
        active: true,
      },
      {
        code: 'LMV_MCWG',
        label: 'LMV + MCWG',
        fee_licence_only_paise: 450000,
        fee_learning_paise: 1050000,
        active: true,
      },
      {
        code: 'HEAVY',
        label: 'Heavy / Transport',
        fee_licence_only_paise: 650000,
        fee_learning_paise: 1400000,
        active: true,
      },
      {
        code: 'RENEWAL',
        label: 'Renewal',
        fee_licence_only_paise: 220000,
        fee_learning_paise: 0,
        active: true,
      },
    ],
    fee_reminder: {
      enabled: true,
      days_before: [7, 3, 1],
      send_time: '10:00',
    },
    safety_class: {
      default_name: 'Road Safety Class',
      default_place: '',
      reminders: [
        { days_before: 1, time: '18:00' },
        { days_before: 0, time: '07:00' },
      ],
    },
    welcome: {
      send_on_enrol: true,
      mock_test_link: 'https://play.google.com/store/apps/details?id=co.infotura.leads',
    },
    groups: {
      name_pattern: '{branch} {gender} {month} {year}',
      first_member_phone: '',
    },
  };
}

interface StudentSeedRow {
  id: number;
  name: string;
  category: StudentCategory;
  gender: StudentGender | null;
  licence_class: string;
  fee_paise: number;
  paid_paise: number;
  completed_classes: number | null;
  total_classes: number | null;
  instructor_id: number | null;
  enrol_date: string;
  learners_passed_on: string | null;
  test_date: string | null;
  stage: StudentStage;
  status?: StudentStatus;
  archived_at?: string | null;
  archived_reason?: string | null;
  wa_blocked?: boolean;
  wa_invalid?: boolean;
  group?: Ref | null;
  safety?: StudentSafety;
  whatsapp: string;
  licence_app_no?: string | null;
  notes?: string | null;
}

function buildBranchStudents(
  prefix: string,
  shortName: string,
  today: string,
  instructor1Name: string,
  instructor2Name: string,
): Student[] {
  const boysGroup: Ref = { id: 1, name: `${shortName} Boys Dec 2026` };
  const girlsGroup: Ref = { id: 2, name: `${shortName} Girls Dec 2026` };
  const noSafety: StudentSafety = { state: 'none', date: null };
  const tomorrowSafety: StudentSafety = { state: 'invited', date: addDays(today, 1) };

  const names =
    prefix === 'PLK'
      ? [
          'Aarav Nair',
          'Rahul Menon',
          'Ananya Krishnan',
          'Meera Varma',
          'Karthik Pillai',
          'Sneha Thomas',
          'Vishnu Raj',
          'Devika S',
          'Arjun Das',
          'Fathima Beevi',
          'Nikhil Babu',
          'Roshan Kumar',
        ]
      : [
          'Ashwin Nair',
          'Midhun Menon',
          'Lakshmi Krishnan',
          'Gopika Varma',
          'Sreejith Pillai',
          'Arya Thomas',
          'Adithyan Raj',
          'Neha S',
          'Sajin Das',
          'Aysha Beevi',
          'Jithin Babu',
          'Abhinav Kumar',
        ];

  const rows: StudentSeedRow[] = [
    {
      id: 1,
      name: names[0],
      category: 'learning',
      gender: 'male',
      licence_class: 'LMV',
      fee_paise: 1000000,
      paid_paise: 0,
      completed_classes: 0,
      total_classes: 25,
      instructor_id: 1,
      enrol_date: '2026-12-01',
      learners_passed_on: null,
      test_date: null,
      stage: 'enrolled',
      whatsapp: '9847011201',
    },
    {
      id: 2,
      name: names[1],
      category: 'learning',
      gender: 'male',
      licence_class: 'LMV',
      fee_paise: 1000000,
      paid_paise: 500000,
      completed_classes: 12,
      total_classes: 25,
      instructor_id: 1,
      enrol_date: '2026-10-15',
      learners_passed_on: '2026-12-05',
      test_date: null,
      stage: 'learners_passed',
      group: boysGroup,
      safety: tomorrowSafety,
      whatsapp: '9847011202',
    },
    {
      id: 3,
      name: names[2],
      category: 'learning',
      gender: 'female',
      licence_class: 'LMV',
      fee_paise: 950000,
      paid_paise: 950000,
      completed_classes: 24,
      total_classes: 25,
      instructor_id: 1,
      enrol_date: '2026-10-10',
      learners_passed_on: '2026-12-03',
      test_date: addDays(today, 3),
      stage: 'test_scheduled',
      group: girlsGroup,
      safety: tomorrowSafety,
      whatsapp: '9847011203',
    },
    {
      id: 4,
      name: names[3],
      category: 'learning',
      gender: 'female',
      licence_class: 'LMV',
      fee_paise: 950000,
      paid_paise: 400000,
      completed_classes: 25,
      total_classes: 25,
      instructor_id: 1,
      enrol_date: '2026-09-20',
      learners_passed_on: '2026-11-10',
      test_date: addDays(today, 7),
      stage: 'test_scheduled',
      group: girlsGroup,
      safety: { state: 'attended', date: '2026-12-13' },
      whatsapp: '9847011204',
    },
    {
      id: 5,
      name: names[4],
      category: 'licence_only',
      gender: 'male',
      licence_class: 'LMV',
      fee_paise: 350000,
      paid_paise: 0,
      completed_classes: null,
      total_classes: null,
      instructor_id: null,
      enrol_date: '2026-10-05',
      learners_passed_on: '2026-11-12',
      test_date: addDays(today, 1),
      stage: 'test_scheduled',
      whatsapp: '9847011205',
    },
    {
      id: 6,
      name: names[5],
      category: 'licence_only',
      gender: 'female',
      licence_class: 'LMV',
      fee_paise: 350000,
      paid_paise: 350000,
      completed_classes: null,
      total_classes: null,
      instructor_id: null,
      enrol_date: '2026-11-01',
      learners_passed_on: null,
      test_date: null,
      stage: 'enrolled',
      whatsapp: '9847011206',
    },
    {
      id: 7,
      name: names[6],
      category: 'learning',
      gender: 'male',
      licence_class: 'LMV_MCWG',
      fee_paise: 1050000,
      paid_paise: 200000,
      completed_classes: 5,
      total_classes: 25,
      instructor_id: 2,
      enrol_date: '2026-11-10',
      learners_passed_on: null,
      test_date: null,
      stage: 'enrolled',
      whatsapp: '9847011207',
    },
    {
      id: 8,
      name: names[7],
      category: 'learning',
      gender: null,
      licence_class: 'LMV',
      fee_paise: 950000,
      paid_paise: 0,
      completed_classes: 0,
      total_classes: 25,
      instructor_id: null,
      enrol_date: '2026-11-15',
      learners_passed_on: null,
      test_date: null,
      stage: 'enrolled',
      whatsapp: '9847011208',
    },
    {
      id: 9,
      name: names[8],
      category: 'licence_only',
      gender: 'male',
      licence_class: 'LMV',
      fee_paise: 350000,
      paid_paise: 200000,
      completed_classes: null,
      total_classes: null,
      instructor_id: null,
      enrol_date: '2026-09-01',
      learners_passed_on: null,
      test_date: null,
      stage: 'enrolled',
      status: 'archived',
      archived_at: '2026-11-20T05:00:00Z',
      archived_reason: 'Moved out of town',
      whatsapp: '9847011209',
    },
    {
      id: 10,
      name: names[9],
      category: 'learning',
      gender: 'female',
      licence_class: 'LMV',
      fee_paise: 950000,
      paid_paise: 100000,
      completed_classes: 3,
      total_classes: 25,
      instructor_id: 1,
      enrol_date: '2026-11-05',
      learners_passed_on: null,
      test_date: addDays(today, 3),
      stage: 'test_scheduled',
      wa_blocked: true,
      whatsapp: '9847011210',
    },
    {
      id: 11,
      name: names[10],
      category: 'licence_only',
      gender: 'male',
      licence_class: 'MCWG',
      fee_paise: 280000,
      paid_paise: 0,
      completed_classes: null,
      total_classes: null,
      instructor_id: null,
      enrol_date: '2026-11-25',
      learners_passed_on: null,
      test_date: null,
      stage: 'enrolled',
      wa_invalid: true,
      whatsapp: '9847011211',
    },
    {
      id: 12,
      name: names[11],
      category: 'learning',
      gender: 'male',
      licence_class: 'LMV',
      fee_paise: 1000000,
      paid_paise: 600000,
      completed_classes: 0,
      total_classes: 25,
      instructor_id: 1,
      enrol_date: '2026-12-01',
      learners_passed_on: null,
      test_date: null,
      stage: 'enrolled',
      whatsapp: '9847011212',
    },
  ];

  return rows.map((row) => {
    const classes: ClassProgress | null =
      row.category === 'learning' && row.total_classes !== null && row.completed_classes !== null
        ? {
            total_classes: row.total_classes,
            hours_per_class: 4,
            completed_classes: row.completed_classes,
            class_status: computeClassStatus(row.completed_classes, row.total_classes),
          }
        : null;

    const instructor: Ref | null =
      row.instructor_id === 1
        ? { id: 1, name: instructor1Name }
        : row.instructor_id === 2
          ? { id: 2, name: instructor2Name }
          : null;

    return {
      id: row.id,
      code: `${prefix}-${String(row.id).padStart(5, '0')}`,
      category: row.category,
      name: row.name,
      whatsapp: row.whatsapp,
      alt_phone: null,
      gender: row.gender,
      dob: null,
      address: null,
      licence_class: row.licence_class,
      licence_app_no: row.licence_app_no ?? null,
      stage: row.stage,
      enrol_date: row.enrol_date,
      learners_passed_on: row.learners_passed_on,
      test_date: row.test_date,
      instructor,
      money: {
        total_fee_paise: row.fee_paise,
        paid_paise: row.paid_paise,
        balance_paise: Math.max(0, row.fee_paise - row.paid_paise),
        payment_status: computePaymentStatus(row.fee_paise, row.paid_paise),
      },
      classes,
      wa_blocked: row.wa_blocked ?? false,
      wa_invalid: row.wa_invalid ?? false,
      notes: row.notes ?? null,
      status: row.status ?? 'active',
      archived_at: row.archived_at ?? null,
      archived_reason: row.archived_reason ?? null,
      group: row.group ?? null,
      safety: row.safety ?? noSafety,
      created_at: SEED_TIMESTAMP,
      created_by_name: 'Priya',
    };
  });
}

function buildBranchStaff(users: StoredUser[], branchId: number): Staff[] {
  const result: Staff[] = [];
  const usedIds = new Set<number>();

  for (const user of users) {
    if (user.branch_id === branchId && user.staff_id !== null) {
      usedIds.add(user.staff_id);
      result.push({
        id: user.staff_id,
        name: user.name,
        phone: branchId === 1 ? '9847000101' : '9847000201',
        designation: 'Instructor',
        is_instructor: true,
        monthly_salary_paise: 1800000,
        join_date: '2026-08-10',
        address: null,
        notes: null,
        user_id: user.id,
        active: true,
      });
    }
  }

  let sureshId = 2;
  while (usedIds.has(sureshId)) sureshId += 1;
  result.push({
    id: sureshId,
    name: 'Suresh',
    phone: branchId === 1 ? '9847000102' : '9847000202',
    designation: 'Instructor',
    is_instructor: true,
    monthly_salary_paise: 1600000,
    join_date: '2026-09-01',
    address: null,
    notes: null,
    user_id: null,
    active: true,
  });

  return result.sort((a, b) => a.id - b.id);
}

/**
 * Builds the three data sets of docs/17 §2.5 from docs/13 §2.
 */
export function buildSeedData(
  dataset: MockDataSet,
  clock: () => Date = () => new Date(SEED_TIMESTAMP),
): MockSeedData {
  const today = todayIST(clock());

  const branches: AdminBranch[] = [
    {
      id: 1,
      slug: 'pulikkal',
      name: 'Pulikkal Motor Driving School',
      code_prefix: 'PLK',
      db_binding: 'DB_BRANCH_PULIKKAL',
      r2_binding: 'FILES_PULIKKAL',
      wa_sender_id: dataset === 'empty' ? null : 1,
      active: true,
    },
    {
      id: 2,
      slug: 'branch2',
      name: 'Pulikkal Motor Driving School, Branch 2',
      code_prefix: 'PM2',
      db_binding: 'DB_BRANCH_BRANCH2',
      r2_binding: 'FILES_BRANCH2',
      wa_sender_id: null,
      active: true,
    },
  ];

  const users: StoredUser[] = [
    {
      id: 1,
      email: 'owner@test',
      name: 'Owner',
      role: 'super_admin',
      branch_id: null,
      branch_slug: null,
      staff_id: null,
      picture_url: null,
      active: true,
      last_login_at: null,
    },
    {
      id: 2,
      email: 'staff.a@test',
      name: 'Priya',
      role: 'staff',
      branch_id: 1,
      branch_slug: 'pulikkal',
      staff_id: null,
      picture_url: null,
      active: true,
      last_login_at: null,
    },
    {
      id: 3,
      email: 'instructor.a@test',
      name: 'Arun',
      role: 'instructor',
      branch_id: 1,
      branch_slug: 'pulikkal',
      staff_id: 1,
      picture_url: null,
      active: true,
      last_login_at: null,
    },
    {
      id: 4,
      email: 'staff.b@test',
      name: 'Branch 2 Staff',
      role: 'staff',
      branch_id: 2,
      branch_slug: 'branch2',
      staff_id: null,
      picture_url: null,
      active: true,
      last_login_at: null,
    },
    {
      id: 5,
      email: 'instructor.b@test',
      name: 'Branch 2 Instructor',
      role: 'instructor',
      branch_id: 2,
      branch_slug: 'branch2',
      staff_id: 1,
      picture_url: null,
      active: true,
      last_login_at: null,
    },
    {
      id: 6,
      email: 'inactive@test',
      name: 'Inactive Staff',
      role: 'staff',
      branch_id: 1,
      branch_slug: 'pulikkal',
      staff_id: null,
      picture_url: null,
      active: false,
      last_login_at: null,
    },
  ];

  const adminAudit: AuditEntry[] =
    dataset === 'empty'
      ? []
      : [
          {
            id: 1,
            at: SEED_TIMESTAMP,
            actor_name: 'Owner',
            actor_role: 'super_admin',
            action: 'branch.create',
            entity: 'branches',
            entity_id: 1,
            student: null,
            summary: 'Created branch Pulikkal Motor Driving School (PLK)',
            before: null,
            after: { slug: 'pulikkal', code_prefix: 'PLK' },
            client: 'web',
          },
          {
            id: 2,
            at: SEED_TIMESTAMP,
            actor_name: 'Owner',
            actor_role: 'super_admin',
            action: 'user.create',
            entity: 'users',
            entity_id: 2,
            student: null,
            summary: 'Added staff member Priya (staff.a@test) to pulikkal',
            before: null,
            after: { email: 'staff.a@test', role: 'staff', branch_slug: 'pulikkal' },
            client: 'web',
          },
        ];

  const pulikkalStaff = buildBranchStaff(users, 1);
  const branch2Staff = buildBranchStaff(users, 2);

  const pulikkalStudents =
    dataset === 'empty'
      ? []
      : buildBranchStudents('PLK', 'Pulikkal', today, pulikkalStaff[0].name, pulikkalStaff[1].name);
  const branch2Students =
    dataset === 'empty'
      ? []
      : buildBranchStudents('PM2', 'Branch 2', today, branch2Staff[0].name, branch2Staff[1].name);

  function buildLedgerSeeds(
    prefix: string,
    students: Student[],
  ): {
    payments: Payment[];
    classLog: StoredClassEntry[];
    nextPaymentId: number;
    nextClassEntryId: number;
    receiptCounter: number;
    activity: AuditEntry[];
    nextActivityId: number;
  } {
    const payments: Payment[] = [];
    const classLog: StoredClassEntry[] = [];
    let receiptCounter = 0;
    let nextPaymentId = 1;
    let nextClassEntryId = 1;

    const addPay = (
      student: Student,
      kind: 'payment' | 'refund',
      amount_paise: number,
      method: 'cash' | 'upi' | 'bank' | 'other',
      paid_on: string,
      note: string | null = null,
    ) => {
      receiptCounter += 1;
      payments.push({
        id: nextPaymentId++,
        kind,
        receipt_no: `${prefix}-R-${String(receiptCounter).padStart(6, '0')}`,
        student: { id: student.id, code: student.code, name: student.name, whatsapp: student.whatsapp },
        amount_paise,
        method,
        reference: method === 'upi' ? `UPI${String(receiptCounter).padStart(4, '0')}` : null,
        note,
        paid_on,
        opening: false,
        created_at: `${paid_on}T06:00:00Z`,
        created_by_name: 'Priya',
        voided_at: null,
        voided_by_name: null,
        void_reason: null,
      });
    };

    // Match docs/13 §2 exact paid totals:
    // A02: 5,000 (3,000 + 2,000) · A03: 9,500 · A04: 4,000 · A06: 3,500 · A07: 2,000 · A09: 2,000 · A10: 1,000 · A12: 8,000 - 2,000 refund
    for (const s of students) {
      if (s.id === 2) {
        addPay(s, 'payment', 300000, 'cash', addDays(today, -15));
        addPay(s, 'payment', 200000, 'upi', addDays(today, -5));
      } else if (s.id === 3) {
        addPay(s, 'payment', 950000, 'upi', addDays(today, -10));
      } else if (s.id === 4) {
        addPay(s, 'payment', 400000, 'cash', addDays(today, -12));
      } else if (s.id === 6) {
        addPay(s, 'payment', 350000, 'bank', addDays(today, -8));
      } else if (s.id === 7) {
        addPay(s, 'payment', 200000, 'cash', addDays(today, -6));
      } else if (s.id === 9) {
        addPay(s, 'payment', 200000, 'cash', addDays(today, -20));
      } else if (s.id === 10) {
        addPay(s, 'payment', 100000, 'upi', addDays(today, -4));
      } else if (s.id === 12) {
        addPay(s, 'payment', 800000, 'upi', addDays(today, -7));
        addPay(s, 'refund', 200000, 'cash', addDays(today, -2), 'Fee adjustment refund');
      }

      // Seed class history on past days matching docs/13 §2 counts (A02=12, A03=24, A04=25, A07=5, A10=3)
      const count = s.classes?.completed_classes ?? 0;
      for (let i = 1; i <= count; i += 1) {
        const daysAgo = Math.max(1, count - i + 1);
        const classDate = addDays(today, -daysAgo);
        classLog.push({
          id: nextClassEntryId++,
          student_id: s.id,
          kind: 'class',
          delta: 1,
          class_date: classDate,
          instructor: s.instructor ? { ...s.instructor } : null,
          note: null,
          created_at: `${classDate}T05:30:00Z`,
          created_by_name: s.instructor?.name ?? 'Priya',
          count_after: i,
        });
      }
    }

    const activity: AuditEntry[] =
      dataset === 'demo' && students.length >= 12
        ? [
            {
              id: 1,
              at: `${addDays(today, -2)}T06:00:00Z`,
              actor_name: 'Priya',
              actor_role: 'staff',
              action: 'payment.refund',
              entity: 'payments',
              entity_id: payments.length,
              student: {
                id: students[11].id,
                code: students[11].code,
                name: students[11].name,
                whatsapp: students[11].whatsapp,
              },
              summary: `Recorded refund for ${students[11].name}`,
              before: null,
              after: null,
              client: 'web',
            },
            {
              id: 2,
              at: `${addDays(today, -4)}T06:00:00Z`,
              actor_name: 'Priya',
              actor_role: 'staff',
              action: 'payment.create',
              entity: 'payments',
              entity_id: payments.length - 2,
              student: {
                id: students[9].id,
                code: students[9].code,
                name: students[9].name,
                whatsapp: students[9].whatsapp,
              },
              summary: `Recorded payment for ${students[9].name}`,
              before: null,
              after: null,
              client: 'web',
            },
          ]
        : [];

    return {
      payments,
      classLog,
      nextPaymentId,
      nextClassEntryId,
      receiptCounter,
      activity,
      nextActivityId: activity.length + 1,
    };
  }

  const pulikkalLedger = buildLedgerSeeds('PLK', pulikkalStudents);
  const branch2Ledger = buildLedgerSeeds('PM2', branch2Students);

  return {
    branches,
    users,
    adminAudit,
    branchStores: {
      pulikkal: {
        slug: 'pulikkal',
        name: 'Pulikkal Motor Driving School',
        code_prefix: 'PLK',
        students: pulikkalStudents,
        staff: pulikkalStaff,
        settings: makeDefaultSettings('Pulikkal Motor Driving School', 'Pulikkal'),
        payments: pulikkalLedger.payments,
        classLog: pulikkalLedger.classLog,
        documents: [],
        activity: pulikkalLedger.activity,
        files: new Map(),
        counters: {
          student: pulikkalStudents.length,
          receipt: pulikkalLedger.receiptCounter,
        },
        nextStudentId: pulikkalStudents.length + 1,
        nextStaffId: pulikkalStaff.length + 1,
        nextPaymentId: pulikkalLedger.nextPaymentId,
        nextClassEntryId: pulikkalLedger.nextClassEntryId,
        nextDocumentId: 1,
        nextActivityId: pulikkalLedger.nextActivityId,
      },
      branch2: {
        slug: 'branch2',
        name: 'Pulikkal Motor Driving School, Branch 2',
        code_prefix: 'PM2',
        students: branch2Students,
        staff: branch2Staff,
        settings: makeDefaultSettings('Pulikkal Motor Driving School, Branch 2', 'Branch 2'),
        payments: branch2Ledger.payments,
        classLog: branch2Ledger.classLog,
        documents: [],
        activity: branch2Ledger.activity,
        files: new Map(),
        counters: {
          student: branch2Students.length,
          receipt: branch2Ledger.receiptCounter,
        },
        nextStudentId: branch2Students.length + 1,
        nextStaffId: branch2Staff.length + 1,
        nextPaymentId: branch2Ledger.nextPaymentId,
        nextClassEntryId: branch2Ledger.nextClassEntryId,
        nextDocumentId: 1,
        nextActivityId: branch2Ledger.nextActivityId,
      },
    },
  };
}

export function createEmptyBranchStore(branch: {
  slug: string;
  name: string;
  code_prefix: string;
}): BranchSeed {
  return {
    slug: branch.slug,
    name: branch.name,
    code_prefix: branch.code_prefix,
    students: [],
    staff: [],
    settings: makeDefaultSettings(branch.name, branch.slug),
    payments: [],
    classLog: [],
    documents: [],
    activity: [],
    files: new Map(),
    counters: {
      student: 0,
      receipt: 0,
    },
    nextStudentId: 1,
    nextStaffId: 1,
    nextPaymentId: 1,
    nextClassEntryId: 1,
    nextDocumentId: 1,
    nextActivityId: 1,
  };
}
