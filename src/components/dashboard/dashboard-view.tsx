"use client";

import React from "react";
import {
  Activity,
  ArrowRight,
  Bot,
  CopyCheck,
  Download,
  FilePlus2,
  FolderOpen,
  GitBranch,
  ListTree,
  SearchCheck,
  Sparkles,
} from "lucide-react";
import type {
  ActivityLogDTO,
  NavSection,
  ProjectSummaryDTO,
  ProjectWorkspaceDTO,
  PublicAiStatusDTO,
  UserProfileDTO,
} from "@/types/workspace";
import { AiNotConfiguredBanner, ComplianceNoticeBar } from "@/components/ui/badges";

interface DashboardViewProps {
  user: UserProfileDTO;
  aiStatus: PublicAiStatusDTO | null;
  projects: ProjectSummaryDTO[];
  totalAnalyzedHeadings: number;
  recentActivity: ActivityLogDTO[];
  activeWorkspace: ProjectWorkspaceDTO | null;
  onNavigate: (section: NavSection, decisionFilter?: string) => void;
  onSelectProject: (projectId: string) => void;
}

export function DashboardView({
  user,
  aiStatus,
  projects,
  totalAnalyzedHeadings,
  recentActivity,
  activeWorkspace,
  onNavigate,
  onSelectProject,
}: DashboardViewProps) {
  const stats = activeWorkspace?.stats;

  const projectMetrics = stats
    ? [
        {
          label: "Total Submitted Headings",
          value: stats.totalSubmittedHeadings,
          target: "heading-analyzer" as NavSection,
          filter: "ALL",
          accent: "text-slate-900 dark:text-white",
        },
        {
          label: "Unique Intent Groups",
          value: stats.uniqueIntentGroups,
          target: "intent-groups" as NavSection,
          accent: "text-indigo-600 dark:text-indigo-400",
        },
        {
          label: "Exact Duplicates",
          value: stats.exactDuplicates,
          target: "duplicate-detector" as NavSection,
          filter: "exact",
          accent: "text-rose-600 dark:text-rose-400",
        },
        {
          label: "Semantic Duplicates",
          value: stats.semanticDuplicates,
          target: "duplicate-detector" as NavSection,
          filter: "semantic",
          accent: "text-amber-600 dark:text-amber-400",
        },
        {
          label: "Overlapping Headings",
          value: stats.overlappingHeadings,
          target: "duplicate-detector" as NavSection,
          filter: "partial_overlap",
          accent: "text-orange-600 dark:text-orange-400",
        },
        {
          label: "Headings to Keep",
          value: stats.headingsToKeep,
          target: "heading-analyzer" as NavSection,
          filter: "KEEP",
          accent: "text-emerald-600 dark:text-emerald-400",
        },
        {
          label: "Headings to Remove",
          value: stats.headingsToRemove,
          target: "heading-analyzer" as NavSection,
          filter: "REMOVE",
          accent: "text-rose-600 dark:text-rose-400",
        },
        {
          label: "Headings to Merge",
          value: stats.headingsToMerge,
          target: "heading-analyzer" as NavSection,
          filter: "MERGE",
          accent: "text-amber-600 dark:text-amber-400",
        },
        {
          label: "Headings to Rewrite",
          value: stats.headingsToRewrite,
          target: "heading-analyzer" as NavSection,
          filter: "REWRITE",
          accent: "text-sky-600 dark:text-sky-400",
        },
        {
          label: "Potential Missing Topics",
          value: stats.potentialMissingTopics,
          target: "content-gaps" as NavSection,
          accent: "text-purple-600 dark:text-purple-400",
        },
        {
          label: "Final H2 Count",
          value: stats.finalH2Count,
          target: "outline-builder" as NavSection,
          accent: "text-blue-600 dark:text-blue-400",
        },
        {
          label: "Final H3 Count",
          value: stats.finalH3Count,
          target: "outline-builder" as NavSection,
          accent: "text-teal-600 dark:text-teal-400",
        },
        {
          label: "Final H4 Count",
          value: stats.finalH4Count,
          target: "outline-builder" as NavSection,
          accent: "text-violet-600 dark:text-violet-400",
        },
      ]
    : [];

  return (
    <div className="space-y-6">
      {/* Welcome Header */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[var(--bg-surface)] p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
            HM.com SEO Content Architecture Platform
          </p>
          <h1 className="text-2xl font-bold tracking-tight mt-1">
            Welcome back, {user.name}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Manage {projects.length} SEO project(s) · {totalAnalyzedHeadings}{" "}
            analyzed competitor heading(s) stored in PostgreSQL.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate("new-project")}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold px-4 py-2.5 transition shadow-xs cursor-pointer"
          >
            <FilePlus2 className="w-4 h-4" />
            Create New Project
          </button>
          {activeWorkspace && (
            <button
              type="button"
              onClick={() => onNavigate("heading-analyzer")}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium px-4 py-2.5 transition cursor-pointer"
            >
              Open Active Workspace
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {!aiStatus?.isConfigured && (
        <AiNotConfiguredBanner onOpenSettings={() => onNavigate("settings")} />
      )}

      {/* 13 Clickable Active Project Analytics Cards */}
      {activeWorkspace && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold">
                Final Analysis Dashboard — {activeWorkspace.project.name}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Live project figures for &ldquo;{activeWorkspace.project.primaryKeyword}&rdquo;. Click any metric to inspect details.
              </p>
            </div>
            <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
              Mode: {activeWorkspace.project.analysisMode}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
            {projectMetrics.map((m) => (
              <button
                key={m.label}
                type="button"
                onClick={() => onNavigate(m.target, m.filter)}
                className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-[var(--bg-surface)] p-4 hover:border-indigo-400 dark:hover:border-indigo-600 hover:shadow-sm transition group cursor-pointer"
              >
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition">
                  {m.label}
                </div>
                <div className={`text-2xl font-bold mt-1.5 ${m.accent}`}>
                  {m.value}
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Quick Access Tools */}
      <section className="space-y-3">
        <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Quick Access Tools
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {[
            { id: "heading-analyzer" as NavSection, label: "Heading Analyzer", icon: SearchCheck },
            { id: "intent-groups" as NavSection, label: "Intent Groups", icon: GitBranch },
            { id: "duplicate-detector" as NavSection, label: "Duplicates", icon: CopyCheck },
            { id: "content-gaps" as NavSection, label: "Content Gaps", icon: Sparkles },
            { id: "outline-builder" as NavSection, label: "Outline Builder", icon: ListTree },
            { id: "ai-assistant" as NavSection, label: "AI Assistant", icon: Bot },
          ].map((tool) => {
            const Icon = tool.icon;
            return (
              <button
                key={tool.id}
                type="button"
                onClick={() => onNavigate(tool.id)}
                className="flex items-center gap-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-[var(--bg-surface)] px-3.5 py-3 text-left text-xs font-semibold hover:border-indigo-400 transition cursor-pointer"
              >
                <Icon className="w-4 h-4 text-indigo-500 shrink-0" />
                <span className="truncate">{tool.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Recent Projects & Activity */}
      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-[var(--bg-surface)] p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold">Recent Projects</h2>
            <button
              type="button"
              onClick={() => onNavigate("my-projects")}
              className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
            >
              View All
            </button>
          </div>
          {projects.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-500">
              No SEO projects created yet. Click{" "}
              <button
                type="button"
                onClick={() => onNavigate("new-project")}
                className="text-indigo-600 font-semibold hover:underline cursor-pointer"
              >
                Create New Project
              </button>{" "}
              to begin.
            </div>
          ) : (
            <div className="space-y-2.5">
              {projects.slice(0, 6).map((proj) => (
                <div
                  key={proj.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm truncate">
                        {proj.name}
                      </span>
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                        {proj.status}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5 truncate">
                      Keyword: <strong>{proj.primaryKeyword}</strong> ·{" "}
                      {proj.targetCountry} ({proj.targetLanguage}) ·{" "}
                      {proj.headingCount} headings · {proj.outlineNodeCount}{" "}
                      outline items
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectProject(proj.id);
                        onNavigate("heading-analyzer");
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 text-xs font-semibold px-3 py-1.5 hover:bg-indigo-100 dark:hover:bg-indigo-900/70 transition cursor-pointer"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                      Open
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectProject(proj.id);
                        onNavigate("export-reports");
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs px-2.5 py-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      title="Export Reports"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[var(--bg-surface)] p-5">
          <div className="flex items-center gap-2 mb-4">
            <Activity className="w-4 h-4 text-indigo-500" />
            <h2 className="text-base font-bold">Recent Analysis Activity</h2>
          </div>
          {recentActivity.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">
              Your project activity timeline will appear here.
            </p>
          ) : (
            <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
              {recentActivity.map((log) => (
                <div
                  key={log.id}
                  className="border-l-2 border-indigo-500/60 pl-3 py-0.5"
                >
                  <p className="text-xs font-medium text-slate-800 dark:text-slate-200">
                    {log.summary}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    {new Date(log.createdAt).toLocaleString()}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <ComplianceNoticeBar />
    </div>
  );
}
