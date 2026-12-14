import { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import {
  apiError,
  apiSuccess,
  requireApiAuth,
  requireCsrfProtection,
} from "@/lib/http/api-helpers";
import { saveOutlineSchema } from "@/lib/security/validation";
import { validateOutlineHierarchy } from "@/lib/seo/outline-validator";
import {
  getFullProjectWorkspace,
  getOwnedProjectOrNull,
  logUserActivity,
} from "@/lib/services/project-service";
import type { OutlineNodeSnapshot } from "@/types/seo";

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const csrfErr = await requireCsrfProtection();
  if (csrfErr) return csrfErr;

  const auth = await requireApiAuth();
  if ("response" in auth) return auth.response;

  const { id: projectId } = await context.params;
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

  const parsed = saveOutlineSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message || "Invalid outline structure.",
      400
    );
  }

  const db = await getDb();
  await db
    .delete(schema.outlineNodes)
    .where(eq(schema.outlineNodes.projectId, projectId));

  const sortedInputs = [...parsed.data.nodes].sort(
    (a, b) => a.orderIndex - b.orderIndex
  );

  const inserted =
    sortedInputs.length > 0
      ? await db
          .insert(schema.outlineNodes)
          .values(
            sortedInputs.map((n, index) => ({
              projectId,
              level: n.level,
              text: n.text,
              orderIndex: index,
              sourceHeadingId: n.sourceHeadingId ?? null,
              intentLabel: n.intentLabel ?? null,
              notes: n.notes ?? null,
              isAiGenerated: n.isAiGenerated ?? false,
              isCollapsed: n.isCollapsed ?? false,
            }))
          )
          .returning()
      : [];

  const snapshot: OutlineNodeSnapshot[] = inserted.map((n) => ({
    id: n.id,
    level: n.level as OutlineNodeSnapshot["level"],
    text: n.text,
    orderIndex: n.orderIndex,
    sourceHeadingId: n.sourceHeadingId,
    intentLabel: n.intentLabel,
    notes: n.notes,
    isAiGenerated: n.isAiGenerated,
    isCollapsed: n.isCollapsed,
  }));

  if (parsed.data.saveType === "manual" || parsed.data.versionLabel) {
    await db.insert(schema.outlineVersions).values({
      projectId,
      label:
        parsed.data.versionLabel ||
        `Manual Save (${new Date().toLocaleTimeString("en-US", {
          hour: "2-digit",
          minute: "2-digit",
        })})`,
      saveType: parsed.data.saveType,
      snapshot,
    });
    await logUserActivity(
      auth.user.id,
      "OUTLINE_SAVED",
      `Saved outline snapshot for "${project.name}"`,
      projectId
    );
  }

  await db
    .update(schema.projects)
    .set({ updatedAt: new Date() })
    .where(eq(schema.projects.id, projectId));

  const workspace = await getFullProjectWorkspace(projectId, auth.user.id);
  const hierarchyIssues = validateOutlineHierarchy(
    snapshot,
    project.primaryKeyword
  );

  return apiSuccess({
    ...workspace,
    hierarchyIssues,
  });
}
