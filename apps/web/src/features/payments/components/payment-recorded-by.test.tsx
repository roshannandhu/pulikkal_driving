import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PaymentRecordedBy } from './PaymentRecordedBy';

// BR-GEN-01: the date is the IST date. 20:00 UTC on 20 Dec is 01:30 on 21 Dec in India.
describe('PaymentRecordedBy', () => {
  it('shows the IST date of the time the payment was recorded, not the UTC date', () => {
    render(
      <PaymentRecordedBy
        payment={{
          created_by_name: 'Priya',
          created_at: '2026-12-20T20:00:00.000Z',
          collected_by: null,
          method: 'upi',
          voided_at: null,
          handed_over_on: null,
        }}
      />,
    );
    expect(screen.getByText('Priya')).toBeInTheDocument();
    expect(screen.getByText('21 Dec 2026')).toBeInTheDocument();
  });
});
