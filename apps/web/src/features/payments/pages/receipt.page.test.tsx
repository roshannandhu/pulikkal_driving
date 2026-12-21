import { controls } from '@pulikkal/mock-api';
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderAt, setupMockApp } from '../../../test-utils';

describe('SCR-RECEIPT (F09-S13)', () => {
  setupMockApp('seed');

  it('renders receipt number, amount, and WhatsApp share link when navigator.share is unavailable', async () => {
    const origShare = navigator.share;
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
    try {
      renderAt('/b/pulikkal/payments/1/receipt', 'staff.a@test');
      expect(await screen.findByText('PLK-R-000001')).toBeInTheDocument();
      expect(screen.getByText('RECEIPT')).toBeInTheDocument();
      const shareLink = screen.getByRole('link', { name: /Share/i });
      expect(shareLink.getAttribute('href')).toMatch(/^https:\/\/wa\.me\/91/);
    } finally {
      Object.defineProperty(navigator, 'share', { value: origShare, configurable: true });
    }
  });

  it('shows CANCELLED stamp and reason for a cancelled payment', async () => {
    const res = await globalThis.fetch('/api/payments/1/void', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer mock.staff.a@test',
        'X-Branch': 'pulikkal',
      },
      body: JSON.stringify({ reason: 'Wrong student selected' }),
    });
    expect(res.status).toBe(200);

    renderAt('/b/pulikkal/payments/1/receipt', 'staff.a@test');
    expect(await screen.findByText('CANCELLED')).toBeInTheDocument();
    expect(screen.getByText(/Wrong student selected/i)).toBeInTheDocument();
  });

  it('shows Page not found for an unknown receipt ID', async () => {
    controls.set({ data: 'seed', speed: 'instant', offline: false, failNext: null });
    renderAt('/b/pulikkal/payments/99999/receipt', 'staff.a@test');
    expect(await screen.findByText(/Page not found/i)).toBeInTheDocument();
  });
});
