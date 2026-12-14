"use client";

import React, { useEffect, useMemo, useState } from "react";
import { CheckCircle2, CopyCheck, GitMerge } from "lucide-react";
import type { NavSection, ProjectWorkspaceDTO } from "@/types/workspace";

interface DuplicateDetectorViewProps {
  workspace: ProjectWorkspaceDTO;
  initialFilter?: string;
  onWorkspaceUpdated: (ws: ProjectWorkspaceDTO) => void;
  onNavigate: (section: NavSection) => void;
}

const DUP_TYPE_LABELS: Record<string, string> = {
  exact: "Exact Duplicate",
  near: "Near Duplicate",
  semantic: "Semantic Duplicate",
  partial_overlap: "Partial Overlap",
};

export function DuplicateDetectorView({
  workspace,
  initialFilter,
  onWorkspaceUpdated,
  onNavigate,
}: DuplicateDetectorViewProps) {
  const [filter, setFilter] = useState(initialFilter || "ALL");

  useEffect(() => {
    if (initialFilter) setFilter(initialFilter);
  }, [initialFilter]);

  const filtered = useMemo(() => {
    if (filter === "ALL") return workspace.duplicatePairs;
    if (filter === "semantic") {
      return workspace.duplicatePairs.filter(
        (p) => p.duplicateType === "semantic" || p.duplicateType === "near"
      );
    }
    return workspace.duplicatePairs.filter((p) => p.duplicateType === filter);
  }, [workspace.duplicatePairs, filter]);

  async function toggleDuplicateField(
    pairId: string,
    payload: { resolvedByUser?: boolean; shouldMerge?: boolean }
  ) {
    const res = await fetch(
      `/api/v1/projects/${workspace.project.id}/duplicates/${pairId}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }
    );
    const data = await res.json();
    if (data.ok) onWorkspaceUpdated(data.data);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">
            Duplicate & Overlap Heading Detection
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Distinguishes wording similarity from true intent duplication.
            Headings are never auto-deleted.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {[
            { id: "ALL", label: "All" },
            { id: "exact", label: "Exact" },
            { id: "near", label: "Near" },
            { id: "semantic", label: "Semantic" },
            { id: "partial_overlap", label: "Partial Overlap" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                filter === tab.id
                  ? "bg-indigo-600 text-white border-indigo-600"
                  : "border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {workspace.duplicatePairs.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center">
          <CopyCheck className="w-8 h-8 text-indigo-500 mx-auto mb-3" />
          <h3 className="text-sm font-semibold">
            {workspace.latestRun
              ? "No Duplicate or Overlapping Headings Flagged"
              : "Run Analysis to Detect Duplicates"}
          </h3>
          <p className="text-xs text-slate-500 mt-1 mb-4">
            {workspace.latestRun
              ? "Submitted headings appear distinct in wording and intent."
              : "Submit competitor headings and run AI semantic analysis first."}
          </p>
          <button
            type="button"
            onClick={() => onNavigate("heading-analyzer")}
            className="rounded-lg bg-indigo-600 text-white text-xs font-semibold px-4 py-2 cursor-pointer"
          >
            Open Heading Analyzer
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[var(--bg-surface)] p-8 text-center text-xs text-slate-500">
          No duplicate pairs match the selected filter ({filter}).
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((pair) => (
            <div
              key={pair.id}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[var(--bg-surface)] p-5 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                    {DUP_TYPE_LABELS[pair.duplicateType] || pair.duplicateType}
                  </span>
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Similarity Assessment: {pair.similarityScore}%
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                      pair.shouldMerge
                        ? "bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300"
                        : "bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300"
                    }`}
                  >
                    {pair.shouldMerge ? "Recommend Merge" : "Keep Separate"}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      toggleDuplicateField(pair.id, {
                        shouldMerge: !pair.shouldMerge,
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <GitMerge className="w-3.5 h-3.5" />
                    {pair.shouldMerge ? "Mark Keep Separate" : "Mark Merge"}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      toggleDuplicateField(pair.id, {
                        resolvedByUser: !pair.resolvedByUser,
                      })
                    }
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium border cursor-pointer ${
                      pair.resolvedByUser
                        ? "bg-emerald-600 text-white border-emerald-600"
                        : "border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {pair.resolvedByUser ? "Reviewed" : "Mark Reviewed"}
                  </button>
                </div>
              </div>

              <div className="grid md:grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-3">
                  <div className="text-[11px] font-semibold uppercase text-slate-400">
                    Original Heading A ({pair.headingACompetitor})
                  </div>
                  <div className="font-semibold text-sm mt-1">
                    {pair.headingAText}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-3">
                  <div className="text-[11px] font-semibold uppercase text-slate-400">
                    Original Heading B ({pair.headingBCompetitor})
                  </div>
                  <div className="font-semibold text-sm mt-1">
                    {pair.headingBText}
                  </div>
                </div>
              </div>

              <div className="text-xs space-y-1">
                {pair.retainedHeadingText && (
                  <div>
                    <span className="font-semibold">Heading to Retain:</span>{" "}
                    <span className="text-indigo-600 dark:text-indigo-400 font-medium">
                      {pair.retainedHeadingText}
                    </span>
                  </div>
                )}
                {pair.uniqueInfoToPreserve.length > 0 && (
                  <div>
                    <span className="font-semibold">
                      Unique Information to Preserve:
                    </span>{" "}
                    <span className="text-slate-600 dark:text-slate-400">
                      {pair.uniqueInfoToPreserve.join(" · ")}
                    </span>
                  </div>
                )}
                <p className="text-slate-600 dark:text-slate-400">
                  <strong className="text-slate-800 dark:text-slate-200">
                    Explanation:
                  </strong>{" "}
                  {pair.explanation}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
