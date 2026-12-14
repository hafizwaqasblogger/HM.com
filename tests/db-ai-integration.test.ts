import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { resetTestDatabase, schema } from "@/db";
import {
  AiInvalidResponseError,
  AiNotConfiguredError,
  AiProviderError,
  AiRateLimitError,
  AiTimeoutError,
  getPublicAiStatusForUser,
  invokeAiProvider,
  resolveAiConfigForUser,
} from "@/lib/ai/provider";
import { runSemanticHeadingAnalysis } from "@/lib/ai/seo-engine";
import { runProjectAiAssistant } from "@/lib/ai/assistant-engine";
import { parseBulkHeadings } from "@/lib/seo/heading-parser";
import { detectLexicalDuplicates } from "@/lib/seo/lexical-duplicates";
import { computeProjectDashboardStats } from "@/lib/seo/stats";
import { encryptSecret, hashPassword, maskApiKey, verifyPassword } from "@/lib/security/crypto";
import {
  getFullProjectWorkspace,
  getOwnedProjectOrNull,
} from "@/lib/services/project-service";

/**
 * Controlled local OpenAI-compatible HTTP server so AI client, prompt serialization,
 * JSON schema validation, repair retries, 429s, 500s, and timeouts are tested over real HTTP.
 */
let server: http.Server;
let baseUrl: string;
let serverBehavior: "vat_valid" | "uif_valid" | "invalid_json" | "rate_limit" | "server_error" | "slow_timeout" | "assistant_valid" = "vat_valid";

function buildVatValidationPayload() {
  return {
    intentGroups: [
      {
        groupKey: "grp_calc_parent",
        groupName: "How to Calculate VAT Correctly",
        intentCategory: "Calculation Intent",
        intentDescription: "General methodology for computing VAT.",
        primaryRecommendedHeading: "How to Calculate VAT Correctly?",
        recommendedLevel: "H2",
        memberHeadingIndices: [0, 5],
        mergeCandidates: [],
        reasoning: "Parent guide section introducing formulas and practical examples.",
        uniqueInfoToPreserve: ["Standard 5% UAE VAT rate", "Step-by-step worked examples"],
        confidence: 91,
        isUniqueGroup: false,
      },
      {
        groupKey: "grp_add_vat",
        groupName: "Adding VAT / Inclusive Calculation",
        intentCategory: "Calculation Intent",
        intentDescription: "Calculate gross price by adding VAT to a net amount.",
        primaryRecommendedHeading: "Adding VAT / Inclusive",
        recommendedLevel: "H3",
        memberHeadingIndices: [1],
        mergeCandidates: [],
        reasoning: "Adding VAT is a distinct calculation direction from removing VAT.",
        uniqueInfoToPreserve: ["Net * (1 + VAT%) formula"],
        confidence: 95,
        isUniqueGroup: true,
      },
      {
        groupKey: "grp_remove_vat",
        groupName: "Removing VAT / Exclusive Calculation",
        intentCategory: "Calculation Intent",
        intentDescription: "Extract net amount and VAT component from a VAT-inclusive price.",
        primaryRecommendedHeading: "Removing VAT / Exclusive VAT",
        recommendedLevel: "H3",
        memberHeadingIndices: [2],
        mergeCandidates: [],
        reasoning: "Removing VAT requires reverse division and must stay separate from Adding VAT.",
        uniqueInfoToPreserve: ["Gross / (1 + VAT%) formula"],
        confidence: 95,
        isUniqueGroup: true,
      },
      {
        groupKey: "grp_excel_vat",
        groupName: "VAT Calculation in Math & Excel",
        intentCategory: "Process/Procedure Intent",
        intentDescription: "Spreadsheets and bulk file calculation workflows.",
        primaryRecommendedHeading: "How to Calculate VAT in Math or Excel?",
        recommendedLevel: "H3",
        memberHeadingIndices: [3, 4],
        mergeCandidates: [],
        reasoning: "Bulk Calculation + File belongs as an H4 subtopic under Excel calculation.",
        uniqueInfoToPreserve: ["Excel formula syntax", "CSV/XLSX bulk file workflow"],
        confidence: 89,
        isUniqueGroup: false,
      },
      {
        groupKey: "grp_uae_vat",
        groupName: "VAT Rules in UAE",
        intentCategory: "Informational Intent",
        intentDescription: "UAE Federal Tax Authority classifications: zero-rated, exempt, partial exemption.",
        primaryRecommendedHeading: "VAT in UAE",
        recommendedLevel: "H2",
        memberHeadingIndices: [6, 7, 8, 9],
        mergeCandidates: [],
        reasoning: "UAE-specific tax treatment hierarchy.",
        uniqueInfoToPreserve: ["Zero-rated vs exempt distinction", "Partial exemption apportionment"],
        confidence: 92,
        isUniqueGroup: false,
      },
      {
        groupKey: "grp_reg_threshold",
        groupName: "UAE VAT Registration Threshold",
        intentCategory: "Eligibility Intent",
        intentDescription: "Mandatory AED 375,000 and voluntary AED 187,500 thresholds.",
        primaryRecommendedHeading: "VAT Registration Criteria and Threshold",
        recommendedLevel: "H2",
        memberHeadingIndices: [10],
        mergeCandidates: [],
        reasoning: "Distinct regulatory eligibility intent.",
        uniqueInfoToPreserve: ["Mandatory and voluntary registration thresholds"],
        confidence: 93,
        isUniqueGroup: true,
      },
      {
        groupKey: "grp_faq",
        groupName: "VAT Calculator FAQs",
        intentCategory: "Informational Intent",
        intentDescription: "Quick answers to common user questions.",
        primaryRecommendedHeading: "Frequently Asked Questions",
        recommendedLevel: "H2",
        memberHeadingIndices: [11],
        mergeCandidates: [],
        reasoning: "Standard FAQ closing section.",
        uniqueInfoToPreserve: [],
        confidence: 85,
        isUniqueGroup: true,
      },
    ],
    headingDecisions: [
      {
        headingIndex: 0,
        groupKey: "grp_calc_parent",
        detectedIntent: "Calculation Intent",
        semanticSimilarity: 40,
        parentTopic: null,
        recommendedLevel: "H2",
        relationshipType: "parent_heading",
        action: "KEEP",
        suggestedHeading: "How to Calculate VAT Correctly?",
        reasoning: "Strong parent H2 covering calculation workflows.",
        relatedHeadingIndices: [1, 2, 3, 5],
        uniqueInfoToRetain: ["Overview of formulas"],
        confidence: 94,
      },
      {
        headingIndex: 1,
        groupKey: "grp_add_vat",
        detectedIntent: "Calculation Intent",
        semanticSimilarity: 35,
        parentTopic: "How to Calculate VAT Correctly?",
        recommendedLevel: "H3",
        relationshipType: "child_heading",
        action: "KEEP",
        suggestedHeading: "Adding VAT / Inclusive",
        reasoning: "Distinct forward calculation task.",
        relatedHeadingIndices: [0],
        uniqueInfoToRetain: ["Inclusive VAT formula"],
        confidence: 95,
      },
      {
        headingIndex: 2,
        groupKey: "grp_remove_vat",
        detectedIntent: "Calculation Intent",
        semanticSimilarity: 35,
        parentTopic: "How to Calculate VAT Correctly?",
        recommendedLevel: "H3",
        relationshipType: "child_heading",
        action: "KEEP",
        suggestedHeading: "Removing VAT / Exclusive VAT",
        reasoning: "Distinct reverse VAT extraction intent — do not merge with Adding VAT.",
        relatedHeadingIndices: [0],
        uniqueInfoToRetain: ["Exclusive VAT formula"],
        confidence: 95,
      },
      {
        headingIndex: 3,
        groupKey: "grp_excel_vat",
        detectedIntent: "Process/Procedure Intent",
        semanticSimilarity: 45,
        parentTopic: "How to Calculate VAT Correctly?",
        recommendedLevel: "H3",
        relationshipType: "child_heading",
        action: "REWRITE",
        suggestedHeading: "How to Calculate VAT in Math or Excel?",
        reasoning: "Standardize capitalization while keeping practical math/Excel angle.",
        relatedHeadingIndices: [4],
        uniqueInfoToRetain: ["Spreadsheet formula"],
        confidence: 88,
      },
      {
        headingIndex: 4,
        groupKey: "grp_excel_vat",
        detectedIntent: "Process/Procedure Intent",
        semanticSimilarity: 70,
        parentTopic: "How to Calculate VAT in Math or Excel?",
        recommendedLevel: "H4",
        relationshipType: "supporting_detail",
        action: "REWRITE",
        suggestedHeading: "Bulk Calculation and File Upload",
        reasoning: "Supporting detail under Excel calculation, not an independent H2.",
        relatedHeadingIndices: [3],
        uniqueInfoToRetain: ["Bulk calculation file option"],
        confidence: 86,
      },
      {
        headingIndex: 5,
        groupKey: "grp_calc_parent",
        detectedIntent: "Examples Intent",
        semanticSimilarity: 50,
        parentTopic: "How to Calculate VAT Correctly?",
        recommendedLevel: "H3",
        relationshipType: "child_heading",
        action: "KEEP",
        suggestedHeading: "Example Calculations",
        reasoning: "Helpful worked examples under calculation section.",
        relatedHeadingIndices: [0],
        uniqueInfoToRetain: ["AED sample price calculations"],
        confidence: 90,
      },
      {
        headingIndex: 6,
        groupKey: "grp_uae_vat",
        detectedIntent: "Informational Intent",
        semanticSimilarity: 20,
        parentTopic: null,
        recommendedLevel: "H2",
        relationshipType: "parent_heading",
        action: "KEEP",
        suggestedHeading: "VAT in UAE",
        reasoning: "Essential country-specific regulatory parent section.",
        relatedHeadingIndices: [7, 8, 9],
        uniqueInfoToRetain: ["UAE FTA context"],
        confidence: 93,
      },
      {
        headingIndex: 7,
        groupKey: "grp_uae_vat",
        detectedIntent: "Informational Intent",
        semanticSimilarity: 45,
        parentTopic: "VAT in UAE",
        recommendedLevel: "H3",
        relationshipType: "child_heading",
        action: "KEEP",
        suggestedHeading: "Zero-Rated Sectors",
        reasoning: "Distinct 0% VAT category in UAE.",
        relatedHeadingIndices: [6, 8],
        uniqueInfoToRetain: ["0% exports, healthcare, education"],
        confidence: 92,
      },
      {
        headingIndex: 8,
        groupKey: "grp_uae_vat",
        detectedIntent: "Informational Intent",
        semanticSimilarity: 48,
        parentTopic: "VAT in UAE",
        recommendedLevel: "H3",
        relationshipType: "child_heading",
        action: "KEEP",
        suggestedHeading: "VAT-Exempt Sectors",
        reasoning: "Distinct exempt category (differs from zero-rated input tax recovery).",
        relatedHeadingIndices: [6, 7],
        uniqueInfoToRetain: ["No input VAT recovery rule"],
        confidence: 92,
      },
      {
        headingIndex: 9,
        groupKey: "grp_uae_vat",
        detectedIntent: "Informational Intent",
        semanticSimilarity: 40,
        parentTopic: "VAT in UAE",
        recommendedLevel: "H3",
        relationshipType: "child_heading",
        action: "KEEP",
        suggestedHeading: "Partial Exemption",
        reasoning: "Mixed taxable/exempt input tax apportionment.",
        relatedHeadingIndices: [6],
        uniqueInfoToRetain: ["Input tax apportionment"],
        confidence: 89,
      },
      {
        headingIndex: 10,
        groupKey: "grp_reg_threshold",
        detectedIntent: "Eligibility Intent",
        semanticSimilarity: 15,
        parentTopic: null,
        recommendedLevel: "H2",
        relationshipType: "independent_section",
        action: "REWRITE",
        suggestedHeading: "VAT Registration Criteria and Threshold",
        reasoning: "Polish slash phrasing into natural editorial heading.",
        relatedHeadingIndices: [],
        uniqueInfoToRetain: ["UAE registration thresholds"],
        confidence: 90,
      },
      {
        headingIndex: 11,
        groupKey: "grp_faq",
        detectedIntent: "Informational Intent",
        semanticSimilarity: 10,
        parentTopic: null,
        recommendedLevel: "H2",
        relationshipType: "independent_section",
        action: "KEEP",
        suggestedHeading: "Frequently Asked Questions",
        reasoning: "Captures concise follow-up questions.",
        relatedHeadingIndices: [],
        uniqueInfoToRetain: [],
        confidence: 87,
      },
    ],
    duplicateAssessments: [
      {
        headingAIndex: 7,
        headingBIndex: 8,
        duplicateType: "partial_overlap",
        similarityScore: 55,
        shouldMerge: false,
        retainedHeadingIndex: 7,
        uniqueInfoToPreserve: ["Zero-rated recovers input tax; exempt does not"],
        explanation: "Related UAE VAT classifications but legally distinct tax treatments.",
      },
    ],
    missingTopics: [
      {
        suggestedHeading: "Standard UAE VAT Rate (5%) Overview",
        proposedLevel: "H3",
        searchIntent: "Definition/Explanation Intent",
        reasonUseful: "Clarifies the baseline 5% rate used inside the calculator.",
        relatedExistingHeading: "VAT in UAE",
        priority: "essential",
        category: "explanation",
        evidenceBasis: "confirmed_gap_in_supplied_material",
      },
    ],
    overlapWarnings: [],
    finalOutline: [
      {
        level: "H1",
        text: "VAT Calculator – Complete Guide",
        sourceHeadingIndex: null,
        intentLabel: "Primary Topic",
        notes: "Overview of UAE VAT calculation",
      },
      {
        level: "H2",
        text: "How to Calculate VAT Correctly?",
        sourceHeadingIndex: 0,
        intentLabel: "Calculation Intent",
        notes: null,
      },
      {
        level: "H3",
        text: "Adding VAT / Inclusive",
        sourceHeadingIndex: 1,
        intentLabel: "Calculation Intent",
        notes: null,
      },
      {
        level: "H3",
        text: "Removing VAT / Exclusive VAT",
        sourceHeadingIndex: 2,
        intentLabel: "Calculation Intent",
        notes: null,
      },
      {
        level: "H3",
        text: "How to Calculate VAT in Math or Excel?",
        sourceHeadingIndex: 3,
        intentLabel: "Process/Procedure Intent",
        notes: null,
      },
      {
        level: "H4",
        text: "Bulk Calculation and File Upload",
        sourceHeadingIndex: 4,
        intentLabel: "Process/Procedure Intent",
        notes: null,
      },
      {
        level: "H3",
        text: "Example Calculations",
        sourceHeadingIndex: 5,
        intentLabel: "Examples Intent",
        notes: null,
      },
      {
        level: "H2",
        text: "VAT in UAE",
        sourceHeadingIndex: 6,
        intentLabel: "Informational Intent",
        notes: null,
      },
      {
        level: "H3",
        text: "Zero-Rated Sectors",
        sourceHeadingIndex: 7,
        intentLabel: "Informational Intent",
        notes: null,
      },
      {
        level: "H3",
        text: "VAT-Exempt Sectors",
        sourceHeadingIndex: 8,
        intentLabel: "Informational Intent",
        notes: null,
      },
      {
        level: "H3",
        text: "Partial Exemption",
        sourceHeadingIndex: 9,
        intentLabel: "Informational Intent",
        notes: null,
      },
      {
        level: "H2",
        text: "VAT Registration Criteria and Threshold",
        sourceHeadingIndex: 10,
        intentLabel: "Eligibility Intent",
        notes: null,
      },
      {
        level: "H2",
        text: "Frequently Asked Questions",
        sourceHeadingIndex: 11,
        intentLabel: "Informational Intent",
        notes: null,
      },
    ],
  };
}

function buildUifSemanticPayload() {
  return {
    intentGroups: [
      {
        groupKey: "grp_approval",
        groupName: "Check UIF Claim Approval Status",
        intentCategory: "Process/Procedure Intent",
        intentDescription: "Determine if a submitted UIF application was approved.",
        primaryRecommendedHeading: "How to Check If Your UIF Claim Is Approved",
        recommendedLevel: "H2",
        memberHeadingIndices: [0, 1],
        mergeCandidates: ["How to Know If Your UIF Application Is Approved?"],
        reasoning: "Both headings ask for the same claim approval verification outcome.",
        uniqueInfoToPreserve: ["uFiling portal status labels"],
        confidence: 94,
        isUniqueGroup: false,
      },
      {
        groupKey: "grp_ussd",
        groupName: "Check UIF Status via USSD",
        intentCategory: "Process/Procedure Intent",
        intentDescription: "Offline mobile USSD method.",
        primaryRecommendedHeading: "How to Check UIF Status via USSD",
        recommendedLevel: "H2",
        memberHeadingIndices: [2],
        mergeCandidates: [],
        reasoning: "Distinct mobile USSD method vs online portal.",
        uniqueInfoToPreserve: ["*134*843# code"],
        confidence: 96,
        isUniqueGroup: true,
      },
      {
        groupKey: "grp_irrelevant",
        groupName: "Unrelated Promo Banner",
        intentCategory: "Other/Unique Intent",
        intentDescription: "Off-topic sidebar heading.",
        primaryRecommendedHeading: "Subscribe to Our Newsletter",
        recommendedLevel: "H2",
        memberHeadingIndices: [3],
        mergeCandidates: [],
        reasoning: "Site chrome unrelated to searcher intent.",
        uniqueInfoToPreserve: [],
        confidence: 98,
        isUniqueGroup: true,
      },
    ],
    headingDecisions: [
      {
        headingIndex: 0,
        groupKey: "grp_approval",
        detectedIntent: "Process/Procedure Intent",
        semanticSimilarity: 93,
        parentTopic: null,
        recommendedLevel: "H2",
        relationshipType: "independent_section",
        action: "KEEP",
        suggestedHeading: "How to Check If Your UIF Claim Is Approved",
        reasoning: "Clear primary heading for approval status.",
        relatedHeadingIndices: [1],
        uniqueInfoToRetain: ["Portal login steps"],
        confidence: 94,
      },
      {
        headingIndex: 1,
        groupKey: "grp_approval",
        detectedIntent: "Process/Procedure Intent",
        semanticSimilarity: 93,
        parentTopic: null,
        recommendedLevel: "H2",
        relationshipType: "independent_section",
        action: "MERGE",
        suggestedHeading: null,
        reasoning: "Semantic duplicate of heading 0.",
        relatedHeadingIndices: [0],
        uniqueInfoToRetain: ["Application status terminology"],
        confidence: 93,
      },
      {
        headingIndex: 2,
        groupKey: "grp_ussd",
        detectedIntent: "Process/Procedure Intent",
        semanticSimilarity: 30,
        parentTopic: null,
        recommendedLevel: "H2",
        relationshipType: "independent_section",
        action: "KEEP",
        suggestedHeading: "How to Check UIF Status via USSD",
        reasoning: "Distinct checking channel; keep separate from online portal.",
        relatedHeadingIndices: [],
        uniqueInfoToRetain: ["USSD dial code"],
        confidence: 96,
      },
      {
        headingIndex: 3,
        groupKey: "grp_irrelevant",
        detectedIntent: "Other/Unique Intent",
        semanticSimilarity: 0,
        parentTopic: null,
        recommendedLevel: "H2",
        relationshipType: "independent_section",
        action: "REMOVE",
        suggestedHeading: null,
        reasoning: "Irrelevant promotional noise scraped from a competitor sidebar.",
        relatedHeadingIndices: [],
        uniqueInfoToRetain: [],
        confidence: 98,
      },
    ],
    duplicateAssessments: [
      {
        headingAIndex: 0,
        headingBIndex: 1,
        duplicateType: "semantic",
        similarityScore: 93,
        shouldMerge: true,
        retainedHeadingIndex: 0,
        uniqueInfoToPreserve: ["Application vs claim phrasing"],
        explanation: "Different wording asking the exact same approval question.",
      },
    ],
    missingTopics: [],
    overlapWarnings: [],
    finalOutline: [
      {
        level: "H1",
        text: "UIF Status Check Online – Complete Guide",
        sourceHeadingIndex: null,
        intentLabel: "Primary Topic",
        notes: null,
      },
      {
        level: "H2",
        text: "How to Check If Your UIF Claim Is Approved",
        sourceHeadingIndex: 0,
        intentLabel: "Process/Procedure Intent",
        notes: null,
      },
      {
        level: "H2",
        text: "How to Check UIF Status via USSD",
        sourceHeadingIndex: 2,
        intentLabel: "Process/Procedure Intent",
        notes: null,
      },
    ],
  };
}

beforeAll(async () => {
  await resetTestDatabase("memory://");
  server = http.createServer((req, res) => {
    if (req.method === "POST" && req.url?.includes("/chat/completions")) {
      req.resume();
      req.on("end", () => {
        if (serverBehavior === "rate_limit") {
          res.writeHead(429, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ error: { message: "Rate limit exceeded" } }));
          return;
        }
        if (serverBehavior === "server_error") {
          res.writeHead(500, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ error: { message: "Upstream model failure" } }));
          return;
        }
        if (serverBehavior === "slow_timeout") {
          setTimeout(() => {
            if (!res.writableEnded) {
              res.writeHead(200, { "Content-Type": "application/json" });
              res.end("{}");
            }
          }, 500);
          return;
        }
        if (serverBehavior === "invalid_json") {
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(
            JSON.stringify({
              choices: [{ message: { content: "NOT VALID JSON AT ALL" } }],
            })
          );
          return;
        }
        if (serverBehavior === "assistant_valid") {
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(
            JSON.stringify({
              choices: [
                {
                  message: {
                    content: JSON.stringify({
                      answer:
                        "Adding VAT and Removing VAT remain separate because searchers perform opposite math operations.",
                      suggestedHeadings: ["How to Add 5% VAT to a Net Price"],
                    }),
                  },
                },
              ],
            })
          );
          return;
        }

        const payload =
          serverBehavior === "uif_valid"
            ? buildUifSemanticPayload()
            : buildVatValidationPayload();

        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            choices: [{ message: { content: JSON.stringify(payload) } }],
          })
        );
      });
      return;
    }
    res.writeHead(404);
    res.end();
  });

  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve());
  });
  const addr = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${addr.port}/v1`;
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

describe("HM.com PostgreSQL Persistence, Auth, Isolation & AI Integration Tests", () => {
  it("TEST 16 & 20: Authentication lifecycle and strict cross-user data isolation", async () => {
    const db = await resetTestDatabase("memory://");

    const passHashA = await hashPassword("AlphaPass123");
    const passHashB = await hashPassword("BetaPass123");

    const [userA] = await db
      .insert(schema.users)
      .values({ email: "usera@hm.test", name: "User A", passwordHash: passHashA })
      .returning();
    const [userB] = await db
      .insert(schema.users)
      .values({ email: "userb@hm.test", name: "User B", passwordHash: passHashB })
      .returning();

    expect(await verifyPassword("AlphaPass123", userA.passwordHash)).toBe(true);
    expect(await verifyPassword("WrongPass", userA.passwordHash)).toBe(false);

    // User A creates a private project
    const [projA] = await db
      .insert(schema.projects)
      .values({
        userId: userA.id,
        name: "Private VAT Research",
        primaryKeyword: "VAT Calculator",
        supportingKeywords: ["add VAT", "remove VAT"],
        targetCountry: "United Arab Emirates",
        targetLanguage: "English",
        analysisMode: "strict",
      })
      .returning();

    // User A can access; User B MUST be blocked
    expect(await getOwnedProjectOrNull(projA.id, userA.id)).not.toBeNull();
    expect(await getOwnedProjectOrNull(projA.id, userB.id)).toBeNull();
    expect(await getFullProjectWorkspace(projA.id, userB.id)).toBeNull();

    // Unconfigured AI throws AiNotConfiguredError (never fakes results)
    await expect(resolveAiConfigForUser(userA.id)).rejects.toThrow(
      AiNotConfiguredError
    );
    const statusBefore = await getPublicAiStatusForUser(userA.id);
    expect(statusBefore.isConfigured).toBe(false);

    // Save encrypted AI config for User A and verify API key never returns in public status
    await db.insert(schema.userAiConfigs).values({
      userId: userA.id,
      provider: "openai-compatible",
      model: "test-model",
      baseUrl,
      encryptedApiKey: encryptSecret("sk-super-secret-9999"),
      apiKeyLast4: maskApiKey("sk-super-secret-9999"),
      temperature: "0.20",
    });

    const publicStatus = await getPublicAiStatusForUser(userA.id);
    expect(publicStatus.isConfigured).toBe(true);
    expect(publicStatus.apiKeyMask).toBe("...9999");
    expect(JSON.stringify(publicStatus)).not.toContain("sk-super-secret");
  });

  it("TEST 1-4, 6-12, 14 & 23: Full VAT Calculator UAE validation workflow, overrides, versions & assistant", async () => {
    const db = await resetTestDatabase("memory://");
    const [user] = await db
      .insert(schema.users)
      .values({
        email: "seo@hm.test",
        name: "SEO Lead",
        passwordHash: await hashPassword("SeoPass123"),
      })
      .returning();

    await db.insert(schema.userAiConfigs).values({
      userId: user.id,
      provider: "openai-compatible",
      model: "test-vat-model",
      baseUrl,
      encryptedApiKey: encryptSecret("sk-vat-key-1234"),
      apiKeyLast4: "...1234",
      temperature: "0.20",
    });

    const [project] = await db
      .insert(schema.projects)
      .values({
        userId: user.id,
        name: "VAT Calculator UAE Validation",
        primaryKeyword: "VAT Calculator",
        supportingKeywords: ["add VAT", "remove VAT", "UAE VAT threshold"],
        targetCountry: "United Arab Emirates",
        targetLanguage: "English",
        analysisMode: "strict",
      })
      .returning();

    const sampleInput = [
      "H2: How to Calculate VAT Correctly?",
      "H3: Adding VAT / Inclusive",
      "H3: Removing VAT / Exclusive VAT",
      "H3: How to calculate VAT in Math or Excel?",
      "H4: Bulk Calculation + File",
      "H3: Example Calculations",
      "H2: VAT in UAE",
      "H3: Zero-Rated Sectors",
      "H3: VAT-Exempt Sectors",
      "H3: Partial Exemption",
      "H2: VAT Registration Criteria/Threshold",
      "H2: Frequently Asked Questions",
    ].join("\n");

    const parsed = parseBulkHeadings(sampleInput, "Competitor 1");
    expect(parsed.headings).toHaveLength(12);

    const insertedHeadings = await db
      .insert(schema.headings)
      .values(
        parsed.headings.map((h) => ({
          projectId: project.id,
          competitorName: h.competitorName,
          originalText: h.originalText,
          normalizedText: h.normalizedText,
          originalLevel: h.originalLevel,
          orderIndex: h.orderIndex,
        }))
      )
      .returning();

    serverBehavior = "vat_valid";
    const aiConfig = await resolveAiConfigForUser(user.id);
    const lexicalDups = detectLexicalDuplicates(
      insertedHeadings.map((h) => ({
        id: h.id,
        originalText: h.originalText,
        normalizedText: h.normalizedText,
        competitorName: h.competitorName,
      }))
    );

    const analysis = await runSemanticHeadingAnalysis({
      aiConfig,
      primaryKeyword: project.primaryKeyword,
      supportingKeywords: project.supportingKeywords,
      targetCountry: project.targetCountry,
      targetLanguage: project.targetLanguage,
      analysisMode: "strict",
      headings: insertedHeadings.map((h, index) => ({
        index,
        id: h.id,
        originalText: h.originalText,
        originalLevel: h.originalLevel,
        competitorName: h.competitorName,
      })),
      lexicalDuplicates: lexicalDups,
    });

    // Separate calculation intents preserved (Adding VAT vs Removing VAT)
    const addGroup = analysis.intentGroups.find((g) =>
      g.groupName.includes("Adding VAT")
    );
    const removeGroup = analysis.intentGroups.find((g) =>
      g.groupName.includes("Removing VAT")
    );
    expect(addGroup).toBeDefined();
    expect(removeGroup).toBeDefined();
    expect(addGroup?.groupKey).not.toBe(removeGroup?.groupKey);

    // Hierarchy check: H4 Bulk Calculation sits under H3 Excel, never directly under H2
    const bulkNodeIdx = analysis.finalOutline.findIndex((n) =>
      n.text.includes("Bulk Calculation")
    );
    expect(bulkNodeIdx).toBeGreaterThan(0);
    expect(analysis.finalOutline[bulkNodeIdx].level).toBe("H4");
    expect(analysis.finalOutline[bulkNodeIdx - 1].level).toBe("H3");

    // Persist decisions, outline, and compute real stats
    const [run] = await db
      .insert(schema.analysisRuns)
      .values({
        projectId: project.id,
        provider: aiConfig.provider,
        model: aiConfig.model,
        analysisMode: "strict",
        status: "completed",
        missingTopics: analysis.missingTopics.map((m, i) => ({
          id: `gap-${i}`,
          ...m,
        })),
        overlapWarnings: [],
      })
      .returning();

    await db.insert(schema.headingAnalyses).values(
      analysis.headingDecisions.map((d) => ({
        projectId: project.id,
        analysisRunId: run.id,
        headingId: insertedHeadings[d.headingIndex].id,
        detectedIntent: d.detectedIntent,
        semanticSimilarity: d.semanticSimilarity,
        parentTopic: d.parentTopic,
        recommendedLevel: d.recommendedLevel,
        relationshipType: d.relationshipType,
        aiAction: d.action,
        suggestedHeading: d.suggestedHeading,
        reasoning: d.reasoning,
        relatedHeadingIds: [],
        uniqueInfoToRetain: d.uniqueInfoToRetain,
        confidence: d.confidence,
      }))
    );

    const outlineInserted = await db
      .insert(schema.outlineNodes)
      .values(
        analysis.finalOutline.map((n, idx) => ({
          projectId: project.id,
          level: n.level,
          text: n.text,
          orderIndex: idx,
          intentLabel: n.intentLabel,
          notes: n.notes,
        }))
      )
      .returning();

    // Test manual override preserves original heading text
    const excelHeading = insertedHeadings[3];
    await db
      .update(schema.headingAnalyses)
      .set({
        userOverrideAction: "KEEP",
        userOverrideStatus: "custom",
        userOverrideHeading: "How to Calculate VAT in Excel",
      })
      .where(
        and(
          eq(schema.headingAnalyses.projectId, project.id),
          eq(schema.headingAnalyses.headingId, excelHeading.id)
        )
      );

    const ws = await getFullProjectWorkspace(project.id, user.id);
    expect(ws).not.toBeNull();
    expect(ws!.stats.totalSubmittedHeadings).toBe(12);
    expect(ws!.stats.finalH2Count).toBe(4);
    expect(ws!.stats.finalH3Count).toBe(7);
    expect(ws!.stats.finalH4Count).toBe(1);
    expect(ws!.hierarchyIssues).toHaveLength(0);

    // Original text untouched after override
    const preserved = ws!.headings.find((h) => h.id === excelHeading.id);
    expect(preserved?.originalText).toBe(
      "How to calculate VAT in Math or Excel?"
    );

    // Assistant query grounded in project
    serverBehavior = "assistant_valid";
    const assistantRes = await runProjectAiAssistant({
      aiConfig,
      actionType: "explain_decision",
      userMessage: "Why did you keep Adding VAT and Removing VAT separate?",
      context: {
        projectName: project.name,
        primaryKeyword: project.primaryKeyword,
        supportingKeywords: project.supportingKeywords,
        targetCountry: project.targetCountry,
        targetLanguage: project.targetLanguage,
        analysisMode: project.analysisMode,
        headings: ws!.headings.map((h) => ({
          id: h.id,
          originalText: h.originalText,
          originalLevel: h.originalLevel,
          competitorName: h.competitorName,
        })),
        intentGroups: [],
        outline: outlineInserted.map((n) => ({
          id: n.id,
          level: n.level as "H1" | "H2" | "H3" | "H4",
          text: n.text,
          orderIndex: n.orderIndex,
          sourceHeadingId: n.sourceHeadingId,
          intentLabel: n.intentLabel,
          notes: n.notes,
          isAiGenerated: n.isAiGenerated,
          isCollapsed: n.isCollapsed,
        })),
      },
    });
    expect(assistantRes.answer).toContain("Adding VAT");
  });

  it("TEST 8b & 10: Semantic duplicates & Keep/Remove/Merge/Rewrite classification on UIF dataset", async () => {
    serverBehavior = "uif_valid";
    const res = await runSemanticHeadingAnalysis({
      aiConfig: {
        provider: "openai-compatible",
        model: "test-uif",
        baseUrl,
        apiKey: "test",
        temperature: 0.2,
        source: "user_db",
      },
      primaryKeyword: "uif status check online",
      supportingKeywords: ["uif claim status"],
      targetCountry: "South Africa",
      targetLanguage: "English",
      analysisMode: "strict",
      headings: [
        {
          index: 0,
          id: "h0",
          originalText: "How to Check Whether Your UIF Claim Has Been Approved?",
          originalLevel: "H2",
          competitorName: "Competitor 1",
        },
        {
          index: 1,
          id: "h1",
          originalText: "How to Know If Your UIF Application Is Approved?",
          originalLevel: "H2",
          competitorName: "Competitor 2",
        },
        {
          index: 2,
          id: "h2",
          originalText: "How to Check UIF Status via USSD",
          originalLevel: "H2",
          competitorName: "Competitor 1",
        },
        {
          index: 3,
          id: "h3",
          originalText: "Subscribe to Our Newsletter",
          originalLevel: "H2",
          competitorName: "Competitor 2",
        },
      ],
      lexicalDuplicates: [],
    });

    const actions = Object.fromEntries(
      res.headingDecisions.map((d) => [d.headingIndex, d.action])
    );
    expect(actions[0]).toBe("KEEP");
    expect(actions[1]).toBe("MERGE");
    expect(actions[2]).toBe("KEEP");
    expect(actions[3]).toBe("REMOVE");
    expect(res.duplicateAssessments[0].duplicateType).toBe("semantic");
    expect(
      computeProjectDashboardStats({
        submittedHeadingsCount: 4,
        intentGroupsCount: res.intentGroups.length,
        duplicates: res.duplicateAssessments,
        decisions: res.headingDecisions.map((d) => ({
          aiAction: d.action,
          userOverrideAction: null,
        })),
        missingTopics: [],
        outlineNodes: res.finalOutline,
      }).headingsToRemove
    ).toBe(1);
  });

  it("TEST 19: AI Failure Handling (invalid JSON, 429 rate limit, 500 error, timeout)", async () => {
    const aiConfig = {
      provider: "openai-compatible" as const,
      model: "test",
      baseUrl,
      apiKey: "test",
      temperature: 0.2,
      source: "user_db" as const,
    };

    serverBehavior = "invalid_json";
    await expect(
      runSemanticHeadingAnalysis({
        aiConfig,
        primaryKeyword: "test",
        supportingKeywords: [],
        targetCountry: "United States",
        targetLanguage: "English",
        analysisMode: "strict",
        headings: [
          {
            index: 0,
            id: "h0",
            originalText: "Test Heading",
            originalLevel: "H2",
            competitorName: "Comp 1",
          },
        ],
        lexicalDuplicates: [],
      })
    ).rejects.toThrow(AiInvalidResponseError);

    serverBehavior = "rate_limit";
    await expect(
      invokeAiProvider(aiConfig, {
        systemPrompt: "sys",
        userPrompt: "usr",
        expectJson: true,
      })
    ).rejects.toThrow(AiRateLimitError);

    serverBehavior = "server_error";
    await expect(
      invokeAiProvider(aiConfig, {
        systemPrompt: "sys",
        userPrompt: "usr",
        expectJson: true,
      })
    ).rejects.toThrow(AiProviderError);

    serverBehavior = "slow_timeout";
    await expect(
      invokeAiProvider(aiConfig, {
        systemPrompt: "sys",
        userPrompt: "usr",
        expectJson: true,
        timeoutMs: 80,
      })
    ).rejects.toThrow(AiTimeoutError);
  });
});
