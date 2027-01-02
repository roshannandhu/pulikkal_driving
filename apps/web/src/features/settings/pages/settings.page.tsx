import {
  ApiError,
  canWriteSettingKey,
  classDefaultsSettingSchema,
  licenceClassesSettingSchema,
  paperworkKindsSettingSchema,
  profileSettingSchema,
  vehiclesSettingSchema,
  type ClassDefaultsSetting,
  type LicenceClassItem,
  type PaperworkKindsSetting,
  type ProfileSetting,
  type VehiclesSetting,
} from '@pulikkal/shared';
import { Plus } from 'lucide-react';
import { type ChangeEvent, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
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
import { api } from '../../../lib/api';
import { useIsOffline } from '../../../lib/app-status';
import { usePageLeaveBlocker } from '../../../lib/back-navigation';
import { handleApiError } from '../../../lib/error-handler';
import { compressImage } from '../../../lib/image-compress';
import { useMe } from '../../auth/api';
import { useSaveSetting, useSettings } from '../api';
import { ListEditorCard, type ListEditorColumn } from '../components/ListEditorCard';
import { PaymentQr } from '../components/PaymentQr';

const ALLOWED_QR_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_QR_BYTES = 5 * 1024 * 1024;

/** Validation texts of the class defaults (docs/09 SCR-SETTINGS, D-147), by the field at fault. */
const DEFAULTS_FIELD_ERRORS: Record<string, string> = {
  road_classes: 'Enter a number from 1 to 100.',
  ground_classes:
    'Enter a number from 0 to 100. Road and ground classes together may not pass 100.',
  hours_per_class: 'Enter a number from 1 to 12.',
};

/** Validation texts of the two list editors (docs/09 SCR-SETTINGS), by the field at fault. */
const LIST_FIELD_ERRORS: Record<string, string> = {
  vehicle_no: 'Use 4 to 12 letters and digits. Each number once.',
  label: 'Enter a name (2 to 40 characters).',
  code: 'Use 2 to 12 capital letters, digits or underscores. Each code once.',
  fee_paise: 'Enter 0 or more.',
};

const VEHICLE_COLUMNS: ListEditorColumn<VehiclesSetting[number]>[] = [
  {
    key: 'vehicle_no',
    header: 'Number',
    width: 'w-[28%]',
    kind: 'code',
    clean: (text) => text.replace(/\s+/g, '').toUpperCase(),
  },
  { key: 'label', header: 'Name', width: 'w-[36%]', kind: 'text' },
  {
    key: 'fuel',
    header: 'Fuel',
    width: 'w-[24%]',
    kind: 'select',
    options: [
      { value: 'petrol', label: 'Petrol' },
      { value: 'diesel', label: 'Diesel' },
    ],
  },
  { key: 'active', header: 'Active', width: 'w-[12%]', kind: 'switch' },
];

const KIND_COLUMNS: ListEditorColumn<PaperworkKindsSetting[number]>[] = [
  { key: 'code', header: 'Code', width: 'w-[24%]', kind: 'code', clean: (text) => text.toUpperCase() },
  { key: 'label', header: 'Label', width: 'w-[40%]', kind: 'text' },
  { key: 'fee_paise', header: 'Standard fee', width: 'w-[24%]', kind: 'money' },
  { key: 'active', header: 'Active', width: 'w-[12%]', kind: 'switch' },
];

/**
 * SCR-SETTINGS (docs/09 §5): Branch details, class defaults, licence classes and fees, the UPI QR,
 * the branch's vehicles (D-110) and the kinds of paperwork with their fees (D-108).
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
  const canEditQr = canWriteSettingKey('payment_qr', role);
  const canEditVehicles = canWriteSettingKey('vehicles', role);
  const canEditKinds = canWriteSettingKey('paperwork_kinds', role);

  const qrInputRef = useRef<HTMLInputElement>(null);
  const [qrUploading, setQrUploading] = useState(false);
  const [qrError, setQrError] = useState<string | null>(null);
  const [removeQrOpen, setRemoveQrOpen] = useState(false);

  const [profile, setProfile] = useState<ProfileSetting>({
    name: '',
    short_name: '',
    address: '',
    phone: '',
  });
  const [profileDirty, setProfileDirty] = useState(false);
  const [profileErrors, setProfileErrors] = useState<Record<string, string>>({});

  const [defaults, setDefaults] = useState<ClassDefaultsSetting>({
    road_classes: 25,
    ground_classes: 5,
    hours_per_class: 4,
  });
  const [defaultsDirty, setDefaultsDirty] = useState(false);
  const [defaultsErrors, setDefaultsErrors] = useState<Record<string, string>>({});

  const [classes, setClasses] = useState<LicenceClassItem[]>([]);
  const [savedCodes, setSavedCodes] = useState<Set<string>>(() => new Set());
  const [classesDirty, setClassesDirty] = useState(false);
  const [classesError, setClassesError] = useState<string | null>(null);

  const [vehicles, setVehicles] = useState<VehiclesSetting>([]);
  const [savedVehicleNos, setSavedVehicleNos] = useState<Set<string>>(() => new Set());
  const [vehiclesDirty, setVehiclesDirty] = useState(false);
  const [vehiclesError, setVehiclesError] = useState<string | null>(null);

  const [kinds, setKinds] = useState<PaperworkKindsSetting>([]);
  const [savedKindCodes, setSavedKindCodes] = useState<Set<string>>(() => new Set());
  const [kindsDirty, setKindsDirty] = useState(false);
  const [kindsError, setKindsError] = useState<string | null>(null);

  useEffect(() => {
    const s = settingsQuery.data;
    if (!s) return;
    if (!profileDirty) setProfile(s.profile);
    if (!defaultsDirty) setDefaults(s.class_defaults);
    if (!classesDirty && s.licence_classes) {
      setClasses(s.licence_classes.map((c) => ({ ...c })));
      setSavedCodes(new Set(s.licence_classes.map((c) => c.code)));
    }
    if (!vehiclesDirty && s.vehicles) {
      setVehicles(s.vehicles.map((v) => ({ ...v })));
      setSavedVehicleNos(new Set(s.vehicles.map((v) => v.vehicle_no)));
    }
    if (!kindsDirty && s.paperwork_kinds) {
      setKinds(s.paperwork_kinds.map((k) => ({ ...k })));
      setSavedKindCodes(new Set(s.paperwork_kinds.map((k) => k.code)));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settingsQuery.data]);

  const hasUnsaved = profileDirty || defaultsDirty || classesDirty || vehiclesDirty || kindsDirty;
  const blocker = usePageLeaveBlocker(hasUnsaved);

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
        if (!next[k]) next[k] = DEFAULTS_FIELD_ERRORS[k] ?? issue.message;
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

  // A used vehicle number or kind code cannot be changed or left out: the server answers VALIDATION
  // and its text is shown (docs/05 EP-SET-02, BR-VEH-01, BR-JOB-01).
  async function saveVehicles() {
    setVehiclesError(null);
    const parsed = vehiclesSettingSchema.safeParse(vehicles);
    if (!parsed.success) {
      const field = String(parsed.error.issues[0]?.path.at(-1) ?? '');
      setVehiclesError(LIST_FIELD_ERRORS[field] ?? 'Check the vehicle rows.');
      return;
    }
    try {
      await saveMutation.mutateAsync({ key: 'vehicles', value: parsed.data });
      setVehicles(parsed.data.map((v) => ({ ...v })));
      setSavedVehicleNos(new Set(parsed.data.map((v) => v.vehicle_no)));
      setVehiclesDirty(false);
      toast.success('Saved.');
    } catch (err) {
      handleApiError(err, {
        onRuleError: (msg) => setVehiclesError(msg),
        onFieldErrors: (fields) => setVehiclesError(Object.values(fields)[0] ?? null),
      });
    }
  }

  async function saveKinds() {
    setKindsError(null);
    const parsed = paperworkKindsSettingSchema.safeParse(kinds);
    if (!parsed.success) {
      const field = String(parsed.error.issues[0]?.path.at(-1) ?? '');
      setKindsError(LIST_FIELD_ERRORS[field] ?? 'Check the paperwork rows.');
      return;
    }
    try {
      await saveMutation.mutateAsync({ key: 'paperwork_kinds', value: parsed.data });
      setKinds(parsed.data.map((k) => ({ ...k })));
      setSavedKindCodes(new Set(parsed.data.map((k) => k.code)));
      setKindsDirty(false);
      toast.success('Saved.');
    } catch (err) {
      handleApiError(err, {
        onRuleError: (msg) => setKindsError(msg),
        onFieldErrors: (fields) => setKindsError(Object.values(fields)[0] ?? null),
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
        fee_learning_licence_paise: 0,
        fee_learning_paise: 0,
        fee_licence_only_paise: 0,
        extra_class_fee_paise: 0,
        retest_fee_paise: 0,
        reissue_fee_paise: 0,
        active: true,
      },
    ]);
    setClassesDirty(true);
  }

  async function handleQrFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setQrError(null);

    if (!ALLOWED_QR_TYPES.has(file.type)) {
      setQrError('Use a picture (JPG, PNG, WebP).');
      if (qrInputRef.current) qrInputRef.current.value = '';
      return;
    }
    if (file.size > MAX_QR_BYTES) {
      setQrError('The file is larger than 5 MB.');
      if (qrInputRef.current) qrInputRef.current.value = '';
      return;
    }

    setQrUploading(true);
    try {
      const processed = await compressImage(file);
      const uploaded = await api.epFile01(processed, 'payment_qr', file.name);
      await saveMutation.mutateAsync({
        key: 'payment_qr',
        value: { file_key: uploaded.key },
      });
      toast.success('UPI QR saved.');
    } catch (err) {
      if (err instanceof ApiError) {
        handleApiError(err, {
          ruleMessages: {
            FILE_TYPE: 'Use a picture (JPG, PNG, WebP).',
            FILE_TOO_LARGE: 'The file is larger than 5 MB.',
          },
          onRuleError: setQrError,
        });
      } else {
        setQrError('Could not upload the UPI QR. Try again.');
      }
    } finally {
      setQrUploading(false);
      if (qrInputRef.current) qrInputRef.current.value = '';
    }
  }

  async function handleRemoveQr() {
    setQrError(null);
    try {
      await saveMutation.mutateAsync({
        key: 'payment_qr',
        value: { file_key: null },
      });
      toast.success('UPI QR removed.');
    } catch (err) {
      handleApiError(err);
    }
  }

  const hasQr = Boolean(settingsQuery.data?.payment_qr?.file_key);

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
          <CardTitle as="h2">Classes for new students who take classes</CardTitle>
        </CardHeader>
        <CardBody className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <Input
              type="number"
              min={1}
              max={100}
              label="Road classes"
              value={String(defaults.road_classes)}
              disabled={!canEditDefaults}
              onChange={(e) => {
                setDefaults((d) => ({ ...d, road_classes: Number(e.target.value) }));
                setDefaultsDirty(true);
              }}
              error={defaultsErrors.road_classes}
            />
            <Input
              type="number"
              min={0}
              max={100}
              label="Ground classes"
              help="H and 8 tracks"
              value={String(defaults.ground_classes)}
              disabled={!canEditDefaults}
              onChange={(e) => {
                setDefaults((d) => ({ ...d, ground_classes: Number(e.target.value) }));
                setDefaultsDirty(true);
              }}
              error={defaultsErrors.ground_classes}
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
            Applies to students enrolled from now on. Existing students keep their own classes.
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
            The three fees are the standard fees of a new student (a discount is given on the student).
            0 means that type is not offered for this class. Extra class fee is for one extra class
            of a student who takes classes. Retest fee and reissue fee are added to a student's fee from
            the student's page. Rows are never deleted, only switched off.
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
                      label="Learning + Licence fee"
                      value={row.fee_learning_licence_paise}
                      disabled={!canEditClasses}
                      onChange={(p) => updateClassRow(idx, { fee_learning_licence_paise: p ?? 0 })}
                    />
                    <MoneyField
                      label="Learning fee"
                      value={row.fee_learning_paise}
                      disabled={!canEditClasses}
                      onChange={(p) => updateClassRow(idx, { fee_learning_paise: p ?? 0 })}
                    />
                    <MoneyField
                      label="Licence Only fee"
                      value={row.fee_licence_only_paise}
                      disabled={!canEditClasses}
                      onChange={(p) => updateClassRow(idx, { fee_licence_only_paise: p ?? 0 })}
                    />
                    <MoneyField
                      label="Extra class fee"
                      help="For one extra class of a student who takes classes"
                      value={row.extra_class_fee_paise}
                      disabled={!canEditClasses}
                      onChange={(p) => updateClassRow(idx, { extra_class_fee_paise: p ?? 0 })}
                    />
                    <MoneyField
                      label="Retest fee"
                      help="A driving test taken again after a failed one"
                      value={row.retest_fee_paise ?? 0}
                      disabled={!canEditClasses}
                      onChange={(p) => updateClassRow(idx, { retest_fee_paise: p ?? 0 })}
                    />
                    <MoneyField
                      label="Reissue fee"
                      help="A new learner's licence after the old one expired"
                      value={row.reissue_fee_paise ?? 0}
                      disabled={!canEditClasses}
                      onChange={(p) => updateClassRow(idx, { reissue_fee_paise: p ?? 0 })}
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
            <div className="min-w-0 max-w-full overflow-x-auto">
              <table className="w-full min-w-[1100px] table-fixed border-collapse">
                <colgroup>
                  <col className="w-[125px]" />
                  <col className="w-[185px]" />
                  <col className="w-[120px]" />
                  <col className="w-[120px]" />
                  <col className="w-[120px]" />
                  <col className="w-[120px]" />
                  <col className="w-[120px]" />
                  <col className="w-[120px]" />
                  <col className="w-[70px]" />
                </colgroup>
                <thead>
                  <tr className="border-b border-border text-left text-[12px] font-bold uppercase tracking-[0.04em] text-text-secondary">
                    <th className="py-2 pr-2">Code</th>
                    <th className="py-2 pr-2">Label</th>
                    <th className="py-2 pr-2">Learning + Licence</th>
                    <th className="py-2 pr-2">Learning</th>
                    <th className="py-2 pr-2">Licence Only</th>
                    <th className="py-2 pr-2">Extra class fee</th>
                    <th className="py-2 pr-2">Retest fee</th>
                    <th className="py-2 pr-2">Reissue fee</th>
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
                            aria-label={`Learning + Licence fee row ${idx + 1}`}
                            wrapperClassName="w-full min-w-0"
                            value={row.fee_learning_licence_paise}
                            disabled={!canEditClasses}
                            onChange={(p) =>
                              updateClassRow(idx, { fee_learning_licence_paise: p ?? 0 })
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
                            aria-label={`Extra class fee row ${idx + 1}`}
                            wrapperClassName="w-full min-w-0"
                            value={row.extra_class_fee_paise}
                            disabled={!canEditClasses}
                            onChange={(p) =>
                              updateClassRow(idx, { extra_class_fee_paise: p ?? 0 })
                            }
                          />
                        </td>
                        <td className="py-3 pr-2 align-top">
                          <MoneyField
                            aria-label={`Retest fee row ${idx + 1}`}
                            wrapperClassName="w-full min-w-0"
                            value={row.retest_fee_paise ?? 0}
                            disabled={!canEditClasses}
                            onChange={(p) => updateClassRow(idx, { retest_fee_paise: p ?? 0 })}
                          />
                        </td>
                        <td className="py-3 pr-2 align-top">
                          <MoneyField
                            aria-label={`Reissue fee row ${idx + 1}`}
                            wrapperClassName="w-full min-w-0"
                            value={row.reissue_fee_paise ?? 0}
                            disabled={!canEditClasses}
                            onChange={(p) => updateClassRow(idx, { reissue_fee_paise: p ?? 0 })}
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

      {/* 4. UPI QR code (D-073) */}
      <Card>
        <CardHeader>
          <CardTitle as="h2">UPI QR code</CardTitle>
        </CardHeader>
        <CardBody className="space-y-4">
          {qrError && (
            <div
              role="alert"
              className="rounded-sm border border-red-border bg-red-soft px-3 py-2 text-[13px] font-medium text-danger-text"
            >
              {qrError}
            </div>
          )}

          {hasQr ? (
            <div className="flex justify-start">
              <PaymentQr slug={slug} width={240} />
            </div>
          ) : (
            <p className="text-[14px] text-text-secondary">
              No QR code yet. Upload your UPI QR picture to show it when a fee is paid by UPI.
            </p>
          )}

          {canEditQr && (
            <div className="flex flex-wrap gap-2">
              <input
                ref={qrInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                aria-label="Choose UPI QR image"
                className="hidden"
                onChange={(e) => void handleQrFileChange(e)}
              />
              <Button
                variant="secondary"
                loading={qrUploading}
                disabled={isOffline || saveMutation.isPending}
                onClick={() => qrInputRef.current?.click()}
              >
                {hasQr ? 'Replace' : 'Upload'}
              </Button>
              {hasQr && (
                <Button
                  variant="danger-outline"
                  disabled={isOffline || qrUploading || saveMutation.isPending}
                  onClick={() => setRemoveQrOpen(true)}
                >
                  Remove
                </Button>
              )}
            </div>
          )}
        </CardBody>
      </Card>

      {/* 5. Vehicles (D-110) */}
      <ListEditorCard
        title="Vehicles"
        addLabel="Add vehicle"
        rowName="vehicle"
        note="These are the vehicles the Vehicle In-charge can choose in the vehicle log."
        emptyText="No vehicles yet."
        rows={vehicles}
        columns={VEHICLE_COLUMNS}
        isSaved={(row) => savedVehicleNos.has(row.vehicle_no)}
        canEdit={canEditVehicles}
        error={vehiclesError}
        saving={saveMutation.isPending && saveMutation.variables?.key === 'vehicles'}
        saveDisabled={isOffline}
        onChange={(rows) => {
          setVehicles(rows);
          setVehiclesDirty(true);
        }}
        onAdd={() => {
          setVehicles((prev) => [...prev, { vehicle_no: '', label: '', fuel: 'petrol', active: true }]);
          setVehiclesDirty(true);
        }}
        onSave={() => void saveVehicles()}
      />

      {/* 6. Paperwork kinds and fees (D-108) */}
      <ListEditorCard
        title="Paperwork kinds and fees"
        addLabel="Add kind"
        rowName="kind"
        rows={kinds}
        columns={KIND_COLUMNS}
        isSaved={(row) => savedKindCodes.has(row.code)}
        canEdit={canEditKinds}
        error={kindsError}
        saving={saveMutation.isPending && saveMutation.variables?.key === 'paperwork_kinds'}
        saveDisabled={isOffline}
        onChange={(rows) => {
          setKinds(rows);
          setKindsDirty(true);
        }}
        onAdd={() => {
          setKinds((prev) => [...prev, { code: '', label: '', fee_paise: 0, active: true }]);
          setKindsDirty(true);
        }}
        onSave={() => void saveKinds()}
      />

      {role === 'super_admin' && (
        <p className="text-[14px] text-text-secondary">
          Looking for reminder times or group naming rules?{' '}
          <Link to={`/b/${slug}/whatsapp/settings`} className="font-semibold text-red hover:underline">
            WhatsApp automation settings
          </Link>
        </p>
      )}

      <ConfirmDialog
        open={removeQrOpen}
        onOpenChange={setRemoveQrOpen}
        title="Remove the UPI QR?"
        consequence="It will no longer be shown when UPI is chosen."
        confirmLabel="Remove"
        confirmVariant="danger-outline"
        onConfirm={() => void handleRemoveQr()}
      />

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
