"use client";

import React from "react";
import { Clipboard, Download, FileCode2, FileSpreadsheet, FileText } from "lucide-react";
import type { ProjectWorkspaceDTO } from "@/types/workspace";
import { ComplianceNoticeBar } from "@/components/ui/badges";

interface ExportReportsViewProps {
  workspace: ProjectWorkspaceDTO;
  onShowToast: (msg: string) => void;
}

const EXPORT_ITEMS = [
  {
    format: "txt",
    title: "Final Article Outline (TXT)",
    desc: "Clean indented plain-text hierarchy preserving H1, H2, H3, and H4 levels.",
    icon: FileText,
  },
  {
    format: "docx",
    title: "Final Article Outline (DOCX)",
    desc: "Microsoft Word document with native Heading 1–4 styles and editorial notes.",
    icon: FileText,
  },
  {
    format: "pdf",
    title: "Final Article Outline (PDF)",
    desc: "Formatted print-ready outline document preserving visual hierarchy.",
    icon: FileText,
  },
  {
    format: "headings_csv",
    title: "Heading Analysis Report (CSV)",
    desc: "Every submitted heading with intent, group, decision, overrides, and reasoning.",
    icon: FileSpreadsheet,
  },
  {
    format: "duplicates_csv",
    title: "Duplicate & Overlap Report (CSV)",
    desc: "Exact, near, semantic, and partial overlap pairs with retention guidance.",
    icon: FileSpreadsheet,
  },
  {
    format: "json",
    title: "Complete Project Backup (JSON)",
    desc: "Full portable project JSON separating original inputs from AI recommendations.",
    icon: FileCode2,
  },
  {
    format: "analysis_pdf",
    title: "Complete AI Analysis Report (PDF)",
    desc: "Executive report with dashboard metrics, intent groups, decisions, gaps, and outline.",
    icon: Download,
  },
] as const;

export function ExportReportsView({
  workspace,
  onShowToast,
}: ExportReportsViewProps) {
  function copyOutline() {
    const indentMap: Record<string, string> = {
      H1: "",
      H2: "",
      H3: "    ",
      H4: "        ",
    };
    const text = workspace.outlineNodes
      .map((n) => `${indentMap[n.level] || ""}${n.level}: ${n.text}`)
      .join("\n");
    navigator.clipboard.writeText(text);
    onShowToast("Final Outline copied to clipboard.");
  }

  function copyAllHeadings() {
    const text = workspace.headings
      .map((h) => `${h.originalLevel}: ${h.originalText} (${h.competitorName})`)
      .join("\n");
    navigator.clipboard.writeText(text);
    onShowToast("All submitted headings copied.");
  }

  function copyRecommendations() {
    const text = workspace.headingDecisions
      .map(
        (d) =>
          `[${d.effectiveAction}] ${d.originalText} -> ${
            d.userOverrideHeading || d.suggestedHeading || d.originalText
          } | ${d.reasoning}`
      )
      .join("\n");
    navigator.clipboard.writeText(text);
    onShowToast("AI recommendations copied.");
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight">
          Export & Reporting Center
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Export structured outlines and analytical reports for &ldquo;
          {workspace.project.name}&rdquo; while preserving heading hierarchy.
        </p>
      </div>

      {/* Quick Copy Bar */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[var(--bg-surface)] p-4 flex flex-wrap gap-2.5">
        <button
          type="button"
          onClick={copyOutline}
          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold px-3.5 py-2 cursor-pointer"
        >
          <Clipboard className="w-3.5 h-3.5" />
          Copy Final Outline
        </button>
        <button
          type="button"
          onClick={copyAllHeadings}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold px-3.5 py-2 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
        >
          <Clipboard className="w-3.5 h-3.5" />
          Copy All Headings
        </button>
        <button
          type="button"
          onClick={copyRecommendations}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold px-3.5 py-2 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
        >
          <Clipboard className="w-3.5 h-3.5" />
          Copy AI Recommendations
        </button>
      </div>

      {/* 7 Export Cards */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {EXPORT_ITEMS.map((item) => {
          const Icon = item.icon;
          const href = `/api/v1/projects/${workspace.project.id}/export?format=${item.format}`;
          return (
            <div
              key={item.format}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[var(--bg-surface)] p-5 flex flex-col justify-between gap-4"
            >
              <div>
                <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mb-3">
                  <Icon className="w-4 h-4" />
                </div>
                <h2 className="text-sm font-bold">{item.title}</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                  {item.desc}
                </p>
              </div>
              <a
                href={href}
                download
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 text-xs font-semibold px-3.5 py-2 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition"
              >
                <Download className="w-3.5 h-3.5" />
                Download {item.format.toUpperCase()}
              </a>
            </div>
          );
        })}
      </div>

      <ComplianceNoticeBar />
    </div>
  );
}
