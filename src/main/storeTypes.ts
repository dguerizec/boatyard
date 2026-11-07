import type { HugescreenState } from "./hugescreenState";
import type { HugescreenZones } from "../renderer/hugescreenZones.js";
import type { Bounds } from "./storeUtils";

export type WindowState = {
  hugescreenDefault?: HugescreenState;
  hugescreenEdgeZones?: HugescreenZones;
  hugescreenPanMode?: "continuous" | "edge";
  bounds: Bounds;
  isFullScreen: boolean;
  isMaximized: boolean;
};

export type WorkspaceWindowState = {
  id: string;
  navigation: NavigationState;
  syncGroupId: string;
  webApps: Record<string, WebAppState>;
  paneLayouts: Record<string, PaneLayoutNode>;
  widgetLayouts: Record<string, ProjectWidgetLayout>;
  terminalSelections: Record<string, Record<string, string>>;
  terminalTabOrders: Record<string, string[]>;
  window: WindowState;
};

export type WorkspaceSyncGroup = {
  id: string;
  activeProjectId: string | null;
};

export type WorkspaceSessionState = {
  groups: Record<string, WorkspaceSyncGroup>;
  windows: Record<string, WorkspaceWindowState>;
};

export type LayoutPaneNode = {
  type: "pane";
  id: string;
  paneTypeId: string | null;
} | {
  type: "split";
  id: string;
  direction: "horizontal" | "vertical";
  ratio: number;
  first: LayoutPaneNode;
  second: LayoutPaneNode;
};

export type WorkspaceLayout = {
  hugescreen?: HugescreenState;
  builtIn?: boolean;
  id: string;
  name: string;
  paneLayout: LayoutPaneNode;
  projectId: string | null;
};

export type WebAppOpenRule = {
  pattern: string;
  target: string;
  scope: string;
  label: string;
  sourcePaneId?: string;
  targetLabel?: string;
  projectId?: string;
};

export type SettingsState = {
  projectsBasePath: string;
  importDestinationRules: import("../renderer/projectImport").ImportDestinationRule[];
  blurWebAppOverlays: boolean;
  compactPaneTabs: boolean;
  passwordManagerEnabled: boolean;
  passwordManagerDisclaimerAccepted: boolean;
  widgetRailWidth: number;
  terminalEnv: string;
  webAppOpenRules: WebAppOpenRule[];
};

export type NavigationState = {
  shareSidebar?: import("../shared/shareSidebar").ShareSidebarState;
  view: string;
  projectId: string | null;
  collapsedProjectGroups: string[];
  pinnedProjectIds: string[];
  sidebarCollapsed: boolean;
};

export type AppState = {
  lastSeenVersion: string;
  pendingChangelogFromVersion: string;
  dismissedChangelogVersion: string;
};

export type OnboardingState = {
  completedVersion: number;
  completedAt: string;
};

export type PasswordCredentialState = {
  username: string;
  encryptedPassword: string;
  updatedAt: string;
};

export type WebAppState = {
  faviconPageUrl?: string;
  faviconUrl?: string;
  url: string;
};

export type WebAppHomeTab = {
  id: string;
  parentWebAppId: string;
  parentLabel: string;
  label: string;
  url: string;
};

export type PaneWebApp = WebAppHomeTab;

export type PaneLayoutNode = {
  type: "pane";
  id: string;
  expansion?: {
    active?: boolean;
    paneIds: string[];
  };
  selectedWebAppId?: string;
  transientWebApp?: PaneWebApp;
} | {
  type: "split";
  id: string;
  direction: "horizontal" | "vertical";
  ratio: number;
  first: PaneLayoutNode;
  second: PaneLayoutNode;
  expandedChild?: "first" | "second";
};

export type WidgetSize = {
  columns: number;
  rows: number;
};

export type WidgetPosition = {
  x: number;
  y: number;
};

export type WidgetLayout = {
  order: string[];
  hidden: string[];
  sizes: Record<string, WidgetSize>;
  positions: Record<string, WidgetPosition>;
  locked: boolean;
};

export type ProjectWidgetLayout = {
  panes: Record<string, WidgetLayout>;
};

export type TopbarWidgetsState = {
  order: string[];
};

export type PluginConfigValue = string | number | boolean;
export type PluginConfigObject = Record<string, PluginConfigValue>;

export type ProjectUrl = {
  id: string;
  label: string;
  url: string;
};

export type ProjectWidgetPane = {
  id: string;
  label: string;
};

export type StoredProject = {
  id: string;
  slug: string;
  name: string;
  group: string;
  sourcePath: string;
  gitUrl: string;
  repoUrl: string;
  devBranch: string;
  terminalEnv: string;
  previewUrl: string;
  urls: ProjectUrl[];
  webAppHomeTabs: WebAppHomeTab[];
  webAppOpenRules: WebAppOpenRule[];
  widgetPanes: ProjectWidgetPane[];
  bounds: Bounds;
  isOpen: boolean;
};

export type ProjectStoreState = {
  projectHugescreen: Record<string, HugescreenState>;
  app: AppState;
  globalUrls: ProjectUrl[];
  layouts: WorkspaceLayout[];
  navigation: NavigationState;
  onboarding: OnboardingState;
  paneLayouts: Record<string, PaneLayoutNode>;
  passwordVault: Record<string, PasswordCredentialState>;
  pluginConfig: {
    global: Record<string, PluginConfigObject>;
    projects: Record<string, Record<string, PluginConfigObject>>;
  };
  plugins: {
    enabled: Record<string, boolean>;
  };
  projects: StoredProject[];
  schemaVersion: number;
  settings: SettingsState;
  terminalSelections: Record<string, Record<string, string>>;
  terminalTabOrders: Record<string, string[]>;
  topbarWidgets: TopbarWidgetsState;
  webApps: Record<string, WebAppState>;
  widgetLayouts: Record<string, ProjectWidgetLayout>;
  window: WindowState;
  workspaceSession: WorkspaceSessionState;
};
