import { afterEach, describe, expect, it, vi } from 'vitest';
import { toast } from '../../components/ui/Toast';
import { toastEnrolOutcome } from './enrol-outcome';

// docs/09 SCR-STUDENTS "The group at enrolment" (D-113, D-129): a student with no gender cannot be put in a
// group, so the sentence tells staff to set it first. The words come from `group-rules.ts` of packages/shared.

describe('toastEnrolOutcome', () => {
  afterEach(() => vi.restoreAllMocks());

  it('tells staff to set the gender on the profile first, and stays on screen until dismissed', () => {
    const error = vi.spyOn(toast, 'error').mockReturnValue(1);
    toastEnrolOutcome({ placement: null, unplaced: 'no_gender' }, 'Devika S', 'staff', '2026-12-14');
    expect(error).toHaveBeenCalledWith(
      "Devika S's gender is not recorded. Set it on the profile first, then choose a group.",
    );
  });

  it('tells an instructor that the office will choose the group', () => {
    const error = vi.spyOn(toast, 'error').mockReturnValue(1);
    toastEnrolOutcome({ placement: null, unplaced: 'no_gender' }, 'Devika S', 'instructor', '2026-12-14');
    expect(error).toHaveBeenCalledWith("Devika S's gender is not recorded. The office will choose the group.");
  });
});
