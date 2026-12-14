import { and, asc, desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { ExportProjectBundle } from "@/lib/export/exporters";
import { validateOutlineHierarchy } from "@/lib/seo/outline-validator";
import { computeProjectDashboardStats } from "@/lib/seo/stats";
import type {
  AnalysisSummaryStats,
  HeadingLevel,
  MissingTopicItem,
  OutlineNodeSnapshot,
  OverlapWarningItem,
} from "@/types/seo";

/**
 * Loads a project strictly scoped to userId (prevents IDOR / cross-user access).
 */
export async function getOwnedProjectOrNull(projectId: string, userId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(projectId)) return null;
  const db = await getDb();
  const rows = await db
    .select()
    .from(schema.projects)
    .where(
      and(eq(schema.projects.id, projectId), eq(schema.projects.userId, userId))
    )
    .limit(1);
  return rows[0] ?? null;
}

export async function logUserActivity(
  userId: string,
  action: string,
  summary: string,
  projectId?: string | null
) {
  const db = await getDb();
  await db.insert(schema.activityLogs).values({
    userId,
    projectId: projectId ?? null,
    action,
    summary,
  });
}

export async function getFullProjectWorkspace(
  projectId: string,
  userId: string
) {
  const project = await getOwnedProjectOrNull(projectId, userId);
  if (!project) return null;

  const db = await getDb();

  const [
    competitors,
    headings,
    latestRunRows,
    outlineRows,
    versions,
    messages,
  ] = await Promise.all([
    db
      .select()
      .from(schema.competitors)
      .where(eq(schema.competitors.projectId, projectId))
      .orderBy(asc(schema.competitors.position)),
    db
      .select()
      .from(schema.headings)
      .where(eq(schema.headings.projectId, projectId))
      .orderBy(asc(schema.headings.orderIndex)),
    db
      .select()
      .from(schema.analysisRuns)
      .where(
        and(
          eq(schema.analysisRuns.projectId, projectId),
          eq(schema.analysisRuns.status, "completed")
        )
      )
      .orderBy(desc(schema.analysisRuns.createdAt))
      .limit(1),
    db
      .select()
      .from(schema.outlineNodes)
      .where(eq(schema.outlineNodes.projectId, projectId))
      .orderBy(asc(schema.outlineNodes.orderIndex)),
    db
      .select()
      .from(schema.outlineVersions)
      .where(eq(schema.outlineVersions.projectId, projectId))
      .orderBy(desc(schema.outlineVersions.createdAt))
      .limit(25),
    db
      .select()
      .from(schema.assistantMessages)
      .where(eq(schema.assistantMessages.projectId, projectId))
      .orderBy(asc(schema.assistantMessages.createdAt)),
  ]);

  const latestRun = latestRunRows[0] ?? null;
  let intentGroups: (typeof schema.intentGroups.$inferSelect)[] = [];
  let headingAnalyses: (typeof schema.headingAnalyses.$inferSelect)[] = [];
  let duplicatePairs: (typeof schema.duplicatePairs.$inferSelect)[] = [];

  if (latestRun) {
    [intentGroups, headingAnalyses, duplicatePairs] = await Promise.all([
      db
        .select()
        .from(schema.intentGroups)
        .where(eq(schema.intentGroups.analysisRunId, latestRun.id))
        .orderBy(asc(schema.intentGroups.orderIndex)),
      db
        .select()
        .from(schema.headingAnalyses)
        .where(eq(schema.headingAnalyses.analysisRunId, latestRun.id)),
      db
        .select()
        .from(schema.duplicatePairs)
        .where(eq(schema.duplicatePairs.analysisRunId, latestRun.id)),
    ]);
  }

  const outlineNodes: OutlineNodeSnapshot[] = outlineRows.map((n) => ({
    id: n.id,
    level: n.level as HeadingLevel,
    text: n.text,
    orderIndex: n.orderIndex,
    sourceHeadingId: n.sourceHeadingId,
    intentLabel: n.intentLabel,
    notes: n.notes,
    isAiGenerated: n.isAiGenerated,
    isCollapsed: n.isCollapsed,
  }));

  const missingTopics: MissingTopicItem[] = latestRun?.missingTopics ?? [];
  const overlapWarnings: OverlapWarningItem[] = latestRun?.overlapWarnings ?? [];

  const stats: AnalysisSummaryStats = computeProjectDashboardStats({
    submittedHeadingsCount: headings.length,
    intentGroupsCount: intentGroups.length,
    duplicates: duplicatePairs,
    decisions: headingAnalyses,
    missingTopics,
    outlineNodes,
  });

  const hierarchyIssues = validateOutlineHierarchy(
    outlineNodes,
    project.primaryKeyword
  );

  // Build heading lookup maps so UI & exports have instant access
  const headingById = new Map(headings.map((h) => [h.id, h]));
  const groupById = new Map(intentGroups.map((g) => [g.id, g]));

  const enrichedDecisions = headingAnalyses.map((dec) => {
    const h = headingById.get(dec.headingId);
    const g = dec.intentGroupId ? groupById.get(dec.intentGroupId) : null;
    return {
      ...dec,
      originalText: h?.originalText ?? "",
      originalLevel: h?.originalLevel ?? "H2",
      competitorName: h?.competitorName ?? "Manual Input",
      orderIndex: h?.orderIndex ?? 0,
      intentGroupName: g?.groupName ?? "Unassigned",
      effectiveAction: dec.userOverrideAction || dec.aiAction,
    };
  }).sort((a, b) => a.orderIndex - b.orderIndex);

  const enrichedDuplicates = duplicatePairs.map((pair) => {
    const a = headingById.get(pair.headingAId);
    const b = headingById.get(pair.headingBId);
    const retained = pair.retainedHeadingId
      ? headingById.get(pair.retainedHeadingId)
      : null;
    return {
      ...pair,
      headingAText: a?.originalText ?? "",
      headingACompetitor: a?.competitorName ?? "",
      headingBText: b?.originalText ?? "",
      headingBCompetitor: b?.competitorName ?? "",
      retainedHeadingText: retained?.originalText ?? null,
    };
  });

  const enrichedGroups = intentGroups.map((grp) => {
    const members = enrichedDecisions.filter((d) => d.intentGroupId === grp.id);
    return {
      ...grp,
      members: members.map((m) => ({
        headingId: m.headingId,
        originalText: m.originalText,
        originalLevel: m.originalLevel,
        competitorName: m.competitorName,
        effectiveAction: m.effectiveAction,
      })),
    };
  });

  return {
    project,
    competitors,
    headings,
    latestRun,
    stats,
    intentGroups: enrichedGroups,
    headingDecisions: enrichedDecisions,
    duplicatePairs: enrichedDuplicates,
    missingTopics,
    overlapWarnings,
    outlineNodes,
    hierarchyIssues,
    outlineVersions: versions,
    assistantMessages: messages,
  };
}

export async function buildExportBundle(
  projectId: string,
  userId: string
): Promise<ExportProjectBundle | null> {
  const ws = await getFullProjectWorkspace(projectId, userId);
  if (!ws) return null;

  return {
    project: {
      id: ws.project.id,
      name: ws.project.name,
      primaryKeyword: ws.project.primaryKeyword,
      supportingKeywords: ws.project.supportingKeywords,
      targetCountry: ws.project.targetCountry,
      targetLanguage: ws.project.targetLanguage,
      analysisMode: ws.project.analysisMode,
      lastAnalyzedAt: ws.project.lastAnalyzedAt
        ? ws.project.lastAnalyzedAt.toISOString()
        : null,
    },
    stats: ws.stats,
    outline: ws.outlineNodes,
    intentGroups: ws.intentGroups.map((g) => ({
      groupName: g.groupName,
      intentCategory: g.intentCategory,
      intentDescription: g.intentDescription,
      primaryRecommendedHeading: g.primaryRecommendedHeading,
      recommendedLevel: g.recommendedLevel,
      reasoning: g.reasoning,
      uniqueInfoToPreserve: g.uniqueInfoToPreserve,
      confidence: g.confidence,
    })),
    headingAnalyses: ws.headingDecisions.map((d) => ({
      originalText: d.originalText,
      competitorName: d.competitorName,
      originalLevel: d.originalLevel,
      detectedIntent: d.detectedIntent,
      semanticSimilarity: d.semanticSimilarity,
      parentTopic: d.parentTopic,
      recommendedLevel: d.recommendedLevel,
      aiAction: d.aiAction,
      effectiveAction: d.effectiveAction,
      suggestedHeading: d.userOverrideHeading || d.suggestedHeading,
      reasoning: d.reasoning,
      uniqueInfoToRetain: d.uniqueInfoToRetain,
      confidence: d.confidence,
    })),
    duplicates: ws.duplicatePairs.map((dup) => ({
      headingAText: dup.headingAText,
      headingBText: dup.headingBText,
      duplicateType: dup.duplicateType,
      similarityScore: dup.similarityScore,
      shouldMerge: dup.shouldMerge,
      retainedHeadingText: dup.retainedHeadingText,
      uniqueInfoToPreserve: dup.uniqueInfoToPreserve,
      explanation: dup.explanation,
    })),
    missingTopics: ws.missingTopics,
    overlapWarnings: ws.overlapWarnings,
  };
}
