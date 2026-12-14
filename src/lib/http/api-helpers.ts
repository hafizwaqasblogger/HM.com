import { NextResponse } from "next/server";
import {
  getAuthenticatedUser,
  verifySameOriginRequest,
  type AuthenticatedUser,
} from "@/lib/security/session";
import {
  AiInvalidResponseError,
  AiNotConfiguredError,
  AiProviderError,
  AiRateLimitError,
  AiTimeoutError,
} from "@/lib/ai/provider";

export function apiSuccess<T>(data: T, status = 200) {
  return NextResponse.json({ ok: true, data }, { status });
}

export function apiError(
  code: string,
  message: string,
  status = 400,
  details?: unknown
) {
  return NextResponse.json(
    {
      ok: false,
      error: {
        code,
        message,
        ...(details !== undefined ? { details } : {}),
      },
    },
    { status }
  );
}

export async function requireApiAuth(): Promise<
  { user: AuthenticatedUser } | { response: NextResponse }
> {
  const user = await getAuthenticatedUser();
  if (!user) {
    return {
      response: apiError("UNAUTHORIZED", "Authentication required.", 401),
    };
  }
  return { user };
}

export async function requireCsrfProtection(): Promise<NextResponse | null> {
  const validOrigin = await verifySameOriginRequest();
  if (!validOrigin) {
    return apiError(
      "CSRF_FORBIDDEN",
      "Cross-origin request blocked by CSRF protection.",
      403
    );
  }
  return null;
}

export function handleAiOrUnexpectedError(err: unknown): NextResponse {
  if (err instanceof AiNotConfiguredError) {
    return apiError(err.code, err.message, 428);
  }
  if (err instanceof AiRateLimitError) {
    return apiError(err.code, err.message, 429);
  }
  if (err instanceof AiTimeoutError) {
    return apiError(err.code, err.message, 504);
  }
  if (err instanceof AiInvalidResponseError) {
    return apiError(err.code, err.message, 502);
  }
  if (err instanceof AiProviderError) {
    return apiError(err.code, err.message, 502);
  }
  // Safe generic message without leaking internal stack traces or credentials
  console.error(
    "[HM.com API Error]",
    err instanceof Error ? err.message : "Unknown error"
  );
  return apiError(
    "INTERNAL_ERROR",
    "An unexpected server error occurred. Please try again.",
    500
  );
}
