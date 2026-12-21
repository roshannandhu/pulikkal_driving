import { addDays, ApiError, todayIST, type Group } from '@pulikkal/shared';
import { useEffect, useRef, useState } from 'react';
import { type IdempotencyKeys, sendWithKey } from '../../../lib/idempotency';
import { Button } from '../../../components/ui/Button';
import { DateField } from '../../../components/ui/DateField';
import { Dialog } from '../../../components/ui/Dialog';
import { toast } from '../../../components/ui/Toast';
import { useIsOffline } from '../../../lib/app-status';
import { useCreateBatchPeriod } from '../api';
import { previewGroupName } from '../labels';

export interface NewBatchDialogProps {
  slug: string;
  branchShortName: string;
  namePattern: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onOpenGroup: (group: Group) => void;
}

function diffDaysInclusive(start: string, end: string): number {
  const a = Date.parse(`${start}T00:00:00Z`);
  const b = Date.parse(`${end}T00:00:00Z`);
  return Math.round((b - a) / 86_400_000) + 1;
}

export function NewBatchDialog({
  slug,
  branchShortName,
  namePattern,
  open,
  onOpenChange,
  onOpenGroup,
}: NewBatchDialogProps) {
  const isOffline = useIsOffline();
  const createMutation = useCreateBatchPeriod(slug);
  const idemKeys = useRef<IdempotencyKeys>(new Map());

  const [startDate, setStartDate] = useState(() => todayIST());
  const [endDate, setEndDate] = useState(() => addDays(todayIST(), 29));
  const [error, setError] = useState<string | null>(null);
  const [createdResult, setCreatedResult] = useState<{
    groups: Group[];
    placed: number;
  } | null>(null);

  useEffect(() => {
    if (open) {
      idemKeys.current.clear();
      setStartDate(todayIST());
      setEndDate(addDays(todayIST(), 29));
      setError(null);
      setCreatedResult(null);
    }
  }, [open]);

  const boysPreview = previewGroupName(namePattern, branchShortName, 'male', startDate);
  const girlsPreview = previewGroupName(namePattern, branchShortName, 'female', startDate);

  async function handleCreate() {
    setError(null);
    if (!startDate || !endDate || endDate < startDate) {
      setError('The end date must be on or after the start date.');
      return;
    }
    if (diffDaysInclusive(startDate, endDate) > 120) {
      setError('A batch period can be at most 120 days.');
      return;
    }
    try {
      const res = await sendWithKey(idemKeys.current, 'submit', (key) =>
        createMutation.mutateAsync({
          body: { start_date: startDate, end_date: endDate },
          idempotencyKey: key,
        }),
      );
      toast.success('Two groups created.');
      if (res.placed > 0) {
        setCreatedResult({ groups: res.groups, placed: res.placed });
      } else {
        onOpenChange(false);
      }
    } catch (err) {
      if (err instanceof ApiError && err.code === 'GROUP_PERIOD_OVERLAP') {
        setError('These dates overlap an existing batch period.');
      } else {
        toast.error('Could not create the batch period. Try again.');
      }
    }
  }

  const boysGroup = createdResult?.groups.find((g) => g.gender === 'male');
  const girlsGroup = createdResult?.groups.find((g) => g.gender === 'female');

  if (createdResult) {
    return (
      <Dialog
        open={open}
        onOpenChange={onOpenChange}
        size="sm"
        title="Students placed in these groups"
        footer={
          <>
            {boysGroup && (
              <Button
                variant="secondary"
                onClick={() => {
                  onOpenChange(false);
                  onOpenGroup(boysGroup);
                }}
              >
                Open Boys group
              </Button>
            )}
            {girlsGroup && (
              <Button
                variant="primary"
                onClick={() => {
                  onOpenChange(false);
                  onOpenGroup(girlsGroup);
                }}
              >
                Open Girls group
              </Button>
            )}
          </>
        }
      >
        <p className="text-[14px] leading-[1.5] text-text-secondary">
          {createdResult.placed} students who already passed were placed in these groups. Open a
          group and press Send invites.
        </p>
      </Dialog>
    );
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      size="sm"
      title="New batch period"
      footer={
        <>
          <Button
            variant="ghost"
            disabled={createMutation.isPending}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            variant="primary"
            loading={createMutation.isPending}
            disabled={isOffline}
            onClick={() => void handleCreate()}
          >
            Create
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {error && (
          <div
            role="alert"
            className="rounded-sm border border-red-border bg-red-soft px-3 py-2 text-[13px] font-medium text-danger-text"
          >
            {error}
          </div>
        )}
        <DateField label="Start date" required value={startDate} onChange={setStartDate} />
        <DateField label="End date" required value={endDate} onChange={setEndDate} />
        <div className="space-y-1.5 rounded-md border border-border bg-subtle p-3">
          <p className="text-[12px] font-semibold uppercase tracking-[0.04em] text-text-muted">
            Group names preview
          </p>
          <p className="text-[14px] font-semibold text-text">{boysPreview}</p>
          <p className="text-[14px] font-semibold text-text">{girlsPreview}</p>
        </div>
      </div>
    </Dialog>
  );
}
