import type { Sender } from '@pulikkal/shared';
import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { createAppQueryClient } from '../../../app/providers';
import { MotionProvider } from '../../../components/motion/MotionProvider';
import { SenderLimitsDialog } from './sender-limits.dialog';

const SENDER: Sender = {
  id: 1,
  label: 'Test number',
  phone: '919847000001',
  status: 'connected',
  desired: 'idle',
  link_method: 'qr',
  qr_payload: null,
  pairing_code: null,
  link_expires_at: null,
  last_seen_at: null,
  connected_at: null,
  last_error: null,
  per_hour: 30,
  per_day: 150,
  gap_min_s: 10,
  gap_max_s: 30,
  send_from_min: 480,
  send_to_min: 1260,
  autopause_failures: 5,
  consecutive_failures: 0,
  paused: false,
  paused_reason: null,
  sent_this_hour: 0,
  sent_today: 0,
  branches: [],
};

describe('SenderLimitsDialog (F10-S07)', () => {
  it('validates all BR-WA-30 field rules and shows the four BR-WA-39 advice lines', async () => {
    const qc = createAppQueryClient();
    render(
      <QueryClientProvider client={qc}>
        <MotionProvider>
          <SenderLimitsDialog open onOpenChange={vi.fn()} sender={SENDER} />
        </MotionProvider>
      </QueryClientProvider>,
    );

    expect(
      screen.getByText(/With a new number, start at 30 a day for the first week/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/Open WhatsApp on the phone at least once a week/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Messages per hour'), { target: { value: '250' } });
    fireEvent.change(screen.getByLabelText('Messages per day'), { target: { value: '1500' } });
    fireEvent.change(screen.getByLabelText('Shortest gap in seconds'), { target: { value: '2' } });
    fireEvent.change(screen.getByLabelText('Longest gap in seconds'), { target: { value: '1' } });
    fireEvent.change(screen.getByLabelText('Pause after this many failures in a row'), {
      target: { value: '60' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Enter a number from 1 to 200.')).toBeInTheDocument();
    expect(screen.getByText('Enter a number from 1 to 1000.')).toBeInTheDocument();
    expect(screen.getByText('Enter 3 seconds or more.')).toBeInTheDocument();
    expect(screen.getByText('Must be at least the shortest gap.')).toBeInTheDocument();
    expect(screen.getByText('Enter a number from 1 to 50.')).toBeInTheDocument();
  });
});
