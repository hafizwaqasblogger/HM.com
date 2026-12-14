import { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import {
  apiError,
  apiSuccess,
  requireApiAuth,
  requireCsrfProtection,
} from "@/lib/http/api-helpers";
import { parseBulkHeadings } from "@/lib/seo/heading-parser";
import {
  saveCompetitorsHeadingsSchema,
  validateSafeExternalUrl,
} from "@/lib/security/validation";
import {
  getOwnedProjectOrNull,
  logUserActivity,
} from "@/lib/services/project-service";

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
    return apiError("INVALID_JSON", "Request body must be valid JSON.", 400);
  }

  const parsed = saveCompetitorsHeadingsSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message || "Invalid competitor input.",
      400
    );
  }

  // Validate optional competitor URLs against SSRF / bad schemes
  const validatedCompetitors: Array<{
    name: string;
    url: string | null;
    rawInput: string;
    position: number;
  }> = [];

  for (let i = 0; i < parsed.data.competitors.length; i++) {
    const comp = parsed.data.competitors[i];
    let cleanUrl: string | null = null;
    if (comp.url) {
      const urlCheck = validateSafeExternalUrl(comp.url, {
        allowLocalhost: false,
      });
      if (!urlCheck.ok) {
        return apiError(
          "INVALID_COMPETITOR_URL",
          `${comp.name}: ${urlCheck.error}`,
          400
        );
      }
      cleanUrl = urlCheck.url;
    }
    validatedCompetitors.push({
      name: comp.name,
      url: cleanUrl,
      rawInput: comp.rawInput,
      position: i,
    });
  }

  const allWarnings: string[] = [];
  const allMalformed: Array<{
    competitor: string;
    lineNumber: number;
    rawLine: string;
    reason: string;
  }> = [];
  const intraDuplicates: Array<{
    competitor: string;
    text: string;
    occurrences: number;
  }> = [];

  const db = await getDb();

  // Replace competitors and preserved headings for this project
  await db
    .delete(schema.headings)
    .where(eq(schema.headings.projectId, projectId));
  await db
    .delete(schema.competitors)
    .where(eq(schema.competitors.projectId, projectId));

  const insertedCompetitors: (typeof schema.competitors.$inferSelect)[] = [];
  const insertedHeadings: (typeof schema.headings.$inferSelect)[] = [];

  let globalOrder = 0;

  for (const comp of validatedCompetitors) {
    const [savedComp] = await db
      .insert(schema.competitors)
      .values({
        projectId,
        name: comp.name,
        url: comp.url,
        position: comp.position,
        rawInput: comp.rawInput,
      })
      .returning();
    insertedCompetitors.push(savedComp);

    if (comp.rawInput.trim().length > 0) {
      const parseRes = parseBulkHeadings(comp.rawInput, comp.name);
      allWarnings.push(...parseRes.warnings);
      for (const m of parseRes.malformedLines) {
        allMalformed.push({ competitor: comp.name, ...m });
      }
      for (const dup of parseRes.intraInputDuplicates) {
        intraDuplicates.push({ competitor: comp.name, ...dup });
      }

      if (parseRes.headings.length > 0) {
        const rowsToInsert = parseRes.headings.map((h) => ({
          projectId,
          competitorId: savedComp.id,
          competitorName: comp.name,
          originalText: h.originalText,
          normalizedText: h.normalizedText,
          originalLevel: h.originalLevel,
          orderIndex: globalOrder++,
        }));
        const createdRows = await db
          .insert(schema.headings)
          .values(rowsToInsert)
          .returning();
        insertedHeadings.push(...createdRows);
      }
    }
  }

  await db
    .update(schema.projects)
    .set({ updatedAt: new Date() })
    .where(eq(schema.projects.id, projectId));

  await logUserActivity(
    auth.user.id,
    "HEADINGS_SAVED",
    `Saved ${insertedHeadings.length} competitor heading(s) across ${insertedCompetitors.length} source(s) in "${project.name}"`,
    projectId
  );

  return apiSuccess({
    competitors: insertedCompetitors,
    headings: insertedHeadings,
    warnings: Array.from(new Set(allWarnings)),
    malformedLines: allMalformed,
    intraInputDuplicates: intraDuplicates,
  });
}
