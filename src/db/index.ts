import path from "node:path";
import fs from "node:fs";
import { Pool } from "pg";
import { PGlite } from "@electric-sql/pglite";
import { drizzle as drizzlePg, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { drizzle as drizzlePglite, type PgliteDatabase } from "drizzle-orm/pglite";
import * as schema from "./schema";
import { INITIAL_POSTGRES_SCHEMA_SQL } from "./migrations";

export type AppDatabase =
  | NodePgDatabase<typeof schema>
  | PgliteDatabase<typeof schema>;

interface DbState {
  db: AppDatabase;
  driver: "postgres" | "pglite";
  readyPromise: Promise<void>;
  pgliteClient?: PGlite;
  pgPool?: Pool;
}

const globalForDb = globalThis as unknown as {
  __hmDbState?: DbState;
};

function createDbState(overrideUrl?: string): DbState {
  const databaseUrl =
    overrideUrl ??
    process.env.DATABASE_URL?.trim() ??
    "pglite://./data/hm-pgdata";

  if (
    databaseUrl.startsWith("postgres://") ||
    databaseUrl.startsWith("postgresql://")
  ) {
    const pool = new Pool({
      connectionString: databaseUrl,
      max: 10,
    });
    const db = drizzlePg(pool, { schema });
    const readyPromise = (async () => {
      await pool.query(INITIAL_POSTGRES_SCHEMA_SQL);
    })();
    return { db, driver: "postgres", readyPromise, pgPool: pool };
  }

  let dataDir: string | undefined;
  if (databaseUrl === "memory://") {
    dataDir = undefined; // Ephemeral in-memory PostgreSQL for tests
  } else {
    const rawPath = databaseUrl.replace(/^pglite:\/\//, "") || "./data/hm-pgdata";
    dataDir = path.isAbsolute(rawPath)
      ? rawPath
      : path.resolve(process.cwd(), rawPath);
    fs.mkdirSync(dataDir, { recursive: true });
  }

  const pglite = dataDir ? new PGlite(dataDir) : new PGlite();
  const db = drizzlePglite(pglite, { schema });
  const readyPromise = (async () => {
    await pglite.waitReady;
    await pglite.exec(INITIAL_POSTGRES_SCHEMA_SQL);
  })();

  return { db, driver: "pglite", readyPromise, pgliteClient: pglite };
}

export async function getDb(): Promise<AppDatabase> {
  if (!globalForDb.__hmDbState) {
    globalForDb.__hmDbState = createDbState();
  }
  await globalForDb.__hmDbState.readyPromise;
  return globalForDb.__hmDbState.db;
}

export async function getDbDriver(): Promise<"postgres" | "pglite"> {
  if (!globalForDb.__hmDbState) {
    globalForDb.__hmDbState = createDbState();
  }
  await globalForDb.__hmDbState.readyPromise;
  return globalForDb.__hmDbState.driver;
}

export async function resetTestDatabase(url = "memory://"): Promise<AppDatabase> {
  if (globalForDb.__hmDbState?.pgliteClient) {
    await globalForDb.__hmDbState.pgliteClient.close();
  }
  if (globalForDb.__hmDbState?.pgPool) {
    await globalForDb.__hmDbState.pgPool.end();
  }
  globalForDb.__hmDbState = createDbState(url);
  await globalForDb.__hmDbState.readyPromise;
  return globalForDb.__hmDbState.db;
}

export { schema };
