import { describe, expect, it } from 'vitest';
import { TEMPLATE_DEFAULTS, type TemplateKind } from './template-defaults';
import {
  findUnknownVariables,
  formatTemplateValues,
  renderTemplate,
  variablesFor,
} from './templates';
import { epWa03RequestSchema } from './schemas/wa';

describe('Template renderer (P4-T02)', () => {
  it('T-WA-17: drops lines whose variables are all empty and collapses blank lines', () => {
    const feeReminder = renderTemplate(
      TEMPLATE_DEFAULTS.fee_reminder,
      formatTemplateValues({
        student_name: 'Aarav Nair',
        balance_paise: 1000000,
        test_date: null,
        branch_name: 'Pulikkal Motor Driving School',
        branch_phone: '9847000000',
      }),
    );
    expect(feeReminder).not.toContain('ടെസ്റ്റ് തീയതി');
    expect(feeReminder).not.toContain('\n\n\n');
    expect(feeReminder).toContain('₹10,000');

    const safetyReminder = renderTemplate(
      TEMPLATE_DEFAULTS.safety_class_reminder,
      formatTemplateValues({
        student_name: 'Rahul Menon',
        class_name: 'Road Safety Class',
        class_date: '2026-12-22',
        class_time: '09:00',
        class_place: '',
        branch_name: 'Pulikkal Motor Driving School',
      }),
    );
    expect(safetyReminder).not.toContain('സ്ഥലം');
    expect(safetyReminder).not.toContain('\n\n\n');
    expect(safetyReminder).toContain('9:00 AM');

    expect(epWa03RequestSchema.safeParse({ body: 'a'.repeat(1001), enabled: true }).success).toBe(
      false,
    );
  });

  it('T-WA-18: formats money, date, time, and payment methods per BR-WA-23', () => {
    const v1 = formatTemplateValues({
      amount_paise: 500000,
      paid_on: '2026-12-20',
      class_time: '09:00',
      method: 'cash',
    });
    expect(v1.amount).toBe('₹5,000');
    expect(v1.paid_on).toBe('20-12-2026');
    expect(v1.class_time).toBe('9:00 AM');
    expect(v1.method).toBe('പണം');

    const v2 = formatTemplateValues({
      amount_paise: 500050,
      method: 'upi',
    });
    expect(v2.amount).toBe('₹5,000.50');
    expect(v2.method).toBe('UPI');

    expect(formatTemplateValues({ method: 'bank' }).method).toBe('ബാങ്ക്');
    expect(formatTemplateValues({ method: 'other' }).method).toBe('മറ്റുള്ളവ');
  });

  it('matches docs/06 §5.2 variable lists and flags unknown variables', () => {
    const kinds = Object.keys(TEMPLATE_DEFAULTS) as TemplateKind[];
    expect(kinds).toHaveLength(10);

    for (const kind of kinds) {
      expect(findUnknownVariables(kind, TEMPLATE_DEFAULTS[kind])).toEqual([]);
      expect(variablesFor(kind)).toEqual(
        expect.arrayContaining(['student_name', 'student_code', 'branch_name', 'branch_phone']),
      );
    }

    expect(findUnknownVariables('welcome', 'Hi {student_name} {not_a_real_var}')).toEqual([
      'not_a_real_var',
    ]);
    expect(renderTemplate('*Hello* {student_name}\n\n\n{missing}\n\nBye', { student_name: 'Ana' })).toBe(
      '*Hello* Ana\n\nBye',
    );
  });

  it('T-WA-30: renders extra_classes with fee when > 0 and omits fee line when 0', () => {
    const withFee = renderTemplate(
      TEMPLATE_DEFAULTS.extra_classes,
      formatTemplateValues({
        student_name: 'Aarav Nair',
        extra_classes: 1,
        extra_fee_paise: 50000,
        total_classes: 26,
        total_fee_paise: 1000000,
        total_paid_paise: 400000,
        balance_paise: 600000,
        branch_phone: '9847000000',
      }),
    );
    expect(withFee).toContain('അധിക ക്ലാസുകളുടെ ഫീസ്: ₹500');
    expect(withFee).toContain('ആകെ ക്ലാസുകൾ: 26');

    const withoutFee = renderTemplate(
      TEMPLATE_DEFAULTS.extra_classes,
      formatTemplateValues({
        student_name: 'Aarav Nair',
        extra_classes: 1,
        extra_fee_paise: 0,
        total_classes: 26,
        total_fee_paise: 950000,
        total_paid_paise: 400000,
        balance_paise: 550000,
        branch_phone: '9847000000',
      }),
    );
    expect(withoutFee).not.toContain('അധിക ക്ലാസുകളുടെ ഫീസ്');
    expect(withoutFee).not.toContain('\n\n\n');
  });
});
