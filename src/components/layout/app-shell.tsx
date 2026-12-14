"use client";

import React, { useState } from "react";
import {
  Bell,
  Bot,
  CheckCircle2,
  CopyCheck,
  Download,
  FilePlus2,
  FolderKanban,
  GitBranch,
  LayoutDashboard,
  ListTree,
  LogOut,
  Menu,
  Moon,
  SearchCheck,
  Settings,
  Sparkles,
  Sun,
  User,
  X,
} from "lucide-react";
import { HmLogo } from "@/components/ui/hm-logo";
import type {
  ActivityLogDTO,
  NavSection,
  ProjectSummaryDTO,
  PublicAiStatusDTO,
  UserProfileDTO,
} from "@/types/workspace";

interface AppShellProps {
  user: UserProfileDTO;
  aiStatus: PublicAiStatusDTO | null;
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  projects: ProjectSummaryDTO[];
  activeProjectId: string | null;
  onSelectProject: (projectId: string) => void;
  theme: "light" | "dark" | "system";
  onChangeTheme: (theme: "light" | "dark" | "system") => void;
  onLogout: () => void;
  recentActivity: ActivityLogDTO[];
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  group: "workspace" | "analysis" | "system";
}> = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard, group: "workspace" },
  { id: "new-project", label: "New Project", icon: FilePlus2, group: "workspace" },
  { id: "my-projects", label: "My Projects", icon: FolderKanban, group: "workspace" },
  { id: "heading-analyzer", label: "Heading Analyzer", icon: SearchCheck, group: "analysis" },
  { id: "intent-groups", label: "Intent Groups", icon: GitBranch, group: "analysis" },
  { id: "duplicate-detector", label: "Duplicate Detector", icon: CopyCheck, group: "analysis" },
  { id: "content-gaps", label: "Content Gaps", icon: Sparkles, group: "analysis" },
  { id: "outline-builder", label: "Outline Builder", icon: ListTree, group: "analysis" },
  { id: "ai-assistant", label: "AI Assistant", icon: Bot, group: "analysis" },
  { id: "export-reports", label: "Export Reports", icon: Download, group: "system" },
  { id: "settings", label: "Settings", icon: Settings, group: "system" },
];

export function AppShell({
  user,
  aiStatus,
  activeSection,
  onSelectSection,
  projects,
  activeProjectId,
  onSelectProject,
  theme,
  onChangeTheme,
  onLogout,
  recentActivity,
  children,
}: AppShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const activeProject = projects.find((p) => p.id === activeProjectId) ?? null;

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full">
      <div className="px-4 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
        <HmLogo size="md" subtitle="SEO Intent Architect" />
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          aria-label="Close navigation menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        <div>
          <p className="px-3 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Workspace
          </p>
          <div className="space-y-0.5">
            {NAV_ITEMS.filter((i) => i.group === "workspace").map((item) => {
              const Icon = item.icon;
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelectSection(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition cursor-pointer ${
                    active
                      ? "bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300"
                      : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70"
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <p className="px-3 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            SEO Intelligence
          </p>
          <div className="space-y-0.5">
            {NAV_ITEMS.filter((i) => i.group === "analysis").map((item) => {
              const Icon = item.icon;
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelectSection(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition cursor-pointer ${
                    active
                      ? "bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300"
                      : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70"
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <p className="px-3 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Reports & System
          </p>
          <div className="space-y-0.5">
            {NAV_ITEMS.filter((i) => i.group === "system").map((item) => {
              const Icon = item.icon;
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelectSection(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition cursor-pointer ${
                    active
                      ? "bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300"
                      : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70"
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </nav>

      <div className="p-3 border-t border-slate-200 dark:border-slate-800">
        <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              AI Engine
            </span>
            <span
              className={`w-2 h-2 rounded-full ${
                aiStatus?.isConfigured ? "bg-emerald-500" : "bg-amber-500"
              }`}
            />
          </div>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 truncate">
            {aiStatus?.isConfigured
              ? `${aiStatus.provider} · ${aiStatus.model}`
              : "Not configured"}
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[var(--bg-app)] text-[var(--text-primary)]">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-r border-slate-200 dark:border-slate-800 bg-[var(--bg-surface)] sticky top-0 h-screen">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-[var(--bg-surface)] h-full border-r border-slate-200 dark:border-slate-800 shadow-2xl">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Navigation */}
        <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-[var(--bg-surface)]/95 backdrop-blur-sm px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="lg:hidden shrink-0">
              <HmLogo size="sm" subtitle="" />
            </div>

            <div className="flex items-center gap-2 min-w-0">
              <span className="hidden sm:inline text-xs font-semibold uppercase tracking-wider text-slate-400">
                Project:
              </span>
              {projects.length > 0 ? (
                <select
                  aria-label="Current Project"
                  value={activeProjectId ?? ""}
                  onChange={(e) => {
                    if (e.target.value) onSelectProject(e.target.value);
                  }}
                  className="max-w-[180px] sm:max-w-[260px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs sm:text-sm font-medium truncate focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                >
                  <option value="" disabled>
                    Select a project...
                  </option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.primaryKeyword})
                    </option>
                  ))}
                </select>
              ) : (
                <span className="text-xs sm:text-sm text-slate-500 truncate">
                  No projects yet
                </span>
              )}
              {activeProject && (
                <span className="hidden xl:inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                  {activeProject.targetCountry} · {activeProject.targetLanguage}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* AI Status Indicator */}
            <button
              type="button"
              onClick={() => onSelectSection("settings")}
              className={`hidden md:inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium border transition cursor-pointer ${
                aiStatus?.isConfigured
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                  : "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
              }`}
              title="Configure AI Provider"
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  aiStatus?.isConfigured ? "bg-emerald-500" : "bg-amber-500"
                }`}
              />
              <span>
                {aiStatus?.isConfigured ? "AI Ready" : "AI Setup Needed"}
              </span>
            </button>

            {/* Theme Switcher */}
            <button
              type="button"
              onClick={() =>
                onChangeTheme(theme === "dark" ? "light" : "dark")
              }
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              aria-label="Toggle theme"
              title="Toggle Light / Dark Mode"
            >
              {theme === "dark" ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-slate-600" />
              )}
            </button>

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotificationsOpen((v) => !v);
                  setProfileOpen(false);
                }}
                className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition relative cursor-pointer"
                aria-label="Notifications"
              >
                <Bell className="w-4 h-4" />
                {recentActivity.length > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-indigo-500" />
                )}
              </button>

              {notificationsOpen && (
                <div className="absolute right-0 mt-2 w-80 max-w-[90vw] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl p-3 z-50">
                  <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-200 dark:border-slate-800">
                    <span className="text-xs font-semibold">Recent Activity</span>
                    <button
                      type="button"
                      onClick={() => setNotificationsOpen(false)}
                      className="text-xs text-slate-400 hover:text-slate-600"
                    >
                      Close
                    </button>
                  </div>
                  <div className="max-h-64 overflow-y-auto space-y-2">
                    {recentActivity.length === 0 ? (
                      <p className="text-xs text-slate-500 py-2">
                        No recent events recorded yet.
                      </p>
                    ) : (
                      recentActivity.slice(0, 8).map((act) => (
                        <div
                          key={act.id}
                          className="text-xs rounded-lg bg-slate-50 dark:bg-slate-800/60 p-2"
                        >
                          <p className="font-medium text-slate-800 dark:text-slate-200">
                            {act.summary}
                          </p>
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            {new Date(act.createdAt).toLocaleString()}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* User Profile */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((v) => !v);
                  setNotificationsOpen(false);
                }}
                className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                <User className="w-4 h-4 text-indigo-500" />
                <span className="hidden sm:inline max-w-[110px] truncate">
                  {user.name}
                </span>
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-60 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl p-2 z-50">
                  <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-800">
                    <p className="text-xs font-semibold truncate">{user.name}</p>
                    <p className="text-[11px] text-slate-500 truncate">
                      {user.email}
                    </p>
                    <div className="mt-1 flex items-center gap-1 text-[11px]">
                      {user.emailVerifiedAt ? (
                        <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" /> Email Verified
                        </span>
                      ) : (
                        <span className="text-amber-600 dark:text-amber-400">
                          Email unverified
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      onSelectSection("settings");
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 text-xs rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 mt-1 cursor-pointer"
                  >
                    <Settings className="w-3.5 h-3.5" />
                    Settings & AI Config
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      onLogout();
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 text-xs text-rose-600 dark:text-rose-400 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Workspace Container */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
