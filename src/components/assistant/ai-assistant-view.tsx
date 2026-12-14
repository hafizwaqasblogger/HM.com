"use client";

import React, { useState } from "react";
import { Bot, Check, Send, Sparkles, Wand2 } from "lucide-react";
import type { AssistantActionType } from "@/lib/ai/assistant-engine";
import type {
  NavSection,
  ProjectWorkspaceDTO,
  PublicAiStatusDTO,
} from "@/types/workspace";
import { AiNotConfiguredBanner, LevelBadge } from "@/components/ui/badges";

interface AiAssistantViewProps {
  workspace: ProjectWorkspaceDTO;
  aiStatus: PublicAiStatusDTO | null;
  onWorkspaceUpdated: (ws: ProjectWorkspaceDTO) => void;
  onNavigate: (section: NavSection) => void;
  onShowToast: (msg: string) => void;
}

const QUICK_ACTIONS: Array<{
  actionType: AssistantActionType;
  label: string;
  defaultPrompt: string;
}> = [
  {
    actionType: "explain_decision",
    label: "Explain Decisions",
    defaultPrompt:
      "Explain why you grouped or recommended merging the main headings in this project.",
  },
  {
    actionType: "improve_heading",
    label: "Improve Weak Headings",
    defaultPrompt:
      "Identify any weak or overly broad headings in this project and suggest clearer SEO improvements.",
  },
  {
    actionType: "suggest_alternative",
    label: "Suggest Alternatives",
    defaultPrompt:
      "Suggest stronger, natural-sounding alternative headings for our top H2 sections.",
  },
  {
    actionType: "reorganize_outline",
    label: "Reorganize Outline",
    defaultPrompt:
      "Review and reorganize our current outline to eliminate repetition and ensure clean H1->H2->H3->H4 flow.",
  },
  {
    actionType: "compare_headings",
    label: "Compare Headings",
    defaultPrompt:
      "Compare the highest-overlap headings in this project and advise whether they should remain separate or merge.",
  },
  {
    actionType: "find_missing_intent",
    label: "Find Missing Intent",
    defaultPrompt:
      "What important searcher intent or missing subtopic should we consider adding for our primary keyword and target country?",
  },
  {
    actionType: "quality_review",
    label: "AI Quality Review",
    defaultPrompt:
      "Perform a full editorial and search-intent quality review of our proposed Final Article Structure.",
  },
];

const SAMPLE_QUESTIONS = [
  "Why did you group these headings?",
  "Can these two headings remain separate?",
  "Is this heading a parent topic or a subtopic?",
  "Can you reduce unnecessary sections?",
  "Can you make this outline more comprehensive?",
];

export function AiAssistantView({
  workspace,
  aiStatus,
  onWorkspaceUpdated,
  onNavigate,
  onShowToast,
}: AiAssistantViewProps) {
  const [prompt, setPrompt] = useState("");
  const [selectedAction, setSelectedAction] =
    useState<AssistantActionType>("chat");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aiMissingErr, setAiMissingErr] = useState<string | null>(null);

  async function sendAssistantPrompt(
    actionType: AssistantActionType,
    messageText: string
  ) {
    if (!messageText.trim()) return;
    setError(null);
    setAiMissingErr(null);
    setLoading(true);
    try {
      const res = await fetch(
        `/api/v1/projects/${workspace.project.id}/assistant`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            actionType,
            message: messageText.trim(),
          }),
        }
      );
      const data = await res.json();
      if (!data.ok) {
        if (data.error?.code === "AI_NOT_CONFIGURED") {
          setAiMissingErr(data.error.message);
        } else {
          setError(data.error?.message || "Assistant request failed.");
        }
        return;
      }

      const wsRes = await fetch(`/api/v1/projects/${workspace.project.id}`);
      const wsJson = await wsRes.json();
      if (wsJson.ok) {
        onWorkspaceUpdated(wsJson.data);
      }
      setPrompt("");
    } catch {
      setError("Network error communicating with AI assistant.");
    } finally {
      setLoading(false);
    }
  }

  async function applySuggestedOutline(
    suggested: Array<{
      level: "H1" | "H2" | "H3" | "H4";
      text: string;
      notes?: string | null;
    }>
  ) {
    const res = await fetch(
      `/api/v1/projects/${workspace.project.id}/outline`,
      {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nodes: suggested.map((n, idx) => ({
            level: n.level,
            text: n.text,
            orderIndex: idx,
            notes: n.notes ?? null,
            isAiGenerated: true,
          })),
          saveType: "manual",
          versionLabel: "AI Assistant Reorganized Outline",
        }),
      }
    );
    const data = await res.json();
    if (data.ok) {
      onWorkspaceUpdated(data.data);
      onShowToast("Applied AI Assistant's reorganized outline.");
    }
  }

  return (
    <div className="space-y-5 max-w-5xl mx-auto">
      <div>
        <h1 className="text-xl font-bold tracking-tight flex items-center gap-2">
          <Bot className="w-5 h-5 text-indigo-500" />
          Integrated SEO Research AI Assistant
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Context-aware assistant anchored to &ldquo;
          {workspace.project.primaryKeyword}&rdquo; ({workspace.headings.length}{" "}
          submitted headings, {workspace.intentGroups.length} intent groups,{" "}
          {workspace.outlineNodes.length} outline nodes).
        </p>
      </div>

      {(!aiStatus?.isConfigured || aiMissingErr) && (
        <AiNotConfiguredBanner
          message={aiMissingErr}
          onOpenSettings={() => onNavigate("settings")}
        />
      )}

      {/* Quick AI Tools */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[var(--bg-surface)] p-4 space-y-3">
        <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          One-Click AI Research Actions
        </div>
        <div className="flex flex-wrap gap-2">
          {QUICK_ACTIONS.map((qa) => (
            <button
              key={qa.actionType}
              type="button"
              disabled={loading}
              onClick={() => {
                setSelectedAction(qa.actionType);
                sendAssistantPrompt(qa.actionType, qa.defaultPrompt);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 px-3 py-1.5 text-xs font-semibold hover:bg-indigo-100 disabled:opacity-50 cursor-pointer"
            >
              <Wand2 className="w-3.5 h-3.5" />
              {qa.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-1.5 pt-1">
          {SAMPLE_QUESTIONS.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => setPrompt(q)}
              className="text-[11px] rounded-full border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              {q}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-xs text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* Conversation History */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[var(--bg-surface)] p-4 sm:p-5 space-y-4 min-h-[320px] max-h-[520px] overflow-y-auto">
        {workspace.assistantMessages.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-500">
            <Sparkles className="w-6 h-6 text-indigo-500 mx-auto mb-2" />
            Ask a question about this project&apos;s headings, search intents,
            duplicates, or outline structure.
          </div>
        ) : (
          workspace.assistantMessages.map((msg) => (
            <div
              key={msg.id}
              className={`rounded-xl p-4 text-xs sm:text-sm space-y-2 ${
                msg.role === "user"
                  ? "bg-indigo-600 text-white ml-8 sm:ml-16"
                  : "bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 mr-4 sm:mr-12"
              }`}
            >
              <div className="flex items-center justify-between text-[11px] opacity-75">
                <span className="font-semibold uppercase">
                  {msg.role === "user"
                    ? "You"
                    : `HM.com AI (${msg.actionType || "chat"})`}
                </span>
                <span>{new Date(msg.createdAt).toLocaleTimeString()}</span>
              </div>
              <div className="whitespace-pre-wrap leading-relaxed">
                {msg.content}
              </div>

              {msg.structuredPayload?.suggestedHeadings &&
                msg.structuredPayload.suggestedHeadings.length > 0 && (
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-700 space-y-1">
                    <div className="text-[11px] font-semibold uppercase text-indigo-600 dark:text-indigo-400">
                      Suggested Headings
                    </div>
                    {msg.structuredPayload.suggestedHeadings.map((h, i) => (
                      <div key={i} className="text-xs font-medium">
                        • {h}
                      </div>
                    ))}
                  </div>
                )}

              {msg.structuredPayload?.suggestedOutline &&
                msg.structuredPayload.suggestedOutline.length > 0 && (
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-700 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold uppercase text-indigo-600 dark:text-indigo-400">
                        Proposed Outline Structure
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          applySuggestedOutline(
                            msg.structuredPayload!.suggestedOutline!
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 text-white text-xs font-semibold px-3 py-1 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Apply to Outline Builder
                      </button>
                    </div>
                    <div className="space-y-1">
                      {msg.structuredPayload.suggestedOutline.map((n, i) => (
                        <div key={i} className="flex items-center gap-2 text-xs">
                          <LevelBadge level={n.level} />
                          <span>{n.text}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
            </div>
          ))
        )}
      </div>

      {/* Chat Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendAssistantPrompt(selectedAction, prompt);
        }}
        className="flex flex-col sm:flex-row gap-2"
      >
        <select
          aria-label="Assistant Action Mode"
          value={selectedAction}
          onChange={(e) =>
            setSelectedAction(e.target.value as AssistantActionType)
          }
          className="rounded-xl border border-slate-300 dark:border-slate-700 bg-[var(--bg-surface)] px-3 py-2.5 text-xs font-semibold"
        >
          <option value="chat">General Project Q&amp;A</option>
          {QUICK_ACTIONS.map((qa) => (
            <option key={qa.actionType} value={qa.actionType}>
              {qa.label}
            </option>
          ))}
        </select>
        <input
          type="text"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="Ask about groupings, decisions, duplicates, or outline hierarchy..."
          className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-[var(--bg-surface)] px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
        />
        <button
          type="submit"
          disabled={loading || !prompt.trim()}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold px-5 py-2.5 cursor-pointer"
        >
          <Send className="w-4 h-4" />
          {loading ? "Thinking..." : "Send"}
        </button>
      </form>
    </div>
  );
}
