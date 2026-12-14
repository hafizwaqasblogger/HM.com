"use client";

import React, { useState } from "react";
import {
  CheckCircle2,
  Cpu,
  KeyRound,
  MailCheck,
  Shield,
  Trash2,
  UserCheck,
} from "lucide-react";
import { LANGUAGES } from "@/lib/constants/countries-languages";
import type { AIProviderType, AnalysisMode } from "@/types/seo";
import type { PublicAiStatusDTO, UserProfileDTO } from "@/types/workspace";
import { SearchableSelect } from "@/components/ui/searchable-select";

interface SettingsViewProps {
  user: UserProfileDTO;
  aiStatus: PublicAiStatusDTO | null;
  onRefreshSession: () => Promise<void>;
  onThemeChanged: (theme: "light" | "dark" | "system") => void;
  onShowToast: (msg: string) => void;
  onLoggedOut: () => void;
}

const PROVIDER_DEFAULT_MODELS: Record<AIProviderType, string> = {
  openai: "gpt-4o-mini",
  gemini: "gemini-2.5-flash",
  anthropic: "claude-3-5-sonnet-latest",
  "openai-compatible": "llama-3.1-70b-versatile",
};

export function SettingsView({
  user,
  aiStatus,
  onRefreshSession,
  onThemeChanged,
  onShowToast,
  onLoggedOut,
}: SettingsViewProps) {
  const [name, setName] = useState(user.name);
  const [theme, setTheme] = useState<"light" | "dark" | "system">(
    user.preferredTheme
  );
  const [preferredLanguage, setPreferredLanguage] = useState(
    user.preferredLanguage
  );
  const [defaultAnalysisMode, setDefaultAnalysisMode] = useState<AnalysisMode>(
    user.defaultAnalysisMode
  );
  const [exportFormatDefault, setExportFormatDefault] = useState(
    user.exportFormatDefault
  );
  const [savingProfile, setSavingProfile] = useState(false);

  // AI Provider state (never shows stored plaintext key)
  const [provider, setProvider] = useState<AIProviderType>(
    aiStatus?.provider || "openai"
  );
  const [model, setModel] = useState(aiStatus?.model || "gpt-4o-mini");
  const [baseUrl, setBaseUrl] = useState(aiStatus?.baseUrl || "");
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [temperature, setTemperature] = useState(
    aiStatus?.temperature ?? 0.2
  );
  const [savingAi, setSavingAi] = useState(false);
  const [testingAi, setTestingAi] = useState(false);
  const [aiMessage, setAiMessage] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  // Email verification & Account deletion
  const [verifyTokenInput, setVerifyTokenInput] = useState("");
  const [devVerifyHint, setDevVerifyHint] = useState<string | null>(null);
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteError, setDeleteError] = useState<string | null>(null);

  async function saveProfileSettings(e: React.FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await fetch("/api/v1/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          preferredTheme: theme,
          preferredLanguage,
          defaultAnalysisMode,
          exportFormatDefault,
        }),
      });
      const data = await res.json();
      if (data.ok) {
        onThemeChanged(theme);
        await onRefreshSession();
        onShowToast("Account & workspace preferences saved.");
      } else {
        onShowToast(data.error?.message || "Could not save settings.");
      }
    } finally {
      setSavingProfile(false);
    }
  }

  async function saveAiConfig(e: React.FormEvent) {
    e.preventDefault();
    setAiMessage(null);
    setSavingAi(true);
    try {
      const res = await fetch("/api/v1/settings/ai", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider,
          model,
          baseUrl: baseUrl.trim() || null,
          ...(apiKeyInput.trim() ? { apiKey: apiKeyInput.trim() } : {}),
          temperature,
        }),
      });
      const data = await res.json();
      if (!data.ok) {
        setAiMessage({
          ok: false,
          text: data.error?.message || "Failed to save AI configuration.",
        });
        return;
      }
      setApiKeyInput("");
      await onRefreshSession();
      setAiMessage({
        ok: true,
        text: "AI provider configuration encrypted & saved on server.",
      });
    } finally {
      setSavingAi(false);
    }
  }

  async function clearSavedAiKey() {
    setAiMessage(null);
    const res = await fetch("/api/v1/settings/ai", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        provider,
        model,
        baseUrl: baseUrl.trim() || null,
        clearApiKey: true,
        temperature,
      }),
    });
    const data = await res.json();
    if (data.ok) {
      await onRefreshSession();
      setAiMessage({ ok: true, text: "Saved user API key removed." });
    }
  }

  async function testAiConnection() {
    setAiMessage(null);
    setTestingAi(true);
    try {
      const res = await fetch("/api/v1/settings/ai", { method: "POST" });
      const data = await res.json();
      if (!data.ok) {
        setAiMessage({
          ok: false,
          text: data.error?.message || "Connection test failed.",
        });
        return;
      }
      setAiMessage({
        ok: true,
        text: `Connected to ${data.data.provider} (${data.data.model}) in ${data.data.latencyMs}ms.`,
      });
    } finally {
      setTestingAi(false);
    }
  }

  async function resendVerification() {
    const res = await fetch("/api/v1/auth/verify-email", { method: "PUT" });
    const data = await res.json();
    if (data.ok) {
      if (data.data.devVerificationToken) {
        setDevVerifyHint(data.data.devVerificationToken);
        setVerifyTokenInput(data.data.devVerificationToken);
      }
      onShowToast(data.data.message || "Verification token issued.");
    }
  }

  async function submitVerificationToken() {
    const res = await fetch("/api/v1/auth/verify-email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: verifyTokenInput }),
    });
    const data = await res.json();
    if (data.ok) {
      await onRefreshSession();
      onShowToast("Email address verified!");
    } else {
      onShowToast(data.error?.message || "Invalid verification token.");
    }
  }

  async function handleDeleteAccount(e: React.FormEvent) {
    e.preventDefault();
    setDeleteError(null);
    if (
      !window.confirm(
        "Permanently delete your account and ALL SEO projects? This cannot be undone."
      )
    ) {
      return;
    }
    const res = await fetch("/api/v1/settings", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: deletePassword }),
    });
    const data = await res.json();
    if (!data.ok) {
      setDeleteError(data.error?.message || "Account deletion failed.");
      return;
    }
    onLoggedOut();
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight">
          Settings & AI Provider Configuration
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Configure encrypted server-side AI credentials, default SEO analysis
          preferences, theme, and account security.
        </p>
      </div>

      {/* AI Provider Configuration */}
      <form
        onSubmit={saveAiConfig}
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[var(--bg-surface)] p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Cpu className="w-5 h-5 text-indigo-500" />
            <h2 className="text-base font-bold">
              Provider-Independent AI Engine
            </h2>
          </div>
          <span
            className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
              aiStatus?.isConfigured
                ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                : "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
            }`}
          >
            {aiStatus?.isConfigured
              ? `Active (${aiStatus.source === "user_db" ? "Encrypted User Key" : "Server Env"})`
              : "Not Configured"}
          </span>
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400">
          API keys are encrypted at rest with AES-256-GCM on the server and are
          never returned to frontend code.
        </p>

        {aiMessage && (
          <div
            className={`rounded-lg px-3.5 py-2.5 text-xs border ${
              aiMessage.ok
                ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                : "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300"
            }`}
          >
            {aiMessage.text}
          </div>
        )}

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
              AI Provider
            </label>
            <select
              value={provider}
              onChange={(e) => {
                const next = e.target.value as AIProviderType;
                setProvider(next);
                setModel(PROVIDER_DEFAULT_MODELS[next]);
              }}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            >
              <option value="openai">OpenAI</option>
              <option value="gemini">Google Gemini</option>
              <option value="anthropic">Anthropic Claude</option>
              <option value="openai-compatible">
                Custom OpenAI-Compatible (Ollama / Groq / OpenRouter / vLLM)
              </option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
              Model ID
            </label>
            <input
              type="text"
              required
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder="e.g., gpt-4o-mini, gemini-2.5-flash"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono"
            />
          </div>
        </div>

        {(provider === "openai-compatible" || provider === "openai") && (
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
              Custom Base URL{" "}
              {provider === "openai-compatible" ? "(Required)" : "(Optional)"}
            </label>
            <input
              type="url"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              placeholder="https://api.openai.com/v1 or http://localhost:11434/v1"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono"
            />
          </div>
        )}

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
              API Key{" "}
              {aiStatus?.hasUserKey && aiStatus.apiKeyMask
                ? `(Stored: ${aiStatus.apiKeyMask})`
                : ""}
            </label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="password"
                value={apiKeyInput}
                onChange={(e) => setApiKeyInput(e.target.value)}
                placeholder={
                  aiStatus?.hasUserKey
                    ? "Enter new key to replace stored key"
                    : "Paste provider API key (stored encrypted)"
                }
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
              Temperature ({temperature})
            </label>
            <input
              type="range"
              min="0"
              max="0.8"
              step="0.05"
              value={temperature}
              onChange={(e) => setTemperature(Number(e.target.value))}
              className="w-full mt-2 accent-indigo-600"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-2">
          <button
            type="submit"
            disabled={savingAi}
            className="rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold px-4 py-2 cursor-pointer"
          >
            {savingAi ? "Saving..." : "Save AI Configuration"}
          </button>
          <button
            type="button"
            disabled={testingAi}
            onClick={testAiConnection}
            className="rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold px-4 py-2 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            {testingAi ? "Testing..." : "Test Connection"}
          </button>
          {aiStatus?.hasUserKey && (
            <button
              type="button"
              onClick={clearSavedAiKey}
              className="rounded-lg border border-rose-200 dark:border-rose-800 text-rose-600 text-xs font-semibold px-3 py-2 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
            >
              Remove Stored Key
            </button>
          )}
        </div>
      </form>

      {/* Profile, Theme, Language & Export Preferences */}
      <form
        onSubmit={saveProfileSettings}
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[var(--bg-surface)] p-6 space-y-4"
      >
        <div className="flex items-center gap-2">
          <UserCheck className="w-5 h-5 text-indigo-500" />
          <h2 className="text-base font-bold">
            Profile, Theme & Workspace Preferences
          </h2>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
              Display Name
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
              Theme Mode
            </label>
            <select
              value={theme}
              onChange={(e) =>
                setTheme(e.target.value as "light" | "dark" | "system")
              }
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            >
              <option value="light">Light Mode</option>
              <option value="dark">Dark Mode</option>
              <option value="system">System Preference</option>
            </select>
          </div>
        </div>

        <div className="grid sm:grid-cols-3 gap-4">
          <SearchableSelect
            label="Default Language"
            value={preferredLanguage}
            options={LANGUAGES}
            onChange={setPreferredLanguage}
          />
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
              Default Analysis Mode
            </label>
            <select
              value={defaultAnalysisMode}
              onChange={(e) =>
                setDefaultAnalysisMode(e.target.value as AnalysisMode)
              }
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm"
            >
              <option value="strict">Strict Search Intent</option>
              <option value="balanced">Balanced Semantic Analysis</option>
              <option value="comprehensive">Comprehensive Topic Coverage</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
              Default Export Format
            </label>
            <select
              value={exportFormatDefault}
              onChange={(e) => setExportFormatDefault(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm"
            >
              <option value="docx">DOCX</option>
              <option value="pdf">PDF</option>
              <option value="txt">TXT</option>
              <option value="csv">CSV</option>
              <option value="json">JSON</option>
            </select>
          </div>
        </div>

        <button
          type="submit"
          disabled={savingProfile}
          className="rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold px-4 py-2 cursor-pointer"
        >
          {savingProfile ? "Saving..." : "Save Preferences"}
        </button>
      </form>

      {/* Email Verification & Security */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[var(--bg-surface)] p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Shield className="w-5 h-5 text-indigo-500" />
          <h2 className="text-base font-bold">Security & Account Verification</h2>
        </div>

        {user.emailVerifiedAt ? (
          <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="w-4 h-4" />
            <span>
              Email <strong>{user.email}</strong> verified on{" "}
              {new Date(user.emailVerifiedAt).toLocaleDateString()}.
            </span>
          </div>
        ) : (
          <div className="space-y-2.5 text-xs">
            <p className="text-amber-700 dark:text-amber-300">
              Your email address ({user.email}) is not yet verified.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={resendVerification}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <MailCheck className="w-3.5 h-3.5" />
                Issue Verification Token
              </button>
              <input
                type="text"
                value={verifyTokenInput}
                onChange={(e) => setVerifyTokenInput(e.target.value)}
                placeholder="Paste verification token"
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 font-mono"
              />
              <button
                type="button"
                onClick={submitVerificationToken}
                className="rounded-lg bg-indigo-600 text-white font-semibold px-3 py-1.5 cursor-pointer"
              >
                Verify Email
              </button>
            </div>
            {devVerifyHint && (
              <p className="text-[11px] text-slate-500 break-all">
                Local dev token: <code>{devVerifyHint}</code>
              </p>
            )}
          </div>
        )}

        {/* Delete Account */}
        <form
          onSubmit={handleDeleteAccount}
          className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2"
        >
          <div className="text-xs font-semibold text-rose-600 dark:text-rose-400">
            Danger Zone — Delete Account & All Private Project Data
          </div>
          {deleteError && (
            <p className="text-xs text-rose-600">{deleteError}</p>
          )}
          <div className="flex flex-wrap gap-2">
            <input
              type="password"
              required
              value={deletePassword}
              onChange={(e) => setDeletePassword(e.target.value)}
              placeholder="Confirm current password"
              className="rounded-lg border border-rose-300 dark:border-rose-800 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold px-3.5 py-1.5 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete My Account
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
