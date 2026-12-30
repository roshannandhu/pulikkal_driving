import {
  ApiError,
  formatDate,
  TEMPLATE_DEFAULTS,
  variablesFor,
  type WaTemplateKind,
} from '@pulikkal/shared';
import { ArrowLeft, Copy, RotateCcw, Save } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card, CardBody, CardHeader, CardTitle } from '../../../components/ui/Card';
import { Checkbox } from '../../../components/ui/Checkbox';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { Dialog } from '../../../components/ui/Dialog';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Input } from '../../../components/ui/Input';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { Select } from '../../../components/ui/Select';
import { Skeleton } from '../../../components/ui/Skeleton';
import { Switch } from '../../../components/ui/Switch';
import { Textarea } from '../../../components/ui/Textarea';
import { toast } from '../../../components/ui/Toast';
import { useIsPhone } from '../../../components/ui/use-is-phone';
import { WaPreview } from '../../../components/ui/WaPreview';
import { api } from '../../../lib/api';
import { useIsOffline } from '../../../lib/app-status';
import { BackButton, useOverlayBackHandler } from '../../../lib/back-navigation';
import '../../../styles/malayalam-font.css';
import { useMe } from '../../auth/api';
import { useSettings } from '../../settings/api';
import { useStudentSearch } from '../../students/api';
import { usePreviewWaTemplate, useSaveWaTemplate, useWaTemplates } from '../api';
import { WA_TEMPLATE_LABELS, WA_TEMPLATE_SENT_WHEN, receiptAttachment } from '../labels';

const ALL_KINDS = Object.keys(WA_TEMPLATE_LABELS) as WaTemplateKind[];

/**
 * SCR-WA-TEMPLATES (docs/09 §5, P4-T16): Read, edit, copy and preview the twelve Malayalam templates.
 * Owner edits; staff reads and previews only.
 */
export function WaTemplatesPage() {
  const { slug = '' } = useParams<{ slug: string }>();
  const isPhone = useIsPhone();
  const isOffline = useIsOffline();
  const meQuery = useMe();
  const settingsQuery = useSettings(slug);
  const templatesQuery = useWaTemplates(slug);
  const saveMutation = useSaveWaTemplate(slug);

  const isOwner = meQuery.data?.user.role === 'super_admin';
  const branches = meQuery.data?.branches ?? [];
  const otherBranches = branches.filter((b) => b.slug !== slug);
  const branchName = settingsQuery.data?.profile.name ?? slug;

  const [searchParams, setSearchParams] = useSearchParams();
  const kindParam = searchParams.get('kind');
  const selectedKind: WaTemplateKind =
    kindParam && ALL_KINDS.includes(kindParam as WaTemplateKind)
      ? (kindParam as WaTemplateKind)
      : 'welcome';
  function setSelectedKind(kind: WaTemplateKind) {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (kind && kind !== 'welcome') next.set('kind', kind);
        else next.delete('kind');
        return next;
      },
      { replace: true },
    );
  }
  const [phoneShowEditor, setPhoneShowEditor] = useState(false);
  useOverlayBackHandler(isPhone && phoneShowEditor, () => setPhoneShowEditor(false));
  const [draftBody, setDraftBody] = useState('');
  const [draftEnabled, setDraftEnabled] = useState(true);
  const [debouncedBody, setDebouncedBody] = useState('');
  const [fieldError, setFieldError] = useState<string | undefined>(undefined);
  const [ruleError, setRuleError] = useState<string | null>(null);

  const [previewMode, setPreviewMode] = useState<'sample' | 'student'>('sample');
  const [studentSearch, setStudentSearch] = useState('');
  const [previewStudentId, setPreviewStudentId] = useState<number | undefined>(undefined);
  const [lastPreviewText, setLastPreviewText] = useState('');

  const [pendingSwitchKind, setPendingSwitchKind] = useState<WaTemplateKind | null>(null);
  const [disableConfirmOpen, setDisableConfirmOpen] = useState(false);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [copyOpen, setCopyOpen] = useState(false);
  const [copySourceSlug, setCopySourceSlug] = useState('');
  const [copyKinds, setCopyKinds] = useState<Set<WaTemplateKind>>(() => new Set());
  const [copying, setCopying] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const templates = templatesQuery.data?.items ?? [];
  const currentTemplate = templates.find((t) => t.kind === selectedKind);

  const isDirty = Boolean(
    isOwner &&
      currentTemplate &&
      (draftBody !== currentTemplate.body || draftEnabled !== currentTemplate.enabled),
  );

  useEffect(() => {
    if (currentTemplate) {
      setDraftBody(currentTemplate.body);
      setDraftEnabled(currentTemplate.enabled);
      setDebouncedBody(currentTemplate.body);
      setFieldError(undefined);
      setRuleError(null);
    }
  }, [currentTemplate?.kind, currentTemplate?.body, currentTemplate?.enabled]); // eslint-disable-line react-hooks/exhaustive-deps

  // Debounce preview requests by 500 ms after last keystroke (docs/09 SCR-WA-TEMPLATES)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedBody(draftBody);
    }, 500);
    return () => window.clearTimeout(timer);
  }, [draftBody]);

  // Warn before closing tab with unsaved changes
  useEffect(() => {
    if (!isDirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isDirty]);

  const studentSearchQuery = useStudentSearch(
    slug,
    previewMode === 'student' ? studentSearch : '',
  );

  const previewQuery = usePreviewWaTemplate(
    slug,
    selectedKind,
    {
      body: debouncedBody,
      ...(previewMode === 'student' && previewStudentId ? { student_id: previewStudentId } : {}),
    },
    Boolean(currentTemplate),
  );

  useEffect(() => {
    if (previewQuery.data?.text !== undefined) {
      setLastPreviewText(previewQuery.data.text);
    }
  }, [previewQuery.data?.text]);

  function selectKind(kind: WaTemplateKind) {
    if (kind === selectedKind) {
      if (isPhone) setPhoneShowEditor(true);
      return;
    }
    if (isDirty) {
      setPendingSwitchKind(kind);
      return;
    }
    setSelectedKind(kind);
    if (isPhone) setPhoneShowEditor(true);
  }

  function insertVariableAtCursor(variableName: string) {
    if (!isOwner) return;
    const token = `{${variableName}}`;
    const el = textareaRef.current;
    if (!el) {
      setDraftBody((prev) => `${prev}${token}`);
      return;
    }
    const start = el.selectionStart ?? draftBody.length;
    const end = el.selectionEnd ?? start;
    const next = `${draftBody.slice(0, start)}${token}${draftBody.slice(end)}`;
    setDraftBody(next);
    window.requestAnimationFrame(() => {
      el.focus();
      const pos = start + token.length;
      el.setSelectionRange(pos, pos);
    });
  }

  async function handleSave() {
    if (!isOwner) return;
    setFieldError(undefined);
    setRuleError(null);
    const trimmed = draftBody.trim();
    if (!trimmed) {
      setFieldError('The message cannot be empty.');
      return;
    }
    if (draftBody.length > 1000) {
      setFieldError('The message is longer than 1,000 characters.');
      return;
    }
    try {
      await saveMutation.mutateAsync({
        kind: selectedKind,
        body: { body: trimmed, enabled: draftEnabled },
      });
      toast.success('Message saved.');
    } catch (err) {
      if (err instanceof ApiError && err.code === 'TEMPLATE_UNKNOWN_VARIABLE') {
        setRuleError(
          'This message uses a name in braces that is not available here. Use only the chips shown above the text.',
        );
      } else {
        toast.error('Could not save this message. Try again.');
      }
    }
  }

  function handleResetToDefault() {
    setDraftBody(TEMPLATE_DEFAULTS[selectedKind]);
    setFieldError(undefined);
    setRuleError(null);
    setResetConfirmOpen(false);
  }

  function openCopyDialog() {
    setCopySourceSlug(otherBranches[0]?.slug ?? '');
    setCopyKinds(new Set([selectedKind]));
    setCopyOpen(true);
  }

  async function handleCopyFromOtherBranch() {
    if (!copySourceSlug || copyKinds.size === 0) return;
    setCopying(true);
    try {
      const other = await api.epWa02({ branch: copySourceSlug });
      let copied = 0;
      const failed: string[] = [];
      for (const kind of copyKinds) {
        const src = other.items.find((t) => t.kind === kind);
        const local = templates.find((t) => t.kind === kind);
        if (!src || !local) {
          failed.push(WA_TEMPLATE_LABELS[kind]);
          continue;
        }
        try {
          await saveMutation.mutateAsync({
            kind,
            body: { body: src.body, enabled: local.enabled },
          });
          copied += 1;
        } catch {
          failed.push(WA_TEMPLATE_LABELS[kind]);
        }
      }
      if (copied > 0) {
        toast.success(`${copied} ${copied === 1 ? 'message' : 'messages'} copied.`);
      }
      if (failed.length > 0) {
        toast.error(`Could not copy: ${failed.join(', ')}.`);
      }
      setCopyOpen(false);
    } catch {
      toast.error('Could not read messages from the other branch.');
    } finally {
      setCopying(false);
    }
  }

  const variables = currentTemplate?.variables ?? variablesFor(selectedKind);
  const studentOptions = [
    { value: '', label: 'Choose a student' },
    ...(studentSearchQuery.data?.items ?? []).map((s) => ({
      value: String(s.id),
      label: `${s.code} · ${s.name}`,
    })),
  ];
  const copySourceName =
    otherBranches.find((b) => b.slug === copySourceSlug)?.name ?? copySourceSlug;

  const listPanel = (
    <Card className="h-fit">
      <CardHeader>
        <CardTitle as="h2">Messages</CardTitle>
      </CardHeader>
      <CardBody className="space-y-1 p-2">
        {ALL_KINDS.map((kind) => {
          const tpl = templates.find((t) => t.kind === kind);
          const isSelected = kind === selectedKind;
          const on = tpl?.enabled ?? true;
          return (
            <button
              key={kind}
              type="button"
              onClick={() => selectKind(kind)}
              className={`ui-transition-colors flex min-h-[44px] w-full cursor-pointer items-center justify-between gap-2 rounded-sm px-3 py-2 text-left text-[14px] font-medium ${
                isSelected ? 'bg-charcoal text-white' : 'text-text hover:bg-muted'
              }`}
            >
              <span className="truncate">{WA_TEMPLATE_LABELS[kind]}</span>
              <span className="inline-flex shrink-0 items-center gap-1.5 text-[12px]">
                <span
                  aria-hidden="true"
                  className={`h-2 w-2 rounded-full ${on ? 'bg-whatsapp' : 'bg-text-muted'}`}
                />
                <span className={isSelected ? 'text-text-on-black' : 'text-text-muted'}>
                  {on ? 'On' : 'Off'}
                </span>
              </span>
            </button>
          );
        })}
      </CardBody>
    </Card>
  );

  const editorPanel = currentTemplate && (
    <Card>
      <CardHeader>
        <div className="space-y-1">
          {isPhone && (
            <Button
              variant="ghost"
              size="sm"
              icon={<ArrowLeft className="h-4 w-4" />}
              onClick={() => setPhoneShowEditor(false)}
              className="mb-1 -ml-2"
            >
              Back to messages
            </Button>
          )}
          <CardTitle as="h2">{WA_TEMPLATE_LABELS[selectedKind]}</CardTitle>
          <p className="text-[13px] text-text-secondary">
            Sent when: {WA_TEMPLATE_SENT_WHEN[selectedKind]}
          </p>
          {selectedKind === 'payment_received' && (
            // D-134, D-138, BR-WA-65: the app's receipt PDF goes with this message.
            <p className="text-[13px] text-text-secondary">
              The receipt PDF (the same as Download PDF on the receipt) is attached to this message.
            </p>
          )}
        </div>
      </CardHeader>
      <CardBody className="space-y-4">
        {!isOwner && (
          <p className="rounded-sm border border-border bg-subtle px-3 py-2 text-[13px] font-medium text-text-secondary">
            Only the owner can change these messages.
          </p>
        )}

        <Switch
          label="Send this message"
          checked={draftEnabled}
          disabled={!isOwner || isOffline}
          onCheckedChange={(checked) => {
            if (!checked) {
              setDisableConfirmOpen(true);
            } else {
              setDraftEnabled(true);
            }
          }}
        />

        {ruleError && (
          <div
            role="alert"
            className="rounded-sm border border-red-border bg-red-soft px-3 py-2 text-[13px] font-medium text-danger-text"
          >
            {ruleError}
          </div>
        )}

        <div className="space-y-2">
          <p className="text-[12px] font-semibold text-text-secondary">Available details</p>
          <div className="flex flex-wrap gap-1.5">
            {variables.map((v) =>
              isOwner ? (
                <Badge
                  key={v}
                  variant="chip"
                  tone="neutral"
                  onClick={() => insertVariableAtCursor(v)}
                >
                  {`{${v}}`}
                </Badge>
              ) : (
                <Badge key={v} variant="badge" tone="neutral">
                  {`{${v}}`}
                </Badge>
              ),
            )}
          </div>
        </div>

        <Textarea
          ref={textareaRef}
          variant="ml"
          label="Message text"
          rows={8}
          maxLength={1000}
          readOnly={!isOwner}
          value={draftBody}
          onChange={(e) => {
            setDraftBody(e.target.value);
            if (fieldError) setFieldError(undefined);
            if (ruleError) setRuleError(null);
          }}
          error={fieldError}
        />

        <p className="text-[12px] text-text-muted">
          {currentTemplate.updated_by_name && currentTemplate.updated_at
            ? `Last changed by ${currentTemplate.updated_by_name} on ${formatDate(currentTemplate.updated_at)}`
            : 'Using the default message draft.'}
        </p>

        {isOwner && (
          <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
            <Button
              variant="primary"
              loading={saveMutation.isPending}
              disabled={isOffline}
              icon={<Save className="h-4 w-4" />}
              onClick={() => void handleSave()}
            >
              Save
            </Button>
            <Button
              variant="ghost"
              disabled={isOffline}
              icon={<RotateCcw className="h-4 w-4" />}
              onClick={() => setResetConfirmOpen(true)}
            >
              Reset to default
            </Button>
            {otherBranches.length > 0 && (
              <Button
                variant="secondary"
                disabled={isOffline}
                icon={<Copy className="h-4 w-4" />}
                onClick={openCopyDialog}
              >
                Copy from other branch
              </Button>
            )}
          </div>
        )}
      </CardBody>
    </Card>
  );

  const previewPanel = (
    <Card className="h-fit">
      <CardHeader>
        <CardTitle as="h2">Preview</CardTitle>
      </CardHeader>
      <CardBody className="space-y-4">
        <SegmentedControl
          aria-label="Preview with"
          fullWidth
          value={previewMode}
          onChange={(v) => setPreviewMode(v as 'sample' | 'student')}
          options={[
            { value: 'sample', label: 'Sample data' },
            { value: 'student', label: 'A student' },
          ]}
        />

        {previewMode === 'student' && (
          <div className="space-y-2">
            <Input
              label="Find student"
              placeholder="Type name, code or phone…"
              value={studentSearch}
              onChange={(e) => setStudentSearch(e.target.value)}
            />
            {studentSearch.trim().length >= 2 && (
              <Select
                label="Student"
                value={previewStudentId ? String(previewStudentId) : ''}
                onChange={(v) => setPreviewStudentId(v ? Number(v) : undefined)}
                options={studentOptions}
              />
            )}
          </div>
        )}

        <WaPreview
          branchName={branchName}
          body={lastPreviewText || draftBody}
          attachment={
            selectedKind === 'payment_received' ? receiptAttachment(lastPreviewText || draftBody) : null
          }
        />

        {previewQuery.isError && (
          <p role="alert" className="text-[12px] font-medium text-danger-text">
            Preview not available.
          </p>
        )}
      </CardBody>
    </Card>
  );

  return (
    <div className="space-y-5">
      <BackButton fallback={`/b/${slug}/whatsapp`} fallbackLabel="Back to WhatsApp" />

      <h1 className="font-display text-[28px] font-bold uppercase leading-[1.1] tracking-[0.02em] text-text md:text-[32px]">
        Message templates
      </h1>

      {templatesQuery.isLoading ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <Skeleton shape="table" />
          <Skeleton shape="stat" />
        </div>
      ) : templatesQuery.isError ? (
        <EmptyState
          icon={<Save className="h-6 w-6" />}
          message="Could not load message templates."
          primaryAction={{ label: 'Try again', onClick: () => void templatesQuery.refetch() }}
        />
      ) : isPhone ? (
        phoneShowEditor ? (
          <div className="space-y-4">
            {editorPanel}
            {previewPanel}
          </div>
        ) : (
          listPanel
        )
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[260px_minmax(0,1fr)] 2xl:grid-cols-[260px_minmax(0,1fr)_380px]">
          {listPanel}
          <div className="space-y-5 2xl:contents">
            {editorPanel}
            {previewPanel}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={pendingSwitchKind !== null}
        onOpenChange={(open) => {
          if (!open) setPendingSwitchKind(null);
        }}
        title="Discard changes to this message?"
        consequence="Your unsaved wording changes will be lost."
        confirmLabel="Discard"
        confirmVariant="danger-outline"
        onConfirm={() => {
          if (pendingSwitchKind) {
            setSelectedKind(pendingSwitchKind);
            if (isPhone) setPhoneShowEditor(true);
          }
          setPendingSwitchKind(null);
        }}
      />

      <ConfirmDialog
        open={disableConfirmOpen}
        onOpenChange={setDisableConfirmOpen}
        title="Stop sending this message?"
        consequence="Students will no longer get it."
        confirmLabel="Turn off"
        onConfirm={() => {
          setDraftEnabled(false);
          setDisableConfirmOpen(false);
        }}
      />

      <ConfirmDialog
        open={resetConfirmOpen}
        onOpenChange={setResetConfirmOpen}
        title="Reset to default?"
        consequence="This puts the default wording in the box. Nothing is saved until you press Save."
        confirmLabel="Reset"
        onConfirm={handleResetToDefault}
      />

      <Dialog
        open={copyOpen}
        onOpenChange={setCopyOpen}
        size="sm"
        title="Copy from other branch"
        footer={
          <>
            <Button
              variant="ghost"
              disabled={copying}
              onClick={() => setCopyOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={copying}
              disabled={isOffline || !copySourceSlug || copyKinds.size === 0}
              onClick={() => void handleCopyFromOtherBranch()}
            >
              Copy
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Select
            label="Copy from"
            value={copySourceSlug}
            onChange={setCopySourceSlug}
            options={otherBranches.map((b) => ({ value: b.slug, label: b.name }))}
          />
          <p className="text-[13px] text-text-secondary">
            This replaces the wording here with the wording from {copySourceName}.
          </p>
          <div className="space-y-2">
            {ALL_KINDS.map((kind) => (
              <Checkbox
                key={kind}
                label={WA_TEMPLATE_LABELS[kind]}
                checked={copyKinds.has(kind)}
                onCheckedChange={(checked) => {
                  setCopyKinds((prev) => {
                    const next = new Set(prev);
                    if (checked) next.add(kind);
                    else next.delete(kind);
                    return next;
                  });
                }}
              />
            ))}
          </div>
        </div>
      </Dialog>
    </div>
  );
}
