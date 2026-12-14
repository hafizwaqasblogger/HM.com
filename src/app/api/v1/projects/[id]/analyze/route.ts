import { NextRequest } from "next/server";
import { asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { resolveAiConfigForUser } from "@/lib/ai/provider";
import { runSemanticHeadingAnalysis } from "@/lib/ai/seo-engine";
import {
  apiError,
  apiSuccess,
  handleAiOrUnexpectedError,
  requireApiAuth,
  requireCsrfProtection,
} from "@/lib/http/api-helpers";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { detectLexicalDuplicates } from "@/lib/seo/lexical-duplicates";
import { computeProjectDashboardStats } from "@/lib/seo/stats";
import {
  getFullProjectWorkspace,
  getOwnedProjectOrNull,
  logUserActivity,
} from "@/lib/services/project-service";
import type { AnalysisMode, MissingTopicItem, OutlineNodeSnapshot, OverlapWarningItem } from "@/types/seo";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const csrfErr = await requireCsrfProtection();
  if (csrfErr) return csrfErr;

  const auth = await requireApiAuth();
  if ("response" in auth) return auth.response;

  const rl = checkRateLimit(`ai-analyze:${auth.user.id}`, 15, 5 * 60 * 1000);
  if (!rl.allowed) {
    return apiError(
      "RATE_LIMITED",
      `AI analysis rate limit reached. Try again in ${rl.retryAfterSeconds}s.`,
      429
    );
  }

  const { id: projectId } = await context.params;
  const project = await getOwnedProjectOrNull(projectId, auth.user.id);
  if (!project) {
    return apiError("PROJECT_NOT_FOUND", "Project not found.", 404);
  }

  let optionalMode: AnalysisMode | undefined;
  try {
    const body = (await req.json().catch(() => ({}))) as {
      analysisMode?: AnalysisMode;
    };
    if (
      body.analysisMode === "strict" ||
      body.analysisMode === "balanced" ||
      body.analysisMode === "comprehensive"
    ) {
      optionalMode = body.analysisMode;
    }
  } catch {
    // ignore empty body
  }

  const effectiveMode =
    optionalMode ?? (project.analysisMode as AnalysisMode) ?? "strict";

  const db = await getDb();
  const submittedHeadings = await db
    .select()
    .from(schema.headings)
    .where(eq(schema.headings.projectId, projectId))
    .orderBy(asc(schema.headings.orderIndex));

  if (submittedHeadings.length === 0) {
    return apiError(
      "NO_HEADINGS",
      "Add and save at least one competitor heading before running AI analysis.",
      400
    );
  }

  let aiConfig;
  try {
    aiConfig = await resolveAiConfigForUser(auth.user.id);
  } catch (err) {
    return handleAiOrUnexpectedError(err);
  }

  const [runRow] = await db
    .insert(schema.analysisRuns)
    .values({
      projectId,
      provider: aiConfig.provider,
      model: aiConfig.model,
      analysisMode: effectiveMode,
      status: "running",
    })
    .returning();

  try {
    const lexicalDuplicates = detectLexicalDuplicates(
      submittedHeadings.map((h) => ({
        id: h.id,
        originalText: h.originalText,
        normalizedText: h.normalizedText,
        competitorName: h.competitorName,
      }))
    );

    const aiResult = await runSemanticHeadingAnalysis({
      aiConfig,
      primaryKeyword: project.primaryKeyword,
      supportingKeywords: project.supportingKeywords,
      targetCountry: project.targetCountry,
      targetLanguage: project.targetLanguage,
      analysisMode: effectiveMode,
      headings: submittedHeadings.map((h, index) => ({
        index,
        id: h.id,
        originalText: h.originalText,
        originalLevel: h.originalLevel,
        competitorName: h.competitorName,
      })),
      lexicalDuplicates,
    });

    // Persist Intent Groups
    const groupKeyToId = new Map<string, string>();
    for (let i = 0; i < aiResult.intentGroups.length; i++) {
      const grp = aiResult.intentGroups[i];
      const [insertedGroup] = await db
        .insert(schema.intentGroups)
        .values({
          projectId,
          analysisRunId: runRow.id,
          groupName: grp.groupName,
          intentCategory: grp.intentCategory,
          intentDescription: grp.intentDescription,
          primaryRecommendedHeading: grp.primaryRecommendedHeading,
          recommendedLevel: grp.recommendedLevel,
          mergeCandidates: grp.mergeCandidates,
          reasoning: grp.reasoning,
          uniqueInfoToPreserve: grp.uniqueInfoToPreserve,
          confidence: grp.confidence,
          isUniqueGroup: grp.isUniqueGroup,
          orderIndex: i,
        })
        .returning();
      groupKeyToId.set(grp.groupKey, insertedGroup.id);
    }

    // Persist Heading Decisions (preserving original headings untouched!)
    const headingByIndex = new Map(
      submittedHeadings.map((h, index) => [index, h])
    );

    const decisionRows = aiResult.headingDecisions.map((dec) => {
      const heading = headingByIndex.get(dec.headingIndex)!;
      const relatedIds = dec.relatedHeadingIndices
        .map((idx) => headingByIndex.get(idx)?.id)
        .filter((v): v is string => Boolean(v));

      return {
        projectId,
        analysisRunId: runRow.id,
        headingId: heading.id,
        intentGroupId: groupKeyToId.get(dec.groupKey) ?? null,
        detectedIntent: dec.detectedIntent,
        semanticSimilarity: dec.semanticSimilarity,
        parentTopic: dec.parentTopic,
        recommendedLevel: dec.recommendedLevel,
        relationshipType: dec.relationshipType,
        aiAction: dec.action,
        suggestedHeading: dec.suggestedHeading,
        reasoning: dec.reasoning,
        relatedHeadingIds: relatedIds,
        uniqueInfoToRetain: dec.uniqueInfoToRetain,
        confidence: dec.confidence,
      };
    });

    if (decisionRows.length > 0) {
      await db.insert(schema.headingAnalyses).values(decisionRows);
    }

    // Persist Duplicate Pairs
    const dupRows = aiResult.duplicateAssessments
      .map((dup) => {
        const a = headingByIndex.get(dup.headingAIndex);
        const b = headingByIndex.get(dup.headingBIndex);
        if (!a || !b) return null;
        const retained =
          dup.retainedHeadingIndex !== null
            ? headingByIndex.get(dup.retainedHeadingIndex)?.id ?? a.id
            : a.id;
        return {
          projectId,
          analysisRunId: runRow.id,
          headingAId: a.id,
          headingBId: b.id,
          duplicateType: dup.duplicateType,
          similarityScore: dup.similarityScore,
          shouldMerge: dup.shouldMerge,
          retainedHeadingId: retained,
          uniqueInfoToPreserve: dup.uniqueInfoToPreserve,
          explanation: dup.explanation,
        };
      })
      .filter((v): v is NonNullable<typeof v> => v !== null);

    if (dupRows.length > 0) {
      await db.insert(schema.duplicatePairs).values(dupRows);
    }

    // Replace active outline with newly generated AI outline & store version snapshot
    await db
      .delete(schema.outlineNodes)
      .where(eq(schema.outlineNodes.projectId, projectId));

    const outlineInsertRows = aiResult.finalOutline.map((item, idx) => ({
      projectId,
      level: item.level,
      text: item.text,
      orderIndex: idx,
      sourceHeadingId:
        item.sourceHeadingIndex !== null
          ? headingByIndex.get(item.sourceHeadingIndex)?.id ?? null
          : null,
      intentLabel: item.intentLabel,
      notes: item.notes,
      isAiGenerated: true,
      isCollapsed: false,
    }));

    const insertedOutline =
      outlineInsertRows.length > 0
        ? await db
            .insert(schema.outlineNodes)
            .values(outlineInsertRows)
            .returning()
        : [];

    const snapshot: OutlineNodeSnapshot[] = insertedOutline.map((n) => ({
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
      label: `AI Generated Outline (${effectiveMode})`,
      saveType: "ai_initial",
      snapshot,
    });

    const missingTopics: MissingTopicItem[] = aiResult.missingTopics.map(
      (m, idx) => ({
        id: `gap-${runRow.id}-${idx}`,
        ...m,
      })
    );

    const overlapWarnings: OverlapWarningItem[] = aiResult.overlapWarnings.map(
      (o, idx) => ({
        id: `overlap-${runRow.id}-${idx}`,
        ...o,
      })
    );

    const summaryStats = computeProjectDashboardStats({
      submittedHeadingsCount: submittedHeadings.length,
      intentGroupsCount: aiResult.intentGroups.length,
      duplicates: dupRows,
      decisions: decisionRows,
      missingTopics,
      outlineNodes: snapshot,
    });

    const completedAt = new Date();
    await db
      .update(schema.analysisRuns)
      .set({
        status: "completed",
        summaryStats,
        missingTopics,
        overlapWarnings,
        completedAt,
      })
      .where(eq(schema.analysisRuns.id, runRow.id));

    await db
      .update(schema.projects)
      .set({
        analysisMode: effectiveMode,
        status: "analyzed",
        lastAnalyzedAt: completedAt,
        updatedAt: completedAt,
      })
      .where(eq(schema.projects.id, projectId));

    await logUserActivity(
      auth.user.id,
      "ANALYSIS_COMPLETED",
      `Analyzed ${submittedHeadings.length} headings in "${project.name}" (${aiConfig.provider}/${aiConfig.model})`,
      projectId
    );

    const workspace = await getFullProjectWorkspace(projectId, auth.user.id);
    return apiSuccess(workspace);
  } catch (err) {
    await db
      .update(schema.analysisRuns)
      .set({
        status: "failed",
        errorMessage:
          err instanceof Error ? err.message.slice(0, 400) : "Analysis failed",
        completedAt: new Date(),
      })
      .where(eq(schema.analysisRuns.id, runRow.id));

    return handleAiOrUnexpectedError(err);
  }
}
