-- Branch seed rows (docs/03-data-model.md §4)
-- Generated from packages/shared/src/template-defaults.ts by scripts/generate-branch-seed.mjs

INSERT INTO counters (name, value) VALUES ('student', 0), ('receipt', 0);

INSERT INTO settings (key, value_json, updated_at, updated_by, updated_by_name) VALUES
  ('profile', '{"name":"Pulikkal Motor Driving School","short_name":"Pulikkal","address":"","phone":""}', '2026-12-20T00:00:00Z', NULL, 'System'),
  ('class_defaults', '{"total_classes":25,"hours_per_class":4}', '2026-12-20T00:00:00Z', NULL, 'System'),
  ('licence_classes', '[{"code":"LMV","label":"LMV (Car)","fee_learning_licence_paise":950000,"fee_learning_paise":700000,"fee_licence_only_paise":350000,"extra_class_fee_paise":50000,"active":true},{"code":"MCWG","label":"MCWG (Two-wheeler)","fee_learning_licence_paise":600000,"fee_learning_paise":400000,"fee_licence_only_paise":280000,"extra_class_fee_paise":30000,"active":true},{"code":"LMV_MCWG","label":"LMV + MCWG","fee_learning_licence_paise":1050000,"fee_learning_paise":800000,"fee_licence_only_paise":450000,"extra_class_fee_paise":50000,"active":true},{"code":"HEAVY","label":"Heavy / Transport","fee_learning_licence_paise":1400000,"fee_learning_paise":1000000,"fee_licence_only_paise":650000,"extra_class_fee_paise":80000,"active":true},{"code":"RENEWAL","label":"Renewal","fee_learning_licence_paise":0,"fee_learning_paise":0,"fee_licence_only_paise":220000,"extra_class_fee_paise":0,"active":true}]', '2026-12-20T00:00:00Z', NULL, 'System'),
  ('payment_qr', '{"file_key":null}', '2026-12-20T00:00:00Z', NULL, 'System'),
  ('fee_reminder', '{"enabled":true,"days_before":[7,3,1],"send_time":"10:00"}', '2026-12-20T00:00:00Z', NULL, 'System'),
  ('safety_class', '{"default_name":"Road Safety Class","default_place":"","reminders":[{"days_before":1,"time":"18:00"},{"days_before":0,"time":"07:00"}]}', '2026-12-20T00:00:00Z', NULL, 'System'),
  ('welcome', '{"send_on_enrol":true,"mock_test_link":"https://play.google.com/store/apps/details?id=co.infotura.leads"}', '2026-12-20T00:00:00Z', NULL, 'System'),
  ('groups', '{"name_pattern":"{branch} {gender} {month} {year}","first_member_phone":""}', '2026-12-20T00:00:00Z', NULL, 'System');

INSERT INTO expense_categories (name, type, system_key, active, sort_order) VALUES
  ('Salary', 'expense', 'salary', 1, 10),
  ('Petrol', 'expense', 'petrol', 1, 20),
  ('Vehicle maintenance', 'expense', NULL, 1, 30),
  ('Rent', 'expense', NULL, 1, 40),
  ('Electricity', 'expense', NULL, 1, 50),
  ('Office expenses', 'expense', NULL, 1, 60),
  ('Insurance', 'expense', NULL, 1, 70),
  ('RTO and government fees', 'expense', NULL, 1, 80),
  ('Marketing', 'expense', NULL, 1, 90),
  ('Other expense', 'expense', NULL, 1, 100),
  ('Other income', 'income', NULL, 1, 110);

INSERT INTO wa_templates (kind, body, enabled, updated_at, updated_by, updated_by_name) VALUES
  ('welcome', 'നമസ്കാരം {student_name},

{branch_name}-ലേക്ക് സ്വാഗതം! നിങ്ങളുടെ അഡ്മിഷൻ രജിസ്റ്റർ ചെയ്തിരിക്കുന്നു.

സ്റ്റുഡന്റ് ഐഡി: {student_code}
ആകെ ഫീസ്: {total_fee}
അടച്ച തുക: {total_paid}
ബാക്കി തുക: {balance}

ലേണേഴ്സ് ടെസ്റ്റിന് തയ്യാറെടുക്കാൻ ഈ ആപ്പ് ഉപയോഗിക്കുക:
{mock_test_link}

ഈ നമ്പർ സേവ് ചെയ്യുക. സംശയങ്ങൾക്ക് വിളിക്കുക: {branch_phone}', 1, '2026-12-20T00:00:00Z', NULL, 'System'),
  ('payment_received', 'നമസ്കാരം {student_name},

നിങ്ങളുടെ പേയ്‌മെന്റ് ലഭിച്ചു. നന്ദി!

ലഭിച്ച തുക: {amount}
രസീത് നമ്പർ: {receipt_no}
തീയതി: {paid_on}
അടച്ച രീതി: {method}

ആകെ ഫീസ്: {total_fee}
ഇതുവരെ അടച്ചത്: {total_paid}
ബാക്കി തുക: {balance}

{branch_name}', 1, '2026-12-20T00:00:00Z', NULL, 'System'),
  ('payment_cancelled', 'നമസ്കാരം {student_name},

രസീത് നമ്പർ {receipt_no} ({amount}) റദ്ദാക്കിയിരിക്കുന്നു.

ഇതുവരെ അടച്ചത്: {total_paid}
ബാക്കി തുക: {balance}

സംശയമുണ്ടെങ്കിൽ വിളിക്കുക: {branch_phone}
{branch_name}', 1, '2026-12-20T00:00:00Z', NULL, 'System'),
  ('refund_issued', 'നമസ്കാരം {student_name},

{amount} നിങ്ങൾക്ക് തിരികെ നൽകിയിരിക്കുന്നു.
രസീത് നമ്പർ: {receipt_no}

ഇതുവരെ അടച്ചത്: {total_paid}
ബാക്കി തുക: {balance}

{branch_name}', 1, '2026-12-20T00:00:00Z', NULL, 'System'),
  ('fee_reminder', 'നമസ്കാരം {student_name},

ഡ്രൈവിംഗ് ടെസ്റ്റിന് മുമ്പ് ബാക്കി ഫീസ് അടയ്ക്കണമെന്ന് ഓർമ്മിപ്പിക്കുന്നു.

ടെസ്റ്റ് തീയതി: {test_date}
ബാക്കി തുക: {balance}

{branch_name}
{branch_phone}', 1, '2026-12-20T00:00:00Z', NULL, 'System'),
  ('group_invite', 'നമസ്കാരം {student_name},

ലേണേഴ്സ് ടെസ്റ്റ് പാസായതിന് അഭിനന്ദനങ്ങൾ!

ഞങ്ങളുടെ വാട്സ്ആപ്പ് ഗ്രൂപ്പിൽ ചേരാൻ താഴെയുള്ള ലിങ്കിൽ ക്ലിക്ക് ചെയ്യുക:
{group_link}

ക്ലാസ് സംബന്ധിച്ച അറിയിപ്പുകൾ ഈ ഗ്രൂപ്പിൽ ലഭിക്കും.

{branch_name}', 1, '2026-12-20T00:00:00Z', NULL, 'System'),
  ('safety_class_reminder', 'നമസ്കാരം {student_name},

{class_name}-ൽ പങ്കെടുക്കേണ്ടത് നിർബന്ധമാണ്.

തീയതി: {class_date}
സമയം: {class_time}
സ്ഥലം: {class_place}

കൃത്യസമയത്ത് എത്തിച്ചേരുക.

{branch_name}', 1, '2026-12-20T00:00:00Z', NULL, 'System'),
  ('safety_class_changed', 'നമസ്കാരം {student_name},

{class_name}-ന്റെ സമയത്തിൽ മാറ്റമുണ്ട്.

പുതിയ തീയതി: {class_date}
പുതിയ സമയം: {class_time}
സ്ഥലം: {class_place}

{branch_name}', 1, '2026-12-20T00:00:00Z', NULL, 'System'),
  ('safety_class_cancelled', 'നമസ്കാരം {student_name},

{class_date}-ന് നടത്താനിരുന്ന {class_name} റദ്ദാക്കിയിരിക്കുന്നു. പുതിയ തീയതി പിന്നീട് അറിയിക്കുന്നതാണ്.

{branch_name}', 1, '2026-12-20T00:00:00Z', NULL, 'System'),
  ('extra_classes', 'നമസ്കാരം {student_name},

നിങ്ങളുടെ കോഴ്സിൽ {extra_classes} അധിക ക്ലാസുകൾ ചേർത്തിരിക്കുന്നു.

ആകെ ക്ലാസുകൾ: {total_classes}
അധിക ക്ലാസുകളുടെ ഫീസ്: {extra_fee}

ആകെ ഫീസ്: {total_fee}
ഇതുവരെ അടച്ചത്: {total_paid}
ബാക്കി തുക: {balance}

സംശയങ്ങൾക്ക് വിളിക്കുക: {branch_phone}', 1, '2026-12-20T00:00:00Z', NULL, 'System');
