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
import { DateField } from '../../../components/ui/DateField';
import { Dialog } from '../../../components/ui/Dialog';
import { Input } from '../../../components/ui/Input';
import { toast } from '../../../components/ui/Toast';
import { useIsOffline } from '../../../lib/app-status';
import { useCreateBatchPeriod } from '../api';
import { previewGroupName } from '../labels';
import { SetupSteps } from './SetupSteps';

export interface NewBatchDialogProps {
  slug: string;
  branchShortName: string;
  namePattern: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onOpenGroup: (group: Group) => void;
}

const LINK_TEXT = 'Paste a WhatsApp group link. It starts with https://chat.whatsapp.com/';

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
    // D-102: a batch period has no longest length.
    // D-113: both groups are made on the phone, so both invite links are required.
    const boysOk = inviteLinkSchema.safeParse(boysLink).success;
    const girlsOk = inviteLinkSchema.safeParse(girlsLink).success;
    setBoysLinkError(boysOk ? undefined : LINK_TEXT);
    setGirlsLinkError(girlsOk ? undefined : LINK_TEXT);
    if (!boysOk || !girlsOk) return;
    try {
      const body: EpGrp02Request = {
        start_date: startDate,
        end_date: endDate,
        male_invite_link: boysLink.trim(),
        female_invite_link: girlsLink.trim(),
      };
      const res = await sendWithKey(idemKeys.current, 'submit', body, (key) =>
        createMutation.mutateAsync({
          body,
          idempotencyKey: key,
        }),
      );
      toast.success('Two groups added.');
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
          {createdResult.placed} students were placed in these groups. The
          software brings each of them into the WhatsApp group: added, or sent the link.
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
        <SetupSteps />
        <Input
          label="Boys group link"
          placeholder="https://chat.whatsapp.com/..."
          value={boysLink}
          onChange={(e) => {
            setBoysLink(e.target.value);
            if (boysLinkError) setBoysLinkError(undefined);
          }}
          error={boysLinkError}
        />
        <Input
          label="Girls group link"
          placeholder="https://chat.whatsapp.com/..."
          value={girlsLink}
          onChange={(e) => {
            setGirlsLink(e.target.value);
            if (girlsLinkError) setGirlsLinkError(undefined);
          }}
          error={girlsLinkError}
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
