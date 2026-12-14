import type {
  AnalysisSummaryStats,
  HeadingAction,
  MissingTopicItem,
  OutlineNodeSnapshot,
} from "@/types/seo";

export interface DecisionRowInput {
  aiAction: string;
  userOverrideAction?: string | null;
}

export interface DuplicateRowInput {
  duplicateType: string;
}

/**
 * Computes all 13 dashboard metrics strictly from live persisted database rows.
 * Never fabricates or extrapolates statistics.
 */
export function computeProjectDashboardStats(params: {
  submittedHeadingsCount: number;
  intentGroupsCount: number;
  duplicates: DuplicateRowInput[];
  decisions: DecisionRowInput[];
  missingTopics: MissingTopicItem[];
  outlineNodes: Pick<OutlineNodeSnapshot, "level">[];
}): AnalysisSummaryStats {
  let exactDuplicates = 0;
  let nearDuplicates = 0;
  let semanticDuplicates = 0;
  let overlappingHeadings = 0;

  for (const dup of params.duplicates) {
    if (dup.duplicateType === "exact") exactDuplicates += 1;
    else if (dup.duplicateType === "near") nearDuplicates += 1;
    else if (dup.duplicateType === "semantic") semanticDuplicates += 1;
    else if (dup.duplicateType === "partial_overlap") overlappingHeadings += 1;
  }

  let headingsToKeep = 0;
  let headingsToRemove = 0;
  let headingsToMerge = 0;
  let headingsToRewrite = 0;

  for (const dec of params.decisions) {
    const effective = (dec.userOverrideAction || dec.aiAction) as HeadingAction;
    if (effective === "KEEP") headingsToKeep += 1;
    else if (effective === "REMOVE") headingsToRemove += 1;
    else if (effective === "MERGE") headingsToMerge += 1;
    else if (effective === "REWRITE") headingsToRewrite += 1;
  }

  let finalH2Count = 0;
  let finalH3Count = 0;
  let finalH4Count = 0;

  for (const node of params.outlineNodes) {
    if (node.level === "H2") finalH2Count += 1;
    else if (node.level === "H3") finalH3Count += 1;
    else if (node.level === "H4") finalH4Count += 1;
  }

  return {
    totalSubmittedHeadings: params.submittedHeadingsCount,
    uniqueIntentGroups: params.intentGroupsCount,
    exactDuplicates,
    nearDuplicates,
    semanticDuplicates: semanticDuplicates + nearDuplicates,
    overlappingHeadings,
    headingsToKeep,
    headingsToRemove,
    headingsToMerge,
    headingsToRewrite,
    potentialMissingTopics: params.missingTopics.length,
    finalH2Count,
    finalH3Count,
    finalH4Count,
  };
}
