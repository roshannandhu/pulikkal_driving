import type { QueryClient } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';

const calls: string[] = [];
vi.mock('react-native', () => ({ BackHandler: { addEventListener: vi.fn() } }));
vi.mock('expo-router', () => ({ useRouter: vi.fn() }));
vi.mock('../session', () => ({
  useSession: vi.fn(),
  setSelectedBranch: vi.fn(async (slug: string | null) => {
    calls.push(`select:${String(slug)}`);
  }),
}));

import { leaveBranch } from './branch-switch';

describe('leaveBranch (D-122, "Switch branch")', () => {
  it('navigates to Both branches first, then clears the branch and the branch data', async () => {
    const router = {
      canGoBack: () => true,
      back: vi.fn(),
      replace: vi.fn((href: never) => calls.push(`replace:${String(href)}`)),
      canDismiss: () => true,
      dismissAll: vi.fn(() => calls.push('dismissAll')),
    };
    const queryClient = { removeQueries: vi.fn(() => calls.push('removeQueries')) } as unknown as QueryClient;
    await leaveBranch(router, queryClient);
    expect(calls).toEqual(['dismissAll', 'replace:/(admin)/overview', 'select:null', 'removeQueries']);
  });
});
