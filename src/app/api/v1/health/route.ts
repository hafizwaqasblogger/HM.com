import { sql } from "drizzle-orm";
import { getDb, getDbDriver } from "@/db";
import { apiError, apiSuccess } from "@/lib/http/api-helpers";

export async function GET() {
  try {
    const db = await getDb();
    await db.execute(sql`SELECT 1`);
    const driver = await getDbDriver();
    return apiSuccess({
      service: "HM.com API",
      version: "v1",
      status: "healthy",
      database: driver,
      timestamp: new Date().toISOString(),
    });
  } catch {
    return apiError("DB_UNAVAILABLE", "Database health check failed.", 503);
  }
}
