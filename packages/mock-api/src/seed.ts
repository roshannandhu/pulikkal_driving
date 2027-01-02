import {
  addDays,
  categoryHasClasses,
  categoryHasLicence,
  formatTemplateValues,
  isPastStudent,
  renderTemplate,
  TEMPLATE_DEFAULTS,
  todayIST,
  variablesFor,
  type AdminBranch,
  type AuditEntry,
  type CashHandover,
  type Category,
  type ClassProgress,
  type ClassStatus,
  type GroupAddError,
  type GroupGender,
  type GroupMemberSource,
  type GroupWaStatus,
  type InstructorPermissions,
  type Job,
  type OutboxItem,
  type Payment,
  type PaymentStatus,
  type PendingCollection,
  type PendingStudent,
  type Ref,
  type Reminder,
  type Role,
  type SafetyClassStatus,
  type Sender,
  type SettingsResponse,
  type Staff,
  type Student,
  type StudentCategory,
  type StudentGender,
  type StudentSafety,
  type StudentStage,
  type StudentStatus,
  type TemplateKind,
  type Transaction,
  type VehicleLog,
  type WaTemplate,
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
  // D-115. The mock keeps the sample password as plain text; the real API stores a hash.
  username?: string | null;
  password?: string | null;
  failed_logins?: number;
  locked_until?: number | null;
  // D-121: the password was set by the admin and the person has not chosen their own yet.
  must_change_password?: boolean;
  // The one open reset link of this user (single use, 30 minutes).
  reset_token?: string | null;
  reset_expires?: number | null;
  // D-131: the one open emailed sign-in code of this user (the mock's is always MOCK_LOGIN_CODE).
  login_code_expires?: number | null;
  login_code_tries?: number;
}

// Every sample user signs in with this password and the part of the email before "@" as user ID.
export const SAMPLE_PASSWORD = 'pulikkal123';

export interface StoredSender extends Sender {
  link_started_at: number | null;
}

export interface StoredGroup {
  id: number;
  name: string;
  gender: GroupGender;
  start_date: string;
  end_date: string;
  wa_status: GroupWaStatus;
  invite_link: string | null;
  wa_error: string | null;
  // D-113: when "Check who joined" last read the group.
  members_checked_at: string | null;
  archived: boolean;
  created_at: string;
}

export interface StoredGroupMember {
  id: number;
  group_id: number;
  student_id: number;
  source: GroupMemberSource;
  added_at: string;
  added_by_name: string;
  invite_sent_at: string | null;
  wa_added_at: string | null;
  // D-103: a direct add is queued (settled 5 seconds later, docs/17 section 2.3), and why the last one failed.
  add_queued_at: string | null;
  add_error: GroupAddError | null;
}

export interface StoredSafetyClass {
  id: number;
  name: string;
  class_date: string;
  start_time: string;
  place: string | null;
  note: string | null;
  reminders: Reminder[];
  status: SafetyClassStatus;
  copied_from_id: number | null;
  // D-143, BR-SAF-10: the WhatsApp groups the class tells. Ids are only added, never taken off.
  group_ids: number[];
}

export interface StoredAttendance {
  class_id: number;
  student_id: number;
  status: 'invited' | 'present' | 'absent';
  marked_at: string | null;
  marked_by_name: string | null;
}

// `group_name` is not stored: it is looked up when a row is read (D-143).
export interface StoredOutboxItem extends Omit<OutboxItem, 'group_name'> {
  related_type?: string | null;
  related_id?: number | null;
  // D-143: kept only on the first Road Safety message to a group (docs/06 section 3.1), so that a group
  // gets it once for a class. The mock keeps no other key.
  dedupe_key?: string;
}

// A stored paperwork job. Paid and balance are added up from its linked rows when read (BR-JOB-03).
export type StoredJob = Omit<Job, 'paid_paise' | 'balance_paise'>;

// The stored settings. `enrol_options` is built for an instructor's answer and never stored (BR-STU-19).
export type BranchSettings = Required<Omit<SettingsResponse, 'enrol_options'>>;

export interface BranchSeed {
  slug: string;
  name: string;
  code_prefix: string;
  students: Student[];
  staff: Staff[];
  settings: BranchSettings;
  groups: StoredGroup[];
  groupMembers: StoredGroupMember[];
  safetyClasses: StoredSafetyClass[];
  attendance: StoredAttendance[];
  lastRemindedOn: Map<number, string>;
  payments: Payment[];
  cashHandovers: CashHandover[];
  // D-133: the collections of instructors that wait for approval, and the decided ones.
  pendingCollections: StoredPendingCollection[];
  // D-136: the students added by instructors that wait for approval, and the decided ones.
  pendingStudents: PendingStudent[];
  categories: Category[];
  transactions: Transaction[];
  // D-110, D-108. The money of both is in `transactions`, as linked rows.
  vehicleLogs: VehicleLog[];
  jobs: StoredJob[];
  salaryOverrides: Map<string, { payable_paise: number; note: string | null }>;
  classLog: StoredClassEntry[];
  activity: AuditEntry[];
  templates: WaTemplate[];
  outbox: StoredOutboxItem[];
  files: Map<string, Blob>;
  counters: {
    student: number;
    receipt: number;
  };
  nextVehicleLogId: number;
  nextJobId: number;
  nextStudentId: number;
  nextStaffId: number;
  nextGroupId: number;
  nextGroupMemberId: number;
  nextSafetyClassId: number;
  nextPaymentId: number;
  nextHandoverId: number;
  nextPendingCollectionId: number;
  nextPendingStudentId: number;
  nextCategoryId: number;
  nextTransactionId: number;
  nextClassEntryId: number;
  nextActivityId: number;
  nextOutboxId: number;
}

/** A collection request as the mock keeps it; `balance_paise` is worked out when it is read. */
export type StoredPendingCollection = Omit<PendingCollection, 'balance_paise'>;

export interface MockSeedData {
  branches: AdminBranch[];
  users: StoredUser[];
  senders: StoredSender[];
  adminAudit: AuditEntry[];
  branchStores: Record<string, BranchSeed>;
}

const SEED_TIMESTAMP = '2026-12-20T04:30:00Z';
// One business day before the test clock (docs/13 section 1). A04's link was sent "yesterday", so that
// "Bring in" on the test day can send it again (T-E2E-33); a link sent today is skipped (BR-GRP-06).
const SEED_YESTERDAY = '2026-12-19T04:30:00Z';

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

function makeDefaultSettings(branchName: string, shortName: string): BranchSettings {
  return {
    profile: {
      name: branchName,
      short_name: shortName,
      address: '',
      phone: '',
    },
    class_defaults: {
      road_classes: 25,
      ground_classes: 5,
      hours_per_class: 4,
    },
    licence_classes: [
      {
        code: 'LMV',
        label: 'LMV (Car)',
        fee_learning_licence_paise: 950000,
        fee_learning_paise: 700000,
        fee_licence_only_paise: 350000,
        extra_class_fee_paise: 50000,
        retest_fee_paise: 70000,
        reissue_fee_paise: 60000,
        active: true,
      },
      {
        code: 'MCWG',
        label: 'MCWG (Two-wheeler)',
        fee_learning_licence_paise: 600000,
        fee_learning_paise: 400000,
        fee_licence_only_paise: 280000,
        extra_class_fee_paise: 30000,
        retest_fee_paise: 50000,
        reissue_fee_paise: 60000,
        active: true,
      },
      {
        code: 'LMV_MCWG',
        label: 'LMV + MCWG',
        fee_learning_licence_paise: 1050000,
        fee_learning_paise: 800000,
        fee_licence_only_paise: 450000,
        extra_class_fee_paise: 50000,
        retest_fee_paise: 120000,
        reissue_fee_paise: 60000,
        active: true,
      },
      {
        code: 'HEAVY',
        label: 'Heavy / Transport',
        fee_learning_licence_paise: 1400000,
        fee_learning_paise: 1000000,
        fee_licence_only_paise: 650000,
        extra_class_fee_paise: 80000,
        retest_fee_paise: 100000,
        reissue_fee_paise: 60000,
        active: true,
      },
      {
        code: 'RENEWAL',
        label: 'Renewal',
        fee_learning_licence_paise: 0,
        fee_learning_paise: 0,
        fee_licence_only_paise: 220000,
        extra_class_fee_paise: 0,
        retest_fee_paise: 0,
        reissue_fee_paise: 0,
        active: true,
      },
    ],
    fee_reminder: {
      enabled: true,
      days_before: [7, 3, 1],
      send_time: '10:00',
    },
    // BR-WA-63, D-107. The mock has no scheduler: the setting is only saved and read back.
    test_reminder: {
      enabled: true,
      send_time: '18:00',
    },
    safety_class: {
      default_name: 'Road Safety Class',
      default_place: '',
      // D-143: one reminder; with the first message a class tells its groups twice.
      reminders: [{ days_before: 1, time: '18:00' }],
    },
    welcome: {
      send_on_enrol: true,
      mock_test_link: 'https://play.google.com/store/apps/details?id=co.infotura.leads',
    },
    groups: {
      name_pattern: '{branch} {gender} {month} {year}',
      // D-129: the daily "Check who joined" is off until V-21 is proved. The mock never runs it (docs/17 §2.3).
      auto_check: false,
    },
    // No QR picture until F14B-S02 sets the demo one (D-073).
    payment_qr: { file_key: null },
    // D-110: empty until the branch types its vehicles. The test seed fills `pulikkal` (docs/13 section 2).
    vehicles: [],
    // D-108: the default kinds of docs/03 section 3.1 (fees are placeholders).
    paperwork_kinds: [
      { code: 'OWNERSHIP', label: 'Ownership change', fee_paise: 150000, active: true },
      { code: 'RC', label: 'RC work', fee_paise: 100000, active: true },
      { code: 'HP', label: 'HP (hypothecation)', fee_paise: 100000, active: true },
      { code: 'LIC_RENEWAL', label: 'Licence renewal', fee_paise: 80000, active: true },
      { code: 'BRAKE', label: 'Brake', fee_paise: 50000, active: true },
      { code: 'FITNESS', label: 'Fitness', fee_paise: 100000, active: true },
    ],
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
  learners_test_date?: string | null;
  learners_passed_on: string | null;
  test_date: string | null;
  stage: StudentStage;
  status?: StudentStatus;
  archived_at?: string | null;
  archived_reason?: string | null;
  wa_blocked?: boolean;
  wa_invalid?: boolean;
  safety?: StudentSafety;
  whatsapp: string;
  licence_no?: string | null;
  licence_issued_on?: string | null;
  discount_paise?: number;
  discount_reason?: string | null;
  notes?: string | null;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function buildBranchStudents(
  prefix: string,
  today: string,
  instructor1Name: string,
  instructor2Name: string,
): Student[] {
  const noSafety: StudentSafety = { state: 'none', date: null };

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
          'Sandra Joseph',
          'Midhun Raj',
          'Faisal Ahmed',
          'Gayathri Menon',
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
          'Teena Paul',
          'Kiran Das',
          'Rashid Ali',
          'Haritha Nair',
        ];

  const rows: StudentSeedRow[] = [
    {
      id: 1,
      name: names[0],
      category: 'learning_licence',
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
      category: 'learning_licence',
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
      whatsapp: '9847011202',
    },
    {
      id: 3,
      name: names[2],
      category: 'learning_licence',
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
      whatsapp: '9847011203',
    },
    {
      id: 4,
      name: names[3],
      category: 'learning_licence',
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
      category: 'learning_licence',
      gender: 'male',
      licence_class: 'LMV_MCWG',
      fee_paise: 1050000,
      paid_paise: 200000,
      completed_classes: 5,
      total_classes: 25,
      instructor_id: 2,
      enrol_date: '2026-11-10',
      learners_test_date: addDays(today, 5),
      learners_passed_on: null,
      test_date: null,
      stage: 'learners_applied',
      whatsapp: '9847011207',
    },
    {
      id: 8,
      name: names[7],
      category: 'learning_licence',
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
      category: 'learning_licence',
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
      category: 'learning_licence',
      gender: 'male',
      licence_class: 'LMV',
      fee_paise: 1000000,
      paid_paise: 600000,
      completed_classes: 0,
      total_classes: 25,
      instructor_id: 1,
      enrol_date: '2026-12-01',
      learners_test_date: addDays(today, 1),
      learners_passed_on: null,
      test_date: null,
      stage: 'learners_applied',
      whatsapp: '9847011212',
    },
    {
      id: 13,
      name: names[12],
      category: 'learning',
      gender: 'female',
      licence_class: 'LMV',
      fee_paise: 650000,
      paid_paise: 0,
      completed_classes: 0,
      total_classes: 25,
      instructor_id: 1,
      enrol_date: '2026-12-10',
      learners_passed_on: null,
      test_date: null,
      stage: 'enrolled',
      discount_paise: 50000,
      discount_reason: 'Family discount',
      whatsapp: '9847011213',
    },
    {
      id: 14,
      name: names[13],
      category: 'learning_licence',
      gender: 'male',
      licence_class: 'LMV',
      fee_paise: 950000,
      paid_paise: 950000,
      completed_classes: 25,
      total_classes: 25,
      instructor_id: 1,
      enrol_date: '2026-07-20',
      learners_passed_on: '2026-08-02',
      test_date: '2026-09-20',
      stage: 'licence_issued',
      licence_no: 'KL1020260001234',
      licence_issued_on: '2026-10-05',
      whatsapp: '9847011214',
    },
    {
      id: 15,
      name: names[14],
      category: 'licence_only',
      gender: 'female',
      licence_class: 'LMV',
      fee_paise: 350000,
      paid_paise: 350000,
      completed_classes: null,
      total_classes: null,
      instructor_id: null,
      enrol_date: '2026-05-10',
      learners_passed_on: '2026-06-01',
      test_date: '2026-07-15',
      stage: 'licence_issued',
      licence_no: 'KL1020260000777',
      licence_issued_on: '2026-08-01',
      whatsapp: '9847011215',
    },
    {
      id: 16,
      name: names[15],
      category: 'learning',
      gender: 'male',
      licence_class: 'LMV',
      fee_paise: 700000,
      paid_paise: 700000,
      completed_classes: 25,
      total_classes: 25,
      instructor_id: 1,
      enrol_date: '2026-09-01',
      learners_passed_on: null,
      test_date: null,
      stage: 'enrolled',
      whatsapp: '9847011216',
    },
  ];

  return rows.map((row) => {
    const classes: ClassProgress | null =
      categoryHasClasses(row.category) && row.total_classes !== null && row.completed_classes !== null
        ? {
            total_classes: row.total_classes,
            hours_per_class: 4,
            completed_classes: row.completed_classes,
            // D-147: the seed students keep their classes as road classes.
            ground_total: 0,
            ground_completed: 0,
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
      // docs/13 §2 (D-105): every student has a date of birth except A08, who stands for a student
      // imported before D-105; every student whose type has a licence has an application number
      // except A11. The values themselves are sample values.
      dob: row.id === 8 ? null : `${1996 + (row.id % 11)}-${pad2((row.id * 5) % 12 + 1)}-${pad2((row.id * 7) % 28 + 1)}`,
      address: null,
      licence_class: row.licence_class,
      licence_app_no:
        categoryHasLicence(row.category) && row.id !== 11 ? `2026${100000 + row.id}` : null,
      stage: row.stage,
      enrol_date: row.enrol_date,
      learners_test_date: row.learners_test_date ?? null,
      learners_passed_on: row.learners_passed_on,
      test_date: row.test_date,
      instructor,
      licence_no: row.licence_no ?? null,
      licence_issued_on: row.licence_issued_on ?? null,
      money: {
        total_fee_paise: row.fee_paise,
        paid_paise: row.paid_paise,
        balance_paise: Math.max(0, row.fee_paise - row.paid_paise),
        payment_status: computePaymentStatus(row.fee_paise, row.paid_paise),
      },
      discount_paise: row.discount_paise ?? 0,
      discount_reason: row.discount_reason ?? null,
      classes,
      past: isPastStudent({ category: row.category, stage: row.stage, classes }),
      wa_blocked: row.wa_blocked ?? false,
      wa_invalid: row.wa_invalid ?? false,
      notes: row.notes ?? null,
      status: row.status ?? 'active',
      archived_at: row.archived_at ?? null,
      archived_reason: row.archived_reason ?? null,
      group: null,
      safety: row.safety ?? noSafety,
      created_at: SEED_TIMESTAMP,
      created_by_name: 'Priya',
    };
  });
}

// docs/13 §2: Arun has every instructor switch on, Suresh has every one off (BR-STU-18).
const ALL_PERMISSIONS_ON = (): InstructorPermissions => ({
  collect_fees: true,
  add_extra_classes: true,
  add_students: ['learning_licence', 'learning', 'licence_only'],
});
const ALL_PERMISSIONS_OFF = (): InstructorPermissions => ({
  collect_fees: false,
  add_extra_classes: false,
  add_students: [],
});

function buildBranchStaff(users: StoredUser[], branchId: number): Staff[] {
  const result: Staff[] = [];
  const usedIds = new Set<number>();

  for (const user of users) {
    if (user.branch_id === branchId && user.staff_id !== null && user.role === 'vehicle_incharge') {
      // docs/13 section 2: Ravi, a driver; a staff row that is not an instructor (D-109).
      usedIds.add(user.staff_id);
      result.push({
        id: user.staff_id,
        name: user.name,
        phone: '9847000110',
        designation: 'Driver',
        is_instructor: false,
        monthly_salary_paise: 1500000,
        join_date: '2026-06-01',
        address: null,
        notes: null,
        user_id: user.id,
        active: true,
        permissions: ALL_PERMISSIONS_OFF(),
      });
    } else if (user.branch_id === branchId && user.staff_id !== null && user.role === 'instructor') {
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
        permissions: ALL_PERMISSIONS_ON(),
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
    permissions: ALL_PERMISSIONS_OFF(),
  });

  return result.sort((a, b) => a.id - b.id);
}

/**
 * Builds the three data sets of docs/17 §2.5 from docs/13 §2.
 */
function makeDefaultCategories(): Category[] {
  return [
    { id: 1, name: 'Salary', type: 'expense', system_key: 'salary', active: true, sort_order: 1 },
    { id: 2, name: 'Petrol', type: 'expense', system_key: 'petrol', active: true, sort_order: 2 },
    // A system category since D-110: the other expenses of a vehicle log entry are written here.
    { id: 3, name: 'Vehicle maintenance', type: 'expense', system_key: 'vehicle', active: true, sort_order: 3 },
    { id: 4, name: 'Rent', type: 'expense', system_key: null, active: true, sort_order: 4 },
    { id: 5, name: 'Electricity', type: 'expense', system_key: null, active: true, sort_order: 5 },
    { id: 6, name: 'Office expenses', type: 'expense', system_key: null, active: true, sort_order: 6 },
    { id: 7, name: 'Insurance', type: 'expense', system_key: null, active: true, sort_order: 7 },
    { id: 8, name: 'RTO and government fees', type: 'expense', system_key: null, active: true, sort_order: 8 },
    { id: 9, name: 'Marketing', type: 'expense', system_key: null, active: true, sort_order: 9 },
    { id: 10, name: 'Other expense', type: 'expense', system_key: null, active: true, sort_order: 10 },
    { id: 11, name: 'Other income', type: 'income', system_key: null, active: true, sort_order: 1 },
    // D-108: the payments of paperwork jobs, written only through the job endpoints.
    { id: 12, name: 'Paperwork', type: 'income', system_key: 'paperwork', active: true, sort_order: 2 },
  ];
}

function prevMonthOf(month: string): string {
  const [yStr, mStr] = month.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  if (m === 1) return `${y - 1}-12`;
  return `${y}-${String(m - 1).padStart(2, '0')}`;
}

/** The three vehicles of docs/13 section 2 (D-110). */
function makeSeedVehicles(): BranchSettings['vehicles'] {
  return [
    { vehicle_no: 'KL10AB1234', label: 'Swift', fuel: 'petrol', active: true },
    { vehicle_no: 'KL10CD5678', label: 'Bolero', fuel: 'diesel', active: true },
    { vehicle_no: 'KL10EF9012', label: 'Old Alto', fuel: 'petrol', active: false },
  ];
}

/**
 * The vehicle log entries L01 to L08 and the paperwork jobs J01 to J06 of docs/13 section 2, with
 * their linked money rows (D-108, D-110). Entry Lnn has id nn and job Jnn has id nn. The linked rows
 * are the only `transactions` rows of the seed: five expense rows (one cancelled with L03) and six
 * income rows (one cancelled). Every date is counted back from today.
 */
function makeVehicleAndJobSeed(
  categories: Category[],
  today: string,
  staff: Staff[],
  vehicles: BranchSettings['vehicles'],
  firstTransactionId: number,
): { vehicleLogs: VehicleLog[]; jobs: StoredJob[]; transactions: Transaction[] } {
  const category = (key: Category['system_key']) => categories.find((c) => c.system_key === key)!;
  const petrol = category('petrol');
  const maintenance = category('vehicle');
  const paperwork = category('paperwork');
  const ravi = staff.find((s) => s.name === 'Ravi')!;
  const suresh = staff.find((s) => s.name === 'Suresh')!;
  const day = (back: number) => addDays(today, -back);
  const cancelled = (date: string) => ({
    voided_at: `${date}T12:30:00Z`,
    voided_by_name: 'Priya',
    void_reason: 'Entered twice',
  });

  const transactions: Transaction[] = [];
  const money = (
    cat: Category,
    amount_paise: number,
    txn_date: string,
    method: Transaction['method'],
    created_by_name: string,
    link: NonNullable<Transaction['link']>,
    extra: Partial<Transaction> = {},
  ): void => {
    transactions.push({
      id: firstTransactionId + transactions.length,
      type: cat.type,
      category: { ...cat },
      amount_paise,
      txn_date,
      method,
      note: null,
      bill_key: null,
      staff: null,
      salary_kind: null,
      salary_month: null,
      vehicle_no: null,
      litres_milli: null,
      odometer_km: null,
      station: null,
      created_at: `${txn_date}T12:00:00Z`,
      created_by_name,
      updated_at: null,
      voided_at: null,
      voided_by_name: null,
      void_reason: null,
      link,
      ...extra,
    });
  };

  type Fuel = { amount_paise: number; litres_milli: number; method: Transaction['method'] };
  const logRows: [
    back: number,
    vehicle_no: string,
    driver: Staff,
    start_km: number,
    end_km: number,
    fuel: Fuel | null,
    other: { amount_paise: number; note: string; method: Transaction['method'] } | null,
    isCancelled: boolean,
  ][] = [
    [7, 'KL10AB1234', ravi, 45000, 45040, { amount_paise: 100000, litres_milli: 10000, method: 'cash' }, null, false],
    [6, 'KL10AB1234', ravi, 45040, 45080, null, null, false],
    [5, 'KL10AB1234', ravi, 45080, 45120, { amount_paise: 50000, litres_milli: 5000, method: 'cash' }, null, true],
    [4, 'KL10AB1234', ravi, 45120, 45160, { amount_paise: 105000, litres_milli: 10500, method: 'upi' }, null, false],
    [3, 'KL10AB1234', ravi, 45160, 45200, null, null, false],
    [2, 'KL10AB1234', ravi, 45200, 45240, null, { amount_paise: 35000, note: 'Puncture repair', method: 'cash' }, false],
    [1, 'KL10AB1234', ravi, 45240, 45280, null, null, false],
    // Another driver's entry, written in Suresh's name, for the "own entries only" cases.
    [1, 'KL10CD5678', suresh, 82000, 82060, { amount_paise: 180000, litres_milli: 20000, method: 'cash' }, null, false],
  ];
  const vehicleLogs: VehicleLog[] = logRows.map(
    ([back, vehicle_no, driver, start_km, end_km, fuel, other, isCancelled], index) => {
      const id = index + 1;
      const log_date = day(back);
      const vehicle = vehicles.find((v) => v.vehicle_no === vehicle_no)!;
      const voided = isCancelled ? cancelled(log_date) : {};
      const link = { kind: 'vehicle_log' as const, id };
      if (fuel) {
        money(petrol, fuel.amount_paise, log_date, fuel.method, driver.name, link, {
          vehicle_no,
          litres_milli: fuel.litres_milli,
          odometer_km: end_km,
          ...voided,
        });
      }
      if (other) {
        money(maintenance, other.amount_paise, log_date, other.method, driver.name, link, {
          note: other.note,
          ...voided,
        });
      }
      return {
        id,
        log_date,
        vehicle: { vehicle_no, label: vehicle.label },
        driver: { id: driver.id, name: driver.name },
        start_km,
        end_km,
        km: end_km - start_km,
        fuel: vehicle.fuel,
        fuel_entry: fuel ? { ...fuel, station: null } : null,
        other_expenses: other ? [other] : [],
        total_paise: (fuel?.amount_paise ?? 0) + (other?.amount_paise ?? 0),
        note: null,
        created_at: `${log_date}T12:00:00Z`,
        created_by_name: driver.name,
        voided_at: null,
        voided_by_name: null,
        void_reason: null,
        ...voided,
      };
    },
  );

  type Paid = [amount_paise: number, method: Transaction['method'], back: number, isCancelled?: boolean];
  const jobRows: [
    customer_name: string,
    vehicle_no: string | null,
    kind: string,
    back: number,
    agreed_fee_paise: number,
    payments: Paid[],
    status: StoredJob['status'],
  ][] = [
    ['Anil Kumar', 'KL10AA1111', 'OWNERSHIP', 1, 150000, [], 'received'],
    ['Beena Thomas', 'KL10BB2222', 'RC', 5, 100000, [[50000, 'cash', 5]], 'submitted'],
    ['Faisal K', 'KL10CC3333', 'HP', 6, 100000, [[100000, 'upi', 4]], 'finished'],
    ['Gopi Nair', null, 'LIC_RENEWAL', 8, 80000, [[80000, 'cash', 6]], 'delivered'],
    ['Hari Das', 'KL10DD4444', 'FITNESS', 3, 100000, [[20000, 'cash', 3]], 'cancelled'],
    ['Jaya Menon', 'KL10EE5555', 'BRAKE', 4, 50000, [[30000, 'cash', 2], [20000, 'upi', 2, true]], 'delivered'],
  ];
  const jobs: StoredJob[] = jobRows.map(
    ([customer_name, vehicle_no, kind, back, agreed_fee_paise, payments, status], index) => {
      const id = index + 1;
      for (const [amount_paise, method, paidBack, isCancelled] of payments) {
        const date = day(paidBack);
        money(paperwork, amount_paise, date, method, 'Priya', { kind: 'job', id }, isCancelled ? cancelled(date) : {});
      }
      return {
        id,
        customer_name,
        phone: `98470001${String(id).padStart(2, '0')}`,
        vehicle_no,
        kind,
        agreed_fee_paise,
        status,
        cancel_reason: status === 'cancelled' ? 'Customer took the papers back' : null,
        received_on: day(back),
        note: null,
        created_at: `${day(back)}T06:00:00Z`,
        created_by_name: 'Priya',
        updated_at: null,
      };
    },
  );

  return { vehicleLogs, jobs, transactions };
}

function makeDemoTransactions(
  categories: Category[],
  today: string,
  staff: Staff[],
): Transaction[] {
  const monthPrefix = today.slice(0, 7);
  const prevMonthPrefix = prevMonthOf(monthPrefix);
  const arun = staff.find((s) => s.id === 1) ?? null;
  const suresh = staff.find((s) => s.id === 2) ?? null;
  const byId = new Map(categories.map((c) => [c.id, c]));
  const base = (
    id: number,
    catId: number,
    amount_paise: number,
    dateStr: string,
    method: 'cash' | 'upi' | 'bank' | 'other',
    note: string,
    extra?: Partial<Transaction>,
  ): Transaction => {
    const cat = byId.get(catId)!;
    return {
      id,
      type: cat.type,
      category: { ...cat },
      amount_paise,
      txn_date: dateStr,
      method,
      note,
      bill_key: null,
      staff: null,
      salary_kind: null,
      salary_month: null,
      vehicle_no: null,
      litres_milli: null,
      odometer_km: null,
      station: null,
      created_at: `${dateStr}T06:00:00Z`,
      created_by_name: 'Priya',
      updated_at: null,
      voided_at: null,
      voided_by_name: null,
      void_reason: null,
      link: null,
      ...extra,
    };
  };

  const list: Transaction[] = [
    base(1, 3, 240000, `${monthPrefix}-03`, 'cash', 'Brake pad service'),
    base(2, 4, 1500000, `${monthPrefix}-01`, 'bank', 'Office rent'),
    base(3, 5, 185000, `${monthPrefix}-05`, 'upi', 'Electricity bill'),
    base(4, 6, 95000, `${monthPrefix}-06`, 'cash', 'Printer paper and pens'),
    base(5, 7, 450000, `${monthPrefix}-07`, 'bank', 'Insurance renewal'),
    base(6, 8, 120000, `${monthPrefix}-08`, 'upi', 'RTO form fees'),
    base(7, 9, 300000, `${monthPrefix}-09`, 'upi', 'Local newspaper ad'),
    base(8, 10, 60000, `${monthPrefix}-10`, 'cash', 'Tea and water'),
    base(9, 2, 150000, `${monthPrefix}-04`, 'upi', 'Morning refill', {
      vehicle_no: 'KL10AB1234',
      litres_milli: 14500,
      odometer_km: 12200,
      station: 'HP Pump',
    }),
    base(10, 2, 180000, `${monthPrefix}-12`, 'upi', 'Full tank', {
      vehicle_no: 'KL10AB1234',
      litres_milli: 17400,
      odometer_km: 12450,
      station: 'IndianOil Pump',
    }),
    base(11, 11, 250000, `${monthPrefix}-11`, 'cash', 'Photocopy and form charges'),
  ];

  if (arun) {
    list.push(
      base(12, 1, 500000, `${monthPrefix}-05`, 'cash', 'Advance', {
        staff: { id: arun.id, name: arun.name },
        salary_kind: 'advance',
        salary_month: monthPrefix,
      }),
    );
  }
  if (suresh) {
    list.push(
      base(13, 1, suresh.monthly_salary_paise, `${prevMonthPrefix}-28`, 'bank', 'Full salary', {
        staff: { id: suresh.id, name: suresh.name },
        salary_kind: 'salary',
        salary_month: prevMonthPrefix,
      }),
    );
  }

  return list;
}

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
    // D-109: the Vehicle In-charge, linked to Ravi's staff row. `branch2` has none.
    {
      id: 7,
      email: 'vehicle.a@test',
      name: 'Ravi',
      role: 'vehicle_incharge',
      branch_id: 1,
      branch_slug: 'pulikkal',
      staff_id: 3,
      picture_url: null,
      active: true,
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
      : buildBranchStudents('PLK', today, pulikkalStaff[0].name, pulikkalStaff[1].name);
  const branch2Students =
    dataset === 'empty'
      ? []
      : buildBranchStudents('PM2', today, branch2Staff[0].name, branch2Staff[1].name);

  const pulikkalSafetyClasses: StoredSafetyClass[] =
    dataset === 'empty'
      ? []
      : [
          {
            id: 1,
            name: 'Road Safety Class',
            class_date: '2026-12-13',
            start_time: '09:00',
            place: 'Main Hall',
            note: null,
            reminders: [],
            status: 'done',
            copied_from_id: null,
            group_ids: [],
          },
          {
            id: 2,
            name: 'Road Safety Class',
            class_date: addDays(today, 1),
            start_time: '09:00',
            place: 'Main Hall',
            note: null,
            reminders: [
              { days_before: 1, time: '18:00' },
              { days_before: 0, time: '07:00' },
            ],
            status: 'scheduled',
            copied_from_id: null,
            // D-143: the Boys and Girls groups of the seed are the groups this class tells.
            group_ids: [1, 2],
          },
        ];

  const pulikkalAttendance: StoredAttendance[] =
    dataset === 'empty'
      ? []
      : [
          {
            class_id: 1,
            student_id: 4,
            status: 'present',
            marked_at: '2026-12-13T05:00:00Z',
            marked_by_name: 'Priya',
          },
          {
            class_id: 1,
            student_id: 3,
            status: 'absent',
            marked_at: '2026-12-13T05:00:00Z',
            marked_by_name: 'Priya',
          },
          {
            class_id: 2,
            student_id: 2,
            status: 'invited',
            marked_at: null,
            marked_by_name: null,
          },
          {
            class_id: 2,
            student_id: 3,
            status: 'invited',
            marked_at: null,
            marked_by_name: null,
          },
        ];

  // docs/13 §2 seed: batch period 2026-12-01 to 2026-12-31 in pulikkal only.
  const pulikkalGroups: StoredGroup[] =
    dataset === 'empty'
      ? []
      : [
          {
            id: 1,
            name: 'Pulikkal Boys Dec 2026',
            gender: 'male',
            start_date: '2026-12-01',
            end_date: '2026-12-31',
            wa_status: 'manual',
            invite_link: 'https://chat.whatsapp.com/pulikkal-boys-dec-2026',
            wa_error: null,
            members_checked_at: null,
            archived: false,
            created_at: SEED_TIMESTAMP,
          },
          {
            id: 2,
            name: 'Pulikkal Girls Dec 2026',
            gender: 'female',
            start_date: '2026-12-01',
            end_date: '2026-12-31',
            wa_status: 'manual',
            invite_link: 'https://chat.whatsapp.com/pulikkal-girls-dec-2026',
            wa_error: null,
            members_checked_at: null,
            archived: false,
            created_at: SEED_TIMESTAMP,
          },
        ];
  const pulikkalGroupMembers: StoredGroupMember[] =
    dataset === 'empty'
      ? []
      : [
          {
            id: 1,
            group_id: 1,
            student_id: 2,
            source: 'learners_passed',
            added_at: SEED_TIMESTAMP,
            added_by_name: 'Priya',
            invite_sent_at: SEED_TIMESTAMP,
            wa_added_at: SEED_TIMESTAMP,
            add_queued_at: null,
            add_error: null,
          },
          {
            id: 2,
            group_id: 2,
            student_id: 3,
            source: 'learners_passed',
            added_at: SEED_TIMESTAMP,
            added_by_name: 'Priya',
            invite_sent_at: null,
            wa_added_at: SEED_TIMESTAMP,
            add_queued_at: null,
            add_error: null,
          },
          {
            id: 3,
            group_id: 2,
            student_id: 4,
            source: 'manual',
            added_at: SEED_TIMESTAMP,
            added_by_name: 'Priya',
            invite_sent_at: SEED_YESTERDAY,
            wa_added_at: null,
            add_queued_at: null,
            add_error: null,
          },
          {
            // Marked Do not message, so the software does not add this student or send the link
            // (BR-GRP-04 step 2): staff add them by hand. This is the member that raises the alert
            // GROUP_TO_ADD.
            id: 4,
            group_id: 2,
            student_id: 10,
            source: 'manual',
            added_at: SEED_TIMESTAMP,
            added_by_name: 'Priya',
            invite_sent_at: null,
            wa_added_at: null,
            add_queued_at: null,
            add_error: null,
          },
          // `demo` only (the `seed` data set is exactly docs/13 §2): a girl put in the Boys group by hand
          // after the warning was confirmed, sent the link and not joined. She shows the red "Wrong group"
          // mark and raises the alert GROUP_WRONG_GENDER (BR-GRP-05, BR-GRP-17, D-129).
          ...(dataset === 'demo'
            ? [
                {
                  id: 5,
                  group_id: 1,
                  student_id: 13,
                  source: 'manual' as const,
                  added_at: SEED_TIMESTAMP,
                  added_by_name: 'Priya',
                  invite_sent_at: SEED_TIMESTAMP,
                  wa_added_at: null,
                  add_queued_at: null,
                  add_error: null,
                },
              ]
            : []),
        ];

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
        collected_by: null,
        handed_over_on: null,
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
      } else if (s.id === 14) {
        addPay(s, 'payment', 950000, 'upi', addDays(today, -80));
      } else if (s.id === 15) {
        addPay(s, 'payment', 350000, 'cash', addDays(today, -120));
      } else if (s.id === 16) {
        addPay(s, 'payment', 700000, 'upi', addDays(today, -50));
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
          class_type: 'road',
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

  const TEMPLATE_KINDS = Object.keys(TEMPLATE_DEFAULTS) as TemplateKind[];
  function makeDefaultTemplates(): WaTemplate[] {
    return TEMPLATE_KINDS.map((kind) => ({
      kind,
      body: TEMPLATE_DEFAULTS[kind],
      enabled: true,
      variables: variablesFor(kind),
      updated_at: null,
      updated_by_name: null,
    }));
  }

  function makeDemoOutbox(
    prefix: string,
    branchName: string,
    students: Student[],
    groups: StoredGroup[],
  ): StoredOutboxItem[] {
    if (dataset !== 'demo' || students.length < 5) return [];
    const nowIso = clock().toISOString();
    const s1 = students[0];
    const s2 = students[1];
    const s3 = students[2];
    const s4 = students[3];
    const s5 = students[4];
    const rows: Array<{
      kind: string;
      status: OutboxItem['status'];
      target_type: 'phone' | 'group';
      target: string;
      student: Student | null;
      body: string;
      priority: number;
      attempts: number;
      last_error: string | null;
      sent_at: string | null;
      delivered_at: string | null;
    }> = [
      {
        kind: 'welcome',
        status: 'pending',
        target_type: 'phone',
        target: s1.whatsapp,
        student: s1,
        body: renderTemplate(
          TEMPLATE_DEFAULTS.welcome,
          formatTemplateValues({
            student_name: s1.name,
            student_code: s1.code,
            branch_name: branchName,
            branch_phone: '9847000000',
            total_fee_paise: s1.money.total_fee_paise,
            total_paid_paise: s1.money.paid_paise,
            balance_paise: s1.money.balance_paise,
            mock_test_link: 'https://play.google.com/store/apps/details?id=co.infotura.leads',
          }),
        ),
        priority: 2,
        attempts: 0,
        last_error: null,
        sent_at: null,
        delivered_at: null,
      },
      {
        kind: 'payment_received',
        status: 'leased',
        target_type: 'phone',
        target: s2.whatsapp,
        student: s2,
        body: renderTemplate(
          TEMPLATE_DEFAULTS.payment_received,
          formatTemplateValues({
            student_name: s2.name,
            student_code: s2.code,
            branch_name: branchName,
            branch_phone: '9847000000',
            amount_paise: 200000,
            receipt_no: `${prefix}-R-000002`,
            paid_on: addDays(today, -5),
            method: 'upi',
            total_fee_paise: s2.money.total_fee_paise,
            total_paid_paise: s2.money.paid_paise,
            balance_paise: s2.money.balance_paise,
          }),
        ),
        priority: 1,
        attempts: 1,
        last_error: null,
        sent_at: null,
        delivered_at: null,
      },
      {
        kind: 'payment_received',
        status: 'sent',
        target_type: 'phone',
        target: s3.whatsapp,
        student: s3,
        body: renderTemplate(
          TEMPLATE_DEFAULTS.payment_received,
          formatTemplateValues({
            student_name: s3.name,
            student_code: s3.code,
            branch_name: branchName,
            branch_phone: '9847000000',
            amount_paise: 950000,
            receipt_no: `${prefix}-R-000003`,
            paid_on: addDays(today, -10),
            method: 'upi',
            total_fee_paise: s3.money.total_fee_paise,
            total_paid_paise: s3.money.paid_paise,
            balance_paise: s3.money.balance_paise,
          }),
        ),
        priority: 1,
        attempts: 1,
        last_error: null,
        sent_at: nowIso,
        delivered_at: nowIso,
      },
      {
        kind: 'fee_reminder',
        status: 'sent_manual',
        target_type: 'phone',
        target: s4.whatsapp,
        student: s4,
        body: renderTemplate(
          TEMPLATE_DEFAULTS.fee_reminder,
          formatTemplateValues({
            student_name: s4.name,
            student_code: s4.code,
            branch_name: branchName,
            branch_phone: '9847000000',
            test_date: s4.test_date,
            balance_paise: s4.money.balance_paise,
          }),
        ),
        priority: 4,
        attempts: 1,
        last_error: null,
        sent_at: nowIso,
        delivered_at: null,
      },
      {
        kind: 'fee_reminder',
        status: 'failed',
        target_type: 'phone',
        target: s5.whatsapp,
        student: s5,
        body: renderTemplate(
          TEMPLATE_DEFAULTS.fee_reminder,
          formatTemplateValues({
            student_name: s5.name,
            student_code: s5.code,
            branch_name: branchName,
            branch_phone: '9847000000',
            test_date: s5.test_date,
            balance_paise: s5.money.balance_paise,
          }),
        ),
        priority: 4,
        attempts: 2,
        last_error: 'Temporary connection drop',
        sent_at: null,
        delivered_at: null,
      },
      // D-107: the mock has no scheduler, so one stored message of each test reminder (docs/17 §2.5):
      // to the student with a learner's test tomorrow and to the one with a driving test tomorrow.
      ...students
        .filter((s) => s.learners_test_date === addDays(today, 1))
        .slice(0, 1)
        .map((s) => ({
          kind: 'learners_test_reminder',
          status: 'sent' as const,
          target_type: 'phone' as const,
          target: s.whatsapp,
          student: s,
          body: renderTemplate(
            TEMPLATE_DEFAULTS.learners_test_reminder,
            formatTemplateValues({
              student_name: s.name,
              student_code: s.code,
              branch_name: branchName,
              branch_phone: '9847000000',
              learners_test_date: s.learners_test_date,
            }),
          ),
          priority: 3,
          attempts: 1,
          last_error: null,
          sent_at: nowIso,
          delivered_at: nowIso,
        })),
      {
        kind: 'driving_test_reminder',
        status: 'sent',
        target_type: 'phone',
        target: s5.whatsapp,
        student: s5,
        body: renderTemplate(
          TEMPLATE_DEFAULTS.driving_test_reminder,
          formatTemplateValues({
            student_name: s5.name,
            student_code: s5.code,
            branch_name: branchName,
            branch_phone: '9847000000',
            test_date: s5.test_date,
          }),
        ),
        priority: 3,
        attempts: 1,
        last_error: null,
        sent_at: nowIso,
        delivered_at: nowIso,
      },
      {
        // D-143: a Road Safety message is posted in a group of the class, by its link, and has no student.
        kind: 'safety_class_reminder',
        status: 'expired',
        target_type: 'group',
        target: groups[0]?.invite_link ?? `${prefix}-group-1@g.us`,
        student: null,
        body: renderTemplate(
          TEMPLATE_DEFAULTS.safety_class_reminder,
          formatTemplateValues({
            branch_name: branchName,
            class_name: 'Road Safety Class',
            class_date: addDays(today, -1),
            class_time: '09:00',
            class_place: 'Main Hall',
          }),
        ),
        priority: 3,
        attempts: 1,
        last_error: 'Class already started',
        sent_at: null,
        delivered_at: null,
      },
      {
        kind: 'group_invite',
        status: 'cancelled',
        target_type: 'phone',
        target: s2.whatsapp,
        student: s2,
        body: renderTemplate(
          TEMPLATE_DEFAULTS.group_invite,
          formatTemplateValues({
            student_name: s2.name,
            branch_name: branchName,
            group_name: `${prefix} Boys Dec 2026`,
            group_link: 'https://chat.whatsapp.com/mock-invite',
          }),
        ),
        priority: 2,
        attempts: 0,
        last_error: null,
        sent_at: null,
        delivered_at: null,
      },
      {
        kind: 'welcome',
        status: 'skipped',
        target_type: 'phone',
        target: s1.whatsapp,
        student: s1,
        body: renderTemplate(
          TEMPLATE_DEFAULTS.welcome,
          formatTemplateValues({
            student_name: s1.name,
            student_code: s1.code,
            branch_name: branchName,
            branch_phone: '9847000000',
            total_fee_paise: s1.money.total_fee_paise,
            total_paid_paise: s1.money.paid_paise,
            balance_paise: s1.money.balance_paise,
            mock_test_link: '',
          }),
        ),
        priority: 2,
        attempts: 0,
        last_error: 'Do not message enabled',
        sent_at: null,
        delivered_at: null,
      },
    ];

    return rows.map((r, i) => ({
      id: i + 1,
      uid: `${prefix.toLowerCase()}-msg-${i + 1}`,
      template_kind: r.kind,
      target_type: r.target_type,
      target: r.target,
      student: r.student
        ? {
            id: r.student.id,
            code: r.student.code,
            name: r.student.name,
            whatsapp: r.student.whatsapp,
          }
        : null,
      body: r.body,
      priority: r.priority,
      status: r.status,
      attempts: r.attempts,
      last_error: r.last_error,
      send_after: nowIso,
      expires_at: null,
      sent_at: r.sent_at,
      delivered_at: r.delivered_at,
      created_at: nowIso,
      created_by_name: 'Priya',
      manual_link:
        r.target_type === 'phone'
          ? `https://wa.me/91${r.target}?text=${encodeURIComponent(r.body)}`
          : null,
      ...(r.kind === 'safety_class_reminder' && r.status === 'expired'
        ? { related_type: 'safety_class', related_id: 2 }
        : {}),
    }));
  }

  const senders: StoredSender[] =
    dataset === 'empty'
      ? []
      : [
          {
            id: 1,
            label: 'Test number',
            phone: '919847000001',
            status: 'connected',
            desired: 'idle',
            link_method: 'qr',
            qr_payload: null,
            pairing_code: null,
            link_expires_at: null,
            last_seen_at: SEED_TIMESTAMP,
            connected_at: SEED_TIMESTAMP,
            last_error: null,
            per_hour: 30,
            per_day: 150,
            gap_min_s: 10,
            gap_max_s: 30,
            send_from_min: 480,
            send_to_min: 1260,
            autopause_failures: 5,
            consecutive_failures: 0,
            paused: false,
            paused_reason: null,
            sent_this_hour: dataset === 'demo' ? 4 : 0,
            sent_today: dataset === 'demo' ? 28 : 0,
            // BR-WA-52, D-103: 20 direct adds to groups a day at first.
            adds_per_day: 20,
            added_today: dataset === 'demo' ? 3 : 0,
            branches: [],
            link_started_at: null,
          },
          ...(dataset === 'demo'
            ? [
                {
                  id: 2,
                  label: 'Spare number',
                  phone: null,
                  status: 'unlinked' as const,
                  desired: 'idle' as const,
                  link_method: null,
                  qr_payload: null,
                  pairing_code: null,
                  link_expires_at: null,
                  last_seen_at: null,
                  connected_at: null,
                  last_error: null,
                  per_hour: 30,
                  per_day: 150,
                  gap_min_s: 10,
                  gap_max_s: 30,
                  send_from_min: 480,
                  send_to_min: 1260,
                  autopause_failures: 5,
                  consecutive_failures: 0,
                  paused: false,
                  paused_reason: null,
                  sent_this_hour: 0,
                  sent_today: 0,
                  adds_per_day: 20,
                  added_today: 0,
                  branches: [],
                  link_started_at: null,
                },
              ]
            : []),
        ];

  const SAMPLE_UPI_QR_KEY = 'payment_qr/2026/12/sample-qr.png';
  const SAMPLE_UPI_QR_PNG_B64 =
    'iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAUUlEQVR4nGP4TyJg+P//v6CwBDJClsaUgmpAVoGmAY2N0IBMoilCJsm1gTQ/kBxKmADT6XASpw249JBlA1ZP47MBM+wI24AZcdS2gTQ/kBRKAB5j/7T9V/m7AAAAAElFTkSuQmCC';

  function makeSampleQrBlob(): Blob {
    const binary = globalThis.atob(SAMPLE_UPI_QR_PNG_B64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: 'image/png' });
  }

  function addDemoInstructorCollections(
    prefix: string,
    branchName: string,
    students: Student[],
    staff: Staff[],
    ledger: ReturnType<typeof buildLedgerSeeds>,
    outbox: StoredOutboxItem[],
  ): {
    cashHandovers: CashHandover[];
    nextHandoverId: number;
    pendingCollections: StoredPendingCollection[];
  } {
    if (dataset !== 'demo' || students.length < 4 || staff.length < 1) {
      return { cashHandovers: [], nextHandoverId: 1, pendingCollections: [] };
    }
    const inst = staff.find((s) => s.is_instructor) ?? staff[0];
    const a02 = students.find((s) => s.id === 2);
    const a04 = students.find((s) => s.id === 4);
    if (!a02 || !a04) return { cashHandovers: [], nextHandoverId: 1, pendingCollections: [] };

    const addColl = (
      student: Student,
      amount_paise: number,
      method: 'cash' | 'upi',
      paid_on: string,
      handed_over_on: string | null,
      reference: string | null,
    ) => {
      ledger.receiptCounter += 1;
      const receipt_no = `${prefix}-R-${String(ledger.receiptCounter).padStart(6, '0')}`;
      ledger.payments.unshift({
        id: ledger.nextPaymentId++,
        kind: 'payment',
        receipt_no,
        student: { id: student.id, code: student.code, name: student.name, whatsapp: student.whatsapp },
        amount_paise,
        method,
        reference,
        note: null,
        paid_on,
        opening: false,
        created_at: `${paid_on}T09:00:00Z`,
        created_by_name: inst.name,
        voided_at: null,
        voided_by_name: null,
        void_reason: null,
        collected_by: { id: inst.id, name: inst.name },
        handed_over_on,
      });

      const body = renderTemplate(
        TEMPLATE_DEFAULTS.payment_received,
        formatTemplateValues({
          student_name: student.name,
          student_code: student.code,
          branch_name: branchName,
          branch_phone: '9847000000',
          amount_paise,
          receipt_no,
          paid_on,
          method,
          total_fee_paise: student.money.total_fee_paise,
          total_paid_paise: student.money.paid_paise,
          balance_paise: student.money.balance_paise,
        }),
      );
      const nextMsgId = outbox.length + 1;
      outbox.push({
        id: nextMsgId,
        uid: `${prefix.toLowerCase()}-coll-msg-${nextMsgId}`,
        template_kind: 'payment_received',
        target_type: 'phone',
        target: student.whatsapp,
        student: { id: student.id, code: student.code, name: student.name, whatsapp: student.whatsapp },
        body,
        priority: 1,
        status: 'sent',
        attempts: 1,
        last_error: null,
        send_after: `${paid_on}T09:00:00Z`,
        expires_at: null,
        sent_at: `${paid_on}T09:01:00Z`,
        delivered_at: `${paid_on}T09:01:00Z`,
        created_at: `${paid_on}T09:00:00Z`,
        created_by_name: inst.name,
        manual_link: `https://wa.me/91${student.whatsapp}?text=${encodeURIComponent(body)}`,
      });
    };

    // docs/17 §2.5 (D-073): ₹2,000 cash 3 days ago (handed in yesterday), ₹1,000 cash yesterday (still with instructor), ₹500 UPI today
    addColl(a02, 200000, 'cash', addDays(today, -3), addDays(today, -1), null);
    addColl(a02, 100000, 'cash', addDays(today, -1), null, null);
    addColl(a04, 50000, 'upi', today, null, 'UPI-DEMO-01');

    const cashHandovers: CashHandover[] = [
      {
        id: 1,
        instructor: { id: inst.id, name: inst.name },
        amount_paise: 200000,
        count: 1,
        received_on: addDays(today, -1),
        note: 'Handed in at office',
        created_at: `${addDays(today, -1)}T11:00:00Z`,
        created_by_name: 'Priya',
        deleted_paise: 0,
      },
    ];
    // docs/17 §2.5 (D-133): in `pulikkal` two requests of the instructor wait, for two own students whose
    // balance holds them: ₹1,000 in cash asked yesterday and ₹500 by UPI asked today. `branch2` has none.
    const pendingCollections: StoredPendingCollection[] = [];
    if (prefix === 'PLK') {
      const paidBy = (id: number) =>
        ledger.payments
          .filter((p) => p.student.id === id && p.voided_at === null)
          .reduce((sum, p) => sum + (p.kind === 'payment' ? p.amount_paise : -p.amount_paise), 0);
      const waiting: [number, 'cash' | 'upi', string, string | null][] = [
        [100000, 'cash', `${addDays(today, -1)}T10:30:00Z`, null],
        [50000, 'upi', `${today}T04:00:00Z`, 'UPI-DEMO-02'],
      ];
      const own = students.filter(
        (s) =>
          s.instructor?.id === inst.id &&
          s.status === 'active' &&
          !s.past &&
          categoryHasClasses(s.category),
      );
      for (const [amount_paise, method, requested_at, reference] of waiting) {
        const student = own.find(
          (s) =>
            !pendingCollections.some((c) => c.student.id === s.id) &&
            s.money.total_fee_paise - paidBy(s.id) >= amount_paise,
        );
        if (!student) continue;
        const id = pendingCollections.length + 1;
        pendingCollections.push({
          id,
          uid: `${prefix.toLowerCase()}-pc-${id}`,
          student: { id: student.id, code: student.code, name: student.name, whatsapp: student.whatsapp },
          instructor: { id: inst.id, name: inst.name },
          amount_paise,
          method,
          reference,
          requested_at,
          status: 'pending',
          decided_at: null,
          decided_by_name: null,
          reject_reason: null,
          payment: null,
        });
      }
    }
    return { cashHandovers, nextHandoverId: 2, pendingCollections };
  }

  const pulikkalOutbox = makeDemoOutbox(
    'PLK',
    'Pulikkal Motor Driving School',
    pulikkalStudents,
    pulikkalGroups,
  );
  const branch2Outbox = makeDemoOutbox(
    'PM2',
    'Pulikkal Motor Driving School, Branch 2',
    branch2Students,
    [],
  );

  // docs/17 §2.5 (D-136): in `pulikkal` Arun has added one student who waits for approval, sent yesterday: a
  // Learning + Licence boy, LMV, with ₹1,000 taken in cash. The `seed` data set has none (docs/13 §2).
  function demoPendingStudents(staff: Staff[]): PendingStudent[] {
    const inst = staff.find((x) => x.is_instructor && x.user_id !== null);
    if (dataset !== 'demo' || !inst) return [];
    const yesterday = addDays(today, -1);
    return [
      {
        id: 1,
        uid: 'plk-ps-1',
        instructor: { id: inst.id, name: inst.name },
        requested_at: `${yesterday}T09:15:00Z`,
        form: {
          category: 'learning_licence',
          name: 'Nikhil Raj',
          whatsapp: '9847011950',
          gender: 'male',
          dob: '2005-03-11',
          licence_class: 'LMV',
          enrol_date: yesterday,
          address: 'Kizhisseri, Malappuram',
          notes: 'Wants evening classes.',
          payment: { amount_paise: 100000, method: 'cash' },
        },
        status: 'pending',
        decided_at: null,
        decided_by_name: null,
        reject_reason: null,
        student: null,
      },
    ];
  }
  const pulikkalPendingStudents = demoPendingStudents(pulikkalStaff);

  const pulikkalHandovers = addDemoInstructorCollections(
    'PLK',
    'Pulikkal Motor Driving School',
    pulikkalStudents,
    pulikkalStaff,
    pulikkalLedger,
    pulikkalOutbox,
  );
  const branch2Handovers = addDemoInstructorCollections(
    'PM2',
    'Pulikkal Motor Driving School, Branch 2',
    branch2Students,
    branch2Staff,
    branch2Ledger,
    branch2Outbox,
  );

  const pulikkalSettings = makeDefaultSettings('Pulikkal Motor Driving School', 'Pulikkal');
  const pulikkalFiles = new Map<string, Blob>();
  if (dataset === 'demo') {
    pulikkalFiles.set(SAMPLE_UPI_QR_KEY, makeSampleQrBlob());
    pulikkalSettings.payment_qr = { file_key: SAMPLE_UPI_QR_KEY };
  }

  const pulikkalCategories = makeDefaultCategories();
  const branch2Categories = makeDefaultCategories();
  const pulikkalDemoTransactions =
    dataset === 'demo' ? makeDemoTransactions(pulikkalCategories, today, pulikkalStaff) : [];
  // D-108, D-110: vehicles, the week of entries and the six jobs, in `pulikkal` only. `empty` has none.
  // The demo rows keep their ids; the linked rows of the seed follow them.
  if (dataset !== 'empty') pulikkalSettings.vehicles = makeSeedVehicles();
  const pulikkalRegister =
    dataset === 'empty'
      ? { vehicleLogs: [], jobs: [], transactions: [] }
      : makeVehicleAndJobSeed(
          pulikkalCategories,
          today,
          pulikkalStaff,
          pulikkalSettings.vehicles,
          pulikkalDemoTransactions.length + 1,
        );
  const pulikkalTransactions = [...pulikkalDemoTransactions, ...pulikkalRegister.transactions];
  const branch2Transactions =
    dataset === 'demo' ? makeDemoTransactions(branch2Categories, today, branch2Staff) : [];

  return {
    branches,
    users,
    senders,
    adminAudit,
    branchStores: {
      pulikkal: {
        slug: 'pulikkal',
        name: 'Pulikkal Motor Driving School',
        code_prefix: 'PLK',
        students: pulikkalStudents,
        staff: pulikkalStaff,
        settings: pulikkalSettings,
        groups: pulikkalGroups,
        groupMembers: pulikkalGroupMembers,
        safetyClasses: pulikkalSafetyClasses,
        attendance: pulikkalAttendance,
        lastRemindedOn: new Map(),
        payments: pulikkalLedger.payments,
        cashHandovers: pulikkalHandovers.cashHandovers,
        pendingCollections: pulikkalHandovers.pendingCollections,
        pendingStudents: pulikkalPendingStudents,
        categories: pulikkalCategories,
        transactions: pulikkalTransactions,
        vehicleLogs: pulikkalRegister.vehicleLogs,
        jobs: pulikkalRegister.jobs,
        salaryOverrides: new Map(),
        classLog: pulikkalLedger.classLog,
        activity: pulikkalLedger.activity,
        templates: makeDefaultTemplates(),
        outbox: pulikkalOutbox,
        files: pulikkalFiles,
        counters: {
          student: pulikkalStudents.length,
          receipt: pulikkalLedger.receiptCounter,
        },
        nextVehicleLogId: pulikkalRegister.vehicleLogs.length + 1,
        nextJobId: pulikkalRegister.jobs.length + 1,
        nextStudentId: pulikkalStudents.length + 1,
        nextStaffId: pulikkalStaff.length + 1,
        nextGroupId: pulikkalGroups.length + 1,
        nextGroupMemberId: pulikkalGroupMembers.length + 1,
        nextSafetyClassId: pulikkalSafetyClasses.length + 1,
        nextPaymentId: pulikkalLedger.nextPaymentId,
        nextHandoverId: pulikkalHandovers.nextHandoverId,
        nextPendingCollectionId: pulikkalHandovers.pendingCollections.length + 1,
        nextPendingStudentId: pulikkalPendingStudents.length + 1,
        nextCategoryId: pulikkalCategories.length + 1,
        nextTransactionId: pulikkalTransactions.length + 1,
        nextClassEntryId: pulikkalLedger.nextClassEntryId,
        nextActivityId: pulikkalLedger.nextActivityId,
        nextOutboxId: pulikkalOutbox.length + 1,
      },
      branch2: {
        slug: 'branch2',
        name: 'Pulikkal Motor Driving School, Branch 2',
        code_prefix: 'PM2',
        students: branch2Students,
        staff: branch2Staff,
        settings: makeDefaultSettings('Pulikkal Motor Driving School, Branch 2', 'Branch 2'),
        groups: [],
        groupMembers: [],
        safetyClasses: [],
        attendance: [],
        lastRemindedOn: new Map(),
        payments: branch2Ledger.payments,
        cashHandovers: branch2Handovers.cashHandovers,
        pendingCollections: branch2Handovers.pendingCollections,
        pendingStudents: [],
        categories: branch2Categories,
        transactions: branch2Transactions,
        vehicleLogs: [],
        jobs: [],
        salaryOverrides: new Map(),
        classLog: branch2Ledger.classLog,
        activity: branch2Ledger.activity,
        templates: makeDefaultTemplates(),
        outbox: branch2Outbox,
        files: new Map(),
        counters: {
          student: branch2Students.length,
          receipt: branch2Ledger.receiptCounter,
        },
        nextVehicleLogId: 1,
        nextJobId: 1,
        nextStudentId: branch2Students.length + 1,
        nextStaffId: branch2Staff.length + 1,
        nextGroupId: 1,
        nextGroupMemberId: 1,
        nextSafetyClassId: 1,
        nextPaymentId: branch2Ledger.nextPaymentId,
        nextHandoverId: branch2Handovers.nextHandoverId,
        nextPendingCollectionId: branch2Handovers.pendingCollections.length + 1,
        nextPendingStudentId: 1,
        nextCategoryId: branch2Categories.length + 1,
        nextTransactionId: branch2Transactions.length + 1,
        nextClassEntryId: branch2Ledger.nextClassEntryId,
        nextActivityId: branch2Ledger.nextActivityId,
        nextOutboxId: branch2Outbox.length + 1,
      },
    },
  };
}

export function createEmptyBranchStore(branch: {
  slug: string;
  name: string;
  code_prefix: string;
}): BranchSeed {
  const TEMPLATE_KINDS = Object.keys(TEMPLATE_DEFAULTS) as TemplateKind[];
  const categories = makeDefaultCategories();
  return {
    slug: branch.slug,
    name: branch.name,
    code_prefix: branch.code_prefix,
    students: [],
    staff: [],
    settings: makeDefaultSettings(branch.name, branch.slug),
    groups: [],
    groupMembers: [],
    safetyClasses: [],
    attendance: [],
    lastRemindedOn: new Map(),
    payments: [],
    cashHandovers: [],
    pendingCollections: [],
    pendingStudents: [],
    categories,
    transactions: [],
    vehicleLogs: [],
    jobs: [],
    salaryOverrides: new Map(),
    classLog: [],
    activity: [],
    templates: TEMPLATE_KINDS.map((kind) => ({
      kind,
      body: TEMPLATE_DEFAULTS[kind],
      enabled: true,
      variables: variablesFor(kind),
      updated_at: null,
      updated_by_name: null,
    })),
    outbox: [],
    files: new Map(),
    counters: {
      student: 0,
      receipt: 0,
    },
    nextVehicleLogId: 1,
    nextJobId: 1,
    nextStudentId: 1,
    nextStaffId: 1,
    nextGroupId: 1,
    nextGroupMemberId: 1,
    nextSafetyClassId: 1,
    nextPaymentId: 1,
    nextHandoverId: 1,
    nextPendingCollectionId: 1,
    nextPendingStudentId: 1,
    nextCategoryId: categories.length + 1,
    nextTransactionId: 1,
    nextClassEntryId: 1,
    nextActivityId: 1,
    nextOutboxId: 1,
  };
}
