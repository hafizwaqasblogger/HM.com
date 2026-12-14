import { NextRequest } from "next/server";
import { and, asc, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import {
  apiError,
  apiSuccess,
  requireApiAuth,
  requireCsrfProtection,
} from "@/lib/http/api-helpers";
import {
  getFullProjectWorkspace,
  getOwnedProjectOrNull,
  logUserActivity,
} from "@/lib/services/project-service";
import type { OutlineNodeSnapshot } from "@/types/seo";

const restoreSchema = z.object({
  mode: z.enum(["ai_initial", "version"]),
  versionId: z.string().uuid().optional(),
});

export async function POST(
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

  const parsed = restoreSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Invalid restore parameters.", 400);
  }

  const db = await getDb();

  let targetVersion;
  if (parsed.data.mode === "version") {
    if (!parsed.data.versionId) {
      return apiError("VERSION_ID_REQUIRED", "Version ID is required.", 400);
    }
    const rows = await db
      .select()
      .from(schema.outlineVersions)
      .where(
        and(
          eq(schema.outlineVersions.id, parsed.data.versionId),
          eq(schema.outlineVersions.projectId, projectId)
        )
      )
      .limit(1);
    targetVersion = rows[0];
  } else {
    const rows = await db
      .select()
      .from(schema.outlineVersions)
      .where(
        and(
          eq(schema.outlineVersions.projectId, projectId),
          eq(schema.outlineVersions.saveType, "ai_initial")
        )
      )
      .orderBy(desc(schema.outlineVersions.createdAt))
      .limit(1);
    targetVersion = rows[0];
  }

  if (!targetVersion) {
    return apiError(
      "VERSION_NOT_FOUND",
      "No matching saved or AI-generated outline version was found.",
      404
    );
  }

  // Save a pre-restore checkpoint of the current outline first
  const currentNodes = await db
    .select()
    .from(schema.outlineNodes)
    .where(eq(schema.outlineNodes.projectId, projectId))
    .orderBy(asc(schema.outlineNodes.orderIndex));

  if (currentNodes.length > 0) {
    const preRestoreSnapshot: OutlineNodeSnapshot[] = currentNodes.map((n) => ({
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

    await db.insert(schema.outlineVersions).values({
      projectId,
      label: "Before Restore Checkpoint",
      saveType: "pre_restore",
      snapshot: preRestoreSnapshot,
    });
  }

  await db
    .delete(schema.outlineNodes)
    .where(eq(schema.outlineNodes.projectId, projectId));

  if (targetVersion.snapshot.length > 0) {
    await db.insert(schema.outlineNodes).values(
      targetVersion.snapshot.map((n, index) => ({
        projectId,
        level: n.level,
        text: n.text,
        orderIndex: index,
        sourceHeadingId: n.sourceHeadingId,
        intentLabel: n.intentLabel,
        notes: n.notes,
        isAiGenerated: n.isAiGenerated,
        isCollapsed: n.isCollapsed,
      }))
    );
  }

  await logUserActivity(
    auth.user.id,
    "OUTLINE_RESTORED",
    `Restored outline "${targetVersion.label}" in "${project.name}"`,
    projectId
  );

  const workspace = await getFullProjectWorkspace(projectId, auth.user.id);
  return apiSuccess(workspace);
}
