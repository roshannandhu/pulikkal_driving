import { describe, expect, it } from 'vitest';
import { NO_PAST_FILTERS, activeFilterCount, pastStudentsQuery } from './past-filters';

describe('pastStudentsQuery (EP-STU-01, BR-STU-16)', () => {
  it('asks for past students, newest licence first, and nothing else by default', () => {
    expect(pastStudentsQuery(NO_PAST_FILTERS, '')).toEqual({ past: 'yes', sort: 'licence_date' });
  });

  it('carries the search text, trimmed', () => {
    expect(pastStudentsQuery(NO_PAST_FILTERS, '  KL10 2026 ')).toEqual({
      past: 'yes',
      sort: 'licence_date',
      q: 'KL10 2026',
    });
  });

  it('maps the folder to the instructor filter', () => {
    expect(pastStudentsQuery({ ...NO_PAST_FILTERS, folder: 3 }, '')).toMatchObject({ instructor_id: '3' });
    expect(pastStudentsQuery({ ...NO_PAST_FILTERS, folder: 'none' }, '')).toMatchObject({ instructor_id: 'none' });
    expect(pastStudentsQuery({ ...NO_PAST_FILTERS, folder: 'all' }, '')).not.toHaveProperty('instructor_id');
  });

  it('carries every filter of the sheet that is set', () => {
    expect(
      pastStudentsQuery(
        {
          folder: 'all',
          type: 'learning_licence',
          licenceClass: 'LMV',
          gender: 'female',
          enrolFrom: '2026-01-01',
          enrolTo: '2026-06-30',
          licenceFrom: '2026-07-01',
          licenceTo: '2026-12-31',
        },
        '',
      ),
    ).toEqual({
      past: 'yes',
      sort: 'licence_date',
      category: 'learning_licence',
      licence_class: 'LMV',
      gender: 'female',
      enrol_from: '2026-01-01',
      enrol_to: '2026-06-30',
      licence_from: '2026-07-01',
      licence_to: '2026-12-31',
    });
  });
});

describe('activeFilterCount', () => {
  it('counts the filters of the sheet, not the folder or the search', () => {
    expect(activeFilterCount(NO_PAST_FILTERS)).toBe(0);
    expect(activeFilterCount({ ...NO_PAST_FILTERS, folder: 4 })).toBe(0);
    expect(activeFilterCount({ ...NO_PAST_FILTERS, type: 'licence_only', enrolFrom: '2026-01-01' })).toBe(2);
  });
});
