import type { Group } from '@pulikkal/shared';
import { Copy, ExternalLink, Loader2, RefreshCw } from 'lucide-react';
import { Badge } from '../../../components/ui/Badge';
import { GROUP_STATUS_BADGE, OTHER_LABEL_BADGE } from '../../../components/ui/badge-tones';
import { Button } from '../../../components/ui/Button';

export interface GroupTileProps {
  group: Group;
  busy?: boolean;
  offline?: boolean;
  onOpen: (group: Group) => void;
  onCreateWa: (group: Group) => void;
  onPasteLink: (group: Group) => void;
  onCopyLink: (group: Group) => void;
  onArchive: (group: Group) => void;
}

/**
 * One Boys or Girls group tile inside a batch-period card (docs/09 SCR-GROUPS).
 * Buttons strictly match the status matrix of docs/09 lines 778–785.
 */
export function GroupTile({
  group,
  busy = false,
  offline = false,
  onOpen,
  onCreateWa,
  onPasteLink,
  onCopyLink,
  onArchive,
}: GroupTileProps) {
  const statusBadge = GROUP_STATUS_BADGE[group.wa_status];
  const genderBadge = OTHER_LABEL_BADGE[group.gender === 'male' ? 'boys' : 'girls'];

  return (
    <div className="flex flex-col justify-between gap-4 rounded-md border border-border bg-subtle p-4">
      <div className="space-y-2">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 space-y-1">
            <Badge tone={genderBadge.tone}>{genderBadge.label}</Badge>
            <h3 className="break-words text-[16px] font-bold leading-[1.3] text-text">
              {group.name}
            </h3>
          </div>
          <Badge
            tone={statusBadge.tone}
            dot={group.wa_status !== 'creating'}
            icon={
              group.wa_status === 'creating' ? (
                <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
              ) : undefined
            }
          >
            {statusBadge.label}
          </Badge>
        </div>

        <p className="tabular text-[13px] text-text-secondary">
          {group.member_count} {group.member_count === 1 ? 'member' : 'members'} ·{' '}
          {group.invited_count} invited
        </p>

        {group.wa_status === 'failed' && group.wa_error && (
          <p className="rounded-sm bg-red-soft px-2.5 py-1.5 text-[12px] font-medium text-danger-text">
            {group.wa_error}
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="secondary"
          size="sm"
          icon={<ExternalLink className="h-3.5 w-3.5" />}
          onClick={() => onOpen(group)}
        >
          Open
        </Button>

        {group.wa_status === 'pending' && (
          <>
            <Button
              variant="secondary"
              size="sm"
              loading={busy}
              disabled={offline}
              onClick={() => onCreateWa(group)}
            >
              Create on WhatsApp
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={offline}
              onClick={() => onPasteLink(group)}
            >
              Paste link
            </Button>
          </>
        )}

        {group.wa_status === 'failed' && (
          <>
            <Button
              variant="secondary"
              size="sm"
              loading={busy}
              disabled={offline}
              icon={<RefreshCw className="h-3.5 w-3.5" />}
              onClick={() => onCreateWa(group)}
            >
              Try again
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={offline}
              onClick={() => onPasteLink(group)}
            >
              Paste link
            </Button>
          </>
        )}

        {group.wa_status === 'ready' && (
          <>
            <Button
              variant="ghost"
              size="sm"
              icon={<Copy className="h-3.5 w-3.5" />}
              onClick={() => onCopyLink(group)}
            >
              Copy link
            </Button>
            <Button
              variant="danger-outline"
              size="sm"
              disabled={offline}
              onClick={() => onArchive(group)}
            >
              Archive
            </Button>
          </>
        )}

        {group.wa_status === 'manual' && (
          <>
            <Button
              variant="ghost"
              size="sm"
              icon={<Copy className="h-3.5 w-3.5" />}
              onClick={() => onCopyLink(group)}
            >
              Copy link
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={offline}
              onClick={() => onPasteLink(group)}
            >
              Paste link
            </Button>
            <Button
              variant="danger-outline"
              size="sm"
              disabled={offline}
              onClick={() => onArchive(group)}
            >
              Archive
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
