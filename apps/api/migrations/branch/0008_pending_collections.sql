-- D-133 (docs/03 section 3.4): a collection by an instructor is first a request here. A `payments` row
-- is written only when staff or the Super Admin approve it (BR-FEE-15, BR-FEE-19).
CREATE TABLE pending_collections (
  id                  INTEGER PRIMARY KEY,
  uid                 TEXT    NOT NULL UNIQUE,
  student_id          INTEGER NOT NULL REFERENCES students(id),
  instructor_staff_id INTEGER NOT NULL REFERENCES staff(id),     -- the instructor who took the money
  amount_paise        INTEGER NOT NULL CHECK (amount_paise >= 100),
  method              TEXT    NOT NULL CHECK (method IN ('cash','upi')),
  reference           TEXT    CHECK (reference IS NULL OR length(reference) <= 60),
  requested_at        TEXT    NOT NULL,
  status              TEXT    NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  decided_at          TEXT,
  decided_by_name     TEXT,
  reject_reason       TEXT,
  payment_id          INTEGER REFERENCES payments(id),             -- the payment made by the approval
  CHECK ((status = 'pending'  AND decided_at IS NULL AND decided_by_name IS NULL AND reject_reason IS NULL AND payment_id IS NULL)
      OR (status = 'approved' AND decided_at IS NOT NULL AND decided_by_name IS NOT NULL AND reject_reason IS NULL AND payment_id IS NOT NULL)
      OR (status = 'rejected' AND decided_at IS NOT NULL AND decided_by_name IS NOT NULL AND reject_reason IS NOT NULL AND payment_id IS NULL))
);
CREATE INDEX pending_collections_status  ON pending_collections(status, id);
CREATE INDEX pending_collections_student ON pending_collections(student_id, status);

-- a row changes once: pending -> approved or rejected, and only its decision columns
CREATE TRIGGER pending_collections_guard BEFORE UPDATE ON pending_collections
BEGIN
  SELECT RAISE(ABORT, 'COLLECTION_IMMUTABLE')
   WHERE OLD.status <> 'pending' OR NEW.status NOT IN ('approved','rejected')
      OR NEW.id IS NOT OLD.id OR NEW.uid IS NOT OLD.uid OR NEW.student_id IS NOT OLD.student_id
      OR NEW.instructor_staff_id IS NOT OLD.instructor_staff_id OR NEW.amount_paise IS NOT OLD.amount_paise
      OR NEW.method IS NOT OLD.method OR NEW.reference IS NOT OLD.reference OR NEW.requested_at IS NOT OLD.requested_at;
END;

-- never deleted, except with the whole student (D-120, docs/03 section 3.3)
CREATE TRIGGER pending_collections_no_delete BEFORE DELETE ON pending_collections
BEGIN
  SELECT RAISE(ABORT, 'COLLECTION_IMMUTABLE')
   WHERE COALESCE((SELECT deleting FROM students WHERE id = OLD.student_id), 0) <> 1;
END;
