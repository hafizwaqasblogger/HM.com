import { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import {
  apiError,
  apiSuccess,
  requireCsrfProtection,
} from "@/lib/http/api-helpers";
import { checkRateLimit } from "@/lib/security/rate-limit";
import {
  createOneTimeAuthToken,
  getClientIdentifier,
} from "@/lib/security/session";

const forgotSchema = z.object({
  email: z.string().trim().email("Enter a valid email address.").max(180),
});

export async function POST(req: NextRequest) {
  const csrfErr = await requireCsrfProtection();
  if (csrfErr) return csrfErr;

  const clientIp = await getClientIdentifier();
  const rl = checkRateLimit(`auth-forgot:${clientIp}`, 8, 15 * 60 * 1000);
  if (!rl.allowed) {
    return apiError(
      "RATE_LIMITED",
      `Too many reset requests. Try again in ${rl.retryAfterSeconds}s.`,
      429
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return apiError("INVALID_JSON", "Invalid JSON.", 400);
  }

  const parsed = forgotSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Enter a valid email address.", 400);
  }

  const email = parsed.data.email.toLowerCase();
  const db = await getDb();
  const rows = await db
    .select({ id: schema.users.id })
    .from(schema.users)
    .where(eq(schema.users.email, email))
    .limit(1);

  let devResetToken: string | undefined;
  const smtpConfigured = Boolean(process.env.SMTP_HOST?.trim());

  if (rows[0]) {
    const token = await createOneTimeAuthToken(
      rows[0].id,
      "password_reset",
      30
    );
    if (!smtpConfigured && process.env.NODE_ENV !== "production") {
      devResetToken = token;
    }
  }

  return apiSuccess({
    message:
      "If an account exists for that email address, password reset instructions have been issued.",
    ...(devResetToken ? { devResetToken } : {}),
  });
}
