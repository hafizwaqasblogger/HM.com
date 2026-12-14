import { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import {
  apiError,
  apiSuccess,
  requireCsrfProtection,
} from "@/lib/http/api-helpers";
import { hashPassword } from "@/lib/security/crypto";
import { checkRateLimit } from "@/lib/security/rate-limit";
import {
  consumeOneTimeAuthToken,
  getClientIdentifier,
} from "@/lib/security/session";
import { logUserActivity } from "@/lib/services/project-service";

const resetSchema = z.object({
  token: z.string().trim().min(16).max(256),
  newPassword: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .max(128)
    .regex(/[A-Za-z]/, "Password must contain a letter.")
    .regex(/[0-9]/, "Password must contain a number."),
});

export async function POST(req: NextRequest) {
  const csrfErr = await requireCsrfProtection();
  if (csrfErr) return csrfErr;

  const clientIp = await getClientIdentifier();
  const rl = checkRateLimit(`auth-reset:${clientIp}`, 10, 15 * 60 * 1000);
  if (!rl.allowed) {
    return apiError(
      "RATE_LIMITED",
      `Too many attempts. Try again in ${rl.retryAfterSeconds}s.`,
      429
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return apiError("INVALID_JSON", "Invalid JSON.", 400);
  }

  const parsed = resetSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message || "Invalid reset request.",
      400
    );
  }

  const consumed = await consumeOneTimeAuthToken(
    parsed.data.token,
    "password_reset"
  );
  if (!consumed) {
    return apiError(
      "INVALID_TOKEN",
      "Password reset token is invalid or expired.",
      400
    );
  }

  const db = await getDb();
  const newHash = await hashPassword(parsed.data.newPassword);

  await db
    .update(schema.users)
    .set({ passwordHash: newHash, updatedAt: new Date() })
    .where(eq(schema.users.id, consumed.userId));

  // Invalidate all active sessions for security
  await db
    .delete(schema.sessions)
    .where(eq(schema.sessions.userId, consumed.userId));

  await logUserActivity(
    consumed.userId,
    "PASSWORD_RESET",
    "Password updated via recovery token; previous sessions invalidated"
  );

  return apiSuccess({ reset: true });
}
