import { NextRequest } from "next/server";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import {
  apiError,
  apiSuccess,
  requireApiAuth,
  requireCsrfProtection,
} from "@/lib/http/api-helpers";
import { updateProjectSchema } from "@/lib/security/validation";
import {
  getFullProjectWorkspace,
  getOwnedProjectOrNull,
  logUserActivity,
} from "@/lib/services/project-service";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth();
  if ("response" in auth) return auth.response;

  const { id } = await context.params;
  const workspace = await getFullProjectWorkspace(id, auth.user.id);
  if (!workspace) {
    return apiError("PROJECT_NOT_FOUND", "Project not found.", 404);
  }

  return apiSuccess(workspace);
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const csrfErr = await requireCsrfProtection();
  if (csrfErr) return csrfErr;

  const auth = await requireApiAuth();
  if ("response" in auth) return auth.response;

  const { id } = await context.params;
  const existing = await getOwnedProjectOrNull(id, auth.user.id);
  if (!existing) {
    return apiError("PROJECT_NOT_FOUND", "Project not found.", 404);
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return apiError("INVALID_JSON", "Invalid JSON.", 400);
  }

  const parsed = updateProjectSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message || "Invalid update fields.",
      400
    );
  }

  const db = await getDb();
  const [updated] = await db
    .update(schema.projects)
    .set({
      ...parsed.data,
      updatedAt: new Date(),
    })
    .where(
      and(eq(schema.projects.id, id), eq(schema.projects.userId, auth.user.id))
    )
    .returning();

  await logUserActivity(
    auth.user.id,
    "PROJECT_UPDATED",
    `Updated project settings for "${updated.name}"`,
    updated.id
  );

  return apiSuccess({ project: updated });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const csrfErr = await requireCsrfProtection();
  if (csrfErr) return csrfErr;

  const auth = await requireApiAuth();
  if ("response" in auth) return auth.response;

  const { id } = await context.params;
  const existing = await getOwnedProjectOrNull(id, auth.user.id);
  if (!existing) {
    return apiError("PROJECT_NOT_FOUND", "Project not found.", 404);
  }

  const db = await getDb();
  await db
    .delete(schema.projects)
    .where(
      and(eq(schema.projects.id, id), eq(schema.projects.userId, auth.user.id))
    );

  await logUserActivity(
    auth.user.id,
    "PROJECT_DELETED",
    `Deleted project "${existing.name}"`
  );

  return apiSuccess({ deleted: true });
}
