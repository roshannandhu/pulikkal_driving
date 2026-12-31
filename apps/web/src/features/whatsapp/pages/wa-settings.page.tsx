import {
  type FeeReminderSetting,
  type GroupsSetting,
  type Reminder,
  type SafetyClassSetting,
  type TestReminderSetting,
  type WelcomeSetting,
} from '@pulikkal/shared';
import { Plus, RotateCcw, Save, Settings2, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useParams } from 'react-router';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card, CardBody, CardHeader, CardTitle } from '../../../components/ui/Card';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { DateField } from '../../../components/ui/DateField';
import { EmptyState } from '../../../components/ui/EmptyState';
import { IconButton } from '../../../components/ui/IconButton';
import { Input } from '../../../components/ui/Input';
import { Skeleton } from '../../../components/ui/Skeleton';
import { Switch } from '../../../components/ui/Switch';
import { toast } from '../../../components/ui/Toast';
import { useIsOffline } from '../../../lib/app-status';
import { BackButton, usePageLeaveBlocker } from '../../../lib/back-navigation';
import { previewGroupName } from '../../groups/labels';
import { useSaveSetting, useSettings } from '../../settings/api';

const DEFAULT_MOCK_TEST_LINK =
  'https://play.google.com/store/apps/details?id=co.infotura.leads';
const GROUP_PATTERN_CHIPS = ['{branch}', '{gender}', '{month}', '{year}'] as const;

/**
 * SCR-WA-SETTINGS (docs/09 §5, P5-T13): Five independent WhatsApp automation cards (SA only).
 */
export function WaSettingsPage() {
  const { slug = '' } = useParams<{ slug: string }>();
  const isOffline = useIsOffline();
  const settingsQuery = useSettings(slug);
  const saveMutation = useSaveSetting(slug);

  const [feeReminder, setFeeReminder] = useState<FeeReminderSetting>({
    enabled: true,
    days_before: [7, 3, 1],
    send_time: '09:00',
  });
  const [feeDirty, setFeeDirty] = useState(false);
  const [newDay, setNewDay] = useState('');
  const [feeError, setFeeError] = useState<string | null>(null);

  const [testReminder, setTestReminder] = useState<TestReminderSetting>({
    enabled: true,
    send_time: '18:00',
  });
  const [testDirty, setTestDirty] = useState(false);
  const [testError, setTestError] = useState<string | null>(null);

  const [safetyClass, setSafetyClass] = useState<SafetyClassSetting>({
    default_name: 'Road Safety Class',
    default_place: '',
    reminders: [{ days_before: 1, time: '18:00' }],
  });
  const [safetyDirty, setSafetyDirty] = useState(false);
  const [safetyError, setSafetyError] = useState<string | null>(null);

  const [welcome, setWelcome] = useState<WelcomeSetting>({
    send_on_enrol: true,
    mock_test_link: DEFAULT_MOCK_TEST_LINK,
  });
  const [welcomeDirty, setWelcomeDirty] = useState(false);
  const [welcomeError, setWelcomeError] = useState<string | null>(null);

  const [groups, setGroups] = useState<GroupsSetting>({
    name_pattern: '{branch} {gender} {month} {year}',
    auto_check: false,
  });
  const [groupsDirty, setGroupsDirty] = useState(false);
  const [groupsError, setGroupsError] = useState<string | null>(null);

  useEffect(() => {
    const s = settingsQuery.data;
    if (!s) return;
    if (!feeDirty && s.fee_reminder) setFeeReminder(s.fee_reminder);
    if (!testDirty && s.test_reminder) setTestReminder(s.test_reminder);
    if (!safetyDirty && s.safety_class) setSafetyClass(s.safety_class);
    if (!welcomeDirty && s.welcome) setWelcome(s.welcome);
    if (!groupsDirty && s.groups) setGroups(s.groups);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settingsQuery.data]);

  const hasUnsaved = feeDirty || testDirty || safetyDirty || welcomeDirty || groupsDirty;
  const blocker = usePageLeaveBlocker(hasUnsaved);

  const branchShortName = settingsQuery.data?.profile.short_name ?? slug;
  const patternExample = previewGroupName(
    groups.name_pattern,
    branchShortName,
    'male',
    '2026-12-01',
  );

  function addFeeDay() {
    const trimmed = newDay.trim();
    if (!/^\d+$/.test(trimmed)) {
      setFeeError('Use whole numbers from 0 to 30, at most 5 of them, each once.');
      return;
    }
    const num = Number(trimmed);
    if (
      num < 0 ||
      num > 30 ||
      feeReminder.days_before.length >= 5 ||
      feeReminder.days_before.includes(num)
    ) {
      setFeeError('Use whole numbers from 0 to 30, at most 5 of them, each once.');
      return;
    }
    setFeeError(null);
    setFeeReminder((prev) => ({
      ...prev,
      days_before: [...prev.days_before, num].sort((a, b) => b - a),
    }));
    setFeeDirty(true);
    setNewDay('');
  }

  async function saveFeeReminder() {
    setFeeError(null);
    if (!feeReminder.send_time) {
      setFeeError('Enter a time.');
      return;
    }
    if (
      feeReminder.days_before.length > 5 ||
      new Set(feeReminder.days_before).size !== feeReminder.days_before.length ||
      feeReminder.days_before.some((d) => !Number.isInteger(d) || d < 0 || d > 30)
    ) {
      setFeeError('Use whole numbers from 0 to 30, at most 5 of them, each once.');
      return;
    }
    try {
      await saveMutation.mutateAsync({ key: 'fee_reminder', value: feeReminder });
      setFeeDirty(false);
      toast.success('Saved.');
    } catch {
      toast.error('Could not save balance reminder settings.');
    }
  }

  async function saveTestReminder() {
    setTestError(null);
    if (!testReminder.send_time) {
      setTestError('Enter a time.');
      return;
    }
    try {
      await saveMutation.mutateAsync({ key: 'test_reminder', value: testReminder });
      setTestDirty(false);
      toast.success('Saved.');
    } catch {
      toast.error('Could not save test reminder settings.');
    }
  }

  function updateSafetyReminder(idx: number, patch: Partial<Reminder>) {
    setSafetyClass((prev) => ({
      ...prev,
      reminders: prev.reminders.map((r, i) => (i === idx ? { ...r, ...patch } : r)),
    }));
    setSafetyDirty(true);
  }

  async function saveSafetyClass() {
    setSafetyError(null);
    const name = safetyClass.default_name.trim();
    if (name.length < 2 || name.length > 60) {
      setSafetyError('Enter a name (2 to 60 characters).');
      return;
    }
    if (
      safetyClass.reminders.some((r) => !Number.isInteger(r.days_before) || r.days_before < 0 || r.days_before > 7)
    ) {
      setSafetyError('Enter 0 to 7 days.');
      return;
    }
    try {
      await saveMutation.mutateAsync({
        key: 'safety_class',
        value: { ...safetyClass, default_name: name, default_place: safetyClass.default_place.trim() },
      });
      setSafetyDirty(false);
      toast.success('Saved.');
    } catch {
      toast.error('Could not save Road Safety Class settings.');
    }
  }

  async function saveWelcome() {
    setWelcomeError(null);
    const link = welcome.mock_test_link.trim();
    if (link !== '' && !link.startsWith('https://')) {
      setWelcomeError('Enter a link that starts with https://');
      return;
    }
    try {
      await saveMutation.mutateAsync({
        key: 'welcome',
        value: { ...welcome, mock_test_link: link },
      });
      setWelcomeDirty(false);
      toast.success('Saved.');
    } catch {
      toast.error('Could not save welcome message settings.');
    }
  }

  async function saveGroups() {
    setGroupsError(null);
    const pattern = groups.name_pattern.trim();
    if (!pattern.includes('{gender}') || pattern.length > 60) {
      setGroupsError(
        'The pattern must contain {gender}, and the name it makes can be at most 60 characters.',
      );
      return;
    }
    try {
      await saveMutation.mutateAsync({
        key: 'groups',
        // BR-WA-64, D-129: the daily check is part of the same key; a value saved before D-129 reads as off.
        value: { name_pattern: pattern, auto_check: groups.auto_check ?? false },
      });
      setGroupsDirty(false);
      toast.success('Saved.');
    } catch {
      toast.error('Could not save group settings.');
    }
  }

  return (
    <div className="space-y-5">
      <BackButton fallback={`/b/${slug}/whatsapp`} fallbackLabel="Back to WhatsApp" />

      <h1 className="font-display text-[28px] font-bold uppercase leading-[1.1] tracking-[0.02em] text-text md:text-[32px]">
        Automation settings
      </h1>

      {settingsQuery.isLoading ? (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <Skeleton shape="stat" />
          <Skeleton shape="stat" />
        </div>
      ) : settingsQuery.isError ? (
        <EmptyState
          icon={<Settings2 className="h-6 w-6" />}
          message="Could not load automation settings."
          primaryAction={{ label: 'Try again', onClick: () => void settingsQuery.refetch() }}
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {/* Card 1: Balance reminders */}
          <Card>
            <CardHeader>
              <CardTitle as="h2">Balance reminders</CardTitle>
            </CardHeader>
            <CardBody className="space-y-4">
              {feeError && (
                <div
                  role="alert"
                  className="rounded-sm border border-red-border bg-red-soft px-3 py-2 text-[13px] font-medium text-danger-text"
                >
                  {feeError}
                </div>
              )}
              <Switch
                label="Remind students before their test"
                checked={feeReminder.enabled}
                onCheckedChange={(checked) => {
                  setFeeReminder((p) => ({ ...p, enabled: checked }));
                  setFeeDirty(true);
                }}
              />
              <div className="space-y-2">
                <p className="text-[13px] font-semibold text-text">Days before the test</p>
                <div className="flex flex-wrap gap-2 py-1">
                  {feeReminder.days_before.map((day) => (
                    <Badge
                      key={day}
                      variant="chip"
                      tone="neutral"
                      removeLabel={`Remove ${day} days before`}
                      onRemove={() => {
                        setFeeReminder((p) => ({
                          ...p,
                          days_before: p.days_before.filter((d) => d !== day),
                        }));
                        setFeeDirty(true);
                      }}
                    >
                      {`${day} ${day === 1 ? 'day' : 'days'}`}
                    </Badge>
                  ))}
                </div>
                <div className="flex items-end gap-2">
                  <Input
                    label="Add days before"
                    type="number"
                    min={0}
                    max={30}
                    value={newDay}
                    onChange={(e) => setNewDay(e.target.value)}
                    wrapperClassName="w-[140px]"
                  />
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={<Plus className="h-3.5 w-3.5" />}
                    disabled={feeReminder.days_before.length >= 5}
                    onClick={addFeeDay}
                  >
                    Add
                  </Button>
                </div>
              </div>
              <DateField
                label="Send at"
                variant="time"
                value={feeReminder.send_time}
                onChange={(v) => {
                  setFeeReminder((p) => ({ ...p, send_time: v }));
                  setFeeDirty(true);
                }}
                wrapperClassName="w-[160px]"
              />
              <p className="text-[12px] text-text-muted">
                A student gets at most one balance reminder a day. A student with no test date is
                not reminded automatically.
              </p>
              <div className="flex justify-end border-t border-border pt-3">
                <Button
                  variant="primary"
                  icon={<Save className="h-4 w-4" />}
                  disabled={isOffline || !feeDirty}
                  loading={saveMutation.isPending}
                  onClick={() => void saveFeeReminder()}
                >
                  Save
                </Button>
              </div>
            </CardBody>
          </Card>

          {/* Card 2: Test reminders (BR-WA-63, D-107) */}
          <Card>
            <CardHeader>
              <CardTitle as="h2">Test reminders</CardTitle>
            </CardHeader>
            <CardBody className="space-y-4">
              {testError && (
                <div
                  role="alert"
                  className="rounded-sm border border-red-border bg-red-soft px-3 py-2 text-[13px] font-medium text-danger-text"
                >
                  {testError}
                </div>
              )}
              <Switch
                label="Remind students the day before their test"
                checked={testReminder.enabled}
                onCheckedChange={(checked) => {
                  setTestReminder((p) => ({ ...p, enabled: checked }));
                  setTestDirty(true);
                }}
              />
              <DateField
                label="Send at"
                variant="time"
                value={testReminder.send_time}
                onChange={(v) => {
                  setTestReminder((p) => ({ ...p, send_time: v }));
                  setTestDirty(true);
                }}
                wrapperClassName="w-[160px]"
              />
              <p className="text-[12px] text-text-muted">
                Sent the day before the learner&apos;s test and the driving test, to every student
                who has one, whether or not a fee is due. The wording is under Templates.
              </p>
              <div className="flex justify-end border-t border-border pt-3">
                <Button
                  variant="primary"
                  icon={<Save className="h-4 w-4" />}
                  disabled={isOffline || !testDirty}
                  loading={saveMutation.isPending}
                  onClick={() => void saveTestReminder()}
                >
                  Save
                </Button>
              </div>
            </CardBody>
          </Card>

          {/* Card 3: Road Safety Class */}
          <Card>
            <CardHeader>
              <CardTitle as="h2">Road Safety Class</CardTitle>
            </CardHeader>
            <CardBody className="space-y-4">
              {safetyError && (
                <div
                  role="alert"
                  className="rounded-sm border border-red-border bg-red-soft px-3 py-2 text-[13px] font-medium text-danger-text"
                >
                  {safetyError}
                </div>
              )}
              <Input
                label="Default name"
                value={safetyClass.default_name}
                onChange={(e) => {
                  setSafetyClass((p) => ({ ...p, default_name: e.target.value }));
                  setSafetyDirty(true);
                }}
              />
              <Input
                label="Default place"
                value={safetyClass.default_place}
                onChange={(e) => {
                  setSafetyClass((p) => ({ ...p, default_place: e.target.value }));
                  setSafetyDirty(true);
                }}
              />
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-[13px] font-semibold text-text">Reminders</p>
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={<Plus className="h-3.5 w-3.5" />}
                    disabled={safetyClass.reminders.length >= 4}
                    onClick={() => {
                      setSafetyClass((p) => ({
                        ...p,
                        reminders: [...p.reminders, { days_before: 0, time: '07:00' }],
                      }));
                      setSafetyDirty(true);
                    }}
                  >
                    Add
                  </Button>
                </div>
                {safetyClass.reminders.map((r, idx) => (
                  <div key={idx} className="flex flex-wrap items-end gap-2">
                    <Input
                      label={`Reminder ${idx + 1} days`}
                      type="number"
                      min={0}
                      max={7}
                      value={String(r.days_before)}
                      onChange={(e) =>
                        updateSafetyReminder(idx, { days_before: Number(e.target.value || 0) })
                      }
                      wrapperClassName="w-[120px]"
                    />
                    <DateField
                      label={`Reminder ${idx + 1} time`}
                      variant="time"
                      value={r.time}
                      onChange={(v) => updateSafetyReminder(idx, { time: v })}
                      wrapperClassName="w-[140px]"
                    />
                    <IconButton
                      variant="ghost"
                      size="sm"
                      aria-label={`Remove default reminder ${idx + 1}`}
                      title="Remove reminder"
                      icon={<Trash2 className="h-4 w-4" />}
                      onClick={() => {
                        setSafetyClass((p) => ({
                          ...p,
                          reminders: p.reminders.filter((_, i) => i !== idx),
                        }));
                        setSafetyDirty(true);
                      }}
                    />
                  </div>
                ))}
              </div>
              <p className="text-[12px] text-text-muted">
                A new class tells its WhatsApp groups at once. Each reminder here tells them again.
              </p>
              <div className="flex justify-end border-t border-border pt-3">
                <Button
                  variant="primary"
                  icon={<Save className="h-4 w-4" />}
                  disabled={isOffline || !safetyDirty}
                  loading={saveMutation.isPending}
                  onClick={() => void saveSafetyClass()}
                >
                  Save
                </Button>
              </div>
            </CardBody>
          </Card>

          {/* Card 4: Welcome message */}
          <Card>
            <CardHeader>
              <CardTitle as="h2">Welcome message</CardTitle>
            </CardHeader>
            <CardBody className="space-y-4">
              {welcomeError && (
                <div
                  role="alert"
                  className="rounded-sm border border-red-border bg-red-soft px-3 py-2 text-[13px] font-medium text-danger-text"
                >
                  {welcomeError}
                </div>
              )}
              <Switch
                label="Send a welcome message when a student is enrolled"
                checked={welcome.send_on_enrol}
                onCheckedChange={(checked) => {
                  setWelcome((p) => ({ ...p, send_on_enrol: checked }));
                  setWelcomeDirty(true);
                }}
              />
              <Input
                label="Practice app link"
                value={welcome.mock_test_link}
                onChange={(e) => {
                  setWelcome((p) => ({ ...p, mock_test_link: e.target.value }));
                  setWelcomeDirty(true);
                }}
              />
              <Button
                variant="ghost"
                size="sm"
                icon={<RotateCcw className="h-3.5 w-3.5" />}
                onClick={() => {
                  setWelcome((p) => ({ ...p, mock_test_link: DEFAULT_MOCK_TEST_LINK }));
                  setWelcomeDirty(true);
                }}
              >
                Restore the default link
              </Button>
              <div className="flex justify-end border-t border-border pt-3">
                <Button
                  variant="primary"
                  icon={<Save className="h-4 w-4" />}
                  disabled={isOffline || !welcomeDirty}
                  loading={saveMutation.isPending}
                  onClick={() => void saveWelcome()}
                >
                  Save
                </Button>
              </div>
            </CardBody>
          </Card>

          {/* Card 5: Groups */}
          <Card>
            <CardHeader>
              <CardTitle as="h2">Groups</CardTitle>
            </CardHeader>
            <CardBody className="space-y-4">
              {groupsError && (
                <div
                  role="alert"
                  className="rounded-sm border border-red-border bg-red-soft px-3 py-2 text-[13px] font-medium text-danger-text"
                >
                  {groupsError}
                </div>
              )}
              <div className="space-y-2">
                <Input
                  label="Group name pattern"
                  value={groups.name_pattern}
                  onChange={(e) => {
                    setGroups((p) => ({ ...p, name_pattern: e.target.value }));
                    setGroupsDirty(true);
                  }}
                />
                <div className="flex flex-wrap gap-x-1.5 gap-y-3 py-2 md:gap-y-1.5 md:py-0">
                  {GROUP_PATTERN_CHIPS.map((chip) => (
                    <Badge
                      key={chip}
                      variant="chip"
                      tone="neutral"
                      onClick={() => {
                        setGroups((p) => ({
                          ...p,
                          name_pattern: `${p.name_pattern} ${chip}`.trim(),
                        }));
                        setGroupsDirty(true);
                      }}
                    >
                      {chip}
                    </Badge>
                  ))}
                </div>
                <p className="text-[13px] text-text-secondary">
                  Example: <span className="font-semibold text-text">{patternExample}</span>
                </p>
              </div>
              <div className="space-y-1.5">
                <Switch
                  label="Check who joined every day"
                  checked={groups.auto_check ?? false}
                  onCheckedChange={(checked) => {
                    setGroups((p) => ({ ...p, auto_check: checked }));
                    setGroupsDirty(true);
                  }}
                />
                <p className="text-[12px] text-text-muted">
                  Switch on only after the real-number test (V-21).
                </p>
                <p className="text-[13px] text-text-secondary">
                  At 9 am the software reads each group that has a link and marks who is in it. Nothing
                  is sent to anyone.
                </p>
              </div>
              <div className="flex justify-end border-t border-border pt-3">
                <Button
                  variant="primary"
                  icon={<Save className="h-4 w-4" />}
                  disabled={isOffline || !groupsDirty}
                  loading={saveMutation.isPending}
                  onClick={() => void saveGroups()}
                >
                  Save
                </Button>
              </div>
            </CardBody>
          </Card>
        </div>
      )}

      <ConfirmDialog
        open={blocker.state === 'blocked'}
        onOpenChange={(open) => {
          if (!open && blocker.state === 'blocked') blocker.reset();
        }}
        title="Discard changes?"
        consequence="You have unsaved automation settings."
        confirmLabel="Discard"
        confirmVariant="danger-outline"
        onConfirm={() => {
          if (blocker.state === 'blocked') blocker.proceed();
        }}
      />
    </div>
  );
}
