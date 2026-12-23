import { controls, installMockApi } from '@pulikkal/mock-api';
import type { Sender } from '@pulikkal/shared';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createAppQueryClient } from '../../../app/providers';
import { MotionProvider } from '../../../components/motion/MotionProvider';
import { LinkSenderDialog } from './link-sender.dialog';

const BASE_SENDER: Sender = {
  id: 1,
  label: 'Test number',
  phone: null,
  status: 'unlinked',
  desired: 'idle',
  link_method: null,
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
  adds_per_day: 20,
  added_today: 0,
  branches: [],
};

describe('LinkSenderDialog (F10-S07)', () => {
  let nowMs = Date.parse('2026-12-20T04:30:00Z');
  let uninstall: (() => void) | null = null;

  beforeEach(() => {
    vi.useFakeTimers();
    nowMs = Date.parse('2026-12-20T04:30:00Z');
    vi.setSystemTime(nowMs);
    controls.set({ data: 'demo', speed: 'instant', offline: false, failNext: null });
    controls.reset();
    let user: string | null = 'owner@test';
    uninstall = installMockApi({
      remember: {
        get: () => user,
        set: (u) => {
          user = u;
        },
      },
    });
  });

  function cleanupAfter() {
    vi.useRealTimers();
    uninstall?.();
    uninstall = null;
  }

  function renderDialog(sender: Sender, gatewayOnline = true) {
    const qc = createAppQueryClient();
    return render(
      <QueryClientProvider client={qc}>
        <MotionProvider>
          <LinkSenderDialog
            open
            onOpenChange={vi.fn()}
            sender={sender}
            gatewayOnline={gatewayOnline}
          />
        </MotionProvider>
      </QueryClientProvider>,
    );
  }

  it('sends no link request when the gateway is offline', async () => {
    const spy = vi.spyOn(globalThis, 'fetch');
    renderDialog(BASE_SENDER, false);
    expect(
      screen.getByText('The WhatsApp server is offline. Linking is not possible right now.'),
    ).toBeInTheDocument();
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
    cleanupAfter();
  });

  it('shows Connected after 8s for Test number and Timed out after 10s for Spare number', async () => {
    const { unmount } = renderDialog(BASE_SENDER, true);
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    // Advance mock clock 9 s and poll interval 2 s -> connected
    nowMs += 9000;
    vi.setSystemTime(nowMs);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2200);
    });
    expect(screen.getByText(/Linked to/i)).toBeInTheDocument();
    unmount();

    // Spare number times out after 10 s
    const spare: Sender = { ...BASE_SENDER, id: 2, label: 'Spare number' };
    renderDialog(spare, true);
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    nowMs += 11_000;
    vi.setSystemTime(nowMs);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2200);
    });
    expect(screen.getByText('Timed out. Try again.')).toBeInTheDocument();
    cleanupAfter();
  });
});
