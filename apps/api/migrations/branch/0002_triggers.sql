-- Branch database triggers (docs/03-data-model.md §§3.4, 3.5, 3.8, 3.10)

-- Payments guard & cache triggers
CREATE TRIGGER payments_guard_insert BEFORE INSERT ON payments
BEGIN
  SELECT RAISE(ABORT, 'STUDENT_ARCHIVED')
   WHERE NEW.kind = 'payment' AND NEW.opening = 0
     AND (SELECT status FROM students WHERE id = NEW.student_id) <> 'active';
  SELECT RAISE(ABORT, 'AMOUNT_EXCEEDS_BALANCE')
   WHERE NEW.kind = 'payment'
     AND NEW.amount_paise > (SELECT total_fee_paise - paid_paise FROM students WHERE id = NEW.student_id);
  SELECT RAISE(ABORT, 'REFUND_EXCEEDS_PAID')
   WHERE NEW.kind = 'refund'
     AND NEW.amount_paise > (SELECT paid_paise FROM students WHERE id = NEW.student_id);
END;

CREATE TRIGGER payments_after_insert AFTER INSERT ON payments
BEGIN
  UPDATE students
     SET paid_paise = paid_paise + CASE NEW.kind WHEN 'payment' THEN NEW.amount_paise ELSE -NEW.amount_paise END
   WHERE id = NEW.student_id;
END;

CREATE TRIGGER payments_guard_update BEFORE UPDATE ON payments
BEGIN
  SELECT RAISE(ABORT, 'PAYMENT_IMMUTABLE')
   WHERE OLD.voided_at IS NOT NULL
      OR NEW.voided_at IS NULL
      OR NEW.uid <> OLD.uid OR NEW.student_id <> OLD.student_id OR NEW.kind <> OLD.kind
      OR NEW.receipt_no <> OLD.receipt_no OR NEW.amount_paise <> OLD.amount_paise
      OR NEW.method <> OLD.method OR NEW.paid_on <> OLD.paid_on OR NEW.opening <> OLD.opening
      OR NEW.created_at <> OLD.created_at OR NEW.created_by <> OLD.created_by
      OR NEW.reference IS NOT OLD.reference OR NEW.note IS NOT OLD.note
      OR NEW.collected_by_staff_id IS NOT OLD.collected_by_staff_id;
  SELECT RAISE(ABORT, 'VOID_WOULD_GO_NEGATIVE')
   WHERE OLD.kind = 'payment'
     AND (SELECT paid_paise FROM students WHERE id = OLD.student_id) < OLD.amount_paise;
  SELECT RAISE(ABORT, 'VOID_WOULD_EXCEED_FEE')
   WHERE OLD.kind = 'refund'
     AND (SELECT paid_paise + OLD.amount_paise > total_fee_paise FROM students WHERE id = OLD.student_id);
END;

CREATE TRIGGER payments_after_void AFTER UPDATE OF voided_at ON payments
WHEN OLD.voided_at IS NULL AND NEW.voided_at IS NOT NULL
BEGIN
  UPDATE students
     SET paid_paise = paid_paise - CASE NEW.kind WHEN 'payment' THEN NEW.amount_paise ELSE -NEW.amount_paise END
   WHERE id = NEW.student_id;
END;

CREATE TRIGGER payments_no_delete BEFORE DELETE ON payments
BEGIN SELECT RAISE(ABORT, 'PAYMENT_IMMUTABLE'); END;

-- Cash hand-over triggers
CREATE TRIGGER cash_handover_items_guard BEFORE INSERT ON cash_handover_items
BEGIN
  SELECT RAISE(ABORT, 'WRONG_STATUS')
   WHERE NOT EXISTS (SELECT 1 FROM payments p, cash_handovers h
                      WHERE p.id = NEW.payment_id AND h.id = NEW.handover_id
                        AND p.method = 'cash' AND p.voided_at IS NULL
                        AND p.collected_by_staff_id = h.instructor_staff_id);
END;
CREATE TRIGGER cash_handovers_no_update BEFORE UPDATE ON cash_handovers BEGIN SELECT RAISE(ABORT, 'HANDOVER_IMMUTABLE'); END;
CREATE TRIGGER cash_handovers_no_delete BEFORE DELETE ON cash_handovers BEGIN SELECT RAISE(ABORT, 'HANDOVER_IMMUTABLE'); END;
CREATE TRIGGER cash_handover_items_no_update BEFORE UPDATE ON cash_handover_items BEGIN SELECT RAISE(ABORT, 'HANDOVER_IMMUTABLE'); END;
CREATE TRIGGER cash_handover_items_no_delete BEFORE DELETE ON cash_handover_items BEGIN SELECT RAISE(ABORT, 'HANDOVER_IMMUTABLE'); END;

-- Class log guard & cache triggers
CREATE TRIGGER class_log_guard_insert BEFORE INSERT ON class_log
BEGIN
  SELECT RAISE(ABORT, 'NOT_A_LEARNING_STUDENT')
   WHERE (SELECT category FROM students WHERE id = NEW.student_id) NOT IN ('learning_licence','learning');
  SELECT RAISE(ABORT, 'STUDENT_ARCHIVED')
   WHERE NEW.kind <> 'opening' AND (SELECT status FROM students WHERE id = NEW.student_id) <> 'active';
  SELECT RAISE(ABORT, 'CLASS_COUNT_OUT_OF_RANGE')
   WHERE (SELECT completed_classes + NEW.delta < 0 OR completed_classes + NEW.delta > total_classes
            FROM students WHERE id = NEW.student_id);
END;

CREATE TRIGGER class_log_after_insert AFTER INSERT ON class_log
BEGIN
  UPDATE students SET completed_classes = completed_classes + NEW.delta WHERE id = NEW.student_id;
END;

CREATE TRIGGER class_log_no_update BEFORE UPDATE ON class_log
BEGIN SELECT RAISE(ABORT, 'CLASS_LOG_IMMUTABLE'); END;

CREATE TRIGGER class_log_no_delete BEFORE DELETE ON class_log
BEGIN SELECT RAISE(ABORT, 'CLASS_LOG_IMMUTABLE'); END;

-- Transactions & audit immutability triggers
CREATE TRIGGER transactions_no_delete BEFORE DELETE ON transactions
BEGIN SELECT RAISE(ABORT, 'TRANSACTION_IMMUTABLE'); END;

CREATE TRIGGER audit_no_update BEFORE UPDATE ON audit_log BEGIN SELECT RAISE(ABORT, 'AUDIT_IMMUTABLE'); END;
CREATE TRIGGER audit_no_delete BEFORE DELETE ON audit_log BEGIN SELECT RAISE(ABORT, 'AUDIT_IMMUTABLE'); END;
