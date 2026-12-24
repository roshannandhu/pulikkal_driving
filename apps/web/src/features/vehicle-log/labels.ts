import type { Fuel } from '@pulikkal/shared';

export const FUEL_LABELS: Record<Fuel, string> = { petrol: 'Petrol', diesel: 'Diesel' };

export const METHOD_OPTIONS = [
  { value: 'cash', label: 'Cash' },
  { value: 'upi', label: 'UPI' },
  { value: 'bank', label: 'Bank' },
  { value: 'other', label: 'Other' },
];

export function formatKm(km: number): string {
  return `${km.toLocaleString('en-IN')} km`;
}
