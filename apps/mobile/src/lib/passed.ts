// Pure logic of the "Mark learner's test passed" sheet (docs/10 MOB-STUDENT-PROFILE, BR-GRP-12, D-103): the
// body of EP-STU-07 for one student. No React and no Expo imports, so Vitest runs it (D-079).
import type { LearnersPassedRequest } from '@pulikkal/shared';

/**
 * The chosen group travels under the student's gender (`male_group_id` or `female_group_id`). Without a
 * group, or without a gender, no group is sent and the server uses the pass date (BR-GRP-03).
 */
export function buildPassedBody(
  studentId: number,
  passedOn: string,
  gender: 'male' | 'female' | null,
  groupId: number | null,
): LearnersPassedRequest {
  const body: LearnersPassedRequest = { student_ids: [studentId], passed_on: passedOn };
  if (gender !== null && groupId !== null) body[`${gender}_group_id`] = groupId;
  return body;
}
