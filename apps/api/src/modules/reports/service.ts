import { reportKindSchema } from '@pulikkal/shared/schemas/reports';
import type { EpRep01Query, ReportKind } from '@pulikkal/shared/types';
import type { BranchDb } from '../../db/client';
import { AppError } from '../../lib/errors';
import {
  buildDriverExpenseReport,
  buildOtherIncomeReport,
  buildPaperworkReport,
  buildVehicleLogReport,
} from './other.queries';
import {
  buildClassesReport,
  buildCollectionsReport,
  buildDuesReport,
  buildExpensesReport,
  buildIncomeStatementReport,
  buildMessagesReport,
  buildPetrolReport,
  buildSafetyAttendanceReport,
  buildSalaryReport,
  buildStudentsReport,
  buildVoidsReport,
  type BuiltReport,
} from './queries';

export async function generateBranchReport(
  db: BranchDb,
  d1: D1Database,
  rawKind: string,
  q: EpRep01Query,
) {
  const kindParsed = reportKindSchema.safeParse(rawKind);
  if (!kindParsed.success) {
    throw new AppError('NOT_FOUND', { entity: 'report' });
  }
  const kind: ReportKind = kindParsed.data;

  if (kind !== 'dues' && (!q.from || !q.to)) {
    throw new AppError('VALIDATION', {
      fields: {
        ...(!q.from ? { from: 'Start date is required.' } : {}),
        ...(!q.to ? { to: 'End date is required.' } : {}),
      },
    });
  }
  if (q.from && q.to && q.to < q.from) {
    throw new AppError('VALIDATION', {
      fields: { to: 'The end date must be on or after the start date.' },
    });
  }

  let built: BuiltReport;
  switch (kind) {
    case 'collections':
      built = await buildCollectionsReport(d1, q);
      break;
    case 'dues':
      built = await buildDuesReport(d1, q);
      break;
    case 'income-statement':
      built = await buildIncomeStatementReport(d1, q);
      break;
    case 'expenses':
      built = await buildExpensesReport(d1, q);
      break;
    case 'salary':
      built = await buildSalaryReport(d1, q);
      break;
    case 'petrol':
      built = await buildPetrolReport(d1, q);
      break;
    case 'students':
      built = await buildStudentsReport(d1, q);
      break;
    case 'classes':
      built = await buildClassesReport(d1, q);
      break;
    case 'voids':
      built = await buildVoidsReport(d1, q);
      break;
    case 'messages':
      built = await buildMessagesReport(d1, q);
      break;
    case 'safety-attendance':
      built = await buildSafetyAttendanceReport(d1, q);
      break;
    case 'other-income':
      built = await buildOtherIncomeReport(d1, q);
      break;
    case 'vehicle-log':
      built = await buildVehicleLogReport(d1, q);
      break;
    case 'driver-expense':
      built = await buildDriverExpenseReport(d1, q);
      break;
    case 'paperwork':
      built = await buildPaperworkReport(db, d1, q);
      break;
  }

  return {
    kind,
    from: q.from ?? null,
    to: q.to ?? null,
    ...built,
  };
}
