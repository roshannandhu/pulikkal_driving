// Pure logic of the filters of "Past students" (docs/10 MOB-PAST-STUDENTS, BR-STU-16, D-091): the query of
// EP-STU-01 built from the folder, the search text and the filters of the sheet. No React and no Expo
// imports, so Vitest runs it (D-079).
import type { StudentsQuery } from '@pulikkal/shared';
import type { Category, Gender } from './student-form';

export interface PastFilters {
  // The folder of an instructor (BR-STU-16): all, the students with no instructor, or one instructor.
  folder: 'all' | 'none' | number;
  type: Category | null;
  licenceClass: string | null;
  gender: Gender | null;
  enrolFrom: string;
  enrolTo: string;
  licenceFrom: string;
  licenceTo: string;
}

export const NO_PAST_FILTERS: PastFilters = {
  folder: 'all',
  type: null,
  licenceClass: null,
  gender: null,
  enrolFrom: '',
  enrolTo: '',
  licenceFrom: '',
  licenceTo: '',
};

// The number shown on the "Filters" button: the filters of the sheet that are set (the folder is a chip).
export function activeFilterCount(filters: PastFilters): number {
  return [
    filters.type,
    filters.licenceClass,
    filters.gender,
    filters.enrolFrom,
    filters.enrolTo,
    filters.licenceFrom,
    filters.licenceTo,
  ].filter((value) => value !== null && value !== '').length;
}

// Past students, the ones with the latest licence first (docs/05 EP-STU-01 `past=yes`, `sort=licence_date`).
export function pastStudentsQuery(
  filters: PastFilters,
  search: string,
): Omit<StudentsQuery, 'cursor' | 'limit'> {
  const query: Omit<StudentsQuery, 'cursor' | 'limit'> = { past: 'yes', sort: 'licence_date' };
  const q = search.trim();
  if (q) query.q = q;
  if (filters.folder === 'none') query.instructor_id = 'none';
  else if (filters.folder !== 'all') query.instructor_id = String(filters.folder);
  if (filters.type) query.category = filters.type;
  if (filters.licenceClass) query.licence_class = filters.licenceClass;
  if (filters.gender) query.gender = filters.gender;
  if (filters.enrolFrom) query.enrol_from = filters.enrolFrom;
  if (filters.enrolTo) query.enrol_to = filters.enrolTo;
  if (filters.licenceFrom) query.licence_from = filters.licenceFrom;
  if (filters.licenceTo) query.licence_to = filters.licenceTo;
  return query;
}
