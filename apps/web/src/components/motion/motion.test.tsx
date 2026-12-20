import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ClassTick } from './ClassTick';
import { CountUp } from './CountUp';
import { Counter } from './Counter';
import { CourseComplete } from './CourseComplete';
import { useChartAnimationActive, useDashboardAnimationKey } from './DashboardMotion';
import { LaneBackground } from './LaneBackground';
import { LoginIntro } from './LoginIntro';
import { MotionProvider, useReduceMotion } from './MotionProvider';
import { PageTransition } from './PageTransition';
import { PaymentSaved } from './PaymentSaved';
import { RowHighlight } from './RowHighlight';
import { ShinyText } from './ShinyText';
import { SpotlightCard } from './SpotlightCard';
import { Stagger } from './Stagger';
import { SuccessCheck } from './SuccessCheck';

function mockMatchMedia(prefersReduced: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
      matches: query.includes('prefers-reduced-motion')
        ? prefersReduced
        : query.includes('hover: hover'),
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }),
  });
}

function ToggleButton() {
  const { userSetting, reduceMotion, setReduceMotion } = useReduceMotion();
  return (
    <button type="button" onClick={() => setReduceMotion(!userSetting)}>
      {reduceMotion ? 'REDUCED' : 'FULL'}
    </button>
  );
}

beforeEach(() => {
  window.localStorage.clear();
  document.documentElement.removeAttribute('data-reduce-motion');
  mockMatchMedia(false);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('motion primitives and T-UI-12 reduced motion', () => {
  it('T-UI-12 switches reduced motion via in-app setting and persists pm.reduceMotion', () => {
    render(
      <MotionProvider>
        <ToggleButton />
        <PageTransition>Page</PageTransition>
        <CountUp to={5000} />
        <ShinyText text="Since 2011" />
        <SpotlightCard>Spot</SpotlightCard>
        <SuccessCheck />
        <LoginIntro card={<div>Card</div>} />
      </MotionProvider>,
    );

    const button = screen.getByRole('button');
    expect(button).toHaveTextContent('FULL');
    expect(document.querySelector('[data-motion="ShinyText"]')).toHaveClass('shiny-text');

    act(() => {
      button.click();
    });

    expect(button).toHaveTextContent('REDUCED');
    expect(window.localStorage.getItem('pm.reduceMotion')).toBe('1');
    expect(document.documentElement.getAttribute('data-reduce-motion')).toBe('true');
    expect(screen.getByText('5,000')).toBeInTheDocument();
    expect(document.querySelector('[data-motion="M-page"]')).toHaveAttribute('data-reduced', 'true');
    const shiny = document.querySelector('[data-motion="ShinyText"]');
    expect(shiny).toHaveAttribute('data-reduced', 'true');
    expect(shiny).not.toHaveClass('shiny-text');
    expect(shiny).toHaveClass('text-text-on-black');
    expect(document.querySelector('[data-motion="M-success-check"]')).toHaveAttribute(
      'data-reduced',
      'true',
    );
    expect(document.querySelector('[data-motion="M-login-intro"]')).toHaveAttribute(
      'data-reduced',
      'true',
    );
  });

  it('T-UI-12 honours system prefers-reduced-motion', () => {
    mockMatchMedia(true);
    render(
      <MotionProvider>
        <CountUp to={125000} />
        <PageTransition>Body</PageTransition>
        <Stagger>
          <span>Item 1</span>
          <span>Item 2</span>
        </Stagger>
      </MotionProvider>,
    );

    expect(screen.getByText('1,25,000')).toBeInTheDocument();
    expect(document.querySelector('[data-motion="M-page"]')).toHaveAttribute('data-reduced', 'true');
    expect(document.querySelector('[data-motion="M-list-stagger"]')).toHaveAttribute(
      'data-reduced',
      'true',
    );
  });

  it('M-count-up respects roundTo=100 for whole rupees while counting and renders exact final value', () => {
    mockMatchMedia(true);
    render(
      <MotionProvider>
        <CountUp
          to={1250050}
          roundTo={100}
          formatter={(paise) => `₹${(paise / 100).toFixed(2)}`}
        />
      </MotionProvider>,
    );
    expect(screen.getByText('₹12500.50')).toBeInTheDocument();
  });

  it('M-list-stagger switches to bulk fade above 50 rows', () => {
    const items = Array.from({ length: 55 }, (_, i) => <span key={i}>Row {i}</span>);
    render(
      <MotionProvider>
        <Stagger>{items}</Stagger>
      </MotionProvider>,
    );
    expect(document.querySelector('[data-motion="M-list-stagger"]')).toHaveAttribute(
      'data-bulk',
      'true',
    );
  });

  it('M-row-highlight clears after 1.5 s normally and 2 s when reduced motion is enabled', () => {
    vi.useFakeTimers();
    const onCompleteNormal = vi.fn();
    const { unmount } = render(
      <MotionProvider>
        <RowHighlight active onComplete={onCompleteNormal}>
          <span>Normal row</span>
        </RowHighlight>
      </MotionProvider>,
    );
    const elNormal = document.querySelector('[data-motion="M-row-highlight"]');
    expect(elNormal).toHaveAttribute('data-highlighted', 'true');
    act(() => {
      vi.advanceTimersByTime(1500);
    });
    expect(elNormal).toHaveAttribute('data-highlighted', 'false');
    expect(onCompleteNormal).toHaveBeenCalledTimes(1);
    unmount();

    mockMatchMedia(true);
    const onCompleteReduced = vi.fn();
    render(
      <MotionProvider>
        <RowHighlight active onComplete={onCompleteReduced}>
          <span>Reduced row</span>
        </RowHighlight>
      </MotionProvider>,
    );

    const el = document.querySelector('[data-motion="M-row-highlight"]');
    expect(el).toHaveAttribute('data-highlighted', 'true');
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(el).toHaveAttribute('data-highlighted', 'false');
    expect(onCompleteReduced).toHaveBeenCalledTimes(1);
  });

  it('SpotlightCard omits spotlight layer under reduced motion and responds to mouse hover', () => {
    const { unmount } = render(
      <MotionProvider>
        <SpotlightCard>
          <span>Card</span>
        </SpotlightCard>
      </MotionProvider>,
    );
    const card = screen.getByText('Card').parentElement!.parentElement!;
    expect(card.querySelector('[aria-hidden="true"]')).toBeInTheDocument();
    fireEvent.pointerMove(card, { clientX: 10, clientY: 10, pointerType: 'mouse' });
    fireEvent.pointerLeave(card);
    unmount();

    mockMatchMedia(true);
    render(
      <MotionProvider>
        <SpotlightCard>
          <span>Reduced Card</span>
        </SpotlightCard>
      </MotionProvider>,
    );
    const reducedCard = screen.getByText('Reduced Card').parentElement!.parentElement!;
    expect(reducedCard.querySelector('[aria-hidden="true"]')).not.toBeInTheDocument();
  });

  it('M-lane-bg pauses when document becomes hidden', () => {
    render(<LaneBackground />);
    const lane = document.querySelector('[data-motion="M-lane-bg"]')!;
    expect(lane).toHaveAttribute('data-paused', 'false');

    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(lane).toHaveAttribute('data-paused', 'true');

    Object.defineProperty(document, 'hidden', { configurable: true, value: false });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(lane).toHaveAttribute('data-paused', 'false');
  });
});

function DashboardProbe({ scope }: { scope: string }) {
  const { runKey, shouldAnimate } = useDashboardAnimationKey(scope);
  const chartActive = useChartAnimationActive();
  return (
    <div
      data-testid="dash-probe"
      data-run-key={String(runKey)}
      data-should-animate={String(shouldAnimate)}
      data-chart-active={String(chartActive)}
    />
  );
}

describe('Stage F06 signature moments and dashboard motion (P3-T08, P6-T14)', () => {
  it('T-UI-12 renders Counter, ClassTick, CourseComplete, and PaymentSaved instantly under reduced motion', () => {
    vi.useFakeTimers();
    mockMatchMedia(true);
    const onToast = vi.fn();

    render(
      <MotionProvider>
        <Counter value={13} direction="up" />
        <ClassTick
          completed={25}
          total={25}
          completedCourse
          onCourseCompleteToast={onToast}
          hoursLabel="50 h done"
          remainingLabel="All classes completed"
        />
        <CourseComplete active onCompleteToast={() => undefined} />
        <PaymentSaved
          saved
          form={<div>Form</div>}
          receiptNo="PLK-R-000142"
          amountPaise={300000}
          oldPaidPaise={500000}
          newPaidPaise={800000}
          oldBalancePaise={500000}
          newBalancePaise={200000}
          totalFeePaise={1000000}
          messageLine="WhatsApp receipt queued."
        />
      </MotionProvider>,
    );

    expect(document.querySelector('[data-motion="Counter"]')).toHaveAttribute('data-reduced', 'true');
    expect(document.querySelector('[data-motion="M-class-tick"]')).toHaveAttribute('data-reduced', 'true');
    expect(document.querySelector('[data-motion="M-payment-saved"]')).toHaveAttribute('data-reduced', 'true');
    expect(screen.getAllByText('COMPLETED').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('PLK-R-000142')).toBeInTheDocument();
    expect(screen.getByText('₹8,000')).toBeInTheDocument();
    expect(screen.getByText('₹2,000')).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(10);
    });
    expect(onToast).toHaveBeenCalledTimes(1);
  });

  it('ClassTick chains into CourseComplete and fires toast at 450 ms + 450 ms after completion', () => {
    vi.useFakeTimers();
    const onToast = vi.fn();
    const { rerender } = render(
      <MotionProvider>
        <ClassTick completed={24} total={25} onCourseCompleteToast={onToast} />
      </MotionProvider>,
    );
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '24');
    expect(screen.queryByText('COMPLETED')).not.toBeInTheDocument();

    rerender(
      <MotionProvider>
        <ClassTick
          completed={25}
          total={25}
          lastDirection="up"
          completedCourse
          onCourseCompleteToast={onToast}
        />
      </MotionProvider>,
    );
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '25');
    act(() => {
      vi.advanceTimersByTime(450);
    });
    expect(screen.getByText('COMPLETED')).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(450);
    });
    expect(onToast).toHaveBeenCalledTimes(1);
  });

  it('PaymentSaved shows form until saved becomes true, then replaces with receipt card', () => {
    mockMatchMedia(true);
    const { rerender } = render(
      <MotionProvider>
        <PaymentSaved
          saved={false}
          form={<button type="button">Save payment</button>}
          receiptNo="PLK-R-000200"
          amountPaise={500000}
          oldPaidPaise={0}
          newPaidPaise={500000}
          oldBalancePaise={1000000}
          newBalancePaise={500000}
          totalFeePaise={1000000}
        />
      </MotionProvider>,
    );
    expect(screen.getByRole('button', { name: 'Save payment' })).toBeInTheDocument();
    expect(screen.queryByText('PLK-R-000200')).not.toBeInTheDocument();

    rerender(
      <MotionProvider>
        <PaymentSaved
          saved
          form={<button type="button">Save payment</button>}
          receiptNo="PLK-R-000200"
          amountPaise={500000}
          oldPaidPaise={0}
          newPaidPaise={500000}
          oldBalancePaise={1000000}
          newBalancePaise={500000}
          totalFeePaise={1000000}
        />
      </MotionProvider>,
    );
    expect(screen.getByText('PLK-R-000200')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save payment' })).not.toBeInTheDocument();
  });

  it('P6-T14 keeps dashboard runKey steady on refetch, increments on month change, disables chart anim on phone/reduced', () => {
    vi.useFakeTimers();
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: (query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      }),
    });

    const { rerender, unmount } = render(
      <MotionProvider>
        <DashboardProbe scope="2026-12" />
      </MotionProvider>,
    );
    expect(screen.getByTestId('dash-probe')).toHaveAttribute('data-run-key', '0');
    expect(screen.getByTestId('dash-probe')).toHaveAttribute('data-should-animate', 'true');
    expect(screen.getByTestId('dash-probe')).toHaveAttribute('data-chart-active', 'true');

    // First-load entrance settles after 600 ms
    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(screen.getByTestId('dash-probe')).toHaveAttribute('data-should-animate', 'false');

    // Background refetch with same month -> runKey unchanged, shouldAnimate stays false
    rerender(
      <MotionProvider>
        <DashboardProbe scope="2026-12" />
      </MotionProvider>,
    );
    expect(screen.getByTestId('dash-probe')).toHaveAttribute('data-run-key', '0');
    expect(screen.getByTestId('dash-probe')).toHaveAttribute('data-should-animate', 'false');

    // User changes month -> runKey increments, shouldAnimate turns true
    rerender(
      <MotionProvider>
        <DashboardProbe scope="2026-11" />
      </MotionProvider>,
    );
    expect(screen.getByTestId('dash-probe')).toHaveAttribute('data-run-key', '1');
    expect(screen.getByTestId('dash-probe')).toHaveAttribute('data-should-animate', 'true');
    unmount();

    // Below 768 px -> chart animation disabled
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: (query: string) => ({
        matches: query.includes('max-width: 767px'),
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      }),
    });
    render(
      <MotionProvider>
        <DashboardProbe scope="2026-12" />
      </MotionProvider>,
    );
    expect(screen.getByTestId('dash-probe')).toHaveAttribute('data-chart-active', 'false');
  });
});
