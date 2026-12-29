import {
  studentCategoryLabel,
  todayIST,
  type LicenceClassItem,
  type ReportColumn,
  type ReportRow,
  type StudentRow,
  type StudentsQuery,
} from '@pulikkal/shared';
import { api } from '../../lib/api';
import { buildReportTable, downloadBlob } from '../../lib/csv-export';
import { excelHeading, excelPeriodLabel, reportTableToXlsx } from '../../lib/xlsx-export';
import { licenceClassLabel } from './labels';

/** A list answer holds `StudentRow` for staff and `StudentLite` for an instructor (BR-STU-13). */
export function isStudentRow(val: unknown): val is StudentRow {
  return Boolean(val && typeof val === 'object' && 'money' in val);
}

const COLUMNS: ReportColumn[] = [
  { key: 'code', label: 'Code', type: 'text' },
  { key: 'name', label: 'Student', type: 'text' },
  { key: 'whatsapp', label: 'WhatsApp', type: 'text' },
  { key: 'type', label: 'Type', type: 'text' },
  { key: 'licence_class', label: 'Licence class', type: 'text' },
  { key: 'licence_no', label: 'Licence number', type: 'text' },
  { key: 'licence_issued_on', label: 'Licence issued', type: 'date' },
  { key: 'enrol_date', label: 'Joined', type: 'date' },
  { key: 'instructor', label: 'Instructor', type: 'text' },
  { key: 'total_fee', label: 'Fee', type: 'money' },
  { key: 'paid', label: 'Paid', type: 'money' },
  { key: 'balance', label: 'Balance', type: 'money' },
];

/** One row of the file for each student, in the order of the list (docs/09 SCR-PAST-STUDENTS "Download Excel"). */
export function pastStudentsRows(rows: readonly StudentRow[], classes?: LicenceClassItem[]): ReportRow[] {
  return rows.map((r) => ({
    code: r.code,
    name: r.name,
    whatsapp: r.whatsapp,
    type: studentCategoryLabel(r.category),
    licence_class: licenceClassLabel(r.licence_class, classes),
    licence_no: r.licence_no,
    licence_issued_on: r.licence_issued_on,
    enrol_date: r.enrol_date,
    instructor: r.instructor?.name ?? null,
    total_fee: r.money.total_fee_paise,
    paid: r.money.paid_paise,
    balance: r.money.balance_paise,
  }));
}

const PAGE_SIZE = '200';
// 200 pages of 200 students: far more than a school holds; stops a server that never ends the list.
const MAX_PAGES = 200;

/** Every past student the page's filters match, not only the rows already on the screen. */
export async function fetchAllPastStudents(filters: Omit<StudentsQuery, 'cursor'>): Promise<StudentRow[]> {
  const all: StudentRow[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const res = await api.epStu01({ ...filters, limit: PAGE_SIZE, ...(cursor ? { cursor } : {}) });
    for (const item of res.items) if (isStudentRow(item)) all.push(item);
    if (!res.next_cursor) return all;
    cursor = res.next_cursor;
  }
  return all;
}

/** Makes the `.xlsx` file of the Past students screen and saves it. Throws when it cannot be made. */
export async function downloadPastStudentsExcel(opts: {
  slug: string;
  branchName: string;
  filters: Omit<StudentsQuery, 'cursor'>;
  filtered: boolean;
  classes?: LicenceClassItem[];
}): Promise<number> {
  const students = await fetchAllPastStudents(opts.filters);
  const title = opts.filtered ? 'Past students (filtered)' : 'Past students';
  const table = buildReportTable(
    COLUMNS,
    pastStudentsRows(students, opts.classes),
    null,
    excelHeading(opts.branchName, title, excelPeriodLabel(null)),
  );
  const blob = await reportTableToXlsx(table, 'Past students');
  await downloadBlob(`${opts.slug}-past-students-${todayIST()}.xlsx`, blob);
  return students.length;
}
