import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MotionProvider } from '../../../components/motion/MotionProvider';
import { RouteErrorBoundary } from './RouteErrorBoundary';

function ThrowingChild(): never {
  throw new Error('Boom');
}

describe('RouteErrorBoundary (SCR-ERROR)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shows the error message with Reload and Go to home, and calls onGoHome', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const onGoHome = vi.fn();

    render(
      <MotionProvider>
        <RouteErrorBoundary homePath="/b/pulikkal" resetKey="/b/pulikkal/broken" onGoHome={onGoHome}>
          <ThrowingChild />
        </RouteErrorBoundary>
      </MotionProvider>,
    );

    expect(screen.getByText('Something went wrong on this page.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reload' })).toBeInTheDocument();

    const homeButton = screen.getByRole('button', { name: 'Go to home' });
    fireEvent.click(homeButton);
    expect(onGoHome).toHaveBeenCalledTimes(1);
  });
});
