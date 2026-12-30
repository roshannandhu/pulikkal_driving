-- D-136 (docs/03 section 3.3): a student an instructor adds is not a `students` row until staff or the
-- Super Admin approve it (BR-STU-19, BR-STU-23). Until then it is one row here, so no query on `students`
-- can see it; `students`, its triggers and its indexes do not change.
CREATE TABLE pending_students (
  id                  INTEGER PRIMARY KEY,
  uid                 TEXT    NOT NULL UNIQUE,
  instructor_staff_id INTEGER NOT NULL REFERENCES staff(id),     -- the instructor who added the student
  form_json           TEXT    NOT NULL,                          -- the body of EP-STU-19 as the shared schema accepted it (05 §3, InstructorEnrolForm)
  requested_at        TEXT    NOT NULL,
  status              TEXT    NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  decided_at          TEXT,
  decided_by_name     TEXT,
  reject_reason       TEXT,
  student_id          INTEGER REFERENCES students(id),           -- the student made by the approval
  CHECK ((status = 'pending'  AND decided_at IS NULL AND decided_by_name IS NULL AND reject_reason IS NULL AND student_id IS NULL)
      OR (status = 'approved' AND decided_at IS NOT NULL AND decided_by_name IS NOT NULL AND reject_reason IS NULL AND student_id IS NOT NULL)
      OR (status = 'rejected' AND decided_at IS NOT NULL AND decided_by_name IS NOT NULL AND reject_reason IS NOT NULL AND student_id IS NULL))
);
CREATE INDEX pending_students_status ON pending_students(status, instructor_staff_id);

-- a row changes once: pending -> approved or rejected, and only its decision columns
CREATE TRIGGER pending_students_guard BEFORE UPDATE ON pending_students
BEGIN
  SELECT RAISE(ABORT, 'PENDING_STUDENT_IMMUTABLE')
   WHERE OLD.status <> 'pending' OR NEW.status NOT IN ('approved','rejected')
      OR NEW.id IS NOT OLD.id OR NEW.uid IS NOT OLD.uid OR NEW.instructor_staff_id IS NOT OLD.instructor_staff_id
      OR NEW.form_json IS NOT OLD.form_json OR NEW.requested_at IS NOT OLD.requested_at;
END;

-- never deleted, except the approved row of a student who is deleted whole (D-120, docs/03 section 3.3)
CREATE TRIGGER pending_students_no_delete BEFORE DELETE ON pending_students
BEGIN
  SELECT RAISE(ABORT, 'PENDING_STUDENT_IMMUTABLE')
   WHERE COALESCE((SELECT deleting FROM students WHERE id = OLD.student_id), 0) <> 1;
END;

-- BR-STU-18 (D-136): taking fees and the three add-student types are on for every instructor unless the
-- Super Admin switches them off; extra classes stay as they are (off until switched on).
UPDATE staff
   SET can_collect_fees = 1, can_add_learning_licence = 1, can_add_learning = 1, can_add_licence_only = 1
 WHERE is_instructor = 1;
