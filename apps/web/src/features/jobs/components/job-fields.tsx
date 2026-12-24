import { isValidIndianPhone, todayIST, type Job, type PaperworkKind } from '@pulikkal/shared';
import { DateField } from '../../../components/ui/DateField';
import { Input } from '../../../components/ui/Input';
import { MoneyField } from '../../../components/ui/MoneyField';
import { PhoneField } from '../../../components/ui/PhoneField';
import { Select } from '../../../components/ui/Select';
import { Textarea } from '../../../components/ui/Textarea';
import { DATE_AFTER_TODAY_TEXT } from '../labels';

/** The fields a job is entered and edited with (docs/09 SCR-JOB-FORM, BR-JOB-02). */
export interface JobValues {
  customer_name: string;
  phone: string;
  vehicle_no: string;
  kind: string;
  agreed_fee_paise: number | null;
  received_on: string;
  note: string;
}

export const emptyJobValues = (): JobValues => ({
  customer_name: '',
  phone: '',
  vehicle_no: '',
  kind: '',
  agreed_fee_paise: null,
  received_on: todayIST(),
  note: '',
});

export const jobToValues = (job: Job): JobValues => ({
  customer_name: job.customer_name,
  phone: job.phone,
  vehicle_no: job.vehicle_no ?? '',
  kind: job.kind,
  agreed_fee_paise: job.agreed_fee_paise,
  received_on: job.received_on,
  note: job.note ?? '',
});

/** The validation messages of docs/09 SCR-JOB-FORM, by field. */
export function validateJob(values: JobValues): Record<string, string> {
  const errors: Record<string, string> = {};
  const name = values.customer_name.trim();
  if (name.length < 2 || name.length > 80) {
    errors.customer_name = "Enter the customer's name (2 to 80 characters).";
  }
  if (!isValidIndianPhone(values.phone)) errors.phone = 'Enter a 10-digit mobile number.';
  if (values.vehicle_no && !/^[A-Z0-9]{4,12}$/.test(values.vehicle_no)) {
    errors.vehicle_no = 'Enter the vehicle number (4 to 12 letters and digits), or leave it empty.';
  }
  if (!values.kind) errors.kind = 'Choose the kind of work.';
  if (values.agreed_fee_paise === null || values.agreed_fee_paise < 0) {
    errors.agreed_fee_paise = 'Enter 0 or more.';
  }
  if (!values.received_on || values.received_on > todayIST()) {
    errors.received_on = DATE_AFTER_TODAY_TEXT;
  }
  return errors;
}

export interface JobFieldsProps {
  values: JobValues;
  errors: Record<string, string>;
  /** The kinds offered: the active ones, and for an existing job its own kind when switched off. */
  kinds: PaperworkKind[];
  disabled?: boolean;
  onChange: (patch: Partial<JobValues>) => void;
}

export function JobFields({ values, errors, kinds, disabled = false, onChange }: JobFieldsProps) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <Input
        label="Customer name"
        required
        disabled={disabled}
        value={values.customer_name}
        onChange={(e) => onChange({ customer_name: e.target.value })}
        maxLength={80}
        error={errors.customer_name}
      />
      <PhoneField
        label="Phone"
        required
        disabled={disabled}
        value={values.phone}
        onChange={(phone) => onChange({ phone })}
        error={errors.phone}
      />
      <Input
        label="Vehicle number"
        disabled={disabled}
        value={values.vehicle_no}
        onChange={(e) => onChange({ vehicle_no: e.target.value.replace(/\s+/g, '').toUpperCase() })}
        error={errors.vehicle_no}
      />
      <Select
        label="Kind"
        required
        disabled={disabled}
        value={values.kind}
        onChange={(kind) => onChange({ kind })}
        error={errors.kind}
        options={[
          { value: '', label: 'Choose the kind of work…' },
          ...kinds.map((k) => ({ value: k.code, label: k.label })),
        ]}
      />
      <MoneyField
        label="Agreed fee"
        required
        disabled={disabled}
        value={values.agreed_fee_paise}
        onChange={(agreed_fee_paise) => onChange({ agreed_fee_paise })}
        error={errors.agreed_fee_paise}
      />
      <DateField
        label="Received on"
        required
        disabled={disabled}
        max={todayIST()}
        value={values.received_on}
        onChange={(received_on) => onChange({ received_on })}
        error={errors.received_on}
      />
      <Textarea
        label="Note"
        disabled={disabled}
        value={values.note}
        onChange={(e) => onChange({ note: e.target.value })}
        maxLength={500}
        wrapperClassName="sm:col-span-2"
      />
    </div>
  );
}
