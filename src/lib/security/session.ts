import { cookies, headers } from "next/headers";
import { and, eq, gt, isNull } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { generateOpaqueToken, sha256Hex } from "./crypto";

export const SESSION_COOKIE_NAME = "hm_session";
const SESSION_TTL_DAYS = 14;

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  emailVerifiedAt: Date | null;
  role: string;
  preferredTheme: string;
  preferredLanguage: string;
  defaultAnalysisMode: string;
  exportFormatDefault: string;
}

export async function createSession(
  userId: string,
  meta?: { userAgent?: string | null; ipAddress?: string | null }
): Promise<{ rawToken: string; expiresAt: Date }> {
  const db = await getDb();
  const rawToken = generateOpaqueToken(32);
  const tokenHash = sha256Hex(rawToken);
  const expiresAt = new Date(
    Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000
  );

  await db.insert(schema.sessions).values({
    userId,
    tokenHash,
    expiresAt,
    userAgent: meta?.userAgent?.slice(0, 300) ?? null,
    ipAddress: meta?.ipAddress?.slice(0, 80) ?? null,
  });

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });

  return { rawToken, expiresAt };
}

export async function revokeCurrentSession(): Promise<void> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (rawToken) {
    const db = await getDb();
    await db
      .delete(schema.sessions)
      .where(eq(schema.sessions.tokenHash, sha256Hex(rawToken)));
  }
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export async function getAuthenticatedUser(
  explicitToken?: string
): Promise<AuthenticatedUser | null> {
  let rawToken = explicitToken;
  if (!rawToken) {
    try {
      const cookieStore = await cookies();
      rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    } catch {
      return null;
    }
  }
  if (!rawToken) return null;

  const db = await getDb();
  const now = new Date();
  const tokenHash = sha256Hex(rawToken);

  const rows = await db
    .select({
      user: schema.users,
      sessionId: schema.sessions.id,
    })
    .from(schema.sessions)
    .innerJoin(schema.users, eq(schema.sessions.userId, schema.users.id))
    .where(
      and(
        eq(schema.sessions.tokenHash, tokenHash),
        gt(schema.sessions.expiresAt, now)
      )
    )
    .limit(1);

  if (rows.length === 0) return null;

  const { user } = rows[0];
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    emailVerifiedAt: user.emailVerifiedAt,
    role: user.role,
    preferredTheme: user.preferredTheme,
    preferredLanguage: user.preferredLanguage,
    defaultAnalysisMode: user.defaultAnalysisMode,
    exportFormatDefault: user.exportFormatDefault,
  };
}

/**
 * Validates same-origin headers on mutating API calls to block cross-site CSRF.
 */
export async function verifySameOriginRequest(): Promise<boolean> {
  try {
    const hdrs = await headers();
    const origin = hdrs.get("origin");
    const host = hdrs.get("host");
    if (!origin) {
      // Same-origin non-CORS requests from curl/CLI or server tests may omit Origin;
      // check Sec-Fetch-Site if sent by browsers.
      const secFetchSite = hdrs.get("sec-fetch-site");
      if (secFetchSite && secFetchSite !== "same-origin" && secFetchSite !== "none") {
        return false;
      }
      return true;
    }
    if (!host) return false;
    const originHost = new URL(origin).host.toLowerCase();
    return originHost === host.toLowerCase();
  } catch {
    return false;
  }
}

export async function getClientIdentifier(): Promise<string> {
  try {
    const hdrs = await headers();
    const forwarded = hdrs.get("x-forwarded-for")?.split(",")[0]?.trim();
    const realIp = hdrs.get("x-real-ip")?.trim();
    return forwarded || realIp || "local";
  } catch {
    return "local";
  }
}

export async function createOneTimeAuthToken(
  userId: string,
  type: "email_verification" | "password_reset",
  ttlMinutes = 60
): Promise<string> {
  const db = await getDb();
  const rawToken = generateOpaqueToken(32);
  const tokenHash = sha256Hex(rawToken);
  const expiresAt = new Date(Date.now() + ttlMinutes * 60 * 1000);

  await db.insert(schema.authTokens).values({
    userId,
    type,
    tokenHash,
    expiresAt,
  });

  return rawToken;
}

export async function consumeOneTimeAuthToken(
  rawToken: string,
  type: "email_verification" | "password_reset"
): Promise<{ userId: string } | null> {
  const db = await getDb();
  const tokenHash = sha256Hex(rawToken);
  const now = new Date();

  const found = await db
    .select()
    .from(schema.authTokens)
    .where(
      and(
        eq(schema.authTokens.tokenHash, tokenHash),
        eq(schema.authTokens.type, type),
        gt(schema.authTokens.expiresAt, now),
        isNull(schema.authTokens.consumedAt)
      )
    )
    .limit(1);

  if (found.length === 0) return null;

  await db
    .update(schema.authTokens)
    .set({ consumedAt: now })
    .where(eq(schema.authTokens.id, found[0].id));

  return { userId: found[0].userId };
}
