import { integer, primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const settings = sqliteTable('settings', {
  key: text('key').primaryKey(),
  value_json: text('value_json').notNull(),
  updated_at: text('updated_at').notNull(),
  updated_by: integer('updated_by'),
  updated_by_name: text('updated_by_name'),
});

export const counters = sqliteTable('counters', {
  name: text('name').primaryKey(),
  value: integer('value').notNull(),
});

export const idempotencyKeys = sqliteTable('idempotency_keys', {
  key: text('key').primaryKey(),
  route: text('route').notNull(),
  user_id: integer('user_id').notNull(),
  ref_uid: text('ref_uid'),
  summary_json: text('summary_json'),
  created_at: text('created_at').notNull(),
});

export const staff = sqliteTable('staff', {
  id: integer('id').primaryKey(),
  uid: text('uid').notNull(),
  name: text('name').notNull(),
  phone: text('phone').notNull(),
  designation: text('designation').notNull(),
  is_instructor: integer('is_instructor').notNull().default(0),
  can_collect_fees: integer('can_collect_fees').notNull().default(0),
  can_add_extra_classes: integer('can_add_extra_classes').notNull().default(0),
  can_add_learning_licence: integer('can_add_learning_licence').notNull().default(0),
  can_add_learning: integer('can_add_learning').notNull().default(0),
  can_add_licence_only: integer('can_add_licence_only').notNull().default(0),
  monthly_salary_paise: integer('monthly_salary_paise').notNull().default(0),
  join_date: text('join_date'),
  address: text('address'),
  notes: text('notes'),
  user_id: integer('user_id'),
  active: integer('active').notNull().default(1),
  created_at: text('created_at').notNull(),
  created_by: integer('created_by').notNull(),
  created_by_name: text('created_by_name').notNull(),
  updated_at: text('updated_at'),
});

export const students = sqliteTable('students', {
  id: integer('id').primaryKey(),
  uid: text('uid').notNull(),
  code: text('code').notNull(),
  category: text('category').notNull(),
  name: text('name').notNull(),
  whatsapp: text('whatsapp').notNull(),
  alt_phone: text('alt_phone'),
  gender: text('gender'),
  dob: text('dob'),
  address: text('address'),
  licence_class: text('licence_class').notNull(),
  licence_app_no: text('licence_app_no'),
  stage: text('stage').notNull().default('enrolled'),
  enrol_date: text('enrol_date').notNull(),
  learners_test_date: text('learners_test_date'),
  learners_passed_on: text('learners_passed_on'),
  test_date: text('test_date'),
  licence_no: text('licence_no'),
  licence_issued_on: text('licence_issued_on'),
  instructor_staff_id: integer('instructor_staff_id'),
  total_fee_paise: integer('total_fee_paise').notNull(),
  discount_paise: integer('discount_paise').notNull().default(0),
  discount_reason: text('discount_reason'),
  paid_paise: integer('paid_paise').notNull().default(0),
  total_classes: integer('total_classes').notNull().default(0),
  hours_per_class: integer('hours_per_class').notNull().default(0),
  completed_classes: integer('completed_classes').notNull().default(0),
  // D-147 (branch/0012): the ground part of the two counts above; ground_completed is a trigger-kept cache.
  ground_total: integer('ground_total').notNull().default(0),
  ground_completed: integer('ground_completed').notNull().default(0),
  wa_blocked: integer('wa_blocked').notNull().default(0),
  wa_invalid: integer('wa_invalid').notNull().default(0),
  notes: text('notes'),
  status: text('status').notNull().default('active'),
  archived_at: text('archived_at'),
  archived_reason: text('archived_reason'),
  deleting: integer('deleting').notNull().default(0),
  import_uid: text('import_uid'),
  import_row: integer('import_row'),
  created_at: text('created_at').notNull(),
  created_by: integer('created_by').notNull(),
  created_by_name: text('created_by_name').notNull(),
  updated_at: text('updated_at'),
});

export const bulkImports = sqliteTable('bulk_imports', {
  uid: text('uid').primaryKey(),
  category: text('category').notNull(),
  file_name: text('file_name').notNull(),
  opening: integer('opening').notNull().default(0),
  send_welcome: integer('send_welcome').notNull().default(0),
  total_rows: integer('total_rows').notNull(),
  imported_rows: integer('imported_rows').notNull().default(0),
  skipped_rows: integer('skipped_rows').notNull().default(0),
  created_at: text('created_at').notNull(),
  created_by: integer('created_by').notNull(),
  created_by_name: text('created_by_name').notNull(),
});

export const payments = sqliteTable('payments', {
  id: integer('id').primaryKey(),
  uid: text('uid').notNull(),
  student_id: integer('student_id').notNull(),
  kind: text('kind').notNull().default('payment'),
  receipt_no: text('receipt_no').notNull(),
  amount_paise: integer('amount_paise').notNull(),
  method: text('method').notNull(),
  reference: text('reference'),
  note: text('note'),
  paid_on: text('paid_on').notNull(),
  opening: integer('opening').notNull().default(0),
  created_at: text('created_at').notNull(),
  created_by: integer('created_by').notNull(),
  created_by_name: text('created_by_name').notNull(),
  collected_by_staff_id: integer('collected_by_staff_id'),
  voided_at: text('voided_at'),
  voided_by: integer('voided_by'),
  voided_by_name: text('voided_by_name'),
  void_reason: text('void_reason'),
});

export const cashHandovers = sqliteTable('cash_handovers', {
  id: integer('id').primaryKey(),
  uid: text('uid').notNull(),
  instructor_staff_id: integer('instructor_staff_id').notNull(),
  amount_paise: integer('amount_paise').notNull(),
  received_on: text('received_on').notNull(),
  note: text('note'),
  created_at: text('created_at').notNull(),
  created_by: integer('created_by').notNull(),
  created_by_name: text('created_by_name').notNull(),
});

export const cashHandoverItems = sqliteTable(
  'cash_handover_items',
  {
    handover_id: integer('handover_id').notNull(),
    payment_id: integer('payment_id').notNull(),
  },
  (table) => [primaryKey({ columns: [table.handover_id, table.payment_id] })],
);

// D-133 (docs/03 section 3.4): a collection of an instructor that waits for approval.
export const pendingCollections = sqliteTable('pending_collections', {
  id: integer('id').primaryKey(),
  uid: text('uid').notNull(),
  student_id: integer('student_id').notNull(),
  instructor_staff_id: integer('instructor_staff_id').notNull(),
  amount_paise: integer('amount_paise').notNull(),
  method: text('method').notNull(),
  reference: text('reference'),
  requested_at: text('requested_at').notNull(),
  status: text('status').notNull().default('pending'),
  decided_at: text('decided_at'),
  decided_by_name: text('decided_by_name'),
  reject_reason: text('reject_reason'),
  payment_id: integer('payment_id'),
});

// D-136 (docs/03 section 3.3): a student added by an instructor that waits for approval.
export const pendingStudents = sqliteTable('pending_students', {
  id: integer('id').primaryKey(),
  uid: text('uid').notNull(),
  instructor_staff_id: integer('instructor_staff_id').notNull(),
  form_json: text('form_json').notNull(),
  requested_at: text('requested_at').notNull(),
  status: text('status').notNull().default('pending'),
  decided_at: text('decided_at'),
  decided_by_name: text('decided_by_name'),
  reject_reason: text('reject_reason'),
  student_id: integer('student_id'),
});

export const classLog = sqliteTable('class_log', {
  id: integer('id').primaryKey(),
  uid: text('uid').notNull(),
  student_id: integer('student_id').notNull(),
  kind: text('kind').notNull(),
  // D-147 (branch/0012): 'road' or 'ground'.
  class_type: text('class_type').notNull().default('road'),
  delta: integer('delta').notNull(),
  class_date: text('class_date').notNull(),
  instructor_staff_id: integer('instructor_staff_id'),
  note: text('note'),
  created_at: text('created_at').notNull(),
  created_by: integer('created_by').notNull(),
  created_by_name: text('created_by_name').notNull(),
});

export const groups = sqliteTable('groups', {
  id: integer('id').primaryKey(),
  uid: text('uid').notNull(),
  name: text('name').notNull(),
  gender: text('gender').notNull(),
  start_date: text('start_date').notNull(),
  end_date: text('end_date').notNull(),
  wa_status: text('wa_status').notNull().default('pending'),
  wa_group_jid: text('wa_group_jid'),
  invite_link: text('invite_link'),
  wa_error: text('wa_error'),
  members_checked_at: text('members_checked_at'),
  archived: integer('archived').notNull().default(0),
  created_at: text('created_at').notNull(),
  created_by: integer('created_by').notNull(),
  created_by_name: text('created_by_name').notNull(),
});

export const groupMembers = sqliteTable('group_members', {
  id: integer('id').primaryKey(),
  group_id: integer('group_id').notNull(),
  student_id: integer('student_id').notNull(),
  source: text('source').notNull(),
  added_at: text('added_at').notNull(),
  added_by: integer('added_by').notNull(),
  added_by_name: text('added_by_name').notNull(),
  invite_sent_at: text('invite_sent_at'),
  wa_added_at: text('wa_added_at'),
  add_queued_at: text('add_queued_at'),
  add_error: text('add_error'),
});

export const safetyClasses = sqliteTable('safety_classes', {
  id: integer('id').primaryKey(),
  uid: text('uid').notNull(),
  name: text('name').notNull(),
  class_date: text('class_date').notNull(),
  start_time: text('start_time').notNull(),
  place: text('place'),
  note: text('note'),
  reminders_json: text('reminders_json').notNull(),
  status: text('status').notNull().default('scheduled'),
  change_stamp: integer('change_stamp').notNull().default(0),
  copied_from_id: integer('copied_from_id'),
  created_at: text('created_at').notNull(),
  created_by: integer('created_by').notNull(),
  created_by_name: text('created_by_name').notNull(),
  updated_at: text('updated_at'),
});

export const safetyClassAttendance = sqliteTable('safety_class_attendance', {
  id: integer('id').primaryKey(),
  safety_class_id: integer('safety_class_id').notNull(),
  student_id: integer('student_id').notNull(),
  status: text('status').notNull().default('invited'),
  marked_at: text('marked_at'),
  marked_by: integer('marked_by'),
  marked_by_name: text('marked_by_name'),
});

// D-143, BR-SAF-10: the WhatsApp groups a class tells.
export const safetyClassGroups = sqliteTable(
  'safety_class_groups',
  {
    safety_class_id: integer('safety_class_id').notNull(),
    group_id: integer('group_id').notNull(),
    created_at: text('created_at').notNull(),
  },
  (table) => [primaryKey({ columns: [table.safety_class_id, table.group_id] })],
);

export const expenseCategories = sqliteTable('expense_categories', {
  id: integer('id').primaryKey(),
  name: text('name').notNull(),
  type: text('type').notNull(),
  system_key: text('system_key'),
  active: integer('active').notNull().default(1),
  sort_order: integer('sort_order').notNull().default(100),
});

export const transactions = sqliteTable('transactions', {
  id: integer('id').primaryKey(),
  uid: text('uid').notNull(),
  type: text('type').notNull(),
  category_id: integer('category_id').notNull(),
  amount_paise: integer('amount_paise').notNull(),
  txn_date: text('txn_date').notNull(),
  method: text('method').notNull(),
  note: text('note'),
  bill_r2_key: text('bill_r2_key'),
  staff_id: integer('staff_id'),
  salary_kind: text('salary_kind'),
  salary_month: text('salary_month'),
  vehicle_no: text('vehicle_no'),
  litres_milli: integer('litres_milli'),
  odometer_km: integer('odometer_km'),
  station: text('station'),
  vehicle_log_id: integer('vehicle_log_id'),
  job_id: integer('job_id'),
  created_at: text('created_at').notNull(),
  created_by: integer('created_by').notNull(),
  created_by_name: text('created_by_name').notNull(),
  updated_at: text('updated_at'),
  updated_by: integer('updated_by'),
  updated_by_name: text('updated_by_name'),
  voided_at: text('voided_at'),
  voided_by: integer('voided_by'),
  voided_by_name: text('voided_by_name'),
  void_reason: text('void_reason'),
});

export const salaryMonths = sqliteTable('salary_months', {
  id: integer('id').primaryKey(),
  staff_id: integer('staff_id').notNull(),
  month: text('month').notNull(),
  payable_paise: integer('payable_paise').notNull(),
  note: text('note'),
  updated_at: text('updated_at').notNull(),
  updated_by: integer('updated_by').notNull(),
  updated_by_name: text('updated_by_name').notNull(),
});

export const waTemplates = sqliteTable('wa_templates', {
  kind: text('kind').primaryKey(),
  body: text('body').notNull(),
  enabled: integer('enabled').notNull().default(1),
  updated_at: text('updated_at').notNull(),
  updated_by: integer('updated_by'),
  updated_by_name: text('updated_by_name'),
});

export const waOutbox = sqliteTable('wa_outbox', {
  id: integer('id').primaryKey(),
  uid: text('uid').notNull(),
  job: text('job').notNull().default('message'),
  template_kind: text('template_kind').notNull(),
  target_type: text('target_type').notNull(),
  target: text('target').notNull(),
  student_id: integer('student_id'),
  body: text('body').notNull(),
  priority: integer('priority').notNull(),
  send_after: text('send_after').notNull(),
  expires_at: text('expires_at'),
  status: text('status').notNull().default('pending'),
  attempts: integer('attempts').notNull().default(0),
  last_error: text('last_error'),
  lease_token: text('lease_token'),
  leased_at: text('leased_at'),
  sent_at: text('sent_at'),
  delivered_at: text('delivered_at'),
  wa_message_id: text('wa_message_id'),
  dedupe_key: text('dedupe_key').notNull(),
  related_type: text('related_type'),
  related_id: integer('related_id'),
  attachment_kind: text('attachment_kind'), // D-134, migration 0009: 'receipt' or NULL
  payment_uid: text('payment_uid'), // D-134: the payment whose receipt PDF goes with the message
  created_at: text('created_at').notNull(),
  created_by: integer('created_by'),
  created_by_name: text('created_by_name'),
});

export const auditLog = sqliteTable('audit_log', {
  id: integer('id').primaryKey(),
  at: text('at').notNull(),
  actor_id: integer('actor_id'),
  actor_name: text('actor_name').notNull(),
  actor_role: text('actor_role').notNull(),
  action: text('action').notNull(),
  entity: text('entity').notNull(),
  entity_id: integer('entity_id'),
  student_id: integer('student_id'),
  summary: text('summary').notNull(),
  before_json: text('before_json'),
  after_json: text('after_json'),
  client: text('client'),
});

export const vehicleLogs = sqliteTable('vehicle_logs', {
  id: integer('id').primaryKey(),
  uid: text('uid').notNull(),
  log_date: text('log_date').notNull(),
  vehicle_no: text('vehicle_no').notNull(),
  driver_staff_id: integer('driver_staff_id').notNull(),
  start_km: integer('start_km').notNull(),
  end_km: integer('end_km').notNull(),
  fuel: text('fuel').notNull(),
  note: text('note'),
  created_at: text('created_at').notNull(),
  created_by: integer('created_by').notNull(),
  created_by_name: text('created_by_name').notNull(),
  voided_at: text('voided_at'),
  voided_by: integer('voided_by'),
  voided_by_name: text('voided_by_name'),
  void_reason: text('void_reason'),
});

export const paperworkJobs = sqliteTable('paperwork_jobs', {
  id: integer('id').primaryKey(),
  uid: text('uid').notNull(),
  customer_name: text('customer_name').notNull(),
  phone: text('phone').notNull(),
  vehicle_no: text('vehicle_no'),
  kind: text('kind').notNull(),
  agreed_fee_paise: integer('agreed_fee_paise').notNull(),
  status: text('status').notNull().default('received'),
  cancel_reason: text('cancel_reason'),
  received_on: text('received_on').notNull(),
  note: text('note'),
  created_at: text('created_at').notNull(),
  created_by: integer('created_by').notNull(),
  created_by_name: text('created_by_name').notNull(),
  updated_at: text('updated_at'),
  updated_by: integer('updated_by'),
  updated_by_name: text('updated_by_name'),
});

export const BRANCH_TABLES = {
  settings,
  counters,
  idempotencyKeys,
  staff,
  students,
  bulkImports,
  payments,
  cashHandovers,
  cashHandoverItems,
  pendingCollections,
  pendingStudents,
  classLog,
  groups,
  groupMembers,
  safetyClasses,
  safetyClassAttendance,
  safetyClassGroups,
  expenseCategories,
  transactions,
  salaryMonths,
  waTemplates,
  waOutbox,
  auditLog,
  vehicleLogs,
  paperworkJobs,
} as const;
