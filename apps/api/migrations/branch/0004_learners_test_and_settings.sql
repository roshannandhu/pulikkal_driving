-- D-105 to D-107 (P2-T21): learner's test date, 12 WhatsApp templates, test_reminder & placeholder branch profile

ALTER TABLE students ADD COLUMN learners_test_date TEXT;

CREATE INDEX students_learners_test_date
  ON students(learners_test_date)
  WHERE learners_test_date IS NOT NULL AND status = 'active';

CREATE TABLE wa_templates_new (
  kind            TEXT PRIMARY KEY
                  CHECK (kind IN ('welcome','payment_received','payment_cancelled','refund_issued','fee_reminder',
                                  'learners_test_reminder','driving_test_reminder',
                                  'group_invite','safety_class_reminder','safety_class_changed','safety_class_cancelled',
                                  'extra_classes')),
  body            TEXT    NOT NULL,
  enabled         INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0,1)),
  updated_at      TEXT    NOT NULL,
  updated_by      INTEGER,
  updated_by_name TEXT
);

INSERT INTO wa_templates_new (kind, body, enabled, updated_at, updated_by, updated_by_name)
SELECT kind, body, enabled, updated_at, updated_by, updated_by_name FROM wa_templates;

DROP TABLE wa_templates;
ALTER TABLE wa_templates_new RENAME TO wa_templates;

INSERT INTO wa_templates (kind, body, enabled, updated_at, updated_by, updated_by_name) VALUES
  ('learners_test_reminder', 'നമസ്കാരം {student_name},

നിങ്ങളുടെ ലേണേഴ്സ് ടെസ്റ്റിനെക്കുറിച്ച് ഓർമ്മിപ്പിക്കുന്നു.

ടെസ്റ്റ് തീയതി: {learners_test_date}

കൃത്യസമയത്ത് എത്തിച്ചേരുക.

സംശയങ്ങൾക്ക് വിളിക്കുക: {branch_phone}
{branch_name}', 1, '2026-12-20T00:00:00Z', NULL, 'System'),
  ('driving_test_reminder', 'നമസ്കാരം {student_name},

നിങ്ങളുടെ ഡ്രൈവിംഗ് ടെസ്റ്റിനെക്കുറിച്ച് ഓർമ്മിപ്പിക്കുന്നു.

ടെസ്റ്റ് തീയതി: {test_date}

കൃത്യസമയത്ത് എത്തിച്ചേരുക.

സംശയങ്ങൾക്ക് വിളിക്കുക: {branch_phone}
{branch_name}', 1, '2026-12-20T00:00:00Z', NULL, 'System');

INSERT OR IGNORE INTO settings (key, value_json, updated_at, updated_by, updated_by_name) VALUES
  ('test_reminder', '{"enabled":true,"send_time":"18:00"}', '2026-12-20T00:00:00Z', NULL, 'System');
