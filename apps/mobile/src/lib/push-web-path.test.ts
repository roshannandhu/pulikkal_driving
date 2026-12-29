import { describe, expect, it } from 'vitest';
import type { PushTapSession } from './push';
import {
  mapMobilePushPathToWebPath,
  resolvePushTapToWebPath,
} from './push-web-path';

const staff: PushTapSession = {
  status: 'signed_in',
  role: 'staff',
  branchSlug: 'pulikkal',
  branchSlugs: ['pulikkal'],
  selectedBranchSlug: 'pulikkal',
};

const instructor: PushTapSession = {
  status: 'signed_in',
  role: 'instructor',
  branchSlug: 'pulikkal',
  branchSlugs: ['pulikkal'],
  selectedBranchSlug: 'pulikkal',
};

const vehicleIncharge: PushTapSession = {
  status: 'signed_in',
  role: 'vehicle_incharge',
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

describe('push-web-path (D-119, D-127)', () => {
  it('maps every server PUSH_TEXT mobile path to the exact web route', () => {
    expect(mapMobilePushPathToWebPath('/(staff)/(tabs)', 'pulikkal')).toBe('/b/pulikkal');
    expect(mapMobilePushPathToWebPath('/(staff)/(tabs)/students', 'pulikkal')).toBe('/b/pulikkal/students');
    expect(mapMobilePushPathToWebPath('/(staff)/(tabs)/payments', 'pulikkal')).toBe('/b/pulikkal/payments');
    expect(mapMobilePushPathToWebPath('/(staff)/past-students', 'pulikkal')).toBe('/b/pulikkal/past-students');
    expect(mapMobilePushPathToWebPath('/(staff)/whatsapp', 'pulikkal')).toBe('/b/pulikkal/whatsapp');
    expect(mapMobilePushPathToWebPath('/(staff)/students/42?tab=pay', 'pulikkal')).toBe('/b/pulikkal/students/42');
    expect(mapMobilePushPathToWebPath('/(staff)/students/%2e%2e%2fadmin', 'pulikkal')).toBeNull();
    expect(mapMobilePushPathToWebPath('/(instructor)/(tabs)', 'pulikkal')).toBe('/b/pulikkal/my-students');
    expect(mapMobilePushPathToWebPath('/(vehicle)/(tabs)', 'pulikkal')).toBe('/b/pulikkal');
    expect(mapMobilePushPathToWebPath('/(admin)/overview', null)).toBe('/admin');
  });

  it('resolves valid taps for all four roles', () => {
    expect(resolvePushTapToWebPath({ path: '/(staff)/(tabs)/students', branch: 'pulikkal' }, staff)).toEqual({
      action: 'open',
      webPath: '/b/pulikkal/students',
    });
    expect(resolvePushTapToWebPath({ path: '/(staff)/past-students', branch: 'pulikkal' }, staff)).toEqual({
      action: 'open',
      webPath: '/b/pulikkal/past-students',
    });
    expect(resolvePushTapToWebPath({ path: '/(instructor)/(tabs)', branch: 'pulikkal' }, instructor)).toEqual({
      action: 'open',
      webPath: '/b/pulikkal/my-students',
    });
    expect(resolvePushTapToWebPath({ path: '/(vehicle)/(tabs)', branch: 'pulikkal' }, vehicleIncharge)).toEqual({
      action: 'open',
      webPath: '/b/pulikkal',
    });
    expect(resolvePushTapToWebPath({ path: '/(admin)/overview' }, owner)).toEqual({
      action: 'open',
      webPath: '/admin',
    });
    expect(resolvePushTapToWebPath({ path: '/(staff)/(tabs)/payments', branch: 'branch-2' }, owner)).toEqual({
      action: 'open',
      webPath: '/b/branch-2/payments',
    });
  });

  it('blocks cross-branch and cross-role push taps strictly', () => {
    // Branch 2 push dropped for Pulikkal staff
    expect(resolvePushTapToWebPath({ path: '/(staff)/(tabs)/students', branch: 'branch-2' }, staff)).toEqual({
      action: 'drop',
    });
    // Instructor cannot open staff or admin routes
    expect(resolvePushTapToWebPath({ path: '/(staff)/(tabs)/payments', branch: 'pulikkal' }, instructor)).toEqual({
      action: 'drop',
    });
    expect(resolvePushTapToWebPath({ path: '/(admin)/overview' }, instructor)).toEqual({
      action: 'drop',
    });
    // Vehicle in-charge cannot open staff or instructor routes
    expect(resolvePushTapToWebPath({ path: '/(staff)/(tabs)', branch: 'pulikkal' }, vehicleIncharge)).toEqual({
      action: 'drop',
    });
    // Super Admin unknown branch dropped
    expect(resolvePushTapToWebPath({ path: '/(staff)/(tabs)/students', branch: 'unknown' }, owner)).toEqual({
      action: 'drop',
    });
    // Signed out dropped
    expect(
      resolvePushTapToWebPath(
        { path: '/(staff)/(tabs)/students', branch: 'pulikkal' },
        { ...staff, status: 'signed_out', role: null },
      ),
    ).toEqual({ action: 'drop' });
  });
});
