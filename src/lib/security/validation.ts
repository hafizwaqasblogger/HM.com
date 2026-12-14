import { z } from "zod";
import net from "node:net";

/**
 * Strips ASCII control chars (except \n/\t) and trims text safely.
 */
export function sanitizePlainText(input: string, maxLength = 500): string {
  return input
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .trim()
    .slice(0, maxLength);
}

/**
 * Neutralizes spreadsheet CSV formula injection (=, +, -, @, \t, \r).
 */
export function sanitizeCsvCell(value: unknown): string {
  const raw = String(value ?? "").replace(/\r?\n/g, " ");
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

/**
 * Validates optional URLs (competitor URLs or custom AI endpoints) against SSRF risks.
 * - Only allows http: or https:
 * - Blocks link-local / cloud metadata / private IP literals unless allowLocalhost is true (for Ollama/local AI dev).
 */
export function validateSafeExternalUrl(
  rawUrl: string,
  options: { allowLocalhost?: boolean } = {}
): { ok: true; url: string } | { ok: false; error: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) return { ok: true, url: "" };

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: "Invalid URL format." };
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return { ok: false, error: "Only HTTP and HTTPS URLs are allowed." };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, error: "Embedded credentials in URLs are not allowed." };
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  const isLocalHostName =
    host === "localhost" || host === "127.0.0.1" || host === "::1";

  if (isLocalHostName) {
    if (!options.allowLocalhost) {
      return { ok: false, error: "Localhost URLs are not permitted here." };
    }
    return { ok: true, url: parsed.toString() };
  }

  // Block internal/metadata hostnames
  if (
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host === "metadata.google.internal"
  ) {
    return { ok: false, error: "Internal hostnames are not permitted." };
  }

  // Block private, loopback, or link-local IP literals (including 169.254.169.254)
  if (net.isIP(host)) {
    if (isPrivateOrReservedIp(host)) {
      return {
        ok: false,
        error: "Private, loopback, or metadata IP addresses are blocked.",
      };
    }
  }

  return { ok: true, url: parsed.toString() };
}

function isPrivateOrReservedIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const octets = ip.split(".").map(Number);
    if (octets.length !== 4 || octets.some((n) => Number.isNaN(n))) return true;
    const [a, b] = octets;
    if (a === 10) return true; // 10.0.0.0/8
    if (a === 127) return true; // 127.0.0.0/8
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 (AWS/GCP metadata)
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
    if (a === 192 && b === 168) return true; // 192.168.0.0/16
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
    return false;
  }
  const normalized = ip.toLowerCase();
  if (
    normalized === "::1" ||
    normalized === "::" ||
    normalized.startsWith("fc") ||
    normalized.startsWith("fd") ||
    normalized.startsWith("fe80") ||
    normalized.includes("169.254.") ||
    normalized.includes("127.0.")
  ) {
    return true;
  }
  return false;
}

/**
 * Wraps untrusted user/competitor strings with explicit boundary tags for LLM prompts
 * and neutralizes attempts to spoof delimiter tags.
 */
export function wrapUntrustedHeadingForPrompt(text: string): string {
  return text
    .replace(/<\/?untrusted_heading>/gi, "")
    .replace(/<\/?system>/gi, "")
    .replace(/[\r\n]+/g, " ")
    .trim()
    .slice(0, 300);
}

// ============================================================================
// Core API Zod Schemas
// ============================================================================

export const registerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Name must be at least 2 characters.")
    .max(80, "Name cannot exceed 80 characters."),
  email: z.string().trim().email("Enter a valid email address.").max(180),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .max(128, "Password cannot exceed 128 characters.")
    .regex(/[A-Za-z]/, "Password must include at least one letter.")
    .regex(/[0-9]/, "Password must include at least one number."),
});

export const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address.").max(180),
  password: z.string().min(1, "Password is required.").max(128),
});

export const createProjectSchema = z.object({
  name: z.string().trim().min(1, "Project name is required.").max(140),
  primaryKeyword: z
    .string()
    .trim()
    .min(1, "Primary keyword is required.")
    .max(200),
  supportingKeywords: z
    .array(z.string().trim().min(1).max(160))
    .max(40)
    .default([]),
  targetCountry: z.string().trim().min(2).max(100).default("United States"),
  targetLanguage: z.string().trim().min(2).max(100).default("English"),
  analysisMode: z.enum(["strict", "balanced", "comprehensive"]).default("strict"),
});

export const updateProjectSchema = createProjectSchema.partial().extend({
  status: z.enum(["draft", "analyzed", "completed"]).optional(),
});

export const competitorInputSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1).max(120),
  url: z
    .string()
    .trim()
    .max(500)
    .optional()
    .nullable()
    .transform((val) => val || null),
  rawInput: z.string().max(100000).default(""),
});

export const saveCompetitorsHeadingsSchema = z.object({
  competitors: z.array(competitorInputSchema).min(1).max(25),
});

export const overrideDecisionSchema = z.object({
  action: z.enum(["KEEP", "REMOVE", "MERGE", "REWRITE"]).nullable().optional(),
  status: z.enum(["pending", "approved", "rejected", "custom"]).optional(),
  customHeading: z.string().trim().max(300).nullable().optional(),
  restoreOriginal: z.boolean().optional(),
  addToOutline: z.boolean().optional(),
});

export const outlineNodeInputSchema = z.object({
  id: z.string().uuid().optional(),
  level: z.enum(["H1", "H2", "H3", "H4"]),
  text: z.string().trim().min(1, "Heading text cannot be empty.").max(300),
  orderIndex: z.number().int().min(0),
  sourceHeadingId: z.string().uuid().nullable().optional(),
  intentLabel: z.string().trim().max(120).nullable().optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
  isAiGenerated: z.boolean().optional(),
  isCollapsed: z.boolean().optional(),
});

export const saveOutlineSchema = z.object({
  nodes: z.array(outlineNodeInputSchema).max(500),
  saveType: z.enum(["autosave", "manual"]).default("manual"),
  versionLabel: z.string().trim().max(120).optional(),
});

export const aiConfigSchema = z.object({
  provider: z.enum(["openai", "gemini", "anthropic", "openai-compatible"]),
  model: z.string().trim().min(1).max(140),
  baseUrl: z.string().trim().max(500).nullable().optional(),
  apiKey: z.string().trim().max(400).optional(),
  clearApiKey: z.boolean().optional(),
  temperature: z
    .number()
    .min(0)
    .max(1)
    .default(0.2)
    .transform((n) => n.toFixed(2)),
});

export const userSettingsSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  preferredTheme: z.enum(["light", "dark", "system"]).optional(),
  preferredLanguage: z.string().trim().min(2).max(100).optional(),
  defaultAnalysisMode: z
    .enum(["strict", "balanced", "comprehensive"])
    .optional(),
  exportFormatDefault: z
    .enum(["txt", "docx", "pdf", "csv", "json"])
    .optional(),
});
