import {
  epRep01QuerySchema,
  epRep01ResponseSchema,
  errorMessage,
  errorStatus,
  monthOf,
  reportKindSchema,
  studentCategoryLabel,
  todayIST,
  type EpRep01Query,
  type EpRep01Response,
  type ReportColumn,
  type ReportKind,
  type ReportRow,
} from '@pulikkal/shared';
import { hydrateStudent } from '../derive';
import type { BranchStore } from '../store';
import { computeSalaryMonth } from './staff';
import { MockHttpError, type RouteEntry } from './types';

function monthsBetween(from: string, to: string): string[] {
  const start = monthOf(from);
  const end = monthOf(to);
  const list: string[] = [];
  let [y, m] = start.split('-').map(Number);
  const [ey, em] = end.split('-').map(Number);
  while (y < ey || (y === ey && m <= em)) {
    list.push(`${y}-${String(m).padStart(2, '0')}`);
    m += 1;
    if (m > 12) {
      y += 1;
      m = 1;
    }
  }
  return list;
}

function buildCollections(branch: BranchStore, q: EpRep01Query): Pick<EpRep01Response, 'columns' | 'rows' | 'totals'> {
  const columns: ReportColumn[] = [
    { key: 'date', label: 'Date', type: 'date' },
    { key: 'receipt_no', label: 'Receipt', type: 'text' },
    { key: 'student', label: 'Student', type: 'text' },
    { key: 'kind', label: 'Type', type: 'text' },
    { key: 'method', label: 'Method', type: 'text' },
    { key: 'amount_paise', label: 'Amount', type: 'money' },
  ];
  const rows: ReportRow[] = [];
  let total = 0;
  for (const p of branch.payments) {
    if (p.voided_at !== null || p.opening) continue;
    if (q.from && p.paid_on < q.from) continue;
    if (q.to && p.paid_on > q.to) continue;
    if (q.method && p.method !== q.method) continue;
    const signed = p.kind === 'refund' ? -p.amount_paise : p.amount_paise;
    total += signed;
    rows.push({
      date: p.paid_on,
      receipt_no: p.receipt_no,
      student: p.student.name,
      kind: p.kind === 'refund' ? 'Refund' : 'Payment',
      method: p.method.toUpperCase(),
      amount_paise: signed,
    });
  }
  rows.sort((a, b) => String(b.date).localeCompare(String(a.date)));
  return {
    columns,
    rows,
    totals: {
      date: null,
      receipt_no: 'Total',
      student: null,
      kind: null,
      method: null,
      amount_paise: total,
    },
  };
}

function buildDues(branch: BranchStore, q: EpRep01Query): Pick<EpRep01Response, 'columns' | 'rows' | 'totals'> {
  const columns: ReportColumn[] = [
    { key: 'code', label: 'Code', type: 'text' },
    { key: 'student', label: 'Student', type: 'text' },
    { key: 'category', label: 'Category', type: 'text' },
    { key: 'test_date', label: 'Test date', type: 'date' },
    { key: 'total_fee_paise', label: 'Total fee', type: 'money' },
    { key: 'paid_paise', label: 'Paid', type: 'money' },
    { key: 'balance_paise', label: 'Balance', type: 'money' },
  ];
  const groupMemberIds =
    q.group_id && q.group_id !== 'none'
      ? new Set(branch.groupMembers.filter((m) => m.group_id === Number(q.group_id)).map((m) => m.student_id))
      : null;
  const anyGroupIds =
    q.group_id === 'none' ? new Set(branch.groupMembers.map((m) => m.student_id)) : null;

  const rows: ReportRow[] = [];
  let sumFee = 0;
  let sumPaid = 0;
  let sumBal = 0;

  for (const raw of branch.students) {
    if (raw.status !== 'active') continue;
    const s = hydrateStudent(branch, raw);
    if (s.money.balance_paise <= 0) continue;
    if (q.category && s.category !== q.category) continue;
    if (groupMemberIds && !groupMemberIds.has(s.id)) continue;
    if (anyGroupIds && anyGroupIds.has(s.id)) continue;
    sumFee += s.money.total_fee_paise;
    sumPaid += s.money.paid_paise;
    sumBal += s.money.balance_paise;
    rows.push({
      code: s.code,
      student: s.name,
      category: studentCategoryLabel(s.category),
      test_date: s.test_date,
      total_fee_paise: s.money.total_fee_paise,
      paid_paise: s.money.paid_paise,
      balance_paise: s.money.balance_paise,
    });
  }
  return {
    columns,
    rows,
    totals: {
      code: 'Total',
      student: null,
      category: null,
      test_date: null,
      total_fee_paise: sumFee,
      paid_paise: sumPaid,
      balance_paise: sumBal,
    },
  };
}

function buildStudents(branch: BranchStore, q: EpRep01Query): Pick<EpRep01Response, 'columns' | 'rows' | 'totals'> {
  const columns: ReportColumn[] = [
    { key: 'enrol_date', label: 'Enrolled', type: 'date' },
    { key: 'code', label: 'Code', type: 'text' },
    { key: 'student', label: 'Student', type: 'text' },
    { key: 'category', label: 'Category', type: 'text' },
    { key: 'licence_class', label: 'Class', type: 'text' },
    { key: 'stage', label: 'Stage', type: 'text' },
    { key: 'total_fee_paise', label: 'Total fee', type: 'money' },
    { key: 'paid_paise', label: 'Paid', type: 'money' },
  ];
  const rows: ReportRow[] = [];
  let sumFee = 0;
  let sumPaid = 0;
  for (const raw of branch.students) {
    if (q.from && raw.enrol_date < q.from) continue;
    if (q.to && raw.enrol_date > q.to) continue;
    if (q.category && raw.category !== q.category) continue;
    const s = hydrateStudent(branch, raw);
    sumFee += s.money.total_fee_paise;
    sumPaid += s.money.paid_paise;
    rows.push({
      enrol_date: s.enrol_date,
      code: s.code,
      student: s.name,
      category: studentCategoryLabel(s.category),
      licence_class: s.licence_class,
      stage: s.stage,
      total_fee_paise: s.money.total_fee_paise,
      paid_paise: s.money.paid_paise,
    });
  }
  return {
    columns,
    rows,
    totals: {
      enrol_date: null,
      code: 'Total',
      student: null,
      category: null,
      licence_class: null,
      stage: null,
      total_fee_paise: sumFee,
      paid_paise: sumPaid,
    },
  };
}

function buildClasses(branch: BranchStore, q: EpRep01Query): Pick<EpRep01Response, 'columns' | 'rows' | 'totals'> {
  const columns: ReportColumn[] = [
    { key: 'instructor', label: 'Instructor', type: 'text' },
    { key: 'code', label: 'Code', type: 'text' },
    { key: 'student', label: 'Student', type: 'text' },
    { key: 'classes', label: 'Classes', type: 'number' },
  ];
  const studentMap = new Map(branch.students.map((s) => [s.id, s]));
  const agg = new Map<string, { instructor: string; code: string; student: string; classes: number }>();

  for (const e of branch.classLog) {
    if (q.from && e.class_date < q.from) continue;
    if (q.to && e.class_date > q.to) continue;
    if (q.instructor_id && e.instructor?.id !== Number(q.instructor_id)) continue;
    const stu = studentMap.get(e.student_id);
    if (!stu) continue;
    const key = `${e.instructor?.id ?? 0}:${e.student_id}`;
    const existing = agg.get(key) ?? {
      instructor: e.instructor?.name ?? 'No instructor',
      code: stu.code,
      student: stu.name,
      classes: 0,
    };
    existing.classes += e.delta;
    agg.set(key, existing);
  }
  const rows: ReportRow[] = [...agg.values()].sort(
    (a, b) => a.instructor.localeCompare(b.instructor) || a.student.localeCompare(b.student),
  );
  const total = rows.reduce((sum, r) => sum + Number(r.classes ?? 0), 0);
  return {
    columns,
    rows,
    totals: { instructor: 'Total', code: null, student: null, classes: total },
  };
}

function buildExpenses(branch: BranchStore, q: EpRep01Query): Pick<EpRep01Response, 'columns' | 'rows' | 'totals'> {
  const columns: ReportColumn[] = [
    { key: 'txn_date', label: 'Date', type: 'date' },
    { key: 'category', label: 'Category', type: 'text' },
    { key: 'note', label: 'Note', type: 'text' },
    { key: 'method', label: 'Method', type: 'text' },
    { key: 'amount_paise', label: 'Amount', type: 'money' },
  ];
  const rows: ReportRow[] = [];
  let total = 0;
  for (const t of branch.transactions) {
    if (t.voided_at !== null || t.type !== 'expense') continue;
    if (q.from && t.txn_date < q.from) continue;
    if (q.to && t.txn_date > q.to) continue;
    if (q.category_id && t.category.id !== Number(q.category_id)) continue;
    total += t.amount_paise;
    rows.push({
      txn_date: t.txn_date,
      category: t.category.name,
      note: t.note,
      method: t.method.toUpperCase(),
      amount_paise: t.amount_paise,
    });
  }
  rows.sort((a, b) => String(b.txn_date).localeCompare(String(a.txn_date)));
  return {
    columns,
    rows,
    totals: { txn_date: null, category: 'Total', note: null, method: null, amount_paise: total },
  };
}

function buildPetrol(branch: BranchStore, q: EpRep01Query): Pick<EpRep01Response, 'columns' | 'rows' | 'totals'> {
  const columns: ReportColumn[] = [
    { key: 'vehicle_no', label: 'Vehicle', type: 'text' },
    { key: 'entries', label: 'Entries', type: 'number' },
    { key: 'litres', label: 'Litres', type: 'number' },
    { key: 'amount_paise', label: 'Amount', type: 'money' },
    { key: 'distance_km', label: 'Distance (km)', type: 'number' },
    { key: 'cost_per_km_paise', label: 'Cost/km', type: 'money' },
  ];
  const vehicleFilter = q.vehicle_no?.replace(/\s+/g, '').toUpperCase();
  const byVehicle = new Map<
    string,
    { entries: number; litresMilli: number; amount: number; minOdo: number | null; maxOdo: number | null }
  >();
  for (const t of branch.transactions) {
    if (t.voided_at !== null || t.category.system_key !== 'petrol' || !t.vehicle_no) continue;
    if (q.from && t.txn_date < q.from) continue;
    if (q.to && t.txn_date > q.to) continue;
    if (vehicleFilter && t.vehicle_no !== vehicleFilter) continue;
    const agg = byVehicle.get(t.vehicle_no) ?? {
      entries: 0,
      litresMilli: 0,
      amount: 0,
      minOdo: null,
      maxOdo: null,
    };
    agg.entries += 1;
    agg.litresMilli += t.litres_milli ?? 0;
    agg.amount += t.amount_paise;
    if (t.odometer_km !== null) {
      agg.minOdo = agg.minOdo === null ? t.odometer_km : Math.min(agg.minOdo, t.odometer_km);
      agg.maxOdo = agg.maxOdo === null ? t.odometer_km : Math.max(agg.maxOdo, t.odometer_km);
    }
    byVehicle.set(t.vehicle_no, agg);
  }
  const rows: ReportRow[] = [];
  let sumEntries = 0;
  let sumLitresMilli = 0;
  let sumAmount = 0;
  for (const [vehicle_no, agg] of byVehicle.entries()) {
    const distance =
      agg.minOdo !== null && agg.maxOdo !== null && agg.maxOdo > agg.minOdo
        ? agg.maxOdo - agg.minOdo
        : null;
    const costPerKm = distance && distance > 0 ? Math.round(agg.amount / distance) : null;
    sumEntries += agg.entries;
    sumLitresMilli += agg.litresMilli;
    sumAmount += agg.amount;
    rows.push({
      vehicle_no,
      entries: agg.entries,
      litres: Number((agg.litresMilli / 1000).toFixed(3)),
      amount_paise: agg.amount,
      distance_km: distance,
      cost_per_km_paise: costPerKm,
    });
  }
  return {
    columns,
    rows,
    totals: {
      vehicle_no: 'Total',
      entries: sumEntries,
      litres: Number((sumLitresMilli / 1000).toFixed(3)),
      amount_paise: sumAmount,
      distance_km: null,
      cost_per_km_paise: null,
    },
  };
}

function buildSalary(branch: BranchStore, q: EpRep01Query): Pick<EpRep01Response, 'columns' | 'rows' | 'totals'> {
  const columns: ReportColumn[] = [
    { key: 'staff', label: 'Staff', type: 'text' },
    { key: 'month', label: 'Month', type: 'text' },
    { key: 'payable_paise', label: 'Payable', type: 'money' },
    { key: 'paid_paise', label: 'Paid', type: 'money' },
    { key: 'pending_paise', label: 'Pending', type: 'money' },
    { key: 'bonus_paise', label: 'Bonus', type: 'money' },
  ];
  const months = q.from && q.to ? monthsBetween(q.from, q.to) : [];
  const staffList = branch.staff.filter((s) =>
    q.staff_id ? s.id === Number(q.staff_id) : s.active,
  );
  const rows: ReportRow[] = [];
  let sumPayable = 0;
  let sumPaid = 0;
  let sumPending = 0;
  let sumBonus = 0;
  for (const s of staffList) {
    for (const m of months) {
      const sm = computeSalaryMonth(branch, s, m);
      sumPayable += sm.payable_paise;
      sumPaid += sm.paid_paise;
      sumPending += sm.pending_paise;
      sumBonus += sm.bonus_paise;
      rows.push({
        staff: s.name,
        month: m,
        payable_paise: sm.payable_paise,
        paid_paise: sm.paid_paise,
        pending_paise: sm.pending_paise,
        bonus_paise: sm.bonus_paise,
      });
    }
  }
  return {
    columns,
    rows,
    totals: {
      staff: 'Total',
      month: null,
      payable_paise: sumPayable,
      paid_paise: sumPaid,
      pending_paise: sumPending,
      bonus_paise: sumBonus,
    },
  };
}

function buildIncomeStatement(
  branch: BranchStore,
  q: EpRep01Query,
): Pick<EpRep01Response, 'columns' | 'rows' | 'totals'> {
  const columns: ReportColumn[] = [
    { key: 'month', label: 'Month', type: 'text' },
    { key: 'fee_income_paise', label: 'Fee income', type: 'money' },
    { key: 'other_income_paise', label: 'Other income', type: 'money' },
    { key: 'expenses_paise', label: 'Expenses', type: 'money' },
    { key: 'net_paise', label: 'Net', type: 'money' },
  ];
  const months = q.from && q.to ? monthsBetween(q.from, q.to) : [];
  const rows: ReportRow[] = [];
  let sumFee = 0;
  let sumOther = 0;
  let sumExp = 0;
  for (const m of months) {
    let fee = 0;
    for (const p of branch.payments) {
      if (p.voided_at !== null || p.opening || monthOf(p.paid_on) !== m) continue;
      fee += p.kind === 'refund' ? -p.amount_paise : p.amount_paise;
    }
    let other = 0;
    let exp = 0;
    for (const t of branch.transactions) {
      if (t.voided_at !== null || monthOf(t.txn_date) !== m) continue;
      if (t.type === 'income') other += t.amount_paise;
      else exp += t.amount_paise;
    }
    const net = fee + other - exp;
    sumFee += fee;
    sumOther += other;
    sumExp += exp;
    rows.push({
      month: m,
      fee_income_paise: fee,
      other_income_paise: other,
      expenses_paise: exp,
      net_paise: net,
    });
  }
  return {
    columns,
    rows,
    totals: {
      month: 'Total',
      fee_income_paise: sumFee,
      other_income_paise: sumOther,
      expenses_paise: sumExp,
      net_paise: sumFee + sumOther - sumExp,
    },
  };
}

function buildVoids(branch: BranchStore, q: EpRep01Query): Pick<EpRep01Response, 'columns' | 'rows' | 'totals'> {
  const columns: ReportColumn[] = [
    { key: 'date', label: 'Date', type: 'date' },
    { key: 'type', label: 'Type', type: 'text' },
    { key: 'reference', label: 'Entry', type: 'text' },
    { key: 'amount_paise', label: 'Amount', type: 'money' },
    { key: 'voided_by', label: 'Cancelled by', type: 'text' },
    { key: 'reason', label: 'Reason', type: 'text' },
  ];
  const rows: ReportRow[] = [];
  let sum = 0;
  for (const p of branch.payments) {
    if (p.voided_at === null) continue;
    if (q.from && p.paid_on < q.from) continue;
    if (q.to && p.paid_on > q.to) continue;
    sum += p.amount_paise;
    rows.push({
      date: p.paid_on,
      type: p.kind === 'refund' ? 'Refund' : 'Payment',
      reference: `${p.receipt_no} · ${p.student.name}`,
      amount_paise: p.amount_paise,
      voided_by: p.voided_by_name,
      reason: p.void_reason,
    });
  }
  for (const t of branch.transactions) {
    if (t.voided_at === null) continue;
    if (q.from && t.txn_date < q.from) continue;
    if (q.to && t.txn_date > q.to) continue;
    sum += t.amount_paise;
    rows.push({
      date: t.txn_date,
      type: t.type === 'income' ? 'Other income' : 'Expense',
      reference: `${t.category.name}${t.note ? ` · ${t.note}` : ''}`,
      amount_paise: t.amount_paise,
      voided_by: t.voided_by_name,
      reason: t.void_reason,
    });
  }
  rows.sort((a, b) => String(b.date).localeCompare(String(a.date)));
  return {
    columns,
    rows,
    totals: {
      date: null,
      type: 'Total',
      reference: `${rows.length} cancelled`,
      amount_paise: sum,
      voided_by: null,
      reason: null,
    },
  };
}

function buildMessages(branch: BranchStore, q: EpRep01Query): Pick<EpRep01Response, 'columns' | 'rows' | 'totals'> {
  const columns: ReportColumn[] = [
    { key: 'template_kind', label: 'Message type', type: 'text' },
    { key: 'status', label: 'Status', type: 'text' },
    { key: 'count', label: 'Count', type: 'number' },
  ];
  const counts = new Map<string, { template_kind: string; status: string; count: number }>();
  for (const o of branch.outbox) {
    const day = todayIST(new Date(o.created_at));
    if (q.from && day < q.from) continue;
    if (q.to && day > q.to) continue;
    const key = `${o.template_kind}:${o.status}`;
    const entry = counts.get(key) ?? { template_kind: o.template_kind, status: o.status, count: 0 };
    entry.count += 1;
    counts.set(key, entry);
  }
  const rows: ReportRow[] = [...counts.values()].sort(
    (a, b) => a.template_kind.localeCompare(b.template_kind) || a.status.localeCompare(b.status),
  );
  const total = rows.reduce((sum, r) => sum + Number(r.count ?? 0), 0);
  return {
    columns,
    rows,
    totals: { template_kind: 'Total', status: null, count: total },
  };
}

function buildSafetyAttendance(
  branch: BranchStore,
  q: EpRep01Query,
): Pick<EpRep01Response, 'columns' | 'rows' | 'totals'> {
  const columns: ReportColumn[] = [
    { key: 'class_date', label: 'Date', type: 'date' },
    { key: 'name', label: 'Class', type: 'text' },
    { key: 'status', label: 'Status', type: 'text' },
    { key: 'invited', label: 'Invited', type: 'number' },
    { key: 'present', label: 'Present', type: 'number' },
    { key: 'absent', label: 'Absent', type: 'number' },
  ];
  const rows: ReportRow[] = [];
  let sumInv = 0;
  let sumPres = 0;
  let sumAbs = 0;
  for (const c of branch.safetyClasses) {
    if (q.from && c.class_date < q.from) continue;
    if (q.to && c.class_date > q.to) continue;
    const att = branch.attendance.filter((a) => a.class_id === c.id);
    const invited = att.length;
    const present = att.filter((a) => a.status === 'present').length;
    const absent = att.filter((a) => a.status === 'absent').length;
    sumInv += invited;
    sumPres += present;
    sumAbs += absent;
    rows.push({
      class_date: c.class_date,
      name: c.name,
      status: c.status,
      invited,
      present,
      absent,
    });
  }
  rows.sort((a, b) => String(b.class_date).localeCompare(String(a.class_date)));
  return {
    columns,
    rows,
    totals: {
      class_date: null,
      name: 'Total',
      status: null,
      invited: sumInv,
      present: sumPres,
      absent: sumAbs,
    },
  };
}

type Built = Pick<EpRep01Response, 'columns' | 'rows' | 'totals'>;

/** D-111 other-income: the non-cancelled income rows, paperwork payments included (BR-TXN-06). */
function buildOtherIncome(branch: BranchStore, q: EpRep01Query): Built {
  const columns: ReportColumn[] = [
    { key: 'txn_date', label: 'Date', type: 'date' },
    { key: 'category', label: 'Category', type: 'text' },
    { key: 'note', label: 'Note', type: 'text' },
    { key: 'method', label: 'Method', type: 'text' },
    { key: 'amount_paise', label: 'Amount', type: 'money' },
    { key: 'entered_by', label: 'Entered by', type: 'text' },
    { key: 'job', label: 'Job', type: 'text' },
  ];
  const rows: ReportRow[] = [];
  let total = 0;
  for (const t of branch.transactions) {
    if (t.voided_at !== null || t.type !== 'income') continue;
    if (q.from && t.txn_date < q.from) continue;
    if (q.to && t.txn_date > q.to) continue;
    if (q.category_id && t.category.id !== Number(q.category_id)) continue;
    total += t.amount_paise;
    const job = t.link?.kind === 'job' ? branch.jobs.find((j) => j.id === t.link?.id) : undefined;
    rows.push({
      txn_date: t.txn_date,
      category: t.category.name,
      note: t.note,
      method: t.method.toUpperCase(),
      amount_paise: t.amount_paise,
      entered_by: t.created_by_name,
      job: job?.customer_name ?? null,
    });
  }
  rows.sort((a, b) => String(b.txn_date).localeCompare(String(a.txn_date)));
  return {
    columns,
    rows,
    totals: {
      txn_date: null,
      category: 'Total',
      note: null,
      method: null,
      amount_paise: total,
      entered_by: null,
      job: null,
    },
  };
}

function vehicleLogsOf(branch: BranchStore, q: EpRep01Query) {
  const vehicleFilter = q.vehicle_no?.replace(/\s+/g, '').toUpperCase();
  return branch.vehicleLogs.filter(
    (l) =>
      l.voided_at === null &&
      (!q.from || l.log_date >= q.from) &&
      (!q.to || l.log_date <= q.to) &&
      (!vehicleFilter || l.vehicle.vehicle_no === vehicleFilter) &&
      (!q.staff_id || l.driver.id === Number(q.staff_id)),
  );
}

const fuelOf = (l: BranchStore['vehicleLogs'][number]) => l.fuel_entry?.amount_paise ?? 0;
const litresOf = (l: BranchStore['vehicleLogs'][number]) => l.fuel_entry?.litres_milli ?? 0;
const otherOf = (l: BranchStore['vehicleLogs'][number]) =>
  l.other_expenses.reduce((sum, e) => sum + e.amount_paise, 0);
const perKm = (total: number, km: number) => (km > 0 ? Math.round(total / km) : null);

/** D-111 vehicle-log: the non-cancelled entries; the total row equals EP-VEH-02 `totals` (BR-VEH-08). */
function buildVehicleLog(branch: BranchStore, q: EpRep01Query): Built {
  const columns: ReportColumn[] = [
    { key: 'log_date', label: 'Date', type: 'date' },
    { key: 'vehicle', label: 'Vehicle', type: 'text' },
    { key: 'driver', label: 'Driver', type: 'text' },
    { key: 'start_km', label: 'Start km', type: 'number' },
    { key: 'end_km', label: 'End km', type: 'number' },
    { key: 'km', label: 'Km', type: 'number' },
    { key: 'fuel_paise', label: 'Fuel', type: 'money' },
    { key: 'other_paise', label: 'Other expenses', type: 'money' },
    { key: 'total_paise', label: 'Total', type: 'money' },
    { key: 'cost_per_km_paise', label: 'Cost per km', type: 'money' },
    { key: 'litres', label: 'Litres', type: 'number' },
    { key: 'note', label: 'Note', type: 'text' },
  ];
  const logs = vehicleLogsOf(branch, q).sort(
    (a, b) => b.log_date.localeCompare(a.log_date) || b.id - a.id,
  );
  const rows: ReportRow[] = logs.map((l) => ({
    log_date: l.log_date,
    vehicle: l.vehicle.vehicle_no,
    driver: l.driver.name,
    start_km: l.start_km,
    end_km: l.end_km,
    km: l.km,
    fuel_paise: fuelOf(l),
    other_paise: otherOf(l),
    total_paise: l.total_paise,
    cost_per_km_paise: perKm(l.total_paise, l.km),
    litres: litresOf(l) / 1000,
    note: l.note,
  }));
  const km = logs.reduce((s, l) => s + l.km, 0);
  const total = logs.reduce((s, l) => s + l.total_paise, 0);
  return {
    columns,
    rows,
    totals: {
      log_date: null,
      vehicle: 'Total',
      driver: null,
      start_km: null,
      end_km: null,
      km,
      fuel_paise: logs.reduce((s, l) => s + fuelOf(l), 0),
      other_paise: logs.reduce((s, l) => s + otherOf(l), 0),
      total_paise: total,
      cost_per_km_paise: perKm(total, km),
      litres: logs.reduce((s, l) => s + litresOf(l), 0) / 1000,
      note: null,
    },
  };
}

/** D-111 driver-expense: the vehicle log entries added up for each driver and vehicle. */
function buildDriverExpense(branch: BranchStore, q: EpRep01Query): Built {
  const columns: ReportColumn[] = [
    { key: 'driver', label: 'Driver', type: 'text' },
    { key: 'vehicle', label: 'Vehicle', type: 'text' },
    { key: 'entries', label: 'Entries', type: 'number' },
    { key: 'km', label: 'Km', type: 'number' },
    { key: 'fuel_paise', label: 'Fuel', type: 'money' },
    { key: 'litres', label: 'Litres', type: 'number' },
    { key: 'other_paise', label: 'Other expenses', type: 'money' },
    { key: 'total_paise', label: 'Total', type: 'money' },
    { key: 'cost_per_km_paise', label: 'Cost per km', type: 'money' },
  ];
  const groups = new Map<string, ReturnType<typeof vehicleLogsOf>>();
  for (const l of vehicleLogsOf(branch, q)) {
    const key = `${l.driver.id}|${l.vehicle.vehicle_no}`;
    groups.set(key, [...(groups.get(key) ?? []), l]);
  }
  const sum = (logs: ReturnType<typeof vehicleLogsOf>) => {
    const km = logs.reduce((s, l) => s + l.km, 0);
    const total = logs.reduce((s, l) => s + l.total_paise, 0);
    return {
      entries: logs.length,
      km,
      fuel_paise: logs.reduce((s, l) => s + fuelOf(l), 0),
      litres: logs.reduce((s, l) => s + litresOf(l), 0) / 1000,
      other_paise: logs.reduce((s, l) => s + otherOf(l), 0),
      total_paise: total,
      cost_per_km_paise: perKm(total, km),
    };
  };
  const rows: ReportRow[] = [...groups.values()]
    .map((logs) => ({ driver: logs[0].driver.name, vehicle: logs[0].vehicle.vehicle_no, ...sum(logs) }))
    .sort((a, b) => a.driver.localeCompare(b.driver) || a.vehicle.localeCompare(b.vehicle));
  return {
    columns,
    rows,
    totals: { driver: 'Total', vehicle: null, ...sum([...groups.values()].flat()) },
  };
}

/** D-111 paperwork: every status; a cancelled job shows Agreed fee 0 and Balance 0 (BR-JOB-03). */
function buildPaperwork(branch: BranchStore, q: EpRep01Query): Built {
  const columns: ReportColumn[] = [
    { key: 'received_on', label: 'Received on', type: 'date' },
    { key: 'customer', label: 'Customer', type: 'text' },
    { key: 'phone', label: 'Phone', type: 'text' },
    { key: 'vehicle', label: 'Vehicle', type: 'text' },
    { key: 'kind', label: 'Kind', type: 'text' },
    { key: 'status', label: 'Status', type: 'text' },
    { key: 'agreed_paise', label: 'Agreed fee', type: 'money' },
    { key: 'paid_paise', label: 'Paid', type: 'money' },
    { key: 'balance_paise', label: 'Balance', type: 'money' },
  ];
  let agreed = 0;
  let paidSum = 0;
  let balance = 0;
  const rows: ReportRow[] = [];
  const jobs = branch.jobs
    .filter((j) => (!q.from || j.received_on >= q.from) && (!q.to || j.received_on <= q.to))
    .sort((a, b) => b.received_on.localeCompare(a.received_on) || b.id - a.id);
  for (const j of jobs) {
    const paid = branch.transactions
      .filter((t) => t.link?.kind === 'job' && t.link.id === j.id && t.voided_at === null)
      .reduce((s, t) => s + t.amount_paise, 0);
    const cancelled = j.status === 'cancelled';
    const agreedFee = cancelled ? 0 : j.agreed_fee_paise;
    const bal = cancelled ? 0 : Math.max(0, j.agreed_fee_paise - paid);
    agreed += agreedFee;
    paidSum += paid;
    balance += bal;
    rows.push({
      received_on: j.received_on,
      customer: j.customer_name,
      phone: j.phone,
      vehicle: j.vehicle_no,
      kind: branch.settings.paperwork_kinds.find((k) => k.code === j.kind)?.label ?? j.kind,
      status: j.status.charAt(0).toUpperCase() + j.status.slice(1).replace(/_/g, ' '),
      agreed_paise: agreedFee,
      paid_paise: paid,
      balance_paise: bal,
    });
  }
  return {
    columns,
    rows,
    totals: {
      received_on: null,
      customer: 'Total',
      phone: null,
      vehicle: null,
      kind: null,
      status: null,
      agreed_paise: agreed,
      paid_paise: paidSum,
      balance_paise: balance,
    },
  };
}

const BUILDERS: Record<
  ReportKind,
  (branch: BranchStore, q: EpRep01Query) => Pick<EpRep01Response, 'columns' | 'rows' | 'totals'>
> = {
  collections: buildCollections,
  dues: buildDues,
  students: buildStudents,
  classes: buildClasses,
  expenses: buildExpenses,
  petrol: buildPetrol,
  salary: buildSalary,
  'income-statement': buildIncomeStatement,
  voids: buildVoids,
  messages: buildMessages,
  'safety-attendance': buildSafetyAttendance,
  'other-income': buildOtherIncome,
  'vehicle-log': buildVehicleLog,
  'driver-expense': buildDriverExpense,
  paperwork: buildPaperwork,
};

export const reportRoutes: RouteEntry[] = [
  {
    ep: 'EP-REP-01',
    method: 'GET',
    path: '/api/reports/:kind',
    branchScoped: true,
    query: epRep01QuerySchema,
    response: epRep01ResponseSchema,
    run({ params, query, branch }) {
      const kindParsed = reportKindSchema.safeParse(params.kind);
      if (!kindParsed.success) {
        throw new MockHttpError({
          status: errorStatus('NOT_FOUND'),
          code: 'NOT_FOUND',
          message: 'Report not found.',
        });
      }
      const kind = kindParsed.data;
      const q = query as EpRep01Query;

      if (kind !== 'dues' && (!q.from || !q.to)) {
        throw new MockHttpError({
          status: errorStatus('VALIDATION'),
          code: 'VALIDATION',
          message: errorMessage('VALIDATION'),
          fields: {
            ...(!q.from ? { from: 'Start date is required.' } : {}),
            ...(!q.to ? { to: 'End date is required.' } : {}),
          },
        });
      }
      if (q.from && q.to && q.to < q.from) {
        throw new MockHttpError({
          status: errorStatus('VALIDATION'),
          code: 'VALIDATION',
          message: 'The end date must be on or after the start date.',
          fields: { to: 'The end date must be on or after the start date.' },
        });
      }

      const built = BUILDERS[kind](branch!, q);
      return {
        kind,
        from: q.from ?? null,
        to: q.to ?? null,
        ...built,
      };
    },
  },
];
