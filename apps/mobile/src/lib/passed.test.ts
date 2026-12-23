import { learnersPassedRequestSchema } from '@pulikkal/shared';
import { describe, expect, it } from 'vitest';
import { buildPassedBody } from './passed';

describe('the body of "Mark learner\'s test passed" (BR-GRP-12, D-103)', () => {
  it('sends the chosen group under the gender of the student', () => {
    expect(buildPassedBody(1, '2026-12-15', 'male', 3)).toEqual({
      student_ids: [1],
      passed_on: '2026-12-15',
      male_group_id: 3,
    });
    expect(buildPassedBody(6, '2026-12-15', 'female', 2)).toEqual({
      student_ids: [6],
      passed_on: '2026-12-15',
      female_group_id: 2,
    });
  });

  it('sends no group when none is chosen or the gender is not recorded, so the server uses the pass date', () => {
    expect(buildPassedBody(1, '2026-10-05', 'male', null)).toEqual({ student_ids: [1], passed_on: '2026-10-05' });
    expect(buildPassedBody(8, '2026-12-15', null, 3)).toEqual({ student_ids: [8], passed_on: '2026-12-15' });
  });

  it('always builds a body the shared schema accepts', () => {
    for (const body of [
      buildPassedBody(1, '2026-12-15', 'male', 3),
      buildPassedBody(6, '2026-12-15', 'female', null),
      buildPassedBody(8, '2026-12-15', null, null),
    ]) {
      expect(learnersPassedRequestSchema.safeParse(body).success).toBe(true);
    }
  });
});
