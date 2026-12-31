-- D-143 (docs/03 sections 3.7 and 7; docs/04 BR-SAF-10): Road Safety Class messages go to the class's
-- WhatsApp groups, not to each student. Nothing is rebuilt or dropped.

-- The groups a class tells. Rows are only added, never removed.
CREATE TABLE safety_class_groups (
  safety_class_id INTEGER NOT NULL REFERENCES safety_classes(id),
  group_id        INTEGER NOT NULL REFERENCES groups(id),
  created_at      TEXT    NOT NULL,                     -- when the group was linked; a reminder already due then is not sent to it (BR-WA-47)
  PRIMARY KEY (safety_class_id, group_id)
);

-- The three texts are posted in a group now. Only the greeting line changes, so an edited text keeps the rest.
UPDATE wa_templates
   SET body = replace(body, 'നമസ്കാരം {student_name},', 'എല്ലാവർക്കും നമസ്കാരം,')
 WHERE kind IN ('safety_class_reminder', 'safety_class_changed', 'safety_class_cancelled');

-- One reminder by default: with the first message a class tells its groups twice. A changed setting is left alone.
UPDATE settings
   SET value_json = json_set(value_json, '$.reminders', json('[{"days_before":1,"time":"18:00"}]'))
 WHERE key = 'safety_class'
   AND json_valid(value_json) = 1
   AND json_extract(value_json, '$.reminders') = '[{"days_before":1,"time":"18:00"},{"days_before":0,"time":"07:00"}]';

-- No personal Road Safety message leaves after this change.
UPDATE wa_outbox
   SET status = 'cancelled',
       last_error = 'Road Safety Class messages go to the groups (D-143)'
 WHERE status = 'pending'
   AND target_type = 'phone'
   AND template_kind IN ('safety_class_reminder', 'safety_class_changed', 'safety_class_cancelled');
