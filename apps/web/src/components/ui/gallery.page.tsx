import { formatINR } from '@pulikkal/shared/money';
import { TEMPLATE_DEFAULTS } from '@pulikkal/shared/template-defaults';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Clock,
  Inbox,
  IndianRupee,
  MessageCircle,
  Pencil,
  Plus,
  Search,
  Send,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { useReduceMotion } from '../motion/MotionProvider';
import { Avatar } from './Avatar';
import { Badge } from './Badge';
import {
  ATTENDANCE_STATUS_BADGE,
  CATEGORY_BADGE,
  CLASS_STATUS_BADGE,
  DUES_FLAG_BADGE,
  GROUP_STATUS_BADGE,
  OUTBOX_STATUS_BADGE,
  PAYMENT_STATUS_BADGE,
  SAFETY_STATUS_BADGE,
  SENDER_STATUS_BADGE,
  STAGE_BADGE,
  STUDENT_FLAG_BADGE,
} from './badge-tones';
import { Button, ButtonGroup, type ButtonSize, type ButtonVariant } from './Button';
import { Card, CardBody, CardHeader, CardTitle } from './Card';
import { Checkbox } from './Checkbox';
import { DateField } from './DateField';
import { EmptyState } from './EmptyState';
import { GalleryPart2Section } from './gallery-part2.section';
import { IconButton } from './IconButton';
import { Input } from './Input';
import { LPlate } from './LPlate';
import { MoneyField } from './MoneyField';
import { PhoneField } from './PhoneField';
import { SegmentedControl } from './SegmentedControl';
import { Select, type SelectOption } from './Select';
import { Skeleton } from './Skeleton';
import { StatCard } from './StatCard';
import { Switch } from './Switch';
import { Textarea } from './Textarea';

const BUTTON_VARIANTS: ButtonVariant[] = [
  'primary',
  'dark',
  'secondary',
  'ghost',
  'danger-outline',
  'whatsapp',
];
const BUTTON_SIZES: ButtonSize[] = ['sm', 'md', 'lg'];

const SAMPLE_STUDENTS: SelectOption[] = [
  { value: 'a01', label: 'Ameer Khan', description: 'PLK-001 · 98470 55001' },
  { value: 'a02', label: 'Ananya Menon', description: 'PLK-002 · 98470 55002' },
  { value: 'a03', label: 'Basil Joseph', description: 'PLK-003 · 98470 55003' },
  { value: 'a04', label: 'Deepa Nair', description: 'PLK-004 · 98470 55004' },
  { value: 'a05', label: 'Fathima Beevi', description: 'PLK-005 · 98470 55005' },
  {
    value: 'a06',
    label: 'Thiruvananthapuram Ramachandran Subramanian',
    description: 'PLK-006 · 98470 55006',
  },
];

const LICENCE_CLASS_OPTIONS: SelectOption[] = [
  { value: 'lmv', label: 'LMV — Light Motor Vehicle' },
  { value: 'mcwg', label: 'MCWG — Motorcycle with gear' },
  { value: 'mcwog', label: 'MCWOG — Scooter' },
  { value: 'lmv_mcwg', label: 'LMV + MCWG' },
];

/**
 * Developer gallery for Stage F04 (design system, part 1).
 * Route: /dev/components (dev and mock mode only, docs/17 §3).
 */
export function ComponentsGalleryPage() {
  const { reduceMotion, setReduceMotion } = useReduceMotion();

  // Button interactive demos
  const [loadingDemo, setLoadingDemo] = useState(false);
  const [loadingClicks, setLoadingClicks] = useState(0);
  const [successDemo, setSuccessDemo] = useState(false);

  // Fields interactive demos
  const [clearableText, setClearableText] = useState('Ameer Khan');
  const [nativeSelect, setNativeSelect] = useState('lmv');
  const [searchSelect, setSearchSelect] = useState('a02');
  const [dateVal, setDateVal] = useState('2026-12-20');
  const [monthVal, setMonthVal] = useState('2026-12');
  const [timeVal, setTimeVal] = useState('09:30');
  const [moneyPaise, setMoneyPaise] = useState<number | null>(500000);
  const [phoneVal, setPhoneVal] = useState('9847055000');
  const [noteVal, setNoteVal] = useState('');
  const [mlText, setMlText] = useState<string>(TEMPLATE_DEFAULTS.welcome);
  const [checkedA, setCheckedA] = useState(true);
  const [checkedB, setCheckedB] = useState(false);
  const [switchA, setSwitchA] = useState(true);
  const [switchB, setSwitchB] = useState(false);
  const [segmentVal, setSegmentVal] = useState('cash');
  const [attendanceVal, setAttendanceVal] = useState('');
  const [chips, setChips] = useState(['Learning', 'Test soon', 'LMV']);
  const [activeChip, setActiveChip] = useState('All');
  const [skeletonKey, setSkeletonKey] = useState(0);

  const loadingTimerRef = useRef<number | null>(null);
  const successTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (loadingTimerRef.current !== null) window.clearTimeout(loadingTimerRef.current);
      if (successTimerRef.current !== null) window.clearTimeout(successTimerRef.current);
    };
  }, []);

  function triggerLoading() {
    setLoadingClicks((c) => c + 1);
    setLoadingDemo(true);
    if (loadingTimerRef.current !== null) window.clearTimeout(loadingTimerRef.current);
    loadingTimerRef.current = window.setTimeout(() => {
      setLoadingDemo(false);
    }, 1800);
  }

  function triggerSuccess() {
    setSuccessDemo(false);
    if (successTimerRef.current !== null) window.clearTimeout(successTimerRef.current);
    successTimerRef.current = window.setTimeout(() => setSuccessDemo(true), 10);
  }

  return (
    <main className="min-h-screen bg-bg px-4 py-6 text-text md:px-6 xl:px-8">
      <div className="mx-auto max-w-[1440px] space-y-6">
        <header className="flex flex-col gap-4 border-b border-border pb-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[12px] font-semibold uppercase tracking-[0.04em] text-text-secondary">
              Pulikkal Motor Driving School · Design system (parts 1 &amp; 2)
            </p>
            <h1 className="mt-1 font-display text-[24px] font-bold uppercase leading-[1.15] tracking-[0.02em] text-text md:text-[28px]">
              Component gallery
            </h1>
            <p className="mt-1 text-[14px] text-text-secondary">
              Every button, field, badge, card, dialog, table, ring, gauge, WhatsApp preview, and QR code in all variants and states.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <Card variant="compact" className="px-4 py-2">
              <Switch
                label="Reduce animations"
                checked={reduceMotion}
                onCheckedChange={setReduceMotion}
                stateLabels={['Off', 'On']}
              />
            </Card>
            <Link
              to="/dev/motion"
              className="inline-flex min-h-[44px] items-center rounded-[2px] text-[14px] font-semibold text-red underline md:min-h-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black"
            >
              Motion gallery
            </Link>
          </div>
        </header>

        {/* CMP-Button */}
        <section aria-labelledby="sec-buttons" className="space-y-4">
          <h2 id="sec-buttons" className="font-display text-[18px] font-semibold leading-[1.2] md:text-[20px]">
            Buttons (CMP-Button)
          </h2>
          <Card>
            <CardHeader>
              <CardTitle>All 6 variants × 3 sizes</CardTitle>
            </CardHeader>
            <CardBody className="space-y-4">
              {BUTTON_VARIANTS.map((variant) => (
                <div key={variant} className="flex flex-wrap items-center gap-2">
                  <span className="w-full text-[12px] font-semibold text-text-muted sm:w-32">
                    {variant}
                  </span>
                  {BUTTON_SIZES.map((size) => (
                    <Button
                      key={size}
                      variant={variant}
                      size={size}
                      icon={
                        variant === 'whatsapp' ? (
                          <MessageCircle className="h-full w-full" />
                        ) : variant === 'danger-outline' ? (
                          <Ban className="h-full w-full" />
                        ) : (
                          <Plus className="h-full w-full" />
                        )
                      }
                    >
                      {variant === 'primary'
                        ? `Add (${size})`
                        : variant === 'whatsapp'
                          ? `Send (${size})`
                          : `${variant} (${size})`}
                    </Button>
                  ))}
                  <Button
                    variant={variant}
                    size="md"
                    disabled
                    title="Disabled example for gallery review"
                  >
                    Disabled
                  </Button>
                </div>
              ))}

              <div className="border-t border-border pt-4">
                <p className="mb-3 text-[13px] font-semibold text-text">
                  Interactive loading (width-locked, disables siblings) &amp; success check (800 ms)
                </p>
                <div className="flex flex-wrap items-center gap-4">
                  <ButtonGroup>
                    <Button variant="secondary" size="md">
                      Go back
                    </Button>
                    <Button
                      variant="primary"
                      size="md"
                      icon={<Send className="h-full w-full" />}
                      loading={loadingDemo}
                      onClick={triggerLoading}
                    >
                      Save payment
                    </Button>
                  </ButtonGroup>
                  <Button
                    variant="dark"
                    size="md"
                    icon={<CheckCircle2 className="h-full w-full" />}
                    success={successDemo}
                    onSuccessComplete={() => setSuccessDemo(false)}
                    onClick={triggerSuccess}
                  >
                    Mark +1 class
                  </Button>
                  <Button variant="secondary" size="sm" compactOnPhone>
                    Compact phone action
                  </Button>
                  <span className="tabular text-[12px] text-text-muted">
                    Loading button clicks accepted: {loadingClicks}
                  </span>
                </div>
              </div>

              <div className="border-t border-border pt-4">
                <p className="mb-3 text-[13px] font-semibold text-text">Long label &amp; full width</p>
                <div className="max-w-sm">
                  <Button variant="secondary" fullWidth className="h-auto min-h-12 whitespace-normal py-2 text-center">
                    Send Road Safety Class reminder to all invited students
                  </Button>
                </div>
              </div>
            </CardBody>
          </Card>
        </section>

        {/* CMP-IconButton */}
        <section aria-labelledby="sec-icon-buttons" className="space-y-4">
          <h2 id="sec-icon-buttons" className="font-display text-[18px] font-semibold leading-[1.2] md:text-[20px]">
            Icon buttons (CMP-IconButton)
          </h2>
          <Card>
            <CardBody className="flex flex-wrap items-center gap-3">
              {(['ghost', 'secondary', 'dark'] as const).map((variant) =>
                BUTTON_SIZES.map((size) => (
                  <IconButton
                    key={`${variant}-${size}`}
                    variant={variant}
                    size={size}
                    aria-label={`${variant} edit (${size})`}
                    icon={<Pencil className="h-full w-full" />}
                  />
                )),
              )}
              <IconButton
                variant="secondary"
                size="md"
                disabled
                aria-label="Delete disabled"
                title="Cannot delete while archived"
                icon={<Trash2 className="h-full w-full" />}
              />
            </CardBody>
          </Card>
        </section>

        {/* Fields & controls */}
        <section aria-labelledby="sec-fields" className="space-y-4">
          <h2 id="sec-fields" className="font-display text-[18px] font-semibold leading-[1.2] md:text-[20px]">
            Fields and controls
          </h2>
          <Card>
            <CardBody className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Input
                label="Student name"
                required
                placeholder="Enter full name"
                help="As printed on the learner's application."
                maxLength={80}
              />
              <Input
                label="Search students"
                leadingIcon={<Search className="h-4 w-4" />}
                clearable
                value={clearableText}
                onChange={(e) => setClearableText(e.target.value)}
                onClear={() => setClearableText('')}
                placeholder="Name, code or phone"
              />
              <Input
                label="Email (error state)"
                required
                defaultValue="not-an-email"
                error="Enter a valid email address such as staff@example.in."
              />
              <Input
                label="Student code (read-only)"
                readOnly
                value="PLK-042"
                help="Assigned automatically when saved."
              />
              <Input label="Disabled field" disabled value="Cannot edit here" />
              <Select
                label="Licence class (native)"
                required
                value={nativeSelect}
                onChange={setNativeSelect}
                options={LICENCE_CLASS_OPTIONS}
                placeholder="Choose a class"
              />
              <Select
                variant="search"
                label="Choose student (search variant)"
                value={searchSelect}
                onChange={setSearchSelect}
                options={SAMPLE_STUDENTS}
                searchPlaceholder="Type name or code…"
                help="Opens as a full-height sheet on phones."
              />
              <Select
                label="Select (error state)"
                required
                value=""
                onChange={() => undefined}
                options={LICENCE_CLASS_OPTIONS}
                placeholder="Choose a class"
                error="Select a licence class before saving."
              />
              <DateField
                label="Payment date"
                variant="date"
                value={dateVal}
                onChange={setDateVal}
                max="2026-12-31"
              />
              <DateField
                label="Report month"
                variant="month"
                value={monthVal}
                onChange={setMonthVal}
              />
              <DateField
                label="Class time"
                variant="time"
                value={timeVal}
                onChange={setTimeVal}
              />
              <MoneyField
                label="Amount received"
                required
                value={moneyPaise}
                onChange={setMoneyPaise}
                balancePaise={1000000}
                showFullBalanceChip
                showHalfBalanceChip
                help={
                  moneyPaise !== null
                    ? `Integer paise value: ${moneyPaise.toLocaleString('en-IN')} (${formatINR(moneyPaise)})`
                    : 'Enter rupees, e.g. 5000'
                }
              />
              <PhoneField
                label="WhatsApp number"
                required
                value={phoneVal}
                onChange={setPhoneVal}
                help={`Cleaned value: ${phoneVal || '—'}`}
              />
              <MoneyField
                label="Refund amount (error state)"
                value={1200000}
                onChange={() => undefined}
                error="The amount is more than the balance of ₹5,000. Enter ₹5,000 or less."
              />
              <div className="md:col-span-2">
                <Textarea
                  label="Note"
                  value={noteVal}
                  onChange={(e) => setNoteVal(e.target.value)}
                  maxLength={200}
                  placeholder="Optional reason or remark (Ctrl+Enter submits)"
                  help="Auto-grows from 3 to 8 lines."
                />
              </div>
              <div className="md:col-span-2">
                <Textarea
                  variant="ml"
                  label="WhatsApp template (Malayalam)"
                  value={mlText}
                  onChange={(e) => setMlText(e.target.value)}
                  maxLength={1000}
                  help="Uses Noto Sans Malayalam (lazy-loaded), lang=ml, auto-grows 8 to 16 lines."
                />
              </div>
              <div className="space-y-3 border-t border-border pt-4">
                <p className="text-[13px] font-semibold text-text">Checkboxes &amp; switches</p>
                <Checkbox
                  label="Send the welcome message to these students"
                  description="Queued safely inside the same batch."
                  checked={checkedA}
                  onCheckedChange={setCheckedA}
                />
                <Checkbox
                  label="Include duplicates"
                  checked={checkedB}
                  onCheckedChange={setCheckedB}
                />
                <Checkbox
                  label="Required confirmation (error state)"
                  checked={false}
                  onCheckedChange={() => undefined}
                  error="Tick this box to continue."
                />
                <Switch
                  label="Send this message"
                  checked={switchA}
                  onCheckedChange={setSwitchA}
                  stateLabels={['Off', 'On']}
                />
                <Switch
                  label="Do not message"
                  checked={switchB}
                  onCheckedChange={setSwitchB}
                  stateLabels={['Off', 'On']}
                />
              </div>
              <div className="space-y-4 border-t border-border pt-4">
                <div>
                  <p className="mb-2 text-[13px] font-semibold text-text">
                    Segmented control (payment method)
                  </p>
                  <SegmentedControl
                    aria-label="Payment method"
                    value={segmentVal}
                    onChange={setSegmentVal}
                    options={[
                      { value: 'cash', label: 'Cash' },
                      { value: 'upi', label: 'UPI' },
                      { value: 'bank', label: 'Bank' },
                      { value: 'other', label: 'Other' },
                    ]}
                  />
                </div>
                <div>
                  <p className="mb-2 text-[13px] font-semibold text-text">
                    Segmented control (starts unselected — attendance)
                  </p>
                  <SegmentedControl
                    aria-label="Attendance status"
                    value={attendanceVal}
                    onChange={setAttendanceVal}
                    allowDeselect
                    options={[
                      { value: 'present', label: 'Present' },
                      { value: 'absent', label: 'Absent' },
                    ]}
                  />
                </div>
              </div>
            </CardBody>
          </Card>
        </section>

        {/* Badges, Chips & L-Plate */}
        <section aria-labelledby="sec-badges" className="space-y-4">
          <h2 id="sec-badges" className="font-display text-[18px] font-semibold leading-[1.2] md:text-[20px]">
            Badges, chips &amp; L-plates (CMP-Badge, CMP-LPlate)
          </h2>
          <Card>
            <CardBody className="space-y-5">
              <div>
                <p className="mb-2 text-[13px] font-semibold text-text">Seven tones</p>
                <div className="flex flex-wrap gap-2">
                  <Badge tone="neutral" dot>
                    Neutral
                  </Badge>
                  <Badge tone="success" dot>
                    Paid
                  </Badge>
                  <Badge tone="warning" dot>
                    Partially paid
                  </Badge>
                  <Badge tone="info" dot>
                    In progress
                  </Badge>
                  <Badge tone="danger" dot>
                    Pending
                  </Badge>
                  <Badge tone="dark" dot>
                    Test on 27 Dec
                  </Badge>
                  <Badge tone="whatsapp" icon={<MessageCircle className="h-3 w-3" />}>
                    Sent
                  </Badge>
                </div>
              </div>

              <div>
                <p className="mb-2 text-[13px] font-semibold text-text">Interactive &amp; removable chips</p>
                <div className="flex flex-wrap gap-2">
                  {['All', 'Learning', 'Licence Only'].map((item) => (
                    <Badge
                      key={item}
                      variant="chip"
                      active={activeChip === item}
                      onClick={() => setActiveChip(item)}
                    >
                      {item}
                    </Badge>
                  ))}
                  {chips.map((item) => (
                    <Badge
                      key={`rm-${item}`}
                      variant="chip"
                      tone="info"
                      onRemove={() => setChips((prev) => prev.filter((x) => x !== item))}
                    >
                      {item}
                    </Badge>
                  ))}
                </div>
              </div>

              <div>
                <p className="mb-2 text-[13px] font-semibold text-text">
                  Shared tone map sample (docs/07 §8)
                </p>
                <div className="flex flex-wrap gap-2">
                  {[
                    ...Object.values(PAYMENT_STATUS_BADGE),
                    ...Object.values(CLASS_STATUS_BADGE),
                    ...Object.values(CATEGORY_BADGE),
                    ...Object.values(STAGE_BADGE),
                    ...Object.values(DUES_FLAG_BADGE),
                    ...Object.values(STUDENT_FLAG_BADGE),
                    ...Object.values(OUTBOX_STATUS_BADGE),
                    ...Object.values(SENDER_STATUS_BADGE),
                    ...Object.values(GROUP_STATUS_BADGE),
                    ...Object.values(ATTENDANCE_STATUS_BADGE),
                    ...Object.values(SAFETY_STATUS_BADGE),
                  ].map((b, i) => (
                    <Badge key={`${b.label}-${i}`} tone={b.tone}>
                      {b.label}
                    </Badge>
                  ))}
                </div>
              </div>

              <div>
                <p className="mb-2 text-[13px] font-semibold text-text">CMP-LPlate (16 / 20 / 28 px)</p>
                <div className="flex flex-wrap items-center gap-4">
                  <div className="flex items-center gap-2">
                    <LPlate size={16} />
                    <LPlate size={20} />
                    <LPlate size={28} />
                    <span className="text-[13px] text-text-secondary">Learning</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <LPlate size={16} variant="licence" />
                    <LPlate size={20} variant="licence" />
                    <LPlate size={28} variant="licence" />
                    <span className="text-[13px] text-text-secondary">Licence Only</span>
                  </div>
                </div>
              </div>
            </CardBody>
          </Card>
        </section>

        {/* StatCards & Cards */}
        <section aria-labelledby="sec-cards" className="space-y-4">
          <h2 id="sec-cards" className="font-display text-[18px] font-semibold leading-[1.2] md:text-[20px]">
            Cards, stat cards &amp; avatars (CMP-Card, CMP-StatCard, CMP-Avatar)
          </h2>
          <div className="grid grid-cols-2 gap-3 md:gap-4 xl:grid-cols-4">
            <StatCard
              label="Fee income"
              value={12500000}
              roundTo={100}
              formatter={(n) => formatINR(n)}
              icon={<IndianRupee className="h-5 w-5" />}
              deltaText="12% more than last month"
              deltaTone="positive"
              deltaDirection="up"
            />
            <StatCard
              label="Pending dues"
              value={100000000}
              roundTo={100}
              formatter={(n) => formatINR(n)}
              icon={<Clock className="h-5 w-5" />}
              deltaText="3 tests in the next 7 days"
              deltaTone="negative"
              deltaDirection="down"
            />
            <StatCard
              label="Active students"
              value={142}
              icon={<Users className="h-5 w-5" />}
              deltaText="8 joined this month"
              deltaTone="positive"
              deltaDirection="up"
            />
            <StatCard
              dark
              label="Collection this month"
              value={84}
              formatter={(n) => `${n}%`}
              icon={<AlertTriangle className="h-5 w-5" />}
              deltaText="On track for December"
              deltaDirection="up"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <Card variant="default">
              <CardHeader action={<Button size="sm" variant="ghost">View</Button>}>
                <CardTitle>Default card</CardTitle>
              </CardHeader>
              <CardBody>
                <p className="text-[14px] text-text-secondary">
                  Standard 20 px body padding with white surface and subtle border.
                </p>
              </CardBody>
            </Card>
            <Card variant="compact">
              <CardBody compact>
                <p className="text-[15px] font-bold text-text">Compact card</p>
                <p className="mt-1 text-[14px] text-text-secondary">
                  Tighter 14 × 16 px padding for dense lists and mobile cards.
                </p>
              </CardBody>
            </Card>
            <Card variant="interactive" to="/dev/motion">
              <CardBody>
                <p className="text-[15px] font-bold text-text">Interactive card</p>
                <p className="mt-1 text-[14px] text-text-secondary">
                  Lifts 2 px on desktop hover only; opens the motion gallery.
                </p>
              </CardBody>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Avatars (24 / 32 / 52 px)</CardTitle>
            </CardHeader>
            <CardBody className="flex flex-wrap items-center gap-4">
              <Avatar name="Priya Nair" size={24} />
              <Avatar name="Arun Kumar" size={32} />
              <Avatar name="Thiruvananthapuram Ramachandran Subramanian" size={52} />
            </CardBody>
          </Card>
        </section>

        {/* Skeleton & EmptyState */}
        <section aria-labelledby="sec-states" className="space-y-4">
          <h2 id="sec-states" className="font-display text-[18px] font-semibold leading-[1.2] md:text-[20px]">
            Skeleton &amp; empty state (CMP-Skeleton, CMP-EmptyState)
          </h2>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader
                action={
                  <Button size="sm" variant="secondary" onClick={() => setSkeletonKey((k) => k + 1)}>
                    Replay delay
                  </Button>
                }
              >
                <CardTitle>Skeleton (150 ms delay before appearing)</CardTitle>
              </CardHeader>
              <CardBody className="space-y-5" key={skeletonKey}>
                <Skeleton shape="text" />
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Skeleton shape="stat" />
                  <div className="flex items-center justify-center rounded-md border border-border p-5">
                    <Skeleton shape="ring" />
                  </div>
                </div>
                <Skeleton shape="table" />
              </CardBody>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Empty state</CardTitle>
              </CardHeader>
              <CardBody>
                <EmptyState
                  icon={<Inbox />}
                  message="No students match these filters. Clear the filters or add a new student to get started."
                  primaryAction={{
                    label: 'Add student',
                    icon: <UserPlus className="h-full w-full" />,
                    onClick: () => undefined,
                  }}
                  secondaryAction={{
                    label: 'Clear filters',
                    onClick: () => undefined,
                  }}
                />
              </CardBody>
            </Card>
          </div>
        </section>

        {/* Long content stress test */}
        <section aria-labelledby="sec-stress" className="space-y-4">
          <h2 id="sec-stress" className="font-display text-[18px] font-semibold leading-[1.2] md:text-[20px]">
            Long-text stress test (T-UI-04)
          </h2>
          <Card>
            <CardBody className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <Avatar name="Thiruvananthapuram Ramachandran Subramanian" size={32} />
                  <LPlate size={20} />
                  <span className="min-w-0 break-words text-[15px] font-bold text-text">
                    Thiruvananthapuram Ramachandran Subramanian
                  </span>
                </div>
                <span className="tabular text-[18px] font-bold text-text">{formatINR(100000000)}</span>
              </div>
              <p lang="ml" className="whitespace-pre-wrap font-ml text-[14px] leading-[1.7] text-text-secondary">
                {TEMPLATE_DEFAULTS.welcome}
              </p>
            </CardBody>
          </Card>
        </section>

        {/* Stage F05 components */}
        <GalleryPart2Section />
      </div>
    </main>
  );
}
