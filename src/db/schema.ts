import {
  pgTable,
  uuid,
  text,
  integer,
  boolean,
  timestamp,
  jsonb,
  index,
} from "drizzle-orm/pg-core";
import type {
  AnalysisSummaryStats,
  MissingTopicItem,
  OutlineNodeSnapshot,
  OverlapWarningItem,
} from "@/types/seo";

export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  emailVerifiedAt: timestamp("email_verified_at", { withTimezone: true }),
  role: text("role").notNull().default("user"),
  preferredTheme: text("preferred_theme").notNull().default("system"),
  preferredLanguage: text("preferred_language").notNull().default("English"),
  defaultAnalysisMode: text("default_analysis_mode").notNull().default("strict"),
  exportFormatDefault: text("export_format_default").notNull().default("docx"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    userAgent: text("user_agent"),
    ipAddress: text("ip_address"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("sessions_user_id_idx").on(table.userId)]
);

export const authTokens = pgTable(
  "auth_tokens",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: text("type").notNull(), // email_verification | password_reset
    tokenHash: text("token_hash").notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("auth_tokens_user_id_idx").on(table.userId)]
);

export const userAiConfigs = pgTable("user_ai_configs", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" })
    .unique(),
  provider: text("provider").notNull().default("openai"),
  model: text("model").notNull().default("gpt-4o-mini"),
  baseUrl: text("base_url"),
  encryptedApiKey: text("encrypted_api_key"),
  apiKeyLast4: text("api_key_last4"),
  temperature: text("temperature").notNull().default("0.2"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const projects = pgTable(
  "projects",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    primaryKeyword: text("primary_keyword").notNull(),
    supportingKeywords: jsonb("supporting_keywords")
      .$type<string[]>()
      .notNull()
      .default([]),
    targetCountry: text("target_country").notNull().default("United States"),
    targetLanguage: text("target_language").notNull().default("English"),
    analysisMode: text("analysis_mode").notNull().default("strict"),
    status: text("status").notNull().default("draft"),
    lastAnalyzedAt: timestamp("last_analyzed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("projects_user_id_idx").on(table.userId)]
);

export const competitors = pgTable(
  "competitors",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    url: text("url"),
    position: integer("position").notNull().default(0),
    rawInput: text("raw_input").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("competitors_project_id_idx").on(table.projectId)]
);

export const headings = pgTable(
  "headings",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    competitorId: uuid("competitor_id").references(() => competitors.id, {
      onDelete: "set null",
    }),
    competitorName: text("competitor_name").notNull().default("Manual Input"),
    originalText: text("original_text").notNull(),
    normalizedText: text("normalized_text").notNull(),
    originalLevel: text("original_level").notNull().default("H2"),
    orderIndex: integer("order_index").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("headings_project_id_idx").on(table.projectId)]
);

export const analysisRuns = pgTable(
  "analysis_runs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    provider: text("provider").notNull(),
    model: text("model").notNull(),
    analysisMode: text("analysis_mode").notNull(),
    status: text("status").notNull().default("running"),
    errorMessage: text("error_message"),
    summaryStats: jsonb("summary_stats").$type<AnalysisSummaryStats | null>(),
    missingTopics: jsonb("missing_topics")
      .$type<MissingTopicItem[]>()
      .notNull()
      .default([]),
    overlapWarnings: jsonb("overlap_warnings")
      .$type<OverlapWarningItem[]>()
      .notNull()
      .default([]),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  (table) => [index("analysis_runs_project_id_idx").on(table.projectId)]
);

export const intentGroups = pgTable(
  "intent_groups",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    analysisRunId: uuid("analysis_run_id")
      .notNull()
      .references(() => analysisRuns.id, { onDelete: "cascade" }),
    groupName: text("group_name").notNull(),
    intentCategory: text("intent_category").notNull(),
    intentDescription: text("intent_description").notNull(),
    primaryRecommendedHeading: text("primary_recommended_heading").notNull(),
    recommendedLevel: text("recommended_level").notNull().default("H2"),
    mergeCandidates: jsonb("merge_candidates")
      .$type<string[]>()
      .notNull()
      .default([]),
    reasoning: text("reasoning").notNull(),
    uniqueInfoToPreserve: jsonb("unique_info_to_preserve")
      .$type<string[]>()
      .notNull()
      .default([]),
    confidence: integer("confidence").notNull().default(75),
    isUniqueGroup: boolean("is_unique_group").notNull().default(false),
    orderIndex: integer("order_index").notNull().default(0),
  },
  (table) => [index("intent_groups_project_id_idx").on(table.projectId)]
);

export const headingAnalyses = pgTable(
  "heading_analyses",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    analysisRunId: uuid("analysis_run_id")
      .notNull()
      .references(() => analysisRuns.id, { onDelete: "cascade" }),
    headingId: uuid("heading_id")
      .notNull()
      .references(() => headings.id, { onDelete: "cascade" }),
    intentGroupId: uuid("intent_group_id").references(() => intentGroups.id, {
      onDelete: "set null",
    }),
    detectedIntent: text("detected_intent").notNull(),
    semanticSimilarity: integer("semantic_similarity").notNull().default(0),
    parentTopic: text("parent_topic"),
    recommendedLevel: text("recommended_level").notNull().default("H2"),
    relationshipType: text("relationship_type")
      .notNull()
      .default("independent_section"),
    aiAction: text("ai_action").notNull(), // KEEP | REMOVE | MERGE | REWRITE
    suggestedHeading: text("suggested_heading"),
    reasoning: text("reasoning").notNull(),
    relatedHeadingIds: jsonb("related_heading_ids")
      .$type<string[]>()
      .notNull()
      .default([]),
    uniqueInfoToRetain: jsonb("unique_info_to_retain")
      .$type<string[]>()
      .notNull()
      .default([]),
    confidence: integer("confidence").notNull().default(75),
    userOverrideAction: text("user_override_action"),
    userOverrideStatus: text("user_override_status")
      .notNull()
      .default("pending"),
    userOverrideHeading: text("user_override_heading"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("heading_analyses_project_id_idx").on(table.projectId)]
);

export const duplicatePairs = pgTable(
  "duplicate_pairs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    analysisRunId: uuid("analysis_run_id")
      .notNull()
      .references(() => analysisRuns.id, { onDelete: "cascade" }),
    headingAId: uuid("heading_a_id")
      .notNull()
      .references(() => headings.id, { onDelete: "cascade" }),
    headingBId: uuid("heading_b_id")
      .notNull()
      .references(() => headings.id, { onDelete: "cascade" }),
    duplicateType: text("duplicate_type").notNull(), // exact | near | semantic | partial_overlap
    similarityScore: integer("similarity_score").notNull().default(0),
    shouldMerge: boolean("should_merge").notNull().default(false),
    retainedHeadingId: uuid("retained_heading_id").references(() => headings.id, {
      onDelete: "set null",
    }),
    uniqueInfoToPreserve: jsonb("unique_info_to_preserve")
      .$type<string[]>()
      .notNull()
      .default([]),
    explanation: text("explanation").notNull(),
    resolvedByUser: boolean("resolved_by_user").notNull().default(false),
  },
  (table) => [index("duplicate_pairs_project_id_idx").on(table.projectId)]
);

export const outlineNodes = pgTable(
  "outline_nodes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    level: text("level").notNull().default("H2"),
    text: text("text").notNull(),
    orderIndex: integer("order_index").notNull().default(0),
    sourceHeadingId: uuid("source_heading_id").references(() => headings.id, {
      onDelete: "set null",
    }),
    intentLabel: text("intent_label"),
    notes: text("notes"),
    isAiGenerated: boolean("is_ai_generated").notNull().default(true),
    isCollapsed: boolean("is_collapsed").notNull().default(false),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("outline_nodes_project_id_idx").on(table.projectId)]
);

export const outlineVersions = pgTable(
  "outline_versions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    label: text("label").notNull(),
    saveType: text("save_type").notNull().default("manual"),
    snapshot: jsonb("snapshot").$type<OutlineNodeSnapshot[]>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("outline_versions_project_id_idx").on(table.projectId)]
);

export const assistantMessages = pgTable(
  "assistant_messages",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    role: text("role").notNull(),
    actionType: text("action_type"),
    content: text("content").notNull(),
    structuredPayload: jsonb("structured_payload").$type<Record<
      string,
      unknown
    > | null>(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("assistant_messages_project_id_idx").on(table.projectId)]
);

export const activityLogs = pgTable(
  "activity_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    projectId: uuid("project_id").references(() => projects.id, {
      onDelete: "cascade",
    }),
    action: text("action").notNull(),
    summary: text("summary").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("activity_logs_user_id_idx").on(table.userId)]
);
