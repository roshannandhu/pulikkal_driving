export async function getSystemKvMap(
  centralD1: D1Database,
  keys: string[],
): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  if (keys.length === 0) return result;
  const rows = await centralD1
    .prepare('SELECT key, value FROM system_kv WHERE key IN (SELECT value FROM json_each(?1))')
    .bind(JSON.stringify(keys))
    .all<{ key: string; value: string }>();
  for (const row of rows.results ?? []) {
    result.set(row.key, row.value);
  }
  return result;
}

export async function setSystemKvValues(
  centralD1: D1Database,
  entries: Array<{ key: string; value: string }>,
  at: string,
): Promise<void> {
  if (entries.length === 0) return;
  const statements = entries.map((entry) =>
    centralD1
      .prepare(
        `INSERT INTO system_kv (key, value, updated_at)
         VALUES (?1, ?2, ?3)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
      )
      .bind(entry.key, entry.value, at),
  );
  await centralD1.batch(statements);
}
