import { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import {
  apiError,
  apiSuccess,
  requireCsrfProtection,
} from "@/lib/http/api-helpers";
import { verifyPassword } from "@/lib/security/crypto";
import { checkRateLimit } from "@/lib/security/rate-limit";
import {
  createSession,
  getClientIdentifier,
} from "@/lib/security/session";
import { loginSchema } from "@/lib/security/validation";
import { logUserActivity } from "@/lib/services/project-service";

export async function POST(req: NextRequest) {
  const csrfErr = await requireCsrfProtection();
  if (csrfErr) return csrfErr;

  const clientIp = await getClientIdentifier();
  const rl = checkRateLimit(`auth-login:${clientIp}`, 15, 15 * 60 * 1000);
  if (!rl.allowed) {
    return apiError(
      "RATE_LIMITED",
      `Too many login attempts. Try again in ${rl.retryAfterSeconds}s.`,
      429
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return apiError("INVALID_JSON", "Request body must be valid JSON.", 400);
  }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message || "Invalid email or password.",
      400
    );
  }

  const email = parsed.data.email.toLowerCase();
  const db = await getDb();
  const rows = await db
    .select()
    .from(schema.users)
    .where(eq(schema.users.email, email))
    .limit(1);

  const user = rows[0];
  if (!user) {
    // Perform dummy verification work to equalize timing
    await verifyPassword(parsed.data.password, "scrypt$0000$0000");
    return apiError("INVALID_CREDENTIALS", "Invalid email or password.", 401);
  }

  const valid = await verifyPassword(parsed.data.password, user.passwordHash);
  if (!valid) {
    return apiError("INVALID_CREDENTIALS", "Invalid email or password.", 401);
  }

  await createSession(user.id, {
    userAgent: req.headers.get("user-agent"),
    ipAddress: clientIp,
  });

  await logUserActivity(user.id, "LOGIN", "Signed in to HM.com");

  return apiSuccess({
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      emailVerifiedAt: user.emailVerifiedAt,
      preferredTheme: user.preferredTheme,
      preferredLanguage: user.preferredLanguage,
      defaultAnalysisMode: user.defaultAnalysisMode,
      exportFormatDefault: user.exportFormatDefault,
    },
  });
}
