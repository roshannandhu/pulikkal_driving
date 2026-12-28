import { describe, expect, it, vi } from 'vitest';

// back-navigation.ts (the D-114 route rule) imports these at load; the rule itself is pure.
vi.mock('react-native', () => ({ BackHandler: {} }));
vi.mock('expo-router', () => ({ useRouter: vi.fn() }));
vi.mock('../session', () => ({ useSession: vi.fn() }));

import {
  decidePushTap,
  isPushOn,
  isSafePushPath,
  parsePushChoice,
  PUSH_CHANNELS,
  PUSH_FAILED_ROW_TEXT,
  PUSH_FAILED_TEXT,
  PUSH_NOT_READY_TEXT,
  pushFailureText,
  pushPermissionOf,
  shouldAskForPush,
  type PushTapSession,
} from './push';

const staff: PushTapSession = {
  status: 'signed_in',
  role: 'staff',
  branchSlug: 'pulikkal',
  branchSlugs: ['pulikkal'],
  selectedBranchSlug: 'pulikkal',
};
const owner: PushTapSession = {
  status: 'signed_in',
  role: 'super_admin',
  branchSlug: null,
  branchSlugs: ['pulikkal', 'branch-2'],
  selectedBranchSlug: null,
};

describe('push: asked once (D-119)', () => {
  it('reads the stored choice', () => {
    expect(parsePushChoice('on')).toBe('on');
    expect(parsePushChoice('off')).toBe('off');
    expect(parsePushChoice(null)).toBeNull();
    expect(parsePushChoice('1')).toBeNull();
  });

  it('asks only when the build has a project ID and nothing was chosen yet', () => {
    expect(shouldAskForPush(true, null)).toBe(true);
    expect(shouldAskForPush(true, 'off')).toBe(false);
    expect(shouldAskForPush(true, 'on')).toBe(false);
    expect(shouldAskForPush(false, null)).toBe(false);
  });

  it('maps the Android permission', () => {
    expect(pushPermissionOf({ granted: true, canAskAgain: true })).toBe('granted');
    expect(pushPermissionOf({ granted: false, canAskAgain: true })).toBe('askable');
    expect(pushPermissionOf({ granted: false, canAskAgain: false })).toBe('blocked');
  });

  it('is On only when chosen and allowed', () => {
    expect(isPushOn('on', 'granted')).toBe(true);
    expect(isPushOn('on', 'blocked')).toBe(false);
    expect(isPushOn('off', 'granted')).toBe(false);
    expect(isPushOn(null, 'granted')).toBe(false);
  });

  it('has the four channels', () => {
    expect(PUSH_CHANNELS.map((c) => `${c.id}:${c.name}`)).toEqual([
      'students:Students',
      'money:Money',
      'system:System',
      'summary:Daily summary',
    ]);
  });
});

describe('push: safe path (D-114 rule)', () => {
  it('allows a route of the role, with a query', () => {
    expect(isSafePushPath('/(staff)/students/s1?tab=pay', 'staff', 'pulikkal')).toBe(true);
    expect(isSafePushPath('/(instructor)/(tabs)', 'instructor', 'pulikkal')).toBe(true);
    expect(isSafePushPath('/(vehicle)/(tabs)', 'vehicle_incharge', 'pulikkal')).toBe(true);
  });

  it.each([
    ['another role\'s area', '/(staff)/students/s1', 'instructor'],
    ['the login screen', '/login', 'staff'],
    ['the root', '/', 'staff'],
    ['a web address', 'https://evil.example/(staff)/x', 'staff'],
    ['a scheme inside', '/(staff)/x://y', 'staff'],
    ['two slashes', '//evil.example/(staff)', 'staff'],
    ['climbing out', '/(staff)/../(admin)/overview', 'staff'],
    ['a backslash', '/(staff)\\..\\x', 'staff'],
    ['no leading slash', '(staff)/students', 'staff'],
    ['not text', 42, 'staff'],
    ['nothing', undefined, 'staff'],
    ['an unknown role', '/(staff)/students', 'cleaner'],
    ['a very long path', `/(staff)/${'a'.repeat(200)}`, 'staff'],
  ])('refuses %s', (_name, path, role) => {
    expect(isSafePushPath(path, role, 'pulikkal')).toBe(false);
  });

  it('a Super Admin needs a branch for a branch screen', () => {
    expect(isSafePushPath('/(staff)/students/s1', 'super_admin', null)).toBe(false);
    expect(isSafePushPath('/(staff)/students/s1', 'super_admin', 'pulikkal')).toBe(true);
    expect(isSafePushPath('/(admin)/overview', 'super_admin', null)).toBe(true);
  });
});

describe('push: what a tap does', () => {
  it('waits while the session is being read', () => {
    expect(decidePushTap({ path: '/(staff)/(tabs)' }, { ...staff, status: 'loading' })).toEqual({ action: 'wait' });
  });

  it('signed out: sign-in comes first and the path is dropped', () => {
    expect(decidePushTap({ path: '/(staff)/(tabs)' }, { ...staff, status: 'signed_out', role: null })).toEqual({
      action: 'drop',
    });
  });

  it('staff: opens a safe path of their branch', () => {
    expect(decidePushTap({ path: '/(staff)/students/s1', branch: 'pulikkal', channel: 'students' }, staff)).toEqual({
      action: 'open',
      path: '/(staff)/students/s1',
      selectBranch: null,
    });
    expect(decidePushTap({ path: '/(staff)/students/s1' }, staff).action).toBe('open');
  });

  it('staff: drops a push of another branch, an unsafe path and bad data', () => {
    expect(decidePushTap({ path: '/(staff)/students/s1', branch: 'branch-2' }, staff)).toEqual({ action: 'drop' });
    expect(decidePushTap({ path: 'https://evil.example' }, staff)).toEqual({ action: 'drop' });
    expect(decidePushTap({ path: '/(admin)/overview' }, staff)).toEqual({ action: 'drop' });
    expect(decidePushTap({ path: '/(staff)/(tabs)', branch: 7 }, staff)).toEqual({ action: 'drop' });
    expect(decidePushTap(null, staff)).toEqual({ action: 'drop' });
    expect(decidePushTap({}, staff)).toEqual({ action: 'drop' });
  });

  it('Super Admin: the branch of the push is selected first', () => {
    expect(decidePushTap({ path: '/(staff)/students/s1', branch: 'branch-2' }, owner)).toEqual({
      action: 'open',
      path: '/(staff)/students/s1',
      selectBranch: 'branch-2',
    });
    // Already in that branch: nothing to switch.
    expect(
      decidePushTap({ path: '/(staff)/students/s1', branch: 'branch-2' }, { ...owner, selectedBranchSlug: 'branch-2' }),
    ).toEqual({ action: 'open', path: '/(staff)/students/s1', selectBranch: null });
    // In the other branch: switch.
    expect(
      decidePushTap({ path: '/(staff)/students/s1', branch: 'branch-2' }, { ...owner, selectedBranchSlug: 'pulikkal' }),
    ).toEqual({ action: 'open', path: '/(staff)/students/s1', selectBranch: 'branch-2' });
  });

  it('Super Admin: an unknown branch, or a branch screen with no branch, is dropped', () => {
    expect(decidePushTap({ path: '/(staff)/students/s1', branch: 'branch-9' }, owner)).toEqual({ action: 'drop' });
    expect(decidePushTap({ path: '/(staff)/students/s1' }, owner)).toEqual({ action: 'drop' });
    expect(decidePushTap({ path: '/(admin)/overview' }, owner)).toEqual({
      action: 'open',
      path: '/(admin)/overview',
      selectBranch: null,
    });
  });
});

describe('pushFailureText (docs/10 section 9, "Alerts cannot be switched on")', () => {
  it('reads "Alerts are not switched on yet." for a server without the alert routes (404)', () => {
    expect(pushFailureText({ status: 404, code: 'NOT_FOUND' }, 'sheet')).toBe(PUSH_NOT_READY_TEXT);
    expect(pushFailureText({ status: 404, code: 'NOT_FOUND' }, 'row')).toBe(PUSH_NOT_READY_TEXT);
    expect(PUSH_NOT_READY_TEXT).toBe('Alerts are not switched on yet.');
  });

  it('reads "Could not turn alerts on..." for any other failure, worded for where it is shown', () => {
    expect(pushFailureText(new Error('no token'), 'sheet')).toBe(PUSH_FAILED_TEXT);
    expect(PUSH_FAILED_TEXT).toBe('Could not turn alerts on. Try again from More.');
    expect(pushFailureText({ status: 500, code: 'INTERNAL' }, 'row')).toBe(PUSH_FAILED_ROW_TEXT);
    expect(pushFailureText(undefined, 'row')).toBe(PUSH_FAILED_ROW_TEXT);
  });
});
