"use client";

import React, { useState } from "react";
import { AlertTriangle, CheckCircle2, Plus, Sparkles } from "lucide-react";
import type { MissingTopicItem } from "@/types/seo";
import type { NavSection, ProjectWorkspaceDTO } from "@/types/workspace";
import { ComplianceNoticeBar, LevelBadge } from "@/components/ui/badges";

interface ContentGapsViewProps {
  workspace: ProjectWorkspaceDTO;
  onWorkspaceUpdated: (ws: ProjectWorkspaceDTO) => void;
  onNavigate: (section: NavSection) => void;
  onShowToast: (msg: string) => void;
}

const BASIS_BADGE: Record<
  MissingTopicItem["evidenceBasis"],
  { label: string; style: string }
> = {
  confirmed_gap_in_supplied_material: {
    label: "Confirmed Gap in Supplied Material",
    style:
      "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
  },
  ai_inferred_opportunity: {
    label: "AI-Inferred Opportunity",
    style: "bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300",
  },
  requires_further_serp_research: {
    label: "Requires Further SERP Research",
    style: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  },
};

export function ContentGapsView({
  workspace,
  onWorkspaceUpdated,
  onNavigate,
  onShowToast,
}: ContentGapsViewProps) {
  const [addingId, setAddingId] = useState<string | null>(null);

  async function addGapToOutline(gap: MissingTopicItem) {
    setAddingId(gap.id);
    try {
      const nextNodes = [
        ...workspace.outlineNodes,
        {
          level: gap.proposedLevel,
          text: gap.suggestedHeading,
          orderIndex: workspace.outlineNodes.length,
          sourceHeadingId: null,
          intentLabel: gap.searchIntent,
          notes: `Gap Addition (${gap.priority}): ${gap.reasonUseful}`,
          isAiGenerated: false,
          isCollapsed: false,
        },
      ];
      const res = await fetch(
        `/api/v1/projects/${workspace.project.id}/outline`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            nodes: nextNodes,
            saveType: "manual",
            versionLabel: `Added gap: ${gap.suggestedHeading.slice(0, 40)}`,
          }),
        }
      );
      const data = await res.json();
      if (data.ok) {
        onWorkspaceUpdated(data.data);
        onShowToast(`Added "${gap.suggestedHeading}" to Final Outline.`);
      }
    } finally {
      setAddingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">
            Missing Topics, Content Gaps & Overlap Analyzer
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Evaluates coverage for &ldquo;{workspace.project.primaryKeyword}&rdquo; in{" "}
            {workspace.project.targetCountry} ({workspace.project.targetLanguage}).
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate("outline-builder")}
          className="rounded-lg bg-indigo-600 text-white text-xs font-semibold px-4 py-2 cursor-pointer"
        >
          Open Outline Builder
        </button>
      </div>

      <ComplianceNoticeBar />

      {/* Missing Topics */}
      <section className="space-y-3">
        <h2 className="text-base font-bold flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-indigo-500" />
          Suggested Missing Topics ({workspace.missingTopics.length})
        </h2>

        {workspace.missingTopics.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-xs text-slate-500">
            {workspace.latestRun
              ? "No unjustified missing topics were flagged for the submitted headings."
              : "Run AI analysis on your competitor headings to surface justified content gaps."}
          </div>
        ) : (
          <div className="grid md:grid-cols-2 gap-4">
            {workspace.missingTopics.map((gap) => {
              const basis = BASIS_BADGE[gap.evidenceBasis];
              const alreadyInOutline = workspace.outlineNodes.some(
                (n) =>
                  n.text.toLowerCase() === gap.suggestedHeading.toLowerCase()
              );
              return (
                <div
                  key={gap.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[var(--bg-surface)] p-5 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <LevelBadge level={gap.proposedLevel} />
                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                          gap.priority === "essential"
                            ? "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300"
                            : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                        }`}
                      >
                        {gap.priority.toUpperCase()}
                      </span>
                      <span
                        className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${basis.style}`}
                      >
                        {basis.label}
                      </span>
                    </div>

                    <h3 className="text-sm font-bold">{gap.suggestedHeading}</h3>
                    <div className="text-xs text-indigo-600 dark:text-indigo-400 font-medium">
                      Intent: {gap.searchIntent} · Category:{" "}
                      {gap.category.replace(/_/g, " ")}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {gap.reasonUseful}
                    </p>
                    {gap.relatedExistingHeading && (
                      <p className="text-[11px] text-slate-500">
                        Related Heading:{" "}
                        <strong>{gap.relatedExistingHeading}</strong>
                      </p>
                    )}
                  </div>

                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex justify-end">
                    {alreadyInOutline ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Included in Final Outline
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={addingId === gap.id}
                        onClick={() => addGapToOutline(gap)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 text-xs font-semibold px-3 py-1.5 hover:bg-indigo-100 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        {addingId === gap.id ? "Adding..." : "Add to Outline"}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Overlap & Repetition Analyzer */}
      <section className="space-y-3">
        <h2 className="text-base font-bold flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-500" />
          Outline Overlap & Content Repetition Analyzer (
          {workspace.overlapWarnings.length})
        </h2>

        {workspace.overlapWarnings.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[var(--bg-surface)] p-6 text-xs text-slate-500">
            {workspace.latestRun
              ? "No problematic content repetition warnings detected across the proposed outline."
              : "Overlap diagnostics appear after running AI analysis."}
          </div>
        ) : (
          <div className="space-y-3">
            {workspace.overlapWarnings.map((warn) => (
              <div
                key={warn.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[var(--bg-surface)] p-4 space-y-2 text-xs"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`px-2 py-0.5 rounded-full font-semibold uppercase text-[10px] ${
                      warn.severity === "high"
                        ? "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300"
                        : warn.severity === "medium"
                          ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                          : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                    }`}
                  >
                    {warn.severity} severity
                  </span>
                  <span className="font-semibold">
                    {warn.overlapType.replace(/_/g, " ")}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                      warn.shouldKeepSeparate
                        ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                        : "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300"
                    }`}
                  >
                    {warn.shouldKeepSeparate
                      ? "Keep Separate (Distinct Method/Need)"
                      : "Consolidate Repetition"}
                  </span>
                </div>
                <div className="font-semibold text-sm">
                  &ldquo;{warn.headingA}&rdquo; ↔ &ldquo;{warn.headingB}&rdquo;
                </div>
                <p className="text-slate-600 dark:text-slate-400">
                  {warn.explanation}
                </p>
                <p className="text-indigo-700 dark:text-indigo-300 font-medium">
                  Resolution: {warn.recommendedResolution}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
