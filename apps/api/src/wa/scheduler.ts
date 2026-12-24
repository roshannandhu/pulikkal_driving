import { branches } from '../db/central.schema';
import { createCentralDb } from '../db/client';
import type { Env } from '../env';
import { now } from '../lib/time';
import { openBranchD1ByBinding } from '../middleware/branch';
import { eq } from 'drizzle-orm';

const STALE_LEASE_MS = 10 * 60_000;

/**
 * Scheduled housekeeping steps 1 & 2 (docs/06 §10, T-WA-28):
 * 1. Return stale leases (> 10 min) back to pending.
 * 2. Expire outbox rows whose lifetime has elapsed.
 * Reminders (steps 3-4) and nightly reconciliation (step 5) are wired in B07 and B08.
 */
export async function runScheduledWaHousekeeping(env: Env, currentNow: Date = now()): Promise<void> {
  const centralDb = createCentralDb(env.DB_CENTRAL);
  const activeBranches = await centralDb.select().from(branches).where(eq(branches.active, 1));

  const at = currentNow.toISOString();
  const staleCutoff = new Date(currentNow.getTime() - STALE_LEASE_MS).toISOString();

  for (const branch of activeBranches) {
    const d1 = openBranchD1ByBinding(env, branch.db_binding);
    if (!d1) continue;

    await d1.batch([
      // Step 1: stale leases -> pending
      d1
        .prepare(
          `UPDATE wa_outbox
              SET status = 'pending',
                  lease_token = NULL,
                  leased_at = NULL
            WHERE status = 'leased'
              AND leased_at IS NOT NULL
              AND leased_at <= ?1`,
        )
        .bind(staleCutoff),
      // Step 2: overdue expires_at -> expired
      d1
        .prepare(
          `UPDATE wa_outbox
              SET status = 'expired'
            WHERE status = 'pending'
              AND expires_at IS NOT NULL
              AND expires_at <= ?1`,
        )
        .bind(at),
    ]);
  }
}
