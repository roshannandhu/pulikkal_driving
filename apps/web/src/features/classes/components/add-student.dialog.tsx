import {
  ApiError,
  cleanIndianPhone,
  exceedsPaise,
  formatINR,
  isValidIndianPhone,
  studentCategoryLabel,
  todayIST,
  type CollectFeeMethod,
  type ConfirmItem,
  type EnrolOption,
  type EnrolRequest,
  type StudentCategory,
} from '@pulikkal/shared';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { DateField } from '../../../components/ui/DateField';
import { Dialog } from '../../../components/ui/Dialog';
import { Input } from '../../../components/ui/Input';
import { MoneyField } from '../../../components/ui/MoneyField';
import { PhoneField } from '../../../components/ui/PhoneField';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { Select } from '../../../components/ui/Select';
import { toast } from '../../../components/ui/Toast';
import { useIsOffline } from '../../../lib/app-status';
import { handleApiError } from '../../../lib/error-handler';
import { type IdempotencyKeys, sendWithKey } from '../../../lib/idempotency';
import { toastEnrolOutcome } from '../../groups/enrol-outcome';
import { PaymentQr } from '../../settings/components/PaymentQr';
import { TypeCards } from '../../students/components/type-cards';
import { DOB_MESSAGE, duplicatePhoneMessages } from '../../students/labels';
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

/**
 * "Add student" for an instructor (docs/09 SCR-MY-STUDENTS, BR-STU-19, D-094): a short form at the
 * standard fee, with the money taken now, which stays "with the instructor" until handed in.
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
  const [amount, setAmount] = useState<number | null>(null);
  const [method, setMethod] = useState<CollectFeeMethod>('cash');
  const [reference, setReference] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [ruleError, setRuleError] = useState<string | null>(null);
  const [confirmItems, setConfirmItems] = useState<ConfirmItem[] | null>(null);

  useEffect(() => {
    if (!open) return;
    setCategory(types[0] ?? null);
    setName('');
    setPhone('');
    setGender('');
    setDob('');
    setLicenceClass('');
    setAmount(null);
    setMethod('cash');
    setReference('');
    setErrors({});
    setRuleError(null);
    setConfirmItems(null);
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
    if (name.trim().length < 2) next.name = 'Enter the name (2 to 80 characters).';
    if (!isValidIndianPhone(cleanIndianPhone(phone))) {
      next.whatsapp = 'Enter a valid 10-digit Indian mobile number.';
    }
    if (!gender) next.gender = 'Choose Male or Female.';
    if (!dob) next.dob = DOB_MESSAGE;
    if (!chosen) next.licence_class = 'Choose a licence class.';
    if (amount !== null && (amount < 100 || exceedsPaise(amount, fee))) {
      next.amount = `Enter an amount from ₹1 up to the fee of ${formatINR(fee)}.`;
    }
    return next;
  }

  async function save(confirmed?: string[]) {
    const invalid = validate();
    setErrors(invalid);
    setRuleError(null);
    if (Object.keys(invalid).length > 0 || !category || !chosen) return;

    const body: EnrolRequest = {
      category,
      name: name.trim(),
      whatsapp: cleanIndianPhone(phone),
      gender: gender as 'male' | 'female',
      dob,
      licence_class: chosen.licence_class,
      ...(taking
        ? {
            payment: {
              amount_paise: amount,
              method,
              ...(method === 'upi' && reference.trim() ? { reference: reference.trim() } : {}),
            },
          }
        : {}),
      ...(confirmed ? { confirm: confirmed } : {}),
    };
    try {
      const res = await sendWithKey(keys, 'enrol', body, (key) =>
        mutation.mutateAsync({ body, idempotencyKey: key }),
      );
      // D-133: the money taken now is a request that waits for approval: no receipt, no message line.
      const sent = res.pending_collection
        ? ` ${formatINR(res.pending_collection.amount_paise)} sent for approval.`
        : '';
      toast.success(
        `${res.student.name} added (${res.student.code}). Balance ${formatINR(res.balance_paise)}.${sent}`,
      );
      // D-113: the group the student went to; nothing was asked.
      toastEnrolOutcome(res, res.student.name, 'instructor', todayIST());
      setConfirmItems(null);
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'CONFIRM_REQUIRED' && err.confirm?.length) {
        setConfirmItems(err.confirm);
        return;
      }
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
    <>
      <Dialog
        open={open}
        onOpenChange={onOpenChange}
        size="md"
        title="Add student"
        footer={
          <>
            <Button
              variant="ghost"
              disabled={mutation.isPending}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={mutation.isPending}
              disabled={isOffline || !category}
              onClick={() => void save()}
            >
              Save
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
          {category === 'licence_only' && (
            <p className="rounded-sm bg-subtle px-3 py-2 text-[13px] text-text-secondary">
              The office looks after {studentCategoryLabel('licence_only')} students. This student
              will not be in your list.
            </p>
          )}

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
            max={todayIST()}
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

          <p className="tabular text-[14px] font-semibold text-text" data-testid="standard-fee">
            Fee {formatINR(fee)}
          </p>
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
            <div className="space-y-3">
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
              {method === 'upi' && (
                <>
                  <PaymentQr slug={slug} width={220} />
                  <Input
                    label="UPI reference"
                    placeholder="Optional"
                    maxLength={60}
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                  />
                </>
              )}
            </div>
          )}
        </div>
      </Dialog>

      <ConfirmDialog
        open={confirmItems !== null}
        onOpenChange={(next) => {
          if (!next) setConfirmItems(null);
        }}
        softRules={confirmItems ? duplicatePhoneMessages(confirmItems) : undefined}
        loading={mutation.isPending}
        onConfirm={() => {
          if (confirmItems) void save(confirmItems.map((i) => i.code));
        }}
      />
    </>
  );
}
