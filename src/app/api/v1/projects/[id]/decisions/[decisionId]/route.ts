import { NextRequest } from "next/server";
import { and, asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import {
  apiError,
  apiSuccess,
  requireApiAuth,
  requireCsrfProtection,
} from "@/lib/http/api-helpers";
import { overrideDecisionSchema } from "@/lib/security/validation";
import {
  getFullProjectWorkspace,
  getOwnedProjectOrNull,
  logUserActivity,
} from "@/lib/services/project-service";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string; decisionId: string }> }
) {
  const csrfErr = await requireCsrfProtection();
  if (csrfErr) return csrfErr;

  const auth = await requireApiAuth();
  if ("response" in auth) return auth.response;

  const { id: projectId, decisionId } = await context.params;
  const project = await getOwnedProjectOrNull(projectId, auth.user.id);
  if (!project) {
    return apiError("PROJECT_NOT_FOUND", "Project not found.", 404);
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return apiError("INVALID_JSON", "Invalid JSON.", 400);
  }

  const parsed = overrideDecisionSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message || "Invalid override payload.",
      400
    );
  }

  const db = await getDb();
  const rows = await db
    .select()
    .from(schema.headingAnalyses)
    .where(
      and(
        eq(schema.headingAnalyses.id, decisionId),
        eq(schema.headingAnalyses.projectId, projectId)
      )
    )
    .limit(1);

  const decision = rows[0];
  if (!decision) {
    return apiError("DECISION_NOT_FOUND", "Decision record not found.", 404);
  }

  const headingRows = await db
    .select()
    .from(schema.headings)
    .where(eq(schema.headings.id, decision.headingId))
    .limit(1);
  const originalHeading = headingRows[0];

  if (parsed.data.restoreOriginal) {
    await db
      .update(schema.headingAnalyses)
      .set({
        userOverrideAction: null,
        userOverrideStatus: "pending",
        userOverrideHeading: null,
        updatedAt: new Date(),
      })
      .where(eq(schema.headingAnalyses.id, decisionId));
  } else {
    const nextAction =
      parsed.data.action !== undefined
        ? parsed.data.action
        : decision.userOverrideAction;
    const nextStatus =
      parsed.data.status !== undefined
        ? parsed.data.status
        : parsed.data.action
          ? "custom"
          : decision.userOverrideStatus;
    const nextHeading =
      parsed.data.customHeading !== undefined
        ? parsed.data.customHeading
        : decision.userOverrideHeading;

    await db
      .update(schema.headingAnalyses)
      .set({
        userOverrideAction: nextAction,
        userOverrideStatus: nextStatus,
        userOverrideHeading: nextHeading,
        updatedAt: new Date(),
      })
      .where(eq(schema.headingAnalyses.id, decisionId));
  }

  if (parsed.data.addToOutline && originalHeading) {
    const existingOutline = await db
      .select()
      .from(schema.outlineNodes)
      .where(eq(schema.outlineNodes.projectId, projectId))
      .orderBy(asc(schema.outlineNodes.orderIndex));

    const alreadyLinked = existingOutline.some(
      (n) => n.sourceHeadingId === originalHeading.id
    );

    if (!alreadyLinked) {
      const targetText =
        parsed.data.customHeading ||
        decision.userOverrideHeading ||
        decision.suggestedHeading ||
        originalHeading.originalText;
      const level =
        decision.recommendedLevel === "H1" ||
        decision.recommendedLevel === "H2" ||
        decision.recommendedLevel === "H3" ||
        decision.recommendedLevel === "H4"
          ? decision.recommendedLevel
          : "H2";

      await db.insert(schema.outlineNodes).values({
        projectId,
        level: level === "H1" ? "H2" : level,
        text: targetText,
        orderIndex: existingOutline.length,
        sourceHeadingId: originalHeading.id,
        intentLabel: decision.detectedIntent,
        notes:
          decision.uniqueInfoToRetain.length > 0
            ? decision.uniqueInfoToRetain.join("; ")
            : null,
        isAiGenerated: false,
      });
    }
  }

  await logUserActivity(
    auth.user.id,
    "DECISION_UPDATED",
    `Updated heading decision in "${project.name}"`,
    projectId
  );

  const workspace = await getFullProjectWorkspace(projectId, auth.user.id);
  return apiSuccess(workspace);
}
