import type { Role } from '@pulikkal/shared/types';

export type PushChannel = 'students' | 'money' | 'system' | 'summary';

export type PushItemKey =
  | 'test_failed'
  | 'test_passed'
  | 'licence_issued'
  | 'wa_disconnected'
  | 'wa_paused'
  | 'wa_failed'
  | 'wa_server_offline'
  | 'collection_to_approve'
  | 'student_to_approve'
  | 'tests_tomorrow_staff'
  | 'fees_overdue'
  | 'groups_not_joined'
  | 'collection_approved'
  | 'collection_rejected'
  | 'student_rejected'
  | 'instructor_test_tomorrow'
  | 'daily_summary'
  | 'refund_recorded'
  | 'payment_cancelled'
  | 'student_deleted'
  | 'password_reset_asked'
  | 'account_locked'
  | 'vehicle_no_log';

export interface PushTextSpec {
  channel: PushChannel;
  path: string;
  title: string;
  body: (count: number) => string;
}

function unit(n: number, singular: string, plural: string): string {
  return `${n} ${n === 1 ? singular : plural}`;
}

export const PUSH_TEXT: Record<PushItemKey, PushTextSpec> = {
  test_failed: {
    channel: 'students',
    path: '/(staff)/(tabs)/students',
    title: 'Test failed',
    body: (n) => `${unit(n, 'student', 'students')}. Open the app.`,
  },
  test_passed: {
    channel: 'students',
    path: '/(staff)/(tabs)/students',
    title: 'Test passed',
    body: (n) => `${unit(n, 'student', 'students')}. Open the app.`,
  },
  licence_issued: {
    channel: 'students',
    path: '/(staff)/past-students',
    title: 'Licence issued',
    body: (n) => `${unit(n, 'student', 'students')}. Open the app.`,
  },
  wa_disconnected: {
    channel: 'system',
    path: '/(staff)/whatsapp',
    title: 'WhatsApp is disconnected',
    body: () => 'Messages are waiting. Open the app.',
  },
  wa_paused: {
    channel: 'system',
    path: '/(staff)/whatsapp',
    title: 'WhatsApp is paused',
    body: () => 'Messages are waiting. Open the app.',
  },
  wa_failed: {
    channel: 'system',
    path: '/(staff)/whatsapp',
    title: 'WhatsApp messages failed',
    body: (n) => `${unit(n, 'message', 'messages')}. Open the app.`,
  },
  // D-146: to every Super Admin when the gateway has not pulled for 15 minutes.
  wa_server_offline: {
    channel: 'system',
    path: '/(admin)/overview',
    title: 'WhatsApp server offline',
    body: () => 'Messages are waiting. Open the app.',
  },
  // D-133: replaces "Cash to receive" and "Payment taken by an instructor" of D-119.
  collection_to_approve: {
    channel: 'money',
    path: '/(staff)/(tabs)/payments',
    title: 'Collection to approve',
    body: (n) => `${unit(n, 'collection', 'collections')}. Open the app.`,
  },
  // D-136: a student added by an instructor waits; the dashboard's "To approve" list holds them.
  student_to_approve: {
    channel: 'students',
    path: '/(staff)/(tabs)',
    title: 'Student to approve',
    body: (n) => `${unit(n, 'student', 'students')}. Open the app.`,
  },
  tests_tomorrow_staff: {
    channel: 'students',
    path: '/(staff)/(tabs)',
    title: 'Driving tests tomorrow',
    body: (n) => `${unit(n, 'student', 'students')}. Open the app.`,
  },
  fees_overdue: {
    channel: 'money',
    path: '/(staff)/(tabs)/payments',
    title: 'Fees overdue',
    body: (n) => `${unit(n, 'student', 'students')}. Open the app.`,
  },
  groups_not_joined: {
    channel: 'students',
    path: '/(staff)/groups',
    title: 'WhatsApp group',
    body: (n) =>
      `${n === 1 ? '1 student has' : `${n} students have`} not joined their WhatsApp group. Open the app.`,
  },
  collection_approved: {
    channel: 'money',
    path: '/(instructor)/(tabs)',
    title: 'Collection approved',
    body: (n) => `${unit(n, 'collection', 'collections')}. Open the app.`,
  },
  collection_rejected: {
    channel: 'money',
    path: '/(instructor)/(tabs)',
    title: 'Collection rejected',
    body: (n) => `${unit(n, 'collection', 'collections')}. Open the app.`,
  },
  // D-136: the student the instructor added was rejected; the reason is not in the push.
  student_rejected: {
    channel: 'students',
    path: '/(instructor)/(tabs)',
    title: 'Student rejected',
    body: (n) => `${unit(n, 'student', 'students')}. Open the app.`,
  },
  // D-136: the branch's current students with a driving test tomorrow.
  instructor_test_tomorrow: {
    channel: 'students',
    path: '/(instructor)/(tabs)',
    title: 'Test tomorrow',
    body: (n) => `${unit(n, 'student', 'students')}. Open the app.`,
  },
  daily_summary: {
    channel: 'summary',
    path: '/(admin)/overview',
    title: 'Daily summary',
    body: () => "Today's figures of both branches are ready. Open the app.",
  },
  refund_recorded: {
    channel: 'money',
    path: '/(staff)/(tabs)/payments',
    title: 'Refund recorded',
    body: (n) => `${unit(n, 'refund', 'refunds')}. Open the app.`,
  },
  payment_cancelled: {
    channel: 'money',
    path: '/(staff)/(tabs)/payments',
    title: 'Payment cancelled',
    body: (n) => `${unit(n, 'payment', 'payments')}. Open the app.`,
  },
  student_deleted: {
    channel: 'system',
    path: '/(staff)/(tabs)/students',
    title: 'Student deleted',
    body: (n) => `${unit(n, 'student', 'students')}. Open the app.`,
  },
  password_reset_asked: {
    channel: 'system',
    path: '/(admin)/overview',
    title: 'Password reset asked',
    body: (n) => `${unit(n, 'account', 'accounts')}. Open the app.`,
  },
  account_locked: {
    channel: 'system',
    path: '/(admin)/overview',
    title: 'Account locked',
    body: (n) => `${unit(n, 'account', 'accounts')}. Open the app.`,
  },
  vehicle_no_log: {
    channel: 'system',
    path: '/(vehicle)/(tabs)',
    title: 'Vehicle log',
    body: () => 'No entry for today yet. Open the app.',
  },
};

const HOME_PATH_BY_ROLE: Record<Role, string> = {
  staff: '/(staff)/(tabs)',
  instructor: '/(instructor)/(tabs)',
  super_admin: '/(admin)/overview',
  vehicle_incharge: '/(vehicle)/(tabs)',
};

export function whileAwayTextSpec(role: Role): PushTextSpec {
  return {
    channel: 'summary',
    path: HOME_PATH_BY_ROLE[role],
    title: 'While you were away',
    body: (n) => `${unit(n, 'update', 'updates')}. Open the app.`,
  };
}
