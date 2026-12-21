import { formatDate, type Payment } from '@pulikkal/shared';
import { Badge } from '../../../components/ui/Badge';

export interface PaymentRecordedByProps {
  payment: Pick<Payment, 'created_by_name' | 'created_at' | 'collected_by' | 'method' | 'voided_at' | 'handed_over_on'>;
}

/**
 * Shared "Recorded by" / "Collected by" cell used on SCR-PAYMENTS and the profile Payments tab
 * (docs/09, BR-FEE-15, BR-FEE-17, D-073).
 */
export function PaymentRecordedBy({ payment }: PaymentRecordedByProps) {
  const dateText = formatDate(payment.created_at.slice(0, 10));

  if (!payment.collected_by) {
    return (
      <div className="text-[12px] text-text-secondary">
        <span className="font-medium text-text">{payment.created_by_name}</span>
        <span className="tabular block text-text-muted">{dateText}</span>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-start gap-1 text-[12px] text-text-secondary">
      <span className="font-medium text-text">Collected by {payment.collected_by.name}</span>
      <span className="tabular text-text-muted">{dateText}</span>
      {payment.method === 'cash' && payment.voided_at === null && (
        payment.handed_over_on === null ? (
          <Badge tone="warning">With instructor</Badge>
        ) : (
          <Badge tone="success">Handed in {formatDate(payment.handed_over_on)}</Badge>
        )
      )}
    </div>
  );
}
