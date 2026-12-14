"use client";

import React from "react";
import { AlertTriangle, Cpu, Info, ShieldAlert } from "lucide-react";
import type { HeadingAction } from "@/types/seo";

export function LevelBadge({ level }: { level: string }) {
  const styles: Record<string, string> = {
    H1: "bg-indigo-100 text-indigo-800 border-indigo-200 dark:bg-indigo-950/70 dark:text-indigo-300 dark:border-indigo-800",
    H2: "bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-950/70 dark:text-blue-300 dark:border-blue-800",
    H3: "bg-teal-100 text-teal-800 border-teal-200 dark:bg-teal-950/70 dark:text-teal-300 dark:border-teal-800",
    H4: "bg-purple-100 text-purple-800 border-purple-200 dark:bg-purple-950/70 dark:text-purple-300 dark:border-purple-800",
    UNKNOWN:
      "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-mono font-semibold border ${
        styles[level] || styles.UNKNOWN
      }`}
    >
      {level === "UNKNOWN" ? "PLAIN" : level}
    </span>
  );
}

export function ActionBadge({ action }: { action: HeadingAction | string }) {
  const styles: Record<string, string> = {
    KEEP: "bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800",
    MERGE:
      "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-800",
    REWRITE:
      "bg-sky-100 text-sky-800 border-sky-200 dark:bg-sky-950/70 dark:text-sky-300 dark:border-sky-800",
    REMOVE:
      "bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-950/70 dark:text-rose-300 dark:border-rose-800",
  };
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
        styles[action] ||
        "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300"
      }`}
    >
      {action}
    </span>
  );
}

export function AiConfidencePill({ confidence }: { confidence: number }) {
  return (
    <span
      title="AI analytical confidence derived from submitted headings — NOT measured Google search volume or ranking data."
      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
    >
      <Info className="w-3 h-3 text-indigo-500" />
      <span>AI Confidence: {confidence}%</span>
    </span>
  );
}

export function AiNotConfiguredBanner({
  onOpenSettings,
  message,
}: {
  onOpenSettings: () => void;
  message?: string | null;
}) {
  return (
    <div className="rounded-xl border border-amber-300 dark:border-amber-800/80 bg-amber-50/90 dark:bg-amber-950/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div className="flex items-start gap-3">
        <div className="p-2 rounded-lg bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300 shrink-0">
          <Cpu className="w-5 h-5" />
        </div>
        <div>
          <h3 className="text-sm font-semibold text-amber-950 dark:text-amber-200">
            AI Provider Configuration Required
          </h3>
          <p className="text-xs text-amber-800 dark:text-amber-300/90 mt-1 max-w-2xl leading-relaxed">
            {message ||
              "HM.com never fabricates AI analysis or dummy scores. Configure an OpenAI, Google Gemini, Anthropic, or OpenAI-compatible provider key in Settings (or server .env.local) to run semantic intent analysis."}
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={onOpenSettings}
        className="shrink-0 inline-flex items-center justify-center rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold px-4 py-2.5 transition cursor-pointer"
      >
        Configure AI Provider
      </button>
    </div>
  );
}

export function ComplianceNoticeBar() {
  return (
    <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-400">
      <ShieldAlert className="w-4 h-4 text-indigo-500 shrink-0 mt-0.5" />
      <span>
        Analytical Transparency: HM.com evaluates user-supplied competitor headings
        to organize search intent and content hierarchy. AI confidence scores
        and content gap suggestions are analytical estimates — not official
        Google requirements, search volumes, or ranking guarantees.
      </span>
    </div>
  );
}

export function NoProjectSelectedCard({
  onNewProject,
  onOpenProjects,
}: {
  onNewProject: () => void;
  onOpenProjects: () => void;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-8 text-center max-w-xl mx-auto my-8">
      <AlertTriangle className="w-8 h-8 text-indigo-500 mx-auto mb-3" />
      <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
        No Active SEO Project Selected
      </h3>
      <p className="text-sm text-slate-500 dark:text-slate-400 mt-1.5 mb-5">
        Create a new SEO heading project or select an existing project from your
        workspace to use this tool.
      </p>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={onNewProject}
          className="rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold px-4 py-2 transition cursor-pointer"
        >
          Create New Project
        </button>
        <button
          type="button"
          onClick={onOpenProjects}
          className="rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium px-4 py-2 transition cursor-pointer"
        >
          Browse My Projects
        </button>
      </div>
    </div>
  );
}
