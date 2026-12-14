import { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import {
  getPublicAiStatusForUser,
  invokeAiProvider,
  resolveAiConfigForUser,
} from "@/lib/ai/provider";
import {
  apiError,
  apiSuccess,
  handleAiOrUnexpectedError,
  requireApiAuth,
  requireCsrfProtection,
} from "@/lib/http/api-helpers";
import { encryptSecret, maskApiKey } from "@/lib/security/crypto";
import { checkRateLimit } from "@/lib/security/rate-limit";
import {
  aiConfigSchema,
  validateSafeExternalUrl,
} from "@/lib/security/validation";
import { logUserActivity } from "@/lib/services/project-service";

export async function PUT(req: NextRequest) {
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

  const parsed = aiConfigSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message || "Invalid AI settings.",
      400
    );
  }

  const { provider, model, baseUrl, apiKey, clearApiKey, temperature } =
    parsed.data;

  let cleanBaseUrl: string | null = null;
  if (baseUrl) {
    const check = validateSafeExternalUrl(baseUrl, {
      allowLocalhost:
        process.env.ALLOW_LOCALHOST_AI === "true" ||
        process.env.NODE_ENV !== "production",
    });
    if (!check.ok) {
      return apiError("INVALID_AI_URL", check.error, 400);
    }
    cleanBaseUrl = check.url;
  }

  if (provider === "openai-compatible" && !cleanBaseUrl) {
    return apiError(
      "BASE_URL_REQUIRED",
      "Custom OpenAI-compatible provider requires a Base URL.",
      400
    );
  }

  const db = await getDb();
  const existing = await db
    .select()
    .from(schema.userAiConfigs)
    .where(eq(schema.userAiConfigs.userId, auth.user.id))
    .limit(1);

  const existingRow = existing[0];
  let encryptedApiKey = existingRow?.encryptedApiKey ?? null;
  let apiKeyLast4 = existingRow?.apiKeyLast4 ?? null;

  if (clearApiKey) {
    encryptedApiKey = null;
    apiKeyLast4 = null;
  } else if (apiKey && apiKey.trim().length > 0) {
    encryptedApiKey = encryptSecret(apiKey.trim());
    apiKeyLast4 = maskApiKey(apiKey.trim());
  }

  if (existingRow) {
    await db
      .update(schema.userAiConfigs)
      .set({
        provider,
        model,
        baseUrl: cleanBaseUrl,
        encryptedApiKey,
        apiKeyLast4,
        temperature,
        updatedAt: new Date(),
      })
      .where(eq(schema.userAiConfigs.id, existingRow.id));
  } else {
    await db.insert(schema.userAiConfigs).values({
      userId: auth.user.id,
      provider,
      model,
      baseUrl: cleanBaseUrl,
      encryptedApiKey,
      apiKeyLast4,
      temperature,
    });
  }

  await logUserActivity(
    auth.user.id,
    "AI_CONFIG_UPDATED",
    `Configured AI provider (${provider} / ${model})`
  );

  const aiStatus = await getPublicAiStatusForUser(auth.user.id);
  return apiSuccess({ aiStatus });
}

export async function POST() {
  const csrfErr = await requireCsrfProtection();
  if (csrfErr) return csrfErr;

  const auth = await requireApiAuth();
  if ("response" in auth) return auth.response;

  const rl = checkRateLimit(`ai-test:${auth.user.id}`, 12, 60 * 1000);
  if (!rl.allowed) {
    return apiError("RATE_LIMITED", "Too many AI connection tests.", 429);
  }

  try {
    const config = await resolveAiConfigForUser(auth.user.id);
    const start = Date.now();
    const reply = await invokeAiProvider(config, {
      systemPrompt: "Respond briefly to confirm API connectivity.",
      userPrompt: 'Reply with JSON: {"connected": true}',
      expectJson: true,
      timeoutMs: 20000,
    });
    const latencyMs = Date.now() - start;

    return apiSuccess({
      connected: true,
      provider: config.provider,
      model: config.model,
      source: config.source,
      latencyMs,
      preview: reply.slice(0, 120),
    });
  } catch (err) {
    return handleAiOrUnexpectedError(err);
  }
}
