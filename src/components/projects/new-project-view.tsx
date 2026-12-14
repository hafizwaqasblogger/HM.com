"use client";

import React, { useState } from "react";
import { FilePlus2, Plus, Sparkles, Tag, X } from "lucide-react";
import {
  ANALYSIS_MODE_DETAILS,
  COUNTRIES,
  LANGUAGES,
} from "@/lib/constants/countries-languages";
import { SearchableSelect } from "@/components/ui/searchable-select";
import type { AnalysisMode } from "@/types/seo";

interface NewProjectViewProps {
  defaultLanguage: string;
  defaultAnalysisMode: AnalysisMode;
  onCreated: (
    projectId: string,
    prefillCompetitors?: Array<{ name: string; url: string; rawInput: string }>
  ) => void;
}

const VAT_VALIDATION_SAMPLE_HEADINGS = [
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

export function NewProjectView({
  defaultLanguage,
  defaultAnalysisMode,
  onCreated,
}: NewProjectViewProps) {
  const [name, setName] = useState("");
  const [primaryKeyword, setPrimaryKeyword] = useState("");
  const [supportingInput, setSupportingInput] = useState("");
  const [supportingKeywords, setSupportingKeywords] = useState<string[]>([]);
  const [targetCountry, setTargetCountry] = useState("United States");
  const [targetLanguage, setTargetLanguage] = useState(
    defaultLanguage || "English"
  );
  const [analysisMode, setAnalysisMode] = useState<AnalysisMode>(
    defaultAnalysisMode || "strict"
  );
  const [prefillSample, setPrefillSample] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function addSupportingKeyword(raw?: string) {
    const candidate = (raw ?? supportingInput).trim();
    if (!candidate) return;
    const parts = candidate
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const merged = Array.from(new Set([...supportingKeywords, ...parts])).slice(
      0,
      40
    );
    setSupportingKeywords(merged);
    if (!raw) setSupportingInput("");
  }

  function loadVatValidationSample() {
    setName("VAT Calculator UAE — Validation Project");
    setPrimaryKeyword("VAT Calculator");
    setSupportingKeywords([
      "how to calculate VAT",
      "add VAT formula",
      "remove VAT formula",
      "UAE VAT registration threshold",
    ]);
    setTargetCountry("United Arab Emirates");
    setTargetLanguage("English");
    setAnalysisMode("strict");
    setPrefillSample(true);
    setError(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!primaryKeyword.trim()) {
      setError("Primary/Main Keyword is required.");
      return;
    }

    const finalProjectName =
      name.trim() || `${primaryKeyword.trim()} (${targetCountry})`;

    setSubmitting(true);
    try {
      const res = await fetch("/api/v1/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: finalProjectName,
          primaryKeyword: primaryKeyword.trim(),
          supportingKeywords,
          targetCountry,
          targetLanguage,
          analysisMode,
        }),
      });
      const data = await res.json();
      if (!data.ok) {
        setError(data.error?.message || "Failed to create project.");
        return;
      }

      const projectId = data.data.project.id as string;
      if (prefillSample) {
        onCreated(projectId, [
          {
            name: "Competitor 1 (UAE VAT Validation Sample)",
            url: "",
            rawInput: VAT_VALIDATION_SAMPLE_HEADINGS,
          },
        ]);
      } else {
        onCreated(projectId);
      }
    } catch {
      setError("Network error while creating project.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">
            Create New SEO Project
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Steps 1–4: Define primary search intent context, target market, and
            analysis precision mode.
          </p>
        </div>
        <button
          type="button"
          onClick={loadVatValidationSample}
          className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-xs font-semibold px-3.5 py-2 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5" />
          Load VAT Calculator Validation Dataset
        </button>
      </div>

      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[var(--bg-surface)] p-6 space-y-6"
      >
        {error && (
          <div className="rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-xs text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="project-name"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5"
            >
              Project Name
            </label>
            <input
              id="project-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., UIF Status Check Guide (ZA)"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
            />
          </div>

          <div>
            <label
              htmlFor="primary-keyword"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5"
            >
              Primary / Main Keyword <span className="text-rose-500">*</span>
            </label>
            <input
              id="primary-keyword"
              type="text"
              required
              value={primaryKeyword}
              onChange={(e) => setPrimaryKeyword(e.target.value)}
              placeholder="e.g., uif status check online"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
            />
            <p className="text-[11px] text-slate-400 mt-1">
              Anchors every semantic intent evaluation, grouping, and outline decision.
            </p>
          </div>
        </div>

        {/* Supporting Keywords */}
        <div>
          <label
            htmlFor="supporting-kw"
            className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5"
          >
            Supporting Keywords (Optional)
          </label>
          <div className="flex gap-2">
            <input
              id="supporting-kw"
              type="text"
              value={supportingInput}
              onChange={(e) => setSupportingInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addSupportingKeyword();
                }
              }}
              placeholder="Add related keyword (press Enter or comma-separate)"
              className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
            />
            <button
              type="button"
              onClick={() => addSupportingKeyword()}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add
            </button>
          </div>
          <p className="text-[11px] text-slate-400 mt-1">
            Helps AI map topical breadth without overriding your primary keyword&apos;s core intent.
          </p>
          {supportingKeywords.length > 0 && (
            <div className="flex flex-wrap gap-2 mt-2.5">
              {supportingKeywords.map((kw) => (
                <span
                  key={kw}
                  className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 px-3 py-1 text-xs font-medium"
                >
                  <Tag className="w-3 h-3" />
                  <span>{kw}</span>
                  <button
                    type="button"
                    onClick={() =>
                      setSupportingKeywords((prev) => prev.filter((k) => k !== kw))
                    }
                    className="hover:text-rose-500 cursor-pointer"
                    aria-label={`Remove ${kw}`}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Country & Language */}
        <div className="grid sm:grid-cols-2 gap-4">
          <SearchableSelect
            id="target-country"
            label="Target Country"
            value={targetCountry}
            options={COUNTRIES}
            onChange={setTargetCountry}
            placeholder="Search country..."
          />
          <SearchableSelect
            id="target-language"
            label="Target Language"
            value={targetLanguage}
            options={LANGUAGES}
            onChange={setTargetLanguage}
            placeholder="Search language..."
          />
        </div>

        {/* Analysis Mode */}
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-2">
            Analysis Mode
          </label>
          <div className="grid md:grid-cols-3 gap-3">
            {(
              ["strict", "balanced", "comprehensive"] as AnalysisMode[]
            ).map((modeKey) => {
              const info = ANALYSIS_MODE_DETAILS[modeKey];
              const selected = analysisMode === modeKey;
              return (
                <button
                  key={modeKey}
                  type="button"
                  onClick={() => setAnalysisMode(modeKey)}
                  className={`text-left rounded-xl border p-4 transition cursor-pointer ${
                    selected
                      ? "border-indigo-600 bg-indigo-50/70 dark:bg-indigo-950/40 ring-2 ring-indigo-500/20"
                      : "border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold">{info.label}</span>
                    {modeKey === "strict" && (
                      <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-900 text-indigo-700 dark:text-indigo-300">
                        Default
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed">
                    {info.detailedDescription}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-2 font-medium">
                    {info.groupingBehavior}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="pt-2 flex items-center justify-end gap-3 border-t border-slate-200 dark:border-slate-800">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-semibold px-5 py-2.5 transition cursor-pointer"
          >
            <FilePlus2 className="w-4 h-4" />
            {submitting
              ? "Creating Project..."
              : "Create Project & Add Competitor Headings"}
          </button>
        </div>
      </form>
    </div>
  );
}
