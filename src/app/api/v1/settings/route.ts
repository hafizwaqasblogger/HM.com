import { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { getPublicAiStatusForUser } from "@/lib/ai/provider";
import {
  apiError,
  apiSuccess,
  requireApiAuth,
  requireCsrfProtection,
} from "@/lib/http/api-helpers";
import { verifyPassword } from "@/lib/security/crypto";
import { revokeCurrentSession } from "@/lib/security/session";
import { userSettingsSchema } from "@/lib/security/validation";
import { logUserActivity } from "@/lib/services/project-service";

export async function GET() {
  const auth = await requireApiAuth();
  if ("response" in auth) return auth.response;

  const aiStatus = await getPublicAiStatusForUser(auth.user.id);
  return apiSuccess({
    profile: auth.user,
    aiStatus,
  });
}

export async function PATCH(req: NextRequest) {
  const csrfErr = await requireCsrfProtection();
  if (csrfErr) return csrfErr;

  const auth = await requireApiAuth();
  if ("response" in auth) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return apiError("INVALID_JSON", "Invalid JSON.", 400);
  }

  const parsed = userSettingsSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message || "Invalid settings.",
      400
    );
  }

  const db = await getDb();
  const [updated] = await db
    .update(schema.users)
    .set({
      ...parsed.data,
      updatedAt: new Date(),
    })
    .where(eq(schema.users.id, auth.user.id))
    .returning();

  await logUserActivity(
    auth.user.id,
    "SETTINGS_UPDATED",
    "Updated account and workspace preferences"
  );

  return apiSuccess({
    profile: {
      id: updated.id,
      email: updated.email,
      name: updated.name,
      emailVerifiedAt: updated.emailVerifiedAt,
      preferredTheme: updated.preferredTheme,
      preferredLanguage: updated.preferredLanguage,
      defaultAnalysisMode: updated.defaultAnalysisMode,
      exportFormatDefault: updated.exportFormatDefault,
    },
  });
}

const deleteAccountSchema = z.object({
  password: z.string().min(1, "Password confirmation is required."),
});

export async function DELETE(req: NextRequest) {
  const csrfErr = await requireCsrfProtection();
  if (csrfErr) return csrfErr;

  const auth = await requireApiAuth();
  if ("response" in auth) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return apiError("INVALID_JSON", "Invalid JSON.", 400);
  }

  const parsed = deleteAccountSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Password confirmation required.", 400);
  }

  const db = await getDb();
  const rows = await db
    .select()
    .from(schema.users)
    .where(eq(schema.users.id, auth.user.id))
    .limit(1);

  if (!rows[0] || !(await verifyPassword(parsed.data.password, rows[0].passwordHash))) {
    return apiError("INVALID_PASSWORD", "Incorrect password.", 403);
  }

  await db.delete(schema.users).where(eq(schema.users.id, auth.user.id));
  await revokeCurrentSession();

  return apiSuccess({ deleted: true });
}
