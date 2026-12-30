export interface VehicleInchargeUser {
  userId: number;
  staffId: number | null;
}

export async function findActiveBranchStaffIds(
  centralD1: D1Database,
  branchId: number,
): Promise<number[]> {
  const rows = await centralD1
    .prepare(
      `SELECT id
         FROM users
        WHERE role = 'staff'
          AND branch_id = ?1
          AND active = 1
        ORDER BY id ASC`,
    )
    .bind(branchId)
    .all<{ id: number }>();
  return (rows.results ?? []).map((r) => r.id);
}

/** D-136: every active instructor user of a branch (the daily "Test tomorrow"). */
export async function findActiveBranchInstructorIds(
  centralD1: D1Database,
  branchId: number,
): Promise<number[]> {
  const rows = await centralD1
    .prepare(
      `SELECT id
         FROM users
        WHERE role = 'instructor'
          AND branch_id = ?1
          AND active = 1
        ORDER BY id ASC`,
    )
    .bind(branchId)
    .all<{ id: number }>();
  return (rows.results ?? []).map((r) => r.id);
}

export async function findActiveInstructorUsersByStaffIds(
  centralD1: D1Database,
  branchId: number,
  staffIds: number[],
): Promise<Map<number, number[]>> {
  const result = new Map<number, number[]>();
  const uniqueIds = Array.from(new Set(staffIds));
  if (uniqueIds.length === 0) return result;

  const rows = await centralD1
    .prepare(
      `SELECT id, staff_id
         FROM users
        WHERE role = 'instructor'
          AND branch_id = ?1
          AND active = 1
          AND staff_id IN (SELECT value FROM json_each(?2))
        ORDER BY id ASC`,
    )
    .bind(branchId, JSON.stringify(uniqueIds))
    .all<{ id: number; staff_id: number | null }>();

  for (const row of rows.results ?? []) {
    if (row.staff_id === null) continue;
    const list = result.get(row.staff_id) ?? [];
    list.push(row.id);
    result.set(row.staff_id, list);
  }
  return result;
}

export async function findActiveVehicleIncharges(
  centralD1: D1Database,
  branchId: number,
): Promise<VehicleInchargeUser[]> {
  const rows = await centralD1
    .prepare(
      `SELECT id, staff_id
         FROM users
        WHERE role = 'vehicle_incharge'
          AND branch_id = ?1
          AND active = 1
        ORDER BY id ASC`,
    )
    .bind(branchId)
    .all<{ id: number; staff_id: number | null }>();
  return (rows.results ?? []).map((r) => ({ userId: r.id, staffId: r.staff_id }));
}

export async function findActiveSuperAdminIds(centralD1: D1Database): Promise<number[]> {
  const rows = await centralD1
    .prepare(
      `SELECT id
         FROM users
        WHERE role = 'super_admin'
          AND active = 1
        ORDER BY id ASC`,
    )
    .all<{ id: number }>();
  return (rows.results ?? []).map((r) => r.id);
}

export async function findActiveTokensByUserIds(
  centralD1: D1Database,
  userIds: number[],
): Promise<Map<number, string[]>> {
  const result = new Map<number, string[]>();
  const uniqueIds = Array.from(new Set(userIds));
  if (uniqueIds.length === 0) return result;

  const rows = await centralD1
    .prepare(
      `SELECT user_id, token
         FROM push_tokens
        WHERE disabled_at IS NULL
          AND user_id IN (SELECT value FROM json_each(?1))
        ORDER BY id ASC`,
    )
    .bind(JSON.stringify(uniqueIds))
    .all<{ user_id: number; token: string }>();

  for (const row of rows.results ?? []) {
    const list = result.get(row.user_id) ?? [];
    list.push(row.token);
    result.set(row.user_id, list);
  }
  return result;
}
