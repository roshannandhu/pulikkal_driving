/**
 * Query key factory (docs/09 §2.1).
 * Every branch key starts with ['b', slug, ...].
 */

export const queryKeys = {
  me: ['me'] as const,
  publicBranch: (slug: string) => ['public', 'branch', slug] as const,

  admin: {
    all: ['admin'] as const,
    overview: (month: string) => ['admin', 'overview', month] as const,
    branches: ['admin', 'branches'] as const,
    users: (filters: Record<string, unknown> = {}) => ['admin', 'users', filters] as const,
    senders: ['admin', 'senders'] as const,
    sender: (id: number) => ['admin', 'sender', id] as const,
    audit: (filters: Record<string, unknown> = {}) => ['admin', 'audit', filters] as const,
  },

  branch: (slug: string) => ({
    all: ['b', slug] as const,
    settings: ['b', slug, 'settings'] as const,
    paymentQr: (fileKey: string) => ['b', slug, 'settings', 'payment-qr', fileKey] as const,
    dashboard: (month: string) => ['b', slug, 'dashboard', month] as const,
    dashboardInstructor: ['b', slug, 'dashboard', 'instructor'] as const,
    alerts: ['b', slug, 'alerts'] as const,
    search: (q: string) => ['b', slug, 'search', q] as const,

    students: ['b', slug, 'students'] as const,
    studentsList: (filters: Record<string, unknown> = {}) =>
      ['b', slug, 'students', 'list', filters] as const,
    studentDetail: (id: number) => ['b', slug, 'students', 'detail', id] as const,
    pastFolders: ['b', slug, 'students', 'past-folders'] as const,
    studentClasses: (id: number) => ['b', slug, 'students', id, 'classes'] as const,
    studentHistory: (id: number) => ['b', slug, 'students', id, 'history'] as const,
    studentMessages: (id: number) => ['b', slug, 'students', id, 'messages'] as const,
    // D-136: the students instructors added that wait for approval (EP-STU-23).
    pendingStudents: ['b', slug, 'pending-students'] as const,
    pendingStudentsList: (status: string) => ['b', slug, 'pending-students', status] as const,

    payments: ['b', slug, 'payments'] as const,
    paymentsList: (filters: Record<string, unknown> = {}) =>
      ['b', slug, 'payments', 'list', filters] as const,
    paymentDetail: (id: number) => ['b', slug, 'payments', 'detail', id] as const,
    dues: (filters: Record<string, unknown> = {}) => ['b', slug, 'dues', filters] as const,
    // D-133: the collections of instructors that wait for approval (EP-PAY-13).
    collections: ['b', slug, 'collections'] as const,
    collectionsPending: ['b', slug, 'collections', 'pending'] as const,
    cash: ['b', slug, 'cash'] as const,
    cashWithInstructors: ['b', slug, 'cash', 'with-instructors'] as const,
    cashHandovers: (filters: Record<string, unknown> = {}) =>
      ['b', slug, 'cash', 'handovers', filters] as const,

    groups: ['b', slug, 'groups'] as const,
    groupsList: (archived: boolean) => ['b', slug, 'groups', 'list', archived] as const,
    groupDetail: (id: number) => ['b', slug, 'groups', 'detail', id] as const,

    safety: ['b', slug, 'safety'] as const,
    safetyList: (filters: Record<string, unknown> = {}) =>
      ['b', slug, 'safety', 'list', filters] as const,
    safetyDetail: (id: number) => ['b', slug, 'safety', 'detail', id] as const,
    safetyCandidates: (params: Record<string, unknown> = {}) =>
      ['b', slug, 'safety', 'candidates', params] as const,

    transactions: ['b', slug, 'transactions'] as const,
    transactionsList: (filters: Record<string, unknown> = {}) =>
      ['b', slug, 'transactions', 'list', filters] as const,
    categories: ['b', slug, 'categories'] as const,
    vehicles: ['b', slug, 'vehicles'] as const,

    vehicleLog: ['b', slug, 'vehicle-log'] as const,
    vehicleLogList: (filters: Record<string, unknown> = {}) =>
      ['b', slug, 'vehicle-log', 'list', filters] as const,
    vehicleLogVehicles: ['b', slug, 'vehicle-log', 'vehicles'] as const,

    jobs: ['b', slug, 'jobs'] as const,
    jobsList: (filters: Record<string, unknown> = {}) =>
      ['b', slug, 'jobs', 'list', filters] as const,
    jobDetail: (id: number) => ['b', slug, 'jobs', 'detail', id] as const,

    staff: ['b', slug, 'staff'] as const,
    staffList: (filters: Record<string, unknown> = {}) =>
      ['b', slug, 'staff', 'list', filters] as const,
    staffDetail: (id: number) => ['b', slug, 'staff', 'detail', id] as const,
    staffSalary: (id: number, year: string | number) =>
      ['b', slug, 'staff', id, 'salary', year] as const,
    salary: (month: string) => ['b', slug, 'salary', month] as const,

    reports: (kind: string, params: Record<string, unknown> = {}) =>
      ['b', slug, 'reports', kind, params] as const,

    wa: ['b', slug, 'wa'] as const,
    waStatus: ['b', slug, 'wa', 'status'] as const,
    waLink: ['b', slug, 'wa', 'link'] as const,
    waTemplates: ['b', slug, 'wa', 'templates'] as const,
    waOutbox: (filters: Record<string, unknown> = {}) =>
      ['b', slug, 'wa', 'outbox', filters] as const,

    audit: (filters: Record<string, unknown> = {}) => ['b', slug, 'audit', filters] as const,
  }),
};
