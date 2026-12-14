"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AuthScreen } from "@/components/auth/auth-screen";
import { AppShell } from "@/components/layout/app-shell";
import { DashboardView } from "@/components/dashboard/dashboard-view";
import { NewProjectView } from "@/components/projects/new-project-view";
import { MyProjectsView } from "@/components/projects/my-projects-view";
import { HeadingAnalyzerView } from "@/components/analyzer/heading-analyzer-view";
import { IntentGroupsView } from "@/components/analyzer/intent-groups-view";
import { DuplicateDetectorView } from "@/components/analyzer/duplicate-detector-view";
import { ContentGapsView } from "@/components/analyzer/content-gaps-view";
import { OutlineBuilderView } from "@/components/outline/outline-builder-view";
import { AiAssistantView } from "@/components/assistant/ai-assistant-view";
import { ExportReportsView } from "@/components/export/export-reports-view";
import { SettingsView } from "@/components/settings/settings-view";
import { NoProjectSelectedCard } from "@/components/ui/badges";
import type {
  ActivityLogDTO,
  NavSection,
  ProjectSummaryDTO,
  ProjectWorkspaceDTO,
  PublicAiStatusDTO,
  UserProfileDTO,
} from "@/types/workspace";

export function HmApp() {
  const [booting, setBooting] = useState(true);
  const [user, setUser] = useState<UserProfileDTO | null>(null);
  const [aiStatus, setAiStatus] = useState<PublicAiStatusDTO | null>(null);

  const [projects, setProjects] = useState<ProjectSummaryDTO[]>([]);
  const [totalAnalyzedHeadings, setTotalAnalyzedHeadings] = useState(0);
  const [recentActivity, setRecentActivity] = useState<ActivityLogDTO[]>([]);

  const [activeSection, setActiveSection] = useState<NavSection>("dashboard");
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [activeWorkspace, setActiveWorkspace] =
    useState<ProjectWorkspaceDTO | null>(null);
  const [decisionFilter, setDecisionFilter] = useState<string | undefined>();
  const [duplicateFilter, setDuplicateFilter] = useState<string | undefined>();

  const [theme, setTheme] = useState<"light" | "dark" | "system">("system");
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3500);
  }, []);

  // Apply light/dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    const resolveDark = () => {
      if (theme === "dark") return true;
      if (theme === "light") return false;
      return window.matchMedia("(prefers-color-scheme: dark)").matches;
    };
    root.classList.toggle("dark", resolveDark());
  }, [theme]);

  const loadProjectsOverview = useCallback(async () => {
    const res = await fetch("/api/v1/projects");
    const data = await res.json();
    if (data.ok) {
      const list = data.data.projects as ProjectSummaryDTO[];
      setProjects(list);
      setTotalAnalyzedHeadings(data.data.totalAnalyzedHeadings || 0);
      setRecentActivity(data.data.recentActivity || []);
      return list;
    }
    return [] as ProjectSummaryDTO[];
  }, []);

  const loadWorkspace = useCallback(async (projectId: string) => {
    const res = await fetch(`/api/v1/projects/${projectId}`);
    const data = await res.json();
    if (data.ok) {
      setActiveWorkspace(data.data);
      setActiveProjectId(projectId);
    }
  }, []);

  const refreshSessionAndData = useCallback(async () => {
    try {
      const res = await fetch("/api/v1/auth/me");
      const data = await res.json();
      if (!data.ok || !data.data.user) {
        setUser(null);
        setAiStatus(null);
        setProjects([]);
        setActiveWorkspace(null);
        setActiveProjectId(null);
        return;
      }
      const loadedUser = data.data.user as UserProfileDTO;
      setUser(loadedUser);
      setAiStatus(data.data.aiStatus as PublicAiStatusDTO);
      setTheme(loadedUser.preferredTheme || "system");

      const list = await loadProjectsOverview();
      if (list.length > 0) {
        const keepId =
          activeProjectId && list.some((p) => p.id === activeProjectId)
            ? activeProjectId
            : list[0].id;
        await loadWorkspace(keepId);
      } else {
        setActiveProjectId(null);
        setActiveWorkspace(null);
      }
    } finally {
      setBooting(false);
    }
  }, [activeProjectId, loadProjectsOverview, loadWorkspace]);

  useEffect(() => {
    refreshSessionAndData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleLogout() {
    await fetch("/api/v1/auth/logout", { method: "POST" });
    setUser(null);
    setActiveWorkspace(null);
    setActiveProjectId(null);
    setProjects([]);
  }

  async function handleDeleteProject(projectId: string) {
    const res = await fetch(`/api/v1/projects/${projectId}`, {
      method: "DELETE",
    });
    const data = await res.json();
    if (data.ok) {
      const list = await loadProjectsOverview();
      if (activeProjectId === projectId) {
        if (list.length > 0) {
          await loadWorkspace(list[0].id);
        } else {
          setActiveProjectId(null);
          setActiveWorkspace(null);
        }
      }
      showToast("Project deleted.");
    }
  }

  function handleNavigate(section: NavSection, filter?: string) {
    if (section === "heading-analyzer") {
      setDecisionFilter(filter);
    } else if (section === "duplicate-detector") {
      setDuplicateFilter(filter);
    }
    setActiveSection(section);
  }

  async function handleProjectCreated(
    projectId: string,
    prefillCompetitors?: Array<{ name: string; url: string; rawInput: string }>
  ) {
    if (prefillCompetitors && prefillCompetitors.length > 0) {
      await fetch(`/api/v1/projects/${projectId}/headings`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ competitors: prefillCompetitors }),
      });
    }
    await loadProjectsOverview();
    await loadWorkspace(projectId);
    setActiveSection("heading-analyzer");
    showToast("Project created! Add or analyze competitor headings.");
  }

  if (booting) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg-app)]">
        <div className="flex items-center gap-3 text-sm font-medium text-slate-500">
          <div className="w-8 h-8 rounded-lg bg-indigo-600 text-white font-bold flex items-center justify-center animate-pulse">
            HM
          </div>
          <span>Loading HM.com workspace...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthScreen onAuthenticated={refreshSessionAndData} />;
  }

  const requiresProject = [
    "heading-analyzer",
    "intent-groups",
    "duplicate-detector",
    "content-gaps",
    "outline-builder",
    "ai-assistant",
    "export-reports",
  ].includes(activeSection);

  return (
    <AppShell
      user={user}
      aiStatus={aiStatus}
      activeSection={activeSection}
      onSelectSection={(sec) => handleNavigate(sec)}
      projects={projects}
      activeProjectId={activeProjectId}
      onSelectProject={(pid) => loadWorkspace(pid)}
      theme={theme}
      onChangeTheme={async (nextTheme) => {
        setTheme(nextTheme);
        await fetch("/api/v1/settings", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ preferredTheme: nextTheme }),
        });
      }}
      onLogout={handleLogout}
      recentActivity={recentActivity}
    >
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-xl bg-slate-900 dark:bg-indigo-600 text-white text-xs font-semibold px-4 py-3 shadow-lg">
          {toast}
        </div>
      )}

      {activeSection === "dashboard" && (
        <DashboardView
          user={user}
          aiStatus={aiStatus}
          projects={projects}
          totalAnalyzedHeadings={totalAnalyzedHeadings}
          recentActivity={recentActivity}
          activeWorkspace={activeWorkspace}
          onNavigate={handleNavigate}
          onSelectProject={(pid) => loadWorkspace(pid)}
        />
      )}

      {activeSection === "new-project" && (
        <NewProjectView
          defaultLanguage={user.preferredLanguage}
          defaultAnalysisMode={user.defaultAnalysisMode}
          onCreated={handleProjectCreated}
        />
      )}

      {activeSection === "my-projects" && (
        <MyProjectsView
          projects={projects}
          activeProjectId={activeProjectId}
          onOpenProject={async (pid, nextSec) => {
            await loadWorkspace(pid);
            setActiveSection(nextSec || "heading-analyzer");
          }}
          onDeleteProject={handleDeleteProject}
          onNewProject={() => setActiveSection("new-project")}
        />
      )}

      {requiresProject && !activeWorkspace && (
        <NoProjectSelectedCard
          onNewProject={() => setActiveSection("new-project")}
          onOpenProjects={() => setActiveSection("my-projects")}
        />
      )}

      {activeWorkspace && activeSection === "heading-analyzer" && (
        <HeadingAnalyzerView
          workspace={activeWorkspace}
          aiStatus={aiStatus}
          initialDecisionFilter={decisionFilter}
          onWorkspaceUpdated={(ws) => {
            setActiveWorkspace(ws);
            loadProjectsOverview();
          }}
          onNavigate={handleNavigate}
          onShowToast={showToast}
        />
      )}

      {activeWorkspace && activeSection === "intent-groups" && (
        <IntentGroupsView
          workspace={activeWorkspace}
          onNavigate={handleNavigate}
        />
      )}

      {activeWorkspace && activeSection === "duplicate-detector" && (
        <DuplicateDetectorView
          workspace={activeWorkspace}
          initialFilter={duplicateFilter}
          onWorkspaceUpdated={setActiveWorkspace}
          onNavigate={handleNavigate}
        />
      )}

      {activeWorkspace && activeSection === "content-gaps" && (
        <ContentGapsView
          workspace={activeWorkspace}
          onWorkspaceUpdated={setActiveWorkspace}
          onNavigate={handleNavigate}
          onShowToast={showToast}
        />
      )}

      {activeWorkspace && activeSection === "outline-builder" && (
        <OutlineBuilderView
          workspace={activeWorkspace}
          onWorkspaceUpdated={(ws) => {
            setActiveWorkspace(ws);
            loadProjectsOverview();
          }}
          onNavigate={handleNavigate}
          onShowToast={showToast}
        />
      )}

      {activeWorkspace && activeSection === "ai-assistant" && (
        <AiAssistantView
          workspace={activeWorkspace}
          aiStatus={aiStatus}
          onWorkspaceUpdated={setActiveWorkspace}
          onNavigate={handleNavigate}
          onShowToast={showToast}
        />
      )}

      {activeWorkspace && activeSection === "export-reports" && (
        <ExportReportsView workspace={activeWorkspace} onShowToast={showToast} />
      )}

      {activeSection === "settings" && (
        <SettingsView
          user={user}
          aiStatus={aiStatus}
          onRefreshSession={refreshSessionAndData}
          onThemeChanged={setTheme}
          onShowToast={showToast}
          onLoggedOut={refreshSessionAndData}
        />
      )}
    </AppShell>
  );
}
