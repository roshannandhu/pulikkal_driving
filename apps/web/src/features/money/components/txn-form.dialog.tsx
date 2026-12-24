import {
  ApiError,
  formatDate,
  todayIST,
  type Method,
  type Transaction,
  type TxnType,
} from '@pulikkal/shared';
import { Trash2, Upload } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { Button } from '../../../components/ui/Button';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { DateField } from '../../../components/ui/DateField';
import { Dialog } from '../../../components/ui/Dialog';
import { Input } from '../../../components/ui/Input';
import { MoneyField } from '../../../components/ui/MoneyField';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { Select } from '../../../components/ui/Select';
import { Textarea } from '../../../components/ui/Textarea';
import { toast } from '../../../components/ui/Toast';
import { api } from '../../../lib/api';
import { useIsOffline } from '../../../lib/app-status';
import { type IdempotencyKeys, sendWithKey } from '../../../lib/idempotency';
import { compressImage } from '../../../lib/image-compress';
import { useCategories, useCreateTransaction, useUpdateTransaction, useVehicles } from '../api';
import { LINKED_ENTRY_TEXT, type MoneyTab } from '../labels';

const METHOD_OPTIONS = [
  { value: 'cash', label: 'Cash' },
  { value: 'upi', label: 'UPI' },
  { value: 'bank', label: 'Bank' },
  { value: 'other', label: 'Other' },
];

export interface TxnFormDialogProps {
  slug: string;
  open: boolean;
  tab: MoneyTab;
  editing?: Transaction | null;
  onOpenChange: (open: boolean) => void;
  onOpenCategories?: () => void;
}

function normalizeVehicle(raw: string): string {
  return raw.replace(/\s+/g, '').toUpperCase();
}

/**
 * SCR-TXN-FORM (docs/09 §5, P6-T09 part 2): Add/edit expense, petrol bill or other income entry.
 */
export function TxnFormDialog({
  slug,
  open,
  tab,
  editing = null,
  onOpenChange,
  onOpenCategories,
}: TxnFormDialogProps) {
  const isOffline = useIsOffline();
  const isEdit = Boolean(editing);
  const type: TxnType = editing ? editing.type : tab === 'income' ? 'income' : 'expense';
  const isPetrolTab = !isEdit && tab === 'petrol';

  const categoriesQuery = useCategories(slug, { active: 'yes' });
  const vehiclesQuery = useVehicles(slug, open);
  const createMutation = useCreateTransaction(slug);
  const updateMutation = useUpdateTransaction(slug);
  const idemKeys = useRef<IdempotencyKeys>(new Map());
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [categoryId, setCategoryId] = useState('');
  const [amountPaise, setAmountPaise] = useState<number | null>(null);
  const [txnDate, setTxnDate] = useState(todayIST());
  const [method, setMethod] = useState<Method>('cash');
  const [note, setNote] = useState('');
  const [billKey, setBillKey] = useState<string | null>(null);
  const [billName, setBillName] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [vehicleNo, setVehicleNo] = useState('');
  const [litresText, setLitresText] = useState('');
  const [odometerText, setOdometerText] = useState('');
  const [station, setStation] = useState('');

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmOdometerOpen, setConfirmOdometerOpen] = useState(false);

  const eligibleCategories = useMemo(() => {
    const items = categoriesQuery.data?.items ?? [];
    // Salary is paid on the staff page and Paperwork money is entered on the job (BR-TXN-03).
    return items.filter(
      (c) => c.type === type && c.system_key !== 'salary' && c.system_key !== 'paperwork',
    );
  }, [categoriesQuery.data, type]);

  const petrolCategory = useMemo(
    () => eligibleCategories.find((c) => c.system_key === 'petrol') ?? null,
    [eligibleCategories],
  );

  const selectedCategory = eligibleCategories.find((c) => String(c.id) === categoryId) ?? null;
  const isPetrol = Boolean(selectedCategory && selectedCategory.system_key === 'petrol');

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setFormError(null);
    setUploadError(null);
    setConfirmOdometerOpen(false);

    if (editing) {
      setCategoryId(String(editing.category.id));
      setAmountPaise(editing.amount_paise);
      setTxnDate(editing.txn_date);
      setMethod(editing.method);
      setNote(editing.note ?? '');
      setBillKey(editing.bill_key);
      setBillName(editing.bill_key ? (editing.bill_key.split('/').pop() ?? 'Attached bill') : null);
      setVehicleNo(editing.vehicle_no ?? '');
      setLitresText(editing.litres_milli !== null ? String(editing.litres_milli / 1000) : '');
      setOdometerText(editing.odometer_km !== null ? String(editing.odometer_km) : '');
      setStation(editing.station ?? '');
    } else {
      setCategoryId(isPetrolTab && petrolCategory ? String(petrolCategory.id) : '');
      setAmountPaise(null);
      setTxnDate(todayIST());
      setMethod('cash');
      setNote('');
      setBillKey(null);
      setBillName(null);
      setVehicleNo('');
      setLitresText('');
      setOdometerText('');
      setStation('');
    }
  }, [open, editing, isPetrolTab, petrolCategory]);

  const normalizedVehicle = normalizeVehicle(vehicleNo);
  const matchedVehicle = useMemo(
    () => (vehiclesQuery.data?.items ?? []).find((v) => v.vehicle_no === normalizedVehicle) ?? null,
    [vehiclesQuery.data, normalizedVehicle],
  );

  const title = isEdit
    ? 'Edit entry'
    : tab === 'petrol'
      ? 'Add petrol bill'
      : tab === 'income'
        ? 'Add income'
        : 'Add expense';

  async function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadError(null);

    if (file.size > 5 * 1024 * 1024) {
      setUploadError('The file is larger than 5 MB.');
      return;
    }
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
    if (!allowed.includes(file.type)) {
      setUploadError('Use a photo (JPG, PNG, WebP) or a PDF.');
      return;
    }

    setUploading(true);
    try {
      const processed = file.type.startsWith('image/') ? await compressImage(file) : file;
      const uploaded = await api.epFile01(processed, 'bill', file.name);
      setBillKey(uploaded.key);
      setBillName(file.name);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'FILE_TOO_LARGE') {
        setUploadError('The file is larger than 5 MB.');
      } else if (err instanceof ApiError && err.code === 'FILE_TYPE') {
        setUploadError('Use a photo (JPG, PNG, WebP) or a PDF.');
      } else {
        setUploadError('Could not upload the file. Try again.');
      }
    } finally {
      setUploading(false);
    }
  }

  function validate(): boolean {
    const next: Record<string, string> = {};
    const today = todayIST();
    if (!categoryId) next.category_id = 'Choose a category.';
    if (amountPaise === null || amountPaise <= 0) next.amount_paise = 'Enter an amount above ₹0.';
    if (!txnDate || txnDate > today) next.txn_date = 'The date cannot be after today.';
    if (!method) next.method = 'Choose how it was paid.';
    if (isPetrol) {
      if (!/^[A-Z0-9]{4,12}$/.test(normalizedVehicle)) {
        next.vehicle_no = 'Enter the vehicle number (4 to 12 letters and digits).';
      }
      const litres = Number(litresText);
      if (!litresText.trim() || !Number.isFinite(litres) || litres <= 0) {
        next.litres = 'Enter the litres (more than 0).';
      }
      if (odometerText.trim() && !/^\d+$/.test(odometerText.trim())) {
        next.odometer_km = 'Enter a whole number of kilometres.';
      }
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function submit(confirm?: string[]) {
    if (!validate() || amountPaise === null) return;
    setFormError(null);

    const petrolFields = isPetrol
      ? {
          vehicle_no: normalizedVehicle,
          litres_milli: Math.round(Number(litresText) * 1000),
          ...(odometerText.trim() ? { odometer_km: Number(odometerText.trim()) } : {}),
          ...(station.trim() ? { station: station.trim() } : {}),
        }
      : {};

    try {
      if (editing) {
        await updateMutation.mutateAsync({
          id: editing.id,
          body: {
            category_id: Number(categoryId),
            amount_paise: amountPaise,
            txn_date: txnDate,
            method,
            note: note.trim() || null,
            bill_key: billKey,
            ...(isPetrol ? petrolFields : {}),
            ...(confirm ? { confirm } : {}),
          },
        });
        toast.success('Saved.');
      } else {
        const body = {
          type,
          category_id: Number(categoryId),
          amount_paise: amountPaise,
          txn_date: txnDate,
          method,
          ...(note.trim() ? { note: note.trim() } : {}),
          ...(billKey ? { bill_key: billKey } : {}),
          ...petrolFields,
          ...(confirm ? { confirm } : {}),
        };
        await sendWithKey(idemKeys.current, 'submit', body, (key) =>
          createMutation.mutateAsync({
            body,
            idempotencyKey: key,
          }),
        );
        toast.success('Entry saved.');
      }
      setConfirmOdometerOpen(false);
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiError) {
        if (
          err.code === 'CONFIRM_REQUIRED' &&
          err.confirm?.some((c) => c.code === 'ODOMETER_LOWER')
        ) {
          setConfirmOdometerOpen(true);
          return;
        }
        if (err.code === 'ALREADY_VOIDED') {
          setFormError('A cancelled entry cannot be changed.');
          return;
        }
        if (err.code === 'LINKED_ENTRY') {
          toast.error(LINKED_ENTRY_TEXT);
          onOpenChange(false);
          return;
        }
        if (err.code === 'CATEGORY_NOT_ALLOWED') {
          setFormError('That category cannot be used for this entry type.');
          return;
        }
        if (err.code === 'USE_SALARY_ENDPOINT') {
          setFormError('Record salary payments from the Staff and salary screen.');
          return;
        }
      }
      setFormError('Could not save entry. Try again.');
    }
  }

  const isPending = createMutation.isPending || updateMutation.isPending;

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={onOpenChange}
        size="md"
        title={title}
        footer={
          <>
            <Button variant="ghost" disabled={isPending} onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={isPending}
              disabled={isOffline || uploading || eligibleCategories.length === 0}
              onClick={() => void submit()}
            >
              Save
            </Button>
          </>
        }
      >
        {eligibleCategories.length === 0 && !categoriesQuery.isLoading ? (
          <div className="space-y-3 py-4 text-center">
            <p className="text-[14px] text-text-secondary">Add a category first.</p>
            {onOpenCategories && (
              <Button
                variant="secondary"
                onClick={() => {
                  onOpenChange(false);
                  onOpenCategories();
                }}
              >
                Open categories
              </Button>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {formError && (
              <div
                role="alert"
                className="rounded-sm border border-red-border bg-red-soft px-3 py-2 text-[13px] font-medium text-danger-text"
              >
                {formError}
              </div>
            )}

            <Select
              label="Category"
              required
              disabled={isPetrolTab}
              value={categoryId}
              onChange={setCategoryId}
              error={errors.category_id}
              options={[
                { value: '', label: 'Choose category…' },
                ...eligibleCategories.map((c) => ({ value: String(c.id), label: c.name })),
              ]}
            />

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <MoneyField
                label="Amount"
                required
                value={amountPaise}
                onChange={setAmountPaise}
                error={errors.amount_paise}
              />
              <DateField
                label="Date"
                required
                max={todayIST()}
                value={txnDate}
                onChange={setTxnDate}
                error={errors.txn_date}
              />
            </div>

            <div className="space-y-1.5">
              <p className="text-[13px] font-semibold text-text">
                Method<span className="text-red"> *</span>
              </p>
              <SegmentedControl
                aria-label="Payment method"
                options={METHOD_OPTIONS}
                value={method}
                onChange={(v) => setMethod(v as Method)}
                fullWidth
              />
              {errors.method && <p className="text-[12px] text-danger-text">{errors.method}</p>}
            </div>

            {isPetrol && (
              <div className="grid grid-cols-1 gap-4 rounded-sm border border-border bg-muted/40 p-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Input
                    label="Vehicle number"
                    required
                    list={`vehicles-${slug}`}
                    value={vehicleNo}
                    onChange={(e) => setVehicleNo(normalizeVehicle(e.target.value))}
                    placeholder="KL10AB1234"
                    error={errors.vehicle_no}
                  />
                  <datalist id={`vehicles-${slug}`}>
                    {(vehiclesQuery.data?.items ?? []).map((v) => (
                      <option key={v.vehicle_no} value={v.vehicle_no} />
                    ))}
                  </datalist>
                </div>
                <Input
                  label="Litres"
                  required
                  type="number"
                  step="0.001"
                  min="0"
                  value={litresText}
                  onChange={(e) => setLitresText(e.target.value)}
                  placeholder="14.5"
                  error={errors.litres}
                />
                <Input
                  label="Odometer (km)"
                  type="number"
                  step="1"
                  min="0"
                  value={odometerText}
                  onChange={(e) => setOdometerText(e.target.value)}
                  placeholder="12450"
                  error={errors.odometer_km}
                  help={
                    matchedVehicle && matchedVehicle.last_odometer_km !== null
                      ? `Last reading: ${matchedVehicle.last_odometer_km.toLocaleString('en-IN')} km on ${formatDate(matchedVehicle.last_date)}`
                      : undefined
                  }
                />
                <Input
                  label="Station"
                  value={station}
                  onChange={(e) => setStation(e.target.value)}
                  placeholder="HP Pump"
                />
              </div>
            )}

            <Textarea
              label="Note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={500}
            />

            <div className="space-y-2">
              <p className="text-[13px] font-semibold text-text">Bill photo (optional)</p>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,application/pdf"
                capture="environment"
                className="hidden"
                onChange={(e) => void handleFileChange(e)}
              />
              {billKey ? (
                <div className="flex items-center justify-between gap-2 rounded-sm border border-border bg-surface px-3 py-2">
                  <span className="truncate text-[13px] font-medium text-text">
                    {billName ?? 'Attached bill'}
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={<Trash2 className="h-3.5 w-3.5" />}
                    onClick={() => {
                      setBillKey(null);
                      setBillName(null);
                    }}
                  >
                    Remove
                  </Button>
                </div>
              ) : (
                <Button
                  variant="secondary"
                  loading={uploading}
                  icon={<Upload className="h-4 w-4" />}
                  onClick={() => fileInputRef.current?.click()}
                >
                  {uploading ? 'Uploading…' : 'Attach bill'}
                </Button>
              )}
              {uploadError && (
                <p role="alert" className="text-[12px] text-danger-text">
                  {uploadError}
                </p>
              )}
            </div>
          </div>
        )}
      </Dialog>

      <ConfirmDialog
        open={confirmOdometerOpen}
        onOpenChange={setConfirmOdometerOpen}
        title="Save with lower odometer reading?"
        consequence="The odometer reading is lower than the last one for this vehicle. Save anyway?"
        confirmLabel="Save anyway"
        loading={isPending}
        onConfirm={() => void submit(['ODOMETER_LOWER'])}
      />
    </>
  );
}
