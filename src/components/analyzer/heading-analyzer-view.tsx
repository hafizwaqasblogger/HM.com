"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  Clipboard,
  FileUp,
  ListPlus,
  Play,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  X,
} from "lucide-react";
import type { HeadingAction } from "@/types/seo";
import type {
  HeadingDecisionDTO,
  NavSection,
  ProjectWorkspaceDTO,
  PublicAiStatusDTO,
} from "@/types/workspace";
import {
  ActionBadge,
  AiConfidencePill,
  AiNotConfiguredBanner,
  LevelBadge,
} from "@/components/ui/badges";

interface CompetitorDraft {
  id?: string;
  name: string;
  url: string;
  rawInput: string;
}

interface HeadingAnalyzerViewProps {
  workspace: ProjectWorkspaceDTO;
  aiStatus: PublicAiStatusDTO | null;
  initialDecisionFilter?: string;
  onWorkspaceUpdated: (ws: ProjectWorkspaceDTO) => void;
  onNavigate: (section: NavSection) => void;
  onShowToast: (msg: string) => void;
}

export function HeadingAnalyzerView({
  workspace,
  aiStatus,
  initialDecisionFilter,
  onWorkspaceUpdated,
  onNavigate,
  onShowToast,
}: HeadingAnalyzerViewProps) {
  const [competitors, setCompetitors] = useState<CompetitorDraft[]>([]);
  const [singleLevel, setSingleLevel] = useState<"H1" | "H2" | "H3" | "H4" | "PLAIN">("H2");
  const [singleText, setSingleText] = useState("");
  const [targetCompIdx, setTargetCompIdx] = useState(0);

  const [savingInput, setSavingInput] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [parseWarnings, setParseWarnings] = useState<string[]>([]);
  const [malformedLines, setMalformedLines] = useState<
    Array<{ competitor: string; lineNumber: number; rawLine: string; reason: string }>
  >([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [aiConfigError, setAiConfigError] = useState<string | null>(null);

  const [decisionFilter, setDecisionFilter] = useState<string>(
    initialDecisionFilter || "ALL"
  );
  const [editingDecisionId, setEditingDecisionId] = useState<string | null>(null);
  const [customHeadingDraft, setCustomHeadingDraft] = useState("");

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (workspace.competitors.length > 0) {
      setCompetitors(
        workspace.competitors.map((c) => ({
          id: c.id,
          name: c.name,
          url: c.url || "",
          rawInput: c.rawInput,
        }))
      );
    } else {
      setCompetitors([{ name: "Competitor 1", url: "", rawInput: "" }]);
    }
    setTargetCompIdx(0);
    setParseWarnings([]);
    setMalformedLines([]);
    setErrorMsg(null);
  }, [workspace.project.id, workspace.competitors]);

  useEffect(() => {
    if (initialDecisionFilter) {
      setDecisionFilter(initialDecisionFilter);
    }
  }, [initialDecisionFilter]);

  const filteredDecisions = useMemo(() => {
    if (decisionFilter === "ALL") return workspace.headingDecisions;
    return workspace.headingDecisions.filter(
      (d) => d.effectiveAction === decisionFilter
    );
  }, [workspace.headingDecisions, decisionFilter]);

  function addCompetitorBlock() {
    setCompetitors((prev) => [
      ...prev,
      { name: `Competitor ${prev.length + 1}`, url: "", rawInput: "" },
    ]);
  }

  function removeCompetitorBlock(idx: number) {
    setCompetitors((prev) => {
      if (prev.length <= 1) {
        return [{ name: "Competitor 1", url: "", rawInput: "" }];
      }
      return prev.filter((_, i) => i !== idx);
    });
    setTargetCompIdx(0);
  }

  function addSingleHeading() {
    const trimmed = singleText.trim();
    if (!trimmed) return;
    const formatted =
      singleLevel === "PLAIN" ? trimmed : `${singleLevel}: ${trimmed}`;
    setCompetitors((prev) =>
      prev.map((c, idx) =>
        idx === targetCompIdx
          ? {
              ...c,
              rawInput: c.rawInput.trim()
                ? `${c.rawInput.trimEnd()}\n${formatted}`
                : formatted,
            }
          : c
      )
    );
    setSingleText("");
  }

  async function saveHeadingsToProject(silent = false): Promise<boolean> {
    setErrorMsg(null);
    setParseWarnings([]);
    setMalformedLines([]);
    const hasAnyContent = competitors.some((c) => c.rawInput.trim().length > 0);
    if (!hasAnyContent) {
      setErrorMsg(
        "Competitor heading input is empty. Paste or import at least one heading before saving."
      );
      return false;
    }

    setSavingInput(true);
    try {
      const res = await fetch(
        `/api/v1/projects/${workspace.project.id}/headings`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            competitors: competitors.map((c) => ({
              id: c.id,
              name: c.name.trim() || "Competitor",
              url: c.url.trim() || null,
              rawInput: c.rawInput,
            })),
          }),
        }
      );
      const data = await res.json();
      if (!data.ok) {
        setErrorMsg(data.error?.message || "Failed to save headings.");
        return false;
      }

      setParseWarnings(data.data.warnings || []);
      setMalformedLines(data.data.malformedLines || []);

      // Reload complete workspace state
      const wsRes = await fetch(`/api/v1/projects/${workspace.project.id}`);
      const wsJson = await wsRes.json();
      if (wsJson.ok) {
        onWorkspaceUpdated(wsJson.data);
      }
      if (!silent) {
        onShowToast(
          `Saved ${data.data.headings?.length ?? 0} preserved headings.`
        );
      }
      return true;
    } catch {
      setErrorMsg("Network error while saving headings.");
      return false;
    } finally {
      setSavingInput(false);
    }
  }

  async function handleRunAiAnalysis() {
    setErrorMsg(null);
    setAiConfigError(null);
    const saved = await saveHeadingsToProject(true);
    if (!saved) return;

    setAnalyzing(true);
    try {
      const res = await fetch(
        `/api/v1/projects/${workspace.project.id}/analyze`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            analysisMode: workspace.project.analysisMode,
          }),
        }
      );
      const data = await res.json();
      if (!data.ok) {
        if (data.error?.code === "AI_NOT_CONFIGURED") {
          setAiConfigError(data.error.message);
        } else {
          setErrorMsg(data.error?.message || "AI analysis failed.");
        }
        return;
      }
      onWorkspaceUpdated(data.data);
      onShowToast("Semantic intent analysis & final outline generated.");
    } catch {
      setErrorMsg("Network error while running AI analysis.");
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleFileImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    const formData = new FormData();
    formData.append("file", file);

    try {
      const res = await fetch(
        `/api/v1/projects/${workspace.project.id}/import`,
        {
          method: "POST",
          body: formData,
        }
      );
      const data = await res.json();
      if (!data.ok) {
        setErrorMsg(data.error?.message || "Import failed.");
        return;
      }
      const imported = (data.data.competitors || []) as Array<{
        name: string;
        url: string | null;
        rawInput: string;
      }>;
      if (imported.length > 0) {
        setCompetitors((prev) => {
          const nonEmpty = prev.filter((c) => c.rawInput.trim().length > 0);
          return [
            ...nonEmpty,
            ...imported.map((item) => ({
              name: item.name,
              url: item.url || "",
              rawInput: item.rawInput,
            })),
          ];
        });
        onShowToast(`Imported ${imported.length} competitor block(s) from ${file.name}.`);
      }
      if (data.data.warnings?.length) {
        setParseWarnings(data.data.warnings);
      }
    } catch {
      setErrorMsg("Failed to upload import file.");
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function updateDecision(
    decision: HeadingDecisionDTO,
    payload: {
      action?: HeadingAction | null;
      status?: "pending" | "approved" | "rejected" | "custom";
      customHeading?: string | null;
      restoreOriginal?: boolean;
      addToOutline?: boolean;
    }
  ) {
    try {
      const res = await fetch(
        `/api/v1/projects/${workspace.project.id}/decisions/${decision.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const data = await res.json();
      if (!data.ok) {
        setErrorMsg(data.error?.message || "Could not update decision.");
        return;
      }
      onWorkspaceUpdated(data.data);
      setEditingDecisionId(null);
      onShowToast(
        payload.addToOutline
          ? "Updated decision and added heading to Final Outline."
          : "Heading decision updated."
      );
    } catch {
      setErrorMsg("Network error updating decision.");
    }
  }

  function copyRecommendationsSummary() {
    const lines = workspace.headingDecisions.map(
      (d) =>
        `[${d.effectiveAction}] (${d.originalLevel}) ${d.originalText} -> ${
          d.userOverrideHeading || d.suggestedHeading || d.originalText
        } | Intent: ${d.detectedIntent} | Reason: ${d.reasoning}`
    );
    navigator.clipboard.writeText(lines.join("\n"));
    onShowToast("Copied AI recommendations to clipboard.");
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight">
            Competitor Heading Input & Semantic Intent Analyzer
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Primary Keyword: <strong>{workspace.project.primaryKeyword}</strong>{" "}
            · Country: {workspace.project.targetCountry} · Language:{" "}
            {workspace.project.targetLanguage} · Mode:{" "}
            <strong className="uppercase">{workspace.project.analysisMode}</strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".txt,.csv,.docx,.json"
            onChange={handleFileImport}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer"
          >
            <FileUp className="w-3.5 h-3.5 text-indigo-500" />
            Import TXT / CSV / DOCX / JSON
          </button>
          <button
            type="button"
            disabled={savingInput || analyzing}
            onClick={() => saveHeadingsToProject(false)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            {savingInput ? "Saving..." : "Save Headings"}
          </button>
          <button
            type="button"
            disabled={analyzing || savingInput}
            onClick={handleRunAiAnalysis}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white px-4 py-2 text-xs font-semibold transition shadow-xs cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            {analyzing ? "Analyzing Semantic Intents..." : "Run AI Analysis"}
          </button>
        </div>
      </div>

      {(!aiStatus?.isConfigured || aiConfigError) && (
        <AiNotConfiguredBanner
          message={aiConfigError}
          onOpenSettings={() => onNavigate("settings")}
        />
      )}

      {errorMsg && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {(parseWarnings.length > 0 || malformedLines.length > 0) && (
        <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-4 text-xs space-y-2">
          <div className="font-semibold text-amber-900 dark:text-amber-200">
            Parser Validation Notes
          </div>
          {parseWarnings.map((w, i) => (
            <p key={i} className="text-amber-800 dark:text-amber-300">
              • {w}
            </p>
          ))}
          {malformedLines.map((m, i) => (
            <p key={i} className="text-rose-700 dark:text-rose-300">
              • {m.competitor} line {m.lineNumber} ({m.rawLine}): {m.reason}
            </p>
          ))}
        </div>
      )}

      {/* Quick Individual Heading Adder */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[var(--bg-surface)] p-4">
        <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
          <select
            aria-label="Target Competitor"
            value={targetCompIdx}
            onChange={(e) => setTargetCompIdx(Number(e.target.value))}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs font-medium"
          >
            {competitors.map((c, idx) => (
              <option key={idx} value={idx}>
                {c.name || `Competitor ${idx + 1}`}
              </option>
            ))}
          </select>
          <select
            aria-label="Heading Level"
            value={singleLevel}
            onChange={(e) =>
              setSingleLevel(
                e.target.value as "H1" | "H2" | "H3" | "H4" | "PLAIN"
              )
            }
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs font-mono font-semibold"
          >
            <option value="H1">H1</option>
            <option value="H2">H2</option>
            <option value="H3">H3</option>
            <option value="H4">H4</option>
            <option value="PLAIN">Plain Text</option>
          </select>
          <input
            type="text"
            value={singleText}
            onChange={(e) => setSingleText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addSingleHeading();
              }
            }}
            placeholder="Add an individual heading (e.g., How to Remove VAT?)"
            className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
          />
          <button
            type="button"
            onClick={addSingleHeading}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 px-3.5 py-2 text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Heading
          </button>
        </div>
      </div>

      {/* Competitor Outline Editors */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Competitor Heading Sources ({competitors.length})
          </h2>
          <button
            type="button"
            onClick={addCompetitorBlock}
            className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 px-3 py-1.5 text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Competitor
          </button>
        </div>

        <div className="grid lg:grid-cols-2 gap-4">
          {competitors.map((comp, idx) => (
            <div
              key={idx}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[var(--bg-surface)] p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={comp.name}
                  onChange={(e) =>
                    setCompetitors((prev) =>
                      prev.map((c, i) =>
                        i === idx ? { ...c, name: e.target.value } : c
                      )
                    )
                  }
                  placeholder={`Competitor ${idx + 1}`}
                  className="flex-1 min-w-[140px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold"
                />
                <input
                  type="url"
                  value={comp.url}
                  onChange={(e) =>
                    setCompetitors((prev) =>
                      prev.map((c, i) =>
                        i === idx ? { ...c, url: e.target.value } : c
                      )
                    )
                  }
                  placeholder="Optional Competitor URL (not required)"
                  className="flex-1 min-w-[180px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={() =>
                    setCompetitors((prev) =>
                      prev.map((c, i) =>
                        i === idx ? { ...c, rawInput: "" } : c
                      )
                    )
                  }
                  className="text-xs text-slate-500 hover:text-slate-700 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  Clear Input
                </button>
                <button
                  type="button"
                  onClick={() => removeCompetitorBlock(idx)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 cursor-pointer"
                  aria-label={`Remove ${comp.name}`}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <textarea
                rows={8}
                value={comp.rawInput}
                onChange={(e) =>
                  setCompetitors((prev) =>
                    prev.map((c, i) =>
                      i === idx ? { ...c, rawInput: e.target.value } : c
                    )
                  )
                }
                placeholder={`Paste headings in any format:\nH2: How to Calculate VAT Correctly?\nH3: Adding VAT / Inclusive\nH3: Removing VAT / Exclusive VAT\n## Markdown headings\n1. Numbered outlines\nPlain-text lines`}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 text-xs font-mono leading-relaxed focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
              />
            </div>
          ))}
        </div>
      </div>

      {/* Preserved Original Headings vs AI Keep/Remove/Merge/Rewrite Decisions */}
      {workspace.headingDecisions.length > 0 ? (
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold">
                Keep / Remove / Merge / Rewrite Decision Engine (
                {workspace.headingDecisions.length} headings)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Original competitor headings remain permanently preserved. Override
                or approve any AI recommendation below.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {["ALL", "KEEP", "MERGE", "REWRITE", "REMOVE"].map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setDecisionFilter(f)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                    decisionFilter === f
                      ? "bg-indigo-600 text-white border-indigo-600"
                      : "border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                  }`}
                >
                  {f}
                </button>
              ))}
              <button
                type="button"
                onClick={copyRecommendationsSummary}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Clipboard className="w-3.5 h-3.5" />
                Copy AI Recommendations
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {filteredDecisions.map((dec) => {
              const isEditing = editingDecisionId === dec.id;
              return (
                <div
                  key={dec.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[var(--bg-surface)] p-4 space-y-3"
                >
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <LevelBadge level={dec.originalLevel} />
                        <span className="font-semibold text-sm break-words">
                          {dec.originalText}
                        </span>
                        <span className="text-[11px] px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                          {dec.competitorName}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <ActionBadge action={dec.effectiveAction} />
                        {dec.userOverrideAction && (
                          <span className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400">
                            (Overridden from {dec.aiAction})
                          </span>
                        )}
                        <span className="px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-medium">
                          {dec.detectedIntent}
                        </span>
                        <span className="text-slate-500">
                          Group: <strong>{dec.intentGroupName}</strong>
                        </span>
                        <span className="text-slate-500">
                          Similarity: {dec.semanticSimilarity}%
                        </span>
                        <span className="text-slate-500">
                          Recommended: <LevelBadge level={dec.recommendedLevel} />
                        </span>
                        <AiConfidencePill confidence={dec.confidence} />
                      </div>
                    </div>

                    {/* User Override Action Controls */}
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          updateDecision(dec, { status: "approved" })
                        }
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium border cursor-pointer ${
                          dec.userOverrideStatus === "approved"
                            ? "bg-emerald-600 text-white border-emerald-600"
                            : "border-slate-200 dark:border-slate-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateDecision(dec, { status: "rejected" })
                        }
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium border cursor-pointer ${
                          dec.userOverrideStatus === "rejected"
                            ? "bg-rose-600 text-white border-rose-600"
                            : "border-slate-200 dark:border-slate-700 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                        }`}
                      >
                        <X className="w-3.5 h-3.5" />
                        Reject
                      </button>
                      <select
                        aria-label="Change Decision"
                        value={dec.effectiveAction}
                        onChange={(e) =>
                          updateDecision(dec, {
                            action: e.target.value as HeadingAction,
                            status: "custom",
                          })
                        }
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs font-semibold"
                      >
                        <option value="KEEP">KEEP</option>
                        <option value="MERGE">MERGE</option>
                        <option value="REWRITE">REWRITE</option>
                        <option value="REMOVE">REMOVE</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingDecisionId(isEditing ? null : dec.id);
                          setCustomHeadingDraft(
                            dec.userOverrideHeading ||
                              dec.suggestedHeading ||
                              dec.originalText
                          );
                        }}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        Edit Text
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateDecision(dec, { restoreOriginal: true })
                        }
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-indigo-600 cursor-pointer"
                        title="Restore Original AI Decision"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateDecision(dec, { addToOutline: true })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 text-xs font-semibold hover:bg-indigo-100 cursor-pointer"
                      >
                        <ListPlus className="w-3.5 h-3.5" />
                        Add to Outline
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(
                            dec.userOverrideHeading ||
                              dec.suggestedHeading ||
                              dec.originalText
                          );
                          onShowToast("Heading copied.");
                        }}
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-800 cursor-pointer"
                        title="Copy Heading"
                      >
                        <Clipboard className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {isEditing && (
                    <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <input
                        type="text"
                        value={customHeadingDraft}
                        onChange={(e) => setCustomHeadingDraft(e.target.value)}
                        className="flex-1 rounded-lg border border-indigo-300 dark:border-indigo-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          updateDecision(dec, {
                            customHeading: customHeadingDraft.trim(),
                            status: "custom",
                          })
                        }
                        className="rounded-lg bg-indigo-600 text-white text-xs font-semibold px-3 py-1.5 cursor-pointer"
                      >
                        Save Custom Heading
                      </button>
                    </div>
                  )}

                  <div className="grid md:grid-cols-2 gap-3 text-xs bg-slate-50 dark:bg-slate-900/60 rounded-xl p-3">
                    <div>
                      <span className="font-semibold text-slate-700 dark:text-slate-300">
                        AI Reasoning:
                      </span>{" "}
                      <span className="text-slate-600 dark:text-slate-400">
                        {dec.reasoning}
                      </span>
                      {dec.parentTopic && (
                        <div className="mt-1 text-slate-500">
                          Parent Topic: <strong>{dec.parentTopic}</strong> (
                          {dec.relationshipType.replace(/_/g, " ")})
                        </div>
                      )}
                    </div>
                    <div className="space-y-1">
                      {(dec.userOverrideHeading || dec.suggestedHeading) && (
                        <div>
                          <span className="font-semibold text-slate-700 dark:text-slate-300">
                            Suggested Final Heading:
                          </span>{" "}
                          <span className="text-indigo-700 dark:text-indigo-300 font-medium">
                            {dec.userOverrideHeading || dec.suggestedHeading}
                          </span>
                        </div>
                      )}
                      {dec.uniqueInfoToRetain.length > 0 && (
                        <div>
                          <span className="font-semibold text-slate-700 dark:text-slate-300">
                            Unique Info to Retain:
                          </span>{" "}
                          <span className="text-slate-600 dark:text-slate-400">
                            {dec.uniqueInfoToRetain.join(" · ")}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ) : (
        workspace.headings.length > 0 && (
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[var(--bg-surface)] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold">
                Preserved Submitted Headings ({workspace.headings.length})
              </h2>
              <span className="text-xs text-slate-500">
                Ready for AI semantic intent analysis
              </span>
            </div>
            <div className="grid sm:grid-cols-2 gap-2">
              {workspace.headings.map((h) => (
                <div
                  key={h.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 dark:border-slate-800 px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <LevelBadge level={h.originalLevel} />
                    <span className="truncate font-medium">{h.originalText}</span>
                  </div>
                  <span className="text-[11px] text-slate-400 shrink-0">
                    {h.competitorName}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )
      )}
    </div>
  );
}
