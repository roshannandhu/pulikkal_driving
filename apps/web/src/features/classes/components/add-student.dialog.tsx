import {
  addDays,
  ApiError,
  cleanIndianPhone,
  exceedsPaise,
  formatINR,
  isValidIndianPhone,
  todayIST,
  type CollectFeeMethod,
  type EnrolOption,
  type InstructorEnrolForm,
  type StudentCategory,
} from '@pulikkal/shared';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { DateField } from '../../../components/ui/DateField';
import { Dialog } from '../../../components/ui/Dialog';
import { Input } from '../../../components/ui/Input';
import { MoneyField } from '../../../components/ui/MoneyField';
import { PhoneField } from '../../../components/ui/PhoneField';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { Select } from '../../../components/ui/Select';
import { Textarea } from '../../../components/ui/Textarea';
import { toast } from '../../../components/ui/Toast';
import { useIsOffline } from '../../../lib/app-status';
import { handleApiError } from '../../../lib/error-handler';
import { type IdempotencyKeys, sendWithKey } from '../../../lib/idempotency';
import { PaymentQr } from '../../settings/components/PaymentQr';
import { TypeCards } from '../../students/components/type-cards';
import { DOB_MESSAGE } from '../../students/labels';
import { useEnrolStudent } from '../api';

export interface AddStudentDialogProps {
  slug: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** `enrol_options` of EP-SET-01: the classes and types this instructor may add, with the fee. */
  options: EnrolOption[];
  keys: IdempotencyKeys;
}

const METHOD_OPTIONS: { value: CollectFeeMethod; label: string }[] = [
  { value: 'cash', label: 'Cash' },
  { value: 'upi', label: 'UPI' },
];
const GENDER_OPTIONS = [
  { value: 'male', label: 'Male' },
  { value: 'female', label: 'Female' },
];
const PHONE_MESSAGE = 'Enter a 10-digit mobile number starting with 6, 7, 8 or 9.';

/**
 * "Add student" for an instructor (docs/09 SCR-MY-STUDENTS, BR-STU-19, D-094, D-136): the office's add form
 * without the discount. Nothing is saved as a student: it waits until the office approves it.
 */
export function AddStudentDialog({
  slug,
  open,
  onOpenChange,
  options,
  keys,
}: AddStudentDialogProps) {
  const isOffline = useIsOffline();
  const mutation = useEnrolStudent(slug);
  const today = todayIST();
  const minEnrolDate = addDays(today, -365);

  // The types in the order of docs/07 section 8, each once; the first is chosen (D-090).
  const types = useMemo(() => {
    const seen = new Set<StudentCategory>();
    for (const o of options) seen.add(o.category);
    return (['learning_licence', 'learning', 'licence_only'] as const).filter((c) => seen.has(c));
  }, [options]);

  const [category, setCategory] = useState<StudentCategory | null>(types[0] ?? null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [gender, setGender] = useState('');
  const [dob, setDob] = useState('');
  const [licenceClass, setLicenceClass] = useState('');
  const [enrolDate, setEnrolDate] = useState(today);
  const [altPhone, setAltPhone] = useState('');
  const [appNo, setAppNo] = useState('');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [amount, setAmount] = useState<number | null>(null);
  const [method, setMethod] = useState<CollectFeeMethod>('cash');
  const [reference, setReference] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [ruleError, setRuleError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setCategory(types[0] ?? null);
    setName('');
    setPhone('');
    setGender('');
    setDob('');
    setLicenceClass('');
    setEnrolDate(todayIST());
    setAltPhone('');
    setAppNo('');
    setAddress('');
    setNotes('');
    setAmount(null);
    setMethod('cash');
    setReference('');
    setErrors({});
    setRuleError(null);
  }, [open, types]);

  const classOptions = useMemo(
    () => options.filter((o) => o.category === category),
    [options, category],
  );
  // Keep the chosen class valid when the type changes; otherwise start on the first class offered.
  useEffect(() => {
    if (!classOptions.some((o) => o.licence_class === licenceClass)) {
      setLicenceClass(classOptions[0]?.licence_class ?? '');
    }
  }, [classOptions, licenceClass]);

  const chosen = classOptions.find((o) => o.licence_class === licenceClass) ?? null;
  const fee = chosen?.standard_fee_paise ?? 0;
  const taking = amount !== null && amount > 0;

  function validate(): Record<string, string> {
    const next: Record<string, string> = {};
    const trimmed = name.trim();
    if (trimmed.length < 2 || trimmed.length > 80)
      next.name = "Enter the student's name (2 to 80 characters).";
    if (!isValidIndianPhone(cleanIndianPhone(phone))) next.whatsapp = PHONE_MESSAGE;
    if (altPhone.trim() && !isValidIndianPhone(cleanIndianPhone(altPhone)))
      next.alt_phone = PHONE_MESSAGE;
    if (!gender) next.gender = 'Choose Male or Female.';
    if (!dob) next.dob = DOB_MESSAGE;
    if (!chosen) next.licence_class = 'Choose a licence class.';
    if (!enrolDate || enrolDate > today)
      next.enrol_date = 'The enrolment date cannot be after today.';
    else if (enrolDate < minEnrolDate)
      next.enrol_date = 'The enrolment date cannot be more than 365 days back.';
    if (amount !== null && (amount < 100 || exceedsPaise(amount, fee))) {
      next.amount = `Enter an amount from ₹1 up to the fee of ${formatINR(fee)}.`;
    }
    return next;
  }

  async function send() {
    const invalid = validate();
    setErrors(invalid);
    setRuleError(null);
    if (Object.keys(invalid).length > 0 || !category || !chosen) return;

    const body: InstructorEnrolForm = {
      category,
      name: name.trim(),
      whatsapp: cleanIndianPhone(phone),
      gender: gender as 'male' | 'female',
      dob,
      licence_class: chosen.licence_class,
      enrol_date: enrolDate,
      ...(altPhone.trim() ? { alt_phone: cleanIndianPhone(altPhone) } : {}),
      ...(address.trim() ? { address: address.trim() } : {}),
      ...(appNo.trim() ? { licence_app_no: appNo.trim() } : {}),
      ...(notes.trim() ? { notes: notes.trim() } : {}),
      ...(taking
        ? {
            payment: {
              amount_paise: amount,
              method,
              ...(reference.trim() ? { reference: reference.trim() } : {}),
            },
          }
        : {}),
    };
    try {
      await sendWithKey(keys, 'enrol', body, (key) =>
        mutation.mutateAsync({ body, idempotencyKey: key }),
      );
      toast.success(
        `${body.name} sent for approval. The office will check and add them.` +
          (body.payment ? ` ${formatINR(body.payment.amount_paise)} waits for approval too.` : ''),
      );
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'FORBIDDEN') {
        setRuleError('You are not allowed to do this. Ask the office.');
        return;
      }
      handleApiError(err, {
        ruleMessages: {
          AMOUNT_EXCEEDS_BALANCE: `The amount is more than the fee of ${formatINR(fee)}.`,
        },
        onRuleError: (msg) => setRuleError(msg),
        onFieldErrors: (fields) => setErrors(fields),
      });
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      size="lg"
      title="Add student"
      footer={
        <>
          <Button variant="ghost" disabled={mutation.isPending} onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            variant="primary"
            loading={mutation.isPending}
            disabled={isOffline || !category}
            onClick={() => void send()}
          >
            Send for approval
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {ruleError && (
          <div
            role="alert"
            className="rounded-sm border border-red-border bg-red-soft px-3 py-2 text-[13px] font-medium text-danger-text"
          >
            {ruleError}
          </div>
        )}

        {category && (
          <TypeCards value={category} onChange={setCategory} offered={() => true} only={types} />
        )}

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Input
            label="Name"
            required
            maxLength={80}
            value={name}
            onChange={(e) => setName(e.target.value)}
            error={errors.name}
          />
          <PhoneField
            label="WhatsApp number"
            required
            value={phone}
            onChange={setPhone}
            error={errors.whatsapp}
          />
          <div className="space-y-1.5">
            <p className="text-[13px] font-semibold text-text">
              Gender <span className="text-red">*</span>
            </p>
            <SegmentedControl
              aria-label="Gender"
              fullWidth
              value={gender}
              onChange={setGender}
              options={GENDER_OPTIONS}
            />
            {errors.gender && <p className="text-[12px] text-danger-text">{errors.gender}</p>}
          </div>
          <DateField
            label="Date of birth"
            required
            max={today}
            value={dob}
            onChange={setDob}
            error={errors.dob}
          />
          <Select
            label="Licence class"
            required
            value={licenceClass}
            onChange={setLicenceClass}
            options={classOptions.map((o) => ({ value: o.licence_class, label: o.label }))}
            error={errors.licence_class}
          />
          <DateField
            label="Enrolment date"
            required
            min={minEnrolDate}
            max={today}
            value={enrolDate}
            onChange={setEnrolDate}
            error={errors.enrol_date}
          />
          <div className="md:col-span-2">
            <p className="tabular text-[14px] font-semibold text-text" data-testid="standard-fee">
              Fee {formatINR(fee)}
            </p>
            <p className="text-[13px] text-text-secondary">
              The office may give a discount when it approves.
            </p>
          </div>
          <PhoneField
            label="Alternative phone"
            value={altPhone}
            onChange={setAltPhone}
            error={errors.alt_phone}
          />
          <Input
            label="Licence application number"
            placeholder="Optional"
            value={appNo}
            onChange={(e) => setAppNo(e.target.value)}
            error={errors.licence_app_no}
          />
          <div className="md:col-span-2">
            <Textarea
              label="Address"
              rows={2}
              placeholder="Optional"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
            />
          </div>
          <div className="md:col-span-2">
            <Textarea
              label="Notes"
              rows={2}
              help="Only the office reads this."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
        </div>

        {/* docs/07 §6: two columns from 768 px, as the office form (D-139). */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <MoneyField
            label="Amount taken now"
            help="Optional. Up to the fee."
            value={amount}
            onChange={(v) => {
              setAmount(v);
              if (errors.amount) setErrors((prev) => ({ ...prev, amount: '' }));
            }}
            error={errors.amount || undefined}
          />
          {taking && (
            <div className="space-y-1.5">
              <p className="text-[13px] font-semibold text-text">Method</p>
              <SegmentedControl
                aria-label="Payment method"
                fullWidth
                value={method}
                onChange={(v) => setMethod(v as CollectFeeMethod)}
                options={METHOD_OPTIONS}
              />
            </div>
          )}
          {taking && method === 'upi' && (
            <div className="md:col-span-2">
              <PaymentQr slug={slug} width={220} />
            </div>
          )}
          {taking && (
            <Input
              label="Reference"
              placeholder="Optional"
              maxLength={60}
              value={reference}
              onChange={(e) => setReference(e.target.value)}
            />
          )}
        </div>
      </div>
    </Dialog>
  );
}
