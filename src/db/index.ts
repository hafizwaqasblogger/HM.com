import path from "node:path";
import fs from "node:fs";
import { Pool } from "pg";
import { drizzle as drizzlePg, type NodePgDatabase } from "drizzle-orm/node-postgres";
import type { PgliteDatabase } from "drizzle-orm/pglite";
import * as schema from "./schema";
import { INITIAL_POSTGRES_SCHEMA_SQL } from "./migrations";

export type AppDatabase =
  | NodePgDatabase<typeof schema>
  | PgliteDatabase<typeof schema>;

interface DbState {
  db: AppDatabase;
  driver: "postgres" | "pglite";
  readyPromise: Promise<void>;
  pgliteClient?: { close: () => Promise<void> };
  pgPool?: Pool;
}

const globalForDb = globalThis as unknown as {
  __hmDbState?: DbState;
};

async function initDbState(overrideUrl?: string): Promise<DbState> {
  const databaseUrl =
    overrideUrl ??
    process.env.DATABASE_URL?.trim() ??
    "pglite://./data/hm-pgdata";

  if (
    databaseUrl.startsWith("postgres://") ||
    databaseUrl.startsWith("postgresql://")
  ) {
    const useSsl =
      databaseUrl.includes("sslmode=require") ||
      databaseUrl.includes("neon.tech") ||
      databaseUrl.includes("supabase.co");
    const pool = new Pool({
      connectionString: databaseUrl,
      max: 10,
      ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
    });
    const db = drizzlePg(pool, { schema });
    await pool.query(INITIAL_POSTGRES_SCHEMA_SQL);
    return { db, driver: "postgres", readyPromise: Promise.resolve(), pgPool: pool };
  }

  // Lazy-load PGlite only when running locally without an external PostgreSQL URL
  const [{ PGlite }, { drizzle: drizzlePglite }] = await Promise.all([
    import("@electric-sql/pglite"),
    import("drizzle-orm/pglite"),
  ]);

  let dataDir: string | undefined;
  if (databaseUrl === "memory://") {
    dataDir = undefined;
  } else {
    const rawPath = databaseUrl.replace(/^pglite:\/\//, "") || "./data/hm-pgdata";
    dataDir = path.isAbsolute(rawPath)
      ? rawPath
      : path.resolve(process.cwd(), rawPath);
    fs.mkdirSync(dataDir, { recursive: true });
  }

  const pglite = dataDir ? new PGlite(dataDir) : new PGlite();
  const db = drizzlePglite(pglite, { schema });
  await pglite.waitReady;
  await pglite.exec(INITIAL_POSTGRES_SCHEMA_SQL);

  return {
    db,
    driver: "pglite",
    readyPromise: Promise.resolve(),
    pgliteClient: pglite,
  };
}

let pendingInit: Promise<DbState> | null = null;

async function ensureDbState(): Promise<DbState> {
  if (globalForDb.__hmDbState) {
    await globalForDb.__hmDbState.readyPromise;
    return globalForDb.__hmDbState;
  }
  if (!pendingInit) {
    pendingInit = initDbState().then((state) => {
      globalForDb.__hmDbState = state;
      return state;
    });
  }
  return pendingInit;
}

export async function getDb(): Promise<AppDatabase> {
  const state = await ensureDbState();
  return state.db;
}

export async function getDbDriver(): Promise<"postgres" | "pglite"> {
  const state = await ensureDbState();
  return state.driver;
}

export async function resetTestDatabase(url = "memory://"): Promise<AppDatabase> {
  if (globalForDb.__hmDbState?.pgliteClient) {
    await globalForDb.__hmDbState.pgliteClient.close();
  }
  if (globalForDb.__hmDbState?.pgPool) {
    await globalForDb.__hmDbState.pgPool.end();
  }
  pendingInit = null;
  const state = await initDbState(url);
  globalForDb.__hmDbState = state;
  return state.db;
}

export { schema };
