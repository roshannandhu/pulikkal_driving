import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const SENT_RETENTION_MS = 7 * 86_400_000;
const NUMBER_CACHE_TTL_MS = 30 * 86_400_000;

export interface SentJournalRow {
  uid: string;
  branch: string;
  wa_message_id: string;
  at: string;
}

export class GatewayJournal {
  private readonly db: DatabaseSync;

  constructor(dbPath: string) {
    if (dbPath !== ':memory:') {
      fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    }
    this.db = new DatabaseSync(dbPath);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS sent (
        uid TEXT PRIMARY KEY,
        branch TEXT NOT NULL,
        wa_message_id TEXT NOT NULL,
        at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS number_cache (
        phone TEXT PRIMARY KEY,
        exists_on_wa INTEGER NOT NULL,
        checked_at TEXT NOT NULL
      );
    `);
  }

  getSent(uid: string): SentJournalRow | null {
    const stmt = this.db.prepare(
      'SELECT uid, branch, wa_message_id, at FROM sent WHERE uid = ?',
    );
    const row = stmt.get(uid) as SentJournalRow | undefined;
    return row ?? null;
  }

  recordSent(uid: string, branch: string, waMessageId: string, at: string): void {
    const stmt = this.db.prepare(
      `INSERT INTO sent (uid, branch, wa_message_id, at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(uid) DO UPDATE SET wa_message_id = excluded.wa_message_id, at = excluded.at`,
    );
    stmt.run(uid, branch, waMessageId, at);
  }

  getCachedNumberExists(phone: string, now: Date): boolean | null {
    const row = this.db
      .prepare('SELECT exists_on_wa, checked_at FROM number_cache WHERE phone = ?')
      .get(phone) as { exists_on_wa: number; checked_at: string } | undefined;
    if (!row) return null;
    const ageMs = now.getTime() - Date.parse(row.checked_at);
    if (Number.isNaN(ageMs) || ageMs > NUMBER_CACHE_TTL_MS) {
      return null;
    }
    return row.exists_on_wa === 1;
  }

  setCachedNumberExists(phone: string, existsOnWa: boolean, now: Date): void {
    this.db
      .prepare(
        `INSERT INTO number_cache (phone, exists_on_wa, checked_at)
         VALUES (?, ?, ?)
         ON CONFLICT(phone) DO UPDATE SET
           exists_on_wa = excluded.exists_on_wa,
           checked_at = excluded.checked_at`,
      )
      .run(phone, existsOnWa ? 1 : 0, now.toISOString());
  }

  pruneOldEntries(now: Date): number {
    const cutoff = new Date(now.getTime() - SENT_RETENTION_MS).toISOString();
    const res = this.db.prepare('DELETE FROM sent WHERE at < ?').run(cutoff);
    return Number(res.changes ?? 0);
  }

  countSent(): number {
    const row = this.db.prepare('SELECT COUNT(*) AS c FROM sent').get() as { c: number };
    return Number(row?.c ?? 0);
  }

  close(): void {
    this.db.close();
  }
}
