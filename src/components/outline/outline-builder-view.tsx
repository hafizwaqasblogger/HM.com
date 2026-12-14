"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Clipboard,
  Eye,
  GripVertical,
  History,
  Indent,
  ListTree,
  Outdent,
  Plus,
  RotateCcw,
  Save,
  Trash2,
} from "lucide-react";
import {
  reindexNodes,
  stepHeadingLevel,
  validateOutlineHierarchy,
} from "@/lib/seo/outline-validator";
import type { HeadingLevel, OutlineNodeSnapshot } from "@/types/seo";
import type { NavSection, ProjectWorkspaceDTO } from "@/types/workspace";
import { LevelBadge } from "@/components/ui/badges";

interface OutlineBuilderViewProps {
  workspace: ProjectWorkspaceDTO;
  onWorkspaceUpdated: (ws: ProjectWorkspaceDTO) => void;
  onNavigate: (section: NavSection) => void;
  onShowToast: (msg: string) => void;
}

const INDENT_CLASS: Record<HeadingLevel, string> = {
  H1: "ml-0",
  H2: "ml-0 sm:ml-2",
  H3: "ml-4 sm:ml-8",
  H4: "ml-8 sm:ml-14",
};

export function OutlineBuilderView({
  workspace,
  onWorkspaceUpdated,
  onNavigate,
  onShowToast,
}: OutlineBuilderViewProps) {
  const [nodes, setNodes] = useState<OutlineNodeSnapshot[]>(workspace.outlineNodes);
  const [previewMode, setPreviewMode] = useState(false);
  const [showVersions, setShowVersions] = useState(false);
  const [autosaveState, setAutosaveState] = useState<
    "idle" | "saving" | "saved" | "error"
  >("idle");
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [versionLabel, setVersionLabel] = useState("");
  const isInitialLoad = useRef(true);
  const dirtyRef = useRef(false);

  useEffect(() => {
    setNodes(workspace.outlineNodes);
    isInitialLoad.current = true;
    dirtyRef.current = false;
    setAutosaveState("idle");
  }, [workspace.project.id, workspace.outlineNodes]);

  // Debounced autosave whenever user edits outline locally
  useEffect(() => {
    if (isInitialLoad.current) {
      isInitialLoad.current = false;
      return;
    }
    if (!dirtyRef.current) return;

    const timer = setTimeout(async () => {
      await persistOutline(nodes, "autosave");
    }, 1400);

    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nodes]);

  const liveIssues = useMemo(
    () => validateOutlineHierarchy(nodes, workspace.project.primaryKeyword),
    [nodes, workspace.project.primaryKeyword]
  );

  // Determine which nodes are hidden because an ancestor H2/H3 is collapsed
  const visibleNodeIndices = useMemo(() => {
    const visible: number[] = [];
    let collapsedDepth: number | null = null;
    const depthMap: Record<HeadingLevel, number> = { H1: 1, H2: 2, H3: 3, H4: 4 };

    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      const depth = depthMap[n.level];
      if (collapsedDepth !== null) {
        if (depth > collapsedDepth) continue;
        collapsedDepth = null;
      }
      visible.push(i);
      if (n.isCollapsed && (n.level === "H2" || n.level === "H3")) {
        collapsedDepth = depth;
      }
    }
    return new Set(visible);
  }, [nodes]);

  function mutateNodes(updater: (prev: OutlineNodeSnapshot[]) => OutlineNodeSnapshot[]) {
    dirtyRef.current = true;
    setNodes((prev) => reindexNodes(updater(prev)));
  }

  async function persistOutline(
    targetNodes: OutlineNodeSnapshot[],
    saveType: "autosave" | "manual",
    label?: string
  ) {
    setAutosaveState("saving");
    try {
      const res = await fetch(
        `/api/v1/projects/${workspace.project.id}/outline`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            nodes: targetNodes.map((n, idx) => ({
              level: n.level,
              text: n.text.trim() || "Untitled Heading",
              orderIndex: idx,
              sourceHeadingId: n.sourceHeadingId,
              intentLabel: n.intentLabel,
              notes: n.notes,
              isAiGenerated: n.isAiGenerated,
              isCollapsed: n.isCollapsed,
            })),
            saveType,
            ...(label ? { versionLabel: label } : {}),
          }),
        }
      );
      const data = await res.json();
      if (!data.ok) {
        setAutosaveState("error");
        return;
      }
      dirtyRef.current = false;
      setAutosaveState("saved");
      if (saveType === "manual") {
        onWorkspaceUpdated(data.data);
        setVersionLabel("");
        onShowToast("Outline saved with version snapshot.");
      }
    } catch {
      setAutosaveState("error");
    }
  }

  async function handleRestore(mode: "ai_initial" | "version", versionId?: string) {
    const res = await fetch(
      `/api/v1/projects/${workspace.project.id}/outline/restore`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode, versionId }),
      }
    );
    const data = await res.json();
    if (data.ok) {
      onWorkspaceUpdated(data.data);
      onShowToast(
        mode === "ai_initial"
          ? "Restored AI-generated outline structure."
          : "Restored selected outline version."
      );
    } else {
      onShowToast(data.error?.message || "Restore failed.");
    }
  }

  function addHeadingNode(level: HeadingLevel) {
    const defaultText =
      level === "H1"
        ? `${workspace.project.primaryKeyword} – Complete Guide`
        : `New ${level} Section`;
    mutateNodes((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        level,
        text: defaultText,
        orderIndex: prev.length,
        sourceHeadingId: null,
        intentLabel: null,
        notes: null,
        isAiGenerated: false,
        isCollapsed: false,
      },
    ]);
  }

  function moveNode(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= nodes.length) return;
    mutateNodes((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
  }

  function handleDrop(targetIndex: number) {
    if (dragIndex === null || dragIndex === targetIndex) {
      setDragIndex(null);
      return;
    }
    mutateNodes((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(dragIndex, 1);
      copy.splice(targetIndex, 0, moved);
      return copy;
    });
    setDragIndex(null);
  }

  function copyFinalOutline() {
    const indentMap: Record<HeadingLevel, string> = {
      H1: "",
      H2: "",
      H3: "    ",
      H4: "        ",
    };
    const formatted = nodes
      .map((n) => `${indentMap[n.level]}${n.level}: ${n.text}`)
      .join("\n");
    navigator.clipboard.writeText(formatted);
    onShowToast("Final Article Structure copied to clipboard.");
  }

  function copyAllHeadingsFlat() {
    navigator.clipboard.writeText(nodes.map((n) => n.text).join("\n"));
    onShowToast("All outline headings copied.");
  }

  return (
    <div className="space-y-5">
      {/* Header Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold tracking-tight">
              FINAL ARTICLE STRUCTURE
            </h1>
            <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
              {autosaveState === "saving"
                ? "Autosaving..."
                : autosaveState === "saved"
                  ? "All changes saved"
                  : autosaveState === "error"
                    ? "Autosave failed"
                    : `${nodes.length} nodes`}
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Drag to reorder, indent/outdent levels, collapse sections, and
            validate H1–H4 hierarchy in real time.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setPreviewMode((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold cursor-pointer ${
              previewMode
                ? "bg-indigo-600 text-white border-indigo-600"
                : "border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            {previewMode ? "Editor Mode" : "Preview Hierarchy"}
          </button>
          <button
            type="button"
            onClick={copyFinalOutline}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Clipboard className="w-3.5 h-3.5" />
            Copy Final Outline
          </button>
          <button
            type="button"
            onClick={copyAllHeadingsFlat}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            Copy All Headings
          </button>
          <button
            type="button"
            onClick={() => setShowVersions((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <History className="w-3.5 h-3.5" />
            Versions ({workspace.outlineVersions.length})
          </button>
          <button
            type="button"
            onClick={() => persistOutline(nodes, "manual", versionLabel.trim() || undefined)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 text-xs font-semibold cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            Save Snapshot
          </button>
        </div>
      </div>

      {/* Add Heading Controls + Snapshot Naming */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[var(--bg-surface)] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-slate-500 mr-1">
            Add Heading:
          </span>
          {(["H1", "H2", "H3", "H4"] as HeadingLevel[]).map((lvl) => (
            <button
              key={lvl}
              type="button"
              onClick={() => addHeadingNode(lvl)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-xs font-mono font-semibold hover:border-indigo-500 cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              {lvl}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={versionLabel}
            onChange={(e) => setVersionLabel(e.target.value)}
            placeholder="Optional snapshot label..."
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
          />
          <button
            type="button"
            onClick={() => handleRestore("ai_initial")}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Restore AI Structure
          </button>
        </div>
      </div>

      {/* Live Hierarchy Validation Banner */}
      {liveIssues.length > 0 && (
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-4 space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-bold text-amber-900 dark:text-amber-200">
            <AlertTriangle className="w-4 h-4 text-amber-600" />
            Hierarchy Validation Warnings ({liveIssues.length})
          </div>
          {liveIssues.map((issue, idx) => (
            <p
              key={`${issue.nodeId}-${idx}`}
              className={`text-xs ${
                issue.severity === "error"
                  ? "text-rose-700 dark:text-rose-300 font-medium"
                  : "text-amber-800 dark:text-amber-300"
              }`}
            >
              • [{issue.level}] {issue.message}
            </p>
          ))}
        </div>
      )}

      {/* Version History Drawer */}
      {showVersions && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[var(--bg-surface)] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold">Outline Version History</h2>
            <button
              type="button"
              onClick={() => setShowVersions(false)}
              className="text-xs text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              Close
            </button>
          </div>
          {workspace.outlineVersions.length === 0 ? (
            <p className="text-xs text-slate-500">No saved snapshots yet.</p>
          ) : (
            <div className="space-y-2 max-h-56 overflow-y-auto">
              {workspace.outlineVersions.map((ver) => (
                <div
                  key={ver.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 dark:border-slate-800 px-3 py-2 text-xs"
                >
                  <div>
                    <span className="font-semibold">{ver.label}</span>
                    <span className="ml-2 text-[11px] text-slate-400">
                      ({ver.saveType} · {ver.snapshot.length} items ·{" "}
                      {new Date(ver.createdAt).toLocaleString()})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRestore("version", ver.id)}
                    className="rounded-lg bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 font-semibold px-2.5 py-1 hover:bg-indigo-100 cursor-pointer"
                  >
                    Restore
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Outline Document View / Interactive Editor */}
      {nodes.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center">
          <ListTree className="w-8 h-8 text-indigo-500 mx-auto mb-3" />
          <h3 className="text-sm font-semibold">Outline is Empty</h3>
          <p className="text-xs text-slate-500 mt-1 mb-4">
            Generate an outline from AI Semantic Analysis or manually add H1–H4
            headings above.
          </p>
          <button
            type="button"
            onClick={() => onNavigate("heading-analyzer")}
            className="rounded-lg bg-indigo-600 text-white text-xs font-semibold px-4 py-2 cursor-pointer"
          >
            Run AI Analysis
          </button>
        </div>
      ) : previewMode ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[var(--bg-surface)] p-6 sm:p-8 space-y-3">
          <div className="text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 mb-4">
            FINAL ARTICLE STRUCTURE — DOCUMENT PREVIEW
          </div>
          {nodes.map((node) => (
            <div key={node.id} className={`${INDENT_CLASS[node.level]} py-1`}>
              <div className="flex items-baseline gap-2.5">
                <LevelBadge level={node.level} />
                <span
                  className={
                    node.level === "H1"
                      ? "text-xl font-bold"
                      : node.level === "H2"
                        ? "text-base font-bold mt-2"
                        : node.level === "H3"
                          ? "text-sm font-semibold text-slate-800 dark:text-slate-200"
                          : "text-xs font-medium text-slate-600 dark:text-slate-300"
                  }
                >
                  {node.text}
                </span>
              </div>
              {node.notes && (
                <p className="ml-12 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {node.notes}
                </p>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-2">
          {nodes.map((node, index) => {
            if (!visibleNodeIndices.has(index)) return null;
            const nodeIssues = liveIssues.filter((i) => i.nodeId === node.id);
            const hasError = nodeIssues.some((i) => i.severity === "error");

            return (
              <div
                key={node.id}
                draggable
                onDragStart={() => setDragIndex(index)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => handleDrop(index)}
                className={`${INDENT_CLASS[node.level]} rounded-xl border bg-[var(--bg-surface)] p-3 transition ${
                  hasError
                    ? "border-rose-400 dark:border-rose-700"
                    : dragIndex === index
                      ? "border-indigo-500 opacity-70"
                      : "border-slate-200 dark:border-slate-800"
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                  <div className="flex items-center gap-1.5 flex-1 min-w-0">
                    <span
                      className="cursor-grab text-slate-400 hover:text-slate-600 p-1"
                      title="Drag to reorder"
                    >
                      <GripVertical className="w-4 h-4" />
                    </span>

                    {(node.level === "H2" || node.level === "H3") && (
                      <button
                        type="button"
                        onClick={() =>
                          mutateNodes((prev) =>
                            prev.map((n, i) =>
                              i === index
                                ? { ...n, isCollapsed: !n.isCollapsed }
                                : n
                            )
                          )
                        }
                        className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                        title={node.isCollapsed ? "Expand section" : "Collapse section"}
                      >
                        {node.isCollapsed ? (
                          <ChevronRight className="w-4 h-4" />
                        ) : (
                          <ChevronDown className="w-4 h-4" />
                        )}
                      </button>
                    )}

                    <select
                      aria-label={`Heading level for ${node.text}`}
                      value={node.level}
                      onChange={(e) =>
                        mutateNodes((prev) =>
                          prev.map((n, i) =>
                            i === index
                              ? { ...n, level: e.target.value as HeadingLevel }
                              : n
                          )
                        )
                      }
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2 py-1 text-xs font-mono font-bold"
                    >
                      <option value="H1">H1</option>
                      <option value="H2">H2</option>
                      <option value="H3">H3</option>
                      <option value="H4">H4</option>
                    </select>

                    <input
                      type="text"
                      value={node.text}
                      onChange={(e) =>
                        mutateNodes((prev) =>
                          prev.map((n, i) =>
                            i === index ? { ...n, text: e.target.value } : n
                          )
                        )
                      }
                      className={`flex-1 min-w-0 bg-transparent px-2 py-1 rounded-md border border-transparent hover:border-slate-200 dark:hover:border-slate-700 focus:border-indigo-500 focus:outline-none ${
                        node.level === "H1"
                          ? "text-base font-bold"
                          : node.level === "H2"
                            ? "text-sm font-bold"
                            : "text-sm font-medium"
                      }`}
                    />
                  </div>

                  {/* Row Actions */}
                  <div className="flex flex-wrap items-center gap-1 shrink-0 pl-6 sm:pl-0">
                    <button
                      type="button"
                      onClick={() => moveNode(index, -1)}
                      disabled={index === 0}
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-30 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      title="Move Up"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveNode(index, 1)}
                      disabled={index === nodes.length - 1}
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-30 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      title="Move Down"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        mutateNodes((prev) =>
                          prev.map((n, i) =>
                            i === index
                              ? {
                                  ...n,
                                  level: stepHeadingLevel(n.level, "outdent"),
                                }
                              : n
                          )
                        )
                      }
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      title="Outdent (promote level)"
                    >
                      <Outdent className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        mutateNodes((prev) =>
                          prev.map((n, i) =>
                            i === index
                              ? {
                                  ...n,
                                  level: stepHeadingLevel(n.level, "indent"),
                                }
                              : n
                          )
                        )
                      }
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      title="Indent (nest deeper)"
                    >
                      <Indent className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(`${node.level}: ${node.text}`);
                        onShowToast("Individual heading copied.");
                      }}
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      title="Copy Individual Heading"
                    >
                      <Clipboard className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        mutateNodes((prev) => prev.filter((_, i) => i !== index))
                      }
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-600 cursor-pointer"
                      title="Delete Heading"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Editorial Note / Intent Metadata */}
                <div className="mt-1.5 pl-8 flex flex-wrap items-center gap-2">
                  {node.intentLabel && (
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300">
                      {node.intentLabel}
                    </span>
                  )}
                  <input
                    type="text"
                    value={node.notes || ""}
                    onChange={(e) =>
                      mutateNodes((prev) =>
                        prev.map((n, i) =>
                          i === index ? { ...n, notes: e.target.value } : n
                        )
                      )
                    }
                    placeholder="Editorial notes / unique points to preserve..."
                    className="flex-1 min-w-[200px] text-[11px] text-slate-500 dark:text-slate-400 bg-transparent focus:outline-none focus:text-slate-800 dark:focus:text-slate-200"
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
