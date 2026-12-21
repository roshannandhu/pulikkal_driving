import {
  ApiError,
  formatDate,
  formatINR,
  sumPaise,
  todayIST,
  type CashWithInstructor,
} from '@pulikkal/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Checkbox } from '../../../components/ui/Checkbox';
import { DateField } from '../../../components/ui/DateField';
import { Dialog } from '../../../components/ui/Dialog';
import { Textarea } from '../../../components/ui/Textarea';
import { toast } from '../../../components/ui/Toast';
import { useIsOffline } from '../../../lib/app-status';
import { handleApiError } from '../../../lib/error-handler';
import { type IdempotencyKeys, sendWithKey } from '../../../lib/idempotency';
import { queryKeys } from '../../../lib/query-keys';
import { useMarkCashReceived } from '../api';

export interface MarkReceivedDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  slug: string;
  item: CashWithInstructor | null;
}

/**
 * "Cash from {name}" dialog on SCR-PAYMENTS (docs/09, BR-FEE-17, D-073).
 */
export function MarkReceivedDialog({
  open,
  onOpenChange,
  slug,
  item,
}: MarkReceivedDialogProps) {
  const isOffline = useIsOffline();
  const queryClient = useQueryClient();
  const markMutation = useMarkCashReceived(slug);
  const idemKeys = useRef<IdempotencyKeys>(new Map());
  const inFlightRef = useRef(false);

  const today = todayIST();
  const [selectedIds, setSelectedIds] = useState<Set<number>>(() => new Set());
  const [receivedOn, setReceivedOn] = useState(today);
  const [note, setNote] = useState('');
  const [receiptsError, setReceiptsError] = useState<string | null>(null);
  const [dateError, setDateError] = useState<string | undefined>(undefined);
  const [ruleError, setRuleError] = useState<string | null>(null);

  useEffect(() => {
    if (open && item) {
      setSelectedIds(new Set(item.payments.map((p) => p.id)));
      setReceivedOn(todayIST());
      setNote('');
      setReceiptsError(null);
      setDateError(undefined);
      setRuleError(null);
      idemKeys.current.clear();
    }
  }, [open, item]);

  const selectedTotalPaise = useMemo(() => {
    if (!item) return 0;
    return sumPaise(
      item.payments.filter((p) => selectedIds.has(p.id)).map((p) => p.amount_paise),
    );
  }, [item, selectedIds]);

  function togglePayment(paymentId: number, checked: boolean) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (checked) next.add(paymentId);
      else next.delete(paymentId);
      return next;
    });
    setReceiptsError(null);
  }

  async function handleSave() {
    if (!item || isOffline || inFlightRef.current) return;
    setReceiptsError(null);
    setDateError(undefined);
    setRuleError(null);

    const paymentIds = Array.from(selectedIds);
    let hasError = false;
    if (paymentIds.length === 0) {
      setReceiptsError('Tick at least one receipt.');
      hasError = true;
    }
    if (!receivedOn || receivedOn > todayIST()) {
      setDateError('The date cannot be after today.');
      hasError = true;
    }
    if (hasError) return;

    inFlightRef.current = true;
    try {
      const res = await sendWithKey(idemKeys.current, 'markReceived', (key) =>
        markMutation.mutateAsync({
          body: {
            instructor_staff_id: item.instructor.id,
            payment_ids: paymentIds,
            received_on: receivedOn,
            ...(note.trim() ? { note: note.trim() } : {}),
          },
          idempotencyKey: key,
        }),
      );
      toast.success(
        `${formatINR(res.handover.amount_paise)} from ${item.instructor.name} marked received.`,
      );
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiError) {
        handleApiError(err, {
          ruleMessages: {
            WRONG_STATUS:
              'Some of these receipts were already handed in or cancelled. The list has been refreshed.',
          },
          onRuleError: (msg) => {
            setRuleError(msg);
            if (err.code === 'WRONG_STATUS') {
              const keys = queryKeys.branch(slug);
              void queryClient.invalidateQueries({ queryKey: keys.cashWithInstructors });
              void queryClient.invalidateQueries({ queryKey: keys.payments });
            }
          },
        });
      } else {
        toast.error('Not saved. Check the internet and try again.');
      }
    } finally {
      inFlightRef.current = false;
    }
  }

  return (
    <Dialog
      open={open && Boolean(item)}
      onOpenChange={onOpenChange}
      size="md"
      title={item ? `Cash from ${item.instructor.name}` : 'Cash received'}
      footer={
        <>
          <Button
            variant="ghost"
            disabled={markMutation.isPending}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            variant="primary"
            loading={markMutation.isPending}
            disabled={isOffline}
            onClick={() => void handleSave()}
          >
            Mark {formatINR(selectedTotalPaise)} received
          </Button>
        </>
      }
    >
      {item && (
        <div className="space-y-4">
          {ruleError && (
            <div
              role="alert"
              className="rounded-sm border border-red-border bg-red-soft px-3 py-2 text-[13px] font-medium text-danger-text"
            >
              {ruleError}
            </div>
          )}

          <div className="space-y-2">
            <ul className="divide-y divide-border rounded-md border border-border">
              {item.payments.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
                  <Checkbox
                    checked={selectedIds.has(p.id)}
                    onCheckedChange={(checked) => togglePayment(p.id, checked)}
                    label={
                      <span className="flex flex-col text-[13px]">
                        <span className="font-semibold text-text">
                          {p.receipt_no} · {p.student.name}
                        </span>
                        <span className="tabular text-[12px] text-text-muted">
                          {formatDate(p.paid_on)}
                        </span>
                      </span>
                    }
                  />
                  <span className="tabular shrink-0 text-[14px] font-bold text-text">
                    {formatINR(p.amount_paise)}
                  </span>
                </li>
              ))}
            </ul>
            {receiptsError && (
              <p role="alert" className="text-[12px] font-medium text-danger-text">
                {receiptsError}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <DateField
              label="Received on"
              required
              max={today}
              value={receivedOn}
              onChange={(v) => {
                setReceivedOn(v);
                setDateError(undefined);
              }}
              error={dateError}
            />
          </div>

          <Textarea
            label="Note"
            placeholder="Optional"
            rows={2}
            maxLength={500}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />

          <p className="tabular text-[15px] font-bold text-text">
            Total {formatINR(selectedTotalPaise)}
          </p>
        </div>
      )}
    </Dialog>
  );
}
