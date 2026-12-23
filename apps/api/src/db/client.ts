import { drizzle, type DrizzleD1Database } from 'drizzle-orm/d1';
import * as branchSchema from './branch.schema';
import * as centralSchema from './central.schema';

export type CentralDb = DrizzleD1Database<typeof centralSchema>;
export type BranchDb = DrizzleD1Database<typeof branchSchema>;

export function createCentralDb(d1: D1Database): CentralDb {
  return drizzle(d1, { schema: centralSchema });
}

export function createBranchDb(d1: D1Database): BranchDb {
  return drizzle(d1, { schema: branchSchema });
}
