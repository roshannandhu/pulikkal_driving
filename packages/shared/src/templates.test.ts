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
      // D-143: a group message, so there is no student.
      formatTemplateValues({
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
    expect(safetyReminder.startsWith('എല്ലാവർക്കും നമസ്കാരം,\n')).toBe(true);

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
    expect(kinds).toHaveLength(12);

    for (const kind of kinds) {
      expect(findUnknownVariables(kind, TEMPLATE_DEFAULTS[kind])).toEqual([]);
      expect(variablesFor(kind)).toEqual(expect.arrayContaining(['branch_name', 'branch_phone']));
      // D-143: the three Road Safety messages go to a group, so they have no student.
      const toGroup = kind.startsWith('safety_class_');
      expect(variablesFor(kind).includes('student_name')).toBe(!toGroup);
      expect(variablesFor(kind).includes('student_code')).toBe(!toGroup);
    }
    expect(findUnknownVariables('safety_class_changed', 'Hi {student_name}')).toEqual([
      'student_name',
    ]);

    expect(findUnknownVariables('welcome', 'Hi {student_name} {not_a_real_var}')).toEqual([
      'not_a_real_var',
    ]);
    expect(renderTemplate('*Hello* {student_name}\n\n\n{missing}\n\nBye', { student_name: 'Ana' })).toBe(
      '*Hello* Ana\n\nBye',
    );
  });

  it('renders the two test reminders with the date of the test (BR-WA-63, D-107)', () => {
    expect(variablesFor('learners_test_reminder')).toEqual([
      'student_name',
      'student_code',
      'branch_name',
      'branch_phone',
      'learners_test_date',
    ]);
    expect(variablesFor('driving_test_reminder')).toEqual([
      'student_name',
      'student_code',
      'branch_name',
      'branch_phone',
      'test_date',
    ]);
    // Each reminder has its own date: the other one's variable is unknown to it (BR-WA-21).
    expect(findUnknownVariables('learners_test_reminder', '{test_date}')).toEqual(['test_date']);
    expect(findUnknownVariables('driving_test_reminder', '{learners_test_date}')).toEqual([
      'learners_test_date',
    ]);
    expect(findUnknownVariables('driving_test_reminder', '{balance}')).toEqual(['balance']);

    const values = formatTemplateValues({
      student_name: 'Manu Joseph',
      branch_name: 'Pulikkal Motor Driving School',
      branch_phone: '9847000000',
      learners_test_date: '2026-12-21',
      test_date: '2026-12-22',
    });
    const learners = renderTemplate(TEMPLATE_DEFAULTS.learners_test_reminder, values);
    expect(learners).toContain('ടെസ്റ്റ് തീയതി: 21-12-2026');
    expect(learners).toContain('ലേണേഴ്സ് ടെസ്റ്റിനെക്കുറിച്ച്');
    expect(learners).not.toContain('22-12-2026');
    const driving = renderTemplate(TEMPLATE_DEFAULTS.driving_test_reminder, values);
    expect(driving).toContain('ടെസ്റ്റ് തീയതി: 22-12-2026');
    expect(driving).toContain('ഡ്രൈവിംഗ് ടെസ്റ്റിനെക്കുറിച്ച്');
    expect(driving.endsWith('9847000000\nPulikkal Motor Driving School')).toBe(true);
    expect(formatTemplateValues({}).learners_test_date).toBe('');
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

describe('sending hours and money messages (D-137, BR-WA-34)', () => {
  it('lets only the three money messages out at any hour', async () => {
    const { ANY_HOUR_TEMPLATE_KINDS, isAnyHourTemplateKind } = await import('./templates');
    expect([...ANY_HOUR_TEMPLATE_KINDS]).toEqual(['payment_received', 'payment_cancelled', 'refund_issued']);
    expect(isAnyHourTemplateKind('refund_issued')).toBe(true);
    expect(isAnyHourTemplateKind('welcome')).toBe(false);
    expect(isAnyHourTemplateKind('fee_reminder')).toBe(false);
    expect(isAnyHourTemplateKind('add_member')).toBe(false);
  });

  it('reads the sending hours in IST, from inclusive to exclusive', async () => {
    const { isWithinSendingHours, istMinuteOfDay } = await import('./templates');
    const hours = { send_from_min: 480, send_to_min: 1260 };
    expect(istMinuteOfDay(new Date('2026-12-20T02:29:00Z'))).toBe(7 * 60 + 59);
    expect(isWithinSendingHours(hours, new Date('2026-12-20T02:29:00Z'))).toBe(false); // 07:59 IST
    expect(isWithinSendingHours(hours, new Date('2026-12-20T02:30:00Z'))).toBe(true); // 08:00
    expect(isWithinSendingHours(hours, new Date('2026-12-20T15:29:00Z'))).toBe(true); // 20:59
    expect(isWithinSendingHours(hours, new Date('2026-12-20T15:30:00Z'))).toBe(false); // 21:00
    expect(isWithinSendingHours(hours, new Date('2026-12-20T20:25:00Z'))).toBe(false); // 01:55 the next day
  });
});
