import { Badge } from '../components/ui/Badge';

/**
 * Visible mock-mode indicator (docs/17 §3).
 * Dynamically imported only when VITE_API_MODE === 'mock' so production builds omit it (T-MOCK-03).
 */
export function MockBadge() {
  return <Badge tone="warning">Mock data</Badge>;
}
