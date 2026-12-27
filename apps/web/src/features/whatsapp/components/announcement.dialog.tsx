import {
  ApiError,
  isGroupUsable,
  renderTemplate,
  type AnnounceScope,
  type Queued,
  type StudentRow,
} from '@pulikkal/shared';
import { ChevronDown, ChevronUp, MessageSquare } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Checkbox } from '../../../components/ui/Checkbox';
import { Dialog } from '../../../components/ui/Dialog';
import { Input } from '../../../components/ui/Input';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { Select } from '../../../components/ui/Select';
import { Skeleton } from '../../../components/ui/Skeleton';
import { Textarea } from '../../../components/ui/Textarea';
import { toast } from '../../../components/ui/Toast';
import { WaPreview } from '../../../components/ui/WaPreview';
import { useIsOffline } from '../../../lib/app-status';
import { type IdempotencyKeys, sendWithKey } from '../../../lib/idempotency';
import { useGroups } from '../../groups/api';
import { useSettings } from '../../settings/api';
import { useStudents } from '../../students/api';
import { useAnnounce } from '../api';
import { formatEstimateLine, formatSkipReason } from '../labels';

const ANNOUNCE_CHIPS = ['student_name', 'branch_name', 'branch_phone'] as const;

export interface AnnouncementDialogProps {
  slug: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialGroupId?: number | null;
}

function isStudentRow(val: unknown): val is StudentRow {
  return Boolean(val && typeof val === 'object' && 'money' in val);
}

/**
 * Announcement composer dialog (docs/09 SCR-WA-LOG, P5-T14, EP-WA-10).
 * Requires "Check" (dry run) before "Send to {count}" is enabled.
 */
export function AnnouncementDialog({
  slug,
  open,
  onOpenChange,
  initialGroupId = null,
}: AnnouncementDialogProps) {
  const isOffline = useIsOffline();
  const groupsQuery = useGroups(slug, false);
  const settingsQuery = useSettings(slug);
  const announceMutation = useAnnounce(slug);
  const idemKeys = useRef<IdempotencyKeys>(new Map());
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const [step, setStep] = useState<'compose' | 'result'>('compose');
  const [body, setBody] = useState('');
  const [scope, setScope] = useState<AnnounceScope>('all_active');
  const [groupId, setGroupId] = useState('');
  const [toGroupChat, setToGroupChat] = useState(false);
  const [selectedStudents, setSelectedStudents] = useState<Set<number>>(() => new Set());
  const [studentSearch, setStudentSearch] = useState('');
  const [errorText, setErrorText] = useState<string | null>(null);
  const [dryRunResult, setDryRunResult] = useState<Queued | null>(null);
  const [showSkipped, setShowSkipped] = useState(false);

  const studentsQuery = useStudents(slug, {
    status: 'active',
    ...(studentSearch.trim() ? { q: studentSearch.trim() } : {}),
  });

  useEffect(() => {
    if (!open) return;
    setStep('compose');
    setBody('');
    setScope(initialGroupId ? 'group' : 'all_active');
    setGroupId(initialGroupId ? String(initialGroupId) : '');
    setToGroupChat(false);
    setSelectedStudents(new Set());
    setStudentSearch('');
    setErrorText(null);
    setDryRunResult(null);
    setShowSkipped(false);
  }, [open, initialGroupId]);

  const groups = useMemo(() => groupsQuery.data?.items ?? [], [groupsQuery.data?.items]);
  const selectedGroup = groups.find((g) => String(g.id) === groupId) ?? null;
  const canPostInGroupChat = Boolean(selectedGroup && isGroupUsable(selectedGroup.wa_status));

  useEffect(() => {
    if (!canPostInGroupChat && toGroupChat) {
      setToGroupChat(false);
    }
  }, [canPostInGroupChat, toGroupChat]);

  const studentRows = useMemo<StudentRow[]>(() => {
    const pages = studentsQuery.data?.pages ?? [];
    const list: StudentRow[] = [];
    for (const p of pages) {
      for (const item of p.items) {
        if (isStudentRow(item)) list.push(item);
      }
    }
    return list;
  }, [studentsQuery.data]);

  const branchName = settingsQuery.data?.profile.name ?? slug;
  const branchPhone = settingsQuery.data?.profile.phone || '9847000000';
  const previewText = useMemo(
    () =>
      renderTemplate(body || ' ', {
        student_name: 'Rahul Kumar',
        branch_name: branchName,
        branch_phone: branchPhone,
      }),
    [body, branchName, branchPhone],
  );

  function insertChip(varName: string) {
    const token = `{${varName}}`;
    const el = textareaRef.current;
    if (!el) {
      setBody((prev) => `${prev}${token}`);
      return;
    }
    const start = el.selectionStart ?? body.length;
    const end = el.selectionEnd ?? start;
    const next = `${body.slice(0, start)}${token}${body.slice(end)}`;
    setBody(next);
    window.requestAnimationFrame(() => {
      el.focus();
      const pos = start + token.length;
      el.setSelectionRange(pos, pos);
    });
  }

  function buildPayload(dryRun: boolean) {
    return {
      body: body.trim(),
      scope,
      ...(scope === 'students' ? { student_ids: [...selectedStudents] } : {}),
      ...(scope === 'group' && groupId ? { group_id: Number(groupId) } : {}),
      ...(scope === 'group' && canPostInGroupChat ? { to_group_chat: toGroupChat } : {}),
      dry_run: dryRun,
    };
  }

  function mapError(err: unknown): string | null {
    if (err instanceof ApiError) {
      if (err.code === 'TEMPLATE_UNKNOWN_VARIABLE') {
        return 'Only {student_name}, {branch_name} and {branch_phone} can be used in an announcement.';
      }
      if (err.code === 'GROUP_NOT_READY') {
        return 'This group has no WhatsApp chat linked by the software, so the message cannot be posted in it. Send to each student instead.';
      }
      if (err.code === 'WA_NO_SENDER') {
        return 'No WhatsApp number is linked to this branch.';
      }
    }
    return null;
  }

  async function handleCheck() {
    setErrorText(null);
    const trimmed = body.trim();
    if (!trimmed || body.length > 1000) {
      setErrorText('Type the message (up to 1,000 characters).');
      return;
    }
    if (scope === 'students' && selectedStudents.size === 0) {
      setErrorText('Choose at least one student.');
      return;
    }
    if (scope === 'group' && !groupId) {
      setErrorText('Choose a group.');
      return;
    }
    try {
      const body = buildPayload(true);
      const res = await sendWithKey(idemKeys.current, 'check', body, (key) =>
        announceMutation.mutateAsync({
          body,
          idempotencyKey: key,
        }),
      );
      setDryRunResult(res);
      setStep('result');
    } catch (err) {
      setErrorText(mapError(err) ?? 'Could not check announcement. Try again.');
    }
  }

  async function handleSend() {
    if (!dryRunResult) return;
    setErrorText(null);
    try {
      const body = buildPayload(false);
      const res = await sendWithKey(idemKeys.current, 'send', body, (key) =>
        announceMutation.mutateAsync({
          body,
          idempotencyKey: key,
        }),
      );
      toast.success(`${res.queued} messages queued.`);
      onOpenChange(false);
    } catch (err) {
      setErrorText(mapError(err) ?? 'Could not send announcement. Try again.');
    }
  }

  const count = dryRunResult?.estimate.count ?? 0;

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      size="lg"
      title="New announcement"
      footer={
        step === 'compose' ? (
          <>
            <Button
              variant="ghost"
              disabled={announceMutation.isPending}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              variant="secondary"
              loading={announceMutation.isPending}
              disabled={isOffline}
              onClick={() => void handleCheck()}
            >
              Check
            </Button>
          </>
        ) : (
          <>
            <Button
              variant="ghost"
              disabled={announceMutation.isPending}
              onClick={() => setStep('compose')}
            >
              Back
            </Button>
            <Button
              variant="whatsapp"
              icon={<MessageSquare className="h-4 w-4" />}
              loading={announceMutation.isPending}
              disabled={isOffline || !dryRunResult || count === 0}
              onClick={() => void handleSend()}
            >
              {`Send to ${count}`}
            </Button>
          </>
        )
      }
    >
      {step === 'compose' ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            {errorText && (
              <div
                role="alert"
                className="rounded-sm border border-red-border bg-red-soft px-3 py-2 text-[13px] font-medium text-danger-text"
              >
                {errorText}
              </div>
            )}

            <div className="space-y-2">
              <p className="text-[12px] font-semibold text-text-secondary">Available details</p>
              <div className="flex flex-wrap gap-x-1.5 gap-y-3 py-1 md:gap-y-1.5 md:py-0">
                {ANNOUNCE_CHIPS.map((chip) => (
                  <Badge key={chip} variant="chip" tone="neutral" onClick={() => insertChip(chip)}>
                    {`{${chip}}`}
                  </Badge>
                ))}
              </div>
            </div>

            <Textarea
              ref={textareaRef}
              variant="ml"
              label="Message"
              rows={6}
              maxLength={1000}
              value={body}
              onChange={(e) => {
                setBody(e.target.value);
                if (errorText) setErrorText(null);
              }}
            />

            <div className="space-y-3">
              <p className="text-[13px] font-semibold text-text">To</p>
              <SegmentedControl
                aria-label="Send announcement to"
                fullWidth
                value={scope}
                onChange={(v) => {
                  setScope(v as AnnounceScope);
                  if (errorText) setErrorText(null);
                }}
                options={[
                  { value: 'students', label: 'Chosen students' },
                  { value: 'group', label: 'A group' },
                  { value: 'all_active', label: 'All active students' },
                ]}
              />

              {scope === 'group' && (
                <div className="space-y-3">
                  <Select
                    label="Group"
                    value={groupId}
                    onChange={(v) => {
                      setGroupId(v);
                      if (errorText) setErrorText(null);
                    }}
                    options={[
                      { value: '', label: 'Choose a group' },
                      ...groups.map((g) => ({ value: String(g.id), label: g.name })),
                    ]}
                  />
                  {canPostInGroupChat && (
                    <Checkbox
                      label="Post once in the group chat instead of sending to each student"
                      checked={toGroupChat}
                      onCheckedChange={setToGroupChat}
                    />
                  )}
                </div>
              )}

              {scope === 'students' && (
                <div className="space-y-2">
                  <Input
                    label="Search students"
                    placeholder="Name, code or phone…"
                    value={studentSearch}
                    onChange={(e) => setStudentSearch(e.target.value)}
                  />
                  <div className="max-h-[180px] space-y-1 overflow-y-auto rounded-md border border-border p-2">
                    {studentsQuery.isLoading ? (
                      <Skeleton shape="text" />
                    ) : studentRows.length === 0 ? (
                      <p className="p-2 text-[13px] text-text-muted">No matching students.</p>
                    ) : (
                      studentRows.map((s) => (
                        <div key={s.id} className="flex min-h-[44px] items-center px-2">
                          <Checkbox
                            label={`${s.name} (${s.code})`}
                            checked={selectedStudents.has(s.id)}
                            onCheckedChange={(checked) => {
                              setSelectedStudents((prev) => {
                                const next = new Set(prev);
                                if (checked) {
                                  if (next.size < 200) next.add(s.id);
                                } else {
                                  next.delete(s.id);
                                }
                                return next;
                              });
                            }}
                          />
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="flex justify-center lg:col-span-5">
            <WaPreview branchName={branchName} body={previewText} />
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {errorText && (
            <div
              role="alert"
              className="rounded-sm border border-red-border bg-red-soft px-3 py-2 text-[13px] font-medium text-danger-text"
            >
              {errorText}
            </div>
          )}
          {dryRunResult && (
            <>
              <p className="text-[15px] font-semibold text-text">
                {count} {count === 1 ? 'message' : 'messages'} will be sent.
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
                        <li
                          key={item.student.id}
                          className="flex items-center justify-between gap-2"
                        >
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
            </>
          )}
        </div>
      )}
    </Dialog>
  );
}
