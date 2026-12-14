import { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import {
  apiError,
  apiSuccess,
  requireCsrfProtection,
} from "@/lib/http/api-helpers";
import { hashPassword } from "@/lib/security/crypto";
import { checkRateLimit } from "@/lib/security/rate-limit";
import {
  createOneTimeAuthToken,
  createSession,
  getClientIdentifier,
} from "@/lib/security/session";
import { registerSchema } from "@/lib/security/validation";
import { logUserActivity } from "@/lib/services/project-service";

export async function POST(req: NextRequest) {
  const csrfErr = await requireCsrfProtection();
  if (csrfErr) return csrfErr;

  const clientIp = await getClientIdentifier();
  const rl = checkRateLimit(`auth-register:${clientIp}`, 15, 15 * 60 * 1000);
  if (!rl.allowed) {
    return apiError(
      "RATE_LIMITED",
      `Too many registration attempts. Try again in ${rl.retryAfterSeconds}s.`,
      429
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return apiError("INVALID_JSON", "Request body must be valid JSON.", 400);
  }

  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message || "Invalid registration details.",
      400,
      parsed.error.issues
    );
  }

  const email = parsed.data.email.toLowerCase();
  const db = await getDb();

  const existing = await db
    .select({ id: schema.users.id })
    .from(schema.users)
    .where(eq(schema.users.email, email))
    .limit(1);

  if (existing.length > 0) {
    return apiError(
      "EMAIL_EXISTS",
      "An account with this email already exists.",
      409
    );
  }

  const passwordHash = await hashPassword(parsed.data.password);
  const [created] = await db
    .insert(schema.users)
    .values({
      email,
      name: parsed.data.name,
      passwordHash,
    })
    .returning();

  const verifyToken = await createOneTimeAuthToken(
    created.id,
    "email_verification",
    120
  );

  await createSession(created.id, {
    userAgent: req.headers.get("user-agent"),
    ipAddress: clientIp,
  });

  await logUserActivity(
    created.id,
    "ACCOUNT_CREATED",
    "Registered HM.com workspace account"
  );

  const smtpConfigured = Boolean(process.env.SMTP_HOST?.trim());
  const showDevToken =
    !smtpConfigured && process.env.NODE_ENV !== "production";

  return apiSuccess(
    {
      user: {
        id: created.id,
        email: created.email,
        name: created.name,
        emailVerifiedAt: created.emailVerifiedAt,
        preferredTheme: created.preferredTheme,
        preferredLanguage: created.preferredLanguage,
        defaultAnalysisMode: created.defaultAnalysisMode,
        exportFormatDefault: created.exportFormatDefault,
      },
      emailVerification: {
        sent: smtpConfigured,
        message: smtpConfigured
          ? "Verification email sent."
          : "SMTP is not configured in local mode; use the verification token below to verify your email.",
        ...(showDevToken ? { devVerificationToken: verifyToken } : {}),
      },
    },
    201
  );
}
