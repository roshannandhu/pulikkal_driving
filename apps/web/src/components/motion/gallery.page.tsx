import { formatINR } from '@pulikkal/shared/money';
import { TEMPLATE_DEFAULTS } from '@pulikkal/shared/template-defaults';
import { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { Link } from 'react-router';
import '../../styles/malayalam-font.css';
import { ClassTick } from './ClassTick';
import { CountUp } from './CountUp';
import { useChartAnimationActive, useDashboardAnimationKey } from './DashboardMotion';
import { LaneBackground } from './LaneBackground';
import { LoginIntro } from './LoginIntro';
import { useReduceMotion } from './MotionProvider';
import { PageTransition } from './PageTransition';
import { PaymentSaved } from './PaymentSaved';
import { RowHighlight } from './RowHighlight';
import { ShinyText } from './ShinyText';
import { SpotlightCard } from './SpotlightCard';
import { Stagger } from './Stagger';
import { SuccessCheck } from './SuccessCheck';

function ReplayButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex min-h-[44px] items-center gap-2 rounded-sm border border-border-strong bg-surface px-3 text-[13px] font-semibold text-text hover:border-black hover:bg-subtle md:min-h-[32px]"
    >
      <RotateCcw className="h-4 w-4" aria-hidden="true" />
      {label}
    </button>
  );
}

export function MotionGalleryPage() {
  const { reduceMotion, userSetting, setReduceMotion } = useReduceMotion();
  const [pageKey, setPageKey] = useState(0);
  const [staggerKey, setStaggerKey] = useState(0);
  const [highlightActive, setHighlightActive] = useState(false);
  const [checkKey, setCheckKey] = useState(0);
  const [countKey, setCountKey] = useState(0);
  const [loginKey, setLoginKey] = useState(0);

  // Stage F06 interactive demos
  const totalClasses = 25;
  const [classesDone, setClassesDone] = useState(12);
  const [classDir, setClassDir] = useState<'up' | 'down' | null>(null);
  const [classNotice, setClassNotice] = useState<string>('');
  const [classError, setClassError] = useState<string>('');
  const [courseDoneFlag, setCourseDoneFlag] = useState(false);

  const [paymentDone, setPaymentDone] = useState(false);

  const [dashMonth, setDashMonth] = useState<'2026-12' | '2026-11'>('2026-12');
  const [refetchBonus, setRefetchBonus] = useState(0);
  const dashAnim = useDashboardAnimationKey(dashMonth);
  const chartAnimActive = useChartAnimationActive();
  const dashIncomePaise = (dashMonth === '2026-12' ? 12500000 : 9800000) + refetchBonus;

  return (
    <div className="min-h-screen bg-bg text-text">
      <header className="sticky top-0 z-(--z-topbar) border-b border-border bg-black text-white">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 md:px-6">
          <div className="flex items-center gap-3">
            <img
              src="/brand/logo-64.webp"
              alt="Pulikkal Motor Driving School logo"
              width={32}
              height={32}
              className="h-8 w-8 rounded-full object-cover"
            />
            <div>
              <h1 className="font-display text-lg font-bold uppercase tracking-[0.02em] leading-none md:text-xl">
                Motion gallery
              </h1>
              <p className="text-xs text-text-on-black">
                Stages F03 &amp; F06 · /dev/motion ·{' '}
                <Link to="/dev/components" className="underline hover:text-white">
                  Component gallery
                </Link>
              </p>
            </div>
          </div>

          <label className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-sm bg-charcoal px-3 text-sm font-medium text-white md:min-h-[36px]">
            <span>Reduce animations</span>
            <input
              type="checkbox"
              checked={userSetting}
              onChange={(e) => setReduceMotion(e.target.checked)}
              aria-label="Reduce animations"
              className="h-4 w-4 accent-red"
            />
          </label>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] space-y-6 px-4 py-6 md:px-6 xl:px-8">
        <section className="rounded-md border border-border bg-surface p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-semibold text-text">
                Brand tokens and fonts
              </h2>
              <p className="mt-1 text-sm text-text-muted">
                Active reduced motion: <strong>{reduceMotion ? 'On' : 'Off'}</strong>
                {userSetting ? ' (in-app switch)' : ''}
              </p>
            </div>
            <div className="flex gap-2">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-sm bg-red text-xs font-semibold text-white">
                Red
              </span>
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-sm bg-black text-xs font-semibold text-white">
                Blk
              </span>
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-sm border border-border-strong bg-white text-xs font-semibold text-text">
                Wht
              </span>
            </div>
          </div>

          <div className="mt-4 grid gap-4 md:grid-cols-3">
            <div className="rounded-sm border border-border bg-subtle p-4">
              <p className="text-xs font-semibold uppercase tracking-[0.04em] text-text-muted">
                Inter (body)
              </p>
              <p className="mt-2 font-sans text-sm text-text">
                Pulikkal Motor Driving School · <span className="tabular">₹10,00,000</span>
              </p>
            </div>
            <div className="rounded-sm border border-border bg-subtle p-4">
              <p className="text-xs font-semibold uppercase tracking-[0.04em] text-text-muted">
                Barlow Condensed (display)
              </p>
              <p className="mt-2 font-display text-[28px] font-bold uppercase leading-tight tracking-[0.02em] text-text">
                25 Classes · 100 Hours
              </p>
            </div>
            <div className="rounded-sm border border-border bg-subtle p-4">
              <p className="text-xs font-semibold uppercase tracking-[0.04em] text-text-muted">
                Noto Sans Malayalam
              </p>
              <p lang="ml" className="mt-2 font-ml text-sm leading-[1.7] text-text">
                {TEMPLATE_DEFAULTS.welcome.split('\n')[0]}
              </p>
            </div>
          </div>
        </section>

        <section className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-md border border-border bg-surface p-5 shadow-xs">
            <div className="mb-4 flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-semibold text-text">M-page</h2>
                <p className="text-xs text-text-muted">150 ms fade + 4 px rise; 80 ms fade when reduced</p>
              </div>
              <ReplayButton label="Replay" onClick={() => setPageKey((k) => k + 1)} />
            </div>
            <PageTransition key={pageKey} className="rounded-sm border border-border bg-subtle p-4">
              <p className="text-sm font-medium text-text">Page container entered cleanly.</p>
              <p className="mt-1 text-xs text-text-muted">Clickable from frame zero.</p>
            </PageTransition>
          </div>

          <div className="rounded-md border border-border bg-surface p-5 shadow-xs">
            <div className="mb-4 flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-semibold text-text">M-success-check</h2>
                <p className="text-xs text-text-muted">200 ms spring stroke draw; instant when reduced</p>
              </div>
              <ReplayButton label="Replay" onClick={() => setCheckKey((k) => k + 1)} />
            </div>
            <div className="flex items-center gap-3 rounded-sm border border-success-border bg-success-soft p-4 text-success-text">
              <SuccessCheck key={checkKey} size={22} />
              <span className="text-sm font-semibold">Saved</span>
            </div>
          </div>

          <div className="rounded-md border border-border bg-surface p-5 shadow-xs">
            <div className="mb-4 flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-semibold text-text">M-list-stagger</h2>
                <p className="text-xs text-text-muted">First 8 items, 30 ms apart, 8 px rise</p>
              </div>
              <ReplayButton label="Replay" onClick={() => setStaggerKey((k) => k + 1)} />
            </div>
            <Stagger key={staggerKey} className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {['A01', 'A02', 'A03', 'A04', 'A05', 'A06', 'A07', 'A08'].map((ref) => (
                <div
                  key={ref}
                  className="rounded-sm border border-border bg-subtle px-3 py-2 text-center text-sm font-semibold tabular text-text"
                >
                  {ref}
                </div>
              ))}
            </Stagger>
          </div>

          <div className="rounded-md border border-border bg-surface p-5 shadow-xs">
            <div className="mb-4 flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-semibold text-text">M-row-highlight</h2>
                <p className="text-xs text-text-muted">300 ms hold + 1,200 ms fade; 2 s static when reduced</p>
              </div>
              <ReplayButton
                label="Replay"
                onClick={() => {
                  setHighlightActive(false);
                  window.setTimeout(() => setHighlightActive(true), 20);
                }}
              />
            </div>
            <RowHighlight
              active={highlightActive}
              onComplete={() => setHighlightActive(false)}
              className="rounded-sm border border-border"
            >
              <div className="flex items-center justify-between gap-2 px-4 py-3 text-sm">
                <span className="font-semibold text-text">PLK-00002 · Rahul Kumar</span>
                <span className="tabular font-semibold text-text-secondary">
                  {formatINR(500000)}
                </span>
              </div>
            </RowHighlight>
          </div>

          <div className="rounded-md border border-border bg-surface p-5 shadow-xs">
            <div className="mb-4 flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-semibold text-text">
                  CountUp + SpotlightCard (React Bits)
                </h2>
                <p className="text-xs text-text-muted">600 ms count-up; mouse spotlight on desktop only</p>
              </div>
              <ReplayButton label="Replay" onClick={() => setCountKey((k) => k + 1)} />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <SpotlightCard className="rounded-md border border-border bg-surface p-4 shadow-xs">
                <p className="text-xs font-semibold text-text-muted">Fee income</p>
                <p className="mt-2 font-display text-[32px] font-bold leading-none text-text">
                  <CountUp
                    key={`l-${countKey}`}
                    to={12500000}
                    roundTo={100}
                    formatter={(v) => formatINR(v)}
                  />
                </p>
              </SpotlightCard>
              <SpotlightCard variant="dark" className="rounded-md bg-black p-4 text-white">
                <p className="text-xs font-semibold text-text-on-black">Collection</p>
                <p className="mt-2 font-display text-[32px] font-bold leading-none text-white">
                  <CountUp key={`d-${countKey}`} to={84} formatter={(v) => `${v}%`} />
                </p>
              </SpotlightCard>
            </div>
          </div>

          <div className="rounded-md border border-border bg-surface p-5 shadow-xs">
            <div className="mb-4 flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-semibold text-text">
                  ShinyText (React Bits)
                </h2>
                <p className="text-xs text-text-muted">Subtle shine on the login tagline only</p>
              </div>
            </div>
            <div className="rounded-md bg-black p-6 text-center">
              <ShinyText text="Since 2011" className="text-base font-semibold tracking-wide" />
            </div>
          </div>
        </section>

        {/* Stage F06 Signature Moments */}
        <section className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-md border border-border bg-surface p-5 shadow-xs">
            <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-semibold text-text">
                  M-class-tick + M-course-complete
                </h2>
                <p className="text-xs text-text-muted">
                  Segment draws in 300 ms, Counter rolls, COMPLETED stamp lands at 900 ms total
                </p>
              </div>
              <ReplayButton
                label="Reset 12/25"
                onClick={() => {
                  setClassesDone(12);
                  setClassDir(null);
                  setCourseDoneFlag(false);
                  setClassNotice('');
                  setClassError('');
                }}
              />
            </div>

            <div className="flex flex-col items-center gap-4">
              <ClassTick
                completed={classesDone}
                total={totalClasses}
                size="lg"
                lastDirection={classDir}
                hoursLabel={`${classesDone * 2} h done`}
                remainingLabel={
                  classesDone >= totalClasses
                    ? 'All classes completed'
                    : `${totalClasses - classesDone} ${totalClasses - classesDone === 1 ? 'class' : 'classes'} left`
                }
                completedCourse={courseDoneFlag}
                onCourseCompleteToast={() =>
                  setClassNotice('Course completed! Congratulations toast fired.')
                }
              />

              <div className="flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  disabled={classesDone <= 0}
                  onClick={() => {
                    setClassError('');
                    setCourseDoneFlag(false);
                    setClassDir('down');
                    setClassesDone((c) => Math.max(0, c - 1));
                  }}
                  className="min-h-[48px] min-w-[64px] rounded-sm border border-border-strong bg-surface px-4 text-[15px] font-semibold text-text hover:border-black disabled:opacity-50"
                >
                  −1
                </button>
                <button
                  type="button"
                  disabled={classesDone >= totalClasses}
                  onClick={() => {
                    const next = Math.min(totalClasses, classesDone + 1);
                    setClassError('');
                    setClassDir('up');
                    setClassesDone(next);
                    if (next >= totalClasses) setCourseDoneFlag(true);
                  }}
                  className="min-h-[48px] rounded-sm bg-red px-5 text-[15px] font-semibold text-white hover:bg-red-hover disabled:opacity-50"
                >
                  +1 class
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setClassNotice('');
                    setClassError('Could not save class. Count did not move.');
                  }}
                  className="min-h-[48px] rounded-sm border border-red-border bg-surface px-4 text-[14px] font-semibold text-danger-text hover:bg-red-soft md:min-h-[40px]"
                >
                  Simulate failure
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setClassError('');
                    setClassNotice('');
                    setCourseDoneFlag(false);
                    setClassDir('up');
                    setClassesDone(24);
                  }}
                  className="min-h-[48px] rounded-sm bg-black px-4 text-[14px] font-semibold text-white hover:bg-black-hover md:min-h-[40px]"
                >
                  Jump to 24/25
                </button>
              </div>

              {classError && (
                <p
                  role="alert"
                  className="rounded-sm border border-red-border bg-red-soft px-3 py-2 text-[13px] font-medium text-danger-text"
                >
                  {classError}
                </p>
              )}
              {classNotice && (
                <p
                  role="status"
                  className="rounded-sm border border-success-border bg-success-soft px-3 py-2 text-[13px] font-medium text-success-text"
                >
                  {classNotice}
                </p>
              )}
            </div>
          </div>

          <div className="space-y-4">
            <div className="rounded-md border border-border bg-surface p-5 shadow-xs">
              <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg font-semibold text-text">M-payment-saved</h2>
                  <p className="text-xs text-text-muted">
                    Form fades out, receipt rises, number stamps in, Paid/Balance count &amp; bar grows
                  </p>
                </div>
                <ReplayButton
                  label={paymentDone ? 'Reset form' : 'Replay'}
                  onClick={() => {
                    if (paymentDone) {
                      setPaymentDone(false);
                    } else {
                      setPaymentDone(true);
                    }
                  }}
                />
              </div>

              <PaymentSaved
                saved={paymentDone}
                receiptNo="PLK-R-000142"
                amountPaise={300000}
                oldPaidPaise={500000}
                newPaidPaise={800000}
                oldBalancePaise={500000}
                newBalancePaise={200000}
                totalFeePaise={1000000}
                messageLine="WhatsApp receipt queued for Ameer Khan."
                actions={
                  <button
                    type="button"
                    onClick={() => setPaymentDone(false)}
                    className="min-h-[44px] rounded-sm border border-border-strong bg-surface px-4 text-[14px] font-semibold text-text hover:border-black md:min-h-[36px]"
                  >
                    Record another
                  </button>
                }
                form={
                  <div className="space-y-3 rounded-sm border border-border bg-subtle p-4">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-semibold text-text">Ameer Khan · PLK-001</span>
                      <span className="tabular font-semibold text-danger-text">Balance ₹5,000</span>
                    </div>
                    <p className="tabular text-sm text-text-secondary">
                      Amount: <strong>₹3,000</strong> · UPI
                    </p>
                    <button
                      type="button"
                      onClick={() => setPaymentDone(true)}
                      className="min-h-[48px] w-full rounded-sm bg-red px-5 text-[15px] font-semibold text-white hover:bg-red-hover md:min-h-[40px]"
                    >
                      Save payment
                    </button>
                  </div>
                }
              />
            </div>

            <div className="rounded-md border border-border bg-surface p-5 shadow-xs">
              <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg font-semibold text-text">
                    Dashboard motion (P6-T14)
                  </h2>
                  <p className="text-xs text-text-muted">
                    Counts up on first load &amp; month change, never on background refetch
                  </p>
                </div>
                <span className="rounded-full bg-muted px-2.5 py-1 text-[11px] font-semibold text-text-secondary">
                  Recharts isAnimationActive: {chartAnimActive ? 'true' : 'false'}
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-sm bg-black p-4 text-white">
                <div>
                  <p className="text-xs text-text-on-black">Fee income ({dashMonth})</p>
                  <p className="mt-1 font-display text-[32px] font-bold leading-none tabular">
                    <CountUp
                      key={dashAnim.runKey}
                      to={dashIncomePaise}
                      animate={dashAnim.shouldAnimate}
                      roundTo={100}
                      formatter={(v) => formatINR(v)}
                    />
                  </p>
                  <p className="mt-1 text-[11px] text-text-on-black tabular">
                    runKey: {dashAnim.runKey} · shouldAnimate: {String(dashAnim.shouldAnimate)}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setRefetchBonus(0);
                      setDashMonth((m) => (m === '2026-12' ? '2026-11' : '2026-12'));
                    }}
                    className="min-h-[44px] rounded-sm bg-charcoal px-3 text-[13px] font-semibold text-white hover:bg-red md:min-h-[36px]"
                  >
                    Switch month
                  </button>
                  <button
                    type="button"
                    onClick={() => setRefetchBonus((b) => b + 100000)}
                    className="min-h-[44px] rounded-sm border border-text-on-black/40 px-3 text-[13px] font-semibold text-white hover:bg-charcoal md:min-h-[36px]"
                  >
                    Simulate 60 s background refetch
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="rounded-md border border-border bg-surface p-5 shadow-xs">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-semibold text-text">
                M-lane-bg + M-login-intro
              </h2>
              <p className="text-xs text-text-muted">
                CSS dashed lanes (1 flat lane below 768 px, paused when tab hidden) + 650 ms login intro
              </p>
            </div>
            <ReplayButton label="Replay" onClick={() => setLoginKey((k) => k + 1)} />
          </div>
          <div className="relative flex min-h-[420px] items-center justify-center overflow-hidden rounded-md bg-black p-6">
            <LaneBackground />
            <LoginIntro
              key={loginKey}
              card={
                <div className="rounded-md bg-surface p-5 text-left shadow-lg">
                  <p className="text-sm font-bold text-text">Sign in preview card</p>
                  <p className="mt-1 text-xs text-text-muted">
                    Interactive from the very first frame.
                  </p>
                </div>
              }
            />
          </div>
        </section>
      </main>
    </div>
  );
}
