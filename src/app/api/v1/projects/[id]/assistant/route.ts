import { NextRequest } from "next/server";
import { z } from "zod";
import { getDb, schema } from "@/db";
import {
  runProjectAiAssistant,
  type AssistantActionType,
} from "@/lib/ai/assistant-engine";
import { resolveAiConfigForUser } from "@/lib/ai/provider";
import {
  apiError,
  apiSuccess,
  handleAiOrUnexpectedError,
  requireApiAuth,
  requireCsrfProtection,
} from "@/lib/http/api-helpers";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { getFullProjectWorkspace } from "@/lib/services/project-service";

const assistantRequestSchema = z.object({
  actionType: z
    .enum([
      "chat",
      "explain_decision",
      "improve_heading",
      "suggest_alternative",
      "reorganize_outline",
      "compare_headings",
      "find_missing_intent",
      "quality_review",
    ])
    .default("chat"),
  message: z.string().trim().min(1, "Enter a question or prompt.").max(2000),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const csrfErr = await requireCsrfProtection();
  if (csrfErr) return csrfErr;

  const auth = await requireApiAuth();
  if ("response" in auth) return auth.response;

  const rl = checkRateLimit(`ai-assistant:${auth.user.id}`, 30, 5 * 60 * 1000);
  if (!rl.allowed) {
    return apiError(
      "RATE_LIMITED",
      `Assistant rate limit reached. Try again in ${rl.retryAfterSeconds}s.`,
      429
    );
  }

  const { id: projectId } = await context.params;
  const workspace = await getFullProjectWorkspace(projectId, auth.user.id);
  if (!workspace) {
    return apiError("PROJECT_NOT_FOUND", "Project not found.", 404);
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return apiError("INVALID_JSON", "Invalid JSON.", 400);
  }

  const parsed = assistantRequestSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message || "Invalid assistant prompt.",
      400
    );
  }

  try {
    const aiConfig = await resolveAiConfigForUser(auth.user.id);
    const decisionByHeading = new Map(
      workspace.headingDecisions.map((d) => [d.headingId, d])
    );

    const response = await runProjectAiAssistant({
      aiConfig,
      actionType: parsed.data.actionType as AssistantActionType,
      userMessage: parsed.data.message,
      context: {
        projectName: workspace.project.name,
        primaryKeyword: workspace.project.primaryKeyword,
        supportingKeywords: workspace.project.supportingKeywords,
        targetCountry: workspace.project.targetCountry,
        targetLanguage: workspace.project.targetLanguage,
        analysisMode: workspace.project.analysisMode,
        headings: workspace.headings.map((h) => {
          const dec = decisionByHeading.get(h.id);
          return {
            id: h.id,
            originalText: h.originalText,
            originalLevel: h.originalLevel,
            competitorName: h.competitorName,
            action: dec?.effectiveAction,
            detectedIntent: dec?.detectedIntent,
            reasoning: dec?.reasoning,
          };
        }),
        intentGroups: workspace.intentGroups.map((g) => ({
          groupName: g.groupName,
          intentCategory: g.intentCategory,
          primaryRecommendedHeading: g.primaryRecommendedHeading,
          reasoning: g.reasoning,
        })),
        outline: workspace.outlineNodes,
      },
    });

    const db = await getDb();
    const [userMsg, aiMsg] = await db
      .insert(schema.assistantMessages)
      .values([
        {
          projectId,
          role: "user",
          actionType: parsed.data.actionType,
          content: parsed.data.message,
          structuredPayload: null,
        },
        {
          projectId,
          role: "assistant",
          actionType: parsed.data.actionType,
          content: response.answer,
          structuredPayload: {
            suggestedHeadings: response.suggestedHeadings ?? null,
            suggestedOutline: response.suggestedOutline ?? null,
          },
        },
      ])
      .returning();

    return apiSuccess({
      userMessage: userMsg,
      assistantMessage: aiMsg,
      structured: response,
    });
  } catch (err) {
    return handleAiOrUnexpectedError(err);
  }
}
