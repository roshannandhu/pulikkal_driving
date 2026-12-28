ALTER TABLE students ADD COLUMN deleting INTEGER NOT NULL DEFAULT 0 CHECK (deleting IN (0,1));

DROP TRIGGER payments_no_delete;
CREATE TRIGGER payments_no_delete BEFORE DELETE ON payments
BEGIN
  SELECT RAISE(ABORT, 'PAYMENT_IMMUTABLE')
   WHERE COALESCE((SELECT deleting FROM students WHERE id = OLD.student_id), 0) <> 1;
END;

DROP TRIGGER cash_handover_items_no_delete;
CREATE TRIGGER cash_handover_items_no_delete BEFORE DELETE ON cash_handover_items
BEGIN
  SELECT RAISE(ABORT, 'HANDOVER_IMMUTABLE')
   WHERE COALESCE((SELECT s.deleting FROM payments p JOIN students s ON s.id = p.student_id
                    WHERE p.id = OLD.payment_id), 0) <> 1;
END;

DROP TRIGGER class_log_no_delete;
CREATE TRIGGER class_log_no_delete BEFORE DELETE ON class_log
BEGIN
  SELECT RAISE(ABORT, 'CLASS_LOG_IMMUTABLE')
   WHERE COALESCE((SELECT deleting FROM students WHERE id = OLD.student_id), 0) <> 1;
END;
