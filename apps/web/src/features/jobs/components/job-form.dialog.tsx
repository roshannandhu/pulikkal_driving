import {
  ApiError,
  canMoveJobStatus,
  formatDate,
  formatINR,
  JOB_STATUS_ORDER,
  jobStatusLabel,
  nextJobStatuses,
  type EpJob04Request,
  type Job,
  type JobStatus,
  type Method,
  type PaperworkKind,
  type Transaction,
} from '@pulikkal/shared';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { MoreVertical, Plus, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Badge } from '../../../components/ui/Badge';
import { JOB_STATUS_BADGE } from '../../../components/ui/badge-tones';
import { Button } from '../../../components/ui/Button';
import { Dialog } from '../../../components/ui/Dialog';
import { EmptyState } from '../../../components/ui/EmptyState';
import { MoneyField } from '../../../components/ui/MoneyField';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { Skeleton } from '../../../components/ui/Skeleton';
import { Stepper } from '../../../components/ui/Stepper';
import { toast } from '../../../components/ui/Toast';
import { useIsPhone } from '../../../components/ui/use-is-phone';
import { useIsOffline } from '../../../lib/app-status';
import { type IdempotencyKeys, sendWithKey } from '../../../lib/idempotency';
import { METHOD_LABELS } from '../../money/labels';
import { useCreateJob, useJob, useUpdateJob, useVoidJobPayment } from '../api';
import {
  AMOUNT_TEXT,
  amountExceedsBalanceText,
  feeBelowPaidText,
  MARK_AS_LABEL,
  METHOD_OPTIONS,
  NOT_FOUND_TEXT,
} from '../labels';
import { emptyJobValues, JobFields, jobToValues, validateJob, type JobValues } from './job-fields';
import { ReasonDialog } from './reason.dialog';
import { TakePaymentDialog } from './take-payment.dialog';

const ALERT_CLASS =
  'rounded-sm border border-red-border bg-red-soft px-3 py-2 text-[13px] font-medium text-danger-text';
const SECTION_TITLE_CLASS = 'text-[13px] font-semibold text-text';

const errorCode = (err: unknown) => (err instanceof ApiError ? err.code : null);

export interface JobFormDialogProps {
  slug: string;
  /** `?new=1`: the "Add job" form. */
  isNew: boolean;
  /** `?job=<id>`: an existing job. */
  jobId: number | null;
  /** The "Take payment" dialog of the job is open. */
  payOpen: boolean;
  kinds: PaperworkKind[];
  idemKeys: IdempotencyKeys;
  onClose: () => void;
  onPayOpenChange: (open: boolean) => void;
}

/** SCR-JOB-FORM (docs/09): add a paperwork job, or see and change an existing one (BR-JOB-02 to 07). */
export function JobFormDialog(props: JobFormDialogProps) {
  const { slug, isNew, jobId, kinds, idemKeys, onClose } = props;
  return (
    <>
      <NewJobDialog slug={slug} open={isNew} kinds={kinds} idemKeys={idemKeys} onClose={onClose} />
      {!isNew && jobId !== null && <ExistingJobDialog {...props} jobId={jobId} />}
    </>
  );
}

function NewJobDialog({
  slug,
  open,
  kinds,
  idemKeys,
  onClose,
}: Pick<JobFormDialogProps, 'slug' | 'kinds' | 'idemKeys' | 'onClose'> & { open: boolean }) {
  const isOffline = useIsOffline();
  const createMutation = useCreateJob(slug);
  const [values, setValues] = useState<JobValues>(emptyJobValues);
  const [payAmount, setPayAmount] = useState<number | null>(null);
  const [method, setMethod] = useState<Method>('cash');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setValues(emptyJobValues());
    setPayAmount(null);
    setMethod('cash');
    setErrors({});
    setFormError(null);
  }, [open]);

  const activeKinds = kinds.filter((k) => k.active);
  const fee = values.agreed_fee_paise;

  function change(patch: Partial<JobValues>) {
    // The agreed fee is filled with the kind's fee when a kind is chosen; it can be changed.
    const kind = patch.kind ? activeKinds.find((k) => k.code === patch.kind) : undefined;
    setValues((prev) => ({ ...prev, ...patch, ...(kind ? { agreed_fee_paise: kind.fee_paise } : {}) }));
  }

  async function save() {
    const next = validateJob(values);
    if (payAmount !== null) {
      if (payAmount <= 0) next.payment = AMOUNT_TEXT;
      // The mock does not check the balance (docs/17 section 2.3): the form does.
      else if (fee !== null && payAmount > fee) next.payment = amountExceedsBalanceText(fee);
    }
    setErrors(next);
    setFormError(null);
    if (Object.keys(next).length > 0 || fee === null) return;

    const body = {
      customer_name: values.customer_name.trim(),
      phone: values.phone,
      ...(values.vehicle_no ? { vehicle_no: values.vehicle_no } : {}),
      kind: values.kind,
      agreed_fee_paise: fee,
      received_on: values.received_on,
      ...(values.note.trim() ? { note: values.note.trim() } : {}),
      ...(payAmount !== null ? { payment: { amount_paise: payAmount, method } } : {}),
    };
    try {
      await sendWithKey(idemKeys, 'job-new', body, (key) =>
        createMutation.mutateAsync({ body, idempotencyKey: key }),
      );
      toast.success(
        payAmount !== null ? `Job saved. ${formatINR(payAmount)} received.` : 'Job saved.',
      );
      onClose();
    } catch (err) {
      setFormError(
        errorCode(err) === 'AMOUNT_EXCEEDS_BALANCE'
          ? amountExceedsBalanceText(fee)
          : 'Could not save the job. Try again.',
      );
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      size="md"
      title="Add job"
      footer={
        <>
          <Button variant="ghost" disabled={createMutation.isPending} onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            loading={createMutation.isPending}
            disabled={isOffline}
            onClick={() => void save()}
          >
            Save job
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {formError && (
          <div role="alert" className={ALERT_CLASS}>
            {formError}
          </div>
        )}
        <JobFields values={values} errors={errors} kinds={activeKinds} onChange={change} />
        <fieldset className="space-y-3 rounded-sm border border-border bg-muted/40 p-3">
          <legend className={`px-1 ${SECTION_TITLE_CLASS}`}>Payment now (optional)</legend>
          <MoneyField
            label="Amount"
            value={payAmount}
            onChange={setPayAmount}
            error={errors.payment}
          />
          <SegmentedControl
            aria-label="Payment method"
            options={METHOD_OPTIONS}
            value={method}
            onChange={(v) => setMethod(v as Method)}
            fullWidth
          />
          {payAmount !== null && fee !== null && payAmount <= fee && (
            <p className="text-[13px] text-text-secondary">
              {`Balance after this: ${formatINR(fee - payAmount)}`}
            </p>
          )}
        </fieldset>
      </div>
    </Dialog>
  );
}

function ExistingJobDialog({
  slug,
  jobId,
  payOpen,
  kinds,
  idemKeys,
  onClose,
  onPayOpenChange,
}: JobFormDialogProps & { jobId: number }) {
  const jobQuery = useJob(slug, jobId);
  const notFound = errorCode(jobQuery.error) === 'NOT_FOUND';

  useEffect(() => {
    if (!notFound) return;
    toast.error(NOT_FOUND_TEXT);
    onClose();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the answer says the job is gone
  }, [notFound]);

  const data = jobQuery.data;
  return (
    <Dialog
      open={!notFound}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      size="md"
      title={data?.job.customer_name ?? 'Paperwork job'}
    >
      {data ? (
        <JobBody
          slug={slug}
          job={data.job}
          payments={data.payments}
          payOpen={payOpen}
          kinds={kinds}
          idemKeys={idemKeys}
          onClose={onClose}
          onPayOpenChange={onPayOpenChange}
        />
      ) : jobQuery.isError ? (
        <EmptyState
          icon={<XCircle className="h-6 w-6" />}
          message="Could not load the jobs."
          primaryAction={{ label: 'Try again', onClick: () => void jobQuery.refetch() }}
        />
      ) : (
        <Skeleton shape="table" />
      )}
    </Dialog>
  );
}

interface JobBodyProps
  extends Pick<
    JobFormDialogProps,
    'slug' | 'payOpen' | 'kinds' | 'idemKeys' | 'onClose' | 'onPayOpenChange'
  > {
  job: Job;
  payments: Transaction[];
}

function JobBody({
  slug,
  job,
  payments,
  payOpen,
  kinds,
  idemKeys,
  onClose,
  onPayOpenChange,
}: JobBodyProps) {
  const isOffline = useIsOffline();
  const isPhone = useIsPhone();
  const updateMutation = useUpdateJob(slug);
  const voidMutation = useVoidJobPayment(slug);

  const serverValues = JSON.stringify(jobToValues(job));
  const [values, setValues] = useState<JobValues>(() => jobToValues(job));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [cancelJobOpen, setCancelJobOpen] = useState(false);
  const [cancelPayment, setCancelPayment] = useState<Transaction | null>(null);

  // The fields follow the saved job; typing that is not saved yet survives a status change.
  useEffect(() => {
    setValues(JSON.parse(serverValues) as JobValues);
    setErrors({});
  }, [serverValues]);

  const cancelled = job.status === 'cancelled';
  const changed = JSON.stringify(values) !== serverValues;
  // The allowed moves come from the shared rule (BR-JOB-05); nothing else is offered.
  const forward = nextJobStatuses(job.status).filter(
    (s): s is keyof typeof MARK_AS_LABEL => s !== 'cancelled',
  );
  const busy = updateMutation.isPending;

  /** `NOT_FOUND` closes the dialog; any other refusal gives its text from `texts`, or `fallback`. */
  function refusal(err: unknown, texts: Record<string, string>, fallback: string): string | null {
    const code = errorCode(err);
    if (code === 'NOT_FOUND') {
      toast.error(NOT_FOUND_TEXT);
      onClose();
      return null;
    }
    return (code && texts[code]) || fallback;
  }

  async function saveChanges() {
    const next = validateJob(values);
    const fee = values.agreed_fee_paise;
    // The mock does not check the fee against what is paid (docs/17 section 2.3): the form does.
    if (fee !== null && fee < job.paid_paise) next.agreed_fee_paise = feeBelowPaidText(job.paid_paise);
    setErrors(next);
    setFormError(null);
    if (Object.keys(next).length > 0 || fee === null) return;

    const body: EpJob04Request = {};
    const name = values.customer_name.trim();
    const note = values.note.trim();
    if (name !== job.customer_name) body.customer_name = name;
    if (values.phone !== job.phone) body.phone = values.phone;
    if (values.vehicle_no !== (job.vehicle_no ?? '')) body.vehicle_no = values.vehicle_no || null;
    if (values.kind !== job.kind) body.kind = values.kind;
    if (fee !== job.agreed_fee_paise) body.agreed_fee_paise = fee;
    if (values.received_on !== job.received_on) body.received_on = values.received_on;
    if (note !== (job.note ?? '')) body.note = note || null;
    try {
      await updateMutation.mutateAsync({ id: job.id, body });
      toast.success('Saved.');
    } catch (err) {
      setFormError(
        refusal(
          err,
          {
            FEE_BELOW_PAID: feeBelowPaidText(job.paid_paise),
            WRONG_STATUS: 'A cancelled job cannot be changed.',
          },
          'Could not save the job. Try again.',
        ),
      );
    }
  }

  async function markAs(status: JobStatus) {
    setFormError(null);
    try {
      await updateMutation.mutateAsync({ id: job.id, body: { status } });
      toast.success(`Marked as ${jobStatusLabel(status)}.`);
    } catch (err) {
      setFormError(
        refusal(
          err,
          { WRONG_STATUS: 'This job has moved on. Reload and try again.' },
          'Could not save the job. Try again.',
        ),
      );
    }
  }

  async function cancelJob(reason: string): Promise<string | null> {
    try {
      await updateMutation.mutateAsync({
        id: job.id,
        body: { status: 'cancelled', cancel_reason: reason },
      });
      toast.success('Job cancelled.');
      setCancelJobOpen(false);
      return null;
    } catch (err) {
      return refusal(
        err,
        { WRONG_STATUS: 'A delivered job cannot be cancelled.' },
        'Could not cancel the job. Try again.',
      );
    }
  }

  async function cancelThePayment(reason: string): Promise<string | null> {
    if (!cancelPayment) return null;
    try {
      await voidMutation.mutateAsync({ id: job.id, txnId: cancelPayment.id, reason });
      toast.success('Payment cancelled.');
      setCancelPayment(null);
      return null;
    } catch (err) {
      return refusal(
        err,
        { ALREADY_VOIDED: 'This payment is already cancelled.' },
        'Could not cancel the payment. Try again.',
      );
    }
  }

  const badge = JOB_STATUS_BADGE[job.status];
  const figures: [string, number][] = [
    ['Agreed', job.agreed_fee_paise],
    ['Paid', job.paid_paise],
    ['Balance', job.balance_paise],
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Badge tone={badge.tone}>{badge.label}</Badge>
        <dl className="flex gap-5">
          {figures.map(([label, paise]) => (
            <div key={label} className="text-right">
              <dt className="text-[12px] text-text-muted">{label}</dt>
              <dd className="tabular text-[16px] font-bold text-text">{formatINR(paise)}</dd>
            </div>
          ))}
        </dl>
      </div>

      {cancelled && job.cancel_reason && (
        <p className="text-[13px] text-danger-text">{`Cancelled: ${job.cancel_reason}`}</p>
      )}
      {formError && (
        <div role="alert" className={ALERT_CLASS}>
          {formError}
        </div>
      )}

      <JobFields
        values={values}
        errors={errors}
        kinds={kinds.filter((k) => k.active || k.code === job.kind)}
        disabled={cancelled}
        onChange={(patch) => setValues((prev) => ({ ...prev, ...patch }))}
      />
      {changed && !cancelled && (
        <div className="flex justify-end">
          <Button
            variant="primary"
            loading={busy}
            disabled={isOffline}
            onClick={() => void saveChanges()}
          >
            Save changes
          </Button>
        </div>
      )}

      {!cancelled && (
        <section aria-label="Status" className="space-y-3">
          <h3 className={SECTION_TITLE_CLASS}>Status</h3>
          <Stepper
            // A row on a wide dialog, a vertical list on a phone.
            variant={isPhone ? 'status' : 'steps'}
            steps={JOB_STATUS_ORDER.map((s) => ({ id: s, label: jobStatusLabel(s) }))}
            currentIndex={JOB_STATUS_ORDER.findIndex((s) => s === job.status)}
          />
          <div className="flex flex-wrap items-center gap-2">
            {forward[0] && (
              <Button
                variant="secondary"
                loading={busy}
                disabled={isOffline}
                onClick={() => void markAs(forward[0]!)}
              >
                {MARK_AS_LABEL[forward[0]]}
              </Button>
            )}
            {forward.length > 1 && (
              <DropdownMenu.Root>
                <DropdownMenu.Trigger asChild>
                  <Button
                    variant="ghost"
                    disabled={busy || isOffline}
                    icon={<MoreVertical className="h-4 w-4" />}
                  >
                    Later steps
                  </Button>
                </DropdownMenu.Trigger>
                <DropdownMenu.Portal>
                  <DropdownMenu.Content
                    align="start"
                    sideOffset={4}
                    className="z-(--z-dropdown) min-w-[200px] rounded-sm border border-border bg-surface p-1 shadow-sm"
                  >
                    {forward.slice(1).map((s) => (
                      <DropdownMenu.Item
                        key={s}
                        onSelect={() => void markAs(s)}
                        className="flex min-h-[44px] cursor-pointer items-center rounded-[6px] px-2.5 py-1.5 text-[13px] font-medium text-text outline-none data-[highlighted]:bg-muted md:min-h-[36px]"
                      >
                        {MARK_AS_LABEL[s]}
                      </DropdownMenu.Item>
                    ))}
                  </DropdownMenu.Content>
                </DropdownMenu.Portal>
              </DropdownMenu.Root>
            )}
            {canMoveJobStatus(job.status, 'cancelled') && (
              <Button
                variant="danger-outline"
                disabled={busy || isOffline}
                className="ml-auto"
                onClick={() => setCancelJobOpen(true)}
              >
                Cancel job
              </Button>
            )}
          </div>
        </section>
      )}

      <section aria-label="Payments" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className={SECTION_TITLE_CLASS}>Payments</h3>
          {!cancelled && job.balance_paise > 0 && (
            <Button
              variant="primary"
              size="sm"
              icon={<Plus className="h-3.5 w-3.5" />}
              onClick={() => onPayOpenChange(true)}
            >
              Take payment
            </Button>
          )}
        </div>
        {payments.length === 0 ? (
          <p className="text-[13px] text-text-muted">No payments yet.</p>
        ) : (
          <ul className="divide-y divide-border rounded-sm border border-border">
            {payments.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                <div className="min-w-0">
                  <p className="text-[13px] text-text">
                    {`${formatDate(p.txn_date)} · ${METHOD_LABELS[p.method]} · ${p.created_by_name}`}
                  </p>
                  {p.voided_at && (
                    <p className="text-[12px] text-danger-text">{`Cancelled: ${p.void_reason ?? ''}`}</p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={
                      p.voided_at
                        ? 'tabular font-semibold text-text-muted line-through'
                        : 'tabular font-semibold text-text'
                    }
                  >
                    {formatINR(p.amount_paise)}
                  </span>
                  {!p.voided_at && (
                    <Button variant="danger-outline" size="sm" onClick={() => setCancelPayment(p)}>
                      Cancel payment
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <TakePaymentDialog
        slug={slug}
        job={job}
        open={payOpen && !cancelled && job.balance_paise > 0}
        idemKeys={idemKeys}
        onOpenChange={onPayOpenChange}
        onGone={onClose}
      />
      <ReasonDialog
        open={cancelJobOpen}
        title="Cancel this job?"
        text="Its payments stay as they are. Cancel a payment only if the money is given back."
        confirmLabel="Cancel job"
        loading={busy}
        onConfirm={cancelJob}
        onOpenChange={setCancelJobOpen}
      />
      <ReasonDialog
        open={cancelPayment !== null}
        title={`Cancel this payment of ${formatINR(cancelPayment?.amount_paise ?? 0)}?`}
        text="It stays in the list as cancelled and leaves the totals."
        confirmLabel="Cancel payment"
        loading={voidMutation.isPending}
        onConfirm={cancelThePayment}
        onOpenChange={(open) => {
          if (!open) setCancelPayment(null);
        }}
      />
    </div>
  );
}
