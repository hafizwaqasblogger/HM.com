import { NextRequest } from "next/server";
import { desc, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import {
  apiError,
  apiSuccess,
  requireApiAuth,
  requireCsrfProtection,
} from "@/lib/http/api-helpers";
import { createProjectSchema } from "@/lib/security/validation";
import { logUserActivity } from "@/lib/services/project-service";

export async function GET() {
  const auth = await requireApiAuth();
  if ("response" in auth) return auth.response;

  const db = await getDb();
  const projects = await db
    .select()
    .from(schema.projects)
    .where(eq(schema.projects.userId, auth.user.id))
    .orderBy(desc(schema.projects.updatedAt));

  const projectIds = projects.map((p) => p.id);
  const headingCounts = new Map<string, number>();
  const outlineCounts = new Map<string, number>();

  if (projectIds.length > 0) {
    const [allHeadings, allOutline] = await Promise.all([
      db
        .select({ projectId: schema.headings.projectId })
        .from(schema.headings)
        .where(inArray(schema.headings.projectId, projectIds)),
      db
        .select({ projectId: schema.outlineNodes.projectId })
        .from(schema.outlineNodes)
        .where(inArray(schema.outlineNodes.projectId, projectIds)),
    ]);

    for (const h of allHeadings) {
      headingCounts.set(h.projectId, (headingCounts.get(h.projectId) ?? 0) + 1);
    }
    for (const o of allOutline) {
      outlineCounts.set(o.projectId, (outlineCounts.get(o.projectId) ?? 0) + 1);
    }
  }

  const recentActivity = await db
    .select()
    .from(schema.activityLogs)
    .where(eq(schema.activityLogs.userId, auth.user.id))
    .orderBy(desc(schema.activityLogs.createdAt))
    .limit(15);

  let totalAnalyzedHeadings = 0;
  const enrichedProjects = projects.map((p) => {
    const hCount = headingCounts.get(p.id) ?? 0;
    const oCount = outlineCounts.get(p.id) ?? 0;
    if (p.lastAnalyzedAt) totalAnalyzedHeadings += hCount;
    return {
      ...p,
      headingCount: hCount,
      outlineNodeCount: oCount,
    };
  });

  return apiSuccess({
    projects: enrichedProjects,
    totalAnalyzedHeadings,
    totalProjects: projects.length,
    recentActivity,
  });
}

export async function POST(req: NextRequest) {
  const csrfErr = await requireCsrfProtection();
  if (csrfErr) return csrfErr;

  const auth = await requireApiAuth();
  if ("response" in auth) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return apiError("INVALID_JSON", "Request body must be valid JSON.", 400);
  }

  const parsed = createProjectSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message || "Invalid project fields.",
      400,
      parsed.error.issues
    );
  }

  const db = await getDb();
  const [project] = await db
    .insert(schema.projects)
    .values({
      userId: auth.user.id,
      name: parsed.data.name,
      primaryKeyword: parsed.data.primaryKeyword,
      supportingKeywords: parsed.data.supportingKeywords,
      targetCountry: parsed.data.targetCountry,
      targetLanguage: parsed.data.targetLanguage,
      analysisMode: parsed.data.analysisMode,
      status: "draft",
    })
    .returning();

  // Initialize default Competitor 1 block
  await db.insert(schema.competitors).values({
    projectId: project.id,
    name: "Competitor 1",
    url: null,
    position: 0,
    rawInput: "",
  });

  await logUserActivity(
    auth.user.id,
    "PROJECT_CREATED",
    `Created project "${project.name}" (${project.primaryKeyword})`,
    project.id
  );

  return apiSuccess({ project }, 201);
}
