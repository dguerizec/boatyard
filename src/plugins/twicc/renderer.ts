"use strict";

(function registerTwiccPlugin(globalScope: BoatyardPluginRendererGlobal) {
  const rendererScriptUrl = (document.currentScript as HTMLScriptElement | null)?.src || "";
  const twiccIconUrl = rendererScriptUrl ? new URL("twicc-icon.svg", rendererScriptUrl).href : "";

  type TwiccProject = PluginRegistryRecord & {
    id?: unknown;
    name?: unknown;
    slug?: unknown;
    sourcePath?: unknown;
  };

  type TwiccConfig = {
    twiccSessionFlowCutoffDays?: string;
    twiccSessionFlowNewSessionPosition?: string;
    twiccApiToken?: string;
    twiccBaseUrl?: string;
    twiccPaneBrowserControls?: string;
    twiccPaneSidebarDefaultState?: string;
    twiccPaneSidebarPosition?: string;
    twiccProjectStatusDisplay?: string;
    twiccProjectUrl?: string;
    twiccTopbarUsageDisplay?: string;
  };

  type TwiccPluginOptions = {
    closeContextMenu?: () => void;
    createToolIcon?: (name: string) => SVGElement;
    dispatchWebAppEvent?: (eventName: string, detail?: Record<string, unknown> | null) => Promise<unknown>;
    getWebAppTextContent?: (selector: string) => Promise<unknown>;
    globalPluginConfig?: TwiccConfig;
    getProjectWebAppState?: (webAppId: string) => { key?: string; url?: string } | null;
    isActiveProject?: boolean;
    openContextMenu?: (menu: HTMLElement, event: MouseEvent) => void;
    openWebAppModal?: (options: Record<string, unknown>) => Promise<unknown>;
    openProjectWebApp?: (webAppId: string, url?: string) => unknown;
    pluginConfig?: TwiccConfig;
    projectConfig?: TwiccConfig;
  };

  type TwiccSessionFlowOrientation = "horizontal" | "vertical";
  type TwiccSessionFlowLane = "backlog" | "in_progress" | "done";
  type TwiccSessionFlowIndicatorState = "" | "input" | "unread" | "working";
  type TwiccSessionFlowItem = {
    branch?: string;
    contextUsage?: number;
    id: string;
    lane: TwiccSessionFlowLane;
    lastActivityAt?: string;
    order?: number;
    processState?: string;
    processStateChangedAt?: string;
    provider?: string;
    stale?: boolean;
    title: string;
    totalCost?: number;
    userMessageCount?: number;
  };
  type TwiccSessionFlowSurface = HTMLElement & {
    cleanup?: () => void;
    setOrientation?: (orientation: TwiccSessionFlowOrientation) => void;
  };
  type TwiccSessionFlowInsertionTarget = {
    beforeNode: HTMLElement | null;
    beforeSessionId: string | null;
    lane: TwiccSessionFlowLane;
  };
  type TwiccSessionArchiveResult = {
    archivedCount: number;
    failures: string[];
  };
  type TwiccSessionFlowPaneOptions = TwiccPluginOptions & {
    host?: HTMLElement;
    paneId?: string;
    project?: TwiccProject;
  };
  type TwiccCreatedSession = {
    projectId: string;
    provider: string;
    sessionId: string;
    status: string;
    title: string;
  };
  type TwiccGitBranch = {
    checkedOut: boolean;
    name: string;
  };
  type TwiccGitWorktree = {
    branch: string;
    detached: boolean;
    path: string;
    usable: boolean;
  };
  type TwiccSessionCreationOptions = {
    branches: TwiccGitBranch[];
    defaultWorktreeBase: string;
    gitRoot: string;
    worktrees: TwiccGitWorktree[];
  };
  type TwiccSessionComposerMode = "" | "direct" | "worktree";
  type TwiccWorktreeMode = "existing" | "new";
  type TwiccSessionImageAttachment = {
    dataUrl: string;
    name: string;
  };
  type TwiccSessionCreationDraft = {
    attachments: TwiccSessionImageAttachment[];
    attachmentsLoading: number;
    branch: string;
    path: string;
    pathEdited: boolean;
    prompt: string;
    startFrom: string;
    title: string;
    usePier: boolean;
    worktreeMode: TwiccWorktreeMode;
  };
  type TwiccStoredSessionCreationDraft = {
    branch: string;
    mode: Exclude<TwiccSessionComposerMode, "">;
    path: string;
    pathEdited: boolean;
    prompt: string;
    startFrom: string;
    title: string;
    version: 1;
    worktreeMode: TwiccWorktreeMode;
  };
  type TwiccCachedSessionCreationDraft = {
    draft: TwiccSessionCreationDraft;
    mode: Exclude<TwiccSessionComposerMode, "">;
  };
  type PierSessionFlowService = PluginRegistryRecord & {
    createWorktree(project: TwiccProject, payload?: Record<string, unknown>): Promise<unknown> | undefined;
    getDefaultWorktreePath(project: TwiccProject, branchName?: unknown, options?: PluginRegistryRecord): string;
    getProjectAvailability(project: TwiccProject): Promise<{ available: boolean; worktreePattern: string }>;
    isProjectEnabled(project: TwiccProject): Promise<boolean>;
  };

  type TwiccProjectSession = {
    id?: string;
    lastStateChangeAt?: string;
    rawState?: string;
    state?: string;
    title?: string;
  };

  type TwiccProjectStatus = {
    count?: number;
    sessions?: TwiccProjectSession[];
    state?: string;
  };

  type TwiccResourceSession = {
    pid?: number;
    processCount?: number;
    projectId?: string;
    provider?: string;
    pssBytes?: number;
    rssBytes?: number;
    sessionId?: string;
    state?: string;
    title?: string;
  };
  type TwiccResourceProject = {
    processCount?: number;
    projectId?: string;
    projectName?: string;
    pssBytes?: number;
    rssBytes?: number;
    sessions?: TwiccResourceSession[];
  };
  type TwiccResourceSnapshot = {
    available?: boolean;
    backend?: {
      pid?: number;
      processCount?: number;
      pssBytes?: number;
      rssBytes?: number;
    };
    error?: string;
    processCount?: number;
    projects?: TwiccResourceProject[];
    pssBytes?: number;
    rssBytes?: number;
    serviceControlAvailable?: boolean;
    sessionCount?: number;
  };
  type TwiccServiceRestartReadiness = {
    blockingCount: number;
    processCount: number;
    ready: boolean;
  };
  type TwiccServiceWorkflowPhase =
    | "idle"
    | "upgrading"
    | "waiting"
    | "confirming"
    | "restarting"
    | "success"
    | "cancelled"
    | "error";
  type TwiccServiceControlView = {
    controls: HTMLElement;
    restartButton: HTMLButtonElement;
    status: HTMLElement;
    upgradeButton: HTMLButtonElement;
  };

  type TwiccCreatedProject = {
    url?: string;
  };

  type TwiccSessionNavigationTarget = {
    boatyardProjectId: string;
    sessionId: string;
    sourceBoatyardProjectId: string;
    twiccProjectId: string;
    url: string;
  };

  type SuppressedSessionNavigation = {
    expiresAt: number;
    restoreSessionId: string;
    restoreUrl: string;
    routedSessionId: string;
    routedUrl?: string;
    restored?: boolean;
  };

  type TwiccUsageProvider = {
    extra_usage_is_enabled?: boolean;
    extra_usage_remaining_credits?: number;
    extra_usage_utilization?: number;
    fetched_at?: string;
    five_hour_burn_rate?: number;
    five_hour_burn_rate_1h?: number;
    five_hour_burn_rate_30min?: number;
    five_hour_resets_at?: string;
    five_hour_temporal_pct?: number;
    five_hour_utilization?: number;
    period_costs?: {
      five_hour?: TwiccUsagePeriodCost;
      seven_day?: TwiccUsagePeriodCost;
    };
    provider?: string;
    seven_day_burn_rate?: number;
    seven_day_burn_rate_12h?: number;
    seven_day_burn_rate_24h?: number;
    seven_day_resets_at?: string;
    seven_day_temporal_pct?: number;
    seven_day_utilization?: number;
  };
  type TwiccUsagePeriodCost = {
    cutoff_at?: string;
  };
  type TwiccSettingsFields = {
    getValue(key: string): string;
    isEdited(key: string): boolean;
    setActionVisible(key: string, visible: boolean): void;
    setValue(key: string, value: string, options?: Record<string, unknown>): void;
  };
  type TwiccProjectFieldContext = {
    coreFields: {
      name?: unknown;
      sourcePath?: unknown;
    };
    fields: TwiccSettingsFields;
    globalConfig?: TwiccConfig;
  };
  type TwiccSourcePathInspectedEvent = {
    fields?: TwiccSettingsFields;
    inspected?: {
      plugins?: {
        "boatyard.twicc"?: {
          matchType?: string;
          projectUrl?: string;
        };
      };
    };
  };
  type TwiccPluginContext = PluginRegistryRecord & {
    events: {
      on<TEvent extends PluginRegistryRecord = PluginRegistryRecord>(eventName: string, callback: (event: TEvent) => void): void;
    };
    panes: {
      register(definition: Record<string, unknown>): void;
    };
    projectNavBadges: {
      register(definition: Record<string, unknown>): void;
    };
    services: {
      provide(id: string, service: unknown): void;
    };
    settings: {
      registerGlobalSection(section: Record<string, unknown>): void;
      registerProjectSection(section: Record<string, unknown>): void;
    };
    status: {
      set(status: unknown): void;
    };
    widgets: {
      register(definition: Record<string, unknown>): void;
      registerAlias(alias: string, targetId: string): void;
    };
  };

  const registry = globalScope.BoatyardPluginRegistry;
  const DEFAULT_TWICC_URL = "http://localhost:3500";
  const SYSTEM_RESOURCES_PANE_ID = "boatyard.systemResources.pane";
  const SYSTEM_RESOURCES_SERVICE_ID = "boatyard.systemResources";
  const TWICC_TIMELINE_WEB_APP_ID = "twicc-timeline";
  const GLOBAL_WORKSPACE_ID = "__global__";
  const TWICC_RESOURCE_PANE_ID = "boatyard.twicc.systemResources.pane";
  const TWICC_RESOURCE_PROVIDER_ID = "boatyard.twicc.systemResources";
  const TWICC_PROJECT_STATUS_REFRESH_MS = 5000;
  const TWICC_SESSION_FLOW_REFRESH_MS = 15000;
  const TWICC_SESSION_FLOW_OPTIMISTIC_TTL_MS = 60000;
  const TWICC_SESSION_FLOW_SINGLE_CLICK_DELAY_MS = 300;
  const TWICC_SESSION_NAVIGATION_SUPPRESSION_MS = 5000;
  const WEBAPP_URL_CHANGED_EVENT = "boatyard:webapp-url-changed";
  const TWICC_SESSION_FLOW_ORIENTATION_EVENT = "boatyard:twicc-session-flow-orientation";
  const TWICC_SESSION_FLOW_ORIENTATION_STORAGE_PREFIX = "boatyard:twicc-session-flow-orientation:";
  const TWICC_SESSION_CREATION_DRAFT_STORAGE_PREFIX = "boatyard:twicc-session-creation-draft:";
  const TWICC_SESSION_FLOW_LANES: Array<{ id: TwiccSessionFlowLane; label: string }> = [
    { id: "in_progress", label: "In progress" },
    { id: "backlog", label: "Backlog" },
    { id: "done", label: "Done" }
  ];
  const TWICC_PROJECT_STATUS_LABELS = {
    working: "Working",
    input: "Input",
    done: "Done"
  };
  const TWICC_PROJECT_STATUS_DISPLAY_DEFAULT = "labels";
  const TWICC_PROJECT_STATUS_DISPLAY_OPTIONS = [
    { value: "labels", label: "Labels" },
    { value: "icon", label: "Colored icon" }
  ];
  const TWICC_USAGE_REFRESH_MS = 60000;
  const TWICC_PEER_INBOX_REFRESH_MS = 5000;
  const TWICC_TOPBAR_USAGE_DISPLAY_DEFAULT = "chartsWithValues";
  const TWICC_TOPBAR_USAGE_DISPLAY_OPTIONS = [
    { value: "numbers", label: "Numeric values" },
    { value: "charts", label: "Charts only" },
    { value: "chartsWithValues", label: "Charts with values" },
    { value: "bars", label: "Usage and pace bars" }
  ];
  const TWICC_PANE_BROWSER_CONTROLS_DEFAULT = "compact";
  const TWICC_PANE_BROWSER_CONTROLS_OPTIONS = [
    { value: "compact", label: "Compact menu" },
    { value: "full", label: "Full toolbar" },
    { value: "hidden", label: "Hidden" }
  ];
  const TWICC_PANE_SIDEBAR_POSITION_DEFAULT = "left";
  const TWICC_PANE_SIDEBAR_POSITION_OPTIONS = [
    { value: "left", label: "Left" },
    { value: "right", label: "Right" }
  ];
  const TWICC_PANE_SIDEBAR_DEFAULT_STATE_DEFAULT = "open";
  const TWICC_PANE_SIDEBAR_DEFAULT_STATE_OPTIONS = [
    { value: "open", label: "Open" },
    { value: "closed", label: "Closed" }
  ];
  const TWICC_SERVICE_IDLE_POLL_MS = 2000;
  let projectProcessStatuses: Record<string, TwiccProjectStatus> = {};
  let nextSessionFlowSurfaceId = 0;
  const retainedDoneProjectStatuses = new Map<string, TwiccProjectStatus>();
  const acknowledgedDoneProjectSignatures = new Map<string, string>();
  const acknowledgedSessionUnreadSignatures = new Map<string, string>();
  const retainedSessionUnreadSignatures = new Map<string, string>();
  const sessionCreationDraftCache = new Map<string, TwiccCachedSessionCreationDraft>();
  let projectStatusRefreshTimer: number | null = null;
  let sessionNavigationRequestId = 0;
  let sessionNavigationUrlChangedHandler: ((event: Event) => void) | null = null;
  const suppressedSessionNavigationByKey = new Map<string, SuppressedSessionNavigation>();
  let latestGlobalConfig: TwiccConfig = {};
  let twiccServiceWorkflow: Promise<void> | null = null;
  let twiccServiceWorkflowMessage = "";
  let twiccServiceWorkflowPhase: TwiccServiceWorkflowPhase = "idle";
  const twiccServiceControlViews = new Set<TwiccServiceControlView>();

  if (!registry) {
    throw new Error("Plugin registry is unavailable.");
  }

  function invokePlugin(actionName: string, payload: Record<string, unknown> = {}) {
    return globalScope.boatyard?.invokePlugin?.("boatyard.twicc", actionName, payload);
  }

  function isRecord(value: unknown): value is Record<string, unknown> {
    return !!value && typeof value === "object" && !Array.isArray(value);
  }

  function normalizeOptionalNumber(value: unknown): number | undefined {
    const number = Number(value);
    return Number.isFinite(number) ? number : undefined;
  }

  function normalizeProjectSession(value: unknown): TwiccProjectSession {
    const source = isRecord(value) ? value : {};
    return {
      id: String(source.id || "").trim() || undefined,
      lastStateChangeAt: String(source.lastStateChangeAt || "").trim() || undefined,
      rawState: String(source.rawState || "").trim() || undefined,
      state: String(source.state || "").trim() || undefined,
      title: String(source.title || "").trim() || undefined
    };
  }

  function normalizeProjectStatus(value: unknown): TwiccProjectStatus {
    const source = isRecord(value) ? value : {};
    const sessions = Array.isArray(source.sessions)
      ? source.sessions.map(normalizeProjectSession)
      : undefined;

    return {
      count: normalizeOptionalNumber(source.count),
      sessions,
      state: String(source.state || "").trim() || undefined
    };
  }

  function asProjectProcessStatuses(value: unknown): Record<string, TwiccProjectStatus> {
    if (!isRecord(value)) {
      return {};
    }

    return Object.fromEntries(
      Object.entries(value).map(([key, status]) => [key, normalizeProjectStatus(status)])
    );
  }

  function getDoneStatusSignature(status: TwiccProjectStatus): string {
    const sessions = (status.sessions || [])
      .filter((session) => !session.state || session.state === "done")
      .map((session) => [
        session.id || "",
        session.lastStateChangeAt || "",
        session.rawState || "",
        session.title || ""
      ].join("\u0000"))
      .sort();

    return JSON.stringify([status.count || sessions.length, sessions]);
  }

  function hasProjectStatusState(status: TwiccProjectStatus | null, state: string): boolean {
    if (!status) {
      return false;
    }
    const sessions = status.sessions || [];
    return sessions.some((session) => session.state === state)
      || (!sessions.length && status.state === state);
  }

  function getDoneProjectStatus(status: TwiccProjectStatus | null): TwiccProjectStatus | null {
    if (!hasProjectStatusState(status, "done")) {
      return null;
    }
    const doneSessions = (status?.sessions || []).filter((session) => session.state === "done");
    return {
      ...status,
      count: doneSessions.length || status?.count,
      sessions: doneSessions.length ? doneSessions : status?.sessions,
      state: "done"
    };
  }

  function getLiveProjectStatusForState(
    status: TwiccProjectStatus | null,
    state: string
  ): TwiccProjectStatus | null {
    return hasProjectStatusState(status, state)
      ? { ...status, state }
      : null;
  }

  function asCreatedProject(value: unknown): TwiccCreatedProject {
    const source = isRecord(value) ? value : {};
    return {
      url: String(source.url || "").trim() || undefined
    };
  }

  function normalizeBaseUrl(value: unknown): string {
    return String(value || DEFAULT_TWICC_URL).replace(/\/+$/g, "");
  }

  function resolveProjectUrl(_project: TwiccProject, options: TwiccPluginOptions = {}) {
    return options.pluginConfig?.twiccProjectUrl || "";
  }

  function resolveSessionUrl(project: TwiccProject, sessionId: unknown, options: TwiccPluginOptions = {}) {
    const projectUrl = resolveProjectUrl(project, options);
    const id = String(sessionId || "").trim();
    if (!projectUrl || !id) {
      return "";
    }

    try {
      const parsed = new URL(projectUrl);
      parsed.pathname = `${parsed.pathname.replace(/\/+$/g, "")}/session/${encodeURIComponent(id)}`;
      parsed.search = "";
      parsed.hash = "";
      return parsed.toString();
    } catch {
      return "";
    }
  }

  function resolveSessionUrlForProjectId(projectId: unknown, sessionId: unknown, options: TwiccPluginOptions = {}) {
    const normalizedProjectId = String(projectId || "").trim();
    const normalizedSessionId = String(sessionId || "").trim();
    if (!normalizedProjectId || !normalizedSessionId) {
      return "";
    }

    try {
      const parsed = new URL(normalizeBaseUrl(options.globalPluginConfig?.twiccBaseUrl));
      parsed.pathname = `/project/${encodeURIComponent(normalizedProjectId)}/session/${encodeURIComponent(normalizedSessionId)}`;
      parsed.search = "";
      parsed.hash = "";
      return parsed.toString();
    } catch {
      return "";
    }
  }

  function getSessionIdFromUrl(value: unknown): string {
    try {
      const pathname = new URL(String(value || ""), DEFAULT_TWICC_URL).pathname;
      const match = pathname.match(/\/session\/([^/]+)/);
      return match ? decodeURIComponent(match[1]) : "";
    } catch {
      return "";
    }
  }

  function normalizeSessionNavigationTarget(value: unknown): TwiccSessionNavigationTarget | null {
    const source = isRecord(value) ? value : {};
    const target = {
      boatyardProjectId: String(source.boatyardProjectId || "").trim(),
      sessionId: String(source.sessionId || "").trim(),
      sourceBoatyardProjectId: String(source.sourceBoatyardProjectId || "").trim(),
      twiccProjectId: String(source.twiccProjectId || "").trim(),
      url: String(source.url || "").trim()
    };
    return target.boatyardProjectId && target.sessionId && target.url ? target : null;
  }

  function normalizeSessionNavigationUrl(value: unknown): string {
    try {
      return new URL(String(value || ""), DEFAULT_TWICC_URL).toString();
    } catch {
      return String(value || "").trim();
    }
  }

  function resolveTimelineUrl(config: TwiccConfig = latestGlobalConfig): string {
    return `${normalizeBaseUrl(config.twiccBaseUrl)}/projects`;
  }

  function isGlobalTimelineUrl(value: unknown): boolean {
    try {
      const url = new URL(String(value || ""));
      const timeline = new URL(resolveTimelineUrl());
      return url.origin === timeline.origin && url.pathname.replace(/\/+$/, "") === timeline.pathname;
    } catch { return false; }
  }

  async function routeTwiccSessionNavigation(event: Event): Promise<void> {
    const detail = (event as CustomEvent<{
      key?: unknown;
      previousUrl?: unknown;
      sourceProjectId?: unknown;
      url?: unknown;
    }>).detail || {};
    const key = String(detail.key || "");
    const sourceProjectId = String(detail.sourceProjectId || "").trim();
    const previousUrl = String(detail.previousUrl || "").trim();
    const sessionId = getSessionIdFromUrl(detail.url);
    const fromTimeline = key === TWICC_TIMELINE_WEB_APP_ID || key.endsWith(`:${TWICC_TIMELINE_WEB_APP_ID}`);
    const toTimeline = isGlobalTimelineUrl(detail.url);
    if (
      (key !== "twicc-plugin" && !key.endsWith(":twicc-plugin") && !fromTimeline)
      || typeof globalScope.BoatyardPaneNavigation?.activateProjectWebApp !== "function"
    ) {
      return;
    }
    const requestId = ++sessionNavigationRequestId;
    if (!sessionId && !toTimeline) return;
    let suppressedNavigation = suppressedSessionNavigationByKey.get(key);
    if (suppressedNavigation && suppressedNavigation.expiresAt <= Date.now()) {
      suppressedSessionNavigationByKey.delete(key);
      suppressedNavigation = undefined;
    }
    if (suppressedNavigation) {
      if (
        (suppressedNavigation.restoreUrl
          && suppressedNavigation.restoreUrl === normalizeSessionNavigationUrl(detail.url))
        || (suppressedNavigation.restoreSessionId
          && suppressedNavigation.restoreSessionId === sessionId)
      ) {
        suppressedNavigation.restored = true;
        return;
      }
      const returningFromSource = suppressedNavigation.restored && (
        suppressedNavigation.restoreUrl === normalizeSessionNavigationUrl(previousUrl)
        || (suppressedNavigation.restoreSessionId
          && suppressedNavigation.restoreSessionId === getSessionIdFromUrl(previousUrl))
      );
      if (!returningFromSource && ((sessionId && suppressedNavigation.routedSessionId === sessionId)
        || suppressedNavigation.routedUrl === normalizeSessionNavigationUrl(detail.url))) {
        return;
      }
      suppressedSessionNavigationByKey.delete(key);
    }
    if (toTimeline) {
      if (fromTimeline) return;
      suppressedSessionNavigationByKey.set(key, {
        expiresAt: Date.now() + TWICC_SESSION_NAVIGATION_SUPPRESSION_MS,
        restoreSessionId: getSessionIdFromUrl(previousUrl),
        restoreUrl: normalizeSessionNavigationUrl(previousUrl),
        routedSessionId: "",
        routedUrl: normalizeSessionNavigationUrl(detail.url)
      });
      const activated = globalScope.BoatyardPaneNavigation.activateProjectWebApp(
        GLOBAL_WORKSPACE_ID, TWICC_TIMELINE_WEB_APP_ID, "",
        { restoreSourceWebAppUrl: previousUrl, sourceWebAppKey: key, restoreSourceInPage: true }
      );
      if (!activated) suppressedSessionNavigationByKey.delete(key);
      return;
    }
    try {
      const target = normalizeSessionNavigationTarget(await invokePlugin("resolveSessionNavigationTarget", {
        globalConfig: latestGlobalConfig,
        sessionId,
        sourceTwiccProjectId: getProjectIdFromUrl(previousUrl)
      }));
      if (!target || requestId !== sessionNavigationRequestId || target.sessionId !== sessionId) {
        return;
      }
      const resolvedSourceProjectId = target.sourceBoatyardProjectId || sourceProjectId;
      if (!fromTimeline && resolvedSourceProjectId && target.boatyardProjectId === resolvedSourceProjectId) {
        return;
      }
      suppressedSessionNavigationByKey.set(key, {
        expiresAt: Date.now() + TWICC_SESSION_NAVIGATION_SUPPRESSION_MS,
        restoreSessionId: getSessionIdFromUrl(previousUrl),
        restoreUrl: normalizeSessionNavigationUrl(previousUrl),
        routedSessionId: sessionId
      });
      const activated = globalScope.BoatyardPaneNavigation.activateProjectWebApp(
        target.boatyardProjectId,
        "twicc-plugin",
        target.url,
        { restoreSourceWebAppUrl: previousUrl, sourceWebAppKey: key, ...(fromTimeline ? { restoreSourceInPage: true } : {}) }
      );
      if (!activated) {
        suppressedSessionNavigationByKey.delete(key);
      }
    } catch (error) {
      console.error("Could not route Twicc session navigation:", error);
    }
  }

  function startSessionNavigationRouting(): void {
    if (sessionNavigationUrlChangedHandler || typeof globalScope.addEventListener !== "function") {
      return;
    }
    sessionNavigationUrlChangedHandler = (event) => {
      void routeTwiccSessionNavigation(event);
    };
    globalScope.addEventListener(WEBAPP_URL_CHANGED_EVENT, sessionNavigationUrlChangedHandler);
  }

  function stopSessionNavigationRouting(): void {
    sessionNavigationRequestId += 1;
    suppressedSessionNavigationByKey.clear();
    if (sessionNavigationUrlChangedHandler) {
      globalScope.removeEventListener?.(WEBAPP_URL_CHANGED_EVENT, sessionNavigationUrlChangedHandler);
    }
    sessionNavigationUrlChangedHandler = null;
  }

  function getProjectIdFromUrl(url: unknown) {
    try {
      const parsed = new URL(String(url || ""));
      const segments = parsed.pathname.split("/").filter(Boolean);
      const projectSegmentIndex = segments.indexOf("project");
      const id = projectSegmentIndex === -1 ? "" : segments[projectSegmentIndex + 1] || "";
      return id ? decodeURIComponent(id) : "";
    } catch {
      return "";
    }
  }

  function getStatusKeysForProject(project: TwiccProject, projectConfig: TwiccConfig = {}) {
    return [
      getProjectIdFromUrl(projectConfig.twiccProjectUrl),
      String(project.id || "").trim()
    ].filter(Boolean);
  }

  function dispatchProjectBadgeChange() {
    if (typeof globalScope.dispatchEvent === "function" && typeof globalScope.CustomEvent === "function") {
      globalScope.dispatchEvent(new globalScope.CustomEvent("boatyard:project-nav-badges-changed"));
    }
  }

  async function refreshProjectProcessStatuses() {
    if (!globalScope.boatyard?.invokePlugin) {
      return;
    }

    try {
      const nextStatuses = asProjectProcessStatuses(await invokePlugin("projectProcessStatuses", {
        globalConfig: latestGlobalConfig
      }));
      if (JSON.stringify(projectProcessStatuses) !== JSON.stringify(nextStatuses)) {
        projectProcessStatuses = nextStatuses;
      }
      dispatchProjectBadgeChange();
    } catch (error) {
      console.error("Could not refresh Twicc project statuses:", error);
    }
  }

  function startProjectStatusRefresh() {
    if (!globalScope.boatyard?.invokePlugin) {
      return;
    }

    refreshProjectProcessStatuses();
    if (typeof globalScope.setInterval === "function") {
      projectStatusRefreshTimer = globalScope.setInterval(
        refreshProjectProcessStatuses,
        TWICC_PROJECT_STATUS_REFRESH_MS
      );
    }
  }

  function stopProjectStatusRefresh() {
    if (projectStatusRefreshTimer && typeof globalScope.clearInterval === "function") {
      globalScope.clearInterval(projectStatusRefreshTimer);
    }
    projectStatusRefreshTimer = null;
    projectProcessStatuses = {};
    retainedDoneProjectStatuses.clear();
    acknowledgedDoneProjectSignatures.clear();
    acknowledgedSessionUnreadSignatures.clear();
    retainedSessionUnreadSignatures.clear();
    dispatchProjectBadgeChange();
  }

  function createProjectStatusBadge(project: TwiccProject, projectConfig: TwiccConfig = {}, options: TwiccPluginOptions = {}) {
    const statusKey = getStatusKeysForProject(project, projectConfig)
      .find((key) => projectProcessStatuses?.[key]);
    const liveStatus = statusKey ? projectProcessStatuses[statusKey] : null;
    const retainKey = String(project.id || statusKey || "").trim();
    const liveInputStatus = getLiveProjectStatusForState(liveStatus, "input");
    const liveWorkingStatus = getLiveProjectStatusForState(liveStatus, "working");
    const liveDoneStatus = getDoneProjectStatus(liveStatus);
    const retainedDoneStatus = retainKey ? retainedDoneProjectStatuses.get(retainKey) || null : null;
    const doneStatus = liveDoneStatus || retainedDoneStatus;
    const doneSignature = doneStatus ? getDoneStatusSignature(doneStatus) : "";

    if (options.isActiveProject && retainKey) {
      retainedDoneProjectStatuses.delete(retainKey);
      if (doneSignature) {
        acknowledgedDoneProjectSignatures.set(retainKey, doneSignature);
      }
    } else if (liveDoneStatus && retainKey) {
      retainedDoneProjectStatuses.set(retainKey, liveDoneStatus);
    }

    const needsAttention = !!(
      doneSignature
      && retainKey
      && acknowledgedDoneProjectSignatures.get(retainKey) !== doneSignature
    );
    const readDoneStatus = liveDoneStatus || (!options.isActiveProject ? retainedDoneStatus : null);
    const status = liveInputStatus
      || liveWorkingStatus
      || (needsAttention ? doneStatus : null)
      || readDoneStatus;
    if (!status?.state) {
      return null;
    }
    const showsAttention = needsAttention && status.state === "done";
    const label = TWICC_PROJECT_STATUS_LABELS[status.state as keyof typeof TWICC_PROJECT_STATUS_LABELS] || status.state;
    const iconOnly = options.globalPluginConfig?.twiccProjectStatusDisplay === "icon";
    const badge = document.createElement("span");
    badge.className = [
      "project-nav-badge",
      "project-twicc-status",
      status.state,
      iconOnly ? "icon-only" : "",
      showsAttention ? "needs-attention" : ""
    ].filter(Boolean).join(" ");
    badge.textContent = iconOnly ? "" : label;

    const sessionLabel = status.count === 1 ? "session" : "sessions";
    const primarySession = status.sessions?.find((session) => session.state === status.state) || status.sessions?.[0];
    badge.title = primarySession?.title
      ? `Twicc: ${label.toLowerCase()} (${status.count} ${sessionLabel}) - ${primarySession.title}`
      : `Twicc: ${label.toLowerCase()} (${status.count} ${sessionLabel})`;
    badge.setAttribute("aria-label", badge.title);

    return badge;
  }

  function createTwiccService() {
    return Object.freeze({
      version: "0.1.0",
      getBaseUrl(options: TwiccPluginOptions = {}) {
        return normalizeBaseUrl(options.globalPluginConfig?.twiccBaseUrl);
      },
      getProjectUrl: resolveProjectUrl,
      getSessionIdFromUrl,
      getSessionUrl: resolveSessionUrl,
      openProject(project: TwiccProject, options: TwiccPluginOptions = {}) {
        const url = resolveProjectUrl(project, options);
        return url ? globalScope.boatyard?.openExternal?.(url) : null;
      }
    });
  }

  function getFetch() {
    if (typeof globalScope.fetch === "function") {
      return globalScope.fetch.bind(globalScope);
    }

    if (typeof fetch === "function") {
      return fetch;
    }

    return null;
  }

  function formatProviderName(provider: unknown) {
    return String(provider || "")
      .split(/[_\s-]+/)
      .filter(Boolean)
      .map((part) => `${part.slice(0, 1).toUpperCase()}${part.slice(1)}`)
      .join(" ") || "Provider";
  }

  function formatPercent(value: unknown) {
    const number = Number(value);
    return Number.isFinite(number) ? `${Math.round(number)}%` : "--";
  }

  function formatResetRelative(value: unknown) {
    if (!value) {
      return "--";
    }

    const date = new Date(String(value));
    if (Number.isNaN(date.getTime())) {
      return "--";
    }

    const diffMs = date.getTime() - Date.now();
    if (diffMs <= 0) {
      return "now";
    }

    const minutes = Math.ceil(diffMs / 60000);
    if (minutes < 60) {
      return `in ${minutes}m`;
    }

    const hours = Math.ceil(minutes / 60);
    if (hours < 48) {
      return `in ${hours}h`;
    }

    return `in ${Math.ceil(hours / 24)}d`;
  }

  function getUsageTone(value: unknown) {
    const number = Number(value);
    if (!Number.isFinite(number)) {
      return "unknown";
    }
    if (number >= 90) {
      return "danger";
    }
    if (number >= 70) {
      return "warn";
    }
    return "ok";
  }

  function getProviderInitials(provider: unknown) {
    return formatProviderName(provider)
      .split(/\s+/)
      .map((part) => part.slice(0, 1))
      .join("")
      .slice(0, 2)
      .toUpperCase() || "?";
  }

  function getProviderIconClass(provider: unknown) {
    const normalized = String(provider || "").toLowerCase();
    if (normalized === "claude_code" || normalized === "claude" || normalized === "anthropic") {
      return "claude";
    }
    if (normalized === "codex" || normalized === "openai") {
      return "openai";
    }
    return "";
  }

  function getTopbarUsageDisplayMode(globalPluginConfig: TwiccConfig = {}) {
    const value = String(globalPluginConfig.twiccTopbarUsageDisplay || "").trim();
    return TWICC_TOPBAR_USAGE_DISPLAY_OPTIONS.some((option) => option.value === value)
      ? value
      : TWICC_TOPBAR_USAGE_DISPLAY_DEFAULT;
  }

  function createProviderIcon(provider: unknown) {
    const iconClass = getProviderIconClass(provider);
    const icon = document.createElement("span");
    icon.className = `twicc-usage-provider-icon${iconClass ? ` ${iconClass}` : ""}`;
    icon.setAttribute("aria-hidden", "true");
    if (!iconClass) {
      icon.textContent = getProviderInitials(provider);
    }
    return icon;
  }

  function getGaugePercent(value: unknown) {
    const number = Number(value);
    return Number.isFinite(number) ? Math.max(0, Math.min(100, Math.round(number))) : 0;
  }

  function getClampedPercent(value: unknown) {
    const number = Number(value);
    return Number.isFinite(number) ? Math.max(0, Math.min(100, number)) : 0;
  }

  function getFiveHourBurnRate(provider: TwiccUsageProvider) {
    return provider.five_hour_burn_rate ??
      provider.five_hour_burn_rate_1h ??
      provider.five_hour_burn_rate_30min;
  }

  function getSevenDayBurnRate(provider: TwiccUsageProvider) {
    return provider.seven_day_burn_rate ??
      provider.seven_day_burn_rate_24h ??
      provider.seven_day_burn_rate_12h;
  }

  function formatBurnRate(value: unknown) {
    const percent = normalizeBurnRatePercent(value);
    return Number.isFinite(percent) ? `${Math.round(percent)}%` : "--";
  }

  function normalizeBurnRatePercent(value: unknown) {
    const number = Number(value);
    if (!Number.isFinite(number)) {
      return Number.NaN;
    }

    return number;
  }

  function getBurnRateArcSegments(value: unknown) {
    const percent = normalizeBurnRatePercent(value);
    if (!Number.isFinite(percent) || percent <= 0) {
      return {
        safe: 0,
        danger: 0
      };
    }

    if (percent <= 100) {
      const safe = Math.max(0, Math.min(50, percent / 2));
      return {
        safe,
        danger: safe
      };
    }

    return {
      safe: Math.max(0, Math.min(50, (100 / percent) * 50)),
      danger: 50
    };
  }

  function getBurnRateTone(value: unknown) {
    const percent = normalizeBurnRatePercent(value);
    if (!Number.isFinite(percent)) {
      return "unknown";
    }
    if (percent > 100) {
      return "danger";
    }
    if (percent >= 90) {
      return "warn";
    }
    return "ok";
  }

  function getPacedUsageTone(utilization: unknown, burnRate: unknown) {
    const utilizationValue = Number(utilization);
    const burnRatePercent = normalizeBurnRatePercent(burnRate);
    if (!Number.isFinite(utilizationValue)) {
      return "unknown";
    }
    if (utilizationValue >= 100 || burnRatePercent >= 115) {
      return "danger";
    }
    if (burnRatePercent >= 90) {
      return "warn";
    }
    return "ok";
  }

  function formatBurnMultiplier(utilization: unknown, burnRate: unknown) {
    const utilizationValue = Number(utilization);
    if (Number.isFinite(utilizationValue) && utilizationValue >= 100) {
      return "100%+";
    }

    const burnRatePercent = normalizeBurnRatePercent(burnRate);
    if (!Number.isFinite(burnRatePercent) || burnRatePercent <= 5) {
      return "";
    }

    const multiplier = burnRatePercent / 100;
    return `×${multiplier.toFixed(multiplier < 10 ? 1 : 0)}`;
  }

  function getUsageTemporalPercent(
    temporalPercent: unknown,
    fetchedAt: unknown,
    resetsAt: unknown,
    windowMs: number
  ) {
    const directValue = Number(temporalPercent);
    if (Number.isFinite(directValue)) {
      return getClampedPercent(directValue);
    }

    const fetchedTime = new Date(String(fetchedAt || "")).getTime();
    const resetTime = new Date(String(resetsAt || "")).getTime();
    if (!Number.isFinite(fetchedTime) || !Number.isFinite(resetTime) || windowMs <= 0) {
      return 0;
    }

    return getClampedPercent(((fetchedTime - (resetTime - windowMs)) / windowMs) * 100);
  }

  function getUsageCutoffPercent(
    cutoffAt: unknown,
    resetsAt: unknown,
    windowMs: number,
    burnRate: unknown
  ) {
    const cutoffTime = new Date(String(cutoffAt || "")).getTime();
    const resetTime = new Date(String(resetsAt || "")).getTime();
    if (Number.isFinite(cutoffTime) && Number.isFinite(resetTime) && windowMs > 0) {
      return getClampedPercent(((cutoffTime - (resetTime - windowMs)) / windowMs) * 100);
    }

    const burnRatePercent = normalizeBurnRatePercent(burnRate);
    return Number.isFinite(burnRatePercent) && burnRatePercent > 100
      ? getClampedPercent(10000 / burnRatePercent)
      : null;
  }

  function formatUsageTimestamp(value: unknown, timeOnly = false) {
    const date = new Date(String(value || ""));
    if (Number.isNaN(date.getTime())) {
      return "--";
    }

    return timeOnly
      ? date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
      : date.toLocaleString([], {
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit"
      });
  }

  function createPacedUsageQuota(
    label: string,
    utilization: unknown,
    temporalPercent: unknown,
    burnRate: unknown,
    resetsAt: unknown,
    cutoffAt: unknown,
    fetchedAt: unknown,
    windowMs: number
  ) {
    const timePercent = getUsageTemporalPercent(temporalPercent, fetchedAt, resetsAt, windowMs);
    const cutoffPercent = getUsageCutoffPercent(cutoffAt, resetsAt, windowMs, burnRate);
    const tone = getPacedUsageTone(utilization, burnRate);
    const quota = document.createElement("span");
    quota.className = `twicc-usage-paced-quota ${tone}`;

    const lanes = document.createElement("span");
    lanes.className = "twicc-usage-paced-lanes";

    const usageLane = document.createElement("span");
    usageLane.className = "twicc-usage-paced-lane";
    const usageFill = document.createElement("span");
    usageFill.className = "twicc-usage-paced-fill";
    usageFill.style.setProperty("--twicc-usage-paced-width", `${getClampedPercent(utilization)}%`);
    usageLane.append(usageFill);

    const timeLane = document.createElement("span");
    timeLane.className = "twicc-usage-paced-lane";
    const timeFill = document.createElement("span");
    timeFill.className = "twicc-usage-paced-fill time";
    timeFill.style.setProperty("--twicc-usage-paced-width", `${timePercent}%`);
    timeLane.append(timeFill);
    if (cutoffPercent !== null) {
      const cutoff = document.createElement("span");
      cutoff.className = "twicc-usage-paced-cutoff";
      cutoff.style.setProperty("--twicc-usage-cutoff", `${cutoffPercent}%`);
      timeLane.append(cutoff);
    }
    lanes.append(usageLane, timeLane);

    const burn = document.createElement("span");
    burn.className = "twicc-usage-paced-burn";
    burn.textContent = formatBurnMultiplier(utilization, burnRate);
    burn.classList.toggle("empty", !burn.textContent);

    const info = document.createElement("span");
    info.className = "twicc-usage-paced-info";
    const quotaLabel = document.createElement("strong");
    quotaLabel.textContent = label;
    const reset = document.createElement("small");
    reset.textContent = formatUsageTimestamp(resetsAt);
    info.append(quotaLabel, reset);

    const burnText = burn.textContent ? `, burn ${burn.textContent}` : "";
    quota.title = `${label}: ${formatPercent(utilization)} used, ${formatPercent(timePercent)} elapsed${burnText}, resets ${reset.textContent}`;
    quota.setAttribute("aria-label", quota.title);
    quota.append(lanes, burn, info);
    return quota;
  }

  function createPacedUsageProvider(providerKey: string, usage: TwiccUsageProvider) {
    const provider = asUsageProvider(usage);
    const providerId = provider.provider || providerKey;
    const entry = document.createElement("span");
    entry.className = "twicc-usage-compact-provider twicc-usage-paced-provider";

    const header = document.createElement("span");
    header.className = "twicc-usage-paced-header";
    header.append(createProviderIcon(providerId));
    const providerName = document.createElement("strong");
    providerName.textContent = formatProviderName(providerId);
    const fetchedAt = document.createElement("small");
    fetchedAt.textContent = formatUsageTimestamp(provider.fetched_at, true);
    header.append(providerName, fetchedAt);

    entry.append(
      header,
      createPacedUsageQuota(
        "5h",
        provider.five_hour_utilization,
        provider.five_hour_temporal_pct,
        getFiveHourBurnRate(provider),
        provider.five_hour_resets_at,
        provider.period_costs?.five_hour?.cutoff_at,
        provider.fetched_at,
        5 * 60 * 60 * 1000
      ),
      createPacedUsageQuota(
        "7d",
        provider.seven_day_utilization,
        provider.seven_day_temporal_pct,
        getSevenDayBurnRate(provider),
        provider.seven_day_resets_at,
        provider.period_costs?.seven_day?.cutoff_at,
        provider.fetched_at,
        7 * 24 * 60 * 60 * 1000
      )
    );
    return entry;
  }

  function createUsageGauge(label: string, percentValue: unknown, detail: string, options: { compact?: boolean; values?: boolean } = {}) {
    const gauge = document.createElement("div");
    gauge.className = `twicc-usage-gauge ${getUsageTone(percentValue)}`;
    gauge.classList.toggle("compact", options.compact === true);
    gauge.classList.toggle("charts-only", options.values === false);
    gauge.style.setProperty("--twicc-usage-percent", `${getGaugePercent(percentValue)}%`);

    const ring = document.createElement("span");
    ring.className = "twicc-usage-ring";
    ring.textContent = options.values === false ? "" : formatPercent(percentValue);

    const copy = document.createElement("span");
    copy.className = "twicc-usage-gauge-copy";

    const labelElement = document.createElement("strong");
    labelElement.textContent = label;
    const detailElement = document.createElement("small");
    detailElement.textContent = detail;
    copy.append(labelElement, detailElement);

    gauge.append(ring, copy);
    return gauge;
  }

  function createBurnRateGauge(label: string, value: unknown, options: { compact?: boolean; values?: boolean } = {}) {
    const arcs = getBurnRateArcSegments(value);
    const gauge = document.createElement("div");
    gauge.className = `twicc-usage-burn-gauge ${getBurnRateTone(value)}`;
    gauge.classList.toggle("compact", options.compact === true);
    gauge.classList.toggle("charts-only", options.values === false);
    gauge.style.setProperty("--twicc-burn-safe-arc", `${arcs.safe}%`);
    gauge.style.setProperty("--twicc-burn-danger-arc", `${arcs.danger}%`);

    const dial = document.createElement("span");
    dial.className = "twicc-usage-burn-dial";
    dial.setAttribute("aria-hidden", "true");

    const copy = document.createElement("span");
    copy.className = "twicc-usage-gauge-copy";

    const labelElement = document.createElement("strong");
    labelElement.textContent = label;
    const detailElement = document.createElement("small");
    detailElement.textContent = formatBurnRate(value);
    copy.append(labelElement, detailElement);

    gauge.append(dial, copy);
    return gauge;
  }

  function asUsageProvider(value: unknown): TwiccUsageProvider {
    return isRecord(value) ? value : {};
  }

  function normalizeUsageEntries(value: unknown): Record<string, TwiccUsageProvider> {
    if (!isRecord(value)) {
      return {};
    }
    return Object.fromEntries(
      Object.entries(value).map(([key, provider]) => [key, asUsageProvider(provider)])
    );
  }

  function normalizeUsageResult(payload: unknown): Record<string, TwiccUsageProvider> {
    if (!isRecord(payload)) {
      return {};
    }

    if ("result" in payload || "exit_code" in payload || "error" in payload) {
      if (payload.exit_code && payload.exit_code !== 0) {
        throw new Error(String(payload.error || "TwiCC usage request failed."));
      }
      if (payload.error) {
        throw new Error(String(payload.error));
      }
      return normalizeUsageEntries(payload.result);
    }

    return normalizeUsageEntries(payload);
  }

  async function fetchUsage(globalPluginConfig: TwiccConfig = {}) {
    const request = getFetch();
    if (!request) {
      throw new Error("Fetch is unavailable.");
    }

    const token = String(globalPluginConfig.twiccApiToken || "").trim();
    const headers: Record<string, string> = {
      "Content-Type": "application/json"
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const response = await request(`${normalizeBaseUrl(globalPluginConfig.twiccBaseUrl)}/rpc/usage`, {
      method: "POST",
      headers,
      body: "{}"
    });
    if (!response?.ok) {
      throw new Error(`TwiCC usage request failed with HTTP ${response?.status || "error"}.`);
    }

    return normalizeUsageResult(await response.json());
  }

  function renderProviderUsage(providerKey: string, usage: TwiccUsageProvider) {
    const provider = asUsageProvider(usage);
    const providerName = formatProviderName(provider.provider || providerKey);
    const row = document.createElement("section");
    row.className = "twicc-usage-provider";
    row.title = provider.fetched_at ? `${providerName} fetched ${new Date(provider.fetched_at).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit"
    })}` : providerName;
    row.setAttribute("aria-label", providerName);

    const icon = createProviderIcon(provider.provider || providerKey);

    const metrics = document.createElement("div");
    metrics.className = "twicc-usage-metrics";
    metrics.append(
      createUsageGauge(
        "5h",
        provider.five_hour_utilization,
        formatResetRelative(provider.five_hour_resets_at)
      ),
      createBurnRateGauge("5h Burn", getFiveHourBurnRate(provider)),
      createUsageGauge(
        "7d",
        provider.seven_day_utilization,
        formatResetRelative(provider.seven_day_resets_at)
      ),
      createBurnRateGauge("7d Burn", getSevenDayBurnRate(provider))
    );

    if (provider.extra_usage_is_enabled) {
      metrics.append(createUsageGauge(
        "Extra",
        provider.extra_usage_utilization,
        `${Number(provider.extra_usage_remaining_credits || 0).toFixed(1)} left`
      ));
    }

    row.append(icon, metrics);
    return row;
  }

  function createUsageWidget(_project: TwiccProject, props: TwiccPluginOptions = {}) {
    const card = document.createElement("article");
    card.className = "widget-card twicc-usage-widget";

    const providers = document.createElement("div");
    providers.className = "twicc-usage-providers";

    const footer = document.createElement("p");
    footer.className = "twicc-usage-footer";
    footer.hidden = true;

    async function load() {
      if (!card.isConnected && card.parentElement) {
        return;
      }

      try {
        const result = await fetchUsage(props.globalPluginConfig || {});
        const entries = Object.entries(result || {});
        providers.replaceChildren();

        if (!entries.length) {
          const empty = document.createElement("p");
          empty.className = "twicc-usage-empty";
          empty.textContent = "No usage snapshot.";
          providers.append(empty);
        } else {
          entries
            .sort(([left], [right]) => left.localeCompare(right))
            .forEach(([providerKey, usage]) => providers.append(renderProviderUsage(providerKey, usage)));
        }

        footer.hidden = true;
        footer.textContent = "";
      } catch (error) {
        footer.hidden = false;
        footer.textContent = error instanceof Error ? error.message : String(error);
      }
    }

    load();
    const refreshInterval = globalScope.setInterval?.(() => {
      if (!card.isConnected) {
        globalScope.clearInterval?.(refreshInterval);
        return;
      }

      load();
    }, TWICC_USAGE_REFRESH_MS);

    card.append(providers, footer);
    return card;
  }

  function createCompactUsageWidget(_project: TwiccProject, props: TwiccPluginOptions = {}) {
    const chip = document.createElement("span");
    chip.className = "twicc-usage-compact";
    chip.setAttribute("aria-label", "TwiCC usage");

    let currentUsageEntries: [string, TwiccUsageProvider][] = [];

    function getDisplayMode() {
      return getTopbarUsageDisplayMode(props.globalPluginConfig || {});
    }

    function renderCompactProvider(providerKey: string, provider: TwiccUsageProvider) {
      const mode = getDisplayMode();
      if (mode === "bars") {
        return createPacedUsageProvider(providerKey, provider);
      }

      const entry = document.createElement("span");
      entry.className = "twicc-usage-compact-provider";
      entry.append(createProviderIcon(providerKey));

      if (mode === "numbers") {
        for (const [label, value, title] of [
          ["5h", provider.five_hour_utilization, "utilization"],
          ["5h Burn", getFiveHourBurnRate(provider), "burn rate"],
          ["7d", provider.seven_day_utilization, "utilization"],
          ["7d Burn", getSevenDayBurnRate(provider), "burn rate"]
        ] as const) {
          const metric = document.createElement("span");
          const tone = String(label).includes("Burn") ? getBurnRateTone(value) : getUsageTone(value);
          metric.className = `twicc-usage-compact-metric ${tone}`;
          metric.title = `${providerKey} ${label} ${title}`;
          metric.textContent = `${label} ${String(label).includes("Burn") ? formatBurnRate(value) : formatPercent(value)}`;
          entry.append(metric);
        }
      } else {
        const showValues = mode === "chartsWithValues";
        entry.append(
          createUsageGauge("5h", provider.five_hour_utilization, formatResetRelative(provider.five_hour_resets_at), {
            compact: true,
            values: showValues
          }),
          createBurnRateGauge("5h Burn", getFiveHourBurnRate(provider), {
            compact: true,
            values: showValues
          }),
          createUsageGauge("7d", provider.seven_day_utilization, formatResetRelative(provider.seven_day_resets_at), {
            compact: true,
            values: showValues
          }),
          createBurnRateGauge("7d Burn", getSevenDayBurnRate(provider), {
            compact: true,
            values: showValues
          })
        );
      }

      return entry;
    }

    function renderCompactEntries() {
      chip.replaceChildren();
      chip.dataset.displayMode = getDisplayMode();
      chip.title = "TwiCC usage";

      if (!currentUsageEntries.length) {
        chip.textContent = "TwiCC --";
        return;
      }

      currentUsageEntries.forEach(([providerKey, usage]) => chip.append(renderCompactProvider(providerKey, usage)));
    }

    function openDisplayMenu(event: MouseEvent) {
      event.preventDefault();
      event.stopPropagation();

      const menu = document.createElement("div");
      menu.className = "webapp-tab-menu twicc-usage-display-menu";
      menu.setAttribute("role", "menu");

      const currentMode = getDisplayMode();
      for (const option of TWICC_TOPBAR_USAGE_DISPLAY_OPTIONS) {
        const item = document.createElement("button");
        item.type = "button";
        item.className = "webapp-tab-menu-item";
        item.setAttribute("role", "menuitemradio");
        item.setAttribute("aria-checked", String(option.value === currentMode));
        item.textContent = option.label;
        item.addEventListener("click", async () => {
          props.globalPluginConfig = {
            ...(props.globalPluginConfig || {}),
            twiccTopbarUsageDisplay: option.value
          };
          props.closeContextMenu?.();
          renderCompactEntries();
          try {
            await globalScope.boatyard?.updateGlobalPluginConfig?.("boatyard.twicc", {
              twiccTopbarUsageDisplay: option.value
            });
          } catch (error) {
            console.error("Could not update Twicc usage display mode:", error);
          }
        });
        menu.append(item);
      }

      if (typeof props.openContextMenu === "function") {
        props.openContextMenu(menu, event);
      } else {
        document.body.append(menu);
      }
      menu.querySelector("button")?.focus();
    }

    chip.addEventListener("contextmenu", openDisplayMenu);

    async function load() {
      try {
        const result = await fetchUsage(props.globalPluginConfig || {});
        currentUsageEntries = Object.entries(result || {})
          .sort(([left], [right]) => left.localeCompare(right));

        renderCompactEntries();
      } catch (error) {
        chip.replaceChildren();
        chip.textContent = "TwiCC ?";
        chip.title = error instanceof Error ? error.message : String(error);
      }
    }

    load();
    const refreshInterval = globalScope.setInterval?.(() => {
      if (!chip.isConnected) {
        globalScope.clearInterval?.(refreshInterval);
        return;
      }

      load();
    }, TWICC_USAGE_REFRESH_MS);

    return chip;
  }

  function registerUsageWidget(ctx: TwiccPluginContext) {
    ctx.widgets.register({
      id: "boatyard.twicc.usage",
      name: "TwiCC Usage",
      title: "TwiCC Usage",
      scopes: ["global", "project", "topbar"],
      category: "Usage",
      status: "experimental",
      defaultVisible: false,
      description: "Shows provider quota utilization from the TwiCC usage RPC.",
      layout: {
        default: { columns: 3, rows: 1 },
        min: { columns: 3, rows: 1 }
      },
      createElement: createUsageWidget,
      createCompact: createCompactUsageWidget
    });
    ctx.widgets.registerAlias("boatyard.twicc.projectUsage", "boatyard.twicc.usage");
  }

  function normalizeSessionFlowItem(value: unknown): TwiccSessionFlowItem | null {
    if (!isRecord(value)) {
      return null;
    }
    const id = String(value.id || "").trim();
    const lane = String(value.lane || "").trim();
    if (!id || !TWICC_SESSION_FLOW_LANES.some((candidate) => candidate.id === lane)) {
      return null;
    }
    const order = value.order === null || value.order === undefined || value.order === ""
      ? undefined
      : normalizeOptionalNumber(value.order);
    return {
      branch: String(value.branch || "").trim(),
      contextUsage: normalizeOptionalNumber(value.contextUsage) || 0,
      id,
      lane: lane as TwiccSessionFlowLane,
      lastActivityAt: String(value.lastActivityAt || "").trim(),
      order: Number.isInteger(order) && Number(order) >= 0 ? order : undefined,
      processState: String(value.processState || "").trim(),
      processStateChangedAt: String(value.processStateChangedAt || "").trim(),
      provider: String(value.provider || "").trim(),
      stale: value.stale === true,
      title: String(value.title || "Untitled session").trim() || "Untitled session",
      totalCost: normalizeOptionalNumber(value.totalCost) || 0,
      userMessageCount: normalizeOptionalNumber(value.userMessageCount) || 0
    };
  }

  function normalizeSessionFlow(value: unknown): TwiccSessionFlowItem[] {
    return Array.isArray(value)
      ? value.map(normalizeSessionFlowItem).filter((session): session is TwiccSessionFlowItem => Boolean(session))
      : [];
  }

  function normalizeCreatedSession(value: unknown): TwiccCreatedSession | null {
    if (!isRecord(value)) {
      return null;
    }
    const sessionId = String(value.sessionId || value.session_id || "").trim();
    if (!sessionId) {
      return null;
    }
    return {
      projectId: String(value.projectId || value.project_id || "").trim(),
      provider: String(value.provider || "").trim(),
      sessionId,
      status: String(value.status || "created").trim() || "created",
      title: String(value.title || "Untitled session").trim() || "Untitled session"
    };
  }

  function getSessionFlowUnreadSignature(session: TwiccSessionFlowItem): string {
    return session.processState === "user_turn"
      ? [session.id, session.processStateChangedAt || session.lastActivityAt || ""].join("\u0000")
      : "";
  }

  function acknowledgeSessionFlowUnread(session: TwiccSessionFlowItem): void {
    const signature = getSessionFlowUnreadSignature(session)
      || retainedSessionUnreadSignatures.get(session.id)
      || "";
    if (signature) {
      acknowledgedSessionUnreadSignatures.set(session.id, signature);
      retainedSessionUnreadSignatures.delete(session.id);
    }
  }

  function getSessionFlowIndicatorState(session: TwiccSessionFlowItem): TwiccSessionFlowIndicatorState {
    if (session.processState === "assistant_turn" || session.processState === "starting") {
      retainedSessionUnreadSignatures.delete(session.id);
      return "working";
    }
    if (session.processState === "awaiting_user_input") {
      retainedSessionUnreadSignatures.delete(session.id);
      return "input";
    }
    const liveUnreadSignature = getSessionFlowUnreadSignature(session);
    if (liveUnreadSignature) {
      if (acknowledgedSessionUnreadSignatures.get(session.id) === liveUnreadSignature) {
        retainedSessionUnreadSignatures.delete(session.id);
      } else {
        retainedSessionUnreadSignatures.set(session.id, liveUnreadSignature);
      }
    }
    const unreadSignature = liveUnreadSignature
      || retainedSessionUnreadSignatures.get(session.id)
      || "";
    return unreadSignature
      && acknowledgedSessionUnreadSignatures.get(session.id) !== unreadSignature
      ? "unread"
      : "";
  }

  function getSessionFlowIndicatorLabel(state: TwiccSessionFlowIndicatorState): string {
    if (state === "input") {
      return "TwiCC is waiting for input";
    }
    if (state === "unread") {
      return "Unread TwiCC response";
    }
    return state === "working" ? "TwiCC is working" : "";
  }

  function normalizeSessionCreationOptions(value: unknown): TwiccSessionCreationOptions {
    const source = isRecord(value) ? value : {};
    const branches = Array.isArray(source.branches)
      ? source.branches.flatMap((entry) => {
          if (!isRecord(entry)) {
            return [];
          }
          const name = String(entry.name || "").trim();
          return name ? [{ checkedOut: entry.checkedOut === true, name }] : [];
        })
      : [];
    const worktrees = Array.isArray(source.worktrees)
      ? source.worktrees.flatMap((entry) => {
          if (!isRecord(entry)) {
            return [];
          }
          const worktreePath = String(entry.path || "").trim();
          return worktreePath
            ? [{
                branch: String(entry.branch || "").trim(),
                detached: entry.detached === true,
                path: worktreePath,
                usable: entry.usable !== false
              }]
            : [];
        })
      : [];
    return {
      branches,
      defaultWorktreeBase: String(source.defaultWorktreeBase || "").trim(),
      gitRoot: String(source.gitRoot || "").trim(),
      worktrees
    };
  }

  function getWorktreeFolderName(branch: unknown): string {
    return String(branch || "")
      .trim()
      .replace(/[/\s]+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^[-.]+|[-.]+$/g, "");
  }

  function joinWorktreePath(base: unknown, branch: unknown): string {
    const normalizedBase = String(base || "").replace(/\/+$/g, "");
    const folder = getWorktreeFolderName(branch);
    return normalizedBase && folder ? `${normalizedBase}/${folder}` : normalizedBase;
  }

  function isSupportedPastedImage(file: File): boolean {
    return /^image\/(gif|jpeg|png|webp)$/i.test(file.type);
  }

  function getPastedImageFiles(clipboardData: DataTransfer | null): File[] {
    if (!clipboardData) {
      return [];
    }
    const files = Array.from(clipboardData.files || []).filter(isSupportedPastedImage);
    if (files.length) {
      return files;
    }
    return Array.from(clipboardData.items || []).flatMap((item) => {
      const file = item.kind === "file" ? item.getAsFile() : null;
      return file && isSupportedPastedImage(file) ? [file] : [];
    });
  }

  function getPastedImageExtension(mimeType: string): string {
    return {
      "image/gif": "gif",
      "image/jpeg": "jpg",
      "image/png": "png",
      "image/webp": "webp"
    }[mimeType.toLowerCase()] || "png";
  }

  function readPastedImage(file: File): Promise<TwiccSessionImageAttachment> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.addEventListener("error", () => reject(reader.error || new Error("Could not read the pasted image.")));
      reader.addEventListener("load", () => {
        const dataUrl = typeof reader.result === "string" ? reader.result : "";
        if (!dataUrl.startsWith("data:image/")) {
          reject(new Error("The pasted clipboard item is not an image."));
          return;
        }
        resolve({
          dataUrl,
          name: file.name || `pasted-image.${getPastedImageExtension(file.type)}`
        });
      });
      reader.readAsDataURL(file);
    });
  }

  function formatSessionFlowContextUsage(value: unknown): string {
    const count = Number(value);
    if (!Number.isFinite(count) || count <= 0) {
      return "";
    }
    if (count >= 1000000) {
      return `${(count / 1000000).toFixed(1)}m`;
    }
    if (count >= 1000) {
      return `${Math.round(count / 1000)}k`;
    }
    return String(Math.round(count));
  }

  function formatSessionFlowCost(value: unknown): string {
    const cost = Number(value);
    return Number.isFinite(cost) ? `$${cost.toFixed(2)}` : "$0.00";
  }

  function formatSessionFlowTime(value: unknown): string {
    const date = new Date(String(value || ""));
    if (Number.isNaN(date.getTime())) {
      return "";
    }
    const now = new Date();
    return date.toDateString() === now.toDateString()
      ? date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
      : date.toLocaleDateString([], { month: "short", day: "numeric" });
  }

  function getSessionFlowProjectReference(project: TwiccProject, options: TwiccPluginOptions): string {
    return String(project.sourcePath || "").trim()
      || getProjectIdFromUrl(options.pluginConfig?.twiccProjectUrl);
  }

  function createEmptySessionCreationDraft(): TwiccSessionCreationDraft {
    return {
      attachments: [],
      attachmentsLoading: 0,
      branch: "",
      path: "",
      pathEdited: false,
      prompt: "",
      startFrom: "",
      title: "",
      usePier: false,
      worktreeMode: "new"
    };
  }

  function getSessionCreationDraftStorageKey(project: TwiccProject, projectReference: unknown): string {
    const projectId = String(project.id || project.sourcePath || projectReference || "default").trim() || "default";
    return `${TWICC_SESSION_CREATION_DRAFT_STORAGE_PREFIX}${encodeURIComponent(projectId)}`;
  }

  function normalizeStoredSessionCreationDraft(value: unknown): TwiccStoredSessionCreationDraft | null {
    if (!isRecord(value) || value.version !== 1) {
      return null;
    }
    const mode = value.mode === "direct" || value.mode === "worktree" ? value.mode : "";
    if (!mode) {
      return null;
    }
    return {
      branch: String(value.branch || ""),
      mode,
      path: String(value.path || ""),
      pathEdited: value.pathEdited === true,
      prompt: String(value.prompt || ""),
      startFrom: String(value.startFrom || ""),
      title: String(value.title || ""),
      version: 1,
      worktreeMode: value.worktreeMode === "existing" ? "existing" : "new"
    };
  }

  function readSessionCreationDraft(storageKey: string): TwiccCachedSessionCreationDraft | null {
    const cached = sessionCreationDraftCache.get(storageKey);
    if (cached) {
      return {
        draft: {
          ...cached.draft,
          attachments: [...cached.draft.attachments],
          attachmentsLoading: 0,
          usePier: false
        },
        mode: cached.mode
      };
    }
    try {
      const stored = normalizeStoredSessionCreationDraft(JSON.parse(
        globalScope.localStorage?.getItem(storageKey) || "null"
      ));
      if (!stored) {
        return null;
      }
      return {
        draft: {
          ...createEmptySessionCreationDraft(),
          branch: stored.branch,
          path: stored.path,
          pathEdited: stored.pathEdited,
          prompt: stored.prompt,
          startFrom: stored.startFrom,
          title: stored.title,
          worktreeMode: stored.worktreeMode
        },
        mode: stored.mode
      };
    } catch {
      return null;
    }
  }

  function persistSessionCreationDraft(
    storageKey: string,
    mode: TwiccSessionComposerMode,
    draft: TwiccSessionCreationDraft
  ): void {
    if (!mode) {
      return;
    }
    sessionCreationDraftCache.set(storageKey, {
      draft: {
        ...draft,
        attachments: [...draft.attachments],
        attachmentsLoading: 0
      },
      mode
    });
    const stored: TwiccStoredSessionCreationDraft = {
      branch: draft.branch,
      mode,
      path: draft.path,
      pathEdited: draft.pathEdited,
      prompt: draft.prompt,
      startFrom: draft.startFrom,
      title: draft.title,
      version: 1,
      worktreeMode: draft.worktreeMode
    };
    try {
      globalScope.localStorage?.setItem(storageKey, JSON.stringify(stored));
    } catch {
      // The in-memory copy still preserves the draft while Boatyard remains open.
    }
  }

  function clearSessionCreationDraft(storageKey: string): void {
    sessionCreationDraftCache.delete(storageKey);
    try {
      globalScope.localStorage?.removeItem(storageKey);
    } catch {
      // The in-memory draft has still been cleared.
    }
  }

  function getSessionFlowOrientationStorageKey(project: TwiccProject, paneId: unknown): string {
    const projectId = String(project.id || project.sourcePath || "default").trim() || "default";
    const normalizedPaneId = String(paneId || "default").trim() || "default";
    return [
      TWICC_SESSION_FLOW_ORIENTATION_STORAGE_PREFIX,
      encodeURIComponent(projectId),
      ":",
      encodeURIComponent(normalizedPaneId)
    ].join("");
  }

  function readSessionFlowOrientation(project: TwiccProject, paneId: unknown): TwiccSessionFlowOrientation {
    try {
      return globalScope.localStorage?.getItem(getSessionFlowOrientationStorageKey(project, paneId)) === "horizontal"
        ? "horizontal"
        : "vertical";
    } catch {
      return "vertical";
    }
  }

  function persistSessionFlowOrientation(
    project: TwiccProject,
    paneId: unknown,
    orientation: TwiccSessionFlowOrientation
  ): void {
    try {
      globalScope.localStorage?.setItem(getSessionFlowOrientationStorageKey(project, paneId), orientation);
    } catch {
      // Keep the in-memory layout when browser storage is unavailable.
    }
  }

  function createSessionFlowSurface(
    project: TwiccProject,
    props: TwiccPluginOptions = {},
    initialOrientation: TwiccSessionFlowOrientation = "vertical"
  ): TwiccSessionFlowSurface {
    const widget = document.createElement("article") as TwiccSessionFlowSurface;
    const surfaceId = ++nextSessionFlowSurfaceId;
    widget.className = "widget-card twicc-session-flow-widget";
    widget.dataset.orientation = initialOrientation;
    const search = document.createElement("input");
    search.className = "twicc-session-flow-search";
    search.type = "search";
    search.placeholder = "Search title or branch…";
    search.setAttribute("aria-label", "Search sessions by title or branch");
    const board = document.createElement("div");
    board.className = "twicc-session-flow-board";
    const message = document.createElement("p");
    message.className = "twicc-session-flow-message";
    message.textContent = "Loading TwiCC sessions…";
    const archiveDropzone = document.createElement("div");
    archiveDropzone.className = "twicc-session-flow-archive-dropzone";
    archiveDropzone.hidden = true;
    archiveDropzone.setAttribute("role", "region");
    archiveDropzone.setAttribute("aria-label", "Archive session drop zone");
    const archiveIcon = document.createElement("span");
    archiveIcon.className = "twicc-session-flow-archive-icon";
    archiveIcon.textContent = "↓";
    archiveIcon.setAttribute("aria-hidden", "true");
    const archiveCopy = document.createElement("span");
    const archiveTitle = document.createElement("strong");
    archiveTitle.textContent = "Archive session";
    const archiveHint = document.createElement("small");
    archiveHint.textContent = "Stops its agent and removes it from this board";
    archiveCopy.append(archiveTitle, archiveHint);
    archiveDropzone.append(archiveIcon, archiveCopy);
    widget.append(search, board, message, archiveDropzone);

    const projectReference = getSessionFlowProjectReference(project, props);
    const creationDraftStorageKey = getSessionCreationDraftStorageKey(project, projectReference);
    const restoredCreation = readSessionCreationDraft(creationDraftStorageKey);
    const twiccWebAppState = props.getProjectWebAppState?.("twicc-plugin");
    const twiccWebAppKey = String(twiccWebAppState?.key || "");
    let activeSessionId = getSessionIdFromUrl(twiccWebAppState?.url);
    let sessions: TwiccSessionFlowItem[] = [];
    let olderSessionsExpanded = false;
    let searchQuery = "";
    let disposed = false;
    let loading = false;
    let reconciliationRequested = false;
    let hasLoaded = false;
    let refreshRevision = 0;
    let renderPending = false;
    let moveQueue = Promise.resolve();
    let pendingMoves = 0;
    let moveFailed = false;
    const pendingCreatedSessions = new Map<string, { createdAt: number; item: TwiccSessionFlowItem }>();
    let draggedSessionId = "";
    let draggedSessionGhostHeight = 0;
    let draggedSessionCenterOffset = { x: 0, y: 0 };
    let sessionInsertionTarget: TwiccSessionFlowInsertionTarget | null = null;
    let sessionInsertionPlaceholder: HTMLElement | null = null;
    let archiveAllDialog: HTMLDialogElement | null = null;
    let moveMenu: HTMLElement | null = null;
    const selectedSessionIds = new Set<string>();
    let selectionAnchorId = "";
    let pendingOpenTimer: number | null = null;
    let dragScrollFrame: number | null = null;
    let dragPointer: { clientX: number; clientY: number } | null = null;
    let wasConnected = false;
    let editingSessionId = "";
    let editingSessionDraft = "";
    let renamingSessionId = "";
    let composerMode: TwiccSessionComposerMode = restoredCreation?.mode || "";
    let creationOptions: TwiccSessionCreationOptions | null = null;
    let creationOptionsLoading = composerMode === "worktree";
    let creationError = "";
    let pierAvailable = false;
    let pierWorktreePattern = "";
    let creationRequestId = 0;
    let creationDraft = restoredCreation?.draft || createEmptySessionCreationDraft();

    function matchesSearch(session: TwiccSessionFlowItem): boolean {
      return !searchQuery || session.title.toLowerCase().includes(searchQuery)
        || Boolean(session.branch?.toLowerCase().includes(searchQuery));
    }

    function updateSearch(): void {
      cancelPendingOpen();
      closeMoveMenu();
      searchQuery = search.value.trim().toLowerCase();
      render(false);
    }

    search.addEventListener("input", updateSearch);
    search.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        search.value = "";
        updateSearch();
      }
    });

    function persistCreationDraft(): void {
      persistSessionCreationDraft(creationDraftStorageKey, composerMode, creationDraft);
    }

    function isAlive(): boolean {
      if (disposed) {
        return false;
      }
      if (widget.isConnected) {
        wasConnected = true;
      }
      return !wasConnected || widget.isConnected;
    }

    function closeMoveMenu(): void {
      document.removeEventListener("pointerdown", dismissMoveMenu, true);
      document.removeEventListener("contextmenu", dismissMoveMenu, true);
      moveMenu?.remove();
      moveMenu = null;
      if (renderPending) {
        render();
      }
      if (reconciliationRequested) {
        void load(true);
      }
    }

    function dismissMoveMenu(event: Event): void {
      if (!moveMenu?.contains(event.target as Node)) {
        closeMoveMenu();
      }
    }

    function cancelPendingOpen(): void {
      if (pendingOpenTimer !== null) {
        globalScope.clearTimeout(pendingOpenTimer);
        pendingOpenTimer = null;
      }
    }

    function syncSelection(): void {
      const existingIds = new Set(sessions.filter(matchesSearch).map((session) => session.id));
      for (const id of selectedSessionIds) {
        if (!existingIds.has(id)) {
          selectedSessionIds.delete(id);
        }
      }
      if (!existingIds.has(selectionAnchorId)) {
        selectionAnchorId = "";
      }
      widget.querySelectorAll<HTMLElement>(".twicc-session-flow-card").forEach((card) => {
        const selected = selectedSessionIds.has(card.dataset.sessionId || "");
        card.classList.toggle("selected", selected);
        card.setAttribute("aria-selected", String(selected));
      });
    }

    function selectSession(sessionId: string, event: MouseEvent): void {
      cancelPendingOpen();
      closeMoveMenu();
      if (event.shiftKey) {
        const visibleIds = [...widget.querySelectorAll<HTMLElement>(".twicc-session-flow-card")]
          .filter((card) => card.getClientRects().length)
          .map((card) => card.dataset.sessionId || "");
        const anchorIndex = visibleIds.indexOf(selectionAnchorId);
        const endIndex = visibleIds.indexOf(sessionId);
        if (!event.ctrlKey && !event.metaKey) {
          selectedSessionIds.clear();
        }
        if (anchorIndex >= 0 && endIndex >= 0) {
          for (const id of visibleIds.slice(Math.min(anchorIndex, endIndex), Math.max(anchorIndex, endIndex) + 1)) {
            selectedSessionIds.add(id);
          }
        } else {
          selectedSessionIds.add(sessionId);
          selectionAnchorId = sessionId;
        }
      } else {
        if (selectedSessionIds.has(sessionId)) {
          selectedSessionIds.delete(sessionId);
        } else {
          selectedSessionIds.add(sessionId);
        }
        selectionAnchorId = sessionId;
      }
      syncSelection();
    }

    function handleSelectionKeydown(event: KeyboardEvent): void {
      if (event.key === "Escape") {
        cancelPendingOpen();
        closeMoveMenu();
        selectedSessionIds.clear();
        syncSelection();
      }
    }

    widget.addEventListener("keydown", handleSelectionKeydown);

    function hideSessionInsertionPlaceholder(): void {
      sessionInsertionTarget = null;
      sessionInsertionPlaceholder?.remove();
      widget.querySelectorAll<HTMLElement>(".twicc-session-flow-empty[hidden]")
        .forEach((element) => {
          element.hidden = false;
        });
    }

    function clearSessionInsertionPlaceholder(): void {
      hideSessionInsertionPlaceholder();
      sessionInsertionPlaceholder = null;
    }

    function resetDragState(): void {
      stopDragScroll();
      draggedSessionId = "";
      draggedSessionGhostHeight = 0;
      draggedSessionCenterOffset = { x: 0, y: 0 };
      clearSessionInsertionPlaceholder();
      delete widget.dataset.dragging;
      archiveDropzone.hidden = true;
      archiveDropzone.classList.remove("drop-target");
      widget.querySelectorAll(".drop-target").forEach((element) => element.classList.remove("drop-target"));
      if (renderPending) {
        render();
      }
      if (reconciliationRequested) {
        void load(true);
      }
    }

    function beginDrag(
      sessionId: string,
      card: HTMLElement,
      event: DragEvent,
      pointerOffset: { x: number; y: number } | null
    ): void {
      refreshRevision += 1;
      const rect = card.getBoundingClientRect();
      draggedSessionId = sessionId;
      draggedSessionGhostHeight = rect.height;
      const offsetX = Math.round(pointerOffset?.x ?? event.clientX - rect.left);
      const offsetY = Math.round(pointerOffset?.y ?? event.clientY - rect.top);
      draggedSessionCenterOffset = {
        x: rect.width / 2 - offsetX,
        y: rect.height / 2 - offsetY
      };
      event.dataTransfer?.setDragImage(card, offsetX, offsetY);
      widget.dataset.dragging = "true";
      archiveDropzone.hidden = false;
    }

    function syncActiveSession(url: unknown): void {
      const sessionId = getSessionIdFromUrl(url);
      if (sessionId === activeSessionId) {
        return;
      }
      activeSessionId = sessionId;
      if (editingSessionId || renamingSessionId) {
        return;
      }
      render();
    }

    function handleWebAppUrlChanged(event: Event): void {
      const detail = (event as CustomEvent<{ key?: unknown; url?: unknown }>).detail || {};
      const key = String(detail.key || "");
      if (twiccWebAppKey ? key !== twiccWebAppKey : !key.endsWith(":twicc-plugin")) {
        return;
      }
      syncActiveSession(detail.url);
    }

    function getSessionUrl(sessionId: string): string {
      return resolveSessionUrl(project, sessionId, props);
    }

    function getCreatedSessionUrl(created: TwiccCreatedSession): string {
      return resolveSessionUrlForProjectId(created.projectId, created.sessionId, props)
        || getSessionUrl(created.sessionId);
    }

    function mergePendingCreatedSessions(loadedSessions: TwiccSessionFlowItem[]): TwiccSessionFlowItem[] {
      const loadedIds = new Set(loadedSessions.map((session) => session.id));
      const now = Date.now();
      for (const [sessionId, pending] of pendingCreatedSessions) {
        if (loadedIds.has(sessionId) || now - pending.createdAt >= TWICC_SESSION_FLOW_OPTIMISTIC_TTL_MS) {
          pendingCreatedSessions.delete(sessionId);
        }
      }
      const pending = [...pendingCreatedSessions.values()]
        .sort((left, right) => right.createdAt - left.createdAt)
        .map((entry) => entry.item);
      return props.globalPluginConfig?.twiccSessionFlowNewSessionPosition === "bottom"
        ? [...loadedSessions, ...pending.reverse()] : [...pending, ...loadedSessions];
    }

    function getOrderedLaneSessions(lane: TwiccSessionFlowLane): TwiccSessionFlowItem[] {
      // The service supplies the stable creator/user order. Optimistic moves
      // update the sessions array in that same order until the next refresh.
      return sessions
        .filter((session) => session.lane === lane);
    }

    function getSessionInsertionTarget(
      list: HTMLElement,
      centerY: number,
      lane: TwiccSessionFlowLane
    ): TwiccSessionFlowInsertionTarget {
      const preview = sessionInsertionPlaceholder?.parentElement === list ? sessionInsertionPlaceholder : null;
      const previewRect = preview?.getBoundingClientRect();
      if (previewRect && sessionInsertionTarget?.lane === lane
        && centerY >= previewRect.top && centerY <= previewRect.bottom) {
        return sessionInsertionTarget;
      }
      const cards = [...list.querySelectorAll<HTMLElement>(".twicc-session-flow-card")]
        .filter((card) => card.getClientRects().length > 0);
      const halfHeight = draggedSessionGhostHeight / 2;
      const rowGap = Number.parseFloat(getComputedStyle(list).rowGap) || 0;
      // Subtract the preview's contribution without detaching the browser's
      // current native drop target or changing scroll bounds while measuring.
      const previewShift = (node: Element): number => preview && previewRect
        && (preview.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING)
        ? previewRect.height + rowGap : 0;
      const lastChild = [...list.children]
        .filter((child) => child !== preview && child.getClientRects().length).at(-1);
      const endTop = lastChild
        ? lastChild.getBoundingClientRect().bottom - previewShift(lastChild) + rowGap
        : list.getBoundingClientRect().top;
      let closestDistance = Math.abs(centerY - (endTop + halfHeight));
      let target: TwiccSessionFlowInsertionTarget = {
        beforeNode: null,
        beforeSessionId: null,
        lane
      };
      for (const [index, card] of cards.entries()) {
        const rect = card.getBoundingClientRect();
        // Compare the centers of the actual insertion slots, not the centers
        // of cards that will be pushed down by the new full-height preview.
        const distance = Math.abs(centerY - (rect.top - previewShift(card) + halfHeight));
        if (distance < closestDistance) {
          closestDistance = distance;
          target = {
            beforeNode: card,
            // The faded source still occupies its slot. Reserving that slot
            // keeps the existing order instead of trying to insert before itself.
            beforeSessionId: card.dataset.sessionId === draggedSessionId
              ? cards[index + 1]?.dataset.sessionId || null
              : card.dataset.sessionId || null,
            lane
          };
        }
      }
      return target;
    }

    function ensureSessionInsertionPlaceholder(): HTMLElement {
      if (sessionInsertionPlaceholder) {
        return sessionInsertionPlaceholder;
      }
      const placeholder = document.createElement("div");
      placeholder.className = "twicc-session-flow-insertion-placeholder";
      placeholder.setAttribute("aria-hidden", "true");
      sessionInsertionPlaceholder = placeholder;
      return placeholder;
    }

    function updateSessionInsertionPlaceholder(
      list: HTMLElement,
      centerY: number,
      lane: TwiccSessionFlowLane
    ): void {
      sessionInsertionTarget = getSessionInsertionTarget(list, centerY, lane);
      const placeholder = ensureSessionInsertionPlaceholder();
      placeholder.style.height = `${Math.max(0, Math.round(draggedSessionGhostHeight))}px`;
      widget.querySelectorAll<HTMLElement>(".twicc-session-flow-empty[hidden]")
        .forEach((element) => {
          element.hidden = false;
        });
      const empty = list.querySelector<HTMLElement>(".twicc-session-flow-empty");
      if (empty) {
        empty.hidden = true;
      }
      if (placeholder.parentElement !== list || placeholder.nextSibling !== sessionInsertionTarget.beforeNode) {
        list.insertBefore(placeholder, sessionInsertionTarget.beforeNode);
      }
    }

    widget.setOrientation = (orientation) => {
      widget.dataset.orientation = orientation;
    };

    function openSessionUrl(url: string): void {
      if (typeof globalScope.BoatyardPaneNavigation?.openProjectWebAppInPage === "function") {
        globalScope.BoatyardPaneNavigation.openProjectWebAppInPage(
          String(project.id || ""),
          "twicc-plugin",
          url
        );
      } else if (typeof props.openProjectWebApp === "function") {
        props.openProjectWebApp("twicc-plugin", url);
      } else {
        globalScope.boatyard?.openExternal?.(url);
      }
    }

    function openSession(sessionId: string): void {
      if (sessionId === activeSessionId) {
        return;
      }
      const url = getSessionUrl(sessionId);
      if (url) {
        openSessionUrl(url);
      }
    }

    function openCreatedSession(created: TwiccCreatedSession): void {
      const url = getCreatedSessionUrl(created);
      if (url) {
        openSessionUrl(url);
      }
    }

    function focusSessionTitleEditor(): void {
      globalScope.queueMicrotask?.(() => {
        const input = widget.querySelector<HTMLInputElement>(".twicc-session-flow-title-input");
        input?.focus();
        input?.select();
      });
    }

    function startSessionTitleEditing(session: TwiccSessionFlowItem): void {
      if (
        renamingSessionId
        || widget.dataset.moving === "true"
        || widget.dataset.archiving === "true"
      ) {
        return;
      }
      editingSessionId = session.id;
      editingSessionDraft = session.title;
      message.hidden = true;
      message.textContent = "";
      render();
      focusSessionTitleEditor();
    }

    function cancelSessionTitleEditing(sessionId: string): void {
      if (editingSessionId !== sessionId || renamingSessionId === sessionId) {
        return;
      }
      editingSessionId = "";
      editingSessionDraft = "";
      render();
    }

    async function saveSessionTitle(session: TwiccSessionFlowItem, input: HTMLInputElement): Promise<void> {
      if (editingSessionId !== session.id || renamingSessionId) {
        return;
      }
      const nextTitle = editingSessionDraft.trim();
      if (!nextTitle) {
        message.hidden = false;
        message.textContent = "Session title is required.";
        input.setAttribute("aria-invalid", "true");
        globalScope.queueMicrotask?.(() => input.focus());
        return;
      }
      if (nextTitle === session.title) {
        cancelSessionTitleEditing(session.id);
        return;
      }

      renamingSessionId = session.id;
      widget.dataset.renaming = "true";
      input.disabled = true;
      input.removeAttribute("aria-invalid");
      try {
        await invokePlugin("renameSession", {
          globalConfig: props.globalPluginConfig || {},
          sessionId: session.id,
          title: nextTitle
        });
        sessions = sessions.map((candidate) => candidate.id === session.id
          ? { ...candidate, title: nextTitle }
          : candidate);
        const pendingSession = pendingCreatedSessions.get(session.id);
        if (pendingSession) {
          pendingSession.item = { ...pendingSession.item, title: nextTitle };
        }
        editingSessionId = "";
        editingSessionDraft = "";
        message.hidden = true;
        message.textContent = "";
        render();
      } catch (error) {
        message.hidden = false;
        message.textContent = error instanceof Error ? error.message : String(error);
        renamingSessionId = "";
        delete widget.dataset.renaming;
        render();
        const currentInput = widget.querySelector<HTMLInputElement>(".twicc-session-flow-title-input");
        currentInput?.setAttribute("aria-invalid", "true");
        focusSessionTitleEditor();
      } finally {
        if (renamingSessionId === session.id) {
          renamingSessionId = "";
          delete widget.dataset.renaming;
        }
      }
    }

    function resetCreationDraft(mode: TwiccSessionComposerMode): void {
      composerMode = mode;
      creationError = "";
      creationDraft = createEmptySessionCreationDraft();
      persistCreationDraft();
    }

    function focusCreationComposer(): void {
      globalScope.queueMicrotask?.(() => {
        widget.querySelector<HTMLInputElement>(".twicc-session-flow-composer input")?.focus();
      });
    }

    function openDirectComposer(): void {
      resetCreationDraft("direct");
      creationOptions = null;
      creationOptionsLoading = false;
      pierAvailable = false;
      pierWorktreePattern = "";
      creationRequestId += 1;
      render();
      focusCreationComposer();
    }

    async function loadWorktreeCreationOptions(): Promise<void> {
      creationOptions = null;
      creationOptionsLoading = true;
      pierAvailable = false;
      pierWorktreePattern = "";
      const requestId = ++creationRequestId;
      render();

      try {
        const pierService = registry.getService<PierSessionFlowService>("boatyard.pier");
        const [rawOptions, pierAvailability] = await Promise.all([
          invokePlugin("sessionCreationOptions", {
            sourcePath: project.sourcePath || ""
          }),
          typeof pierService?.getProjectAvailability === "function"
            ? pierService.getProjectAvailability(project).catch(() => ({ available: false, worktreePattern: "" }))
            : Promise.resolve({ available: false, worktreePattern: "" })
        ]);
        if (requestId !== creationRequestId || composerMode !== "worktree") {
          return;
        }
        creationOptions = normalizeSessionCreationOptions(rawOptions);
        pierAvailable = pierAvailability.available && Boolean(pierService);
        pierWorktreePattern = pierAvailability.worktreePattern;
        creationDraft.usePier = pierAvailable;
        if (creationDraft.worktreeMode === "new" && !creationDraft.pathEdited) {
          creationDraft.path = joinWorktreePath(creationOptions.defaultWorktreeBase, creationDraft.branch);
        }
        persistCreationDraft();
      } catch (error) {
        if (requestId === creationRequestId && composerMode === "worktree") {
          creationError = error instanceof Error ? error.message : String(error);
        }
      } finally {
        if (requestId === creationRequestId && composerMode === "worktree") {
          creationOptionsLoading = false;
          render();
          focusCreationComposer();
        }
      }
    }

    async function openWorktreeComposer(): Promise<void> {
      resetCreationDraft("worktree");
      await loadWorktreeCreationOptions();
    }

    function closeCreationComposer(): void {
      creationRequestId += 1;
      clearSessionCreationDraft(creationDraftStorageKey);
      composerMode = "";
      creationOptionsLoading = false;
      creationError = "";
      delete widget.dataset.creating;
      render();
    }

    async function moveSessions(
      sessionIds: string[],
      lane: TwiccSessionFlowLane,
      beforeSessionId: string | null = null
    ): Promise<void> {
      if (!isAlive() || moveFailed || widget.dataset.archiving === "true") {
        return;
      }
      // Accept every user intent, but persist one complete lane at a time.
      // Recompute each move from the result of the preceding move.
      refreshRevision += 1;
      pendingMoves += 1;
      widget.dataset.moving = "true";
      widget.setAttribute("aria-busy", "true");
      const operation = moveQueue.then(() => performMove(sessionIds, lane, beforeSessionId));
      moveQueue = operation.catch(() => {});
      try {
        await operation;
      } finally {
        pendingMoves -= 1;
        if (pendingMoves === 0) {
          delete widget.dataset.moving;
          widget.setAttribute("aria-busy", "false");
          render();
          // A lane reorder can fail after some sessions were already written.
          // Read back authority instead of leaving the optimistic rollback displayed.
          void load(true);
        }
      }
    }

    async function performMove(
      sessionIds: string[],
      lane: TwiccSessionFlowLane,
      beforeSessionId: string | null
    ): Promise<void> {
      const movingIds = new Set(sessionIds);
      const movingSessions = sessionIds
        .map((id) => sessions.find((candidate) => candidate.id === id))
        .filter((session): session is TwiccSessionFlowItem => Boolean(session));
      if (!movingSessions.length || !isAlive() || moveFailed) {
        return;
      }
      const previousSessions = sessions;
      const previousTargetIds = getOrderedLaneSessions(lane).map((candidate) => candidate.id);
      const targetSessions = getOrderedLaneSessions(lane).filter((candidate) => !movingIds.has(candidate.id));
      const insertionIndex = beforeSessionId
        ? targetSessions.findIndex((candidate) => candidate.id === beforeSessionId)
        : targetSessions.length;
      const normalizedInsertionIndex = insertionIndex >= 0 ? insertionIndex : targetSessions.length;
      targetSessions.splice(normalizedInsertionIndex, 0,
        ...movingSessions.map((session) => ({ ...session, lane })));
      // Freeze the full target lane so later activity updates cannot disturb the chosen order.
      const nextTargetSessions = targetSessions.map((candidate, order) => ({
        ...candidate,
        order
      }));
      const nextTargetIds = nextTargetSessions.map((candidate) => candidate.id);
      if (
        movingSessions.every((session) => session.lane === lane)
        && previousTargetIds.length === nextTargetIds.length
        && previousTargetIds.every((id, index) => id === nextTargetIds[index])
      ) {
        return;
      }
      const previousPendingItems = new Map<string, TwiccSessionFlowItem>();
      for (const session of nextTargetSessions) {
        const pending = pendingCreatedSessions.get(session.id);
        if (pending) {
          previousPendingItems.set(session.id, pending.item);
          pending.item = session;
        }
      }
      sessions = previousSessions
        .filter((candidate) => !movingIds.has(candidate.id) && candidate.lane !== lane)
        .concat(nextTargetSessions);
      render();
      message.hidden = false;
      message.textContent = "Saving session moves…";
      try {
        await invokePlugin("reorderSessionFlow", {
          globalConfig: props.globalPluginConfig || {},
          lane,
          sessionIds: nextTargetIds
        });
        message.hidden = true;
        message.textContent = "";
      } catch (error) {
        // Do not run queued lane rewrites against an uncertain partial result.
        moveFailed = true;
        sessions = previousSessions;
        for (const [id, item] of previousPendingItems) {
          const pending = pendingCreatedSessions.get(id);
          if (pending) {
            pending.item = item;
          }
        }
        message.hidden = false;
        message.textContent = `Could not save all session moves: ${error instanceof Error ? error.message : String(error)}`;
        render();
      }
    }

    async function archiveSessions(sessionIds: string[]): Promise<TwiccSessionArchiveResult> {
      const requestedIds = [...new Set(sessionIds)];
      const targets = requestedIds
        .map((sessionId) => sessions.find((candidate) => candidate.id === sessionId))
        .filter((session): session is TwiccSessionFlowItem => Boolean(session));
      if (!targets.length) {
        return { archivedCount: 0, failures: [] };
      }
      if (widget.dataset.archiving === "true" || widget.dataset.moving === "true") {
        return { archivedCount: 0, failures: ["Another session update is already in progress."] };
      }

      widget.dataset.archiving = "true";
      resetDragState();
      const failures: string[] = [];
      let archivedCount = 0;
      const showProgress = (completed: number): void => {
        message.hidden = false;
        message.textContent = `Archiving sessions… ${completed} / ${targets.length}`;
      };
      render();
      showProgress(0);
      try {
        for (const [index, session] of targets.entries()) {
          try {
            await invokePlugin("archiveSession", {
              globalConfig: props.globalPluginConfig || {},
              sessionId: session.id
            });
            sessions = sessions.filter((candidate) => candidate.id !== session.id);
            pendingCreatedSessions.delete(session.id);
            archivedCount += 1;
          } catch (error) {
            const detail = error instanceof Error ? error.message : String(error);
            failures.push(`${session.title}: ${detail}`);
          }
          render();
          showProgress(index + 1);
        }
      } finally {
        delete widget.dataset.archiving;
      }
      render();
      message.hidden = false;
      message.textContent = failures.length
        ? `${archivedCount} archived; ${failures.length} failed. ${failures[0]}`
        : `Archived ${archivedCount} ${archivedCount === 1 ? "session" : "sessions"}.${sessions.length ? "" : " No current TwiCC sessions."}`;
      return { archivedCount, failures };
    }

    async function archiveSession(sessionId: string): Promise<void> {
      const result = await archiveSessions([sessionId]);
      if (result.failures.length) {
        message.hidden = false;
        message.textContent = result.failures[0];
      }
    }

    function openArchiveAllDialog(target?: { ids: () => string[]; label: string }): void {
      if (archiveAllDialog) {
        archiveAllDialog.focus();
        return;
      }

      const dialog = document.createElement("dialog");
      dialog.className = "plugin-settings-dialog twicc-session-flow-archive-dialog";
      archiveAllDialog = dialog;

      const form = document.createElement("form");
      form.className = "plugin-settings-dialog-panel danger-zone";
      const header = document.createElement("header");
      header.className = "plugin-settings-dialog-header";
      const title = document.createElement("h3");
      title.textContent = target ? "Archive older sessions" : searchQuery ? "Archive matching done sessions" : "Archive all done sessions";
      const closeButton = document.createElement("button");
      closeButton.className = "icon-button";
      closeButton.type = "button";
      closeButton.title = "Close";
      closeButton.setAttribute("aria-label", "Close");
      closeButton.textContent = "X";
      closeButton.addEventListener("click", () => dialog.close());
      header.append(title, closeButton);

      const confirmation = document.createElement("div");
      confirmation.className = "danger-confirmation";
      const copy = document.createElement("p");
      confirmation.append(copy);
      const actions = document.createElement("div");
      actions.className = "form-actions";
      const cancelButton = document.createElement("button");
      cancelButton.className = "secondary-button";
      cancelButton.type = "button";
      cancelButton.textContent = "Cancel";
      cancelButton.addEventListener("click", () => dialog.close());
      const submitButton = document.createElement("button");
      submitButton.className = "danger-button";
      submitButton.type = "submit";
      submitButton.textContent = "Archive all";
      actions.append(cancelButton, submitButton);

      function updateConfirmation(): string[] {
        const targetSessionIds = target ? target.ids() : getOrderedLaneSessions("done").filter(matchesSearch).map((session) => session.id);
        const count = targetSessionIds.length;
        copy.textContent = count
          ? `Archive all ${count}${searchQuery ? " matching" : ""} ${count === 1 ? "session" : "sessions"} in ${target?.label || "Done"}? This stops any running agents and removes ${count === 1 ? "it" : "them"} from this board.`
          : `There are no sessions left to archive in ${target?.label || "Done"}.`;
        submitButton.disabled = count === 0;
        return targetSessionIds;
      }

      form.append(header, confirmation, actions);
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        const sessionIds = updateConfirmation();
        dialog.close();
        if (!sessionIds.length) {
          return;
        }
        void archiveSessions(sessionIds).catch((archiveError) => {
          message.hidden = false;
          message.textContent = archiveError instanceof Error ? archiveError.message : String(archiveError);
        });
      });
      dialog.addEventListener("close", () => {
        if (archiveAllDialog === dialog) {
          archiveAllDialog = null;
        }
        dialog.remove();
      });
      dialog.append(form);
      updateConfirmation();

      if (typeof globalScope.BoatyardOverlayDialog?.show === "function") {
        void globalScope.BoatyardOverlayDialog.show(dialog, {
          freeze: "overlap",
          freezeMargin: 16,
          removeOnClose: true
        }).then((shown) => {
          if (shown) {
            submitButton.focus();
          } else {
            if (archiveAllDialog === dialog) {
              archiveAllDialog = null;
            }
            dialog.remove();
          }
        });
      } else {
        document.body.append(dialog);
        dialog.showModal();
        globalScope.requestAnimationFrame?.(() => submitButton.focus());
      }
    }

    function updateSessionDropTarget(event: { clientX: number; clientY: number }): HTMLElement | null {
      const centerX = event.clientX + draggedSessionCenterOffset.x;
      const centerY = event.clientY + draggedSessionCenterOffset.y;
      // The preview remains the native drop target while the ghost covers it.
      const target = document.elementFromPoint(centerX, centerY)?.closest<HTMLElement>(
        ".twicc-session-flow-lane, .twicc-session-flow-archive-dropzone"
      );
      widget.querySelectorAll(".drop-target").forEach((element) => element.classList.remove("drop-target"));
      if (!target || !widget.contains(target)) {
        hideSessionInsertionPlaceholder();
        return null;
      }
      target.classList.add("drop-target");
      if (target !== archiveDropzone) {
        const lane = target.dataset.lane as TwiccSessionFlowLane;
        const list = target.querySelector<HTMLElement>(".twicc-session-flow-list");
        if (!list) {
          return null;
        }
        updateSessionInsertionPlaceholder(list, centerY, lane);
      } else {
        hideSessionInsertionPlaceholder();
      }
      return target;
    }

    function stopDragScroll(): void {
      if (dragScrollFrame !== null) {
        globalScope.cancelAnimationFrame(dragScrollFrame);
        dragScrollFrame = null;
      }
      dragPointer = null;
    }

    function startDragScroll(event: DragEvent): void {
      dragPointer = { clientX: event.clientX, clientY: event.clientY };
      if (dragScrollFrame !== null) {
        return;
      }
      let previousTime = performance.now();
      const tick = (now: number): void => {
        dragScrollFrame = null;
        if (!draggedSessionId || !dragPointer || !isAlive()) {
          stopDragScroll();
          return;
        }
        const pointer = dragPointer;
        const boardRect = board.getBoundingClientRect();
        const horizontal = widget.dataset.orientation === "horizontal";
        const hit = document.elementFromPoint(pointer.clientX, pointer.clientY);
        const list = hit?.closest<HTMLElement>(".twicc-session-flow-list");
        const containers = horizontal && list && board.contains(list) ? [list, board] : [board];
        const elapsed = Math.min(32, now - previousTime);
        previousTime = now;
        let scrolled = false;
        let canScroll = false;
        for (const container of containers) {
          const rect = container.getBoundingClientRect();
          const left = Math.max(0, rect.left, boardRect.left);
          const right = Math.min(globalScope.innerWidth, rect.right, boardRect.right);
          const top = Math.max(0, rect.top, boardRect.top);
          const bottom = Math.min(globalScope.innerHeight, rect.bottom, boardRect.bottom);
          if (pointer.clientX < left || pointer.clientX > right || pointer.clientY < top || pointer.clientY > bottom) {
            continue;
          }
          const edgeVelocity = (position: number, start: number, end: number): number => {
            const edge = Math.min(48, (end - start) / 3);
            if (edge <= 0) {
              return 0;
            }
            if (position < start + edge) {
              return -(1 - (position - start) / edge);
            }
            return position > end - edge ? 1 - (end - position) / edge : 0;
          };
          const beforeTop = container.scrollTop;
          const beforeLeft = container.scrollLeft;
          // The vertical layout scrolls the whole board; horizontal lanes scroll
          // independently, with the board owning horizontal overflow only.
          if (!horizontal || container !== board) {
            const velocity = edgeVelocity(pointer.clientY, top, bottom);
            canScroll ||= velocity < 0 ? beforeTop > 0
              : velocity > 0 && beforeTop < container.scrollHeight - container.clientHeight;
            container.scrollTop += velocity * elapsed * 0.8;
          }
          if (horizontal && container === board) {
            const velocity = edgeVelocity(pointer.clientX, left, right);
            canScroll ||= velocity < 0 ? beforeLeft > 0
              : velocity > 0 && beforeLeft < container.scrollWidth - container.clientWidth;
            container.scrollLeft += velocity * elapsed * 0.8;
          }
          scrolled ||= container.scrollTop !== beforeTop || container.scrollLeft !== beforeLeft;
        }
        if (scrolled) {
          updateSessionDropTarget(pointer);
        }
        if (canScroll) {
          dragScrollFrame = globalScope.requestAnimationFrame(tick);
        }
      };
      dragScrollFrame = globalScope.requestAnimationFrame(tick);
    }

    function handleDragLeave(event: DragEvent): void {
      if (!event.relatedTarget) {
        stopDragScroll();
      }
    }

    function handleSessionDragHover(event: DragEvent): void {
      if (!draggedSessionId || !isAlive()) {
        return;
      }
      const target = updateSessionDropTarget(event);
      startDragScroll(event);
      event.stopPropagation();
      if (event.dataTransfer) {
        event.dataTransfer.dropEffect = target ? "move" : "none";
      }
      if (target) {
        event.preventDefault();
      }
    }

    function handleSessionDrop(event: DragEvent): void {
      if (!draggedSessionId || !isAlive()) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      // Resolve again at release; the final pointer position may differ from
      // the last dragover. The native event target follows the pointer, not the tile.
      const target = updateSessionDropTarget(event);
      const sessionId = event.dataTransfer?.getData("application/x-twicc-session") || draggedSessionId;
      const insertion = sessionInsertionTarget;
      resetDragState();
      if (target === archiveDropzone) {
        void archiveSession(sessionId);
      } else if (insertion) {
        void moveSessions([sessionId], insertion.lane, insertion.beforeSessionId);
      }
    }

    // Capture across the document so the pointer can remain outside the lane
    // while the center of a tile grabbed near an edge is inside it.
    // Accept a newly entered preview immediately, including when layout moved
    // it under a stationary pointer before the next native dragover arrives.
    document.addEventListener("dragenter", handleSessionDragHover, true);
    document.addEventListener("dragover", handleSessionDragHover, true);
    document.addEventListener("drop", handleSessionDrop, true);
    document.addEventListener("dragleave", handleDragLeave, true);
    document.addEventListener("dragend", stopDragScroll, true);

    function openMoveMenu(event: MouseEvent, session: TwiccSessionFlowItem): void {
      event.preventDefault();
      event.stopPropagation();
      cancelPendingOpen();
      closeMoveMenu();
      if (moveFailed || widget.dataset.archiving === "true") {
        return;
      }
      if (!selectedSessionIds.has(session.id)) {
        selectedSessionIds.clear();
      }
      syncSelection();
      const targets = TWICC_SESSION_FLOW_LANES.flatMap((lane) => getOrderedLaneSessions(lane.id))
        .filter((candidate) => selectedSessionIds.size ? selectedSessionIds.has(candidate.id) : candidate.id === session.id);
      const targetIds = targets.map((candidate) => candidate.id);
      refreshRevision += 1;
      const anchor = event.currentTarget as HTMLElement;
      const menu = document.createElement("div");
      menu.className = "twicc-session-flow-menu";
      menu.setAttribute("role", "menu");
      const label = document.createElement("span");
      label.className = "twicc-session-flow-menu-label";
      label.textContent = targets.length > 1 ? `Move ${targets.length} sessions to` : "Move session to";
      menu.setAttribute("aria-label", label.textContent);
      menu.append(label);

      for (const lane of TWICC_SESSION_FLOW_LANES) {
        const current = targets.every((candidate) => candidate.lane === lane.id);
        const button = document.createElement("button");
        button.type = "button";
        button.setAttribute("role", "menuitem");
        button.setAttribute("aria-current", String(current));
        const dot = document.createElement("span");
        dot.className = `twicc-session-flow-lane-dot ${lane.id}`;
        const copy = document.createElement("span");
        copy.textContent = `${lane.label}${current ? " ✓" : ""}`;
        button.append(dot, copy);
        button.addEventListener("click", () => {
          closeMoveMenu();
          void moveSessions(targetIds, lane.id);
        });
        menu.append(button);
      }
      if (targets.length === 1) {
        const insert = document.createElement("button");
        insert.type = "button";
        insert.setAttribute("role", "menuitem");
        insert.textContent = "Insert link in message";
        insert.addEventListener("click", async () => {
          closeMoveMenu();
          try {
            const inserted = await globalScope.boatyard?.insertTwiccSessionLink?.({
              id: session.id, title: session.title, url: getSessionUrl(session.id)
            });
            message.textContent = inserted ? "" : "Open and focus a TwiCC chat before inserting a session link.";
          } catch { message.textContent = "Could not insert the session link. Try again."; }
        });
        menu.append(insert);
      }

      menu.addEventListener("keydown", (keyEvent) => {
        const buttons = [...menu.querySelectorAll<HTMLButtonElement>("button")];
        const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
        if (keyEvent.key === "Escape") {
          keyEvent.preventDefault();
          closeMoveMenu();
          widget.querySelector<HTMLElement>(`[data-session-id="${session.id}"]`)?.focus();
        } else if (["ArrowDown", "ArrowUp", "Home", "End"].includes(keyEvent.key)) {
          keyEvent.preventDefault();
          const next = keyEvent.key === "Home" ? 0 : keyEvent.key === "End" ? buttons.length - 1
            : (index + (keyEvent.key === "ArrowUp" ? -1 : 1) + buttons.length) % buttons.length;
          buttons[next]?.focus();
        }
      });

      document.body.append(menu);
      const anchorRect = anchor.getBoundingClientRect();
      const menuRect = menu.getBoundingClientRect();
      const atPointer = event.type === "contextmenu" && (event.clientX !== 0 || event.clientY !== 0);
      const left = atPointer ? event.clientX : anchorRect.right - menuRect.width;
      const top = atPointer ? event.clientY : anchorRect.bottom + 4;
      menu.style.left = `${Math.max(8, Math.min(globalScope.innerWidth - menuRect.width - 8, left))}px`;
      menu.style.top = `${Math.max(8, Math.min(globalScope.innerHeight - menuRect.height - 8, top))}px`;
      moveMenu = menu;
      menu.querySelector<HTMLButtonElement>("button")?.focus();
      document.addEventListener("pointerdown", dismissMoveMenu, true);
      document.addEventListener("contextmenu", dismissMoveMenu, true);
    }

    function createComposerField(
      labelText: string,
      control: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement,
      hintText = ""
    ): HTMLElement {
      const label = document.createElement("label");
      label.className = "twicc-session-flow-composer-field";
      const copy = document.createElement("span");
      copy.textContent = labelText;
      label.append(copy, control);
      if (hintText) {
        const hint = document.createElement("small");
        hint.textContent = hintText;
        label.append(hint);
      }
      return label;
    }

    function createSessionFields(): HTMLElement[] {
      const titleInput = document.createElement("input");
      titleInput.type = "text";
      titleInput.maxLength = 200;
      titleInput.placeholder = "Derived from the first message when empty";
      titleInput.value = creationDraft.title;
      titleInput.addEventListener("input", () => {
        creationDraft.title = titleInput.value;
        persistCreationDraft();
      });

      const promptInput = document.createElement("textarea");
      promptInput.required = true;
      promptInput.rows = 4;
      promptInput.placeholder = "What should the agent do?";
      promptInput.value = creationDraft.prompt;
      promptInput.setAttribute("aria-keyshortcuts", "Control+Enter");
      promptInput.addEventListener("input", () => {
        creationDraft.prompt = promptInput.value;
        persistCreationDraft();
      });
      promptInput.addEventListener("keydown", (event) => {
        if (
          event.key === "Enter"
          && event.ctrlKey
          && !event.repeat
          && !event.isComposing
        ) {
          event.preventDefault();
          promptInput.form?.requestSubmit();
        }
      });

      promptInput.addEventListener("paste", (event) => {
        const imageFiles = getPastedImageFiles(event.clipboardData);
        if (!imageFiles.length) {
          return;
        }
        event.preventDefault();
        const draft = creationDraft;
        draft.attachmentsLoading += imageFiles.length;
        creationError = "";
        render();
        void Promise.all(imageFiles.map(readPastedImage))
          .then((attachments) => {
            if (creationDraft === draft && composerMode) {
              draft.attachments.push(...attachments);
              persistCreationDraft();
            }
          })
          .catch((error) => {
            if (creationDraft === draft && composerMode) {
              creationError = error instanceof Error ? error.message : String(error);
            }
          })
          .finally(() => {
            draft.attachmentsLoading = Math.max(0, draft.attachmentsLoading - imageFiles.length);
            if (creationDraft === draft && composerMode) {
              render();
              globalScope.queueMicrotask?.(() => {
                widget.querySelector<HTMLTextAreaElement>(".twicc-session-flow-composer textarea")?.focus();
              });
            }
          });
      });

      const fields = [
        createComposerField("Title (optional)", titleInput),
        createComposerField(
          "First message",
          promptInput,
          "Paste PNG, JPEG, GIF, or WebP images here. Ctrl+Enter creates the session."
        )
      ];
      if (creationDraft.attachments.length) {
        const attachmentList = document.createElement("div");
        attachmentList.className = "twicc-session-flow-attachments";
        attachmentList.setAttribute("role", "list");
        creationDraft.attachments.forEach((attachment, index) => {
          const attachmentItem = document.createElement("div");
          attachmentItem.className = "twicc-session-flow-attachment";
          attachmentItem.setAttribute("role", "listitem");
          const preview = document.createElement("img");
          preview.src = attachment.dataUrl;
          preview.alt = attachment.name;
          const removeButton = document.createElement("button");
          removeButton.type = "button";
          removeButton.className = "twicc-session-flow-remove-attachment";
          removeButton.textContent = "×";
          removeButton.title = `Remove ${attachment.name}`;
          removeButton.setAttribute("aria-label", `Remove ${attachment.name}`);
          removeButton.addEventListener("click", () => {
            creationDraft.attachments.splice(index, 1);
            persistCreationDraft();
            render();
          });
          attachmentItem.append(preview, removeButton);
          attachmentList.append(attachmentItem);
        });
        fields.push(attachmentList);
      }
      if (creationDraft.attachmentsLoading) {
        const loading = document.createElement("small");
        loading.className = "twicc-session-flow-attachment-status";
        loading.setAttribute("role", "status");
        loading.textContent = "Reading pasted images…";
        fields.push(loading);
      }

      return fields;
    }

    function isNewWorktreeBranch(): boolean {
      const branch = creationDraft.branch.trim();
      return Boolean(branch) && !creationOptions?.branches.some((candidate) => candidate.name === branch);
    }

    function getDefaultNewWorktreePath(branch: unknown): string {
      const pierService = registry.getService<PierSessionFlowService>("boatyard.pier");
      if (creationDraft.usePier && typeof pierService?.getDefaultWorktreePath === "function" && String(branch || "").trim()) {
        return pierService.getDefaultWorktreePath(project, branch, {
          globalPluginConfig: pierWorktreePattern ? { pierWorktreePattern } : {}
        });
      }
      return joinWorktreePath(creationOptions?.defaultWorktreeBase, branch);
    }

    function createWorktreeModeTabs(): HTMLElement {
      const tabs = document.createElement("div");
      tabs.className = "twicc-session-flow-composer-tabs";
      tabs.setAttribute("role", "tablist");
      for (const [mode, label] of [["new", "New worktree"], ["existing", "Existing worktree"]] as const) {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = label;
        button.setAttribute("role", "tab");
        button.setAttribute("aria-selected", String(creationDraft.worktreeMode === mode));
        button.addEventListener("click", () => {
          creationDraft.worktreeMode = mode;
          creationDraft.pathEdited = false;
          creationDraft.path = mode === "new"
            ? getDefaultNewWorktreePath(creationDraft.branch)
            : "";
          creationError = "";
          persistCreationDraft();
          render();
        });
        tabs.append(button);
      }
      return tabs;
    }

    function createNewWorktreeFields(): HTMLElement[] {
      const branchInput = document.createElement("input");
      branchInput.type = "text";
      branchInput.required = true;
      branchInput.autocomplete = "off";
      branchInput.placeholder = "feature/my-branch";
      branchInput.value = creationDraft.branch;
      const branchList = document.createElement("datalist");
      branchList.id = `twicc-session-flow-branches-${surfaceId}`;
      for (const branch of creationOptions?.branches || []) {
        const option = document.createElement("option");
        option.value = branch.name;
        option.label = branch.checkedOut ? `${branch.name} (in use)` : branch.name;
        branchList.append(option);
      }
      branchInput.setAttribute("list", branchList.id);

      const pathInput = document.createElement("input");
      pathInput.type = "text";
      pathInput.required = true;
      pathInput.autocomplete = "off";
      pathInput.placeholder = "/workspace/project/worktrees/feature-branch";
      pathInput.value = creationDraft.path;

      branchInput.addEventListener("input", () => {
        creationDraft.branch = branchInput.value;
        if (!creationDraft.pathEdited) {
          creationDraft.path = getDefaultNewWorktreePath(creationDraft.branch);
          pathInput.value = creationDraft.path;
        }
        persistCreationDraft();
      });
      pathInput.addEventListener("input", () => {
        creationDraft.path = pathInput.value;
        creationDraft.pathEdited = true;
        persistCreationDraft();
      });

      const fields: HTMLElement[] = [
        createComposerField(
          "New or existing branch",
          branchInput,
          "An existing branch is checked out; an unknown name creates a new branch."
        ),
        branchList,
        createComposerField("Path", pathInput, "Absolute path where the worktree will be created.")
      ];

      const startFrom = document.createElement("select");
      const headOption = document.createElement("option");
      headOption.value = "";
      headOption.textContent = "Current HEAD";
      startFrom.append(headOption);
      for (const branch of creationOptions?.branches || []) {
        const option = document.createElement("option");
        option.value = branch.name;
        option.textContent = branch.name;
        startFrom.append(option);
      }
      startFrom.value = creationDraft.startFrom;
      startFrom.addEventListener("change", () => {
        creationDraft.startFrom = startFrom.value;
        persistCreationDraft();
      });
      const startField = createComposerField("Start from", startFrom, "Only used when creating a new branch.");
      startField.hidden = !isNewWorktreeBranch();
      branchInput.addEventListener("input", () => {
        startField.hidden = !isNewWorktreeBranch();
      });
      fields.push(startField);

      if (pierAvailable) {
        const pierNotice = document.createElement("div");
        pierNotice.className = "twicc-session-flow-pier-notice";
        const badge = document.createElement("strong");
        badge.textContent = "Pier lifecycle";
        const hint = document.createElement("span");
        hint.textContent = "Pier will create and materialize this worktree before TwiCC opens the session.";
        pierNotice.append(badge, hint);
        fields.push(pierNotice);
      }

      return fields;
    }

    function createExistingWorktreeFields(): HTMLElement[] {
      const select = document.createElement("select");
      select.required = true;
      const placeholder = document.createElement("option");
      placeholder.value = "";
      placeholder.textContent = creationOptions?.worktrees.length
        ? "Select a worktree…"
        : "No other worktrees found";
      select.append(placeholder);
      for (const worktree of creationOptions?.worktrees || []) {
        const option = document.createElement("option");
        option.value = worktree.path;
        option.disabled = !worktree.usable;
        option.textContent = worktree.branch
          ? `${worktree.branch} — ${worktree.path}`
          : `${worktree.path} (detached)`;
        select.append(option);
      }
      select.value = creationDraft.path;
      select.addEventListener("change", () => {
        creationDraft.path = select.value;
        persistCreationDraft();
      });
      return [createComposerField(
        "Worktree",
        select,
        "TwiCC adopts the existing Git worktree and starts the session there."
      )];
    }

    async function submitCreation(): Promise<void> {
      if (widget.dataset.creating === "true") {
        return;
      }
      const title = creationDraft.title.trim();
      const prompt = creationDraft.prompt.trim();
      if (creationDraft.attachmentsLoading) {
        creationError = "Wait for the pasted images to finish loading.";
        render();
        return;
      }
      if (!prompt) {
        creationError = "A first message is required.";
        render();
        return;
      }

      const input: Record<string, unknown> = {
        globalConfig: props.globalPluginConfig || {},
        attachments: creationDraft.attachments.map((attachment) => attachment.dataUrl),
        project: projectReference,
        prompt,
        sessionFlowLane: "in_progress",
        title
      };
      let createdPierWorktree = false;
      if (composerMode === "worktree") {
        const worktreePath = creationDraft.path.trim();
        if (!worktreePath) {
          creationError = creationDraft.worktreeMode === "new"
            ? "A worktree path is required."
            : "Select an existing worktree.";
          render();
          return;
        }
        input.worktreePath = worktreePath;

        if (creationDraft.worktreeMode === "new") {
          const branch = creationDraft.branch.trim();
          if (!branch) {
            creationError = "A branch is required.";
            render();
            return;
          }
          const checkedOutBranch = creationOptions?.branches.find((candidate) => candidate.name === branch && candidate.checkedOut);
          if (checkedOutBranch) {
            creationError = `Branch ${branch} is already checked out. Use the Existing worktree tab.`;
            render();
            return;
          }

          const startFrom = isNewWorktreeBranch() ? creationDraft.startFrom.trim() : "";
          if (creationDraft.usePier) {
            const pierService = registry.getService<PierSessionFlowService>("boatyard.pier");
            if (!pierService) {
              creationError = "The Pier plugin is no longer available. Close and reopen this form to use standard worktree creation.";
              render();
              return;
            }
            widget.dataset.creating = "true";
            creationError = "";
            render();
            try {
              await pierService.createWorktree(project, {
                branchName: branch,
                fromRef: startFrom,
                startAfterCreate: false,
                worktreePath
              });
              createdPierWorktree = true;
            } catch (error) {
              creationError = error instanceof Error ? error.message : String(error);
              delete widget.dataset.creating;
              render();
              return;
            }
          } else {
            input.worktreeBranch = branch;
            if (startFrom) {
              input.worktreeStartFrom = startFrom;
            }
          }
        }
      }

      widget.dataset.creating = "true";
      creationError = "";
      render();
      try {
        const created = normalizeCreatedSession(await invokePlugin("createSession", input));
        if (!created) {
          throw new Error("TwiCC did not return the created session.");
        }
        const createdAt = Date.now();
        const createdBranch = composerMode === "worktree"
          ? creationDraft.worktreeMode === "new"
            ? creationDraft.branch.trim()
            : creationOptions?.worktrees.find((worktree) => worktree.path === creationDraft.path.trim())?.branch || ""
          : "";
        const createdItem: TwiccSessionFlowItem = {
          branch: createdBranch,
          contextUsage: 0,
          id: created.sessionId,
          lane: "in_progress",
          lastActivityAt: new Date(createdAt).toISOString(),
          processState: "starting",
          processStateChangedAt: new Date(createdAt).toISOString(),
          provider: created.provider,
          title: created.title,
          totalCost: 0,
          userMessageCount: 1
        };
        pendingCreatedSessions.set(created.sessionId, { createdAt, item: createdItem });
        const remaining = sessions.filter((session) => session.id !== created.sessionId);
        sessions = props.globalPluginConfig?.twiccSessionFlowNewSessionPosition === "bottom"
          ? [...remaining, createdItem] : [createdItem, ...remaining];
        clearSessionCreationDraft(creationDraftStorageKey);
        composerMode = "";
        creationRequestId += 1;
        delete widget.dataset.creating;
        render();
        message.hidden = true;
        message.textContent = "";
        openCreatedSession(created);
        void load();
      } catch (error) {
        const detail = error instanceof Error ? error.message : String(error);
        if (createdPierWorktree && creationOptions) {
          const worktreePath = creationDraft.path.trim();
          creationOptions.worktrees = [
            {
              branch: creationDraft.branch.trim(),
              detached: false,
              path: worktreePath,
              usable: true
            },
            ...creationOptions.worktrees.filter((entry) => entry.path !== worktreePath)
          ];
          creationDraft.worktreeMode = "existing";
          creationDraft.path = worktreePath;
          persistCreationDraft();
          creationError = `Pier created the worktree, but TwiCC could not create the session: ${detail}. Retry from Existing worktree.`;
        } else {
          creationError = detail;
        }
        delete widget.dataset.creating;
        render();
      }
    }

    function createCreationActions(): HTMLElement {
      const actions = document.createElement("div");
      actions.className = "twicc-session-flow-create-actions";
      const directButton = document.createElement("button");
      directButton.type = "button";
      directButton.title = "New session";
      directButton.setAttribute("aria-label", "New session");
      directButton.textContent = "+";
      directButton.addEventListener("click", openDirectComposer);
      const worktreeButton = document.createElement("button");
      worktreeButton.type = "button";
      worktreeButton.title = "New session in worktree";
      worktreeButton.setAttribute("aria-label", "New session in worktree");
      const worktreeIcon = document.createElement("span");
      worktreeIcon.className = "twicc-session-flow-worktree-icon";
      worktreeIcon.setAttribute("aria-hidden", "true");
      worktreeButton.append(worktreeIcon);
      worktreeButton.disabled = !String(project.sourcePath || "").trim();
      worktreeButton.addEventListener("click", () => {
        void openWorktreeComposer();
      });
      actions.append(directButton, worktreeButton);
      return actions;
    }

    function createSessionComposer(): HTMLElement {
      const card = document.createElement("form");
      card.className = "twicc-session-flow-composer";
      const header = document.createElement("header");
      const title = document.createElement("strong");
      title.textContent = composerMode === "worktree" ? "New session in worktree" : "New session";
      const closeButton = document.createElement("button");
      closeButton.type = "button";
      closeButton.title = "Cancel";
      closeButton.setAttribute("aria-label", "Cancel session creation");
      closeButton.textContent = "×";
      closeButton.addEventListener("click", closeCreationComposer);
      header.append(title, closeButton);
      card.append(header);

      if (composerMode === "worktree") {
        card.append(createWorktreeModeTabs());
        if (creationOptionsLoading) {
          const loading = document.createElement("p");
          loading.className = "twicc-session-flow-composer-status";
          loading.textContent = "Loading branches and worktrees…";
          card.append(loading);
        } else if (creationOptions) {
          card.append(...(
            creationDraft.worktreeMode === "new"
              ? createNewWorktreeFields()
              : createExistingWorktreeFields()
          ));
        }
      }

      if (composerMode === "direct" || creationOptions) {
        card.append(...createSessionFields());
      }
      if (creationError) {
        const error = document.createElement("p");
        error.className = "twicc-session-flow-composer-error";
        error.setAttribute("role", "alert");
        error.textContent = creationError;
        card.append(error);
      }

      const actions = document.createElement("div");
      actions.className = "twicc-session-flow-composer-actions";
      const cancelButton = document.createElement("button");
      cancelButton.type = "button";
      cancelButton.textContent = "Cancel";
      cancelButton.addEventListener("click", closeCreationComposer);
      const submitButton = document.createElement("button");
      submitButton.type = "submit";
      submitButton.className = "primary";
      submitButton.disabled = creationOptionsLoading
        || (composerMode === "worktree" && !creationOptions)
        || creationDraft.attachmentsLoading > 0
        || widget.dataset.creating === "true";
      submitButton.textContent = widget.dataset.creating === "true" ? "Creating…" : "Create session";
      actions.append(cancelButton, submitButton);
      card.append(actions);
      card.addEventListener("submit", (event) => {
        event.preventDefault();
        void submitCreation();
      });
      return card;
    }

    function createSessionCard(session: TwiccSessionFlowItem): HTMLElement {
      const card = document.createElement("article");
      card.className = "twicc-session-flow-card";
      const isCurrentSession = session.id === activeSessionId;
      const isEditingTitle = session.id === editingSessionId;
      if (isCurrentSession) {
        acknowledgeSessionFlowUnread(session);
      }
      const indicatorState = isCurrentSession ? "" : getSessionFlowIndicatorState(session);
      let dragStarted = false;
      let dragPointerOffset: { x: number; y: number } | null = null;
      const isInteractiveTarget = (target: EventTarget | null): boolean => {
        return Boolean((target as Element | null)?.closest?.("button, input, select, textarea, a"));
      };
      card.classList.toggle("current-session", isCurrentSession);
      card.classList.toggle("editing-title", isEditingTitle);
      card.draggable = !isEditingTitle && !moveFailed && widget.dataset.archiving !== "true";
      card.tabIndex = isEditingTitle ? -1 : 0;
      card.dataset.sessionId = session.id;
      card.dataset.processState = session.processState || "idle";
      card.title = `Open ${session.title}; double-click to rename; Ctrl/Cmd-click to select; Shift-click to select a range`;
      card.setAttribute(
        "aria-label",
        `${session.title}. Open in TwiCC; double-click or press F2 to rename. Ctrl or Command-click to select; Shift-click to select a range.`
      );
      card.setAttribute("role", "option");
      card.setAttribute("aria-keyshortcuts", "F2");
      if (isCurrentSession) {
        card.setAttribute("aria-current", "true");
      }

      const main = document.createElement("div");
      main.className = "twicc-session-flow-card-main";
      const provider = document.createElement("span");
      provider.className = `twicc-session-flow-provider ${session.provider === "claude_code" ? "claude" : "openai"}`;
      provider.setAttribute("aria-label", session.provider || "TwiCC provider");
      if (!session.provider || !["claude_code", "codex"].includes(session.provider)) {
        provider.textContent = String(session.provider || "?").slice(0, 1).toUpperCase();
      }
      let title: HTMLInputElement | HTMLSpanElement;
      if (isEditingTitle) {
        const titleInput = document.createElement("input");
        title = titleInput;
        titleInput.className = "twicc-session-flow-title-input";
        titleInput.type = "text";
        titleInput.maxLength = 200;
        titleInput.value = editingSessionDraft;
        titleInput.disabled = renamingSessionId === session.id;
        titleInput.setAttribute("aria-label", `Rename ${session.title}`);
        titleInput.addEventListener("click", (event) => event.stopPropagation());
        titleInput.addEventListener("input", () => {
          editingSessionDraft = titleInput.value;
          titleInput.removeAttribute("aria-invalid");
        });
        titleInput.addEventListener("keydown", (event) => {
          event.stopPropagation();
          if (event.key === "Enter") {
            event.preventDefault();
            titleInput.blur();
          } else if (event.key === "Escape") {
            event.preventDefault();
            cancelSessionTitleEditing(session.id);
          }
        });
        titleInput.addEventListener("blur", () => {
          void saveSessionTitle(session, titleInput);
        });
      } else {
        const titleLabel = document.createElement("span");
        title = titleLabel;
        titleLabel.className = "twicc-session-flow-title";
        titleLabel.textContent = session.title;
      }
      const currentBadge = document.createElement("span");
      currentBadge.className = "twicc-session-flow-current-badge";
      currentBadge.textContent = "Open";
      currentBadge.hidden = !isCurrentSession;
      const statusIndicator = document.createElement("span");
      statusIndicator.className = ["twicc-session-flow-status", indicatorState]
        .filter(Boolean)
        .join(" ");
      statusIndicator.hidden = !indicatorState;
      if (indicatorState) {
        const indicatorLabel = getSessionFlowIndicatorLabel(indicatorState);
        statusIndicator.title = indicatorLabel;
        statusIndicator.setAttribute("aria-label", indicatorLabel);
        statusIndicator.setAttribute("role", "img");
      } else {
        statusIndicator.setAttribute("aria-hidden", "true");
      }
      const move = document.createElement("button");
      move.type = "button";
      move.className = "twicc-session-flow-move";
      move.textContent = "⋮";
      move.title = `Move ${session.title}`;
      move.setAttribute("aria-label", move.title);
      move.disabled = moveFailed || widget.dataset.archiving === "true";
      move.addEventListener("click", (event) => openMoveMenu(event, session));
      main.append(provider, title, statusIndicator, currentBadge, move);

      if (session.stale) {
        const unavailableBadge = document.createElement("span");
        unavailableBadge.className = "twicc-session-flow-current-badge";
        unavailableBadge.textContent = "Source missing";
        unavailableBadge.title = "The original conversation file is missing. Session metadata can still be edited.";
        main.insertBefore(unavailableBadge, move);
      }

      const meta = document.createElement("div");
      meta.className = "twicc-session-flow-meta";
      const activity = document.createElement("span");
      activity.className = "twicc-session-flow-activity";
      activity.setAttribute("aria-hidden", "true");
      const branch = document.createElement("span");
      branch.className = "twicc-session-flow-branch";
      branch.textContent = session.branch ? `⌘ ${session.branch}` : "TwiCC";
      meta.append(activity, branch);

      const stats = document.createElement("div");
      stats.className = "twicc-session-flow-stats";
      const statsValues = [
        [`◯ ${session.userMessageCount || 0}`, "Messages"],
        [formatSessionFlowContextUsage(session.contextUsage), "Context usage"],
        [formatSessionFlowCost(session.totalCost), "Cost"],
        [formatSessionFlowTime(session.lastActivityAt), "Last activity"]
      ].filter(([value]) => value);
      for (const [value, label] of statsValues) {
        const stat = document.createElement("span");
        stat.textContent = value;
        stat.title = label;
        stats.append(stat);
      }

      card.append(main, meta, stats);
      card.addEventListener("contextmenu", (event) => {
        if (!isEditingTitle && !isInteractiveTarget(event.target)) {
          openMoveMenu(event, session);
        }
      });
      card.addEventListener("click", (event) => {
        if (dragStarted || isEditingTitle || isInteractiveTarget(event.target)) {
          return;
        }
        if (event.ctrlKey || event.metaKey || event.shiftKey) {
          event.preventDefault();
          selectSession(session.id, event);
          return;
        }
        selectedSessionIds.clear();
        selectionAnchorId = session.id;
        syncSelection();
        if (event.detail > 1) {
          cancelPendingOpen();
          return;
        }
        cancelPendingOpen();
        pendingOpenTimer = globalScope.setTimeout(() => {
          pendingOpenTimer = null;
          if (card.isConnected) {
            openSession(session.id);
          }
        }, TWICC_SESSION_FLOW_SINGLE_CLICK_DELAY_MS);
      });
      card.addEventListener("dblclick", (event) => {
        if (dragStarted || isEditingTitle || isInteractiveTarget(event.target)
          || event.ctrlKey || event.metaKey || event.shiftKey) {
          return;
        }
        event.preventDefault();
        event.stopPropagation();
        cancelPendingOpen();
        startSessionTitleEditing(session);
      });
      card.addEventListener("keydown", (event) => {
        if (event.target !== card || isEditingTitle) {
          return;
        }
        if (event.key === "F2") {
          event.preventDefault();
          cancelPendingOpen();
          startSessionTitleEditing(session);
        } else if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          cancelPendingOpen();
          openSession(session.id);
        }
      });
      card.addEventListener("pointerdown", (event) => {
        if (event.button === 0) {
          const rect = card.getBoundingClientRect();
          dragPointerOffset = { x: event.clientX - rect.left, y: event.clientY - rect.top };
        }
      });
      card.addEventListener("dragstart", (event) => {
        event.stopPropagation();
        cancelPendingOpen();
        dragStarted = true;
        beginDrag(session.id, card, event, dragPointerOffset);
        card.classList.add("dragging");
        if (event.dataTransfer) {
          event.dataTransfer.effectAllowed = "copyMove";
          event.dataTransfer.setData("application/x-boatyard-session-link", JSON.stringify({
            id: session.id, title: session.title, url: getSessionUrl(session.id)
          }));
          event.dataTransfer.setData("application/x-twicc-session", session.id);
        }
      });
      card.addEventListener("dragend", (event) => {
        event.stopPropagation();
        resetDragState();
        dragPointerOffset = null;
        card.classList.remove("dragging");
        globalScope.setTimeout?.(() => {
          dragStarted = false;
        }, 0);
      });
      return card;
    }

    function createLane(lane: typeof TWICC_SESSION_FLOW_LANES[number]): HTMLElement {
      const section = document.createElement("section");
      section.className = `twicc-session-flow-lane ${lane.id}`;
      section.dataset.lane = lane.id;
      const laneHeader = document.createElement("header");
      laneHeader.className = "twicc-session-flow-lane-header";
      const heading = document.createElement("button");
      heading.type = "button";
      heading.className = "twicc-session-flow-heading";
      heading.setAttribute("aria-expanded", "true");
      const label = document.createElement("span");
      label.className = "twicc-session-flow-heading-label";
      const dot = document.createElement("span");
      dot.className = `twicc-session-flow-lane-dot ${lane.id}`;
      const count = document.createElement("span");
      count.className = "twicc-session-flow-count";
      const allLaneSessions = getOrderedLaneSessions(lane.id);
      const laneSessions = allLaneSessions.filter(matchesSearch);
      count.textContent = searchQuery ? `${laneSessions.length} / ${allLaneSessions.length}` : String(laneSessions.length);
      label.append(dot, document.createTextNode(lane.label), count);
      const chevron = document.createElement("span");
      chevron.className = "twicc-session-flow-chevron";
      chevron.textContent = "⌄";
      heading.append(label, chevron);
      laneHeader.append(heading);
      if (lane.id === "in_progress") {
        laneHeader.append(createCreationActions());
      }
      if (lane.id === "done") {
        const archiveAllButton = document.createElement("button");
        archiveAllButton.type = "button";
        archiveAllButton.className = "twicc-session-flow-archive-all";
        archiveAllButton.textContent = searchQuery ? "Archive matches" : "Archive all";
        archiveAllButton.disabled = laneSessions.length === 0
          || widget.dataset.archiving === "true"
          || widget.dataset.moving === "true";
        archiveAllButton.addEventListener("click", () => openArchiveAllDialog());
        laneHeader.append(archiveAllButton);
      }

      const list = document.createElement("div");
      list.className = "twicc-session-flow-list";
      list.setAttribute("role", "listbox");
      list.setAttribute("aria-label", `${lane.label} sessions`);
      list.setAttribute("aria-multiselectable", "true");
      if (lane.id === "in_progress") {
        if (composerMode) {
          list.append(createSessionComposer());
        }
      }
      if (laneSessions.length) {
        const configuredDays = Number(props.globalPluginConfig?.twiccSessionFlowCutoffDays ?? 15);
        const days = Number.isFinite(configuredDays) && configuredDays >= 0 ? configuredDays : 15;
        const cutoff = Date.now() - days * 86400000;
        const isOlder = (session: TwiccSessionFlowItem): boolean => lane.id === "in_progress"
          && days > 0
          && !["assistant_turn", "starting", "awaiting_user_input"].includes(session.processState || "")
          && Date.parse(session.lastActivityAt || "") < cutoff;
        const older = laneSessions.filter(isOlder);
        list.append(...laneSessions.filter((session) => !isOlder(session)).map(createSessionCard));
        if (older.length) {
          const details = document.createElement("details");
          details.className = "twicc-session-flow-older";
          details.open = olderSessionsExpanded || Boolean(searchQuery);
          details.addEventListener("toggle", () => { olderSessionsExpanded = details.open; });
          const summary = document.createElement("summary");
          const summaryLabel = document.createElement("span");
          summaryLabel.className = "twicc-session-flow-heading";
          const olderLabel = document.createElement("span");
          olderLabel.className = "twicc-session-flow-heading-label";
          const olderCount = document.createElement("span");
          olderCount.className = "twicc-session-flow-count";
          olderCount.textContent = String(older.length);
          olderLabel.append(document.createTextNode("Older sessions"), olderCount);
          summaryLabel.append(olderLabel);
          const actions = document.createElement("span");
          actions.className = "twicc-session-flow-older-actions";
          const olderIds = (): string[] => sessions.filter(isOlder).filter(matchesSearch).map((session) => session.id);
          for (const action of [
            { label: "Mark older sessions done", icon: "check", path: "M20 6 9 17l-5-5", run: () => moveSessions(olderIds(), "done") },
            { label: "Archive older sessions", icon: "archive", path: "M3 3h18v4H3z M5 7v14h14V7 M10 11h4", run: () => openArchiveAllDialog({ ids: olderIds, label: "Older sessions" }) }
          ]) {
            const button = document.createElement("button");
            button.type = "button";
            button.title = action.label;
            button.setAttribute("aria-label", action.label);
            const icon = props.createToolIcon?.(action.icon) || document.createElementNS("http://www.w3.org/2000/svg", "svg");
            if (!icon.hasChildNodes()) {
              icon.setAttribute("viewBox", "0 0 24 24");
              icon.setAttribute("fill", "none");
              icon.setAttribute("stroke", "currentColor");
              icon.setAttribute("stroke-width", "2");
              const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
              path.setAttribute("d", action.path);
              icon.append(path);
            }
            icon.setAttribute("aria-hidden", "true");
            button.append(icon);
            button.disabled = widget.dataset.archiving === "true" || widget.dataset.moving === "true";
            button.addEventListener("click", (event) => {
              event.preventDefault();
              event.stopPropagation();
              void action.run();
            });
            actions.append(button);
          }
          summary.append(summaryLabel, actions);
          details.append(summary, ...older.map(createSessionCard));
          list.append(details);
        }
      } else {
        const empty = document.createElement("span");
        empty.className = "twicc-session-flow-empty";
        empty.textContent = searchQuery ? "No matching sessions" : "Drop sessions here";
        list.append(empty);
      }
      heading.addEventListener("click", () => {
        const collapsed = section.classList.toggle("collapsed");
        heading.setAttribute("aria-expanded", String(!collapsed));
      });
      section.append(laneHeader, list);
      return section;
    }

    function render(invalidateRead = true): void {
      if (!isAlive()) {
        return;
      }
      if (draggedSessionId || moveMenu) {
        renderPending = true;
        return;
      }
      renderPending = false;
      if (invalidateRead) {
        refreshRevision += 1;
      }
      board.replaceChildren(...TWICC_SESSION_FLOW_LANES.map(createLane));
      syncSelection();
      board.hidden = false;
    }

    function canRefresh(): boolean {
      return isAlive()
        && !draggedSessionId
        && !moveMenu
        && (!composerMode || !hasLoaded)
        && !editingSessionId
        && widget.dataset.moving !== "true"
        && widget.dataset.archiving !== "true"
        && widget.dataset.creating !== "true"
        && widget.dataset.renaming !== "true";
    }

    async function load(preserveMessage = false): Promise<void> {
      reconciliationRequested ||= preserveMessage;
      if (loading || !canRefresh()) {
        return;
      }
      preserveMessage ||= reconciliationRequested;
      reconciliationRequested = false;
      const revision = refreshRevision;
      const previousMessage = message.textContent;
      const previousMessageHidden = message.hidden;
      if (!projectReference) {
        board.hidden = true;
        message.hidden = false;
        message.textContent = "Configure this project’s TwiCC URL to load sessions.";
        return;
      }
      loading = true;
      try {
        const loadedSessions = normalizeSessionFlow(await invokePlugin("sessionFlow", {
          globalConfig: props.globalPluginConfig || {},
          project: projectReference
        }));
        // A read started before an interaction or mutation is no longer current,
        // even if that interaction finished before the response arrived.
        if (revision !== refreshRevision || !canRefresh()) {
          reconciliationRequested ||= preserveMessage;
          return;
        }
        sessions = mergePendingCreatedSessions(loadedSessions);
        hasLoaded = true;
        moveFailed = false;
        render();
        message.hidden = preserveMessage ? previousMessageHidden : sessions.length > 0;
        message.textContent = preserveMessage ? previousMessage : sessions.length ? "" : "No current TwiCC sessions.";
      } catch (error) {
        if (revision !== refreshRevision || !canRefresh()) {
          reconciliationRequested ||= preserveMessage;
          return;
        }
        // Keep the last useful board available when a background read fails.
        message.hidden = false;
        message.textContent = error instanceof Error ? error.message : String(error);
      } finally {
        loading = false;
        if (reconciliationRequested && canRefresh()) {
          void load(true);
        }
      }
    }

    globalScope.addEventListener?.(WEBAPP_URL_CHANGED_EVENT, handleWebAppUrlChanged);
    if (composerMode === "worktree") {
      void loadWorktreeCreationOptions();
    }
    void load();
    const refreshInterval = globalScope.setInterval?.(() => {
      if (!isAlive()) {
        widget.cleanup?.();
        return;
      }
      void load();
    }, TWICC_SESSION_FLOW_REFRESH_MS);

    widget.cleanup = () => {
      disposed = true;
      cancelPendingOpen();
      stopDragScroll();
      document.removeEventListener("dragenter", handleSessionDragHover, true);
      document.removeEventListener("dragover", handleSessionDragHover, true);
      document.removeEventListener("drop", handleSessionDrop, true);
      document.removeEventListener("dragleave", handleDragLeave, true);
      document.removeEventListener("dragend", stopDragScroll, true);
      globalScope.clearInterval?.(refreshInterval);
      globalScope.removeEventListener?.(WEBAPP_URL_CHANGED_EVENT, handleWebAppUrlChanged);
      if (archiveAllDialog?.open) {
        archiveAllDialog.close();
      }
      archiveAllDialog?.remove();
      archiveAllDialog = null;
      closeMoveMenu();
    };

    return widget;
  }

  function createSessionFlowWidget(project: TwiccProject, props: TwiccPluginOptions = {}): HTMLElement {
    return createSessionFlowSurface(project, props);
  }

  function createSessionFlowPane(container: HTMLElement, props: TwiccSessionFlowPaneOptions = {}): () => void {
    const project = props.project || {};
    const surface = createSessionFlowSurface(project, {
      ...props,
      pluginConfig: props.pluginConfig || props.projectConfig
    }, readSessionFlowOrientation(project, props.paneId));
    surface.classList.add("twicc-session-flow-pane");
    container.append(surface);
    const handleOrientation = (event: Event) => {
      const orientation = (event as CustomEvent<{ orientation?: unknown }>).detail?.orientation;
      if (orientation === "horizontal" || orientation === "vertical") {
        surface.setOrientation?.(orientation);
      }
    };
    container.addEventListener(TWICC_SESSION_FLOW_ORIENTATION_EVENT, handleOrientation);
    return () => {
      container.removeEventListener(TWICC_SESSION_FLOW_ORIENTATION_EVENT, handleOrientation);
      surface.cleanup?.();
      surface.remove();
    };
  }

  function renderSessionFlowSidePanel(
    container: HTMLElement,
    props: TwiccSessionFlowPaneOptions = {}
  ): () => void {
    const surface = createSessionFlowSurface(props.project || {}, {
      ...props,
      pluginConfig: props.pluginConfig || props.projectConfig
    });
    surface.classList.add("twicc-session-flow-sidebar");
    container.append(surface);
    return () => {
      surface.cleanup?.();
      surface.remove();
    };
  }

  function resolveTwiccPaneNavigation({ globalPluginConfig }: PluginPaneResolveContext): PluginPaneNavigation {
    const configuredMode = String((globalPluginConfig as TwiccConfig | undefined)?.twiccPaneBrowserControls || "");
    const browserControls = TWICC_PANE_BROWSER_CONTROLS_OPTIONS.some(({ value }) => value === configuredMode)
      ? configuredMode as "compact" | "full" | "hidden"
      : TWICC_PANE_BROWSER_CONTROLS_DEFAULT;
    return {
      browserControls,
      items: [],
      showAddressBar: true,
      showHomeButton: true
    };
  }

  function resolveTwiccPaneSidePanel(
    { globalPluginConfig }: PluginPaneResolveContext
  ): PluginPaneSidePanel {
    const config = globalPluginConfig as TwiccConfig | undefined;
    return {
      defaultOpen: config?.twiccPaneSidebarDefaultState !== "closed",
      defaultWidth: 360,
      maxWidth: 720,
      minMainWidth: 360,
      minWidth: 280,
      position: config?.twiccPaneSidebarPosition === "right" ? "right" : "left",
      title: "Sessions"
    };
  }

  function renderTwiccPaneHeaderActions(
    container: HTMLElement,
    props: TwiccPluginOptions = {}
  ): () => void {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "webapp-tool-button twicc-peer-inbox-button";
    const projectUrl = String(props.projectConfig?.twiccProjectUrl || "").trim();
    button.disabled = typeof props.openWebAppModal !== "function" || !projectUrl;

    const fallbackIcon = document.createElement("span");
    fallbackIcon.className = "twicc-peer-inbox-icon";
    fallbackIcon.setAttribute("aria-hidden", "true");
    const icon = props.createToolIcon?.("mail") || fallbackIcon;

    const badge = document.createElement("span");
    badge.className = "twicc-peer-inbox-badge";
    badge.hidden = true;
    badge.setAttribute("aria-hidden", "true");
    button.append(icon, badge);

    let disposed = false;
    let inboxCount: number | null = null;

    function syncButton(): void {
      const count = inboxCount || 0;
      badge.hidden = count < 1;
      badge.textContent = count > 99 ? "99+" : String(count);
      button.classList.toggle("has-attention", count > 0);
      const label = count > 0
        ? `Peer inbox (${count} ${count === 1 ? "item needs" : "items need"} attention)`
        : "Peer inbox";
      button.title = button.disabled ? "Peer inbox is unavailable" : label;
      button.setAttribute("aria-label", button.title);
    }

    async function refreshInboxCount(): Promise<void> {
      try {
        const nativeBadgeText = await props.getWebAppTextContent?.(
          "#sidebar-rail-inbox .peer-inbox-badge, #sidebar-toggle-button .peer-inbox-badge, .peer-inbox-button .peer-inbox-badge"
        );
        const parsedCount = Number.parseInt(String(nativeBadgeText || ""), 10);
        const nextCount = Number.isFinite(parsedCount) && parsedCount > 0 ? parsedCount : 0;
        if (!disposed) {
          inboxCount = nextCount;
          syncButton();
        }
      } catch {
        if (!disposed && inboxCount === null) {
          syncButton();
        }
      }
    }

    const handleClick = () => {
      void props.openWebAppModal?.({
        eventName: "twicc:open-peer-inbox",
        readySelector: "wa-dialog[label=\"Peer inbox\"]",
        title: "TwiCC Peer inbox",
        url: projectUrl
      });
    };

    syncButton();
    button.addEventListener("click", handleClick);
    container.append(button);
    void refreshInboxCount();
    const refreshInterval = globalScope.setInterval?.(
      refreshInboxCount,
      TWICC_PEER_INBOX_REFRESH_MS
    );

    return () => {
      disposed = true;
      button.removeEventListener("click", handleClick);
      if (refreshInterval !== undefined) {
        globalScope.clearInterval?.(refreshInterval);
      }
    };
  }

  function renderSessionFlowHeaderActions(
    container: HTMLElement,
    props: TwiccSessionFlowPaneOptions = {}
  ): () => void {
    const project = props.project || {};
    let orientation = readSessionFlowOrientation(project, props.paneId);
    const button = document.createElement("button");
    button.type = "button";
    button.className = "webapp-tool-button twicc-session-flow-orientation";
    const icon = document.createElement("span");
    icon.className = "twicc-session-flow-orientation-icon";
    icon.setAttribute("aria-hidden", "true");
    icon.append(document.createElement("span"), document.createElement("span"), document.createElement("span"));
    button.append(icon);

    function syncButton(): void {
      const nextOrientation = orientation === "vertical" ? "horizontal" : "vertical";
      const label = `Switch to ${nextOrientation} layout`;
      button.dataset.orientation = orientation;
      button.title = label;
      button.setAttribute("aria-label", label);
      button.setAttribute("aria-pressed", String(orientation === "horizontal"));
    }

    const handleClick = () => {
      orientation = orientation === "vertical" ? "horizontal" : "vertical";
      persistSessionFlowOrientation(project, props.paneId, orientation);
      syncButton();
      props.host?.dispatchEvent(new CustomEvent(TWICC_SESSION_FLOW_ORIENTATION_EVENT, {
        detail: { orientation }
      }));
    };

    syncButton();
    button.addEventListener("click", handleClick);
    container.append(button);
    return () => button.removeEventListener("click", handleClick);
  }

  function registerSessionFlowWidget(ctx: TwiccPluginContext): void {
    ctx.widgets.register({
      id: "boatyard.twicc.sessionFlow",
      name: "TwiCC Session Flow",
      title: "TwiCC Session Flow",
      scope: "project",
      category: "Developer tools",
      status: "experimental",
      defaultVisible: false,
      description: "Organizes current TwiCC sessions into in-progress, backlog, and done lanes.",
      layout: {
        default: { columns: 3, rows: 7 },
        min: { columns: 2, rows: 4 }
      },
      createElement: createSessionFlowWidget
    });
  }

  function syncProjectUrlField(event: TwiccSourcePathInspectedEvent) {
    const fields = event.fields;
    const inspected = event.inspected?.plugins?.["boatyard.twicc"] || {};

    if (!fields) {
      return;
    }

    if (inspected.projectUrl && inspected.matchType === "exact") {
      fields.setActionVisible("twiccProjectUrl", false);
      if (!fields.isEdited("twiccProjectUrl") || !fields.getValue("twiccProjectUrl").trim()) {
        fields.setValue("twiccProjectUrl", inspected.projectUrl);
      }
    } else {
      fields.setActionVisible("twiccProjectUrl", true);
    }
  }

  function asTwiccResourceSnapshot(
    providerSnapshot: PluginManagedResourceSnapshot | undefined
  ): TwiccResourceSnapshot {
    return isRecord(providerSnapshot?.data) ? providerSnapshot.data as TwiccResourceSnapshot : {};
  }

  function isTwiccServiceWorkflowBusy(): boolean {
    return ["upgrading", "waiting", "confirming", "restarting"].includes(twiccServiceWorkflowPhase);
  }

  function syncTwiccServiceControlView(view: TwiccServiceControlView): void {
    const busy = isTwiccServiceWorkflowBusy();
    view.upgradeButton.disabled = busy;
    view.restartButton.disabled = busy;
    view.status.textContent = twiccServiceWorkflowMessage;
    view.status.className = `twicc-resource-service-status${
      twiccServiceWorkflowPhase === "success"
        ? " is-success"
        : twiccServiceWorkflowPhase === "error"
          ? " is-error"
          : twiccServiceWorkflowPhase === "cancelled"
            ? " is-warning"
            : busy
              ? " is-running"
              : ""
    }`;
  }

  function updateTwiccServiceWorkflow(
    phase: TwiccServiceWorkflowPhase,
    message: string
  ): void {
    twiccServiceWorkflowPhase = phase;
    twiccServiceWorkflowMessage = message;
    for (const view of twiccServiceControlViews) {
      if (!view.controls.isConnected && !document.body.contains(view.controls)) {
        twiccServiceControlViews.delete(view);
        continue;
      }
      syncTwiccServiceControlView(view);
    }
  }

  function getErrorMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }

  async function invokeTwiccServiceAction(actionName: string): Promise<unknown> {
    const result = await invokePlugin(actionName);
    if (!result) {
      throw new Error("The TwiCC service action is unavailable.");
    }
    return result;
  }

  function normalizeTwiccServiceRestartReadiness(value: unknown): TwiccServiceRestartReadiness {
    if (!isRecord(value) || typeof value.ready !== "boolean") {
      throw new Error("TwiCC restart readiness is unavailable.");
    }
    return {
      blockingCount: Math.max(0, Number(value.blockingCount) || 0),
      processCount: Math.max(0, Number(value.processCount) || 0),
      ready: value.ready
    };
  }

  async function loadTwiccServiceRestartReadiness(): Promise<TwiccServiceRestartReadiness> {
    return normalizeTwiccServiceRestartReadiness(
      await invokeTwiccServiceAction("serviceRestartReadiness")
    );
  }

  function waitForTwiccServicePoll(): Promise<void> {
    return new Promise((resolve) => globalScope.setTimeout(resolve, TWICC_SERVICE_IDLE_POLL_MS));
  }

  async function waitForTwiccServiceRestartReadiness(): Promise<TwiccServiceRestartReadiness> {
    while (true) {
      try {
        const readiness = await loadTwiccServiceRestartReadiness();
        if (readiness.ready) {
          return readiness;
        }
        updateTwiccServiceWorkflow(
          "waiting",
          `Waiting to upgrade: ${readiness.blockingCount} ${readiness.blockingCount === 1 ? "session" : "sessions"} still running or waiting for input…`
        );
      } catch (error) {
        updateTwiccServiceWorkflow(
          "waiting",
          `Could not check TwiCC sessions before upgrading (${getErrorMessage(error)}). Retrying…`
        );
      }
      await waitForTwiccServicePoll();
    }
  }

  function confirmTwiccServiceRestart(processCount: number): Promise<boolean> {
    return new Promise((resolve) => {
      const dialog = document.createElement("dialog");
      dialog.className = "plugin-settings-dialog twicc-service-restart-dialog";
      const form = document.createElement("form");
      form.className = "plugin-settings-dialog-panel";
      const header = document.createElement("header");
      header.className = "plugin-settings-dialog-header";
      const title = document.createElement("h3");
      title.textContent = "Upgrade and restart TwiCC?";
      header.append(title);
      const confirmation = document.createElement("div");
      confirmation.className = "twicc-service-restart-confirmation";
      const copy = document.createElement("p");
      copy.textContent = processCount
        ? `All ${processCount} TwiCC ${processCount === 1 ? "session is" : "sessions are"} idle. Install the upgrade and restart the service now?`
        : "No TwiCC session is running. Install the upgrade and restart the service now?";
      confirmation.append(copy);
      const actions = document.createElement("div");
      actions.className = "form-actions";
      const cancelButton = document.createElement("button");
      cancelButton.className = "secondary-button";
      cancelButton.type = "button";
      cancelButton.textContent = "Not now";
      const submitButton = document.createElement("button");
      submitButton.className = "primary-button";
      submitButton.type = "submit";
      submitButton.textContent = "Upgrade and restart";
      actions.append(cancelButton, submitButton);
      form.append(header, confirmation, actions);
      dialog.append(form);

      let settled = false;
      function settle(confirmed: boolean): void {
        if (settled) {
          return;
        }
        settled = true;
        dialog.remove();
        resolve(confirmed);
      }

      cancelButton.addEventListener("click", () => dialog.close("cancel"));
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        dialog.close("restart");
      });
      dialog.addEventListener("cancel", (event) => {
        event.preventDefault();
        dialog.close("cancel");
      });
      dialog.addEventListener("close", () => settle(dialog.returnValue === "restart"), { once: true });

      if (typeof globalScope.BoatyardOverlayDialog?.show === "function") {
        void globalScope.BoatyardOverlayDialog.show(dialog, {
          freeze: "overlap",
          freezeMargin: 16
        }).then((shown) => {
          if (shown) {
            submitButton.focus();
          } else {
            settle(false);
          }
        }, () => settle(false));
      } else {
        document.body.append(dialog);
        dialog.showModal();
        globalScope.requestAnimationFrame?.(() => submitButton.focus());
      }
    });
  }

  async function runTwiccServiceUpgradeWorkflow(): Promise<void> {
    let upgraded = false;
    try {
      updateTwiccServiceWorkflow("waiting", "Checking TwiCC sessions before upgrading…");
      while (true) {
        const readiness = await waitForTwiccServiceRestartReadiness();
        updateTwiccServiceWorkflow("confirming", "Waiting for upgrade and restart confirmation…");
        const confirmed = await confirmTwiccServiceRestart(readiness.processCount);
        if (!confirmed) {
          updateTwiccServiceWorkflow("cancelled", "Upgrade postponed.");
          return;
        }

        const finalReadiness = await loadTwiccServiceRestartReadiness();
        if (!finalReadiness.ready) {
          updateTwiccServiceWorkflow(
            "waiting",
            "A TwiCC session became active while the restart was awaiting confirmation. Waiting again…"
          );
          await waitForTwiccServicePoll();
          continue;
        }

        // Keep the installed code intact until all checks and confirmation are done.
        // Replacing a running Python installation can break both the CLI and RPC.
        updateTwiccServiceWorkflow("upgrading", "Upgrading TwiCC…");
        await invokeTwiccServiceAction("upgradeService");
        upgraded = true;
        updateTwiccServiceWorkflow("restarting", "Restarting TwiCC…");
        await invokeTwiccServiceAction("restartService");
        updateTwiccServiceWorkflow("success", "Upgraded and restarted.");
        return;
      }
    } catch (error) {
      updateTwiccServiceWorkflow(
        "error",
        upgraded
          ? `Upgrade complete, but TwiCC was not restarted: ${getErrorMessage(error)}`
          : `Upgrade failed: ${getErrorMessage(error)}`
      );
    }
  }

  async function runTwiccServiceRestartWorkflow(): Promise<void> {
    try {
      updateTwiccServiceWorkflow("restarting", "Restarting TwiCC…");
      await invokeTwiccServiceAction("restartService");
      updateTwiccServiceWorkflow("success", "Restarted.");
    } catch (error) {
      updateTwiccServiceWorkflow("error", `Restart failed: ${getErrorMessage(error)}`);
    }
  }

  function startTwiccServiceWorkflow(workflow: () => Promise<void>): void {
    if (twiccServiceWorkflow) {
      return;
    }
    twiccServiceWorkflow = workflow().finally(() => {
      twiccServiceWorkflow = null;
    });
  }

  function startTwiccServiceUpgradeWorkflow(): void {
    startTwiccServiceWorkflow(runTwiccServiceUpgradeWorkflow);
  }

  function startTwiccServiceRestartWorkflow(): void {
    startTwiccServiceWorkflow(runTwiccServiceRestartWorkflow);
  }

  function createTwiccServiceControls(
    ui: PluginResourceRendererUi,
    compact = false
  ) {
    const controls = ui.element(
      "section",
      `twicc-resource-service-controls${compact ? " is-compact" : ""}`
    );
    const copy = ui.element("div", "twicc-resource-service-copy");
    copy.append(
      ui.element("strong", "", "TwiCC service"),
      ui.element("small", "", "Manage the local systemd user service")
    );
    const actions = ui.element("div", "twicc-resource-service-actions");
    const upgradeButton = ui.element("button", "twicc-resource-service-action is-primary", "Upgrade");
    const restartButton = ui.element("button", "twicc-resource-service-action", "Restart");
    const status = ui.element("span", "twicc-resource-service-status");
    upgradeButton.type = "button";
    restartButton.type = "button";
    status.setAttribute("aria-live", "polite");
    status.setAttribute("role", "status");
    const view = { controls, restartButton, status, upgradeButton };
    twiccServiceControlViews.add(view);
    syncTwiccServiceControlView(view);

    upgradeButton.addEventListener("click", startTwiccServiceUpgradeWorkflow);
    restartButton.addEventListener("click", startTwiccServiceRestartWorkflow);
    actions.append(upgradeButton, restartButton);
    controls.append(copy, actions, status);
    return controls;
  }

  function renderTwiccResourceOverview(
    providerSnapshot: PluginManagedResourceSnapshot | undefined,
    ui: PluginResourceRendererUi
  ) {
    const snapshot = asTwiccResourceSnapshot(providerSnapshot);
    const card = ui.createCard("TwiCC", ui.formatCount(snapshot.sessionCount), "active sessions");
    card.stats.append(
      ui.createStat("PSS", ui.formatMemory(snapshot.pssBytes), "Local backend and agents"),
      ui.createStat("RSS", ui.formatMemory(snapshot.rssBytes)),
      ui.createStat("Processes", ui.formatCount(snapshot.processCount)),
      ui.createStat("Backend overhead", ui.formatMemory(snapshot.backend?.pssBytes), "PSS")
    );
    if (snapshot.available) {
      card.card.append(ui.element(
        "p",
        "system-resources-note",
        "Shared local service, excluded from estimated managed memory."
      ));
    }
    if (snapshot.serviceControlAvailable !== false) {
      card.card.append(createTwiccServiceControls(ui, true));
    }
    ui.addError(card.card, providerSnapshot?.error || snapshot.error);
    return card.card;
  }

  function createTwiccResourceSessionRow(
    ui: PluginResourceRendererUi,
    session: TwiccResourceSession,
    project: TwiccResourceProject
  ) {
    const title = String(session.title || session.sessionId || "Session");
    const state = String(session.state || "unknown").replaceAll("_", " ");
    const metadata = [String(session.provider || "Unknown provider"), state];
    if (Number(session.pid) > 0) {
      metadata.push(`PID ${Number(session.pid)}`);
    }
    return ui.createResourceItem({
      metadata,
      metrics: [
        { label: "PSS", value: ui.formatMemory(session.pssBytes) },
        { label: "RSS", value: ui.formatMemory(session.rssBytes) },
        { label: "Processes", tone: "count", value: ui.formatCount(session.processCount) }
      ],
      share: {
        label: `${title} PSS share within ${project.projectName || "TwiCC project"}`,
        total: project.pssBytes,
        unitLabel: "PSS",
        value: session.pssBytes
      },
      title
    });
  }

  function renderTwiccResourceDetails(
    content: HTMLElement,
    providerSnapshot: PluginManagedResourceSnapshot | undefined,
    ui: PluginResourceRendererUi
  ) {
    const snapshot = asTwiccResourceSnapshot(providerSnapshot);
    const summary = ui.element("div", "system-resources-detail-summary");
    summary.append(
      ui.createStat("Active sessions", ui.formatCount(snapshot.sessionCount)),
      ui.createStat("Processes", ui.formatCount(snapshot.processCount)),
      ui.createStat("PSS", ui.formatMemory(snapshot.pssBytes)),
      ui.createStat("RSS", ui.formatMemory(snapshot.rssBytes)),
      ui.createStat("Backend overhead", ui.formatMemory(snapshot.backend?.pssBytes), "PSS")
    );
    content.append(summary);
    if (snapshot.serviceControlAvailable !== false) {
      content.append(createTwiccServiceControls(ui));
    }

    const list = ui.createResourceList();
    const backendPssBytes = Number(snapshot.backend?.pssBytes) || 0;
    if (Number(snapshot.backend?.processCount) > 0 || backendPssBytes > 0) {
      const backend = ui.createResourceGroup({
        metrics: [
          { label: "PSS", value: ui.formatMemory(snapshot.backend?.pssBytes) },
          { label: "RSS", value: ui.formatMemory(snapshot.backend?.rssBytes) },
          { label: "Processes", tone: "count", value: ui.formatCount(snapshot.backend?.processCount) }
        ],
        share: {
          label: "TwiCC backend overhead share of total TwiCC PSS",
          total: snapshot.pssBytes,
          unitLabel: "PSS",
          value: snapshot.backend?.pssBytes
        },
        stateKey: "twicc:backend",
        subtitle: "Shared service and processes not owned by an active session",
        title: "TwiCC service"
      });
      backend.rows.append(ui.createResourceItem({
        metadata: Number(snapshot.backend?.pid) > 0 ? [`PID ${Number(snapshot.backend?.pid)}`] : [],
        metrics: [
          { label: "PSS", value: ui.formatMemory(snapshot.backend?.pssBytes) },
          { label: "RSS", value: ui.formatMemory(snapshot.backend?.rssBytes) },
          { label: "Processes", tone: "count", value: ui.formatCount(snapshot.backend?.processCount) }
        ],
        share: {
          label: "Backend overhead PSS share within the TwiCC service group",
          total: snapshot.backend?.pssBytes,
          unitLabel: "PSS",
          value: snapshot.backend?.pssBytes
        },
        title: "Backend overhead"
      }));
      list.append(backend.group);
    }

    const projects = [...(snapshot.projects || [])].sort((left, right) => (
      (Number(right.pssBytes) || 0) - (Number(left.pssBytes) || 0) ||
      String(left.projectName || "").localeCompare(String(right.projectName || ""))
    ));
    for (const [projectIndex, project] of projects.entries()) {
      const sessions = [...(project.sessions || [])].sort((left, right) => (
        (Number(right.pssBytes) || 0) - (Number(left.pssBytes) || 0) ||
        String(left.title || "").localeCompare(String(right.title || ""))
      ));
      const group = ui.createResourceGroup({
        metrics: [
          { label: "PSS", value: ui.formatMemory(project.pssBytes) },
          { label: "RSS", value: ui.formatMemory(project.rssBytes) },
          { label: "Sessions", tone: "count", value: ui.formatCount(sessions.length) },
          { label: "Processes", tone: "count", value: ui.formatCount(project.processCount) }
        ],
        share: {
          label: `${project.projectName || "TwiCC project"} share of total TwiCC PSS`,
          total: snapshot.pssBytes,
          unitLabel: "PSS",
          value: project.pssBytes
        },
        stateKey: `twicc:${project.projectId || project.projectName || projectIndex}`,
        subtitle: `${ui.formatCount(sessions.length)} active ${sessions.length === 1 ? "session" : "sessions"}`,
        title: project.projectName || "TwiCC project"
      });
      for (const session of sessions) {
        group.rows.append(createTwiccResourceSessionRow(ui, session, project));
      }
      list.append(group.group);
    }
    if (list.children.length) {
      content.append(list);
    } else if (snapshot.available) {
      content.append(ui.element("p", "system-resources-empty", "No TwiCC process is currently running."));
    }
    ui.addError(content, providerSnapshot?.error || snapshot.error);
  }

  function createTwiccResourceRendererProvider() {
    return Object.freeze({
      id: TWICC_RESOURCE_PROVIDER_ID,
      kind: "boatyard.resourceProvider",
      label: "TwiCC",
      order: 250,
      paneId: TWICC_RESOURCE_PANE_ID,
      renderDetails: renderTwiccResourceDetails,
      renderOverview: renderTwiccResourceOverview,
      sectionId: "twicc",
      subtitle: "Local backend and active agent memory by project",
      title: "TwiCC"
    });
  }

  function getSystemResourcesService(): PluginResourceRendererHost | null {
    return registry.getService<PluginResourceRendererHost>(SYSTEM_RESOURCES_SERVICE_ID);
  }

  function renderTwiccResourcePane(container: HTMLElement) {
    const service = getSystemResourcesService();
    if (!service) {
      const message = document.createElement("p");
      message.className = "system-resources-empty system-resources-error";
      message.textContent = "System resources are unavailable.";
      container.replaceChildren(message);
      return;
    }
    return service.renderProviderPane(container, TWICC_RESOURCE_PROVIDER_ID);
  }

  function resolveSystemResourcesNavigation() {
    return getSystemResourcesService()?.resolveNavigation() || null;
  }

  registry.register(
    {
      id: "boatyard.twicc",
      name: "Twicc",
      version: "0.1.0",
      apiVersion: "0.1",
      contributes: {
        widgets: ["boatyard.twicc.sessionFlow", "boatyard.twicc.usage"],
        panes: ["boatyard.twicc.pane", "boatyard.twicc.sessionFlowPane", TWICC_RESOURCE_PANE_ID],
        projectNavBadges: ["boatyard.twicc.projectStatus"],
        globalSettings: ["boatyard.twicc.global"],
        projectSettings: ["boatyard.twicc.project"],
        services: ["boatyard.twicc.api", TWICC_RESOURCE_PROVIDER_ID]
      },
      permissions: [
        "projectConfig:read",
        "projectConfig:write",
        "pane:dom",
        "pane:wcv",
        "widget:provide",
        "service:provide"
      ]
    },
    {
      activate(ctx) {
        const twiccService = createTwiccService();
        ctx.services.provide("boatyard.twicc.api", twiccService);
        ctx.services.provide(TWICC_RESOURCE_PROVIDER_ID, createTwiccResourceRendererProvider());
        ctx.events.on("boatyard.projectForm.sourcePathInspected", (event: unknown) => {
          syncProjectUrlField(event as TwiccSourcePathInspectedEvent);
        });
        startSessionNavigationRouting();
        startProjectStatusRefresh();

        ctx.status.set({
          state: "ready",
          summary: "Twicc integration is available"
        });

        ctx.settings.registerGlobalSection({
          id: "boatyard.twicc.global",
          title: "Twicc",
          fields: [
            {
              key: "twiccSessionFlowCutoffDays",
              label: "In progress inactivity cutoff (days)",
              type: "text",
              valueType: "text",
              defaultValue: "15",
              description: "Fold inactive sessions into Older sessions after this many days. Use 0 to disable."
            },
            {
              key: "twiccSessionFlowNewSessionPosition",
              label: "New session position",
              type: "select",
              valueType: "text",
              defaultValue: "top",
              options: [{ value: "top", label: "Top" }, { value: "bottom", label: "Bottom" }],
              description: "Where new In progress sessions appear, including sessions created in TwiCC or through MCP."
            },
            {
              key: "twiccBaseUrl",
              label: "Twicc base URL",
              type: "text",
              valueType: "url",
              placeholder: DEFAULT_TWICC_URL
            },
            {
              key: "twiccApiToken",
              label: "API token",
              type: "password",
              valueType: "text",
              placeholder: "Optional Bearer token"
            },
            {
              key: "twiccProjectStatusDisplay",
              label: "Project status display",
              type: "select",
              valueType: "text",
              defaultValue: TWICC_PROJECT_STATUS_DISPLAY_DEFAULT,
              options: TWICC_PROJECT_STATUS_DISPLAY_OPTIONS,
              description: "Choose whether project status uses text labels or the colored Twicc icon."
            },
            {
              key: "twiccTopbarUsageDisplay",
              label: "Top bar usage display",
              type: "select",
              valueType: "text",
              defaultValue: TWICC_TOPBAR_USAGE_DISPLAY_DEFAULT,
              options: TWICC_TOPBAR_USAGE_DISPLAY_OPTIONS,
              description: "Choose how the Twicc usage widget renders in the top bar."
            },
            {
              key: "twiccPaneSidebarPosition",
              label: "Pane sidebar position",
              type: "select",
              valueType: "text",
              defaultValue: TWICC_PANE_SIDEBAR_POSITION_DEFAULT,
              options: TWICC_PANE_SIDEBAR_POSITION_OPTIONS,
              description: "Choose which side of the Twicc conversation contains Session Flow."
            },
            {
              key: "twiccPaneSidebarDefaultState",
              label: "Pane sidebar initial state",
              type: "select",
              valueType: "text",
              defaultValue: TWICC_PANE_SIDEBAR_DEFAULT_STATE_DEFAULT,
              options: TWICC_PANE_SIDEBAR_DEFAULT_STATE_OPTIONS,
              description: "Choose the initial state for panes that do not have a saved sidebar preference."
            },
            {
              key: "twiccPaneBrowserControls",
              label: "Pane browser controls",
              type: "select",
              valueType: "text",
              defaultValue: TWICC_PANE_BROWSER_CONTROLS_DEFAULT,
              options: TWICC_PANE_BROWSER_CONTROLS_OPTIONS,
              description: "Keep browser navigation in a compact menu, show the full toolbar, or hide it."
            }
          ]
        });

        ctx.settings.registerProjectSection({
          id: "boatyard.twicc.project",
          title: "Twicc",
          fields: [
            {
              key: "twiccProjectUrl",
              label: "Twicc project URL",
              type: "text",
              valueType: "url",
              placeholder: `${DEFAULT_TWICC_URL}/project/example`,
              action: {
                label: "Create",
                pendingLabel: "Creating...",
                message: "TwiCC project not found. Create it as a trusted project?",
                async run({ coreFields, fields, globalConfig }: TwiccProjectFieldContext) {
                  const sourcePath = String(coreFields.sourcePath || "").trim();
                  if (!sourcePath) {
                    throw new Error("Source path is required to create a TwiCC project.");
                  }
                  const name = String(coreFields.name || "").trim();
                  if (!name) {
                    throw new Error("Project name is required to create a TwiCC project.");
                  }

                  const created = asCreatedProject(await invokePlugin("createProject", {
                    globalConfig: globalConfig || latestGlobalConfig,
                    name,
                    sourcePath
                  }));
                  if (!created?.url) {
                    throw new Error("TwiCC project was created but no URL was returned.");
                  }

                  fields.setValue("twiccProjectUrl", created.url, { markEdited: true });
                  fields.setActionVisible("twiccProjectUrl", false);
                }
              }
            }
          ]
        });

        ctx.panes.register({
          id: TWICC_RESOURCE_PANE_ID,
          webAppId: TWICC_RESOURCE_PANE_ID,
          key: "twicc-system-resources",
          title: "Resources",
          icon: "info",
          kind: "dom",
          parentLabel: "Resources",
          parentWebAppId: SYSTEM_RESOURCES_PANE_ID,
          resolveNavigation: resolveSystemResourcesNavigation,
          scope: "global",
          showInMenu: false,
          render: renderTwiccResourcePane
        });

        ctx.panes.register({
          id: "boatyard.twicc.timelinePane",
          webAppId: TWICC_TIMELINE_WEB_APP_ID,
          key: TWICC_TIMELINE_WEB_APP_ID,
          title: "TwiCC Timeline",
          iconUrl: twiccIconUrl,
          kind: "wcv",
          scope: "global",
          resolveNavigation: resolveTwiccPaneNavigation,
          resolveUrl({ globalPluginConfig }: PluginPaneResolveContext) {
            latestGlobalConfig = globalPluginConfig || {};
            return resolveTimelineUrl(latestGlobalConfig);
          }
        });

        ctx.panes.register({
          id: "boatyard.twicc.pane",
          webAppId: "twicc-plugin",
          key: "twicc-plugin",
          title: "Twicc",
          iconUrl: twiccIconUrl,
          kind: "wcv",
          scope: "project",
          renderHeaderActions: renderTwiccPaneHeaderActions,
          renderSidePanel: renderSessionFlowSidePanel,
          resolveNavigation: resolveTwiccPaneNavigation,
          resolveSidePanel: resolveTwiccPaneSidePanel,
          resolveUrl({ project, projectConfig }: PluginPaneResolveContext) {
            return twiccService.getProjectUrl(project || {}, { pluginConfig: projectConfig });
          }
        });

        ctx.panes.register({
          id: "boatyard.twicc.sessionFlowPane",
          webAppId: "twicc-session-flow",
          key: "twicc-session-flow",
          title: "Session Flow",
          iconUrl: twiccIconUrl,
          kind: "dom",
          parentLabel: "Twicc",
          parentWebAppId: "twicc-plugin",
          scope: "project",
          renderHeaderActions: renderSessionFlowHeaderActions,
          render(container: HTMLElement, paneProps: PluginRegistryRecord = {}) {
            return createSessionFlowPane(
              container,
              paneProps as TwiccPluginOptions & { project?: TwiccProject }
            );
          }
        });

        ctx.projectNavBadges.register({
          id: "boatyard.twicc.projectStatus",
          render({ project, projectConfig, globalConfig, isActiveProject }: PluginProjectNavBadgeRenderContext) {
            latestGlobalConfig = globalConfig || {};
            return createProjectStatusBadge(project || {}, projectConfig, {
              globalPluginConfig: globalConfig,
              isActiveProject
            });
          }
        });

        registerUsageWidget(ctx);
        registerSessionFlowWidget(ctx);
      },
      deactivate() {
        stopSessionNavigationRouting();
        stopProjectStatusRefresh();
      }
    }
  );
})(window);
