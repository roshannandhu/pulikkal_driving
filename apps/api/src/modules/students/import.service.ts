import { addDays, parseLooseDate } from '@pulikkal/shared/dates';
import { toPaise } from '@pulikkal/shared/money';
import { cleanIndianPhone, isValidIndianPhone } from '@pulikkal/shared/phone';
import {
  categoryHasClasses,
  categoryHasLicence,
  isCategoryOffered,
  standardFeePaise,
} from '@pulikkal/shared/student-rules';
import type {
  BulkCommitRequest,
  BulkValidateRequest,
  ClientKind,
  ImportRow,
  ImportRowStatus,
  StudentCategory,
  StudentGender,
  StudentStage,
  User,
} from '@pulikkal/shared/types';
import type { BranchDb } from '../../db/client';
import type { BranchContext } from '../../env';
import { uid } from '../../lib/ids';
import { nowISO, todayBusinessDate } from '../../lib/time';
import { CODE_TOKEN, prepareEnqueue } from '../../wa/enqueue';
import { getBranchSettings } from '../settings/service';
import {
  listActiveInstructorsMap,
  listActiveStudentsPhones,
  listImportedRowNumbers,
} from './queries';

function formatPaiseForImport(paise: number): string {
  const rupees = Math.trunc(paise / 100);
  const rem = paise % 100;
  return rem === 0 ? String(rupees) : `${rupees}.${String(rem).padStart(2, '0')}`;
}

function normalizeImportGender(raw: string | undefined): {
  gender: StudentGender | null;
  recognized: boolean;
} {
  const trimmed = (raw ?? '').trim().toLowerCase();
  if (!trimmed) return { gender: null, recognized: false };
  if (trimmed === 'm' || trimmed === 'male' || trimmed === 'boy') {
    return { gender: 'male', recognized: true };
  }
  if (trimmed === 'f' || trimmed === 'female' || trimmed === 'girl') {
    return { gender: 'female', recognized: true };
  }
  return { gender: null, recognized: false };
}

interface ParsedImportRow {
  ok: boolean;
  name: string;
  whatsapp: string;
  altPhone: string | null;
  gender: StudentGender | null;
  genderMissing: boolean;
  dob: string | null;
  address: string | null;
  licenceClass: string;
  enrolDate: string;
  instructorName: string;
  instructorId: number | null;
  unknownInstructor: boolean;
  totalFeePaise: number;
  licenceAppNo: string | null;
  notes: string | null;
  paidPaise: number;
  classesDone: number;
  learnersPassedOn: string | null;
  testDate: string | null;
  errors: string[];
  warnings: string[];
  normalised: ImportRow;
}

function parseImportRow(
  row: ImportRow,
  opts: {
    category: StudentCategory;
    opening: boolean;
    today: string;
    defaultLicenceClass: string;
    licenceClasses: Awaited<ReturnType<typeof getBranchSettings>>['licence_classes'];
    defaultTotalClasses: number;
    instructorMap: Map<string, number>;
  },
): ParsedImportRow {
  const errors: string[] = [];
  const warnings: string[] = [];

  const name = row.name.trim();
  if (name.length < 2 || name.length > 80) {
    errors.push('Name is required (2 to 80 characters).');
  }

  const whatsapp = cleanIndianPhone(row.whatsapp);
  if (!isValidIndianPhone(whatsapp)) {
    errors.push('Enter a valid 10-digit Indian mobile number.');
  }

  let altPhone: string | null = null;
  const rawAlt = row.alt_phone?.trim() ?? '';
  if (rawAlt) {
    const cleanedAlt = cleanIndianPhone(rawAlt);
    if (!isValidIndianPhone(cleanedAlt)) {
      errors.push('Alternate phone must be a valid 10-digit Indian mobile number.');
    } else {
      altPhone = cleanedAlt;
    }
  }

  const { gender, recognized: genderRecognized } = normalizeImportGender(row.gender);
  const rawGenderTrimmed = (row.gender ?? '').trim();
  const genderMissing = !genderRecognized;
  if (rawGenderTrimmed && !genderRecognized) {
    warnings.push('Unrecognized gender; left blank.');
  } else if (!rawGenderTrimmed) {
    warnings.push('Gender is missing.');
  }

  const requestedClass = row.licence_class?.trim().toUpperCase() || opts.defaultLicenceClass;
  const cls = opts.licenceClasses.find((c) => c.code === requestedClass);
  if (!cls || !isCategoryOffered(cls, opts.category)) {
    errors.push(`Licence class "${requestedClass}" is not active or not offered for this type.`);
  }

  let enrolDate = opts.today;
  const rawEnrol = row.enrol_date?.trim() ?? '';
  if (rawEnrol) {
    const parsed = parseLooseDate(rawEnrol);
    if (!parsed) {
      errors.push('Enrolment date could not be understood.');
    } else if (parsed > opts.today) {
      errors.push('Enrolment date cannot be after today.');
    } else if (!opts.opening && parsed < addDays(opts.today, -365)) {
      errors.push('Enrolment date cannot be more than 365 days ago.');
    } else {
      enrolDate = parsed;
    }
  }

  let dob: string | null = null;
  const rawDob = row.dob?.trim() ?? '';
  if (rawDob) {
    const parsedDob = parseLooseDate(rawDob);
    if (!parsedDob || parsedDob > opts.today) {
      errors.push('Date of birth is invalid.');
    } else {
      dob = parsedDob;
    }
  }

  let instructorId: number | null = null;
  let instructorName = '';
  let unknownInstructor = false;
  const rawInst = row.instructor?.trim() ?? '';
  if (rawInst && categoryHasClasses(opts.category)) {
    const matched = opts.instructorMap.get(rawInst.toLowerCase());
    if (matched !== undefined) {
      instructorId = matched;
      instructorName = rawInst;
    } else {
      unknownInstructor = true;
      warnings.push(`Unknown instructor "${rawInst}"; left unassigned.`);
    }
  }

  const standardFee = cls ? standardFeePaise(cls, opts.category) : 0;
  let totalFeePaise = standardFee;
  const rawFee = row.total_fee?.trim() ?? '';
  if (rawFee) {
    const parsedFee = toPaise(rawFee);
    if (parsedFee === null || parsedFee > 100_000_000) {
      errors.push('Total fee is invalid.');
    } else {
      totalFeePaise = parsedFee;
    }
  }

  let paidPaise = 0;
  const rawPaid = row.amount_paid?.trim() ?? '';
  if (opts.opening && rawPaid) {
    const parsedPaid = toPaise(rawPaid);
    if (parsedPaid === null || parsedPaid > 100_000_000) {
      errors.push('Amount paid is invalid.');
    } else if (parsedPaid > totalFeePaise) {
      errors.push('Amount paid cannot exceed total fee.');
    } else {
      paidPaise = parsedPaid;
    }
  }

  let classesDone = 0;
  const rawClasses = row.classes_done?.trim() ?? '';
  if (opts.opening && categoryHasClasses(opts.category) && rawClasses) {
    if (!/^\d+$/.test(rawClasses)) {
      errors.push('Classes done must be a whole number.');
    } else {
      const n = Number(rawClasses);
      if (n > opts.defaultTotalClasses) {
        errors.push(`Classes done cannot exceed ${opts.defaultTotalClasses}.`);
      } else {
        classesDone = n;
      }
    }
  }

  let learnersPassedOn: string | null = null;
  const rawPassed = row.learners_passed_on?.trim() ?? '';
  if (opts.opening && rawPassed && categoryHasLicence(opts.category)) {
    const parsed = parseLooseDate(rawPassed);
    if (!parsed) {
      errors.push("Learner's pass date is invalid.");
    } else {
      learnersPassedOn = parsed;
    }
  }

  let testDate: string | null = null;
  const rawTest = row.test_date?.trim() ?? '';
  if (opts.opening && rawTest && categoryHasLicence(opts.category)) {
    const parsed = parseLooseDate(rawTest);
    if (!parsed) {
      errors.push('Test date is invalid.');
    } else {
      testDate = parsed;
    }
  }

  const normalised: ImportRow = {
    row_no: row.row_no,
    name,
    whatsapp,
    ...(gender ? { gender } : {}),
    ...(altPhone ? { alt_phone: altPhone } : {}),
    licence_class: requestedClass,
    enrol_date: enrolDate,
    ...(instructorName ? { instructor: instructorName } : {}),
    total_fee: formatPaiseForImport(totalFeePaise),
    ...(row.licence_app_no?.trim() ? { licence_app_no: row.licence_app_no.trim() } : {}),
    ...(row.address?.trim() ? { address: row.address.trim() } : {}),
    ...(dob ? { dob } : {}),
    ...(row.notes?.trim() ? { notes: row.notes.trim() } : {}),
    ...(opts.opening && paidPaise > 0 ? { amount_paid: formatPaiseForImport(paidPaise) } : {}),
    ...(opts.opening && classesDone > 0 ? { classes_done: String(classesDone) } : {}),
    ...(learnersPassedOn ? { learners_passed_on: learnersPassedOn } : {}),
    ...(testDate ? { test_date: testDate } : {}),
  };

  return {
    ok: errors.length === 0,
    name,
    whatsapp,
    altPhone,
    gender,
    genderMissing,
    dob,
    address: row.address?.trim() ? row.address.trim() : null,
    licenceClass: requestedClass,
    enrolDate,
    instructorName,
    instructorId,
    unknownInstructor,
    totalFeePaise,
    licenceAppNo: row.licence_app_no?.trim() ? row.licence_app_no.trim() : null,
    notes: row.notes?.trim() ? row.notes.trim() : null,
    paidPaise,
    classesDone,
    learnersPassedOn,
    testDate,
    errors,
    warnings,
    normalised,
  };
}

export async function validateBulkStudents(
  db: BranchDb,
  req: BulkValidateRequest,
) {
  const [settings, existingPhones, instructorMap] = await Promise.all([
    getBranchSettings(db),
    listActiveStudentsPhones(db),
    listActiveInstructorsMap(db),
  ]);

  const defaultLicenceClass =
    settings.licence_classes.find((c) => isCategoryOffered(c, req.category))?.code ??
    settings.licence_classes.find((c) => c.active)?.code ??
    'LMV';

  const today = todayBusinessDate();
  const seenPhones = new Set<string>();
  const summary = { valid: 0, warning: 0, duplicate: 0, invalid: 0 };

  const rows = req.rows.map((row) => {
    const parsed = parseImportRow(row, {
      category: req.category,
      opening: req.opening,
      today,
      defaultLicenceClass,
      licenceClasses: settings.licence_classes,
      defaultTotalClasses: settings.class_defaults.road_classes,
      instructorMap,
    });

    let status: ImportRowStatus = 'valid';
    const messages: string[] = [...parsed.errors];

    if (!parsed.ok) {
      status = 'invalid';
    } else if (existingPhones.has(parsed.whatsapp) || seenPhones.has(parsed.whatsapp)) {
      status = 'duplicate';
      messages.push('A student with this WhatsApp number already exists.');
    } else {
      seenPhones.add(parsed.whatsapp);
      if (parsed.warnings.length > 0) {
        status = 'warning';
        messages.push(...parsed.warnings);
      }
    }

    summary[status] += 1;
    return {
      row_no: row.row_no,
      status,
      messages,
      normalised: parsed.normalised,
    };
  });

  return { rows, summary };
}

export async function commitBulkStudents(
  db: BranchDb,
  d1: D1Database,
  branch: BranchContext,
  actor: User,
  client: ClientKind | null,
  req: BulkCommitRequest,
) {
  const [settings, existingPhones, alreadyImportedRows, instructorMap] = await Promise.all([
    getBranchSettings(db),
    listActiveStudentsPhones(db),
    listImportedRowNumbers(db, req.import_uid),
    listActiveInstructorsMap(db),
  ]);

  const defaultLicenceClass =
    settings.licence_classes.find((c) => isCategoryOffered(c, req.category))?.code ??
    settings.licence_classes.find((c) => c.active)?.code ??
    'LMV';

  const today = todayBusinessDate();
  const takesClasses = categoryHasClasses(req.category);
  const takesLicence = categoryHasLicence(req.category);
  // BR-STU-05, BR-IMP-07 (D-147): road + ground classes from the branch defaults; the opening row is road.
  const groundTotal = takesClasses ? settings.class_defaults.ground_classes : 0;
  const totalClasses = takesClasses ? settings.class_defaults.road_classes + groundTotal : 0;
  const hoursPerClass = takesClasses ? settings.class_defaults.hours_per_class : 0;

  const skipped: { row_no: number; reason: string }[] = [];
  const toInsert: {
    rowNo: number;
    studentUid: string;
    paymentUid: string | null;
    classUid: string | null;
    parsed: ParsedImportRow;
    stage: StudentStage;
  }[] = [];

  for (const row of req.rows) {
    if (alreadyImportedRows.has(row.row_no)) {
      continue;
    }
    const parsed = parseImportRow(row, {
      category: req.category,
      opening: req.opening,
      today,
      defaultLicenceClass,
      licenceClasses: settings.licence_classes,
      defaultTotalClasses: settings.class_defaults.road_classes,
      instructorMap,
    });
    if (!parsed.ok) {
      skipped.push({ row_no: row.row_no, reason: 'invalid' });
      continue;
    }
    if (existingPhones.has(parsed.whatsapp) && !req.include_duplicates) {
      skipped.push({ row_no: row.row_no, reason: 'duplicate' });
      continue;
    }

    existingPhones.add(parsed.whatsapp);

    let stage: StudentStage = 'enrolled';
    if (takesLicence) {
      if (parsed.testDate) stage = 'test_scheduled';
      else if (parsed.learnersPassedOn) stage = 'learners_passed';
    }

    toInsert.push({
      rowNo: row.row_no,
      studentUid: uid(),
      paymentUid: req.opening && parsed.paidPaise > 0 ? uid() : null,
      classUid: req.opening && takesClasses && parsed.classesDone > 0 ? uid() : null,
      parsed,
      stage,
    });
  }

  const at = nowISO();
  const paymentCount = toInsert.filter((item) => item.paymentUid !== null).length;

  const statements: D1PreparedStatement[] = [];

  if (toInsert.length > 0) {
    statements.push(
      d1
        .prepare("UPDATE counters SET value = value + ?1 WHERE name = 'student'")
        .bind(toInsert.length),
    );
  }
  if (paymentCount > 0) {
    statements.push(
      d1
        .prepare("UPDATE counters SET value = value + ?1 WHERE name = 'receipt'")
        .bind(paymentCount),
    );
  }

  let studentOffset = toInsert.length - 1;
  let paymentOffset = paymentCount - 1;

  for (const item of toInsert) {
    const p = item.parsed;
    statements.push(
      d1
        .prepare(
          `INSERT INTO students (
            uid, code, category, name, whatsapp, alt_phone, gender, dob, address,
            licence_class, licence_app_no, stage, enrol_date, learners_passed_on, test_date,
            instructor_staff_id, total_fee_paise, discount_paise, discount_reason,
            total_classes, hours_per_class, notes, import_uid, import_row,
            created_at, created_by, created_by_name, ground_total
          )
          SELECT
            ?1,
            printf('%s-%05d', ?2, (SELECT value FROM counters WHERE name = 'student') - ?3),
            ?4, ?5, ?6, ?7, ?8, ?9, ?10,
            ?11, ?12, ?13, ?14, ?15, ?16,
            ?17, ?18, 0, NULL,
            ?19, ?20, ?21, ?22, ?23,
            ?24, ?25, ?26, ?27`,
        )
        .bind(
          item.studentUid,
          branch.code_prefix,
          studentOffset,
          req.category,
          p.name,
          p.whatsapp,
          p.altPhone,
          p.gender,
          p.dob,
          p.address,
          p.licenceClass,
          p.licenceAppNo,
          item.stage,
          p.enrolDate,
          p.learnersPassedOn,
          p.testDate,
          p.instructorId,
          p.totalFeePaise,
          totalClasses,
          hoursPerClass,
          p.notes,
          req.import_uid,
          item.rowNo,
          at,
          actor.id,
          actor.name,
          groundTotal,
        ),
    );
    studentOffset -= 1;

    if (item.paymentUid) {
      statements.push(
        d1
          .prepare(
            `INSERT INTO payments (
              uid, student_id, kind, receipt_no, amount_paise, method, note,
              paid_on, opening, created_at, created_by, created_by_name
            )
            SELECT
              ?1,
              (SELECT id FROM students WHERE uid = ?2),
              'payment',
              printf('%s-R-%06d', ?3, (SELECT value FROM counters WHERE name = 'receipt') - ?4),
              ?5, 'other', 'Opening balance',
              ?6, 1, ?7, ?8, ?9`,
          )
          .bind(
            item.paymentUid,
            item.studentUid,
            branch.code_prefix,
            paymentOffset,
            p.paidPaise,
            p.enrolDate,
            at,
            actor.id,
            actor.name,
          ),
      );
      paymentOffset -= 1;
    }

    if (item.classUid) {
      statements.push(
        d1
          .prepare(
            `INSERT INTO class_log (
              uid, student_id, kind, delta, class_date, instructor_staff_id, note,
              created_at, created_by, created_by_name
            )
            SELECT
              ?1,
              (SELECT id FROM students WHERE uid = ?2),
              'opening', ?3, ?4, ?5, 'Opening classes',
              ?6, ?7, ?8`,
          )
          .bind(
            item.classUid,
            item.studentUid,
            p.classesDone,
            p.enrolDate,
            p.instructorId,
            at,
            actor.id,
            actor.name,
          ),
      );
    }
  }

  // Upsert cumulative import tracking and record audit row when rows were processed in this call.
  const processedAny = toInsert.length > 0 || skipped.length > 0;
  let queued = 0;
  if (req.send_welcome && !req.opening && settings.welcome.send_on_enrol && toInsert.length > 0) {
    const welcomeTemplate = await d1
      .prepare("SELECT body, enabled FROM wa_templates WHERE kind = 'welcome'")
      .first<{ body: string; enabled: number }>();
    for (const item of toInsert) {
      const p = item.parsed;
      const waPrep = await prepareEnqueue({
        d1,
        waSenderId: branch.wa_sender_id,
        kind: 'welcome',
        templateOverride: welcomeTemplate ?? null,
        student: {
          id: null,
          uid: item.studentUid,
          name: p.name,
          code: CODE_TOKEN,
          whatsapp: p.whatsapp,
          wa_blocked: false,
          wa_invalid: false,
        },
        values: {
          student_name: p.name,
          student_code: CODE_TOKEN,
          branch_name: settings.profile.name,
          branch_phone: settings.profile.phone,
          total_fee_paise: p.totalFeePaise,
          total_paid_paise: p.paidPaise,
          balance_paise: Math.max(0, p.totalFeePaise - p.paidPaise),
          mock_test_link: settings.welcome.mock_test_link,
        },
        dedupeKey: `welcome:${item.studentUid}`,
        actor: { id: actor.id, name: actor.name },
        relatedType: 'student',
        at,
      });
      if (waPrep.statement) {
        statements.push(waPrep.statement);
        queued += 1;
      }
    }
  }

  if (processedAny) {
    statements.push(
      d1
        .prepare(
          `INSERT INTO bulk_imports (
            uid, category, file_name, opening, send_welcome, total_rows, imported_rows, skipped_rows,
            created_at, created_by, created_by_name
          ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)
          ON CONFLICT(uid) DO UPDATE SET
            imported_rows = bulk_imports.imported_rows + excluded.imported_rows,
            skipped_rows = bulk_imports.skipped_rows + excluded.skipped_rows`,
        )
        .bind(
          req.import_uid,
          req.category,
          req.file_name,
          req.opening ? 1 : 0,
          req.send_welcome ? 1 : 0,
          req.total_rows,
          toInsert.length,
          skipped.length,
          at,
          actor.id,
          actor.name,
        ),
      d1
        .prepare(
          `INSERT INTO audit_log (
            at, actor_id, actor_name, actor_role, action, entity, entity_id, student_id,
            summary, before_json, after_json, client
          ) VALUES (?1, ?2, ?3, ?4, 'import.commit', 'students', NULL, NULL, ?5, NULL, ?6, ?7)`,
        )
        .bind(
          at,
          actor.id,
          actor.name,
          actor.role,
          `Imported ${toInsert.length} students from ${req.file_name}`,
          JSON.stringify({
            import_uid: req.import_uid,
            file_name: req.file_name,
            opening: req.opening,
            imported: toInsert.length,
            skipped: skipped.length,
            queued,
          }),
          client,
        ),
    );
  }

  if (statements.length > 0) {
    await d1.batch(statements);
  }

  return {
    imported: toInsert.length,
    skipped,
    queued,
  };
}
