import {
  allowedLogDates,
  ApiError,
  formatDate,
  formatINR,
  isAllowedLogDate,
  START_KM_MISMATCH,
  sumPaise,
  todayIST,
  type EpVeh03Request,
  type Method,
} from '@pulikkal/shared';
import { Car, Plus, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card, CardBody, CardHeader, CardTitle } from '../../../components/ui/Card';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Input } from '../../../components/ui/Input';
import { MoneyField } from '../../../components/ui/MoneyField';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { Select } from '../../../components/ui/Select';
import { Skeleton } from '../../../components/ui/Skeleton';
import { Switch } from '../../../components/ui/Switch';
import { Textarea } from '../../../components/ui/Textarea';
import { toast } from '../../../components/ui/Toast';
import { useIsOffline } from '../../../lib/app-status';
import { handleApiError } from '../../../lib/error-handler';
import { type IdempotencyKeys, sendWithKey } from '../../../lib/idempotency';
import { useCreateVehicleLog, useLogVehicles } from '../api';
import { FUEL_LABELS, formatKm, METHOD_OPTIONS } from '../labels';

const MAX_EXPENSES = 10;
const DATE_ERROR = 'An entry can be made for today or yesterday only.';
const EXISTS_ERROR =
  'This vehicle already has an entry for that day. Ask the office to cancel it if it is wrong.';

interface ExpenseRow {
  id: number;
  amountPaise: number | null;
  note: string;
  method: Method;
}

/**
 * "Today's entry" of SCR-VEHICLE-LOG (docs/09): the Vehicle In-charge's form for one vehicle and day
 * (BR-VEH-02 to 05). The two allowed days are checked here, with the shared helper: the server
 * checks them again.
 */
export function EntryFormCard({ slug }: { slug: string }) {
  const isOffline = useIsOffline();
  const vehiclesQuery = useLogVehicles(slug);
  const createMutation = useCreateVehicleLog(slug);
  const idemKeys = useRef<IdempotencyKeys>(new Map());
  const nextExpenseId = useRef(1);

  const [logDate, setLogDate] = useState(() => todayIST());
  const [vehicleNo, setVehicleNo] = useState('');
  const [startKm, setStartKm] = useState('');
  const [endKm, setEndKm] = useState('');
  const [fuelOn, setFuelOn] = useState(false);
  const [fuelAmount, setFuelAmount] = useState<number | null>(null);
  const [litres, setLitres] = useState('');
  const [fuelMethod, setFuelMethod] = useState<Method>('cash');
  const [station, setStation] = useState('');
  const [expenses, setExpenses] = useState<ExpenseRow[]>([]);
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [mismatch, setMismatch] = useState<{ lastEndKm: number; lastDate: string } | null>(null);

  const vehicles = vehiclesQuery.data?.items ?? [];
  const vehicle = vehicles.find((v) => v.vehicle_no === vehicleNo) ?? null;
  const [today, yesterday] = allowedLogDates(todayIST());

  // The refusal of a save names "this vehicle" and "that day": it goes when either is changed.
  function chooseDate(date: string) {
    setLogDate(date);
    setFormError(null);
  }

  function chooseVehicle(no: string) {
    setVehicleNo(no);
    setFormError(null);
    const chosen = vehicles.find((v) => v.vehicle_no === no);
    setStartKm(chosen && chosen.last_end_km !== null ? String(chosen.last_end_km) : '');
  }

  function updateExpense(id: number, patch: Partial<ExpenseRow>) {
    setExpenses((prev) => prev.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  }

  const isKm = (text: string) => /^\d+$/.test(text.trim());
  const kmRun = isKm(startKm) && isKm(endKm) ? Number(endKm) - Number(startKm) : null;
  const totalPaise = sumPaise([
    fuelOn ? (fuelAmount ?? 0) : 0,
    ...expenses.map((e) => e.amountPaise ?? 0),
  ]);

  function validate(): boolean {
    const next: Record<string, string> = {};
    if (!isAllowedLogDate(logDate, todayIST())) next.log_date = DATE_ERROR;
    if (!vehicle) next.vehicle_no = 'Choose a vehicle.';
    if (!isKm(startKm)) next.start_km = 'Enter a whole number of kilometres.';
    if (!isKm(endKm)) next.end_km = 'Enter a whole number of kilometres.';
    else if (isKm(startKm) && Number(endKm) < Number(startKm)) {
      next.end_km = 'The end km cannot be less than the start km.';
    }
    if (fuelOn) {
      if (fuelAmount === null || fuelAmount <= 0) next.fuel_amount = 'Enter an amount above ₹0.';
      if (!(Math.round(Number(litres) * 1000) > 0)) next.litres = 'Enter the litres (more than 0).';
      if (!fuelMethod) next.fuel_method = 'Choose how it was paid.';
    }
    for (const row of expenses) {
      if (row.amountPaise === null || row.amountPaise <= 0) {
        next[`expense_amount_${row.id}`] = 'Enter an amount above ₹0.';
      }
      if (row.note.trim().length < 2) next[`expense_note_${row.id}`] = 'Say what the expense was for.';
      if (!row.method) next[`expense_method_${row.id}`] = 'Choose how it was paid.';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function submit(confirm?: string[]) {
    if (!validate() || !vehicle) return;
    setFormError(null);

    const body: EpVeh03Request = {
      log_date: logDate,
      vehicle_no: vehicle.vehicle_no,
      start_km: Number(startKm),
      end_km: Number(endKm),
      ...(fuelOn && fuelAmount !== null
        ? {
            fuel: {
              amount_paise: fuelAmount,
              litres_milli: Math.round(Number(litres) * 1000),
              method: fuelMethod,
              ...(station.trim() ? { station: station.trim() } : {}),
            },
          }
        : {}),
      other_expenses: expenses.map((row) => ({
        amount_paise: row.amountPaise ?? 0,
        note: row.note.trim(),
        method: row.method,
      })),
      ...(note.trim() ? { note: note.trim() } : {}),
      ...(confirm ? { confirm } : {}),
    };

    try {
      const { log } = await sendWithKey(idemKeys.current, 'vehicle-log', body, (key) =>
        createMutation.mutateAsync({ body, idempotencyKey: key }),
      );
      toast.success(`Entry saved. ${formatKm(log.km)}, ${formatINR(log.total_paise)}.`);
      // The form clears; the start km of that vehicle is now its new end km.
      setMismatch(null);
      setLogDate(todayIST());
      setStartKm(String(log.end_km));
      setEndKm('');
      setFuelOn(false);
      setFuelAmount(null);
      setLitres('');
      setFuelMethod('cash');
      setStation('');
      setExpenses([]);
      setNote('');
      setErrors({});
    } catch (err) {
      setMismatch(null);
      if (err instanceof ApiError && err.code === 'VEHICLE_LOG_EXISTS') {
        setFormError(EXISTS_ERROR);
        return;
      }
      handleApiError(err, {
        onConfirmRequired: (items) => {
          const item = items.find((c) => c.code === START_KM_MISMATCH);
          const data = item?.data as { last_end_km?: unknown; last_date?: unknown } | undefined;
          if (typeof data?.last_end_km === 'number' && typeof data.last_date === 'string') {
            setMismatch({ lastEndKm: data.last_end_km, lastDate: data.last_date });
          } else {
            setFormError(items[0]?.message ?? 'Could not save the entry. Try again.');
          }
        },
        onFieldErrors: (fields) =>
          setFormError(fields.log_date ? DATE_ERROR : (Object.values(fields)[0] ?? null)),
        onRuleError: (message) => setFormError(message),
      });
    }
  }

  if (vehiclesQuery.isLoading) {
    return <Skeleton shape="stat" />;
  }

  if (vehiclesQuery.isError) {
    return (
      <Card>
        <EmptyState
          icon={<Car className="h-6 w-6" />}
          message="Could not load the vehicles."
          primaryAction={{ label: 'Try again', onClick: () => void vehiclesQuery.refetch() }}
        />
      </Card>
    );
  }

  if (vehicles.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={<Car className="h-6 w-6" />}
          message="No vehicles yet. Ask the office to add the vehicles in Settings."
        />
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle as="h2">Today&apos;s entry</CardTitle>
      </CardHeader>
      <CardBody className="space-y-4">
        {formError && (
          <div
            role="alert"
            className="rounded-sm border border-red-border bg-red-soft px-3 py-2 text-[13px] font-medium text-danger-text"
          >
            {formError}
          </div>
        )}

        <div className="space-y-1.5">
          <p className="text-[13px] font-semibold text-text">
            Date<span className="text-red"> *</span>
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <SegmentedControl
              aria-label="Date"
              options={[
                { value: today, label: 'Today' },
                { value: yesterday, label: 'Yesterday' },
              ]}
              value={logDate}
              onChange={chooseDate}
            />
            <span className="text-[14px] font-medium text-text-secondary">{formatDate(logDate)}</span>
          </div>
          {errors.log_date && (
            <p role="alert" className="text-[12px] text-danger-text">
              {errors.log_date}
            </p>
          )}
        </div>

        <Select
          label="Vehicle"
          required
          value={vehicleNo}
          onChange={chooseVehicle}
          error={errors.vehicle_no}
          options={[
            { value: '', label: 'Choose a vehicle…' },
            ...vehicles.map((v) => ({ value: v.vehicle_no, label: `${v.label} · ${v.vehicle_no}` })),
          ]}
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            label="Start km"
            required
            inputMode="numeric"
            value={startKm}
            onChange={(e) => setStartKm(e.target.value)}
            error={errors.start_km}
            help={
              vehicle
                ? vehicle.last_end_km !== null
                  ? `Last entry: ${formatKm(vehicle.last_end_km)} on ${formatDate(vehicle.last_date)}`
                  : 'No earlier entry'
                : undefined
            }
          />
          <Input
            label="End km"
            required
            inputMode="numeric"
            value={endKm}
            onChange={(e) => setEndKm(e.target.value)}
            error={errors.end_km}
          />
        </div>
        <p className="text-[14px] text-text-secondary">
          Km run: <span className="font-semibold tabular text-text">{kmRun ?? '—'}</span>
        </p>

        <div
          role="group"
          aria-label="Fuel"
          className="space-y-3 rounded-sm border border-border bg-muted/40 p-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Switch label="Fuel bought today" checked={fuelOn} onCheckedChange={setFuelOn} />
            {fuelOn && vehicle && <Badge tone="neutral">{FUEL_LABELS[vehicle.fuel]}</Badge>}
          </div>
          {fuelOn && (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <MoneyField
                  label="Amount"
                  required
                  value={fuelAmount}
                  onChange={setFuelAmount}
                  error={errors.fuel_amount}
                />
                <Input
                  label="Litres"
                  required
                  type="number"
                  step="0.001"
                  min="0"
                  value={litres}
                  onChange={(e) => setLitres(e.target.value)}
                  error={errors.litres}
                />
              </div>
              <div className="space-y-1.5">
                <p className="text-[13px] font-semibold text-text">
                  Method<span className="text-red"> *</span>
                </p>
                <SegmentedControl
                  aria-label="Fuel payment method"
                  options={METHOD_OPTIONS}
                  value={fuelMethod}
                  onChange={(v) => setFuelMethod(v as Method)}
                  fullWidth
                />
                {errors.fuel_method && (
                  <p className="text-[12px] text-danger-text">{errors.fuel_method}</p>
                )}
              </div>
              <Input label="Station" value={station} onChange={(e) => setStation(e.target.value)} />
            </>
          )}
        </div>

        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[13px] font-semibold text-text">Other expenses</p>
            <Button
              variant="secondary"
              size="sm"
              icon={<Plus className="h-4 w-4" />}
              disabled={expenses.length >= MAX_EXPENSES}
              onClick={() =>
                setExpenses((prev) => [
                  ...prev,
                  { id: nextExpenseId.current++, amountPaise: null, note: '', method: 'cash' },
                ])
              }
            >
              Add expense
            </Button>
          </div>
          {expenses.map((row, idx) => (
            <div
              key={row.id}
              role="group"
              aria-label={`Expense ${idx + 1}`}
              className="space-y-3 rounded-sm border border-border bg-muted/40 p-3"
            >
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <MoneyField
                  label="Amount"
                  required
                  value={row.amountPaise}
                  onChange={(p) => updateExpense(row.id, { amountPaise: p })}
                  error={errors[`expense_amount_${row.id}`]}
                />
                <Input
                  label="What for"
                  required
                  maxLength={200}
                  value={row.note}
                  onChange={(e) => updateExpense(row.id, { note: e.target.value })}
                  error={errors[`expense_note_${row.id}`]}
                />
              </div>
              <div className="space-y-1.5">
                <p className="text-[13px] font-semibold text-text">
                  Method<span className="text-red"> *</span>
                </p>
                <SegmentedControl
                  aria-label={`Payment method of expense ${idx + 1}`}
                  options={METHOD_OPTIONS}
                  value={row.method}
                  onChange={(v) => updateExpense(row.id, { method: v as Method })}
                  fullWidth
                />
                {errors[`expense_method_${row.id}`] && (
                  <p className="text-[12px] text-danger-text">{errors[`expense_method_${row.id}`]}</p>
                )}
              </div>
              <div className="flex justify-end">
                <Button
                  variant="ghost"
                  size="sm"
                  icon={<Trash2 className="h-3.5 w-3.5" />}
                  onClick={() => setExpenses((prev) => prev.filter((r) => r.id !== row.id))}
                >
                  Remove
                </Button>
              </div>
            </div>
          ))}
        </div>

        <Textarea label="Note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />

        <p className="text-[14px] text-text-secondary">
          Total today:{' '}
          <span className="font-semibold tabular text-text">{formatINR(totalPaise)}</span>
        </p>

        <div className="flex md:justify-end">
          <Button
            variant="primary"
            className="w-full md:w-auto"
            loading={createMutation.isPending}
            disabled={isOffline}
            onClick={() => void submit()}
          >
            Save entry
          </Button>
        </div>
      </CardBody>

      <ConfirmDialog
        open={mismatch !== null}
        onOpenChange={(open) => {
          if (!open) setMismatch(null);
        }}
        title="Please confirm"
        consequence={
          mismatch
            ? `The start km is not the last end km of this vehicle (${formatKm(mismatch.lastEndKm)} on ${formatDate(mismatch.lastDate)}). Save anyway?`
            : ''
        }
        confirmLabel="Continue anyway"
        loading={createMutation.isPending}
        onConfirm={() => void submit([START_KM_MISMATCH])}
      />
    </Card>
  );
}
