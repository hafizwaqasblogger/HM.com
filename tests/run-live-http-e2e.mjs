import assert from "node:assert/strict";
import http from "node:http";

const BASE = process.env.TEST_BASE_URL || "http://127.0.0.1:3000";

function extractCookie(setCookieHeader, existing = "") {
  if (!setCookieHeader) return existing;
  const arr = Array.isArray(setCookieHeader) ? setCookieHeader : [setCookieHeader];
  const map = new Map();
  if (existing) {
    for (const part of existing.split(";")) {
      const [k, ...v] = part.trim().split("=");
      if (k) map.set(k, v.join("="));
    }
  }
  for (const item of arr) {
    const first = item.split(";")[0];
    const [k, ...v] = first.split("=");
    if (k) map.set(k.trim(), v.join("=").trim());
  }
  return Array.from(map.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join("; ");
}

async function api(path, opts = {}) {
  const headers = { ...(opts.headers || {}) };
  if (opts.cookie) headers["Cookie"] = opts.cookie;
  if (opts.origin !== undefined) {
    if (opts.origin !== null) headers["Origin"] = opts.origin;
  } else {
    headers["Origin"] = BASE;
  }
  const res = await fetch(`${BASE}${path}`, {
    method: opts.method || "GET",
    headers,
    body: opts.body,
  });
  const setCookies =
    typeof res.headers.getSetCookie === "function"
      ? res.headers.getSetCookie()
      : res.headers.get("set-cookie");
  const nextCookie = extractCookie(setCookies, opts.cookie || "");
  const contentType = res.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    const json = await res.json();
    return { status: res.status, json, cookie: nextCookie, headers: res.headers };
  }
  const buf = Buffer.from(await res.arrayBuffer());
  return { status: res.status, buf, cookie: nextCookie, headers: res.headers };
}

function startMockAiServer() {
  const vatAnalysis = {
    intentGroups: [
      {
        groupKey: "g_calc",
        groupName: "How to Calculate VAT Correctly",
        intentCategory: "Calculation Intent",
        intentDescription: "Core VAT calculation guidance.",
        primaryRecommendedHeading: "How to Calculate VAT Correctly?",
        recommendedLevel: "H2",
        memberHeadingIndices: [0, 5],
        mergeCandidates: [],
        reasoning: "Parent topic for VAT calculations and worked examples.",
        uniqueInfoToPreserve: ["5% standard UAE VAT rate"],
        confidence: 92,
        isUniqueGroup: false,
      },
      {
        groupKey: "g_add",
        groupName: "Adding VAT / Inclusive",
        intentCategory: "Calculation Intent",
        intentDescription: "Add VAT to net price.",
        primaryRecommendedHeading: "Adding VAT / Inclusive",
        recommendedLevel: "H3",
        memberHeadingIndices: [1],
        mergeCandidates: [],
        reasoning: "Adding VAT has a different formula direction from removing VAT.",
        uniqueInfoToPreserve: ["Net * 1.05"],
        confidence: 95,
        isUniqueGroup: true,
      },
      {
        groupKey: "g_rem",
        groupName: "Removing VAT / Exclusive",
        intentCategory: "Calculation Intent",
        intentDescription: "Extract VAT from gross price.",
        primaryRecommendedHeading: "Removing VAT / Exclusive VAT",
        recommendedLevel: "H3",
        memberHeadingIndices: [2],
        mergeCandidates: [],
        reasoning: "Removing VAT requires reverse division.",
        uniqueInfoToPreserve: ["Gross / 1.05"],
        confidence: 95,
        isUniqueGroup: true,
      },
      {
        groupKey: "g_excel",
        groupName: "Excel & Bulk Calculation",
        intentCategory: "Process/Procedure Intent",
        intentDescription: "Spreadsheet and bulk file calculations.",
        primaryRecommendedHeading: "How to Calculate VAT in Math or Excel?",
        recommendedLevel: "H3",
        memberHeadingIndices: [3, 4],
        mergeCandidates: [],
        reasoning: "Bulk file upload is an H4 subtopic of Excel VAT calculation.",
        uniqueInfoToPreserve: ["Spreadsheet formula"],
        confidence: 88,
        isUniqueGroup: false,
      },
      {
        groupKey: "g_uae",
        groupName: "VAT in UAE",
        intentCategory: "Informational Intent",
        intentDescription: "UAE VAT rules & exemptions.",
        primaryRecommendedHeading: "VAT in UAE",
        recommendedLevel: "H2",
        memberHeadingIndices: [6, 7, 8, 9],
        mergeCandidates: [],
        reasoning: "Regional UAE VAT regulatory hierarchy.",
        uniqueInfoToPreserve: ["Zero-rated vs exempt"],
        confidence: 91,
        isUniqueGroup: false,
      },
      {
        groupKey: "g_reg",
        groupName: "VAT Registration Threshold",
        intentCategory: "Eligibility Intent",
        intentDescription: "Mandatory AED 375,000 threshold.",
        primaryRecommendedHeading: "VAT Registration Criteria and Threshold",
        recommendedLevel: "H2",
        memberHeadingIndices: [10],
        mergeCandidates: [],
        reasoning: "Distinct regulatory threshold topic.",
        uniqueInfoToPreserve: ["AED 375,000 threshold"],
        confidence: 93,
        isUniqueGroup: true,
      },
      {
        groupKey: "g_faq",
        groupName: "FAQs",
        intentCategory: "Informational Intent",
        intentDescription: "Frequently asked VAT questions.",
        primaryRecommendedHeading: "Frequently Asked Questions",
        recommendedLevel: "H2",
        memberHeadingIndices: [11],
        mergeCandidates: [],
        reasoning: "Closing FAQ section.",
        uniqueInfoToPreserve: [],
        confidence: 86,
        isUniqueGroup: true,
      },
    ],
    headingDecisions: [
      { headingIndex: 0, groupKey: "g_calc", detectedIntent: "Calculation Intent", semanticSimilarity: 40, parentTopic: null, recommendedLevel: "H2", relationshipType: "parent_heading", action: "KEEP", suggestedHeading: "How to Calculate VAT Correctly?", reasoning: "Primary calculation parent heading.", relatedHeadingIndices: [1, 2], uniqueInfoToRetain: ["Overview"], confidence: 92 },
      { headingIndex: 1, groupKey: "g_add", detectedIntent: "Calculation Intent", semanticSimilarity: 30, parentTopic: "How to Calculate VAT Correctly?", recommendedLevel: "H3", relationshipType: "child_heading", action: "KEEP", suggestedHeading: "Adding VAT / Inclusive", reasoning: "Distinct adding VAT task.", relatedHeadingIndices: [0], uniqueInfoToRetain: ["Inclusive formula"], confidence: 95 },
      { headingIndex: 2, groupKey: "g_rem", detectedIntent: "Calculation Intent", semanticSimilarity: 30, parentTopic: "How to Calculate VAT Correctly?", recommendedLevel: "H3", relationshipType: "child_heading", action: "KEEP", suggestedHeading: "Removing VAT / Exclusive VAT", reasoning: "Distinct removing VAT task.", relatedHeadingIndices: [0], uniqueInfoToRetain: ["Exclusive formula"], confidence: 95 },
      { headingIndex: 3, groupKey: "g_excel", detectedIntent: "Process/Procedure Intent", semanticSimilarity: 50, parentTopic: "How to Calculate VAT Correctly?", recommendedLevel: "H3", relationshipType: "child_heading", action: "REWRITE", suggestedHeading: "How to Calculate VAT in Math or Excel?", reasoning: "Normalize capitalization.", relatedHeadingIndices: [4], uniqueInfoToRetain: ["Excel formula"], confidence: 88 },
      { headingIndex: 4, groupKey: "g_excel", detectedIntent: "Process/Procedure Intent", semanticSimilarity: 65, parentTopic: "How to Calculate VAT in Math or Excel?", recommendedLevel: "H4", relationshipType: "supporting_detail", action: "REWRITE", suggestedHeading: "Bulk Calculation and File Upload", reasoning: "H4 subtopic under Excel calculation.", relatedHeadingIndices: [3], uniqueInfoToRetain: ["Bulk upload file"], confidence: 86 },
      { headingIndex: 5, groupKey: "g_calc", detectedIntent: "Examples Intent", semanticSimilarity: 45, parentTopic: "How to Calculate VAT Correctly?", recommendedLevel: "H3", relationshipType: "child_heading", action: "KEEP", suggestedHeading: "Example Calculations", reasoning: "Worked examples.", relatedHeadingIndices: [0], uniqueInfoToRetain: ["Worked AED examples"], confidence: 90 },
      { headingIndex: 6, groupKey: "g_uae", detectedIntent: "Informational Intent", semanticSimilarity: 25, parentTopic: null, recommendedLevel: "H2", relationshipType: "parent_heading", action: "KEEP", suggestedHeading: "VAT in UAE", reasoning: "Regional UAE section.", relatedHeadingIndices: [7, 8, 9], uniqueInfoToRetain: ["UAE FTA overview"], confidence: 92 },
      { headingIndex: 7, groupKey: "g_uae", detectedIntent: "Informational Intent", semanticSimilarity: 48, parentTopic: "VAT in UAE", recommendedLevel: "H3", relationshipType: "child_heading", action: "KEEP", suggestedHeading: "Zero-Rated Sectors", reasoning: "0% supply sectors.", relatedHeadingIndices: [6, 8], uniqueInfoToRetain: ["Input tax credit eligible"], confidence: 92 },
      { headingIndex: 8, groupKey: "g_uae", detectedIntent: "Informational Intent", semanticSimilarity: 48, parentTopic: "VAT in UAE", recommendedLevel: "H3", relationshipType: "child_heading", action: "KEEP", suggestedHeading: "VAT-Exempt Sectors", reasoning: "Exempt sectors differ legally from zero-rated.", relatedHeadingIndices: [6, 7], uniqueInfoToRetain: ["No input VAT credit"], confidence: 92 },
      { headingIndex: 9, groupKey: "g_uae", detectedIntent: "Informational Intent", semanticSimilarity: 42, parentTopic: "VAT in UAE", recommendedLevel: "H3", relationshipType: "child_heading", action: "KEEP", suggestedHeading: "Partial Exemption", reasoning: "Mixed-supply apportionment.", relatedHeadingIndices: [6], uniqueInfoToRetain: ["Apportionment rules"], confidence: 89 },
      { headingIndex: 10, groupKey: "g_reg", detectedIntent: "Eligibility Intent", semanticSimilarity: 20, parentTopic: null, recommendedLevel: "H2", relationshipType: "independent_section", action: "REWRITE", suggestedHeading: "VAT Registration Criteria and Threshold", reasoning: "Natural phrasing without slash.", relatedHeadingIndices: [], uniqueInfoToRetain: ["AED 375,000 mandatory"], confidence: 91 },
      { headingIndex: 11, groupKey: "g_faq", detectedIntent: "Informational Intent", semanticSimilarity: 10, parentTopic: null, recommendedLevel: "H2", relationshipType: "independent_section", action: "KEEP", suggestedHeading: "Frequently Asked Questions", reasoning: "Helpful closing FAQs.", relatedHeadingIndices: [], uniqueInfoToRetain: [], confidence: 86 },
    ],
    duplicateAssessments: [
      {
        headingAIndex: 7,
        headingBIndex: 8,
        duplicateType: "partial_overlap",
        similarityScore: 52,
        shouldMerge: false,
        retainedHeadingIndex: 7,
        uniqueInfoToPreserve: ["Zero-rated recovers input tax; exempt does not"],
        explanation: "Legally distinct UAE VAT rules; keep separate.",
      },
    ],
    missingTopics: [
      {
        suggestedHeading: "Standard 5% UAE VAT Rate Formula",
        proposedLevel: "H3",
        searchIntent: "Definition/Explanation Intent",
        reasonUseful: "Clarifies the 5% statutory VAT rate in the UAE.",
        relatedExistingHeading: "How to Calculate VAT Correctly?",
        priority: "essential",
        category: "explanation",
        evidenceBasis: "confirmed_gap_in_supplied_material",
      },
    ],
    overlapWarnings: [],
    finalOutline: [
      { level: "H1", text: "VAT Calculator – Complete Guide", sourceHeadingIndex: null, intentLabel: "Primary", notes: "Main article title" },
      { level: "H2", text: "How to Calculate VAT Correctly?", sourceHeadingIndex: 0, intentLabel: "Calculation Intent", notes: null },
      { level: "H3", text: "Adding VAT / Inclusive", sourceHeadingIndex: 1, intentLabel: "Calculation Intent", notes: null },
      { level: "H3", text: "Removing VAT / Exclusive VAT", sourceHeadingIndex: 2, intentLabel: "Calculation Intent", notes: null },
      { level: "H3", text: "How to Calculate VAT in Math or Excel?", sourceHeadingIndex: 3, intentLabel: "Process/Procedure Intent", notes: null },
      { level: "H4", text: "Bulk Calculation and File Upload", sourceHeadingIndex: 4, intentLabel: "Process/Procedure Intent", notes: null },
      { level: "H3", text: "Example Calculations", sourceHeadingIndex: 5, intentLabel: "Examples Intent", notes: null },
      { level: "H2", text: "VAT in UAE", sourceHeadingIndex: 6, intentLabel: "Informational Intent", notes: null },
      { level: "H3", text: "Zero-Rated Sectors", sourceHeadingIndex: 7, intentLabel: "Informational Intent", notes: null },
      { level: "H3", text: "VAT-Exempt Sectors", sourceHeadingIndex: 8, intentLabel: "Informational Intent", notes: null },
      { level: "H3", text: "Partial Exemption", sourceHeadingIndex: 9, intentLabel: "Informational Intent", notes: null },
      { level: "H2", text: "VAT Registration Criteria and Threshold", sourceHeadingIndex: 10, intentLabel: "Eligibility Intent", notes: null },
      { level: "H2", text: "Frequently Asked Questions", sourceHeadingIndex: 11, intentLabel: "Informational Intent", notes: null },
    ],
  };

  const server = http.createServer((req, res) => {
    if (req.method === "POST" && req.url?.includes("/chat/completions")) {
      let body = "";
      req.on("data", (c) => (body += c));
      req.on("end", () => {
        res.writeHead(200, { "Content-Type": "application/json" });
        if (body.includes('"connected": true')) {
          res.end(
            JSON.stringify({
              choices: [{ message: { content: '{"connected": true}' } }],
            })
          );
          return;
        }
        if (body.includes("ACTION MODE:")) {
          res.end(
            JSON.stringify({
              choices: [
                {
                  message: {
                    content: JSON.stringify({
                      answer:
                        "Adding VAT and Removing VAT stay separate because they solve opposite user calculation tasks.",
                      suggestedHeadings: ["UAE 5% VAT Quick Reference"],
                    }),
                  },
                },
              ],
            })
          );
          return;
        }
        res.end(
          JSON.stringify({
            choices: [{ message: { content: JSON.stringify(vatAnalysis) } }],
          })
        );
      });
      return;
    }
    res.writeHead(404);
    res.end();
  });

  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const port = server.address().port;
      resolve({ server, baseUrl: `http://127.0.0.1:${port}/v1` });
    });
  });
}

async function run() {
  const { server, baseUrl } = await startMockAiServer();
  try {
    // 1. Health check
    const health = await api("/api/v1/health");
    assert.equal(health.status, 200);
    assert.equal(health.json.data.status, "healthy");
    console.log("✓ Health check passed:", health.json.data.database);

    // 2. Auth: Register User A, verify email, forgot password, reset password, login
    const emailA = `qa-a-${Date.now()}@hm.test`;
    const regA = await api("/api/v1/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "QA Tester A",
        email: emailA,
        password: "Password123",
      }),
    });
    assert.equal(regA.status, 201);
    let cookieA = regA.cookie;
    const verifyToken = regA.json.data.emailVerification?.devVerificationToken;
    if (verifyToken) {
      const ver = await api("/api/v1/auth/verify-email", {
        method: "POST",
        cookie: cookieA,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: verifyToken }),
      });
      assert.equal(ver.status, 200);
    }

    // Logout and test forgot/reset password
    await api("/api/v1/auth/logout", { method: "POST", cookie: cookieA });
    const forgot = await api("/api/v1/auth/forgot-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: emailA }),
    });
    assert.equal(forgot.status, 200);
    const resetToken = forgot.json.data.devResetToken;
    if (resetToken) {
      const rst = await api("/api/v1/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: resetToken, newPassword: "NewPassword123" }),
      });
      assert.equal(rst.status, 200);
    }
    const loginA = await api("/api/v1/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: emailA,
        password: resetToken ? "NewPassword123" : "Password123",
      }),
    });
    assert.equal(loginA.status, 200);
    cookieA = loginA.cookie;
    console.log("✓ Auth lifecycle (register, verify, logout, reset, login) passed");

    // 3. CSRF Cross-Origin check
    const csrfBlocked = await api("/api/v1/projects", {
      method: "POST",
      cookie: cookieA,
      origin: "https://evil-attacker.example.com",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "CSRF", primaryKeyword: "test" }),
    });
    assert.equal(csrfBlocked.status, 403);
    console.log("✓ CSRF cross-origin protection blocked 403");

    // 4. Create project & save headings (Section 23 VAT Calculator UAE)
    const createProj = await api("/api/v1/projects", {
      method: "POST",
      cookie: cookieA,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "VAT Calculator UAE",
        primaryKeyword: "VAT Calculator",
        supportingKeywords: ["add VAT", "remove VAT", "UAE VAT"],
        targetCountry: "United Arab Emirates",
        targetLanguage: "English",
        analysisMode: "strict",
      }),
    });
    assert.equal(createProj.status, 201);
    const projectId = createProj.json.data.project.id;

    const sampleHeadings = [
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

    const saveHeadings = await api(`/api/v1/projects/${projectId}/headings`, {
      method: "PUT",
      cookie: cookieA,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        competitors: [
          { name: "Competitor 1", url: null, rawInput: sampleHeadings },
        ],
      }),
    });
    assert.equal(saveHeadings.status, 200);
    assert.equal(saveHeadings.json.data.headings.length, 12);

    // 4b. Test TXT and CSV file import via multipart/form-data
    const txtForm = new FormData();
    txtForm.append(
      "file",
      new Blob(["H2: Imported TXT Heading\nH3: Subheading TXT"], {
        type: "text/plain",
      }),
      "competitor-notes.txt"
    );
    const impTxt = await api(`/api/v1/projects/${projectId}/import`, {
      method: "POST",
      cookie: cookieA,
      body: txtForm,
    });
    assert.equal(impTxt.status, 200);
    assert.equal(impTxt.json.data.competitors.length, 1);

    const csvForm = new FormData();
    csvForm.append(
      "file",
      new Blob(
        ['competitor,level,heading,url\n"Comp CSV",H2,"Imported CSV Heading",https://example.com'],
        { type: "text/csv" }
      ),
      "headings.csv"
    );
    const impCsv = await api(`/api/v1/projects/${projectId}/import`, {
      method: "POST",
      cookie: cookieA,
      body: csvForm,
    });
    assert.equal(impCsv.status, 200);
    assert.equal(impCsv.json.data.competitors[0].name, "Comp CSV");

    // 5. Analyze BEFORE AI configured -> MUST return 428 AI_NOT_CONFIGURED (never fake!)
    const unconfiguredAnalyze = await api(`/api/v1/projects/${projectId}/analyze`, {
      method: "POST",
      cookie: cookieA,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    assert.equal(unconfiguredAnalyze.status, 428);
    assert.equal(unconfiguredAnalyze.json.error.code, "AI_NOT_CONFIGURED");
    console.log("✓ Unconfigured AI returns 428 AI_NOT_CONFIGURED cleanly");

    // 6. Configure AI provider & test connection
    const saveAi = await api("/api/v1/settings/ai", {
      method: "PUT",
      cookie: cookieA,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        provider: "openai-compatible",
        model: "qa-vat-model",
        baseUrl,
        apiKey: "sk-qa-secret-9876",
        temperature: 0.2,
      }),
    });
    assert.equal(saveAi.status, 200);
    assert.equal(saveAi.json.data.aiStatus.apiKeyMask, "...9876");

    const testAi = await api("/api/v1/settings/ai", {
      method: "POST",
      cookie: cookieA,
    });
    assert.equal(testAi.status, 200);
    assert.equal(testAi.json.data.connected, true);

    // 7. Run Real Analysis over HTTP
    const analyze = await api(`/api/v1/projects/${projectId}/analyze`, {
      method: "POST",
      cookie: cookieA,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ analysisMode: "strict" }),
    });
    assert.equal(analyze.status, 200);
    assert.equal(analyze.json.data.stats.totalSubmittedHeadings, 12);
    assert.equal(analyze.json.data.stats.finalH2Count, 4);
    assert.equal(analyze.json.data.stats.finalH3Count, 7);
    assert.equal(analyze.json.data.stats.finalH4Count, 1);
    console.log("✓ Live AI analysis & stats calculation passed");

    // 8. Override a decision + edit outline + restore AI outline + assistant query
    const decisionId = analyze.json.data.headingDecisions[3].id;
    const override = await api(
      `/api/v1/projects/${projectId}/decisions/${decisionId}`,
      {
        method: "PATCH",
        cookie: cookieA,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "KEEP",
          status: "custom",
          customHeading: "Calculate VAT in Excel",
        }),
      }
    );
    assert.equal(override.status, 200);

    const editedNodes = [...override.json.data.outlineNodes];
    editedNodes.push({
      level: "H2",
      text: "Manual Custom Section",
      orderIndex: editedNodes.length,
    });
    const saveOutline = await api(`/api/v1/projects/${projectId}/outline`, {
      method: "PUT",
      cookie: cookieA,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nodes: editedNodes,
        saveType: "manual",
        versionLabel: "Added Manual Section",
      }),
    });
    assert.equal(saveOutline.status, 200);
    assert.equal(saveOutline.json.data.outlineNodes.length, 14);

    const restore = await api(`/api/v1/projects/${projectId}/outline/restore`, {
      method: "POST",
      cookie: cookieA,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "ai_initial" }),
    });
    assert.equal(restore.status, 200);
    assert.equal(restore.json.data.outlineNodes.length, 13);

    const assistant = await api(`/api/v1/projects/${projectId}/assistant`, {
      method: "POST",
      cookie: cookieA,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        actionType: "explain_decision",
        message: "Why keep Adding and Removing VAT separate?",
      }),
    });
    assert.equal(assistant.status, 200);
    console.log("✓ Decision override, outline editing, restore & assistant passed");

    // 9. Test ALL 7 Export endpoints over HTTP
    for (const fmt of [
      "txt",
      "docx",
      "pdf",
      "analysis_pdf",
      "headings_csv",
      "duplicates_csv",
      "json",
    ]) {
      const exp = await api(`/api/v1/projects/${projectId}/export?format=${fmt}`, {
        cookie: cookieA,
      });
      assert.equal(exp.status, 200, `Export format ${fmt} failed`);
      const byteLength = exp.buf
        ? exp.buf.length
        : JSON.stringify(exp.json ?? {}).length;
      assert.ok(byteLength > 50, `Export ${fmt} empty`);
    }
    console.log("✓ All 7 export HTTP endpoints passed");

    // 10. Cross-User Data Isolation (User B must NOT access User A's project)
    const regB = await api("/api/v1/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "QA Tester B",
        email: `qa-b-${Date.now()}@hm.test`,
        password: "Password123",
      }),
    });
    assert.equal(regB.status, 201);
    const cookieB = regB.cookie;

    const idorGet = await api(`/api/v1/projects/${projectId}`, { cookie: cookieB });
    assert.equal(idorGet.status, 404);
    const idorExport = await api(`/api/v1/projects/${projectId}/export?format=json`, {
      cookie: cookieB,
    });
    assert.equal(idorExport.status, 404);
    console.log("✓ Cross-user data isolation (IDOR protection) verified 404");

    // 11. Account deletion cleanup
    const delB = await api("/api/v1/settings", {
      method: "DELETE",
      cookie: cookieB,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: "Password123" }),
    });
    assert.equal(delB.status, 200);
    console.log("✓ Account deletion verified");

    console.log("\nALL LIVE HTTP E2E CHECKS PASSED!");
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

run().catch((err) => {
  console.error("E2E FAILED:", err);
  process.exit(1);
});
