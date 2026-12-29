import { index, integer, primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const waSenders = sqliteTable('wa_senders', {
  id: integer('id').primaryKey(),
  label: text('label').notNull(),
  phone: text('phone'),
  status: text('status').notNull().default('unlinked'),
  desired: text('desired').notNull().default('idle'),
  link_method: text('link_method'),
  link_phone: text('link_phone'),
  qr_payload: text('qr_payload'),
  pairing_code: text('pairing_code'),
  link_expires_at: text('link_expires_at'),
  last_seen_at: text('last_seen_at'),
  connected_at: text('connected_at'),
  last_error: text('last_error'),
  per_hour: integer('per_hour').notNull().default(30),
  per_day: integer('per_day').notNull().default(150),
  adds_per_day: integer('adds_per_day').notNull().default(20),
  gap_min_s: integer('gap_min_s').notNull().default(10),
  gap_max_s: integer('gap_max_s').notNull().default(30),
  send_from_min: integer('send_from_min').notNull().default(480),
  send_to_min: integer('send_to_min').notNull().default(1260),
  autopause_failures: integer('autopause_failures').notNull().default(5),
  consecutive_failures: integer('consecutive_failures').notNull().default(0),
  paused: integer('paused').notNull().default(0),
  paused_reason: text('paused_reason'),
  created_at: text('created_at').notNull(),
});

export const branches = sqliteTable('branches', {
  id: integer('id').primaryKey(),
  slug: text('slug').notNull(),
  name: text('name').notNull(),
  code_prefix: text('code_prefix').notNull(),
  db_binding: text('db_binding').notNull(),
  r2_binding: text('r2_binding').notNull(),
  wa_sender_id: integer('wa_sender_id'),
  active: integer('active').notNull().default(1),
  created_at: text('created_at').notNull(),
});

export const users = sqliteTable('users', {
  id: integer('id').primaryKey(),
  email: text('email').notNull(),
  name: text('name').notNull(),
  role: text('role').notNull(),
  branch_id: integer('branch_id'),
  staff_id: integer('staff_id'),
  active: integer('active').notNull().default(1),
  picture_url: text('picture_url'),
  last_login_at: text('last_login_at'),
  created_at: text('created_at').notNull(),
  created_by: integer('created_by'),
  username: text('username'),
  password_hash: text('password_hash'),
  password_set_at: text('password_set_at'),
  failed_logins: integer('failed_logins').notNull().default(0),
  locked_until: text('locked_until'),
  must_change_password: integer('must_change_password').notNull().default(0),
});

export const passwordResets = sqliteTable('password_resets', {
  id: integer('id').primaryKey(),
  user_id: integer('user_id').notNull(),
  token_hash: text('token_hash').notNull(),
  created_at: text('created_at').notNull(),
  expires_at: text('expires_at').notNull(),
  used_at: text('used_at'),
});

export const loginCodes = sqliteTable('login_codes', {
  id: integer('id').primaryKey(),
  user_id: integer('user_id').notNull(),
  salt: text('salt').notNull(),
  code_hash: text('code_hash').notNull(),
  created_at: text('created_at').notNull(),
  expires_at: text('expires_at').notNull(),
  tries: integer('tries').notNull().default(0),
  used_at: text('used_at'),
});

export const sessions = sqliteTable('sessions', {
  id: integer('id').primaryKey(),
  user_id: integer('user_id').notNull(),
  token_hash: text('token_hash').notNull(),
  client: text('client').notNull(),
  user_agent: text('user_agent'),
  created_at: text('created_at').notNull(),
  last_seen_at: text('last_seen_at').notNull(),
  expires_at: text('expires_at').notNull(),
  revoked_at: text('revoked_at'),
});

export const desktopHandoffs = sqliteTable('desktop_handoffs', {
  code_hash: text('code_hash').primaryKey(),
  state_hash: text('state_hash').notNull(),
  user_id: integer('user_id').notNull(),
  created_at: text('created_at').notNull(),
  expires_at: text('expires_at').notNull(),
  used_at: text('used_at'),
});

export const waSendCounts = sqliteTable(
  'wa_send_counts',
  {
    sender_id: integer('sender_id').notNull(),
    day: text('day').notNull(),
    hour: integer('hour').notNull(),
    count: integer('count').notNull().default(0),
    adds: integer('adds').notNull().default(0),
  },
  (table) => [primaryKey({ columns: [table.sender_id, table.day, table.hour] })],
);

// D-128: ciphertext rows of each sender's Baileys auth state (EP-GW-03, EP-GW-04).
export const gatewayAuthState = sqliteTable(
  'gateway_auth_state',
  {
    sender_id: integer('sender_id').notNull(),
    type: text('type').notNull(),
    id: text('id').notNull(),
    value: text('value').notNull(),
    updated_at: text('updated_at').notNull(),
  },
  (table) => [primaryKey({ columns: [table.sender_id, table.type, table.id] })],
);

export const adminAuditLog = sqliteTable('admin_audit_log', {
  id: integer('id').primaryKey(),
  at: text('at').notNull(),
  actor_id: integer('actor_id'),
  actor_name: text('actor_name').notNull(),
  action: text('action').notNull(),
  entity: text('entity').notNull(),
  entity_id: integer('entity_id'),
  summary: text('summary').notNull(),
  before_json: text('before_json'),
  after_json: text('after_json'),
});

export const systemKv = sqliteTable('system_kv', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  updated_at: text('updated_at').notNull(),
});

export const pushTokens = sqliteTable(
  'push_tokens',
  {
    id: integer('id').primaryKey(),
    user_id: integer('user_id').notNull(),
    token: text('token').notNull(),
    device_label: text('device_label'),
    created_at: text('created_at').notNull(),
    last_seen_at: text('last_seen_at').notNull(),
    disabled_at: text('disabled_at'),
  },
  (table) => [index('push_tokens_user').on(table.user_id)],
);

export const CENTRAL_TABLES = {
  waSenders,
  branches,
  users,
  passwordResets,
  loginCodes,
  sessions,
  desktopHandoffs,
  waSendCounts,
  adminAuditLog,
  systemKv,
  pushTokens,
} as const;
