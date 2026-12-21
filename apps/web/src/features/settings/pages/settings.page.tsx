import {
  canWriteSettingKey,
  classDefaultsSettingSchema,
  licenceClassesSettingSchema,
  profileSettingSchema,
  type ClassDefaultsSetting,
  type LicenceClassItem,
  type ProfileSetting,
} from '@pulikkal/shared';
import { Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useBlocker, useParams } from 'react-router';
import { Button } from '../../../components/ui/Button';
import { Card, CardBody, CardHeader, CardTitle } from '../../../components/ui/Card';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Input } from '../../../components/ui/Input';
import { MoneyField } from '../../../components/ui/MoneyField';
import { Skeleton } from '../../../components/ui/Skeleton';
import { Switch } from '../../../components/ui/Switch';
import { Textarea } from '../../../components/ui/Textarea';
import { toast } from '../../../components/ui/Toast';
import { useIsPhone } from '../../../components/ui/use-is-phone';
import { useIsOffline } from '../../../lib/app-status';
import { handleApiError } from '../../../lib/error-handler';
import { useMe } from '../../auth/api';
import { useSaveSetting, useSettings } from '../api';

/**
 * SCR-SETTINGS (docs/09 §5): Branch details, class defaults, licence classes and fees.
 */
export function SettingsPage() {
  const { slug = '' } = useParams<{ slug: string }>();
  const isPhone = useIsPhone();
  const isOffline = useIsOffline();
  const meQuery = useMe();
  const settingsQuery = useSettings(slug);
  const saveMutation = useSaveSetting(slug);

  const role = meQuery.data?.user.role ?? 'staff';
  const canEditProfile = canWriteSettingKey('profile', role);
  const canEditDefaults = canWriteSettingKey('class_defaults', role);
  const canEditClasses = canWriteSettingKey('licence_classes', role);

  const [profile, setProfile] = useState<ProfileSetting>({
    name: '',
    short_name: '',
    address: '',
    phone: '',
  });
  const [profileDirty, setProfileDirty] = useState(false);
  const [profileErrors, setProfileErrors] = useState<Record<string, string>>({});

  const [defaults, setDefaults] = useState<ClassDefaultsSetting>({
    total_classes: 25,
    hours_per_class: 4,
  });
  const [defaultsDirty, setDefaultsDirty] = useState(false);
  const [defaultsErrors, setDefaultsErrors] = useState<Record<string, string>>({});

  const [classes, setClasses] = useState<LicenceClassItem[]>([]);
  const [savedCodes, setSavedCodes] = useState<Set<string>>(() => new Set());
  const [classesDirty, setClassesDirty] = useState(false);
  const [classesError, setClassesError] = useState<string | null>(null);

  useEffect(() => {
    const s = settingsQuery.data;
    if (!s) return;
    if (!profileDirty) setProfile(s.profile);
    if (!defaultsDirty) setDefaults(s.class_defaults);
    if (!classesDirty && s.licence_classes) {
      setClasses(s.licence_classes.map((c) => ({ ...c })));
      setSavedCodes(new Set(s.licence_classes.map((c) => c.code)));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settingsQuery.data]);

  const hasUnsaved = profileDirty || defaultsDirty || classesDirty;
  const blocker = useBlocker(hasUnsaved);

  async function saveProfile() {
    setProfileErrors({});
    const parsed = profileSettingSchema.safeParse(profile);
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const k = String(issue.path[0] ?? '_');
        if (!next[k]) next[k] = issue.message;
      }
      setProfileErrors(next);
      return;
    }
    try {
      await saveMutation.mutateAsync({ key: 'profile', value: parsed.data });
      setProfile(parsed.data);
      setProfileDirty(false);
      toast.success('Saved.');
    } catch (err) {
      handleApiError(err, { onFieldErrors: setProfileErrors });
    }
  }

  async function saveDefaults() {
    setDefaultsErrors({});
    const parsed = classDefaultsSettingSchema.safeParse(defaults);
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const k = String(issue.path[0] ?? '_');
        if (!next[k]) next[k] = issue.message;
      }
      setDefaultsErrors(next);
      return;
    }
    try {
      await saveMutation.mutateAsync({ key: 'class_defaults', value: parsed.data });
      setDefaults(parsed.data);
      setDefaultsDirty(false);
      toast.success('Saved.');
    } catch (err) {
      handleApiError(err, { onFieldErrors: setDefaultsErrors });
    }
  }

  async function saveClasses() {
    setClassesError(null);
    const parsed = licenceClassesSettingSchema.safeParse(classes);
    if (!parsed.success) {
      setClassesError(parsed.error.issues[0]?.message ?? 'Check the licence class rows.');
      return;
    }
    try {
      await saveMutation.mutateAsync({ key: 'licence_classes', value: parsed.data });
      setClasses(parsed.data.map((c) => ({ ...c })));
      setSavedCodes(new Set(parsed.data.map((c) => c.code)));
      setClassesDirty(false);
      toast.success('Saved.');
    } catch (err) {
      handleApiError(err, {
        onRuleError: (msg) => setClassesError(msg),
        onFieldErrors: (fields) => setClassesError(Object.values(fields)[0] ?? null),
      });
    }
  }

  function updateClassRow(idx: number, patch: Partial<LicenceClassItem>) {
    setClasses((prev) => prev.map((row, i) => (i === idx ? { ...row, ...patch } : row)));
    setClassesDirty(true);
  }

  function addClassRow() {
    setClasses((prev) => [
      ...prev,
      {
        code: '',
        label: '',
        fee_licence_only_paise: 0,
        fee_learning_paise: 0,
        extra_class_fee_paise: 0,
        active: true,
      },
    ]);
    setClassesDirty(true);
  }

  if (settingsQuery.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton shape="stat" />
        <Skeleton shape="stat" />
        <Skeleton shape="stat" />
      </div>
    );
  }

  if (settingsQuery.isError) {
    return (
      <EmptyState
        icon={<Plus className="h-6 w-6" />}
        message="Could not load settings."
        primaryAction={{ label: 'Try again', onClick: () => void settingsQuery.refetch() }}
      />
    );
  }

  return (
    <div className="space-y-5">
      <h1 className="font-display text-[28px] font-bold uppercase leading-[1.1] tracking-[0.02em] text-text md:text-[32px]">
        Settings
      </h1>

      {/* 1. Branch details */}
      <Card>
        <CardHeader>
          <CardTitle as="h2">Branch details</CardTitle>
        </CardHeader>
        <CardBody className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Input
              label="Name"
              value={profile.name}
              disabled={!canEditProfile}
              onChange={(e) => {
                setProfile((p) => ({ ...p, name: e.target.value }));
                setProfileDirty(true);
              }}
              error={profileErrors.name}
            />
            <Input
              label="Short name"
              help="Used in WhatsApp group names"
              value={profile.short_name}
              disabled={!canEditProfile}
              onChange={(e) => {
                setProfile((p) => ({ ...p, short_name: e.target.value }));
                setProfileDirty(true);
              }}
              error={profileErrors.short_name}
            />
            <Input
              label="Phone"
              help="Shown in messages as the branch phone"
              value={profile.phone}
              disabled={!canEditProfile}
              onChange={(e) => {
                setProfile((p) => ({ ...p, phone: e.target.value }));
                setProfileDirty(true);
              }}
              error={profileErrors.phone}
            />
            <div className="md:col-span-2">
              <Textarea
                label="Address"
                rows={2}
                value={profile.address}
                disabled={!canEditProfile}
                onChange={(e) => {
                  setProfile((p) => ({ ...p, address: e.target.value }));
                  setProfileDirty(true);
                }}
                error={profileErrors.address}
              />
            </div>
          </div>
          {canEditProfile && (
            <div className="flex justify-end">
              <Button
                variant="primary"
                loading={saveMutation.isPending && saveMutation.variables?.key === 'profile'}
                disabled={isOffline}
                onClick={() => void saveProfile()}
              >
                Save
              </Button>
            </div>
          )}
        </CardBody>
      </Card>

      {/* 2. Class defaults */}
      <Card>
        <CardHeader>
          <CardTitle as="h2">Classes for new Learning students</CardTitle>
        </CardHeader>
        <CardBody className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Input
              type="number"
              min={1}
              max={100}
              label="Number of classes"
              value={String(defaults.total_classes)}
              disabled={!canEditDefaults}
              onChange={(e) => {
                setDefaults((d) => ({ ...d, total_classes: Number(e.target.value) }));
                setDefaultsDirty(true);
              }}
              error={defaultsErrors.total_classes}
            />
            <Input
              type="number"
              min={1}
              max={12}
              label="Hours per class"
              value={String(defaults.hours_per_class)}
              disabled={!canEditDefaults}
              onChange={(e) => {
                setDefaults((d) => ({ ...d, hours_per_class: Number(e.target.value) }));
                setDefaultsDirty(true);
              }}
              error={defaultsErrors.hours_per_class}
            />
          </div>
          <p className="text-[13px] text-text-muted">
            Applies to students enrolled from now on. Existing students keep their own total.
          </p>
          {canEditDefaults && (
            <div className="flex justify-end">
              <Button
                variant="primary"
                loading={saveMutation.isPending && saveMutation.variables?.key === 'class_defaults'}
                disabled={isOffline}
                onClick={() => void saveDefaults()}
              >
                Save
              </Button>
            </div>
          )}
        </CardBody>
      </Card>

      {/* 3. Licence classes & default fees */}
      <Card>
        <CardHeader
          action={
            canEditClasses ? (
              <Button
                variant="secondary"
                size="sm"
                icon={<Plus className="h-4 w-4" />}
                onClick={addClassRow}
              >
                Add class
              </Button>
            ) : undefined
          }
        >
          <CardTitle as="h2">Licence classes and default fees</CardTitle>
        </CardHeader>
        <CardBody className="space-y-4">
          <p className="text-[13px] text-text-muted">
            0 means Learning is not offered for this class. Rows are never deleted, only switched
            off.
          </p>

          {classesError && (
            <div
              role="alert"
              className="rounded-sm border border-red-border bg-red-soft px-3 py-2 text-[13px] font-medium text-danger-text"
            >
              {classesError}
            </div>
          )}

          {isPhone ? (
            <div className="space-y-3">
              {classes.map((row, idx) => {
                const isSaved = savedCodes.has(row.code) && row.code !== '';
                return (
                  <div
                    key={`${idx}-${isSaved ? row.code : 'new'}`}
                    className="space-y-3 rounded-md border border-border bg-subtle p-4"
                  >
                    <Input
                      label="Code"
                      value={row.code}
                      disabled={!canEditClasses || isSaved}
                      onChange={(e) => updateClassRow(idx, { code: e.target.value.toUpperCase() })}
                    />
                    <Input
                      label="Label"
                      value={row.label}
                      disabled={!canEditClasses}
                      onChange={(e) => updateClassRow(idx, { label: e.target.value })}
                    />
                    <MoneyField
                      label="Licence Only fee"
                      value={row.fee_licence_only_paise}
                      disabled={!canEditClasses}
                      onChange={(p) => updateClassRow(idx, { fee_licence_only_paise: p ?? 0 })}
                    />
                    <MoneyField
                      label="Learning fee"
                      value={row.fee_learning_paise}
                      disabled={!canEditClasses}
                      onChange={(p) => updateClassRow(idx, { fee_learning_paise: p ?? 0 })}
                    />
                    <Switch
                      label="Active"
                      checked={row.active}
                      disabled={!canEditClasses}
                      onCheckedChange={(checked) => updateClassRow(idx, { active: checked })}
                    />
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="min-w-0 max-w-full">
              <table className="w-full table-fixed border-collapse">
                <colgroup>
                  <col className="w-[18%]" />
                  <col className="w-[26%]" />
                  <col className="w-[22%]" />
                  <col className="w-[22%]" />
                  <col className="w-[12%]" />
                </colgroup>
                <thead>
                  <tr className="border-b border-border text-left text-[12px] font-bold uppercase tracking-[0.04em] text-text-secondary">
                    <th className="py-2 pr-2">Code</th>
                    <th className="py-2 pr-2">Label</th>
                    <th className="py-2 pr-2">Licence Only</th>
                    <th className="py-2 pr-2">Learning</th>
                    <th className="py-2 text-center">Active</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {classes.map((row, idx) => {
                    const isSaved = savedCodes.has(row.code) && row.code !== '';
                    return (
                      <tr key={`${idx}-${isSaved ? row.code : 'new'}`}>
                        <td className="py-3 pr-2 align-top">
                          <Input
                            aria-label={`Code row ${idx + 1}`}
                            wrapperClassName="w-full min-w-0"
                            value={row.code}
                            disabled={!canEditClasses || isSaved}
                            onChange={(e) =>
                              updateClassRow(idx, { code: e.target.value.toUpperCase() })
                            }
                          />
                        </td>
                        <td className="py-3 pr-2 align-top">
                          <Input
                            aria-label={`Label row ${idx + 1}`}
                            wrapperClassName="w-full min-w-0"
                            value={row.label}
                            disabled={!canEditClasses}
                            onChange={(e) => updateClassRow(idx, { label: e.target.value })}
                          />
                        </td>
                        <td className="py-3 pr-2 align-top">
                          <MoneyField
                            aria-label={`Licence Only fee row ${idx + 1}`}
                            wrapperClassName="w-full min-w-0"
                            value={row.fee_licence_only_paise}
                            disabled={!canEditClasses}
                            onChange={(p) =>
                              updateClassRow(idx, { fee_licence_only_paise: p ?? 0 })
                            }
                          />
                        </td>
                        <td className="py-3 pr-2 align-top">
                          <MoneyField
                            aria-label={`Learning fee row ${idx + 1}`}
                            wrapperClassName="w-full min-w-0"
                            value={row.fee_learning_paise}
                            disabled={!canEditClasses}
                            onChange={(p) => updateClassRow(idx, { fee_learning_paise: p ?? 0 })}
                          />
                        </td>
                        <td className="py-4 align-top text-center">
                          <div className="flex justify-center">
                            <Switch
                              label={<span className="sr-only">Active row {idx + 1}</span>}
                              checked={row.active}
                              disabled={!canEditClasses}
                              onCheckedChange={(checked) => updateClassRow(idx, { active: checked })}
                            />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {canEditClasses && (
            <div className="flex justify-end">
              <Button
                variant="primary"
                loading={saveMutation.isPending && saveMutation.variables?.key === 'licence_classes'}
                disabled={isOffline}
                onClick={() => void saveClasses()}
              >
                Save
              </Button>
            </div>
          )}
        </CardBody>
      </Card>

      {role === 'super_admin' && (
        <p className="text-[14px] text-text-secondary">
          Looking for reminder times or group naming rules?{' '}
          <Link to={`/b/${slug}/whatsapp/settings`} className="font-semibold text-red hover:underline">
            WhatsApp automation settings
          </Link>
        </p>
      )}

      <ConfirmDialog
        open={blocker.state === 'blocked'}
        onOpenChange={(next) => {
          if (!next && blocker.state === 'blocked') blocker.reset();
        }}
        title="Discard changes?"
        consequence="You have unsaved settings changes."
        confirmLabel="Discard"
        confirmVariant="danger-outline"
        onConfirm={() => {
          if (blocker.state === 'blocked') blocker.proceed();
        }}
      />
    </div>
  );
}
