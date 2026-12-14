import type {
  AIProviderType,
  AnalysisMode,
  AnalysisSummaryStats,
  DuplicateType,
  HeadingAction,
  HierarchyValidationIssue,
  MissingTopicItem,
  OutlineNodeSnapshot,
  OverlapWarningItem,
  OverrideStatus,
  RelationshipType,
} from "@/types/seo";

export type NavSection =
  | "dashboard"
  | "new-project"
  | "my-projects"
  | "heading-analyzer"
  | "intent-groups"
  | "duplicate-detector"
  | "content-gaps"
  | "outline-builder"
  | "ai-assistant"
  | "export-reports"
  | "settings";

export interface UserProfileDTO {
  id: string;
  email: string;
  name: string;
  emailVerifiedAt: string | null;
  preferredTheme: "light" | "dark" | "system";
  preferredLanguage: string;
  defaultAnalysisMode: AnalysisMode;
  exportFormatDefault: string;
}

export interface PublicAiStatusDTO {
  isConfigured: boolean;
  provider: AIProviderType;
  model: string;
  baseUrl: string | null;
  hasUserKey: boolean;
  apiKeyMask: string | null;
  source: "user_db" | "server_env" | "none";
  temperature: number;
}

export interface ProjectSummaryDTO {
  id: string;
  name: string;
  primaryKeyword: string;
  supportingKeywords: string[];
  targetCountry: string;
  targetLanguage: string;
  analysisMode: AnalysisMode;
  status: "draft" | "analyzed" | "completed";
  lastAnalyzedAt: string | null;
  createdAt: string;
  updatedAt: string;
  headingCount: number;
  outlineNodeCount: number;
}

export interface ActivityLogDTO {
  id: string;
  action: string;
  summary: string;
  projectId: string | null;
  createdAt: string;
}

export interface CompetitorDTO {
  id: string;
  name: string;
  url: string | null;
  position: number;
  rawInput: string;
}

export interface HeadingDTO {
  id: string;
  competitorId: string | null;
  competitorName: string;
  originalText: string;
  normalizedText: string;
  originalLevel: string;
  orderIndex: number;
}

export interface IntentGroupDTO {
  id: string;
  groupName: string;
  intentCategory: string;
  intentDescription: string;
  primaryRecommendedHeading: string;
  recommendedLevel: string;
  mergeCandidates: string[];
  reasoning: string;
  uniqueInfoToPreserve: string[];
  confidence: number;
  isUniqueGroup: boolean;
  members: Array<{
    headingId: string;
    originalText: string;
    originalLevel: string;
    competitorName: string;
    effectiveAction: HeadingAction;
  }>;
}

export interface HeadingDecisionDTO {
  id: string;
  headingId: string;
  intentGroupId: string | null;
  intentGroupName: string;
  originalText: string;
  originalLevel: string;
  competitorName: string;
  detectedIntent: string;
  semanticSimilarity: number;
  parentTopic: string | null;
  recommendedLevel: string;
  relationshipType: RelationshipType;
  aiAction: HeadingAction;
  effectiveAction: HeadingAction;
  suggestedHeading: string | null;
  reasoning: string;
  relatedHeadingIds: string[];
  uniqueInfoToRetain: string[];
  confidence: number;
  userOverrideAction: HeadingAction | null;
  userOverrideStatus: OverrideStatus;
  userOverrideHeading: string | null;
}

export interface DuplicatePairDTO {
  id: string;
  headingAId: string;
  headingBId: string;
  headingAText: string;
  headingACompetitor: string;
  headingBText: string;
  headingBCompetitor: string;
  duplicateType: DuplicateType;
  similarityScore: number;
  shouldMerge: boolean;
  retainedHeadingId: string | null;
  retainedHeadingText: string | null;
  uniqueInfoToPreserve: string[];
  explanation: string;
  resolvedByUser: boolean;
}

export interface OutlineVersionDTO {
  id: string;
  label: string;
  saveType: string;
  snapshot: OutlineNodeSnapshot[];
  createdAt: string;
}

export interface AssistantMessageDTO {
  id: string;
  role: "user" | "assistant";
  actionType: string | null;
  content: string;
  structuredPayload: {
    suggestedHeadings?: string[] | null;
    suggestedOutline?: Array<{
      level: "H1" | "H2" | "H3" | "H4";
      text: string;
      notes?: string | null;
    }> | null;
  } | null;
  createdAt: string;
}

export interface ProjectWorkspaceDTO {
  project: ProjectSummaryDTO;
  competitors: CompetitorDTO[];
  headings: HeadingDTO[];
  latestRun: {
    id: string;
    provider: string;
    model: string;
    analysisMode: AnalysisMode;
    status: string;
    completedAt: string | null;
  } | null;
  stats: AnalysisSummaryStats;
  intentGroups: IntentGroupDTO[];
  headingDecisions: HeadingDecisionDTO[];
  duplicatePairs: DuplicatePairDTO[];
  missingTopics: MissingTopicItem[];
  overlapWarnings: OverlapWarningItem[];
  outlineNodes: OutlineNodeSnapshot[];
  hierarchyIssues: HierarchyValidationIssue[];
  outlineVersions: OutlineVersionDTO[];
  assistantMessages: AssistantMessageDTO[];
}
