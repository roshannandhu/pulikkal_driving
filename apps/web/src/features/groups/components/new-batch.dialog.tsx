import {
  addDays,
  ApiError,
  inviteLinkSchema,
  todayIST,
  type EpGrp02Request,
  type Group,
} from '@pulikkal/shared';
import { useEffect, useRef, useState } from 'react';
import { type IdempotencyKeys, sendWithKey } from '../../../lib/idempotency';
import { Button } from '../../../components/ui/Button';
import { cn } from '../../../components/ui/cn';
import { DateField } from '../../../components/ui/DateField';
import { Dialog } from '../../../components/ui/Dialog';
import { Input } from '../../../components/ui/Input';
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

type Source = 'create' | 'link';
const LINK_TEXT = 'Paste a WhatsApp group link. It starts with https://chat.whatsapp.com/';

interface SourceChoiceProps {
  title: string;
  source: Source;
  link: string;
  error: string | undefined;
  onSource: (next: Source) => void;
  onLink: (next: string) => void;
}

/**
 * The source of one group (docs/09 SCR-GROUPS, D-100): the software creates it on WhatsApp, or staff
 * use an existing group and paste its invite link. Two native radio rows keep it readable at 360 px.
 */
function SourceChoice({ title, source, link, error, onSource, onLink }: SourceChoiceProps) {
  const name = `source-${title}`;
  const options: { value: Source; label: string }[] = [
    { value: 'create', label: 'Create on WhatsApp' },
    { value: 'link', label: 'Use an existing group' },
  ];
  return (
    <fieldset className="space-y-2">
      <legend className="text-[13px] font-semibold text-text">{title}</legend>
      <div className="grid grid-cols-1 gap-2">
        {options.map((option) => (
          <label
            key={option.value}
            className={cn(
              'flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-sm border border-border bg-surface px-3 py-2 text-[14px] font-medium text-text transition-colors',
              'has-[:checked]:border-black has-[:checked]:bg-subtle has-[:checked]:ring-2 has-[:checked]:ring-black',
              'has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-black',
            )}
          >
            <input
              type="radio"
              name={name}
              className="h-4 w-4 shrink-0 accent-black"
              aria-label={`${title}: ${option.label}`}
              checked={source === option.value}
              onChange={() => onSource(option.value)}
            />
            <span>{option.label}</span>
          </label>
        ))}
      </div>
      {source === 'link' && (
        <Input
          label="Invite link"
          placeholder="https://chat.whatsapp.com/..."
          value={link}
          onChange={(e) => onLink(e.target.value)}
          error={error}
        />
      )}
    </fieldset>
  );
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
  const [boysSource, setBoysSource] = useState<Source>('create');
  const [girlsSource, setGirlsSource] = useState<Source>('create');
  const [boysLink, setBoysLink] = useState('');
  const [girlsLink, setGirlsLink] = useState('');
  const [boysLinkError, setBoysLinkError] = useState<string | undefined>(undefined);
  const [girlsLinkError, setGirlsLinkError] = useState<string | undefined>(undefined);
  const [createdResult, setCreatedResult] = useState<{
    groups: Group[];
    placed: number;
  } | null>(null);

  useEffect(() => {
    if (open) {
      setStartDate(todayIST());
      setEndDate(addDays(todayIST(), 29));
      setError(null);
      setBoysSource('create');
      setGirlsSource('create');
      setBoysLink('');
      setGirlsLink('');
      setBoysLinkError(undefined);
      setGirlsLinkError(undefined);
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
    // D-100: a group that uses an existing WhatsApp group needs its invite link.
    const boysOk = boysSource === 'create' || inviteLinkSchema.safeParse(boysLink).success;
    const girlsOk = girlsSource === 'create' || inviteLinkSchema.safeParse(girlsLink).success;
    setBoysLinkError(boysOk ? undefined : LINK_TEXT);
    setGirlsLinkError(girlsOk ? undefined : LINK_TEXT);
    if (!boysOk || !girlsOk) return;
    try {
      const body: EpGrp02Request = {
        start_date: startDate,
        end_date: endDate,
        ...(boysSource === 'link' ? { male_invite_link: boysLink.trim() } : {}),
        ...(girlsSource === 'link' ? { female_invite_link: girlsLink.trim() } : {}),
      };
      const res = await sendWithKey(idemKeys.current, 'submit', body, (key) =>
        createMutation.mutateAsync({
          body,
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
                // The route change closes the dialog. Closing it first would run the phone dialog's
                // history.back() (Back-button support of CMP-Dialog) and cancel this navigation.
                onClick={() => onOpenGroup(boysGroup)}
              >
                Open Boys group
              </Button>
            )}
            {girlsGroup && (
              <Button
                variant="primary"
                onClick={() => onOpenGroup(girlsGroup)}
              >
                Open Girls group
              </Button>
            )}
          </>
        }
      >
        <p className="text-[14px] leading-[1.5] text-text-secondary">
          {createdResult.placed} students who already passed were placed in these groups. Each is
          sent the link of their group by itself.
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
        <SourceChoice
          title="Boys group"
          source={boysSource}
          link={boysLink}
          error={boysLinkError}
          onSource={setBoysSource}
          onLink={(v) => {
            setBoysLink(v);
            if (boysLinkError) setBoysLinkError(undefined);
          }}
        />
        <SourceChoice
          title="Girls group"
          source={girlsSource}
          link={girlsLink}
          error={girlsLinkError}
          onSource={setGirlsSource}
          onLink={(v) => {
            setGirlsLink(v);
            if (girlsLinkError) setGirlsLinkError(undefined);
          }}
        />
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
