export type HeadingLevel = "H1" | "H2" | "H3" | "H4";
export type ParsedHeadingLevel = HeadingLevel | "UNKNOWN";

export type AnalysisMode = "strict" | "balanced" | "comprehensive";

export type HeadingAction = "KEEP" | "REMOVE" | "MERGE" | "REWRITE";

export type OverrideStatus = "pending" | "approved" | "rejected" | "custom";

export type DuplicateType = "exact" | "near" | "semantic" | "partial_overlap";

export type RelationshipType =
  | "parent_heading"
  | "child_heading"
  | "supporting_detail"
  | "independent_section"
  | "related_separate";

export type AIProviderType =
  | "openai"
  | "gemini"
  | "anthropic"
  | "openai-compatible";

export type MissingTopicSourceStatus =
  | "confirmed_gap_in_supplied_material"
  | "ai_inferred_opportunity"
  | "requires_further_serp_research";

export interface MissingTopicItem {
  id: string;
  suggestedHeading: string;
  proposedLevel: HeadingLevel;
  searchIntent: string;
  reasonUseful: string;
  relatedExistingHeading: string | null;
  priority: "essential" | "optional";
  category:
    | "user_question"
    | "supporting_topic"
    | "procedural_step"
    | "explanation"
    | "example"
    | "troubleshooting"
    | "faq"
    | "parent_section";
  evidenceBasis: MissingTopicSourceStatus;
}

export interface OverlapWarningItem {
  id: string;
  headingA: string;
  headingB: string;
  overlapType:
    | "repeated_explanation"
    | "same_question"
    | "overlapping_parent_child"
    | "unnecessary_faq"
    | "repeated_calculation"
    | "similar_troubleshooting"
    | "repetitive_intro";
  severity: "high" | "medium" | "low";
  shouldKeepSeparate: boolean;
  explanation: string;
  recommendedResolution: string;
}

export interface AnalysisSummaryStats {
  totalSubmittedHeadings: number;
  uniqueIntentGroups: number;
  exactDuplicates: number;
  nearDuplicates: number;
  semanticDuplicates: number;
  overlappingHeadings: number;
  headingsToKeep: number;
  headingsToRemove: number;
  headingsToMerge: number;
  headingsToRewrite: number;
  potentialMissingTopics: number;
  finalH2Count: number;
  finalH3Count: number;
  finalH4Count: number;
}

export interface OutlineNodeSnapshot {
  id: string;
  level: HeadingLevel;
  text: string;
  orderIndex: number;
  sourceHeadingId: string | null;
  intentLabel: string | null;
  notes: string | null;
  isAiGenerated: boolean;
  isCollapsed: boolean;
}

export interface HierarchyValidationIssue {
  nodeId: string;
  orderIndex: number;
  level: HeadingLevel;
  text: string;
  severity: "error" | "warning";
  code:
    | "MULTIPLE_H1"
    | "MISSING_H1"
    | "H1_NOT_FIRST"
    | "SKIPPED_LEVEL_H2_TO_H4"
    | "ORPHAN_H3"
    | "ORPHAN_H4"
    | "EMPTY_HEADING"
    | "POTENTIAL_STUFFING";
  message: string;
}

export interface ParsedHeadingDraft {
  originalText: string;
  normalizedText: string;
  originalLevel: ParsedHeadingLevel;
  competitorName: string;
  orderIndex: number;
  warnings: string[];
}
