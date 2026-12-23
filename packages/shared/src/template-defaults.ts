/**
 * Default Malayalam WhatsApp message templates.
 * Copied byte for byte from docs/06-whatsapp-automation.md §6.
 * Owner review needed before go-live.
 */

export const TEMPLATE_DEFAULTS = {
  welcome: `നമസ്കാരം {student_name},

{branch_name}-ലേക്ക് സ്വാഗതം! നിങ്ങളുടെ അഡ്മിഷൻ രജിസ്റ്റർ ചെയ്തിരിക്കുന്നു.

സ്റ്റുഡന്റ് ഐഡി: {student_code}
ആകെ ഫീസ്: {total_fee}
അടച്ച തുക: {total_paid}
ബാക്കി തുക: {balance}

ലേണേഴ്സ് ടെസ്റ്റിന് തയ്യാറെടുക്കാൻ ഈ ആപ്പ് ഉപയോഗിക്കുക:
{mock_test_link}

ഈ നമ്പർ സേവ് ചെയ്യുക. സംശയങ്ങൾക്ക് വിളിക്കുക: {branch_phone}`,

  payment_received: `നമസ്കാരം {student_name},

നിങ്ങളുടെ പേയ്‌മെന്റ് ലഭിച്ചു. നന്ദി!

ലഭിച്ച തുക: {amount}
രസീത് നമ്പർ: {receipt_no}
തീയതി: {paid_on}
അടച്ച രീതി: {method}

ആകെ ഫീസ്: {total_fee}
ഇതുവരെ അടച്ചത്: {total_paid}
ബാക്കി തുക: {balance}

{branch_name}`,

  payment_cancelled: `നമസ്കാരം {student_name},

രസീത് നമ്പർ {receipt_no} ({amount}) റദ്ദാക്കിയിരിക്കുന്നു.

ഇതുവരെ അടച്ചത്: {total_paid}
ബാക്കി തുക: {balance}

സംശയമുണ്ടെങ്കിൽ വിളിക്കുക: {branch_phone}
{branch_name}`,

  refund_issued: `നമസ്കാരം {student_name},

{amount} നിങ്ങൾക്ക് തിരികെ നൽകിയിരിക്കുന്നു.
രസീത് നമ്പർ: {receipt_no}

ഇതുവരെ അടച്ചത്: {total_paid}
ബാക്കി തുക: {balance}

{branch_name}`,

  fee_reminder: `നമസ്കാരം {student_name},

ഡ്രൈവിംഗ് ടെസ്റ്റിന് മുമ്പ് ബാക്കി ഫീസ് അടയ്ക്കണമെന്ന് ഓർമ്മിപ്പിക്കുന്നു.

ടെസ്റ്റ് തീയതി: {test_date}
ബാക്കി തുക: {balance}

{branch_name}
{branch_phone}`,

  learners_test_reminder: `നമസ്കാരം {student_name},

നിങ്ങളുടെ ലേണേഴ്സ് ടെസ്റ്റിനെക്കുറിച്ച് ഓർമ്മിപ്പിക്കുന്നു.

ടെസ്റ്റ് തീയതി: {learners_test_date}

കൃത്യസമയത്ത് എത്തിച്ചേരുക.

സംശയങ്ങൾക്ക് വിളിക്കുക: {branch_phone}
{branch_name}`,

  driving_test_reminder: `നമസ്കാരം {student_name},

നിങ്ങളുടെ ഡ്രൈവിംഗ് ടെസ്റ്റിനെക്കുറിച്ച് ഓർമ്മിപ്പിക്കുന്നു.

ടെസ്റ്റ് തീയതി: {test_date}

കൃത്യസമയത്ത് എത്തിച്ചേരുക.

സംശയങ്ങൾക്ക് വിളിക്കുക: {branch_phone}
{branch_name}`,

  group_invite: `നമസ്കാരം {student_name},

ലേണേഴ്സ് ടെസ്റ്റ് പാസായതിന് അഭിനന്ദനങ്ങൾ!

ഞങ്ങളുടെ വാട്സ്ആപ്പ് ഗ്രൂപ്പിൽ ചേരാൻ താഴെയുള്ള ലിങ്കിൽ ക്ലിക്ക് ചെയ്യുക:
{group_link}

ക്ലാസ് സംബന്ധിച്ച അറിയിപ്പുകൾ ഈ ഗ്രൂപ്പിൽ ലഭിക്കും.

{branch_name}`,

  safety_class_reminder: `നമസ്കാരം {student_name},

{class_name}-ൽ പങ്കെടുക്കേണ്ടത് നിർബന്ധമാണ്.

തീയതി: {class_date}
സമയം: {class_time}
സ്ഥലം: {class_place}

കൃത്യസമയത്ത് എത്തിച്ചേരുക.

{branch_name}`,

  safety_class_changed: `നമസ്കാരം {student_name},

{class_name}-ന്റെ സമയത്തിൽ മാറ്റമുണ്ട്.

പുതിയ തീയതി: {class_date}
പുതിയ സമയം: {class_time}
സ്ഥലം: {class_place}

{branch_name}`,

  safety_class_cancelled: `നമസ്കാരം {student_name},

{class_date}-ന് നടത്താനിരുന്ന {class_name} റദ്ദാക്കിയിരിക്കുന്നു. പുതിയ തീയതി പിന്നീട് അറിയിക്കുന്നതാണ്.

{branch_name}`,

  extra_classes: `നമസ്കാരം {student_name},

നിങ്ങളുടെ കോഴ്സിൽ {extra_classes} അധിക ക്ലാസുകൾ ചേർത്തിരിക്കുന്നു.

ആകെ ക്ലാസുകൾ: {total_classes}
അധിക ക്ലാസുകളുടെ ഫീസ്: {extra_fee}

ആകെ ഫീസ്: {total_fee}
ഇതുവരെ അടച്ചത്: {total_paid}
ബാക്കി തുക: {balance}

സംശയങ്ങൾക്ക് വിളിക്കുക: {branch_phone}`,
} as const;

export type TemplateKind = keyof typeof TEMPLATE_DEFAULTS;
