import type { GroupState, StudentGender } from '@pulikkal/shared';
import type { ReactNode } from 'react';
import { Badge } from '../../../components/ui/Badge';
import { groupStateBadge, WRONG_GROUP_BADGE } from '../../../components/ui/badge-tones';

export interface GroupChipProps {
  state: GroupState;
  /** The student's own gender: with no group and no gender the chip reads "Set gender" (BR-GRP-17). A member has a group, so the group page leaves it out. */
  studentGender?: StudentGender | null;
  /** The red mark "Wrong group" after the chip (BR-GRP-17, D-129). */
  wrongGender?: boolean;
  /** The group's name, beside the chip in caption type. */
  groupName?: ReactNode;
  /** Replaces the chip's words, for "Link sent 14 Dec, 10:32 am" on the group page. */
  label?: string;
}

/**
 * The group chip of a student or a member, with the group's name beside it and the red "Wrong group"
 * mark after it (docs/09 SCR-STUDENTS, SCR-STUDENT-PROFILE, SCR-GROUP-DETAIL; BR-GRP-17, D-129). Staff
 * and the Super Admin only: an instructor never receives the data this reads.
 */
export function GroupChip({ state, studentGender = null, wrongGender, groupName, label }: GroupChipProps) {
  const chip = groupStateBadge(state, studentGender);
  return (
    <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1" data-testid="group-chip">
      <Badge tone={chip.tone}>{label ?? chip.label}</Badge>
      {groupName ? (
        <span className="min-w-0 truncate text-[11px] leading-[1.3] text-text-muted">{groupName}</span>
      ) : null}
      {wrongGender ? (
        <Badge tone={WRONG_GROUP_BADGE.tone}>{WRONG_GROUP_BADGE.label}</Badge>
      ) : null}
    </span>
  );
}
