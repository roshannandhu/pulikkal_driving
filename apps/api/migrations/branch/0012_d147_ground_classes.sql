-- D-147: road classes and ground classes (the H and 8 tracks).
-- Additive only: three columns, the two class triggers replaced, and one row change for students.
-- No table is rebuilt, nothing is dropped, no class_log, payment, audit or settings row is touched.
-- The Worker deployed before D-147 keeps working on this schema (it never names the new columns).

-- 1. The ground part of a student's classes. total_classes and completed_classes keep counting both kinds.
ALTER TABLE students ADD COLUMN ground_total INTEGER NOT NULL DEFAULT 0
  CHECK (ground_total BETWEEN 0 AND total_classes);

-- A cache, written only by class_log_after_insert (like completed_classes, docs/03 section 6).
ALTER TABLE students ADD COLUMN ground_completed INTEGER NOT NULL DEFAULT 0
  CHECK ((ground_completed BETWEEN 0 AND ground_total)
     AND ((completed_classes - ground_completed) BETWEEN 0 AND (total_classes - ground_total)));

-- 2. Every class entry is a road class or a ground class; the entries made before D-147 read as road.
ALTER TABLE class_log ADD COLUMN class_type TEXT NOT NULL DEFAULT 'road'
  CHECK (class_type IN ('road', 'ground'));

-- 3. Each kind has its own cap, and the ground cache follows the ground entries.
DROP TRIGGER class_log_guard_insert;
CREATE TRIGGER class_log_guard_insert BEFORE INSERT ON class_log
BEGIN
  SELECT RAISE(ABORT, 'NOT_A_LEARNING_STUDENT')
   WHERE (SELECT category FROM students WHERE id = NEW.student_id) NOT IN ('learning_licence','learning');
  SELECT RAISE(ABORT, 'STUDENT_ARCHIVED')
   WHERE NEW.kind <> 'opening' AND (SELECT status FROM students WHERE id = NEW.student_id) <> 'active';
  SELECT RAISE(ABORT, 'CLASS_COUNT_OUT_OF_RANGE')
   WHERE (SELECT completed_classes + NEW.delta < 0 OR completed_classes + NEW.delta > total_classes
            FROM students WHERE id = NEW.student_id);
  SELECT RAISE(ABORT, 'CLASS_COUNT_OUT_OF_RANGE')
   WHERE NEW.class_type = 'ground'
     AND (SELECT ground_completed + NEW.delta < 0 OR ground_completed + NEW.delta > ground_total
            FROM students WHERE id = NEW.student_id);
  SELECT RAISE(ABORT, 'CLASS_COUNT_OUT_OF_RANGE')
   WHERE NEW.class_type = 'road'
     AND (SELECT (completed_classes - ground_completed) + NEW.delta < 0
              OR (completed_classes - ground_completed) + NEW.delta > total_classes - ground_total
            FROM students WHERE id = NEW.student_id);
END;

DROP TRIGGER class_log_after_insert;
CREATE TRIGGER class_log_after_insert AFTER INSERT ON class_log
BEGIN
  UPDATE students
     SET completed_classes = completed_classes + NEW.delta,
         ground_completed  = ground_completed + CASE WHEN NEW.class_type = 'ground' THEN NEW.delta ELSE 0 END
   WHERE id = NEW.student_id;
END;

-- 4. Existing students (owner, 2027-01-02): every student whose type has classes and who is not a past
-- student keeps their classes as road classes and gets 5 ground classes. The fee and the classes done
-- do not change. `ground_total = 0` makes a second run change nothing. The past-student condition is
-- the one of docs/03 section 3.3.
UPDATE students
   SET total_classes = total_classes + 5,
       ground_total  = 5
 WHERE category IN ('learning_licence', 'learning')
   AND ground_total = 0
   AND NOT (category = 'learning_licence' AND stage = 'licence_issued')
   AND NOT (category = 'learning' AND total_classes > 0 AND completed_classes >= total_classes);
