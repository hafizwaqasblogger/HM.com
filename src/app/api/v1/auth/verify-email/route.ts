import { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import {
  apiError,
  apiSuccess,
  requireApiAuth,
  requireCsrfProtection,
} from "@/lib/http/api-helpers";
import {
  consumeOneTimeAuthToken,
  createOneTimeAuthToken,
} from "@/lib/security/session";
import { logUserActivity } from "@/lib/services/project-service";

const verifySchema = z.object({
  token: z.string().trim().min(16, "Invalid verification token.").max(256),
});

export async function POST(req: NextRequest) {
  const csrfErr = await requireCsrfProtection();
  if (csrfErr) return csrfErr;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return apiError("INVALID_JSON", "Invalid request JSON.", 400);
  }

  const parsed = verifySchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Invalid verification token.", 400);
  }

  const consumed = await consumeOneTimeAuthToken(
    parsed.data.token,
    "email_verification"
  );
  if (!consumed) {
    return apiError(
      "INVALID_TOKEN",
      "Verification link is invalid or expired.",
      400
    );
  }

  const db = await getDb();
  const verifiedAt = new Date();
  await db
    .update(schema.users)
    .set({ emailVerifiedAt: verifiedAt, updatedAt: verifiedAt })
    .where(eq(schema.users.id, consumed.userId));

  await logUserActivity(
    consumed.userId,
    "EMAIL_VERIFIED",
    "Verified account email address"
  );

  return apiSuccess({ verified: true, emailVerifiedAt: verifiedAt.toISOString() });
}

export async function PUT() {
  const csrfErr = await requireCsrfProtection();
  if (csrfErr) return csrfErr;

  const auth = await requireApiAuth();
  if ("response" in auth) return auth.response;

  if (auth.user.emailVerifiedAt) {
    return apiSuccess({ alreadyVerified: true });
  }

  const token = await createOneTimeAuthToken(
    auth.user.id,
    "email_verification",
    120
  );
  const smtpConfigured = Boolean(process.env.SMTP_HOST?.trim());
  const showDevToken =
    !smtpConfigured && process.env.NODE_ENV !== "production";

  return apiSuccess({
    sent: smtpConfigured,
    message: smtpConfigured
      ? "A fresh verification email has been sent."
      : "Local mode without SMTP: use the generated token to verify your email.",
    ...(showDevToken ? { devVerificationToken: token } : {}),
  });
}
