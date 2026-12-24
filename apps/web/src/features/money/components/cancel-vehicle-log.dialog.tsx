import { ApiError, formatDate, formatINR, type VehicleLog } from '@pulikkal/shared';
import { useEffect, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Dialog } from '../../../components/ui/Dialog';
import { Textarea } from '../../../components/ui/Textarea';
import { toast } from '../../../components/ui/Toast';
import { useIsOffline } from '../../../lib/app-status';
import { useVoidVehicleLog } from '../../vehicle-log/api';

export interface CancelVehicleLogDialogProps {
  slug: string;
  log: VehicleLog | null;
  onOpenChange: (open: boolean) => void;
}

/**
 * "Cancel entry" of the Vehicle log tab of SCR-MONEY (docs/09, EP-VEH-04, BR-VEH-06): the office
 * cancels an entry with a reason, and its fuel and other expenses are cancelled with it.
 */
export function CancelVehicleLogDialog({ slug, log, onOpenChange }: CancelVehicleLogDialogProps) {
  const isOffline = useIsOffline();
  const voidMutation = useVoidVehicleLog(slug);
  const [reason, setReason] = useState('');
  const [errorText, setErrorText] = useState<string | null>(null);

  useEffect(() => {
    if (log) {
      setReason('');
      setErrorText(null);
    }
  }, [log]);

  async function handleConfirm() {
    if (!log) return;
    const trimmed = reason.trim();
    if (trimmed.length < 5) {
      setErrorText('Give a reason of at least 5 characters.');
      return;
    }
    setErrorText(null);
    try {
      await voidMutation.mutateAsync({ id: log.id, body: { reason: trimmed } });
      toast.success('Vehicle log entry cancelled.');
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'ALREADY_VOIDED') {
        setErrorText('This entry is already cancelled.');
        return;
      }
      setErrorText('Could not cancel entry. Try again.');
    }
  }

  return (
    <Dialog
      open={Boolean(log)}
      onOpenChange={onOpenChange}
      size="sm"
      title={
        log
          ? `Cancel the entry of ${log.vehicle.label} for ${formatDate(log.log_date)}?`
          : 'Cancel entry'
      }
      footer={
        <>
          <Button variant="ghost" disabled={voidMutation.isPending} onClick={() => onOpenChange(false)}>
            Go back
          </Button>
          <Button
            variant="danger-outline"
            loading={voidMutation.isPending}
            disabled={isOffline}
            onClick={() => void handleConfirm()}
          >
            Cancel entry
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <p className="text-[14px] text-text-muted">
          {`Its fuel and other expenses (${formatINR(log?.total_paise ?? 0)}) are cancelled with it and leave all totals.`}
        </p>
        {errorText && (
          <div
            role="alert"
            className="rounded-sm border border-red-border bg-red-soft px-3 py-2 text-[13px] font-medium text-danger-text"
          >
            {errorText}
          </div>
        )}
        <Textarea
          label="Reason"
          required
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Explain why this entry is cancelled"
          maxLength={200}
        />
      </div>
    </Dialog>
  );
}
