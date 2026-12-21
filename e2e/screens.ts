/**
 * The screens the scripted check opens (e2e/responsive.spec.ts).
 *
 * To cover a new screen, add one entry here. Add a second entry with `data: 'empty'` for a list
 * screen, so its empty state is checked too. Run one screen with:
 *
 *   pnpm e2e:mock --grep SCR-DUES
 */

/** The sample users of docs/13 §2. */
export const USERS = {
  owner: 'owner@test',
  staff: 'staff.a@test',
  instructor: 'instructor.a@test',
} as const;

export type UserKey = keyof typeof USERS;

/** Widths of docs/13 §8, plus the smallest window of the Windows app (docs/11 §3). */
export const SIZES = [
  { width: 360, height: 740 },
  { width: 768, height: 1024 },
  { width: 1024, height: 700 },
  { width: 1280, height: 800 },
  { width: 1920, height: 1080 },
] as const;

export interface ScreenCase {
  /** Screen ID from docs/09 (or DEV-… for a developer page). Used with --grep. */
  id: string;
  /** Short label that tells two cases of one screen apart. It becomes part of the screenshot name. */
  name: string;
  /** Address to open. */
  path: string;
  /** Who is signed in. `null` means nobody. */
  as: UserKey | null;
  /** Selector that is visible once the screen has finished rendering. */
  ready: string;
  /** `true` when the screen sits inside the app frame: sidebar and bottom navigation are checked by width. */
  frame?: boolean;
  /** Mock data set (docs/17 §2.5). Leave out for the default, `demo`. */
  data?: 'demo' | 'seed' | 'empty';
  /**
   * `false` skips the touch-target check. Only for the motion gallery, whose replay buttons and
   * test switch are developer controls. Never set it on a product screen.
   */
  touch?: false;
}

const DESKTOP_STATE = 'e2e-state-0123456789-0123456789-0123456789-0123456789';

export const SCREENS: ScreenCase[] = [
  // Stage F07
  {
    id: 'SCR-LOGIN',
    name: 'admin',
    path: '/admin/login',
    as: null,
    ready: '[data-testid="local-sign-in-panel"]',
  },
  {
    id: 'SCR-LOGIN',
    name: 'branch',
    path: '/b/pulikkal/login',
    as: null,
    ready: '[data-testid="local-sign-in-panel"]',
  },
  {
    id: 'SCR-LOGIN',
    name: 'desktop',
    path: `/desktop-login?port=43210&slug=pulikkal&state=${DESKTOP_STATE}`,
    as: null,
    ready: '[data-testid="local-sign-in-panel"]',
  },
  {
    id: 'SCR-LOGIN',
    name: 'desktop-bad-address',
    path: '/desktop-login',
    as: null,
    ready: 'text=/desktop app/i',
  },
  {
    id: 'SCR-SHELL',
    name: 'owner',
    path: '/admin',
    as: 'owner',
    ready: '#main-content h1',
    frame: true,
  },
  {
    id: 'SCR-SHELL',
    name: 'staff',
    path: '/b/pulikkal',
    as: 'staff',
    ready: '#main-content h1',
    frame: true,
  },
  {
    id: 'SCR-SHELL',
    name: 'instructor',
    path: '/b/pulikkal',
    as: 'instructor',
    ready: '#main-content h1',
    frame: true,
  },
  {
    id: 'SCR-NOT-FOUND',
    name: 'signed-in',
    path: '/b/pulikkal/no-such-page',
    as: 'staff',
    ready: 'text=/Page not found/i',
    frame: true,
  },
  {
    id: 'SCR-NOT-FOUND',
    name: 'signed-out',
    path: '/no-such-page',
    as: null,
    ready: 'text=/Page not found/i',
  },
  { id: 'DEV-MOCK', name: 'controls', path: '/dev/mock', as: 'staff', ready: 'h1' },
  // Every component in every variant: the touch check here guards every screen built from them.
  { id: 'DEV-COMPONENTS', name: 'gallery', path: '/dev/components', as: null, ready: 'h1' },
  { id: 'DEV-MOTION', name: 'gallery', path: '/dev/motion', as: null, ready: 'h1', touch: false },
  // Stage F08
  {
    id: 'SCR-STUDENTS',
    name: 'owner',
    path: '/b/pulikkal/students',
    as: 'owner',
    ready: '#main-content h1',
    frame: true,
  },
  {
    id: 'SCR-STUDENTS',
    name: 'staff',
    path: '/b/pulikkal/students',
    as: 'staff',
    ready: '#main-content h1',
    frame: true,
  },
  {
    id: 'SCR-STUDENTS',
    name: 'empty',
    path: '/b/pulikkal/students',
    as: 'staff',
    data: 'empty',
    ready: 'text=/No students yet/i',
    frame: true,
  },
  {
    id: 'SCR-STUDENT-FORM',
    name: 'new',
    path: '/b/pulikkal/students?new=1',
    as: 'staff',
    ready: '[role="dialog"]',
    frame: true,
  },
  {
    id: 'SCR-STUDENT-PROFILE',
    name: 'owner',
    path: '/b/pulikkal/students/2',
    as: 'owner',
    ready: '#main-content h1',
    frame: true,
  },
  {
    id: 'SCR-STUDENT-PROFILE',
    name: 'staff',
    path: '/b/pulikkal/students/2',
    as: 'staff',
    ready: '#main-content h1',
    frame: true,
  },
  {
    id: 'SCR-BULK-IMPORT',
    name: 'staff',
    path: '/b/pulikkal/students/import',
    as: 'staff',
    ready: '#main-content h1',
    frame: true,
  },
  {
    id: 'SCR-SETTINGS',
    name: 'owner',
    path: '/b/pulikkal/settings',
    as: 'owner',
    ready: '#main-content h1',
    frame: true,
  },
  {
    id: 'SCR-SETTINGS',
    name: 'staff',
    path: '/b/pulikkal/settings',
    as: 'staff',
    ready: '#main-content h1',
    frame: true,
  },
  // Stage F09
  {
    id: 'SCR-MY-STUDENTS',
    name: 'instructor',
    path: '/b/pulikkal/my-students',
    as: 'instructor',
    ready: '#main-content h1',
    frame: true,
  },
  {
    id: 'SCR-MY-STUDENTS',
    name: 'empty',
    path: '/b/pulikkal/my-students',
    as: 'instructor',
    data: 'empty',
    ready: 'text=/No students are assigned/i',
    frame: true,
  },
  {
    id: 'SCR-DASH-INSTRUCTOR',
    name: 'instructor',
    path: '/b/pulikkal',
    as: 'instructor',
    ready: '#main-content h1',
    frame: true,
  },
  {
    id: 'SCR-DASH-INSTRUCTOR',
    name: 'empty',
    path: '/b/pulikkal',
    as: 'instructor',
    data: 'empty',
    ready: 'text=/No students are assigned/i',
    frame: true,
  },
  {
    id: 'SCR-STUDENT-PROFILE',
    name: 'classes',
    path: '/b/pulikkal/students/2?tab=classes',
    as: 'staff',
    ready: '#main-content h1',
    frame: true,
  },
  {
    id: 'SCR-PAYMENT-FORM',
    name: 'staff',
    path: '/b/pulikkal/students?pay=2',
    as: 'staff',
    ready: '[role="dialog"]',
    frame: true,
  },
  {
    id: 'SCR-PAYMENTS',
    name: 'owner',
    path: '/b/pulikkal/payments',
    as: 'owner',
    ready: '#main-content h1',
    frame: true,
  },
  {
    id: 'SCR-PAYMENTS',
    name: 'staff',
    path: '/b/pulikkal/payments',
    as: 'staff',
    ready: '#main-content h1',
    frame: true,
  },
  {
    id: 'SCR-PAYMENTS',
    name: 'empty',
    path: '/b/pulikkal/payments',
    as: 'staff',
    data: 'empty',
    ready: 'text=/No payments/i',
    frame: true,
  },
  {
    id: 'SCR-RECEIPT',
    name: 'staff',
    path: '/b/pulikkal/payments/1/receipt',
    as: 'staff',
    ready: '.print-receipt',
    frame: true,
  },
  {
    id: 'SCR-DUES',
    name: 'owner',
    path: '/b/pulikkal/dues',
    as: 'owner',
    ready: '#main-content h1',
    frame: true,
  },
  {
    id: 'SCR-DUES',
    name: 'staff',
    path: '/b/pulikkal/dues',
    as: 'staff',
    ready: '#main-content h1',
    frame: true,
  },
  {
    id: 'SCR-DUES',
    name: 'empty',
    path: '/b/pulikkal/dues',
    as: 'staff',
    data: 'empty',
    ready: 'text=/Nobody owes anything/i',
    frame: true,
  },
  {
    id: 'SCR-DASH',
    name: 'owner',
    path: '/b/pulikkal',
    as: 'owner',
    ready: '#main-content h1',
    frame: true,
  },
  {
    id: 'SCR-DASH',
    name: 'staff',
    path: '/b/pulikkal',
    as: 'staff',
    ready: '#main-content h1',
    frame: true,
  },
  {
    id: 'SCR-DASH',
    name: 'empty',
    path: '/b/pulikkal',
    as: 'staff',
    data: 'empty',
    ready: '#main-content h1',
    frame: true,
  },
  // Stage F10
  {
    id: 'SCR-ADMIN-WA',
    name: 'owner',
    path: '/admin/whatsapp',
    as: 'owner',
    ready: '#main-content h1',
    frame: true,
  },
  {
    id: 'SCR-ADMIN-WA',
    name: 'empty',
    path: '/admin/whatsapp',
    as: 'owner',
    data: 'empty',
    ready: 'text=/No WhatsApp number yet/i',
    frame: true,
  },
  {
    id: 'SCR-WA-TEMPLATES',
    name: 'owner',
    path: '/b/pulikkal/whatsapp/templates',
    as: 'owner',
    ready: '#main-content h1',
    frame: true,
  },
  {
    id: 'SCR-WA-TEMPLATES',
    name: 'staff',
    path: '/b/pulikkal/whatsapp/templates',
    as: 'staff',
    ready: '#main-content h1',
    frame: true,
  },
  {
    id: 'SCR-WA-LOG',
    name: 'owner',
    path: '/b/pulikkal/whatsapp',
    as: 'owner',
    ready: '#main-content h1',
    frame: true,
  },
  {
    id: 'SCR-WA-LOG',
    name: 'staff',
    path: '/b/pulikkal/whatsapp',
    as: 'staff',
    ready: '#main-content h1',
    frame: true,
  },
  {
    id: 'SCR-WA-LOG',
    name: 'empty',
    path: '/b/pulikkal/whatsapp',
    as: 'staff',
    data: 'empty',
    ready: 'text=/No WhatsApp number is linked/i',
    frame: true,
  },
  {
    id: 'SCR-STUDENT-PROFILE',
    name: 'messages',
    path: '/b/pulikkal/students/2?tab=messages',
    as: 'staff',
    ready: '#main-content h1',
    frame: true,
  },
  // Stage F11
  {
    id: 'SCR-GROUPS',
    name: 'owner',
    path: '/b/pulikkal/groups',
    as: 'owner',
    ready: '#main-content h1',
    frame: true,
  },
  {
    id: 'SCR-GROUPS',
    name: 'staff',
    path: '/b/pulikkal/groups',
    as: 'staff',
    ready: '#main-content h1',
    frame: true,
  },
  {
    id: 'SCR-GROUPS',
    name: 'empty',
    path: '/b/pulikkal/groups',
    as: 'staff',
    data: 'empty',
    ready: 'text=/No batch period yet/i',
    frame: true,
  },
  {
    id: 'SCR-GROUP-DETAIL',
    name: 'staff',
    path: '/b/pulikkal/groups/1',
    as: 'staff',
    ready: '#main-content h1',
    frame: true,
  },
  {
    id: 'SCR-SAFETY',
    name: 'owner',
    path: '/b/pulikkal/safety-classes',
    as: 'owner',
    ready: '#main-content h1',
    frame: true,
  },
  {
    id: 'SCR-SAFETY',
    name: 'staff',
    path: '/b/pulikkal/safety-classes',
    as: 'staff',
    ready: '#main-content h1',
    frame: true,
  },
  {
    id: 'SCR-SAFETY',
    name: 'empty',
    path: '/b/pulikkal/safety-classes',
    as: 'staff',
    data: 'empty',
    ready: 'text=/No Road Safety Class yet/i',
    frame: true,
  },
  {
    id: 'SCR-SAFETY-DETAIL',
    name: 'class1',
    path: '/b/pulikkal/safety-classes/1',
    as: 'staff',
    ready: '#main-content h1',
    frame: true,
  },
  {
    id: 'SCR-SAFETY-DETAIL',
    name: 'class2',
    path: '/b/pulikkal/safety-classes/2',
    as: 'staff',
    ready: '#main-content h1',
    frame: true,
  },
  {
    id: 'SCR-WA-SETTINGS',
    name: 'owner',
    path: '/b/pulikkal/whatsapp/settings',
    as: 'owner',
    ready: '#main-content h1',
    frame: true,
  },
  // Stage F12
  {
    id: 'SCR-MONEY',
    name: 'owner',
    path: '/b/pulikkal/money?tab=expenses',
    as: 'owner',
    data: 'demo',
    ready: '#main-content h1',
    frame: true,
  },
  {
    id: 'SCR-MONEY',
    name: 'staff',
    path: '/b/pulikkal/money?tab=petrol',
    as: 'staff',
    data: 'demo',
    ready: '#main-content h1',
    frame: true,
  },
  {
    id: 'SCR-MONEY',
    name: 'empty',
    path: '/b/pulikkal/money?tab=expenses',
    as: 'staff',
    data: 'empty',
    ready: 'text=/No expenses this month/i',
    frame: true,
  },
  {
    id: 'SCR-TXN-FORM',
    name: 'new',
    path: '/b/pulikkal/money?tab=expenses&new=1',
    as: 'staff',
    data: 'demo',
    ready: '[role="dialog"]',
    frame: true,
  },
  {
    id: 'SCR-STAFF',
    name: 'owner',
    path: '/b/pulikkal/staff',
    as: 'owner',
    data: 'demo',
    ready: '#main-content h1',
    frame: true,
  },
  {
    id: 'SCR-STAFF',
    name: 'staff',
    path: '/b/pulikkal/staff',
    as: 'staff',
    data: 'demo',
    ready: '#main-content h1',
    frame: true,
  },
  {
    id: 'SCR-STAFF',
    name: 'empty',
    path: '/b/pulikkal/staff',
    as: 'staff',
    data: 'empty',
    ready: '#main-content h1',
    frame: true,
  },
  {
    id: 'SCR-STAFF-DETAIL',
    name: 'owner',
    path: '/b/pulikkal/staff/1',
    as: 'owner',
    data: 'demo',
    ready: '#main-content h1',
    frame: true,
  },
];
