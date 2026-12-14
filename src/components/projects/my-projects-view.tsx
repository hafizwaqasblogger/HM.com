"use client";

import React, { useMemo, useState } from "react";
import {
  FilePlus2,
  FolderOpen,
  Search,
  Trash2,
} from "lucide-react";
import type { NavSection, ProjectSummaryDTO } from "@/types/workspace";

interface MyProjectsViewProps {
  projects: ProjectSummaryDTO[];
  activeProjectId: string | null;
  onOpenProject: (projectId: string, nextSection?: NavSection) => void;
  onDeleteProject: (projectId: string) => Promise<void>;
  onNewProject: () => void;
}

export function MyProjectsView({
  projects,
  activeProjectId,
  onOpenProject,
  onDeleteProject,
  onNewProject,
}: MyProjectsViewProps) {
  const [query, setQuery] = useState("");
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.primaryKeyword.toLowerCase().includes(q) ||
        p.targetCountry.toLowerCase().includes(q)
    );
  }, [projects, query]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">My SEO Projects</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            All projects are private to your account and stored with preserved
            competitor inputs and outline history.
          </p>
        </div>
        <button
          type="button"
          onClick={onNewProject}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold px-4 py-2.5 transition cursor-pointer"
        >
          <FilePlus2 className="w-4 h-4" />
          New Project
        </button>
      </div>

      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search projects by name, keyword, or country..."
          className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-[var(--bg-surface)] pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center text-sm text-slate-500">
          {projects.length === 0
            ? "You haven't created any SEO projects yet."
            : "No projects match your search filter."}
        </div>
      ) : (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((proj) => {
            const isActive = proj.id === activeProjectId;
            return (
              <div
                key={proj.id}
                className={`rounded-2xl border bg-[var(--bg-surface)] p-5 flex flex-col justify-between gap-4 transition ${
                  isActive
                    ? "border-indigo-500 ring-2 ring-indigo-500/20"
                    : "border-slate-200 dark:border-slate-800"
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="font-bold text-sm leading-snug">
                      {proj.name}
                    </h2>
                    <span className="shrink-0 text-[11px] font-medium px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                      {proj.status}
                    </span>
                  </div>
                  <p className="text-xs text-indigo-600 dark:text-indigo-400 font-semibold mt-1">
                    {proj.primaryKeyword}
                  </p>
                  {proj.supportingKeywords.length > 0 && (
                    <p className="text-[11px] text-slate-500 mt-1 line-clamp-2">
                      Supporting: {proj.supportingKeywords.join(", ")}
                    </p>
                  )}
                  <div className="mt-3 flex flex-wrap gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                    <span>{proj.targetCountry}</span>
                    <span>·</span>
                    <span>{proj.targetLanguage}</span>
                    <span>·</span>
                    <span>{proj.analysisMode} mode</span>
                  </div>
                  <div className="mt-2 flex gap-4 text-xs font-medium text-slate-700 dark:text-slate-300">
                    <span>{proj.headingCount} headings</span>
                    <span>{proj.outlineNodeCount} outline nodes</span>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenProject(proj.id, "heading-analyzer")}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold px-3 py-1.5 transition cursor-pointer"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                      Analyzer
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenProject(proj.id, "outline-builder")}
                      className="rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium px-3 py-1.5 transition cursor-pointer"
                    >
                      Outline
                    </button>
                  </div>
                  <button
                    type="button"
                    disabled={deletingId === proj.id}
                    onClick={async () => {
                      if (
                        !window.confirm(
                          `Delete project "${proj.name}"? This cannot be undone.`
                        )
                      ) {
                        return;
                      }
                      setDeletingId(proj.id);
                      try {
                        await onDeleteProject(proj.id);
                      } finally {
                        setDeletingId(null);
                      }
                    }}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition cursor-pointer"
                    title="Delete project"
                    aria-label={`Delete ${proj.name}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
