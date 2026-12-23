import type { Sender } from '@pulikkal/shared';
import { useEffect, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { DateField } from '../../../components/ui/DateField';
import { Dialog } from '../../../components/ui/Dialog';
import { Input } from '../../../components/ui/Input';
import { toast } from '../../../components/ui/Toast';
import { useIsOffline } from '../../../lib/app-status';
import { useUpdateSender } from '../api';

function minutesToTime(minutes: number): string {
  const clamped = Math.max(0, Math.min(1439, minutes));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

export interface SenderLimitsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sender: Sender | null;
}

/**
 * Safety limits dialog for SCR-ADMIN-WA (docs/09 §5, BR-WA-30 & BR-WA-39).
 */
export function SenderLimitsDialog({ open, onOpenChange, sender }: SenderLimitsDialogProps) {
  const isOffline = useIsOffline();
  const updateMutation = useUpdateSender();

  const [perHour, setPerHour] = useState('30');
  const [perDay, setPerDay] = useState('150');
  const [addsPerDay, setAddsPerDay] = useState('20');
  const [gapMin, setGapMin] = useState('10');
  const [gapMax, setGapMax] = useState('30');
  const [sendFrom, setSendFrom] = useState('08:00');
  const [sendTo, setSendTo] = useState('21:00');
  const [autopause, setAutopause] = useState('5');
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (open && sender) {
      setPerHour(String(sender.per_hour));
      setPerDay(String(sender.per_day));
      setAddsPerDay(String(sender.adds_per_day));
      setGapMin(String(sender.gap_min_s));
      setGapMax(String(sender.gap_max_s));
      setSendFrom(minutesToTime(sender.send_from_min));
      setSendTo(minutesToTime(sender.send_to_min));
      setAutopause(String(sender.autopause_failures));
      setErrors({});
    }
  }, [open, sender]);

  const parsedHour = Number(perHour);
  const parsedDay = Number(perDay);
  const parsedGapMin = Number(gapMin);
  const parsedGapMax = Number(gapMax);
  const avgGap =
    Number.isFinite(parsedGapMin) && Number.isFinite(parsedGapMax) && parsedGapMin > 0
      ? (parsedGapMin + Math.max(parsedGapMin, parsedGapMax)) / 2
      : 20;
  const approxPerHour = Number.isFinite(parsedHour)
    ? Math.max(0, Math.min(parsedHour, Math.floor(3600 / Math.max(avgGap, 1))))
    : 0;

  async function handleSave() {
    if (!sender) return;
    const nextErrors: Record<string, string> = {};
    const h = Number(perHour);
    const d = Number(perDay);
    const adds = Number(addsPerDay);
    const gmin = Number(gapMin);
    const gmax = Number(gapMax);
    const fromMin = timeToMinutes(sendFrom);
    const toMin = timeToMinutes(sendTo);
    const failCount = Number(autopause);

    if (!Number.isInteger(h) || h < 1 || h > 200) {
      nextErrors.per_hour = 'Enter a number from 1 to 200.';
    }
    if (!Number.isInteger(d) || d < 1 || d > 1000) {
      nextErrors.per_day = 'Enter a number from 1 to 1000.';
    }
    // BR-WA-52: 0 is a valid value and switches direct adding off. An empty field is not 0.
    if (addsPerDay.trim() === '' || !Number.isInteger(adds) || adds < 0 || adds > 200) {
      nextErrors.adds_per_day = 'Enter a number from 0 to 200.';
    }
    if (!Number.isInteger(gmin) || gmin < 3) {
      nextErrors.gap_min_s = 'Enter 3 seconds or more.';
    }
    if (!Number.isInteger(gmax) || gmax < gmin) {
      nextErrors.gap_max_s = 'Must be at least the shortest gap.';
    }
    if (toMin <= fromMin) {
      nextErrors.send_to_min = 'Must be later than Send from.';
    }
    if (!Number.isInteger(failCount) || failCount < 1 || failCount > 50) {
      nextErrors.autopause_failures = 'Enter a number from 1 to 50.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    try {
      await updateMutation.mutateAsync({
        id: sender.id,
        body: {
          per_hour: h,
          per_day: d,
          adds_per_day: adds,
          gap_min_s: gmin,
          gap_max_s: gmax,
          send_from_min: fromMin,
          send_to_min: toMin,
          autopause_failures: failCount,
        },
      });
      toast.success('Limits saved.');
      onOpenChange(false);
    } catch {
      toast.error('Could not save limits. Try again.');
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      size="lg"
      title={sender ? `Safety limits · ${sender.label}` : 'Safety limits'}
      footer={
        <>
          <Button
            variant="ghost"
            disabled={updateMutation.isPending}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            variant="primary"
            loading={updateMutation.isPending}
            disabled={isOffline}
            onClick={() => void handleSave()}
          >
            Save
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-5 md:grid-cols-12">
        <div className="space-y-4 md:col-span-7">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Messages per hour"
              type="number"
              inputMode="numeric"
              min={1}
              max={200}
              value={perHour}
              onChange={(e) => setPerHour(e.target.value)}
              error={errors.per_hour}
            />
            <Input
              label="Messages per day"
              type="number"
              inputMode="numeric"
              min={1}
              max={1000}
              value={perDay}
              onChange={(e) => setPerDay(e.target.value)}
              error={errors.per_day}
            />
            <Input
              label="Direct adds a day"
              type="number"
              inputMode="numeric"
              min={0}
              max={200}
              value={addsPerDay}
              onChange={(e) => setAddsPerDay(e.target.value)}
              error={errors.adds_per_day}
              help="Students this number may add to WhatsApp groups in a day. 0 turns it off: students get the group link instead."
              wrapperClassName="sm:col-span-2"
            />
            <Input
              label="Shortest gap in seconds"
              type="number"
              inputMode="numeric"
              min={3}
              value={gapMin}
              onChange={(e) => setGapMin(e.target.value)}
              error={errors.gap_min_s}
            />
            <Input
              label="Longest gap in seconds"
              type="number"
              inputMode="numeric"
              min={3}
              value={gapMax}
              onChange={(e) => setGapMax(e.target.value)}
              error={errors.gap_max_s}
            />
            <DateField
              label="Send from"
              variant="time"
              value={sendFrom}
              onChange={(v) => setSendFrom(v || '08:00')}
            />
            <DateField
              label="Send until"
              variant="time"
              value={sendTo}
              onChange={(v) => setSendTo(v || '21:00')}
              error={errors.send_to_min}
            />
          </div>

          <Input
            label="Pause after this many failures in a row"
            type="number"
            inputMode="numeric"
            min={1}
            max={50}
            value={autopause}
            onChange={(e) => setAutopause(e.target.value)}
            error={errors.autopause_failures}
          />

          <p className="rounded-sm border border-border bg-subtle px-3 py-2 text-[13px] font-medium text-text">
            With these settings: about {approxPerHour} messages an hour, at most{' '}
            {Number.isFinite(parsedDay) ? parsedDay : 0} a day.
          </p>
        </div>

        <aside className="rounded-md border border-border bg-subtle p-4 md:col-span-5">
          <h3 className="text-[13px] font-bold uppercase tracking-[0.04em] text-text">
            Keeping your number safe
          </h3>
          <ol className="mt-3 space-y-2.5 text-[13px] leading-[1.5] text-text-secondary">
            <li>
              1. With a new number, start at 30 a day for the first week and raise slowly.
            </li>
            <li>2. Use a separate SIM that has been on WhatsApp for some time.</li>
            <li>
              3. Ask every student at the desk to save the school&apos;s number and send Hi first.
            </li>
            <li>
              4. Open WhatsApp on the phone at least once a week, or WhatsApp will log this link
              out.
            </li>
            <li>5. Keep direct adds to groups at 20 a day or fewer.</li>
          </ol>
        </aside>
      </div>
    </Dialog>
  );
}
