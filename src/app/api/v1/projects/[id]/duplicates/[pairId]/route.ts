import { NextRequest } from "next/server";
import { and, eq } from "drizzle-orm";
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
} from "@/lib/services/project-service";

const updateDupSchema = z.object({
  resolvedByUser: z.boolean().optional(),
  shouldMerge: z.boolean().optional(),
  retainedHeadingId: z.string().uuid().nullable().optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string; pairId: string }> }
) {
  const csrfErr = await requireCsrfProtection();
  if (csrfErr) return csrfErr;

  const auth = await requireApiAuth();
  if ("response" in auth) return auth.response;

  const { id: projectId, pairId } = await context.params;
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

  const parsed = updateDupSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Invalid duplicate update payload.", 400);
  }

  const db = await getDb();
  await db
    .update(schema.duplicatePairs)
    .set(parsed.data)
    .where(
      and(
        eq(schema.duplicatePairs.id, pairId),
        eq(schema.duplicatePairs.projectId, projectId)
      )
    );

  const workspace = await getFullProjectWorkspace(projectId, auth.user.id);
  return apiSuccess(workspace);
}
