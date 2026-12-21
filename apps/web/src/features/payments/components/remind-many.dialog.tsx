import type { DuesRemindScope, Queued } from '@pulikkal/shared';
import { ChevronDown, ChevronUp, MessageSquare } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Dialog } from '../../../components/ui/Dialog';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { Select } from '../../../components/ui/Select';
import { Skeleton } from '../../../components/ui/Skeleton';
import { toast } from '../../../components/ui/Toast';
import { useIsOffline } from '../../../lib/app-status';
import { type IdempotencyKeys, sendWithKey } from '../../../lib/idempotency';
import { useGroups } from '../../groups/api';
import { formatEstimateLine, formatSkipReason } from '../../whatsapp/labels';
import { useRemindMany } from '../api';

export interface RemindManyDialogProps {
  slug: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** When provided and fixedScopeToStudents is true, skips step 1 and runs the dry run immediately. */
  studentIds?: number[];
  fixedScopeToStudents?: boolean;
  onDone?: () => void;
}

/**
 * Two-step bulk balance reminder dialog (docs/09 SCR-DUES & SCR-STUDENTS, EP-PAY-08):
 * step 1 who (when not fixed); step 2 dry-run result with count, skipped list and API time line.
 */
export function RemindManyDialog({
  slug,
  open,
  onOpenChange,
  studentIds = [],
  fixedScopeToStudents = false,
  onDone,
}: RemindManyDialogProps) {
  const isOffline = useIsOffline();
  const groupsQuery = useGroups(slug, false);
  const remindMutation = useRemindMany(slug);
  const idemKeys = useRef<IdempotencyKeys>(new Map());
  const autoCheckedRef = useRef(false);

  const [step, setStep] = useState<'who' | 'result'>('who');
  const [scope, setScope] = useState<DuesRemindScope>('all');
  const [groupId, setGroupId] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [dryRunResult, setDryRunResult] = useState<Queued | null>(null);
  const [showSkipped, setShowSkipped] = useState(false);

  function buildBody(dryRun: boolean) {
    const activeScope: DuesRemindScope = fixedScopeToStudents ? 'students' : scope;
    return {
      scope: activeScope,
      ...(activeScope === 'group' && groupId ? { group_id: Number(groupId) } : {}),
      ...(activeScope === 'students' ? { student_ids: studentIds } : {}),
      dry_run: dryRun,
    };
  }

  async function runCheck() {
    const activeScope: DuesRemindScope = fixedScopeToStudents ? 'students' : scope;
    if (activeScope === 'group' && !groupId) {
      setValidationError('Choose a group.');
      return;
    }
    if (activeScope === 'students' && studentIds.length === 0) {
      setValidationError('Tick at least one student.');
      return;
    }
    setValidationError(null);
    try {
      const body = buildBody(true);
      const res = await sendWithKey(idemKeys.current, 'check', body, (key) =>
        remindMutation.mutateAsync({
          body,
          idempotencyKey: key,
        }),
      );
      setDryRunResult(res);
      setStep('result');
    } catch {
      toast.error('Could not check reminders. Try again.');
    }
  }

  useEffect(() => {
    if (!open) {
      autoCheckedRef.current = false;
      setStep('who');
      setScope(studentIds.length > 0 ? 'students' : 'all');
      setGroupId('');
      setValidationError(null);
      setDryRunResult(null);
      setShowSkipped(false);
      return;
    }
    if (fixedScopeToStudents && studentIds.length > 0 && !autoCheckedRef.current) {
      autoCheckedRef.current = true;
      setStep('result');
      void runCheck();
    } else if (!fixedScopeToStudents) {
      setScope(studentIds.length > 0 ? 'students' : 'all');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, fixedScopeToStudents]);

  async function handleSend() {
    if (!dryRunResult) return;
    try {
      const body = buildBody(false);
      const res = await sendWithKey(idemKeys.current, 'send', body, (key) =>
        remindMutation.mutateAsync({
          body,
          idempotencyKey: key,
        }),
      );
      toast.success(`${res.queued} reminders queued.`);
      onDone?.();
      onOpenChange(false);
    } catch {
      toast.error('Could not queue reminders. Try again.');
    }
  }

  const groups = groupsQuery.data?.items ?? [];
  const count = dryRunResult?.estimate.count ?? 0;

  const scopeOptions: Array<{ value: DuesRemindScope; label: string }> = [
    { value: 'all', label: 'Everyone with a balance' },
    { value: 'group', label: 'One group' },
    ...(studentIds.length > 0
      ? [
          {
            value: 'students' as DuesRemindScope,
            label: `The ${studentIds.length} ticked students`,
          },
        ]
      : []),
  ];

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      size="sm"
      title="Send balance reminders"
      footer={
        step === 'who' ? (
          <>
            <Button
              variant="ghost"
              disabled={remindMutation.isPending}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              variant="secondary"
              loading={remindMutation.isPending}
              disabled={isOffline}
              onClick={() => void runCheck()}
            >
              Check
            </Button>
          </>
        ) : (
          <>
            {fixedScopeToStudents ? (
              <Button
                variant="ghost"
                disabled={remindMutation.isPending}
                onClick={() => onOpenChange(false)}
              >
                Cancel
              </Button>
            ) : (
              <Button
                variant="ghost"
                disabled={remindMutation.isPending}
                onClick={() => setStep('who')}
              >
                Back
              </Button>
            )}
            <Button
              variant="whatsapp"
              icon={<MessageSquare className="h-4 w-4" />}
              loading={remindMutation.isPending && Boolean(dryRunResult)}
              disabled={isOffline || !dryRunResult || count === 0}
              onClick={() => void handleSend()}
            >
              {`Send ${count} reminders`}
            </Button>
          </>
        )
      }
    >
      {step === 'who' ? (
        <div className="space-y-4">
          {validationError && (
            <div
              role="alert"
              className="rounded-sm border border-red-border bg-red-soft px-3 py-2 text-[13px] font-medium text-danger-text"
            >
              {validationError}
            </div>
          )}
          <SegmentedControl
            aria-label="Who to remind"
            fullWidth
            value={scope}
            onChange={(v) => {
              setScope(v as DuesRemindScope);
              if (validationError) setValidationError(null);
            }}
            options={scopeOptions}
          />
          {scope === 'group' && (
            <Select
              label="Group"
              value={groupId}
              onChange={(v) => {
                setGroupId(v);
                if (validationError) setValidationError(null);
              }}
              options={[
                { value: '', label: 'Choose a group' },
                ...groups.map((g) => ({ value: String(g.id), label: g.name })),
              ]}
            />
          )}
        </div>
      ) : !dryRunResult ? (
        <Skeleton shape="text" />
      ) : (
        <div className="space-y-4">
          <p className="text-[15px] font-semibold text-text">
            {count} {count === 1 ? 'reminder' : 'reminders'} will be sent.
          </p>
          <p className="text-[13px] text-text-secondary">
            {formatEstimateLine(dryRunResult.estimate)}
          </p>
          {dryRunResult.skipped.length > 0 && (
            <div className="rounded-md border border-border bg-subtle p-3">
              <button
                type="button"
                onClick={() => setShowSkipped((prev) => !prev)}
                className="flex min-h-[44px] w-full cursor-pointer items-center justify-between text-left text-[13px] font-semibold text-text md:min-h-0"
              >
                <span>{dryRunResult.skipped.length} skipped</span>
                {showSkipped ? (
                  <ChevronUp className="h-4 w-4 text-text-muted" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-text-muted" />
                )}
              </button>
              {showSkipped && (
                <ul className="mt-2 space-y-1.5 border-t border-border pt-2 text-[13px]">
                  {dryRunResult.skipped.map((item) => (
                    <li key={item.student.id} className="flex items-center justify-between gap-2">
                      <span className="min-w-0 truncate text-text">
                        {item.student.name} ({item.student.code})
                      </span>
                      <span className="shrink-0 text-text-muted">
                        {formatSkipReason(item.reason)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}
    </Dialog>
  );
}
