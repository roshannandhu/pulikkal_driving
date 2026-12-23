export interface Env {
  DB_CENTRAL: D1Database;
  DB_BRANCH_PULIKKAL: D1Database;
  DB_BRANCH_BRANCH2: D1Database;
  FILES_PULIKKAL: R2Bucket;
  FILES_BRANCH2: R2Bucket;
  ENV?: string;
  APP_ORIGIN: string;
  GOOGLE_WEB_CLIENT_ID?: string;
  SESSION_COOKIE_NAME: string;
  GATEWAY_SECRET?: string;
}

export type Variables = Record<string, never>;

export type AppEnv = {
  Bindings: Env;
  Variables: Variables;
};
