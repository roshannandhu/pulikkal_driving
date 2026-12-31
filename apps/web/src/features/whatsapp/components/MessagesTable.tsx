import { ApiError, formatDate, type OutboxItem } from '@pulikkal/shared';
import { isAnyHourTemplateKind, isWithinSendingHours } from '@pulikkal/shared/templates';
import { CheckCheck } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { Badge } from '../../../components/ui/Badge';
import { OUTBOX_STATUS_BADGE } from '../../../components/ui/badge-tones';
import { DataTable, type DataTableColumn, type DataTableRowAction } from '../../../components/ui/DataTable';
import { Dialog } from '../../../components/ui/Dialog';
import { toast } from '../../../components/ui/Toast';
import { WaPreview } from '../../../components/ui/WaPreview';
import { useIsOffline } from '../../../lib/app-status';
import { useCancelWaMessage, useMarkWaMessageSent, useRetryWaMessage, useWaStatus } from '../api';
import { messageTypeLabel, minutesToClockTime, receiptAttachment } from '../labels';

export interface MessagesTableProps {
  slug: string;
  branchName: string;
  rows: OutboxItem[];
  hideStudentColumn?: boolean;
  onChanged?: () => void;
}

/**
 * Shared WhatsApp message log table used by SCR-WA-LOG and SCR-STUDENT-PROFILE Messages tab.
 * Row actions strictly match docs/09 §5.
 */
export function MessagesTable({
  slug,
  branchName,
  rows,
  hideStudentColumn = false,
  onChanged,
}: MessagesTableProps) {
  const isOffline = useIsOffline();
  const retryMutation = useRetryWaMessage(slug);
  const cancelMutation = useCancelWaMessage(slug);
  const markSentMutation = useMarkWaMessageSent(slug);
  // D-137: a waiting message that is not a money message goes only in the sending hours; say when.
  const sendingHours = useWaStatus(slug, false).data?.sender ?? null;
  const sendsAtText = (row: OutboxItem): string | null =>
    row.status === 'pending' &&
    sendingHours &&
    !isAnyHourTemplateKind(row.template_kind) &&
    !isWithinSendingHours(sendingHours, new Date())
      ? `Sends at ${minutesToClockTime(sendingHours.send_from_min)}`
      : null;

  const [previewItem, setPreviewItem] = useState<OutboxItem | null>(null);

  async function handleCopy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast.success('Message text copied.');
    } catch {
      toast.error('Could not copy the text.');
    }
  }

  async function handleRetry(item: OutboxItem) {
    try {
      await retryMutation.mutateAsync(item.id);
      toast.success('Queued again.');
      onChanged?.();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'WRONG_STATUS') {
        toast.error('This message can no longer be retried.');
        onChanged?.();
      } else {
        toast.error('Could not retry this message. Try again.');
      }
    }
  }

  async function handleCancel(item: OutboxItem) {
    try {
      await cancelMutation.mutateAsync(item.id);
      toast.success('Message cancelled.');
      onChanged?.();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'WRONG_STATUS') {
        toast.error('This message is no longer waiting.');
        onChanged?.();
      } else {
        toast.error('Could not cancel this message. Try again.');
      }
    }
  }

  async function handleMarkSent(item: OutboxItem) {
    try {
      await markSentMutation.mutateAsync(item.id);
      toast.success('Marked as sent.');
      if (previewItem?.id === item.id) {
        setPreviewItem({ ...previewItem, status: 'sent_manual' });
      }
      onChanged?.();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'WRONG_STATUS') {
        toast.error('This message can no longer be marked as sent.');
        onChanged?.();
      } else {
        toast.error('Could not update this message. Try again.');
      }
    }
  }

  function buildActions(row: OutboxItem): DataTableRowAction[] {
    const canRetry = row.status === 'failed' || row.status === 'expired';
    const canCancel = row.status === 'pending';
    const canManual = canCancel || canRetry;
    if (!canManual) return [];

    const actions: DataTableRowAction[] = [];
    if (canCancel) {
      actions.push({
        id: 'cancel',
        label: 'Cancel',
        variant: 'ghost',
        disabled: isOffline || cancelMutation.isPending,
        onClick: () => void handleCancel(row),
      });
    }
    if (canRetry) {
      actions.push({
        id: 'retry',
        label: 'Retry',
        variant: 'secondary',
        disabled: isOffline || retryMutation.isPending,
        onClick: () => void handleRetry(row),
      });
    }
    if (row.target_type === 'group') {
      actions.push({
        id: 'copy',
        label: 'Copy text',
        variant: 'ghost',
        onClick: () => void handleCopy(row.body),
      });
    } else if (row.manual_link) {
      actions.push({
        id: 'open-wa',
        label: 'Open in WhatsApp',
        variant: 'whatsapp',
        onClick: () => {
          window.open(row.manual_link!, '_blank', 'noopener,noreferrer');
        },
      });
    }
    actions.push({
      id: 'mark-sent',
      label: 'Mark as sent',
      variant: 'ghost',
      disabled: isOffline || markSentMutation.isPending,
      onClick: () => void handleMarkSent(row),
    });
    return actions;
  }

  const columns: DataTableColumn<OutboxItem>[] = [
    {
      id: 'when',
      header: 'When',
      cardRole: 'meta',
      cell: (row) => (
        <span className="tabular whitespace-nowrap text-[12px] text-text-secondary">
          {formatDate(row.created_at)}
        </span>
      ),
    },
    ...(!hideStudentColumn
      ? [
          {
            id: 'recipient',
            header: 'To',
            cardRole: 'title' as const,
            cell: (row: OutboxItem) =>
              row.student ? (
                <div className="min-w-0 max-w-[170px]">
                  <Link
                    to={`/b/${slug}/students/${row.student.id}`}
                    onClick={(e) => e.stopPropagation()}
                    className="flex min-h-[44px] min-w-0 items-center font-semibold text-text hover:text-red hover:underline md:min-h-0"
                  >
                    <span className="truncate">{row.student.name}</span>
                  </Link>
                  <p className="tabular text-[12px] text-text-muted">{row.student.code}</p>
                </div>
              ) : (
                <div className="min-w-0 max-w-[170px]">
                  <p className="truncate font-semibold text-text">
                    {row.target_type === 'group'
                      ? (row.group_name ?? 'WhatsApp group')
                      : row.target}
                  </p>
                  <p className="tabular truncate text-[12px] text-text-muted">{row.target}</p>
                </div>
              ),
          },
        ]
      : []),
    {
      id: 'type',
      header: 'Type',
      cardRole: 'subtitle',
      cell: (row) => (
        <span className="text-[13px] font-medium text-text">
          {messageTypeLabel(row.template_kind)}
        </span>
      ),
    },
    {
      id: 'status',
      header: 'Status',
      cardRole: 'badge',
      cell: (row) => {
        const desc = OUTBOX_STATUS_BADGE[row.status];
        const title = row.last_error
          ? `${row.attempts} attempt${row.attempts === 1 ? '' : 's'} · ${row.last_error}`
          : `${row.attempts} attempt${row.attempts === 1 ? '' : 's'}`;
        const sendsAt = sendsAtText(row);
        return (
          <span title={title} className="inline-flex flex-col items-start gap-0.5">
            <Badge tone={desc.tone} dot>
              {desc.label}
            </Badge>
            {sendsAt && <span className="text-[12px] text-muted">{sendsAt}</span>}
          </span>
        );
      },
    },
    {
      id: 'text',
      header: 'Message',
      cardRole: 'meta',
      cell: (row) => (
        <button
          type="button"
          onClick={() => setPreviewItem(row)}
          lang="ml"
          className="line-clamp-2 min-h-[44px] max-w-[260px] cursor-pointer whitespace-pre-wrap break-words text-left font-ml text-[13px] leading-[1.6] text-text hover:text-red hover:underline md:min-h-0"
        >
          {row.body}
        </button>
      ),
    },
    {
      id: 'sent_at',
      header: 'Sent at',
      cardRole: 'meta',
      cell: (row) =>
        row.sent_at ? (
          <span className="tabular inline-flex items-center gap-1 whitespace-nowrap text-[12px] text-text-secondary">
            {formatDate(row.sent_at)}
            {row.delivered_at && (
              <CheckCheck className="h-3.5 w-3.5 text-whatsapp" aria-label="Delivered" />
            )}
          </span>
        ) : (
          <span className="text-text-muted">—</span>
        ),
    },
  ];

  const previewBadge = previewItem ? OUTBOX_STATUS_BADGE[previewItem.status] : undefined;
  const previewCanManual =
    previewItem?.status === 'pending' ||
    previewItem?.status === 'failed' ||
    previewItem?.status === 'expired';

  return (
    <>
      <DataTable
        columns={columns}
        rows={rows}
        getRowId={(r) => String(r.id)}
        rowActions={buildActions}
        aria-label="Message log"
      />

      <Dialog
        open={Boolean(previewItem)}
        onOpenChange={(open) => {
          if (!open) setPreviewItem(null);
        }}
        size="sm"
        title={previewItem ? messageTypeLabel(previewItem.template_kind) : 'Message'}
      >
        {previewItem && (
          <div className="flex flex-col items-center gap-3">
            <WaPreview
              branchName={branchName}
              body={previewItem.body}
              attachment={
                previewItem.template_kind === 'payment_received' ? receiptAttachment(previewItem.body) : null
              }
              statusBadge={previewBadge}
              manualLink={
                previewCanManual && previewItem.target_type === 'phone'
                  ? previewItem.manual_link
                  : null
              }
              onCopy={() => void handleCopy(previewItem.body)}
              onMarkSent={
                previewCanManual ? () => void handleMarkSent(previewItem) : undefined
              }
              markSentLoading={markSentMutation.isPending}
            />
            {previewItem.last_error && (
              <p className="w-full rounded-sm bg-red-soft px-3 py-2 text-[12px] font-medium text-danger-text">
                {previewItem.last_error}
              </p>
            )}
          </div>
        )}
      </Dialog>
    </>
  );
}
