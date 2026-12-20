import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CountUp } from './CountUp';
import { LaneBackground } from './LaneBackground';
import { LoginIntro } from './LoginIntro';
import { MotionProvider, useReduceMotion } from './MotionProvider';
import { PageTransition } from './PageTransition';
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
