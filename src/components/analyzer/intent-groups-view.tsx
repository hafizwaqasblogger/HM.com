"use client";

import React from "react";
import { GitBranch, Layers } from "lucide-react";
import type { NavSection, ProjectWorkspaceDTO } from "@/types/workspace";
import { ActionBadge, AiConfidencePill, LevelBadge } from "@/components/ui/badges";

interface IntentGroupsViewProps {
  workspace: ProjectWorkspaceDTO;
  onNavigate: (section: NavSection) => void;
}

export function IntentGroupsView({
  workspace,
  onNavigate,
}: IntentGroupsViewProps) {
  const groups = workspace.intentGroups;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">
            Same Search Intent Groups
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Headings grouped strictly by underlying user goal. Distinct tasks
            (e.g., Adding vs. Removing) remain separate groups.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate("heading-analyzer")}
          className="rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
        >
          Back to Heading Analyzer
        </button>
      </div>

      {groups.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center">
          <GitBranch className="w-8 h-8 text-indigo-500 mx-auto mb-3" />
          <h3 className="text-sm font-semibold">No Intent Groups Yet</h3>
          <p className="text-xs text-slate-500 mt-1 mb-4">
            Submit competitor headings and run AI semantic analysis to cluster
            search intents.
          </p>
          <button
            type="button"
            onClick={() => onNavigate("heading-analyzer")}
            className="rounded-lg bg-indigo-600 text-white text-xs font-semibold px-4 py-2 cursor-pointer"
          >
            Go to Heading Analyzer
          </button>
        </div>
      ) : (
        <div className="grid lg:grid-cols-2 gap-4">
          {groups.map((grp, idx) => (
            <div
              key={grp.id}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[var(--bg-surface)] p-5 space-y-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono font-bold text-indigo-600 dark:text-indigo-400">
                      GROUP {idx + 1}
                    </span>
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                      {grp.intentCategory}
                    </span>
                    {grp.isUniqueGroup && (
                      <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300">
                        Unique Standalone Intent
                      </span>
                    )}
                  </div>
                  <h2 className="text-base font-bold mt-1">{grp.groupName}</h2>
                </div>
                <AiConfidencePill confidence={grp.confidence} />
              </div>

              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {grp.intentDescription}
              </p>

              <div className="rounded-xl bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-200/80 dark:border-indigo-800/70 p-3">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                  Primary Recommended Heading
                </div>
                <div className="flex items-center gap-2 mt-1">
                  <LevelBadge level={grp.recommendedLevel} />
                  <span className="text-sm font-bold text-slate-900 dark:text-white">
                    {grp.primaryRecommendedHeading}
                  </span>
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2 flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-slate-400" />
                  Original Headings in This Group ({grp.members.length})
                </div>
                <div className="space-y-1.5">
                  {grp.members.map((m) => (
                    <div
                      key={m.headingId}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 dark:border-slate-800 px-3 py-2 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <LevelBadge level={m.originalLevel} />
                        <span className="truncate font-medium">
                          {m.originalText}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[11px] text-slate-400">
                          {m.competitorName}
                        </span>
                        <ActionBadge action={m.effectiveAction} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {grp.mergeCandidates.length > 0 && (
                <div className="text-xs">
                  <span className="font-semibold text-amber-700 dark:text-amber-300">
                    Recommended for Merging:
                  </span>{" "}
                  <span className="text-slate-600 dark:text-slate-400">
                    {grp.mergeCandidates.join(" · ")}
                  </span>
                </div>
              )}

              <div className="text-xs bg-slate-50 dark:bg-slate-900/60 rounded-xl p-3 space-y-1.5">
                <div>
                  <span className="font-semibold">AI Reasoning:</span>{" "}
                  <span className="text-slate-600 dark:text-slate-400">
                    {grp.reasoning}
                  </span>
                </div>
                {grp.uniqueInfoToPreserve.length > 0 && (
                  <div>
                    <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                      Unique Info to Preserve:
                    </span>{" "}
                    <span className="text-slate-600 dark:text-slate-400">
                      {grp.uniqueInfoToPreserve.join(" · ")}
                    </span>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
