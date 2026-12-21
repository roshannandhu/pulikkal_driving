import { formatPhoneDisplay, type EpWa06Query, type OutboxStatus } from '@pulikkal/shared';
import { FileText, MessageSquare, Settings2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { Badge } from '../../../components/ui/Badge';
import { SENDER_STATUS_BADGE } from '../../../components/ui/badge-tones';
import { Button } from '../../../components/ui/Button';
import { Card, CardBody } from '../../../components/ui/Card';
import { DateField } from '../../../components/ui/DateField';
import { EmptyState } from '../../../components/ui/EmptyState';
import { FilterBar } from '../../../components/ui/FilterBar';
import { Gauge } from '../../../components/ui/Gauge';
import { LoadMore } from '../../../components/ui/LoadMore';
import { ProgressBar } from '../../../components/ui/ProgressBar';
import { Select } from '../../../components/ui/Select';
import { Skeleton } from '../../../components/ui/Skeleton';
import '../../../styles/malayalam-font.css';
import { formatPausedReason } from '../../admin/components/SenderCard';
import { useMe } from '../../auth/api';
import { useSettings } from '../../settings/api';
import { useWaMessages, useWaStatus } from '../api';
import { AnnouncementDialog } from '../components/announcement.dialog';
import { MessagesTable } from '../components/MessagesTable';
import {
  minutesToClockTime,
  WA_MESSAGE_TYPE_OPTIONS,
  WA_STATUS_FILTER_CHIPS,
} from '../labels';

const FILTER_KEYS = ['status', 'template_kind', 'from', 'to', 'q'] as const;

/**
 * SCR-WA-LOG (docs/09 §5, P4-T17): Branch WhatsApp status card, message log, and manual sending.
 * Announcement composer and Automation settings link arrive in Stage F11.
 */
export function WaLogPage() {
  const { slug = '' } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [announceOpen, setAnnounceOpen] = useState(false);
  const [announceGroupId, setAnnounceGroupId] = useState<number | null>(null);
  const meQuery = useMe();

  useEffect(() => {
    const param = searchParams.get('announce');
    if (param && param.startsWith('group:')) {
      const idNum = Number(param.slice('group:'.length));
      if (Number.isInteger(idNum) && idNum > 0) {
        setAnnounceGroupId(idNum);
        setAnnounceOpen(true);
      }
    }
  }, [searchParams]);
  const settingsQuery = useSettings(slug);

  const isOwner = meQuery.data?.user.role === 'super_admin';
  const branchName = settingsQuery.data?.profile.name ?? slug;

  const filters = useMemo<Omit<EpWa06Query, 'cursor'>>(() => {
    const q: Omit<EpWa06Query, 'cursor'> = {};
    const status = searchParams.get('status');
    if (status) q.status = status as OutboxStatus;
    const kind = searchParams.get('template_kind');
    if (kind) q.template_kind = kind;
    const from = searchParams.get('from');
    if (from) q.from = from;
    const to = searchParams.get('to');
    if (to) q.to = to;
    const search = searchParams.get('q');
    if (search) q.q = search;
    return q;
  }, [searchParams]);

  const statusQuery = useWaStatus(slug, 30_000);
  const messagesQuery = useWaMessages(slug, filters);

  const rows = useMemo(() => {
    const pages = messagesQuery.data?.pages ?? [];
    return pages.flatMap((p) => p.items);
  }, [messagesQuery.data]);

  const activeNonSearchCount = useMemo(() => {
    let count = 0;
    for (const key of FILTER_KEYS) {
      if (key === 'q') continue;
      if (searchParams.get(key)) count += 1;
    }
    return count;
  }, [searchParams]);

  const hasAnyFilter = activeNonSearchCount > 0 || Boolean(filters.q);

  function updateFilter(key: (typeof FILTER_KEYS)[number], value: string) {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true },
    );
  }

  function clearAllFilters() {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        for (const key of FILTER_KEYS) next.delete(key);
        return next;
      },
      { replace: true },
    );
  }

  const sender = statusQuery.data?.sender ?? null;
  const senderBadge = sender
    ? (SENDER_STATUS_BADGE[sender.status as keyof typeof SENDER_STATUS_BADGE] ??
      SENDER_STATUS_BADGE.unlinked)
    : null;

  const filterControls = (
    <div className="grid grid-cols-1 gap-3 md:flex md:flex-wrap md:items-end">
      <Select
        label="Type"
        value={filters.template_kind ?? ''}
        onChange={(v) => updateFilter('template_kind', v)}
        options={WA_MESSAGE_TYPE_OPTIONS}
        wrapperClassName="md:w-[190px]"
      />
      <DateField
        label="From"
        value={filters.from ?? ''}
        onChange={(v) => updateFilter('from', v)}
        wrapperClassName="md:w-[150px]"
      />
      <DateField
        label="To"
        value={filters.to ?? ''}
        onChange={(v) => updateFilter('to', v)}
        wrapperClassName="md:w-[150px]"
      />
    </div>
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-[28px] font-bold uppercase leading-[1.1] tracking-[0.02em] text-text md:text-[32px]">
          WhatsApp messages
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="whatsapp"
            icon={<MessageSquare className="h-4 w-4" />}
            onClick={() => {
              setAnnounceGroupId(null);
              setAnnounceOpen(true);
            }}
          >
            New announcement
          </Button>
          <Button
            variant="secondary"
            icon={<FileText className="h-4 w-4" />}
            onClick={() => navigate(`/b/${slug}/whatsapp/templates`)}
          >
            Templates
          </Button>
          {isOwner && (
            <Button
              variant="ghost"
              icon={<Settings2 className="h-4 w-4" />}
              onClick={() => navigate(`/b/${slug}/whatsapp/settings`)}
            >
              Automation settings
            </Button>
          )}
        </div>
      </div>

      {statusQuery.isLoading ? (
        <Skeleton shape="stat" />
      ) : statusQuery.isError ? (
        <EmptyState
          icon={<MessageSquare className="h-6 w-6" />}
          message="Could not load WhatsApp status."
          primaryAction={{ label: 'Try again', onClick: () => void statusQuery.refetch() }}
        />
      ) : sender === null ? (
        <Card>
          <CardBody>
            <EmptyState
              icon={<MessageSquare className="h-6 w-6" />}
              message={
                isOwner
                  ? 'No WhatsApp number is linked to this branch. Messages are not being sent.'
                  : 'No WhatsApp number is linked to this branch. Messages are not being sent. Ask the owner to link a number.'
              }
              primaryAction={
                isOwner
                  ? {
                      label: 'Link a number',
                      onClick: () => navigate('/admin/whatsapp'),
                    }
                  : undefined
              }
            />
          </CardBody>
        </Card>
      ) : (
        <Card>
          <CardBody className="grid grid-cols-1 gap-5 md:grid-cols-12 md:items-center">
            <div className="space-y-3 md:col-span-5">
              <div>
                <p className="text-[16px] font-bold text-text">{sender.label}</p>
                <p className="tabular text-[13px] text-text-secondary">
                  {sender.phone ? formatPhoneDisplay(sender.phone) : 'No phone linked yet'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {senderBadge && (
                  <Badge tone={senderBadge.tone} dot>
                    {senderBadge.label}
                  </Badge>
                )}
                {sender.paused && (
                  <Badge tone={SENDER_STATUS_BADGE.paused.tone}>
                    {formatPausedReason(sender.paused_reason)}
                  </Badge>
                )}
                <Badge tone={statusQuery.data?.gateway_online ? 'whatsapp' : 'danger'} dot>
                  {statusQuery.data?.gateway_online
                    ? 'WhatsApp server online'
                    : 'WhatsApp server offline'}
                </Badge>
              </div>
              <p className="tabular text-[12px] text-text-muted">
                Sends between {minutesToClockTime(sender.send_from_min)} and{' '}
                {minutesToClockTime(sender.send_to_min)}
              </p>
              <div className="grid grid-cols-3 gap-2 pt-1 text-center">
                <div className="rounded-sm bg-subtle p-2">
                  <p className="tabular font-display text-[22px] font-bold text-text">
                    {statusQuery.data?.queue.pending ?? 0}
                  </p>
                  <p className="text-[11px] font-semibold text-text-muted">Waiting</p>
                </div>
                <div className="rounded-sm bg-subtle p-2">
                  <p className="tabular font-display text-[22px] font-bold text-danger-text">
                    {statusQuery.data?.queue.failed_24h ?? 0}
                  </p>
                  <p className="text-[11px] font-semibold text-text-muted">Failed in 24 h</p>
                </div>
                <div className="rounded-sm bg-subtle p-2">
                  <p className="tabular font-display text-[22px] font-bold text-warning-text">
                    {statusQuery.data?.queue.expired_24h ?? 0}
                  </p>
                  <p className="text-[11px] font-semibold text-text-muted">Expired in 24 h</p>
                </div>
              </div>
            </div>

            <div className="flex flex-col items-center gap-4 rounded-md bg-black p-4 text-white md:col-span-3">
              <Gauge
                size="sm"
                variant="usage"
                value={sender.sent_today}
                min={0}
                max={sender.per_day}
                label={`Today ${sender.sent_today} of ${sender.per_day}`}
                valueFormatter={(n) => `${Math.round(n)}`}
              />
            </div>

            <div className="space-y-3 md:col-span-4">
              <ProgressBar
                label={`This hour ${sender.sent_this_hour} of ${sender.per_hour}`}
                value={sender.sent_this_hour}
                max={sender.per_hour}
                variant="usage"
              />
              <ProgressBar
                label={`Today ${sender.sent_today} of ${sender.per_day}`}
                value={sender.sent_today}
                max={sender.per_day}
                variant="usage"
              />
            </div>
          </CardBody>
        </Card>
      )}

      <div className="flex gap-1.5 overflow-x-auto py-1.5 md:py-1">
        {WA_STATUS_FILTER_CHIPS.map((chip) => {
          const active = (filters.status ?? '') === chip.value;
          return (
            <Badge
              key={chip.value || 'all'}
              variant="chip"
              active={active}
              onClick={() => updateFilter('status', chip.value)}
            >
              {chip.label}
            </Badge>
          );
        })}
      </div>

      <FilterBar
        searchValue={filters.q ?? ''}
        onSearchChange={(next) => updateFilter('q', next.trim())}
        searchPlaceholder="Search student, number or text…"
        activeCount={activeNonSearchCount}
        onClearAll={hasAnyFilter ? clearAllFilters : undefined}
        filters={filterControls}
      />

      {messagesQuery.isLoading ? (
        <Skeleton shape="table" />
      ) : messagesQuery.isError ? (
        <EmptyState
          icon={<MessageSquare className="h-6 w-6" />}
          message="Could not load messages."
          primaryAction={{ label: 'Try again', onClick: () => void messagesQuery.refetch() }}
        />
      ) : rows.length === 0 ? (
        hasAnyFilter ? (
          <EmptyState
            icon={<MessageSquare className="h-6 w-6" />}
            message="No messages match these filters."
            primaryAction={{ label: 'Clear filters', onClick: clearAllFilters }}
          />
        ) : (
          <EmptyState icon={<MessageSquare className="h-6 w-6" />} message="No messages yet." />
        )
      ) : (
        <>
          <MessagesTable
            slug={slug}
            branchName={branchName}
            rows={rows}
            onChanged={() => void statusQuery.refetch()}
          />
          <LoadMore
            count={rows.length}
            hasMore={Boolean(messagesQuery.hasNextPage)}
            loading={messagesQuery.isFetchingNextPage}
            onLoadMore={() => void messagesQuery.fetchNextPage()}
          />
        </>
      )}

      <AnnouncementDialog
        slug={slug}
        open={announceOpen}
        initialGroupId={announceGroupId}
        onOpenChange={(open) => {
          setAnnounceOpen(open);
          if (!open && searchParams.get('announce')) {
            setSearchParams(
              (prev) => {
                const next = new URLSearchParams(prev);
                next.delete('announce');
                return next;
              },
              { replace: true },
            );
          }
        }}
      />
    </div>
  );
}
