import { createGitHubImportView } from "./githubImportView.js";
import type { GitHubImportBridge } from "./projectImport.js";
import type { UnknownRecord } from "./rendererRecords";
import type { RendererProject, RendererState } from "./rendererTypes";
import type { WorkspaceLayout } from "./rendererTypes";
import { createSettingsShell } from "./settingsShell.js";
import { createToolIcon } from "./toolIcons.js";
import { clearPaneContainer, cleanupPaneLayout } from "./paneCleanup.js";

type ProjectPageViewsOptions = {
  importBridge?: GitHubImportBridge;
  addProject: (values: UnknownRecord) => Promise<RendererState>;
  applyInitialLayout: (project: RendererProject, layout: WorkspaceLayout) => Promise<void>;
  chooseInitialLayout: (project: RendererProject) => Promise<WorkspaceLayout | null>;
  createProjectDangerZone: (options: UnknownRecord) => HTMLElement;
  createProjectFormView: (options: UnknownRecord) => HTMLElement;
  createProjectTerminalSettingsForm: (options: UnknownRecord) => HTMLElement;
  createProjectUrlsForm: (options: UnknownRecord) => HTMLElement;
  createProjectWebAppHomeTabsForm: (options: UnknownRecord) => HTMLElement;
  createProjectWebAppOpenRulesForm: (options: UnknownRecord) => HTMLElement;
  createProjectWidgetPanesForm: (options: UnknownRecord) => HTMLElement;
  dashboardGrid: HTMLElement;
  hideWebApps: () => void;
  persistProjectPluginConfig: (projectId: string, pluginConfig?: UnknownRecord) => Promise<RendererState>;
  removeProject: (projectId: string) => Promise<RendererState>;
  resetVisibleWebAppHosts: () => void;
  restoreReturnView: () => void;
  selectGlobal: () => void;
  selectProject: (projectId: string) => Promise<unknown>;
  setState: (state: RendererState) => void;
  updateProject: (projectId: string, values: UnknownRecord) => Promise<RendererState>;
  updateWebAppHomeTabs: (projectId: string, tabs: UnknownRecord[]) => Promise<RendererState>;
  workspace: HTMLElement;
  workspaceKicker: HTMLElement;
  workspaceSummary: HTMLElement;
  workspaceTitle: HTMLElement;
};

export function createProjectPageViews({
  importBridge,
  addProject,
  applyInitialLayout,
  chooseInitialLayout,
  createProjectDangerZone,
  createProjectFormView,
  createProjectTerminalSettingsForm,
  createProjectUrlsForm,
  createProjectWebAppHomeTabsForm,
  createProjectWebAppOpenRulesForm,
  createProjectWidgetPanesForm,
  dashboardGrid,
  hideWebApps,
  persistProjectPluginConfig,
  removeProject,
  resetVisibleWebAppHosts,
  restoreReturnView,
  selectGlobal,
  selectProject,
  setState,
  updateProject,
  updateWebAppHomeTabs,
  workspace,
  workspaceKicker,
  workspaceSummary,
  workspaceTitle
}: ProjectPageViewsOptions) {
  let activeProjectSettingsSectionId = "general";

  function prepareProjectFormPage(className: string) {
    resetVisibleWebAppHosts();
    hideWebApps();
    workspace.classList.remove("project-mode");
    workspaceKicker.textContent = "Project";
    workspaceSummary.textContent = "";
    clearPaneContainer(dashboardGrid);
    dashboardGrid.className = className;
    dashboardGrid.style.gridTemplateColumns = "";
  }

  function renderCreateProjectPage() {
    prepareProjectFormPage("project-form-layout");
    workspaceTitle.textContent = "Add project";

    const content = document.createElement("div");
    content.className = "project-import-content";
    if (importBridge) {
      const choices = document.createElement("div");
      choices.className = "project-import-choices";
      for (const label of ["Local folder", "From GitHub"]) {
        const button = document.createElement("button");
        button.type = "button"; button.className = "secondary-button"; button.textContent = label;
        button.setAttribute("aria-pressed", String(label === "Local folder"));
        button.addEventListener("click", () => {
          if (button.getAttribute("aria-pressed") === "true") return;
          cleanupPaneLayout(content); content.replaceChildren();
          for (const choice of choices.querySelectorAll("button")) choice.setAttribute("aria-pressed", String(choice === button));
          if (label === "Local folder") showProjectForm({});
          else content.append(createGitHubImportView(importBridge, (analysis, sourcePath) => {
            cleanupPaneLayout(content); content.replaceChildren();
            showProjectForm({ name: analysis.name, sourcePath, gitUrl: `https://github.com/${analysis.repository}.git`,
              repoUrl: `https://github.com/${analysis.repository}`, devBranch: analysis.defaultBranch });
            const notice = document.createElement("p");
            notice.className = "muted";
            notice.textContent = "Repository cloned. Review the project details below. The clone is kept if you cancel or project creation fails.";
            content.prepend(notice);
          }));
        });
        choices.append(button);
      }
      dashboardGrid.append(choices);
    }
    dashboardGrid.append(content);
    function showProjectForm(initialValues: UnknownRecord) {
      content.append(createProjectFormView({
        title: "Project details",
        submitLabel: "Add project",
        initialValues,
        onCancel: () => restoreReturnView(),
        onSubmit: async (values: UnknownRecord) => {
          const initialLayout = await chooseInitialLayout({
            ...values,
            id: "__pending_project__",
            urls: []
          } as RendererProject);
          if (!initialLayout) {
            return;
          }
          let nextState = await addProject({
            name: values.name,
            slug: values.slug,
            group: values.group,
            sourcePath: values.sourcePath,
            gitUrl: values.gitUrl,
            repoUrl: values.repoUrl,
            devBranch: values.devBranch,
            isOpen: false
          });
          const project = nextState.projects[nextState.projects.length - 1];
          if (!project?.id) {
            throw new Error("Created project is missing an id.");
          }
          setState(nextState);
          nextState = await persistProjectPluginConfig(
            project.id,
            values.pluginConfig as UnknownRecord | undefined
          );
          setState(nextState);
          const createdProject = nextState.projects.find((candidate) => candidate.id === project.id) || project;
          await selectProject(project.id);
          await applyInitialLayout(createdProject, initialLayout);
        }
      }));
    }
    showProjectForm({});
  }

  function renderEditProjectPage(project: RendererProject) {
    const projectId = project.id;
    if (!projectId) {
      return;
    }
    prepareProjectFormPage("project-form-layout project-settings-layout");
    workspaceTitle.textContent = `${project.name} settings`;
    workspaceSummary.textContent = project.slug || "";

    const projectDetails = createProjectFormView({
      deferred: true,
      title: "Project settings",
      submitLabel: "Save changes",
      initialValues: project,
      onCancel: () => selectProject(projectId),
      onSubmit: async (values: UnknownRecord) => {
        let nextState = await updateProject(projectId, {
          name: values.name,
          slug: values.slug,
          group: values.group,
          sourcePath: values.sourcePath,
          gitUrl: values.gitUrl,
          repoUrl: values.repoUrl,
          devBranch: values.devBranch
        });
        setState(nextState);
        nextState = await persistProjectPluginConfig(
          projectId,
          values.pluginConfig as UnknownRecord | undefined
        );
        setState(nextState);
        if (projectDetails.isConnected) {
          workspaceTitle.textContent = `${String(values.name || project.name)} settings`;
          workspaceSummary.textContent = String(values.slug || "");
        }
      }
    });

    const terminalSettings = createProjectTerminalSettingsForm({
      project,
      onSubmit: async (values: UnknownRecord) => {
        setState(await updateProject(projectId, values));
      }
    });
    const projectUrls = createProjectUrlsForm({
      project,
      onSubmit: async (urls: UnknownRecord[]) => {
        setState(await updateProject(projectId, { urls }));
      }
    });
    const homeTabs = createProjectWebAppHomeTabsForm({
      project,
      onSubmit: async (homeTabs: UnknownRecord[]) => {
        setState(await updateWebAppHomeTabs(projectId, homeTabs));
      }
    });
    const openRules = createProjectWebAppOpenRulesForm({
      project,
      onSubmit: async (webAppOpenRules: UnknownRecord[]) => {
        setState(await updateProject(projectId, { webAppOpenRules }));
      }
    });
    const widgetPanes = createProjectWidgetPanesForm({
      project,
      onSubmit: async (widgetPanes: UnknownRecord[]) => {
        setState(await updateProject(projectId, { widgetPanes }));
      }
    });
    const dangerZone = createProjectDangerZone({
      project,
      onUnregister: async () => {
        setState(await removeProject(projectId));
        selectGlobal();
      }
    });

    const shell = createSettingsShell({
      ariaLabel: "Project settings categories",
      className: "project-settings-shell",
      groups: [
        { id: "project", label: "Project" },
        { id: "workspace", label: "Workspace" },
        { id: "system", label: "System" }
      ],
      initialSectionId: activeProjectSettingsSectionId,
      onSectionChange(sectionId) {
        activeProjectSettingsSectionId = sectionId;
      },
      saveMode: "blur",
      sections: [
        {
          id: "general",
          label: "General",
          description: "Project identity, source checkout, and linked integrations.",
          group: "project",
          icon: "sliders",
          keywords: ["name", "slug", "group", "source", "git", "repository", "plugins", "integrations"],
          elements: [projectDetails]
        },
        {
          id: "terminal",
          label: "Terminal",
          description: "Environment variables applied to this project's terminal sessions.",
          group: "project",
          icon: "terminal",
          keywords: ["environment", "variables", "shell"],
          elements: [terminalSettings]
        },
        {
          id: "web-apps",
          label: "Web apps",
          description: "Project links, home tabs, and URL opening behavior.",
          group: "workspace",
          icon: "settingsGlobe",
          keywords: ["urls", "links", "tabs", "opening", "rules"],
          elements: [projectUrls, homeTabs, openRules]
        },
        {
          id: "widgets",
          label: "Widgets",
          description: "Named widget panes available in this project.",
          group: "workspace",
          icon: "grid",
          keywords: ["panes", "tabs", "layout"],
          elements: [widgetPanes]
        },
        {
          id: "danger",
          label: "Danger zone",
          description: "Remove this project from Boatyard without deleting its files.",
          group: "system",
          icon: "trash",
          keywords: ["unregister", "remove", "delete"],
          elements: [dangerZone]
        }
      ]
    });

    const backButton = document.createElement("button");
    backButton.className = "secondary-button project-settings-back-button";
    backButton.type = "button";
    backButton.title = "Back to project";
    backButton.append(createToolIcon("arrowLeft"), "Back");
    backButton.addEventListener("click", () => selectProject(projectId));

    dashboardGrid.append(backButton, shell.element);
  }

  return Object.freeze({
    renderCreateProjectPage,
    renderEditProjectPage
  });
}
