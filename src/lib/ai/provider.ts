import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { decryptSecret, maskApiKey } from "@/lib/security/crypto";
import { validateSafeExternalUrl } from "@/lib/security/validation";
import type { AIProviderType } from "@/types/seo";

export class AiNotConfiguredError extends Error {
  readonly code = "AI_NOT_CONFIGURED";
  constructor(
    message = "No AI provider is configured. Add your API key in Settings -> AI Provider Configuration or set server environment variables (OPENAI_API_KEY, GEMINI_API_KEY, or ANTHROPIC_API_KEY)."
  ) {
    super(message);
    this.name = "AiNotConfiguredError";
  }
}

export class AiRateLimitError extends Error {
  readonly code = "AI_RATE_LIMITED";
  constructor(message = "The AI provider rate limit was exceeded. Please wait and retry.") {
    super(message);
    this.name = "AiRateLimitError";
  }
}

export class AiTimeoutError extends Error {
  readonly code = "AI_TIMEOUT";
  constructor(message = "The AI provider request timed out.") {
    super(message);
    this.name = "AiTimeoutError";
  }
}

export class AiProviderError extends Error {
  readonly code = "AI_PROVIDER_ERROR";
  readonly status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.name = "AiProviderError";
    this.status = status;
  }
}

export class AiInvalidResponseError extends Error {
  readonly code = "AI_INVALID_RESPONSE";
  constructor(message = "AI returned a malformed or schema-invalid response.") {
    super(message);
    this.name = "AiInvalidResponseError";
  }
}

export interface ResolvedAiConfig {
  provider: AIProviderType;
  model: string;
  baseUrl: string | null;
  apiKey: string;
  temperature: number;
  source: "user_db" | "server_env";
}

export interface PublicAiStatus {
  isConfigured: boolean;
  provider: AIProviderType;
  model: string;
  baseUrl: string | null;
  hasUserKey: boolean;
  apiKeyMask: string | null;
  source: "user_db" | "server_env" | "none";
  temperature: number;
}

const DEFAULT_MODELS: Record<AIProviderType, string> = {
  openai: "gpt-4o-mini",
  gemini: "gemini-2.5-flash",
  anthropic: "claude-3-5-sonnet-latest",
  "openai-compatible": "llama-3.1-70b-versatile",
};

function getEnvFallbackConfig(): ResolvedAiConfig | null {
  const customBase = process.env.AI_CUSTOM_BASE_URL?.trim();
  const customKey = process.env.AI_CUSTOM_API_KEY?.trim();
  const customModel = process.env.AI_CUSTOM_MODEL?.trim();
  const preferred = process.env.AI_DEFAULT_PROVIDER?.trim() as
    | AIProviderType
    | undefined;

  if (preferred === "openai-compatible" && customBase) {
    return {
      provider: "openai-compatible",
      model: customModel || process.env.AI_DEFAULT_MODEL || DEFAULT_MODELS["openai-compatible"],
      baseUrl: customBase,
      apiKey: customKey || "local-no-key",
      temperature: 0.2,
      source: "server_env",
    };
  }

  if (preferred === "gemini" && process.env.GEMINI_API_KEY?.trim()) {
    return {
      provider: "gemini",
      model: process.env.AI_DEFAULT_MODEL || DEFAULT_MODELS.gemini,
      baseUrl: null,
      apiKey: process.env.GEMINI_API_KEY.trim(),
      temperature: 0.2,
      source: "server_env",
    };
  }

  if (preferred === "anthropic" && process.env.ANTHROPIC_API_KEY?.trim()) {
    return {
      provider: "anthropic",
      model: process.env.AI_DEFAULT_MODEL || DEFAULT_MODELS.anthropic,
      baseUrl: null,
      apiKey: process.env.ANTHROPIC_API_KEY.trim(),
      temperature: 0.2,
      source: "server_env",
    };
  }

  if (process.env.OPENAI_API_KEY?.trim()) {
    return {
      provider: "openai",
      model: process.env.AI_DEFAULT_MODEL || DEFAULT_MODELS.openai,
      baseUrl: customBase || null,
      apiKey: process.env.OPENAI_API_KEY.trim(),
      temperature: 0.2,
      source: "server_env",
    };
  }

  if (process.env.GEMINI_API_KEY?.trim()) {
    return {
      provider: "gemini",
      model: DEFAULT_MODELS.gemini,
      baseUrl: null,
      apiKey: process.env.GEMINI_API_KEY.trim(),
      temperature: 0.2,
      source: "server_env",
    };
  }

  if (process.env.ANTHROPIC_API_KEY?.trim()) {
    return {
      provider: "anthropic",
      model: DEFAULT_MODELS.anthropic,
      baseUrl: null,
      apiKey: process.env.ANTHROPIC_API_KEY.trim(),
      temperature: 0.2,
      source: "server_env",
    };
  }

  if (customBase) {
    return {
      provider: "openai-compatible",
      model: customModel || DEFAULT_MODELS["openai-compatible"],
      baseUrl: customBase,
      apiKey: customKey || "local-no-key",
      temperature: 0.2,
      source: "server_env",
    };
  }

  return null;
}

export async function getPublicAiStatusForUser(
  userId: string
): Promise<PublicAiStatus> {
  const db = await getDb();
  const rows = await db
    .select()
    .from(schema.userAiConfigs)
    .where(eq(schema.userAiConfigs.userId, userId))
    .limit(1);

  const userRow = rows[0];
  if (userRow && (userRow.encryptedApiKey || userRow.provider === "openai-compatible")) {
    const hasKey = Boolean(userRow.encryptedApiKey);
    const provider = userRow.provider as AIProviderType;
    const isCompatibleConfigured =
      provider === "openai-compatible" && Boolean(userRow.baseUrl);
    if (hasKey || isCompatibleConfigured) {
      return {
        isConfigured: true,
        provider,
        model: userRow.model,
        baseUrl: userRow.baseUrl,
        hasUserKey: hasKey,
        apiKeyMask: userRow.apiKeyLast4 ? maskApiKey(userRow.apiKeyLast4) : null,
        source: "user_db",
        temperature: Number(userRow.temperature) || 0.2,
      };
    }
  }

  const envConfig = getEnvFallbackConfig();
  if (envConfig) {
    return {
      isConfigured: true,
      provider: envConfig.provider,
      model: envConfig.model,
      baseUrl: envConfig.baseUrl,
      hasUserKey: false,
      apiKeyMask: "Server Env",
      source: "server_env",
      temperature: envConfig.temperature,
    };
  }

  return {
    isConfigured: false,
    provider: (userRow?.provider as AIProviderType) || "openai",
    model: userRow?.model || DEFAULT_MODELS.openai,
    baseUrl: userRow?.baseUrl || null,
    hasUserKey: false,
    apiKeyMask: null,
    source: "none",
    temperature: Number(userRow?.temperature) || 0.2,
  };
}

export async function resolveAiConfigForUser(
  userId: string
): Promise<ResolvedAiConfig> {
  const db = await getDb();
  const rows = await db
    .select()
    .from(schema.userAiConfigs)
    .where(eq(schema.userAiConfigs.userId, userId))
    .limit(1);

  const userRow = rows[0];
  if (userRow) {
    const provider = userRow.provider as AIProviderType;
    if (userRow.encryptedApiKey) {
      const apiKey = decryptSecret(userRow.encryptedApiKey);
      return {
        provider,
        model: userRow.model || DEFAULT_MODELS[provider],
        baseUrl: userRow.baseUrl,
        apiKey,
        temperature: Number(userRow.temperature) || 0.2,
        source: "user_db",
      };
    }
    if (provider === "openai-compatible" && userRow.baseUrl) {
      return {
        provider,
        model: userRow.model || DEFAULT_MODELS[provider],
        baseUrl: userRow.baseUrl,
        apiKey: "local-no-key",
        temperature: Number(userRow.temperature) || 0.2,
        source: "user_db",
      };
    }
  }

  const envConfig = getEnvFallbackConfig();
  if (envConfig) return envConfig;

  throw new AiNotConfiguredError();
}

export interface AiCompletionRequest {
  systemPrompt: string;
  userPrompt: string;
  expectJson: boolean;
  timeoutMs?: number;
}

export async function invokeAiProvider(
  config: ResolvedAiConfig,
  req: AiCompletionRequest
): Promise<string> {
  const timeoutMs = req.timeoutMs ?? 60000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    if (config.provider === "openai" || config.provider === "openai-compatible") {
      const rawBase =
        config.baseUrl?.trim() || "https://api.openai.com/v1";
      const safe = validateSafeExternalUrl(rawBase, {
        allowLocalhost:
          process.env.ALLOW_LOCALHOST_AI === "true" ||
          process.env.NODE_ENV !== "production",
      });
      if (!safe.ok) {
        throw new AiProviderError(`Invalid AI endpoint URL: ${safe.error}`);
      }
      const endpoint = safe.url.replace(/\/+$/, "").endsWith("/chat/completions")
        ? safe.url.replace(/\/+$/, "")
        : `${safe.url.replace(/\/+$/, "")}/chat/completions`;

      const body: Record<string, unknown> = {
        model: config.model,
        temperature: config.temperature,
        messages: [
          { role: "system", content: req.systemPrompt },
          { role: "user", content: req.userPrompt },
        ],
      };
      if (req.expectJson && config.provider === "openai") {
        body.response_format = { type: "json_object" };
      }

      const res = await fetch(endpoint, {
        method: "POST",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${config.apiKey}`,
        },
        body: JSON.stringify(body),
      });

      return await handleOpenAiLikeResponse(res);
    }

    if (config.provider === "gemini") {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        config.model
      )}:generateContent`;

      const res = await fetch(endpoint, {
        method: "POST",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": config.apiKey,
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: req.systemPrompt }],
          },
          contents: [
            {
              role: "user",
              parts: [{ text: req.userPrompt }],
            },
          ],
          generationConfig: {
            temperature: config.temperature,
            ...(req.expectJson ? { responseMimeType: "application/json" } : {}),
          },
        }),
      });

      if (res.status === 429) throw new AiRateLimitError();
      if (!res.ok) {
        const msg = await safeExtractProviderError(res);
        throw new AiProviderError(`Gemini API error (${res.status}): ${msg}`, res.status);
      }

      const data = (await res.json()) as {
        candidates?: Array<{
          content?: { parts?: Array<{ text?: string }> };
        }>;
      };
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) {
        throw new AiInvalidResponseError("Gemini returned an empty completion.");
      }
      return text;
    }

    if (config.provider === "anthropic") {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          "x-api-key": config.apiKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: config.model,
          max_tokens: 4096,
          temperature: config.temperature,
          system: req.systemPrompt,
          messages: [{ role: "user", content: req.userPrompt }],
        }),
      });

      if (res.status === 429) throw new AiRateLimitError();
      if (!res.ok) {
        const msg = await safeExtractProviderError(res);
        throw new AiProviderError(`Anthropic API error (${res.status}): ${msg}`, res.status);
      }

      const data = (await res.json()) as {
        content?: Array<{ type?: string; text?: string }>;
      };
      const textBlock = data.content?.find((c) => c.type === "text")?.text;
      if (!textBlock) {
        throw new AiInvalidResponseError("Anthropic returned an empty completion.");
      }
      return textBlock;
    }

    throw new AiProviderError(`Unsupported provider: ${String(config.provider)}`);
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new AiTimeoutError();
    }
    if (error instanceof Error && error.name === "AbortError") {
      throw new AiTimeoutError();
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

async function handleOpenAiLikeResponse(res: Response): Promise<string> {
  if (res.status === 429) {
    throw new AiRateLimitError();
  }
  if (!res.ok) {
    const msg = await safeExtractProviderError(res);
    throw new AiProviderError(`AI provider error (${res.status}): ${msg}`, res.status);
  }
  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = data.choices?.[0]?.message?.content;
  if (!content || typeof content !== "string") {
    throw new AiInvalidResponseError(
      "AI provider response did not include message content."
    );
  }
  return content;
}

async function safeExtractProviderError(res: Response): Promise<string> {
  try {
    const text = await res.text();
    const parsed = JSON.parse(text) as { error?: { message?: string } | string; message?: string };
    if (typeof parsed.error === "string") return parsed.error.slice(0, 200);
    if (parsed.error?.message) return parsed.error.message.slice(0, 200);
    if (parsed.message) return parsed.message.slice(0, 200);
    return text.slice(0, 200);
  } catch {
    return res.statusText || "Request failed";
  }
}

export function extractJsonObjectFromText(raw: string): unknown {
  const trimmed = raw.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    // Strip markdown code fences if present
    const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenceMatch) {
      return JSON.parse(fenceMatch[1].trim());
    }
    const firstBrace = trimmed.indexOf("{");
    const lastBrace = trimmed.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(trimmed.slice(firstBrace, lastBrace + 1));
    }
    throw new AiInvalidResponseError("AI response did not contain valid JSON.");
  }
}
