import { createGitHubImportAnalyzer, parseImportRepository, prepareImportDestination, startGitHubClone } from "./githubImport.js";
import type { RemoteAudioMode } from "../shared/remoteAudio.js";
import { canShareScreen, sharedProjectKey } from "./shareScreenPolicy.js";
import { loadRemoteAccessSettings, RemoteAccessManager, type RemoteAccessMode } from "./remoteAccessManager.js";
import { ShareChatStore } from "./shareChatStore.js";
import { ShareAccessState } from "./shareAccessState.js";
import { RemoteAccessController } from "./remoteAccessController.js";
import { RemoteAccessService } from "./remoteAccess.js";
import { getRemoteStreamingHost } from "./remoteStreamingHost.js";
import { WebrtcSettingsStore } from "./webrtcSettings.js";
import { HugescreenPreferences } from "./hugescreenPreferences.js";
import { HugescreenOperationQueue, normalizeHugescreenState, type HugescreenState } from "./hugescreenState.js";
import { parseHugescreenZones, type HugescreenZones } from "../renderer/hugescreenZones.js";
import { getOversizedBootstrapBounds, needsOversizedRestore, restoreOversizedWindow } from "./windowGeometry.js";
import { NO_FRAME_INSETS, readWindowFrameInsets } from "./windowFrameInsets.js";
import { createHugescreenEdgeDriver } from "./hugescreenX11.js";
import { Hugescreen } from "./hugescreen.js";
import { selectEditorFiles } from "./filePicker.js";
import { createMcpProject } from "./mcpProjectCreation.js";
import { applyWebAppViewport } from "./webAppViewport.js";
import { configureVideoDecode } from "./videoDecodePolicy.js";
import type {
  BrowserWindow as ElectronBrowserWindow,
  ContextMenuParams,
  Input,
  MouseInputEvent,
  HandlerDetails,
  IpcMainInvokeEvent,
  IpcMainEvent,
  NativeImage,
  Rectangle,
  WebContents as ElectronWebContents
} from "electron";
import type {
  MainProject,
  PasswordManagerInstance,
  PluginHostInstance,
  ProjectStoreInstance,
  ShowWebAppPayload,
  OpenWebAppModalPayload,
  TerminalServiceInstance,
  UnknownRecord,
  UpdateManagerInstance,
  WebAppCapture,
  WebAppItem,
  WebAppLookup,
  WebAppOpenOptions
} from "./mainTypes.js";
import { createWebAppContextMenu } from "./webAppContextMenu.js";
import { createAppThemeManager, getAppBackgroundColor } from "./appTheme.js";
import { cleanupOrphanedTerminalClientSessions } from "./terminalClientSessionLifecycle.js";
import { createTerminalShutdownCoordinator } from "./terminalShutdown.js";
import { getLiveWindowWebContents } from "./browserWindowTarget.js";
import { WorkspaceWindowRuntime } from "./workspaceWindowRuntime.js";
import { resolveWebAppShowNavigation } from "./webAppShowNavigation.js";
import { McpRendererBroker, McpRendererError } from "./mcpRendererBroker.js";
import { McpServerService } from "./mcpServer.js";
import { McpAgentConnectionInstaller } from "./mcpAgentConnectionInstaller.js";
import { McpSkillInstaller } from "./mcpSkillInstaller.js";
import { McpSettingsStore } from "./mcpSettingsStore.js";
import {
  parsePaneCaptureTarget,
  resolvePaneRelativeCaptureRectangle,
  type PaneCaptureRectangle
} from "./paneCapture.js";
import {
  DEFAULT_PROFILE_NAME,
  PROFILES_DIRECTORY_NAME,
  canonicalizeDirectory,
  migrateConfigurationRootToProfiles,
  parseLaunchDescriptor,
  resolveDefaultConfigurationRoot,
  resolveProfileLaunch,
  routeLaunchDescriptor,
  type LaunchDescriptor
} from "./launchDescriptor.js";

const { execFile } = require("node:child_process");
const { createHash } = require("node:crypto");
const path = require("node:path");
const { promisify } = require("node:util");
const { app, BrowserWindow, WebContentsView, clipboard, desktopCapturer, dialog, ipcMain, nativeTheme, Notification, screen, shell } = require("electron");
const { createCaptureRunner } = require("./captureRunner");
const { PasswordManager } = require("./passwordManager");
const { PluginHost } = require("./pluginHost");
const { ProjectStore, deriveRepoUrl } = require("./store");
const { SecretStore } = require("./secretStore");
const { getErrorCode } = require("./storeUtils");
const { TerminalService } = require("./terminalService");
const { createUpdateManager, normalizeVersionTag } = require("./updateManager");

const execFileAsync = promisify(execFile);
const terminalSessionPrefix = process.env.BOATYARD_TERMINAL_SESSION_PREFIX || "boatyard";
const WEBAPP_SESSION_PARTITION = "persist:boatyard-webapps";
const WEBAPP_FREEZE_CAPTURE_TIMEOUT_MS = 350;
const DEFAULT_WEBAPP_BACKGROUND_COLOR = "#101521";
const WORKSPACE_MIN_WIDTH = 640;
const WORKSPACE_MIN_HEIGHT = 480;

configureVideoDecode({ commandLine: app.commandLine });

if (process.platform === "linux") {
  // FileChooser portal versions below 4 ignore dialog.defaultPath.
  app.commandLine.appendSwitch("xdg-portal-required-version", "4");
}

if (process.env.BOATYARD_USER_DATA_PATH) {
  app.setPath("userData", canonicalizeDirectory(process.env.BOATYARD_USER_DATA_PATH));
}

const hugescreenPreferences = new HugescreenPreferences(path.join(app.getPath("userData"), "hugescreen.json"));

const configurationRoot = process.env.BOATYARD_CONFIG_ROOT || resolveDefaultConfigurationRoot({
  cwd: process.cwd(),
  home: app.getPath("home"),
  isPackaged: app.isPackaged
});
const initialLaunchDescriptor = resolveProfileLaunch({
  argv: process.argv,
  configurationRoot
});
const defaultConfigDirectory = path.join(
  initialLaunchDescriptor.configurationRoot,
  PROFILES_DIRECTORY_NAME,
  DEFAULT_PROFILE_NAME
);
const legacyConfigurationDirectory = process.env.BOATYARD_STATE_PATH
  ? initialLaunchDescriptor.configDirectory
  : defaultConfigDirectory;
const isPrimaryInstance = app.requestSingleInstanceLock(initialLaunchDescriptor);
if (!isPrimaryInstance) {
  app.exit(0);
}

let mainWindow: ElectronBrowserWindow | null = null;
let secretStore: {
  getPasswordCredential(origin: string): { encryptedPassword: string; username: string } | null;
  importPasswordVault(passwordVault: unknown): void;
  load(): void;
  updatePasswordCredential(origin: string, credential: { encryptedPassword: string; username: string }): void;
};
let store: ProjectStoreInstance;
let pluginHost: PluginHostInstance;
let updateManager: UpdateManagerInstance;
let mcpServerService: McpServerService;
let remoteAccessController: RemoteAccessManager;
let shareChatStore: ShareChatStore;
let shareNavigationRevision = 0;
const shareNavigation = new Map<string, { view?: string; projectId?: string | null; revision: number }>();
let webrtcSettingsStore: WebrtcSettingsStore;
let mcpAgentConnectionInstaller: McpAgentConnectionInstaller;
let mcpSkillInstaller: McpSkillInstaller;
let mcpSettingsStore: McpSettingsStore;
type ConfigurationContext = {
  configDirectory: string;
  passwordManager: PasswordManagerInstance;
  pluginHost: PluginHostInstance;
  store: ProjectStoreInstance;
  terminalService: TerminalServiceInstance;
  updateManager: UpdateManagerInstance;
};
const configurationContexts = new Map<string, ConfigurationContext>();
const pendingLaunchDescriptors: LaunchDescriptor[] = [];
let launchRoutingReady = false;
type WorkspaceWindowRecord = {
  configuration: ConfigurationContext;
  id: string;
  runtime: WorkspaceWindowRuntime;
  hugescreen: Hugescreen;
  refreshFrameInsets(): Promise<void>;
  restoringGeometry: boolean;
  hugescreenProjectId: string;
  hugescreenDirty: boolean;
  hugescreenDefault?: HugescreenState;
  saveStateTimer: ReturnType<typeof setTimeout> | null;
  syncGroupId: string;
  window: ElectronBrowserWindow;
};
const workspaceWindows = new Map<string, WorkspaceWindowRecord>();
const mcpRendererBroker = new McpRendererBroker();
const appThemeManager = createAppThemeManager({
  getTargets: () => [...workspaceWindows.values()].map((workspaceWindow) => workspaceWindow.runtime),
  nativeTheme
});
const individuallyClosingWindowIds = new Set<string>();
type WorkspaceLayoutUndoSnapshot = {
  hugescreen?: HugescreenState;
  workingHugescreen?: HugescreenState;
  configuration: ConfigurationContext;
  paneLayout: unknown;
  projectId: string;
  sourceWindowId: string;
};
const workspaceLayoutUndoSnapshots = new Map<string, WorkspaceLayoutUndoSnapshot>();
let isQuitting = false;
const terminalShutdownCoordinator = createTerminalShutdownCoordinator({
  getServices: () => [...configurationContexts.values()].map((configuration) => configuration.terminalService),
  onError: (error) => {
    console.warn(`Could not detach terminals before quitting: ${error instanceof Error ? error.message : String(error)}`);
  },
  quit: () => app.quit()
});
const webAppViews = new Map<string, WebAppItem>();
let activeWebAppKey: string | null = null;
let visibleWebAppKeys = new Set<string>();
type WebAppFreeze = { all: boolean; keys: Set<string>; rect: Rectangle | null };
const webAppFreezes = new Map<number, WebAppFreeze>();
let nextWebAppFreezeToken = 1;
const captureRunner = createCaptureRunner({
  captureScreen: captureWorkspaceDisplay,
  getMainWindow: () => getPrimaryWorkspaceWindow()?.window || null,
  quitApp: () => app.quit()
});

async function captureWorkspaceDisplay(): Promise<NativeImage> {
  const workspaceWindow = getPrimaryWorkspaceWindow()?.window;
  if (!workspaceWindow) {
    throw new Error("Screen capture requires an active workspace window.");
  }

  return captureWorkspaceWindowDisplay(workspaceWindow);
}

async function prepareWorkspaceWindowCapture(workspaceWindow: ElectronBrowserWindow): Promise<void> {
  workspaceWindow.moveTop();
  workspaceWindow.focus();
  await new Promise((resolve) => setTimeout(resolve, 250));
}

async function captureWorkspaceWindowDisplay(
  workspaceWindow: ElectronBrowserWindow,
  options: { prepare?: boolean } = {}
): Promise<NativeImage> {
  if (options.prepare !== false) {
    await prepareWorkspaceWindowCapture(workspaceWindow);
  }

  const contentBounds = workspaceWindow.getContentBounds();
  const display = screen.getDisplayMatching(contentBounds);
  const thumbnailSize = {
    width: Math.round(display.size.width * display.scaleFactor),
    height: Math.round(display.size.height * display.scaleFactor)
  };
  const sources = await desktopCapturer.getSources({
    types: ["screen"],
    thumbnailSize
  });
  const source = sources.find((candidate: { display_id?: string }) => candidate.display_id === String(display.id))
    || sources[0];
  if (!source || source.thumbnail.isEmpty()) {
    throw new Error("Electron could not capture the workspace display.");
  }

  const sourceSize = source.thumbnail.getSize();
  const scaleX = sourceSize.width / display.size.width;
  const scaleY = sourceSize.height / display.size.height;
  const cropX = Math.max(0, Math.round((contentBounds.x - display.bounds.x) * scaleX));
  const cropY = Math.max(0, Math.round((contentBounds.y - display.bounds.y) * scaleY));
  const cropped = source.thumbnail.crop({
    x: cropX,
    y: cropY,
    width: Math.min(sourceSize.width - cropX, Math.round(contentBounds.width * scaleX)),
    height: Math.min(sourceSize.height - cropY, Math.round(contentBounds.height * scaleY))
  });
  if (cropped.isEmpty()) {
    throw new Error("Electron could not crop the workspace display capture.");
  }
  return cropped.resize({
    width: contentBounds.width,
    height: contentBounds.height,
    quality: "best"
  });
}

function finiteNumber(value: unknown, fallback: number) {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function getLegacyStorePath(configDirectory: string) {
  if (configDirectory !== legacyConfigurationDirectory) {
    return null;
  }
  return process.env.BOATYARD_STATE_PATH || path.join(app.getPath("userData"), "boatyard-state.json");
}

function migrateLegacyConfigurationIntoItsProfile(): void {
  const migrationStore = new ProjectStore({
    configDirectory: legacyConfigurationDirectory,
    legacyFilePath: getLegacyStorePath(legacyConfigurationDirectory)
  });
  migrationStore.load();
  const passwordVault = migrationStore.getPasswordVaultForMigration();
  secretStore.importPasswordVault(passwordVault);
  if (
    passwordVault &&
    typeof passwordVault === "object" &&
    !Array.isArray(passwordVault) &&
    Object.keys(passwordVault).length
  ) {
    migrationStore.save();
  }
}

function getPrimaryWorkspaceWindow() {
  return workspaceWindows.values().next().value as WorkspaceWindowRecord | undefined;
}

function getWorkspaceWindowRegistryKey(configuration: ConfigurationContext, windowId: string) {
  return `${configuration.configDirectory}\u0000${windowId}`;
}

function getMcpContextId(configuration: ConfigurationContext): string {
  return createHash("sha256").update(configuration.configDirectory).digest("hex").slice(0, 16);
}

function listMcpWindows() {
  return {
    windows: [...workspaceWindows.values()].map((workspaceWindow) => {
      const windowState = workspaceWindow.configuration.store.getStateForWorkspaceWindow(workspaceWindow.id);
      const navigation = windowState.navigation && typeof windowState.navigation === "object"
        ? windowState.navigation as UnknownRecord
        : {};
      return {
        contextId: getMcpContextId(workspaceWindow.configuration),
        contextLabel: path.basename(workspaceWindow.configuration.configDirectory),
        windowId: workspaceWindow.id,
        title: workspaceWindow.window.getTitle(),
        focused: workspaceWindow.window.isFocused(),
        activeProjectId: typeof navigation.projectId === "string" ? navigation.projectId : null,
        projects: [
          { id: "__global__", name: "Global" },
          ...windowState.projects.map((project: MainProject) => ({
            id: String(project.id || ""),
            name: String(project.name || project.slug || project.id || "")
          })).filter((project: { id: string }) => project.id)
        ]
      };
    })
  };
}

function getMcpWorkspaceWindow(contextId: string, windowId: string): WorkspaceWindowRecord {
  const workspaceWindow = [...workspaceWindows.values()].find((candidate) => (
    getMcpContextId(candidate.configuration) === contextId && candidate.id === windowId
  ));
  if (!workspaceWindow) {
    throw new McpRendererError(
      "WINDOW_NOT_AVAILABLE",
      `Boatyard window ${windowId} is not open in context ${contextId}.`
    );
  }
  return workspaceWindow;
}

async function requestMcpPane(
  contextId: string,
  windowId: string,
  operation: string,
  input: Record<string, unknown>
) {
  const workspaceWindow = getMcpWorkspaceWindow(contextId, windowId);
  if (operation === "click_pane" || operation === "fill_pane" || operation === "set_pane_autofill") {
    if (operation === "set_pane_autofill" && input.enabled === true) {
      const status = workspaceWindow.configuration.passwordManager.getStatus();
      if (!status.enabled || !status.encryptionAvailable) {
        throw new McpRendererError("AUTOFILL_UNAVAILABLE", "Enable the local password manager through the existing settings flow first.");
      }
    }
    const resolveTarget = async () => {
      const result = await mcpRendererBroker.request(
        workspaceWindow.window.webContents, operation === "click_pane" ? "get_pane_click_target" : "get_pane_fill_target", input
      ) as Record<string, unknown>;
      return { ...parsePaneCaptureTarget(result), key: String(result.key || "") };
    };
    const target = await resolveTarget();
    const resolveBounds = async () => {
      const current = await resolveTarget();
      if (current.key !== target.key) {
        throw new McpRendererError("LAYOUT_CHANGED", "The selected web content changed before the interaction.");
      }
      return current.bounds;
    };
    const result = operation === "click_pane"
      ? await workspaceWindow.runtime.clickWebApp(target.key, input, resolveBounds)
      : operation === "set_pane_autofill"
        ? await workspaceWindow.runtime.setPaneAutofill(target.key, input, resolveBounds)
        : await workspaceWindow.runtime.fillWebApp(target.key, input, resolveBounds);
    return { projectId: target.projectId, paneId: target.paneId, revision: target.revision, ...result };
  }
  return mcpRendererBroker.request(workspaceWindow.window.webContents, operation, input);
}

async function captureMcpPane(
  contextId: string,
  windowId: string,
  input: Record<string, unknown>
) {
  const workspaceWindow = getMcpWorkspaceWindow(contextId, windowId);
  await prepareWorkspaceWindowCapture(workspaceWindow.window);
  const target = parsePaneCaptureTarget(await mcpRendererBroker.request(
    workspaceWindow.window.webContents,
    "get_pane_capture_bounds",
    input
  ));
  const requestedRectangle = input.rect && typeof input.rect === "object" && !Array.isArray(input.rect)
    ? input.rect as PaneCaptureRectangle
    : undefined;
  const rectangle = resolvePaneRelativeCaptureRectangle(target.bounds, requestedRectangle);
  const workspaceImage = await captureWorkspaceWindowDisplay(workspaceWindow.window, { prepare: false });
  const image = workspaceImage.crop(rectangle.absolute);
  if (image.isEmpty()) {
    throw new McpRendererError("PANE_CAPTURE_FAILED", "Electron could not capture the requested pane pixels.");
  }
  const size = image.getSize();
  return {
    data: image.toPNG().toString("base64"),
    mimeType: "image/png" as const,
    metadata: {
      projectId: target.projectId,
      paneId: target.paneId,
      revision: target.revision,
      paneSize: { width: target.bounds.width, height: target.bounds.height },
      rect: rectangle.relative,
      image: { mimeType: "image/png", width: size.width, height: size.height }
    }
  };
}

function getConfigurationForWebContents(webContents: ElectronWebContents) {
  return getWorkspaceWindowForWebContents(webContents)?.configuration || null;
}

function getConfigurationForEvent(event: IpcMainInvokeEvent): ConfigurationContext {
  const configuration = getConfigurationForWebContents(event.sender);
  if (!configuration) {
    throw new Error("Boatyard configuration context is not available.");
  }
  return configuration;
}

function getWorkspaceWindowIdForEvent(event: IpcMainInvokeEvent): string | null {
  return getWorkspaceWindowForWebContents(event.sender)?.id || null;
}

function getWorkspaceWindowForWebContents(webContents: ElectronWebContents) {
  return [...workspaceWindows.values()].find((workspaceWindow) => workspaceWindow.window.webContents.id === webContents.id) || null;
}

function getWorkspaceWindowForWebAppContents(webContents: ElectronWebContents) {
  return [...workspaceWindows.values()].find((workspaceWindow) => workspaceWindow.runtime.getWebAppForWebContents(webContents)) || null;
}

function getRestoredWindowBounds(bounds: Partial<Rectangle>) {
  const normalized = {
    x: Math.round(Number(bounds.x) || 0),
    y: Math.round(Number(bounds.y) || 0),
    width: Math.max(WORKSPACE_MIN_WIDTH, Math.round(Number(bounds.width) || 1280)),
    height: Math.max(WORKSPACE_MIN_HEIGHT, Math.round(Number(bounds.height) || 800))
  };
  const isVisibleOnAnyDisplay = screen.getAllDisplays().some((display: { workArea: Rectangle }) => {
    const workArea = display.workArea;
    return normalized.x < workArea.x + workArea.width &&
      normalized.x + normalized.width > workArea.x &&
      normalized.y < workArea.y + workArea.height &&
      normalized.y + normalized.height > workArea.y;
  });
  if (isVisibleOnAnyDisplay) {
    return normalized;
  }

  const primaryWorkArea = screen.getPrimaryDisplay().workArea as Rectangle;
  return {
    x: primaryWorkArea.x + Math.max(0, Math.round((primaryWorkArea.width - Math.min(1280, primaryWorkArea.width)) / 2)),
    y: primaryWorkArea.y + Math.max(0, Math.round((primaryWorkArea.height - Math.min(800, primaryWorkArea.height)) / 2)),
    width: Math.min(1280, primaryWorkArea.width),
    height: Math.min(800, primaryWorkArea.height)
  };
}

type CreateWorkspaceWindowOptions = {
  configuration?: ConfigurationContext;
  id?: string;
  sourceWindowId?: string | null;
  syncGroupId?: string;
};

function createMainWindow(options: CreateWorkspaceWindowOptions = {}) {
  const configuration = options.configuration || configurationContexts.get(initialLaunchDescriptor.configDirectory);
  if (!configuration) {
    throw new Error("Boatyard configuration context is not available.");
  }
  const workspaceWindowId = options.id || crypto.randomUUID();
  const syncGroupId = options.syncGroupId || crypto.randomUUID();
  const persistedWorkspaceWindow = configuration.store.ensureWorkspaceWindow(workspaceWindowId, syncGroupId, options.sourceWindowId) as {
    window: { bounds: Partial<Rectangle>; hugescreenDefault?: HugescreenState; isFullScreen?: boolean; isMaximized?: boolean; hugescreenPanMode?: "continuous" | "edge"; hugescreenEdgeZones?: HugescreenZones };
  };
  const windowState = persistedWorkspaceWindow.window;

  const restoredBounds = getRestoredWindowBounds(windowState.bounds);
  const restoreArea = screen.getDisplayMatching(restoredBounds).workArea as Rectangle;
  const restoreOversized = needsOversizedRestore(restoredBounds, restoreArea, windowState);
  const window = new BrowserWindow({
    ...(restoreOversized ? getOversizedBootstrapBounds(restoredBounds, restoreArea) : restoredBounds),
    ...(restoreOversized ? { show: false, opacity: 0 } : {}),
    minWidth: WORKSPACE_MIN_WIDTH,
    minHeight: WORKSPACE_MIN_HEIGHT,
    title: "Boatyard",
    icon: path.join(__dirname, "../renderer/assets/boatyard-icon.png"),
    backgroundColor: getAppBackgroundColor(appThemeManager.getTheme()),
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });
  let frameInsets = NO_FRAME_INSETS;
  let frameInsetsRequest = 0;
  const refreshFrameInsets = async () => {
    if (window.isDestroyed()) return;
    const request = ++frameInsetsRequest;
    const scaleFactor = screen.getDisplayMatching(window.getBounds()).scaleFactor;
    const insets = await readWindowFrameInsets(window, scaleFactor);
    if (insets && request === frameInsetsRequest) frameInsets = insets;
  };
  window.on("focus", refreshFrameInsets);
  const rendererWebContentsId = window.webContents.id;
  mainWindow = window;
  const workspaceWindow: WorkspaceWindowRecord = {
    configuration,
    id: workspaceWindowId,
    syncGroupId,
    window,
    runtime: new WorkspaceWindowRuntime({
      id: workspaceWindowId,
      window,
      store: configuration.store,
      theme: appThemeManager.getTheme(),
      openExternalUrl
    }),
    hugescreen: new Hugescreen({
      panMode: windowState.hugescreenPanMode,
      zones: hugescreenPreferences.getZones(configuration.store.getLegacyHugescreenZones()),
      edgeDriver: createHugescreenEdgeDriver(window),
      window,
      getWorkArea: () => screen.getDisplayMatching(window.getBounds()).workArea,
      getCursor: () => screen.getCursorScreenPoint(),
      getFrameInsets: () => frameInsets,
      refreshFrameInsets,
      changed: (active) => {
        if (!window.isDestroyed()) window.webContents.send("hugescreen:changed", active);
        if (!workspaceWindow.restoringGeometry) {
          workspaceWindow.hugescreenDirty = true;
          saveProjectHugescreen(workspaceWindow);
        }
      }
    }),
    refreshFrameInsets,
    restoringGeometry: true,
    hugescreenProjectId: hugescreenProjectId(configuration.store.getStateForWorkspaceWindow(workspaceWindowId).navigation),
    hugescreenDirty: false,
    hugescreenDefault: windowState.hugescreenDefault,
    saveStateTimer: null
  };
  workspaceWindows.set(getWorkspaceWindowRegistryKey(configuration, workspaceWindow.id), workspaceWindow);

  if (windowState.isMaximized) {
    window.maximize();
  }
  if (windowState.isFullScreen) {
    window.setFullScreen(true);
  }

  window.loadFile(path.join(__dirname, "../renderer/index.html"));
  if (captureRunner.isCaptureMode()) {
    window.webContents.on("console-message", (event: UnknownRecord) => {
      const details = event;
      console.log(`[capture renderer:${details.level}] ${details.message} (${details.sourceId}:${details.lineNumber})`);
    });
    window.webContents.on("render-process-gone", (_event: Event, details: { reason?: string }) => {
      console.error(`[capture renderer gone] ${details.reason}`);
    });
  }
  const ready = new Promise<void>(resolve => {
    window.once("ready-to-show", resolve);
    window.once("closed", resolve);
  });
  void hugescreenQueue(configuration).run(async () => {
    await ready;
    if (window.isDestroyed()) return;
    window.show();
    if (restoreOversized) {
      try {
        await restoreOversizedWindow(window, restoredBounds);
      } catch (error) {
        console.warn(`Could not restore oversized window geometry: ${(error as Error).message}`);
      }
      if (window.isDestroyed()) return;
    }

    await refreshFrameInsets();
    if (window.isDestroyed()) return;
    await workspaceWindow.hugescreen.refreshEdgeSupport();
    // Freeze legacy geometry before a project restore or the first user resize.
    // Persist it separately so unseen projects never inherit another project's size.
    const savedHugescreen = configuration.store.getProjectHugescreen(workspaceWindow.hugescreenProjectId);
    if (!workspaceWindow.hugescreenDefault) {
      const initial = workspaceWindow.hugescreen.captureState();
      // Older project-aware versions did not save a fallback. Their last native
      // bounds may already belong to an oversized project; use a fitting fallback.
      workspaceWindow.hugescreenDefault = savedHugescreen ? {
        ...initial, widthMultiplier: Math.min(1, initial.widthMultiplier),
        heightMultiplier: Math.min(1, initial.heightMultiplier), enabled: false
      } : initial;
    }
    if (savedHugescreen) await workspaceWindow.hugescreen.restoreState(savedHugescreen);
    else workspaceWindow.hugescreen.enableForOversizedWindow();
    workspaceWindow.restoringGeometry = false;
    saveWindowState(workspaceWindow);

    if (captureRunner.isCaptureMode()) {
      captureRunner.runCaptureRequest().catch((error: Error) => {
        console.error(`Capture failed: ${error.stack || error.message}`);
        app.exit(1);
      });
      return;
    }

    if (process.argv.includes("--smoke")) {
      setTimeout(() => app.quit(), 500);
    }
  }).catch(error => {
    workspaceWindow.restoringGeometry = false;
    console.error("Could not restore Hugescreen:", error);
  });
  window.on("blur", () => workspaceWindow.hugescreen.suspend());
  window.on("focus", () => workspaceWindow.hugescreen.resume());
  window.on("closed", () => {
    shareNavigation.delete(`${getMcpContextId(configuration)}:${workspaceWindow.id}`);
    workspaceWindow.hugescreen.dispose();
    workspaceWindows.delete(getWorkspaceWindowRegistryKey(configuration, workspaceWindow.id));
    if (workspaceWindow.saveStateTimer) {
      clearTimeout(workspaceWindow.saveStateTimer);
      workspaceWindow.saveStateTimer = null;
    }
    if (mainWindow === window) {
      mainWindow = getPrimaryWorkspaceWindow()?.window || null;
    }
    mcpRendererBroker.rejectTarget(rendererWebContentsId);
    // Hidden streaming windows can outlive the last workspace and prevent
    // Electron's window-all-closed event from initiating normal shutdown.
    if (!isQuitting && !workspaceWindows.size && process.platform !== "darwin") {
      app.quit();
    }
  });

  window.on("move", () => scheduleWindowStateSave(workspaceWindow));
  window.on("resize", () => {
    if (workspaceWindow.restoringGeometry) workspaceWindow.hugescreen.resetPointer();
    else {
      workspaceWindow.hugescreen.onGeometryChanged();
      workspaceWindow.hugescreenDirty = true;
    }
    scheduleWindowStateSave(workspaceWindow);
  });
  window.on("maximize", () => saveWindowState(workspaceWindow));
  window.on("unmaximize", () => saveWindowState(workspaceWindow));
  window.on("enter-full-screen", () => saveWindowState(workspaceWindow));
  window.on("leave-full-screen", () => saveWindowState(workspaceWindow));
  window.on("close", (event: Event) => {
    if (!isQuitting && workspaceWindows.size > 1 && !individuallyClosingWindowIds.has(workspaceWindow.id)) {
      event.preventDefault();
      void dialog.showMessageBox(window, {
        type: "question",
        title: "Close Boatyard",
        message: "What would you like to close?",
        buttons: ["Close this window", "Quit Boatyard", "Cancel"],
        defaultId: 0,
        cancelId: 2
      }).then((result: { response: number }) => {
        if (result.response === 0) {
          individuallyClosingWindowIds.add(workspaceWindow.id);
          window.close();
        } else if (result.response === 1) {
          isQuitting = true;
          app.quit();
        }
      });
      return;
    }
    const individuallyClosing = individuallyClosingWindowIds.delete(workspaceWindow.id);
    if (workspaceWindow.saveStateTimer) {
      clearTimeout(workspaceWindow.saveStateTimer);
      workspaceWindow.saveStateTimer = null;
    }
    if (!individuallyClosing) {
      saveWindowState(workspaceWindow);
    }
    if (individuallyClosing) {
      configuration.store.removeWorkspaceWindow(workspaceWindow.id);
    }
    workspaceWindow.runtime.destroy();
  });
  return workspaceWindow;
}

const hugescreenQueues = new WeakMap<ConfigurationContext, HugescreenOperationQueue>();
function hugescreenQueue(configuration: ConfigurationContext) {
  let queue = hugescreenQueues.get(configuration);
  if (!queue) {
    queue = new HugescreenOperationQueue();
    hugescreenQueues.set(configuration, queue);
  }
  return queue;
}

function hugescreenProjectId(navigation: unknown): string {
  const value = navigation as { view?: string; projectId?: string } | undefined;
  return value?.view?.startsWith("project") && value.projectId ? value.projectId : "__global__";
}

function saveProjectHugescreen(workspace: WorkspaceWindowRecord) {
  if (workspace.restoringGeometry || !workspace.hugescreenDirty || workspace.window.isDestroyed()) return;
  workspace.configuration.store.updateProjectHugescreen(workspace.hugescreenProjectId, workspace.hugescreen.captureState());
  workspace.hugescreenDirty = false;
}

async function restoreProjectHugescreen(workspace: WorkspaceWindowRecord, state?: HugescreenState) {
  if (!state || workspace.window.isDestroyed()) return;
  workspace.restoringGeometry = true;
  try {
    await workspace.hugescreen.restoreState(state);
  } finally {
    workspace.restoringGeometry = false;
    workspace.hugescreenDirty = false;
    if (!workspace.window.isDestroyed()) saveWindowState(workspace);
  }
}

function saveWindowState(workspaceWindow: WorkspaceWindowRecord) {
  if (workspaceWindow.restoringGeometry || workspaceWindow.window.isMinimized()) {
    return;
  }

  saveProjectHugescreen(workspaceWindow);
  workspaceWindow.configuration.store.updateWorkspaceWindowState(workspaceWindow.id, {
    bounds: workspaceWindow.window.getNormalBounds(),
    isMaximized: workspaceWindow.window.isMaximized(),
    isFullScreen: workspaceWindow.window.isFullScreen(),
    hugescreenDefault: workspaceWindow.hugescreenDefault,
    hugescreenPanMode: workspaceWindow.hugescreen.mode
  });
}

function scheduleWindowStateSave(workspaceWindow: WorkspaceWindowRecord) {
  if (workspaceWindow.restoringGeometry) return;
  if (workspaceWindow.saveStateTimer) {
    clearTimeout(workspaceWindow.saveStateTimer);
  }
  workspaceWindow.saveStateTimer = setTimeout(() => {
    workspaceWindow.saveStateTimer = null;
    saveWindowState(workspaceWindow);
  }, 250);
}

function sendWorkspaceNavigation(configuration: ConfigurationContext, windowId: string, navigation: unknown) {
  const workspaceWindow = workspaceWindows.get(getWorkspaceWindowRegistryKey(configuration, windowId));
  const webContents = workspaceWindow ? getLiveWindowWebContents(workspaceWindow.window) : null;
  if (!webContents) {
    return;
  }
  // Keep synchronized windows private until their renderer accepts the navigation.
  shareNavigation.set(`${getMcpContextId(configuration)}:${windowId}`, { view: "", projectId: null, revision: ++shareNavigationRevision });
  webContents.send("workspace:navigation-changed", navigation);
}

function getWorkspaceWindowsForConfiguration(configuration: ConfigurationContext) {
  return [...workspaceWindows.values()].filter((workspaceWindow) => workspaceWindow.configuration === configuration);
}

function sendToConfiguration(configuration: ConfigurationContext, channel: string, payload: unknown) {
  for (const workspaceWindow of getWorkspaceWindowsForConfiguration(configuration)) {
    getLiveWindowWebContents(workspaceWindow.window)?.send(channel, payload);
  }
}

function getFocusedConfigurationWindow(configuration: ConfigurationContext) {
  return getWorkspaceWindowsForConfiguration(configuration).find((workspaceWindow) => workspaceWindow.window.isFocused()) ||
    getWorkspaceWindowsForConfiguration(configuration)[0] || null;
}

async function createConfigurationContext(configDirectory: string): Promise<ConfigurationContext> {
  const existing = configurationContexts.get(configDirectory);
  if (existing) {
    return existing;
  }

  const contextStore: ProjectStoreInstance = new ProjectStore({
    configDirectory,
    legacyFilePath: getLegacyStorePath(configDirectory)
  });
  contextStore.load();
  contextStore.reconcileAppVersion(app.getVersion());
  secretStore.importPasswordVault(contextStore.getState().passwordVault);

  let configuration: ConfigurationContext;
  const contextTerminalService: TerminalServiceInstance = new TerminalService({
    getProject: (projectId: string) => {
      if (projectId === "__global__") {
        const settings = contextStore.getState().settings || {};
        return {
          id: "__global__",
          name: "Global",
          slug: "global",
          sourcePath: settings.projectsBasePath || process.cwd(),
          terminalEnv: ""
        };
      }
      return contextStore.getState().projects.find((project: MainProject) => project.id === projectId);
    },
    getSettings: () => contextStore.getState().settings,
    sessionPrefix: terminalSessionPrefix,
    sendToRenderer: (channel: string, payload: unknown) => sendToConfiguration(configuration, channel, payload),
    suppressResizeWarnings: captureRunner.isCaptureMode()
  });
  const contextPluginHost: PluginHostInstance = new PluginHost({
    store: contextStore,
    execFileAsync,
    listWebContentsViews: () => getWorkspaceWindowsForConfiguration(configuration)
      .flatMap((workspaceWindow) => workspaceWindow.runtime.listWebContentsViewResources()),
    // Plugin connection/session material belongs to the Electron profile, not
    // to an individual Boatyard configuration profile.
    userDataPath: app.getPath("userData"),
    sendToRenderer: (channel: string, payload: unknown) => sendToConfiguration(configuration, channel, payload)
  });
  const contextUpdateManager: UpdateManagerInstance = createUpdateManager({
    getAppState: () => contextStore.getAppState()
  });
  const contextPasswordManager: PasswordManagerInstance = new PasswordManager({
    store: contextStore,
    secrets: secretStore,
    confirmSave: async ({ origin, username, isUpdate }: { isUpdate?: boolean; origin: string; username: string }) => {
      const result = await dialog.showMessageBox(getFocusedConfigurationWindow(configuration)?.window || undefined, {
        type: "question",
        buttons: [isUpdate ? "Update password" : "Save password", "Cancel"],
        defaultId: 0,
        cancelId: 1,
        title: "Boatyard password manager",
        message: `${isUpdate ? "Update" : "Save"} password for ${origin}?`,
        detail: `Username: ${username}\n\nBoatyard stores this password encrypted for the current OS user. This is a minimal local password manager, not a hardened replacement for a dedicated password manager.`
      });
      return result.response === 0;
    }
  });
  configuration = {
    configDirectory,
    store: contextStore,
    terminalService: contextTerminalService,
    pluginHost: contextPluginHost,
    updateManager: contextUpdateManager,
    passwordManager: contextPasswordManager
  };
  configurationContexts.set(configDirectory, configuration);
  contextPluginHost.discover();
  await contextPluginHost.applyStateMigrations();
  return configuration;
}

function restoreConfigurationWindows(configuration: ConfigurationContext) {
  const restoredWindows = configuration.store.getWorkspaceWindowStates() as Array<{ id: string; syncGroupId: string }>;
  if (restoredWindows.length) {
    for (const restoredWindow of restoredWindows) {
      createMainWindow({
        configuration,
        id: restoredWindow.id,
        syncGroupId: restoredWindow.syncGroupId
      });
    }
    return;
  }
  createMainWindow({ configuration });
}

function focusConfigurationWindow(configuration: ConfigurationContext) {
  const workspaceWindow = getFocusedConfigurationWindow(configuration);
  if (!workspaceWindow) {
    createMainWindow({ configuration });
    return;
  }
  if (workspaceWindow.window.isMinimized()) {
    workspaceWindow.window.restore();
  }
  workspaceWindow.window.show();
  workspaceWindow.window.focus();
}

async function routeLaunchRequest(descriptor: LaunchDescriptor) {
  const route = routeLaunchDescriptor(descriptor, configurationContexts.keys());
  if (route === "focus") {
    const configuration = configurationContexts.get(descriptor.configDirectory);
    if (configuration) {
      focusConfigurationWindow(configuration);
    }
    return;
  }
  const configuration = await createConfigurationContext(descriptor.configDirectory);
  restoreConfigurationWindows(configuration);
}

function normalizeWebAppBounds(bounds: unknown): Rectangle {
  const source = bounds && typeof bounds === "object" ? bounds as Partial<Record<keyof Rectangle, unknown>> : {};
  return {
    x: Math.max(0, Math.round(finiteNumber(source.x, 0))),
    y: Math.max(0, Math.round(finiteNumber(source.y, 0))),
    width: Math.max(1, Math.round(finiteNumber(source.width, 1))),
    height: Math.max(1, Math.round(finiteNumber(source.height, 1)))
  };
}

async function readGitValue(sourcePath: unknown, args: string[]) {
  const trimmedPath = typeof sourcePath === "string" ? sourcePath.trim() : "";

  if (!trimmedPath) {
    return "";
  }

  try {
    const { stdout } = await execFileAsync("git", ["-C", trimmedPath, ...args], {
      timeout: 3000,
      windowsHide: true
    });
    return stdout.trim();
  } catch {
    return "";
  }
}

function isKdeDesktop() {
  return process.platform === "linux" && /\bkde\b/i.test(String(process.env.XDG_CURRENT_DESKTOP || ""));
}

async function selectDirectoryWithKdeDialog(defaultPath: string, title: string): Promise<string | null | undefined> {
  const args = ["--getexistingdirectory"];
  if (defaultPath) {
    args.push(defaultPath);
  }
  args.push("--title", title);

  try {
    const { stdout } = await execFileAsync("kdialog", args, {
      timeout: 60_000,
      windowsHide: true
    });
    return stdout.trim() || null;
  } catch (error) {
    return getErrorCode(error) === "ENOENT" ? undefined : null;
  }
}

async function inspectSourcePath(sourcePath: string, host: PluginHostInstance = pluginHost) {
  const gitUrl = await readGitValue(sourcePath, ["config", "--get", "remote.origin.url"]);
  const plugins = await host.inspectSourcePath({
    sourcePath,
    gitUrl,
    repoUrl: deriveRepoUrl(gitUrl)
  });

  return {
    gitUrl,
    repoUrl: deriveRepoUrl(gitUrl),
    plugins
  };
}

function parseHttpUrl(url: unknown) {
  try {
    const parsedUrl = new URL(String(url || ""));
    return ["http:", "https:"].includes(parsedUrl.protocol) ? parsedUrl : null;
  } catch {
    return null;
  }
}

function openExternalUrl(url: unknown) {
  return shell.openExternal(String(url || ""));
}

function sendWebAppOpenUrlRequest(sourceWebAppKey: unknown, url: unknown, source = "window-open", options: WebAppOpenOptions = {}) {
  if (!mainWindow || mainWindow.webContents.isDestroyed()) {
    return false;
  }

  mainWindow.webContents.send("webapp:open-url-requested", {
    sourceWebAppKey: String(sourceWebAppKey || ""),
    url: String(url || ""),
    source,
    target: String(options.target || ""),
    sourceUrl: String(options.sourceUrl || ""),
    sourceBounds: options.sourceBounds || null
  });
  return true;
}

function sendWebAppOpenUrlRequestFromItem(key: string, webApp: WebAppItem | undefined, url: unknown, source: string, options: WebAppOpenOptions = {}) {
  if (!key || !webApp) {
    return false;
  }

  return sendWebAppOpenUrlRequest(key, url, source, {
    sourceBounds: webApp.bounds || null,
    sourceUrl: webApp.url || "",
    ...options
  });
}

function loadWebAppUrl(webApp: WebAppItem | undefined, url: unknown) {
  const parsedUrl = parseHttpUrl(url);
  if (!parsedUrl || !webApp || webApp.view.webContents.isDestroyed()) {
    return false;
  }

  webApp.url = parsedUrl.toString();
  webApp.view.webContents.loadURL(webApp.url).catch((error: Error) => {
    console.warn(`Could not load webapp ${webApp.url}: ${error.message}`);
  });
  return true;
}

function sendWebAppLoaded(key: unknown, url: string, status = "loaded") {
  if (!mainWindow || mainWindow.webContents.isDestroyed()) {
    return;
  }

  mainWindow.webContents.send("webapp:loaded", {
    key: String(key),
    url,
    status
  });
}

function handleWebAppWindowOpen(key: string, details: HandlerDetails) {
  const url = details?.url || "";
  const webApp = webAppViews.get(key);

  if (!sendWebAppOpenUrlRequestFromItem(key, webApp, url, details?.disposition || "window-open")) {
    openExternalUrl(url);
  }
  return { action: "deny" };
}

function ensureWebAppView(key: string): WebAppItem {
  const existing = webAppViews.get(key);
  if (existing) {
    return existing;
  }

  if (!mainWindow) {
    throw new Error("Main window is not available.");
  }

  const view = new WebContentsView({
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      partition: WEBAPP_SESSION_PARTITION,
      preload: path.join(__dirname, "webappPreload.js"),
      sandbox: true
    }
  });
  view.setBackgroundColor(DEFAULT_WEBAPP_BACKGROUND_COLOR);
  view.webContents.setWindowOpenHandler((details: HandlerDetails) => handleWebAppWindowOpen(key, details));
  view.webContents.on("context-menu", (_event: Event, params: ContextMenuParams) => {
    void createWebAppContextMenu(view.webContents, params, {
      getSourceKey: (webContents) => getWebAppForWebContents(webContents)?.key || "",
      openExternalUrl,
      sendOpenUrlRequest: sendWebAppOpenUrlRequest
    }).then((menu) => {
      if (!view.webContents.isDestroyed()) {
        menu.popup({
          window: mainWindow || undefined
        });
      }
    });
  });
  view.webContents.on("did-navigate", (_event: Event, url: string) => {
    persistWebAppUrl(key, url);
  });
  view.webContents.on("did-navigate-in-page", (_event: Event, url: string, isMainFrame: boolean) => {
    if (isMainFrame) {
      persistWebAppUrl(key, url);
    }
  });
  view.webContents.on("did-finish-load", () => {
    sendWebAppLoaded(key, view.webContents.getURL());
  });
  view.webContents.on("page-favicon-updated", (_event: Event, favicons: string[]) => {
    const url = view.webContents.getURL();
    store.updateWebAppState(key, {
      faviconPageUrl: url,
      faviconUrl: favicons[0] || "",
      url
    });
    if (mainWindow && !mainWindow.webContents.isDestroyed()) {
      mainWindow.webContents.send("webapp:favicon-changed", {
        key,
        favicons,
        url
      });
    }
  });
  view.webContents.on("did-fail-load", (_event: Event, errorCode: number, errorDescription: string, validatedUrl: string, isMainFrame: boolean) => {
    if (isMainFrame) {
      sendWebAppLoaded(key, validatedUrl || view.webContents.getURL(), `failed:${errorCode}:${errorDescription}`);
    }
  });
  view.webContents.on("dom-ready", () => {
    const item = webAppViews.get(key);
    view.webContents.send("webapp:autofill-enabled", item?.autofillEnabled === true);
  });

  mainWindow.contentView.addChildView(view);
  const item: WebAppItem = {
    view,
    url: null,
    configuredUrl: null,
    bounds: null,
    autofillEnabled: false,
    label: "",
    projectId: ""
  };
  webAppViews.set(key, item);
  return item;
}

function getWebAppForWebContents(webContents: ElectronWebContents): WebAppLookup | null {
  for (const [key, item] of webAppViews) {
    if (item.view.webContents.id === webContents.id) {
      return { key, item };
    }
  }

  return null;
}

function persistWebAppUrl(key: string, url: string) {
  try {
    store.updateWebAppState(key, { url });
    if (mainWindow && !mainWindow.webContents.isDestroyed()) {
      mainWindow.webContents.send("webapp:url-changed", {
        key: String(key),
        url
      });
    }
  } catch (error) {
    console.warn(`Could not persist webapp ${key}: ${(error as Error).message}`);
  }
}

function normalizeWebAppBackgroundColor(backgroundColor: unknown) {
  return backgroundColor === "#ffffff" ? "#ffffff" : DEFAULT_WEBAPP_BACKGROUND_COLOR;
}

function showWebApp({ key, url, bounds, viewportSize, autofillEnabled, backgroundColor, label, projectId, restoreUrl = true }: ShowWebAppPayload) {
  if (!key) {
    throw new Error("Webapp key is required.");
  }

  if (!url) {
    throw new Error("Webapp URL is required.");
  }

  const parsedConfiguredUrl = new URL(url);
  const configuredUrl = parsedConfiguredUrl.toString();

  if (!["http:", "https:"].includes(parsedConfiguredUrl.protocol)) {
    throw new Error("Only http and https webapps are supported.");
  }

  const restoredUrl = store.getWebAppUrl(String(key));
  const webApp = ensureWebAppView(String(key));
  const nextUrl = resolveWebAppShowNavigation({
    configuredUrl,
    previousConfiguredUrl: webApp.configuredUrl,
    restoredUrl,
    restoreUrl
  });
  const parsedUrl = nextUrl ? new URL(nextUrl) : null;
  if (parsedUrl && !["http:", "https:"].includes(parsedUrl.protocol)) {
    throw new Error("Only http and https webapps are supported.");
  }
  webApp.configuredUrl = configuredUrl;
  if (typeof autofillEnabled === "boolean") {
    webApp.autofillEnabled = autofillEnabled;
  }
  if (label !== undefined) {
    webApp.label = String(label || "");
  }
  if (projectId !== undefined) {
    webApp.projectId = String(projectId || "");
  }
  webApp.view.setBackgroundColor(normalizeWebAppBackgroundColor(backgroundColor));
  webApp.bounds = normalizeWebAppBounds(bounds);
  webApp.view.setBounds(webApp.bounds);
  applyWebAppViewport(webApp.view.webContents, viewportSize);
  webApp.view.setVisible(
    visibleWebAppKeys.has(String(key)) &&
    !isWebAppKeyFrozen(String(key))
  );
  activeWebAppKey = String(key);

  const currentUrl = webApp.view.webContents.getURL();
  if (parsedUrl && webApp.url !== parsedUrl.toString() && currentUrl !== parsedUrl.toString()) {
    loadWebAppUrl(webApp, parsedUrl.toString());
  } else if (!webApp.view.webContents.isLoadingMainFrame()) {
    sendWebAppLoaded(key, webApp.view.webContents.getURL());
  }
}

function setWebAppBounds(bounds: unknown) {
  if (!activeWebAppKey) {
    return;
  }

  const webApp = webAppViews.get(activeWebAppKey);
  webApp?.view.setBounds(normalizeWebAppBounds(bounds));
}

function getWebAppNavigationHistory(key: unknown) {
  const webApp = webAppViews.get(String(key || ""));
  if (!webApp || webApp.view.webContents.isDestroyed()) {
    return {
      activeIndex: -1,
      entries: []
    };
  }

  const history = webApp.view.webContents.navigationHistory;
  return {
    activeIndex: history.getActiveIndex(),
    entries: history.getAllEntries().map((entry, index) => ({
      index,
      title: entry.title || "",
      url: entry.url || ""
    }))
  };
}

async function navigateWebApp(key: unknown, action: string, url: string) {
  const webApp = webAppViews.get(String(key || ""));

  if (!webApp || webApp.view.webContents.isDestroyed()) {
    return false;
  }

  if (action === "open" || action === "home") {
    let parsedUrl;

    try {
      parsedUrl = new URL(url);
    } catch {
      return false;
    }

    if (!["http:", "https:"].includes(parsedUrl.protocol)) {
      return false;
    }

    return loadWebAppUrl(webApp, parsedUrl.toString());
  }

  const history = webApp.view.webContents.navigationHistory;
  if (action === "history-index") {
    const index = Number(url);
    if (Number.isInteger(index) && index >= 0 && index < history.length() && index !== history.getActiveIndex()) {
      history.goToIndex(index);
      return true;
    }
    return false;
  }

  if (action === "back") {
    if (history.canGoBack()) {
      history.goBack();
      return true;
    }
    return false;
  }

  if (action === "forward") {
    if (history.canGoForward()) {
      history.goForward();
      return true;
    }
    return false;
  }

  if (action === "refresh") {
    webApp.view.webContents.reload();
    return true;
  }

  if (action === "hard-refresh") {
    await webApp.view.webContents.session.clearCache();
    webApp.view.webContents.reloadIgnoringCache();
    return true;
  }

  return false;
}

function updateWebAppAutofill(key: unknown, enabled: unknown) {
  const webApp = webAppViews.get(String(key || ""));
  if (!webApp || webApp.view.webContents.isDestroyed()) {
    return false;
  }

  webApp.autofillEnabled = enabled === true;
  webApp.view.webContents.send("webapp:autofill-enabled", webApp.autofillEnabled);
  if (mainWindow && !mainWindow.webContents.isDestroyed()) {
    mainWindow.webContents.send("webapp:autofill-changed", {
      key: String(key),
      enabled: webApp.autofillEnabled
    });
  }
  return webApp.autofillEnabled;
}

function setVisibleWebApps(keys: unknown) {
  visibleWebAppKeys = new Set(Array.isArray(keys) ? keys.map(String) : []);

  for (const [key, item] of webAppViews) {
    item.view.setVisible(visibleWebAppKeys.has(key) && !isWebAppKeyFrozen(key));
  }

  activeWebAppKey = visibleWebAppKeys.size > 0 ? [...visibleWebAppKeys].at(-1) || null : null;
}

function hideWebApp() {
  activeWebAppKey = null;
  visibleWebAppKeys = new Set();
  webAppFreezes.clear();

  for (const item of webAppViews.values()) {
    item.view.setVisible(false);
  }
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, errorMessage: string) {
  let timeout: ReturnType<typeof setTimeout> | null = null;
  return Promise.race([
    promise,
    new Promise<never>((_, reject) => {
      timeout = setTimeout(() => reject(new Error(errorMessage)), timeoutMs);
    })
  ]).finally(() => {
    if (timeout) {
      clearTimeout(timeout);
    }
  });
}

async function captureWebAppForFreeze(key: string): Promise<WebAppCapture | null> {
  const item = webAppViews.get(key);
  if (!item || item.view.webContents.isDestroyed()) {
    return null;
  }

  try {
    const image = await withTimeout(
      item.view.webContents.capturePage(),
      WEBAPP_FREEZE_CAPTURE_TIMEOUT_MS,
      "capture timed out"
    );

    if (image.isEmpty()) {
      return null;
    }

    return {
      key,
      bounds: item.view.getBounds(),
      dataUrl: image.toDataURL()
    };
  } catch (error) {
    console.warn(`Could not capture webapp ${key}: ${(error as Error).message}`);
    return null;
  }
}

function getWebAppFreezeKeys(options: UnknownRecord = {}, rect: Rectangle | null = null) {
  const hasKeyFilter = Object.prototype.hasOwnProperty.call(options || {}, "keys");
  const requestedKeys = Array.isArray(options?.keys)
    ? options.keys.map(String).filter(Boolean)
    : [];

  if (hasKeyFilter) {
    return requestedKeys.filter((key) => visibleWebAppKeys.has(key));
  }

  const selectByRect = options?.selectByRect === true && rect;
  if (!selectByRect) {
    return [...visibleWebAppKeys];
  }

  return [...visibleWebAppKeys].filter((key) => {
    const bounds = webAppViews.get(key)?.bounds || null;
    return bounds ? webAppRectsIntersect(rect, bounds) : false;
  });
}

function webAppRectsIntersect(left: Rectangle, right: Rectangle) {
  return left.x < right.x + right.width &&
    left.x + left.width > right.x &&
    left.y < right.y + right.height &&
    left.y + left.height > right.y;
}

function isWebAppKeyFrozen(key: string) {
  const bounds = webAppViews.get(key)?.bounds || null;

  for (const freeze of webAppFreezes.values()) {
    if (freeze.all || freeze.keys.has(key)) {
      return true;
    }

    if (freeze.rect && bounds && webAppRectsIntersect(freeze.rect, bounds)) {
      return true;
    }
  }

  return false;
}

async function freezeWebApps(options: UnknownRecord = {}) {
  const hasKeyFilter = Object.prototype.hasOwnProperty.call(options || {}, "keys");
  const hasRect = Boolean(options?.rect && typeof options.rect === "object");
  const rect = hasRect ? normalizeWebAppBounds(options.rect) : null;
  const selectByRect = options?.selectByRect === true && rect !== null;
  const freezeKeys = getWebAppFreezeKeys(options, rect);
  const token = nextWebAppFreezeToken;
  nextWebAppFreezeToken += 1;
  webAppFreezes.set(token, {
    all: !hasKeyFilter && !selectByRect,
    keys: new Set(freezeKeys),
    rect
  });
  const captures = (await Promise.all(freezeKeys.map(captureWebAppForFreeze))).filter(Boolean);

  for (const key of freezeKeys) {
    webAppViews.get(key)?.view.setVisible(false);
  }

  return { token, captures };
}

function restoreWebApps(token: unknown = undefined) {
  if (token === undefined || token === null) {
    webAppFreezes.clear();
  } else if (Number.isFinite(Number(token))) {
    webAppFreezes.delete(Number(token));
  }

  for (const [key, item] of webAppViews) {
    item.view.setVisible(visibleWebAppKeys.has(key) && !isWebAppKeyFrozen(key));
  }
}

function destroyWebAppViews() {
  for (const item of webAppViews.values()) {
    try {
      mainWindow?.contentView.removeChildView(item.view);
    } catch (error) {
      console.warn(`Could not detach webapp view: ${(error as Error).message}`);
    }

    if (!item.view.webContents.isDestroyed()) {
      item.view.webContents.close();
    }
  }
  webAppViews.clear();
  activeWebAppKey = null;
  visibleWebAppKeys = new Set();
  webAppFreezes.clear();
}

void [
  showWebApp,
  setWebAppBounds,
  getWebAppNavigationHistory,
  navigateWebApp,
  updateWebAppAutofill,
  setVisibleWebApps,
  hideWebApp,
  freezeWebApps,
  restoreWebApps,
  destroyWebAppViews
];

function registerIpcHandlers() {
  ipcMain.on("mcp:response", (event: IpcMainEvent, payload: unknown) => {
    mcpRendererBroker.acceptResponse(event.sender.id, payload);
  });

  ipcMain.on("webapp:reserve-popup", (event: IpcMainEvent) => {
    event.returnValue = getWorkspaceWindowForWebAppContents(event.sender)?.runtime.reserveWebAppPopup(event.sender) || false;
  });

  ipcMain.on("webapp:modified-link-click", (event: IpcMainEvent, payload: unknown) => {
    const source = payload && typeof payload === "object" && !Array.isArray(payload)
      ? payload as UnknownRecord
      : {};
    const workspaceWindow = getWorkspaceWindowForWebAppContents(event.sender);
    const webApp = workspaceWindow?.runtime.getWebAppForWebContents(event.sender);
    if (!workspaceWindow || !webApp) {
      openExternalUrl(source.url);
      return;
    }

    workspaceWindow.runtime.handleModifiedLinkClick({
      webContents: event.sender,
      url: source.url,
      source: String(source.source || "modified-click")
    });
  });

  ipcMain.handle("state:get", (event: IpcMainInvokeEvent) => {
    const workspaceWindow = getWorkspaceWindowForWebContents(event.sender);
    const configuration = getConfigurationForEvent(event);
    return workspaceWindow ? configuration.store.getStateForWorkspaceWindow(workspaceWindow.id) : configuration.store.getState();
  });

  const remoteMode = (value: unknown): RemoteAccessMode => {
    if (value !== "remote" && value !== "share") throw new Error("Invalid remote access mode.");
    return value;
  };
  ipcMain.handle("webrtc:settings", (event: IpcMainInvokeEvent) => {
    getConfigurationForEvent(event);
    return webrtcSettingsStore.status();
  });
  ipcMain.handle("webrtc:settings:update", (event: IpcMainInvokeEvent, patch: unknown) => {
    getConfigurationForEvent(event);
    const status = webrtcSettingsStore.update(patch);
    for (const record of workspaceWindows.values()) {
      if (!record.window.isDestroyed()) record.window.webContents.send("webrtc:settings-changed", status);
    }
    return status;
  });
  ipcMain.handle("webrtc:test", (event: IpcMainInvokeEvent) => {
    getConfigurationForEvent(event);
    return webrtcSettingsStore.getIceServers();
  });
  ipcMain.handle("remote:status", (event: IpcMainInvokeEvent, mode: unknown = "remote") => {
    getConfigurationForEvent(event);
    return remoteAccessController.getStatus(remoteMode(mode));
  });
  ipcMain.handle("share:chat:read", (event: IpcMainInvokeEvent, id: unknown) => {
    getConfigurationForEvent(event);
    if (id !== undefined && id !== null && typeof id !== "string") throw new Error("Invalid conversation.");
    return shareChatStore.snapshot(id as string | null | undefined, true);
  });
  ipcMain.handle("share:chat:send", (event: IpcMainInvokeEvent, id: unknown, input: unknown) => {
    getConfigurationForEvent(event);
    if (typeof id !== "string") throw new Error("Invalid conversation.");
    return shareChatStore.send(id, "operator", "Operator", input);
  });
  ipcMain.handle("share:chat:delete", (event: IpcMainInvokeEvent, id: unknown, messageId: unknown) => {
    getConfigurationForEvent(event);
    if (typeof id !== "string" || typeof messageId !== "string") throw new Error("Invalid message.");
    shareChatStore.delete(id, messageId);
  });
  ipcMain.handle("share:chat:image", (event: IpcMainInvokeEvent, id: unknown, messageId: unknown) => {
    getConfigurationForEvent(event);
    if (typeof id !== "string" || typeof messageId !== "string") throw new Error("Invalid image.");
    const image = shareChatStore.image(id, messageId);
    return `data:${image.mime};base64,${image.bytes.toString("base64")}`;
  });
  ipcMain.on("share:navigation", (event: IpcMainEvent, navigation: { view?: string; projectId?: string | null }) => {
    const record = getWorkspaceWindowForWebContents(event.sender);
    if (record) shareNavigation.set(`${getMcpContextId(record.configuration)}:${record.id}`, {
      view: typeof navigation?.view === "string" ? navigation.view : "",
      projectId: typeof navigation?.projectId === "string" ? navigation.projectId : null,
      revision: ++shareNavigationRevision
    });
    event.returnValue = true;
  });
  ipcMain.handle("share:screen:update", (event: IpcMainInvokeEvent, patch: unknown) => {
    const configuration = getConfigurationForEvent(event);
    if (!patch || typeof patch !== "object" || Array.isArray(patch)) throw new Error("Invalid screen settings.");
    const value = patch as UnknownRecord;
    const projects = configuration.store.getState().projects;
    if (value.sharedProjectIds !== undefined && (!Array.isArray(value.sharedProjectIds)
      || value.sharedProjectIds.some(id => typeof id !== "string" || !projects.some(project => project.id === id)))) {
      throw new Error("Invalid shared projects.");
    }
    if (value.projectId !== undefined && (typeof value.projectId !== "string"
      || !projects.some(project => project.id === value.projectId) || typeof value.shared !== "boolean")) {
      throw new Error("Invalid shared project.");
    }
    return remoteAccessController.updateShareScreen(() => {
      const scoped: UnknownRecord = {};
      if (value.screenHidden !== undefined) scoped.screenHidden = value.screenHidden;
      if (Array.isArray(value.sharedProjectIds)) {
        const contextId = getMcpContextId(configuration);
        scoped.sharedProjectIds = [
          ...remoteAccessController.getStatus("share").sharedProjectIds.filter(id => !id.startsWith(`${contextId}:`)),
          ...value.sharedProjectIds.map(id => sharedProjectKey(contextId, String(id)))
        ];
      }
      if (typeof value.projectId === "string") {
        const key = sharedProjectKey(getMcpContextId(configuration), value.projectId);
        const ids = remoteAccessController.getStatus("share").sharedProjectIds.filter(id => id !== key);
        scoped.sharedProjectIds = value.shared ? [...ids, key] : ids;
      }
      return scoped;
    });
  });
  ipcMain.handle("share:projects", (event: IpcMainInvokeEvent) => {
    const configuration = getConfigurationForEvent(event), contextId = getMcpContextId(configuration);
    return configuration.store.getState().projects.map(project => ({ id: project.id, name: project.name, group: project.group, key: sharedProjectKey(contextId, String(project.id)) }));
  });
  ipcMain.handle("remote:readonly-link", (event: IpcMainInvokeEvent, label: unknown) => {
    getConfigurationForEvent(event);
    if (label !== undefined && (typeof label !== "string" || label.length > 80)) throw new Error("Invalid client name.");
    return remoteAccessController.createReadOnlyLink(label as string | undefined);
  });
  ipcMain.handle("share:access:update", (event: IpcMainInvokeEvent, patch: unknown) => {
    getConfigurationForEvent(event);
    if (!patch || typeof patch !== "object" || Array.isArray(patch)) throw new Error("Invalid Share access settings.");
    const input = patch as UnknownRecord;
    const allowed = ["groupEnabled", "groupApprovalRequired", "allowJoinRequests"];
    if (Object.entries(input).some(([key, value]) => !allowed.includes(key) || typeof value !== "boolean")) throw new Error("Invalid Share access settings.");
    return remoteAccessController.configureShareAccess(input);
  });
  ipcMain.handle("share:request:decide", (event: IpcMainInvokeEvent, id: unknown, accepted: unknown) => {
    getConfigurationForEvent(event);
    if (typeof id !== "string" || id.length > 100 || typeof accepted !== "boolean") throw new Error("Invalid join request.");
    return remoteAccessController.decideShareJoinRequest(id, accepted);
  });
  ipcMain.handle("remote:client:revoke", (event: IpcMainInvokeEvent, id: unknown) => {
    getConfigurationForEvent(event);
    if (typeof id !== "string" || id.length > 100) throw new Error("Invalid client.");
    return remoteAccessController.revokeClient(id);
  });
  ipcMain.handle("remote:client:disconnect", (event: IpcMainInvokeEvent, mode: unknown, id: unknown) => {
    getConfigurationForEvent(event);
    if (typeof id !== "string" || !id || id.length > 100) throw new Error("Invalid client.");
    return remoteAccessController.disconnectClient(remoteMode(mode), id);
  });
  ipcMain.handle("remote:voice:allow", (event: IpcMainInvokeEvent, mode: unknown, id: unknown, allowed: unknown) => {
    getConfigurationForEvent(event);
    if ((id !== null && (typeof id !== "string" || id.length > 100)) || typeof allowed !== "boolean") throw new Error("Invalid voice control.");
    return remoteAccessController.voiceControl(remoteMode(mode), id as string | null, allowed);
  });
  ipcMain.handle("remote:voice:conference", (event: IpcMainInvokeEvent, mode: unknown, action: unknown) => {
    getConfigurationForEvent(event);
    if (!action || typeof action !== "object" || Array.isArray(action)) throw new Error("Invalid conference control.");
    const input = action as UnknownRecord;
    if (Object.keys(input).length !== 1) throw new Error("Invalid conference control.");
    if (typeof input.audioMode === "string" && ["speaker-only", "open-discussion", "qa"].includes(input.audioMode)) {
      return remoteAccessController.conferenceControl(remoteMode(mode), { audioMode: input.audioMode as RemoteAudioMode });
    }
    if (input.floor === null || typeof input.floor === "string" && input.floor.length <= 100) {
      return remoteAccessController.conferenceControl(remoteMode(mode), { floor: input.floor as string | null });
    }
    throw new Error("Invalid conference control.");
  });
  ipcMain.handle("remote:voice:host-device", (event: IpcMainInvokeEvent, mode: unknown, deviceId: unknown) => {
    getConfigurationForEvent(event);
    if (typeof deviceId !== "string" || deviceId.length > 512) throw new Error("Invalid microphone device.");
    return remoteAccessController.selectHostMicrophone(remoteMode(mode), deviceId);
  });
  ipcMain.handle("remote:voice:host-devices", (event: IpcMainInvokeEvent, mode: unknown) => {
    getConfigurationForEvent(event);
    return remoteAccessController.prepareHostMicrophones(remoteMode(mode));
  });
  ipcMain.handle("remote:voice:host", (event: IpcMainInvokeEvent, mode: unknown, muted: unknown) => {
    getConfigurationForEvent(event);
    if (typeof muted !== "boolean") throw new Error("Invalid microphone state.");
    return remoteAccessController.hostMicrophone(remoteMode(mode), muted);
  });
  ipcMain.handle("remote:settings:update", (event: IpcMainInvokeEvent, patch: unknown, mode: unknown = "remote") => {
    getConfigurationForEvent(event);
    if (!patch || typeof patch !== "object" || Array.isArray(patch)) throw new Error("Invalid remote settings.");
    return remoteAccessController.configure(remoteMode(mode), patch as UnknownRecord);
  });

  ipcMain.handle("mcp:status", (event: IpcMainInvokeEvent) => {
    getConfigurationForEvent(event);
    return mcpServerService.getStatus();
  });

  ipcMain.handle("mcp:settings:update", async (event: IpcMainInvokeEvent, patch: unknown) => {
    getConfigurationForEvent(event);
    const source = patch && typeof patch === "object" && !Array.isArray(patch)
      ? patch as UnknownRecord
      : {};
    mcpSettingsStore.update(source);
    return mcpServerService.configure();
  });

  ipcMain.handle("mcp:token:rotate", async (event: IpcMainInvokeEvent) => {
    getConfigurationForEvent(event);
    mcpSettingsStore.rotateToken();
    return mcpServerService.configure();
  });

  ipcMain.handle("mcp:skill:list", (event: IpcMainInvokeEvent) => {
    getConfigurationForEvent(event);
    return mcpSkillInstaller.list();
  });

  ipcMain.handle("mcp:skill:install", (event: IpcMainInvokeEvent, targetId: unknown) => {
    getConfigurationForEvent(event);
    return mcpSkillInstaller.install(targetId);
  });

  ipcMain.handle(
    "mcp:skill:uninstall",
    (event: IpcMainInvokeEvent, targetId: unknown, force: unknown) => {
      getConfigurationForEvent(event);
      return mcpSkillInstaller.uninstall(targetId, { force: force === true });
    }
  );

  ipcMain.handle("mcp:connection:list", (event: IpcMainInvokeEvent) => {
    getConfigurationForEvent(event);
    return mcpAgentConnectionInstaller.list();
  });

  ipcMain.handle("mcp:connection:install", (event: IpcMainInvokeEvent, targetId: unknown) => {
    getConfigurationForEvent(event);
    return mcpAgentConnectionInstaller.install(targetId);
  });

  ipcMain.handle(
    "mcp:connection:uninstall",
    (event: IpcMainInvokeEvent, targetId: unknown, force: unknown) => {
      getConfigurationForEvent(event);
      return mcpAgentConnectionInstaller.uninstall(targetId, { force: force === true });
    }
  );

  ipcMain.handle("theme:set", (event: IpcMainInvokeEvent, theme: unknown) => {
    if (!getWorkspaceWindowForWebContents(event.sender)) {
      throw new Error("Application theme changes may only originate from a workspace window.");
    }
    return appThemeManager.setTheme(theme);
  });

  ipcMain.handle("settings:update", (event: IpcMainInvokeEvent, patch: UnknownRecord) => {
    const configuration = getConfigurationForEvent(event);
    if (
      patch?.passwordManagerEnabled === true &&
      patch?.passwordManagerDisclaimerAccepted === true &&
      !configuration.passwordManager.getStatus().encryptionAvailable
    ) {
      throw new Error(
        "Electron safeStorage is unavailable. On Linux, safeStorage depends on a secret storage backend available in the desktop session, typically gnome-libsecret or kwallet/kwallet5/kwallet6. Try launching Boatyard from your desktop session instead of a detached terminal, tmux, or headless environment."
      );
    }

    return configuration.store.updateSettings(patch, getWorkspaceWindowIdForEvent(event));
  });

  ipcMain.handle("navigation:update", (event: IpcMainInvokeEvent, navigation: unknown, options?: { notifySource?: boolean }) => {
    const workspaceWindow = getWorkspaceWindowForWebContents(event.sender);
    const configuration = getConfigurationForEvent(event);
    return hugescreenQueue(configuration).run(async () => {
      if (!workspaceWindow) return configuration.store.updateNavigation(navigation);
      const windows = [...workspaceWindows.values()].filter(entry => entry.configuration === configuration);
      for (const entry of windows) {
        saveProjectHugescreen(entry);
        if (!configuration.store.getProjectHugescreen(entry.hugescreenProjectId)) {
          configuration.store.updateProjectHugescreen(entry.hugescreenProjectId, entry.hugescreen.captureState());
        }
      }
      const updated = configuration.store.updateWorkspaceNavigation(workspaceWindow.id, navigation);
      for (const [windowId, nextNavigation] of Object.entries(updated)) {
        const entry = windows.find(candidate => candidate.id === windowId);
        const nextId = hugescreenProjectId(nextNavigation);
        if (entry && nextId !== entry.hugescreenProjectId) {
          entry.hugescreenProjectId = nextId;
          const saved = configuration.store.getProjectHugescreen(nextId);
          const target = saved || entry.hugescreenDefault;
          if (saved || JSON.stringify(target) !== JSON.stringify(entry.hugescreen.captureState())) {
            await restoreProjectHugescreen(entry, target);
          }
        }
        // Optimistic renderer navigation already updates the originating window.
        // Echoing queued selections can remount panes or restore an older project.
        if (windowId !== workspaceWindow.id || options?.notifySource !== false) {
          sendWorkspaceNavigation(configuration, windowId, nextNavigation);
        }
      }
      return updated[workspaceWindow.id] || configuration.store.getStateForWorkspaceWindow(workspaceWindow.id).navigation;
    });
  });

  ipcMain.handle("onboarding:update", (event: IpcMainInvokeEvent, onboarding: unknown) => {
    return getConfigurationForEvent(event).store.updateOnboarding(onboarding);
  });

  ipcMain.handle("hugescreen:toggle", (event: IpcMainInvokeEvent) => {
    const workspace = getWorkspaceWindowForWebContents(event.sender);
    return workspace && !workspace.restoringGeometry ? workspace.hugescreen.toggle() : workspace?.hugescreen.active || false;
  });
  ipcMain.handle("hugescreen:settings", async (event: IpcMainInvokeEvent) => {
    const workspace = getWorkspaceWindowForWebContents(event.sender);
    if (!workspace) throw new Error("Workspace window is not available.");
    return hugescreenQueue(workspace.configuration).run(async () => {
      await Promise.all([workspace.refreshFrameInsets(), workspace.hugescreen.refreshEdgeSupport()]);
      return { ...workspace.hugescreen.getSettings(), projectId: workspace.hugescreenProjectId };
    });
  });
  ipcMain.handle("hugescreen:resize", async (event: IpcMainInvokeEvent, width: number, height: number, mode?: unknown, zones?: unknown, expectedProjectId?: string, scope: unknown = "current") => {
    const workspace = getWorkspaceWindowForWebContents(event.sender);
    if (!workspace) throw new Error("Workspace window is not available.");
    const projectId = expectedProjectId || workspace.hugescreenProjectId;
    return hugescreenQueue(workspace.configuration).run(async () => {
      if (workspace.hugescreenProjectId !== projectId) throw new Error("The active project changed. Reopen Hugescreen settings.");
      if (scope !== "current" && scope !== "all") throw new Error("Unknown Hugescreen apply scope.");
      if (workspace.restoringGeometry) throw new Error("Window resizing is already in progress.");
      const parsedZones = zones === undefined ? undefined : parseHugescreenZones(zones);
      if (mode !== undefined && mode !== "continuous" && mode !== "edge") throw new Error("Unknown pan mode.");
      if (mode === "edge") {
        await workspace.hugescreen.refreshEdgeSupport();
        const reason = workspace.hugescreen.getSettings().edgeUnavailableReason;
        if (reason) throw new Error(reason);
        if (workspace.restoringGeometry) throw new Error("Window resizing is already in progress.");
      }
      workspace.restoringGeometry = true;
      workspace.hugescreen.suspend();
      let applied = false;
      try {
        await workspace.hugescreen.resizeWindow(width, height);
        if (mode !== undefined) workspace.hugescreen.setMode(mode);
        if (parsedZones) {
          hugescreenPreferences.setZones(parsedZones);
          for (const entry of workspaceWindows.values()) {
            entry.hugescreen.setZones(parsedZones);
          }
        }
        applied = true;
      } finally {
        workspace.restoringGeometry = false;
        if (!workspace.window.isDestroyed()) {
          if (applied) workspace.hugescreen.onGeometryChanged();
          else workspace.hugescreen.resetPointer();
          workspace.hugescreen.resume();
          workspace.hugescreenDirty = applied;
          saveWindowState(workspace);
        }
      }
      if (scope === "all") {
        const state = workspace.hugescreen.captureState();
        workspace.configuration.store.applyHugescreenToAllProjects(state);
        const windows = getWorkspaceWindowsForConfiguration(workspace.configuration).filter(entry => entry !== workspace);
        // Pending geometry saves must not write the old settings back over the bulk update.
        for (const entry of windows) entry.hugescreenDirty = false;
        const results = await Promise.allSettled(windows.map(entry => restoreProjectHugescreen(entry, state)));
        if (results.some(result => result.status === "rejected")) {
          throw new Error("Settings were saved for all projects, but an open window could not be resized. Apply again to retry.");
        }
      }
      return workspace.hugescreen.getSettings();
    });
  });

  ipcMain.handle("hugescreen:get", (event: IpcMainInvokeEvent) => (
    getWorkspaceWindowForWebContents(event.sender)?.hugescreen.active || false
  ));

  ipcMain.handle("workspace:create-window", async (event: IpcMainInvokeEvent) => {
    const sourceWorkspaceWindow = getWorkspaceWindowForWebContents(event.sender);
    if (!sourceWorkspaceWindow) {
      throw new Error("Source workspace window is not available.");
    }
    const result = await dialog.showMessageBox(sourceWorkspaceWindow.window, {
      type: "question",
      title: "Split screen",
      message: "Should the new window synchronize project switching with this window?",
      buttons: ["Synchronize workspace", "Independent workspace", "Cancel"],
      defaultId: 0,
      cancelId: 2
    });
    if (result.response === 2) {
      return false;
    }
    createMainWindow({
      configuration: sourceWorkspaceWindow.configuration,
      sourceWindowId: sourceWorkspaceWindow.id,
      syncGroupId: result.response === 0 ? sourceWorkspaceWindow.syncGroupId : crypto.randomUUID()
    });
    return true;
  });

  ipcMain.handle("files:select", (event: IpcMainInvokeEvent, currentPath: unknown) =>
    selectEditorFiles(dialog, getWorkspaceWindowForWebContents(event.sender)?.window || mainWindow, currentPath)
  );

  ipcMain.handle("settings:select-projects-base-path", async (
    event: IpcMainInvokeEvent,
    currentPath: unknown,
    title: unknown = undefined
  ) => {
    const dialogTitle = typeof title === "string" && title.trim() ? title.trim() : "Select projects base path";
    const defaultPath = typeof currentPath === "string" ? currentPath.trim() : "";

    if (isKdeDesktop()) {
      const selectedPath = await selectDirectoryWithKdeDialog(defaultPath, dialogTitle);
      if (selectedPath !== undefined) {
        return selectedPath;
      }
    }

    const dialogOptions: UnknownRecord = {
      title: dialogTitle,
      properties: ["openDirectory", "createDirectory"]
    };

    if (defaultPath) {
      dialogOptions.defaultPath = defaultPath;
    }

    const result = await dialog.showOpenDialog(getWorkspaceWindowForWebContents(event.sender)?.window || mainWindow, dialogOptions);
    return result.canceled ? null : result.filePaths[0];
  });

  ipcMain.handle("updates:info", (event: IpcMainInvokeEvent) => {
    return getConfigurationForEvent(event).updateManager.getUpdateInfo();
  });

  ipcMain.handle("updates:check", (event: IpcMainInvokeEvent) => {
    return getConfigurationForEvent(event).updateManager.checkForUpdates();
  });

  ipcMain.handle("updates:prepare", (event: IpcMainInvokeEvent) => {
    return getConfigurationForEvent(event).updateManager.prepareUpdate();
  });

  ipcMain.handle("updates:restart", (event: IpcMainInvokeEvent, update: unknown) => {
    return getConfigurationForEvent(event).updateManager.restartToUpdate(update);
  });

  ipcMain.handle("changelog:pending", (event: IpcMainInvokeEvent) => {
    return getConfigurationForEvent(event).updateManager.getPendingChangelog();
  });

  ipcMain.handle("changelog:history", (event: IpcMainInvokeEvent) => {
    return {
      currentVersion: normalizeVersionTag(app.getVersion()),
      releases: getConfigurationForEvent(event).updateManager.readChangelogReleases()
    };
  });

  ipcMain.handle("changelog:dismiss", (event: IpcMainInvokeEvent) => {
    return getConfigurationForEvent(event).store.dismissChangelog(app.getVersion());
  });

  const analyzeGitHubImport = createGitHubImportAnalyzer();
  const importJobs = new Map<number, { requestId: string; cancel: () => void }>();
  ipcMain.handle("projects:analyze-github-import", (event: IpcMainInvokeEvent, url: unknown) => {
    return analyzeGitHubImport(url, getConfigurationForEvent(event).store.getState());
  });
  ipcMain.handle("projects:clone-github-import", async (event: IpcMainInvokeEvent, input: unknown) => {
    const values = input as { repository?: unknown; destination?: unknown; requestId?: unknown } | null;
    if (!values || typeof values.requestId !== "string" || !/^[a-zA-Z0-9-]{1,80}$/.test(values.requestId)) {
      throw new Error("Invalid import request.");
    }
    if (importJobs.has(event.sender.id)) throw new Error("A clone is already running in this window.");
    const repository = parseImportRepository(values.repository);
    const destination = prepareImportDestination(values.destination, getConfigurationForEvent(event).store.getState());
    const requestId = values.requestId;
    const job = startGitHubClone(repository, destination, message => {
      if (!event.sender.isDestroyed()) event.sender.send("projects:github-import-progress", { requestId, message });
    });
    importJobs.set(event.sender.id, { requestId, cancel: job.cancel });
    event.sender.once("destroyed", job.cancel);
    try { return await job.promise; }
    finally {
      importJobs.delete(event.sender.id);
      event.sender.removeListener("destroyed", job.cancel);
    }
  });
  ipcMain.handle("projects:cancel-github-import", (event: IpcMainInvokeEvent, requestId: unknown) => {
    const job = importJobs.get(event.sender.id);
    if (job && job.requestId === requestId) job.cancel();
  });

  ipcMain.handle("projects:inspect-source-path", (event: IpcMainInvokeEvent, sourcePath: string) => {
    return inspectSourcePath(sourcePath, getConfigurationForEvent(event).pluginHost);
  });

  ipcMain.handle("plugins:list", (event: IpcMainInvokeEvent) => {
    return getConfigurationForEvent(event).pluginHost.listRendererPlugins();
  });

  ipcMain.handle("plugins:invoke", (event: IpcMainInvokeEvent, pluginId: string, actionName: string, payload: unknown) => {
    return getConfigurationForEvent(event).pluginHost.invoke(pluginId, actionName, payload);
  });

  ipcMain.handle("projects:add", (event: IpcMainInvokeEvent, projectConfig: unknown) => {
    return getConfigurationForEvent(event).store.addProject(projectConfig, getWorkspaceWindowIdForEvent(event));
  });

  ipcMain.handle("layouts:list", (event: IpcMainInvokeEvent, projectId: unknown = null) => {
    return getConfigurationForEvent(event).store.listLayouts(projectId);
  });

  ipcMain.handle("layouts:preview-metrics", (event: IpcMainInvokeEvent) => {
    const source = getWorkspaceWindowForWebContents(event.sender);
    if (!source) {
      throw new Error("Source workspace window is not available.");
    }
    const contentBounds = source.window.getContentBounds();
    const getAspectRatio = (bounds: Rectangle) => bounds.width / Math.max(1, bounds.height);
    return {
      windowAspectRatio: getAspectRatio(contentBounds),
      screenAspectRatio: getAspectRatio(screen.getDisplayMatching(source.window.getBounds()).workArea)
    };
  });

  ipcMain.handle("layouts:save", (event: IpcMainInvokeEvent, layout: unknown, expectedProjectId?: string) => {
    const source = getWorkspaceWindowForWebContents(event.sender);
    const configuration = getConfigurationForEvent(event);
    const projectId = expectedProjectId || source?.hugescreenProjectId;
    return hugescreenQueue(configuration).run(() => {
      if (source && source.hugescreenProjectId !== projectId) throw new Error("The active project changed. Reopen the layout library.");
      return configuration.store.saveLayout({ ...(layout as UnknownRecord), hugescreen: source?.hugescreen.captureState() });
    });
  });

  ipcMain.handle("layouts:remove", (event: IpcMainInvokeEvent, layoutId: string) => {
    return getConfigurationForEvent(event).store.removeLayout(layoutId);
  });

  ipcMain.handle("layouts:apply", (event: IpcMainInvokeEvent, payload: unknown) => {
    const source = getWorkspaceWindowForWebContents(event.sender);
    const value = payload && typeof payload === "object" && !Array.isArray(payload)
      ? payload as UnknownRecord
      : {};
    const projectId = String(value.projectId || "").trim();
    const paneLayout = value.paneLayout;
    if (!source || !projectId || !paneLayout || typeof paneLayout !== "object" || Array.isArray(paneLayout)) {
      throw new Error("A source window, project, and valid pane layout are required.");
    }
    return hugescreenQueue(source.configuration).run(async () => {
      if (projectId !== source.hugescreenProjectId) throw new Error("The active project changed. Reopen the layout library.");
      const hugescreen = normalizeHugescreenState(value.hugescreen);
      saveProjectHugescreen(source);
      const previousHugescreen = source.hugescreen.captureState();
      const previousWorking = source.configuration.store.getProjectHugescreen(projectId);
      const currentState = source.configuration.store.getStateForWorkspaceWindow(source.id) as UnknownRecord;
      const currentPaneLayouts = currentState.paneLayouts && typeof currentState.paneLayouts === "object"
        ? currentState.paneLayouts as UnknownRecord
        : {};
      const snapshotPaneLayout = currentPaneLayouts[projectId] || null;
      const undoToken = crypto.randomUUID();
      for (const [token, previous] of workspaceLayoutUndoSnapshots) {
        if (previous.configuration === source.configuration && previous.sourceWindowId === source.id) {
          workspaceLayoutUndoSnapshots.delete(token);
        }
      }
      workspaceLayoutUndoSnapshots.set(undoToken, {
        configuration: source.configuration,
        ...(hugescreen ? { hugescreen: previousHugescreen, workingHugescreen: previousWorking } : {}),
        paneLayout: structuredClone(snapshotPaneLayout),
        projectId,
        sourceWindowId: source.id,
      });

      try {
        if (hugescreen) await restoreProjectHugescreen(source, hugescreen);
        const applied = source.configuration.store.updateWorkspacePaneLayout(source.id, projectId, paneLayout);
        if (!applied) {
          throw new Error("The pane layout is invalid.");
        }
      } catch (error) {
        workspaceLayoutUndoSnapshots.delete(undoToken);
        source.configuration.store.updateWorkspacePaneLayout(source.id, projectId, snapshotPaneLayout);
        if (hugescreen) await restoreProjectHugescreen(source, previousHugescreen);
        throw error;
      }

      if (hugescreen) source.configuration.store.updateProjectHugescreen(projectId, hugescreen);
      return {
        state: source.configuration.store.getStateForWorkspaceWindow(source.id),
        undoToken
      };
    });
  });

  ipcMain.handle("layouts:undo", (event: IpcMainInvokeEvent, undoToken: string) => {
    const source = getWorkspaceWindowForWebContents(event.sender);
    const snapshot = workspaceLayoutUndoSnapshots.get(String(undoToken || ""));
    if (!source || !snapshot || snapshot.configuration !== source.configuration || snapshot.sourceWindowId !== source.id) {
      return null;
    }
    return hugescreenQueue(source.configuration).run(async () => {
      if (workspaceLayoutUndoSnapshots.get(undoToken) !== snapshot || snapshot.projectId !== source.hugescreenProjectId) return null;
      await restoreProjectHugescreen(source, snapshot.hugescreen);
      if (snapshot.hugescreen) source.configuration.store.updateProjectHugescreen(snapshot.projectId, snapshot.workingHugescreen);
      source.configuration.store.updateWorkspacePaneLayout(
        source.id,
        snapshot.projectId,
        snapshot.paneLayout
      );
      workspaceLayoutUndoSnapshots.delete(undoToken);
      return source.configuration.store.getStateForWorkspaceWindow(source.id);
    });
  });

  ipcMain.handle("projects:update", (event: IpcMainInvokeEvent, id: string, patch: unknown) => {
    return getConfigurationForEvent(event).store.updateProject(id, patch, getWorkspaceWindowIdForEvent(event));
  });

  ipcMain.handle("global-urls:update", (event: IpcMainInvokeEvent, urls: unknown) => {
    return getConfigurationForEvent(event).store.updateGlobalUrls(urls, getWorkspaceWindowIdForEvent(event));
  });

  ipcMain.handle("webapp-home-tab:update", (event: IpcMainInvokeEvent, projectId: string, tab: unknown) => {
    return getConfigurationForEvent(event).store.updateWebAppHomeTab(projectId, tab, getWorkspaceWindowIdForEvent(event));
  });

  ipcMain.handle("webapp-home-tabs:update", (event: IpcMainInvokeEvent, projectId: string, tabs: unknown) => {
    return getConfigurationForEvent(event).store.updateWebAppHomeTabs(projectId, tabs, getWorkspaceWindowIdForEvent(event));
  });

  ipcMain.handle("projects:reorder", (event: IpcMainInvokeEvent, projectIds: unknown) => {
    return getConfigurationForEvent(event).store.reorderProjects(projectIds, getWorkspaceWindowIdForEvent(event));
  });

  ipcMain.handle("projects:remove", (event: IpcMainInvokeEvent, id: string) => {
    return getConfigurationForEvent(event).store.removeProject(id, getWorkspaceWindowIdForEvent(event));
  });

  ipcMain.handle("plugins:enabled:update", (event: IpcMainInvokeEvent, pluginId: string, enabled: boolean) => {
    return getConfigurationForEvent(event).store.updatePluginEnabled(pluginId, enabled, getWorkspaceWindowIdForEvent(event));
  });

  ipcMain.handle("global-plugin-config:update", (event: IpcMainInvokeEvent, pluginId: string, patch: unknown) => {
    return getConfigurationForEvent(event).store.updateGlobalPluginConfig(pluginId, patch, getWorkspaceWindowIdForEvent(event));
  });

  ipcMain.handle("project-plugin-config:update", (event: IpcMainInvokeEvent, projectId: string, pluginId: string, patch: unknown) => {
    return getConfigurationForEvent(event).store.updateProjectPluginConfig(
      projectId,
      pluginId,
      patch,
      getWorkspaceWindowIdForEvent(event)
    );
  });

  ipcMain.handle("pane-layout:update", (event: IpcMainInvokeEvent, projectId: string | null | undefined, layout: unknown) => {
    const workspaceWindow = getWorkspaceWindowForWebContents(event.sender);
    const configuration = getConfigurationForEvent(event);
    return workspaceWindow
      ? configuration.store.updateWorkspacePaneLayout(workspaceWindow.id, projectId, layout)
      : configuration.store.updatePaneLayout(projectId, layout);
  });

  ipcMain.handle("widget-layout:update", (event: IpcMainInvokeEvent, projectId: string | null | undefined, layout: unknown) => {
    const workspaceWindow = getWorkspaceWindowForWebContents(event.sender);
    const configuration = getConfigurationForEvent(event);
    return workspaceWindow
      ? configuration.store.updateWorkspaceWidgetLayout(workspaceWindow.id, projectId, layout)
      : configuration.store.updateWidgetLayout(projectId, layout);
  });

  ipcMain.handle("topbar-widgets:update", (event: IpcMainInvokeEvent, topbarWidgets: unknown) => {
    return getConfigurationForEvent(event).store.updateTopbarWidgets(topbarWidgets);
  });

  ipcMain.handle("terminal:tabs", (event: IpcMainInvokeEvent, projectId: string) => {
    return getConfigurationForEvent(event).terminalService.listTabs(projectId);
  });

  ipcMain.handle("terminal:create-tab", (event: IpcMainInvokeEvent, projectId: string, name: string) => {
    return getConfigurationForEvent(event).terminalService.createTab(projectId, name);
  });

  ipcMain.handle("terminal:worktrees", (event: IpcMainInvokeEvent, projectId: string) => {
    return getConfigurationForEvent(event).terminalService.listWorktrees(projectId);
  });

  ipcMain.handle("terminal:create-worktree-tab", (
    event: IpcMainInvokeEvent,
    projectId: string,
    worktreePath: unknown
  ) => {
    return getConfigurationForEvent(event).terminalService.createWorktreeTab(projectId, worktreePath);
  });

  ipcMain.handle("terminal:rename-tab", (event: IpcMainInvokeEvent, projectId: string, windowId: string, name: string) => {
    return getConfigurationForEvent(event).terminalService.renameTab(projectId, windowId, name);
  });

  ipcMain.handle("terminal:close-tab", (event: IpcMainInvokeEvent, projectId: string, windowId: string) => {
    return getConfigurationForEvent(event).terminalService.closeTab(projectId, windowId);
  });

  ipcMain.handle("terminal:attach", (event: IpcMainInvokeEvent, projectId: string, windowId: string, size: unknown) => {
    return getConfigurationForEvent(event).terminalService.attach(projectId, windowId, size);
  });

  ipcMain.handle("terminal:selection:update", (event: IpcMainInvokeEvent, projectId: string, surfaceKey: string, windowId: string) => {
    const workspaceWindow = getWorkspaceWindowForWebContents(event.sender);
    const configuration = getConfigurationForEvent(event);
    return workspaceWindow
      ? configuration.store.updateWorkspaceTerminalSelection(workspaceWindow.id, projectId, surfaceKey, windowId)
      : configuration.store.updateTerminalSelection(projectId, surfaceKey, windowId);
  });

  ipcMain.handle("terminal:tab-order:update", (event: IpcMainInvokeEvent, projectId: string, windowIds: unknown) => {
    const workspaceWindow = getWorkspaceWindowForWebContents(event.sender);
    const configuration = getConfigurationForEvent(event);
    return workspaceWindow
      ? configuration.store.updateWorkspaceTerminalTabOrder(workspaceWindow.id, projectId, windowIds)
      : configuration.store.updateTerminalTabOrder(projectId, windowIds);
  });

  ipcMain.handle("terminal:write", (event: IpcMainInvokeEvent, terminalId: string, data: string) => {
    getConfigurationForEvent(event).terminalService.write(terminalId, data);
  });

  ipcMain.handle("terminal:resize", (event: IpcMainInvokeEvent, terminalId: string, size: unknown) => {
    getConfigurationForEvent(event).terminalService.resize(terminalId, size);
  });

  ipcMain.handle("terminal:detach", (event: IpcMainInvokeEvent, terminalId: string) => {
    return getConfigurationForEvent(event).terminalService.detach(terminalId);
  });

  ipcMain.handle("terminal:write-selection", (_event: IpcMainInvokeEvent, text: unknown) => {
    clipboard.writeText(String(text || ""), "selection");
  });

  ipcMain.handle("terminal:read-selection", () => {
    return clipboard.readText("selection");
  });

  ipcMain.handle("password-manager:status", (event: IpcMainInvokeEvent) => {
    return getConfigurationForEvent(event).passwordManager.getStatus();
  });

  ipcMain.handle("password-manager:get-credential", (event: IpcMainInvokeEvent, url: string) => {
    const workspaceWindow = getWorkspaceWindowForWebAppContents(event.sender);
    const webApp = workspaceWindow?.runtime.getWebAppForWebContents(event.sender);
    if (webApp?.item.autofillEnabled === false) {
      return null;
    }

    return workspaceWindow?.configuration.passwordManager.getCredential(url) || null;
  });

  ipcMain.handle("password-manager:save-credential", (event: IpcMainInvokeEvent, credential: unknown) => {
    const workspaceWindow = getWorkspaceWindowForWebAppContents(event.sender);
    if (!workspaceWindow) {
      throw new Error("Password credentials may only be saved from a webapp pane.");
    }
    return workspaceWindow.configuration.passwordManager.saveCredential(credential);
  });

  ipcMain.handle("webapp:show", (event: IpcMainInvokeEvent, webApp: ShowWebAppPayload) => {
    const workspaceWindow = getWorkspaceWindowForWebContents(event.sender);
    if (!workspaceWindow) {
      throw new Error("Workspace window is not available.");
    }
    workspaceWindow.runtime.showWebApp(webApp);
  });

  ipcMain.handle("webapp:open-modal", (event: IpcMainInvokeEvent, options: OpenWebAppModalPayload) => {
    return getWorkspaceWindowForWebContents(event.sender)?.runtime.openWebAppModal(options) || false;
  });

  ipcMain.handle("webapp:set-bounds", (event: IpcMainInvokeEvent, bounds: unknown) => {
    getWorkspaceWindowForWebContents(event.sender)?.runtime.setWebAppBounds(bounds);
  });

  ipcMain.handle("webapp:navigate", (event: IpcMainInvokeEvent, key: unknown, action: string, url: string) => {
    return getWorkspaceWindowForWebContents(event.sender)?.runtime.navigateWebApp(key, action, url) || false;
  });

  ipcMain.handle("webapp:dispatch-event", (
    event: IpcMainInvokeEvent,
    key: unknown,
    eventName: unknown,
    detail: unknown
  ) => {
    return getWorkspaceWindowForWebContents(event.sender)?.runtime.dispatchWebAppEvent(
      key,
      eventName,
      detail
    ) || false;
  });

  ipcMain.handle("twicc:insert-session-link", (event: IpcMainInvokeEvent, link: unknown) => {
    if (!link || typeof link !== "object") return false;
    const value = link as Record<string, unknown>;
    if ([value.id, value.title, value.url].some(field => typeof field !== "string" || field.length > 16384)) return false;
    return getWorkspaceWindowForWebContents(event.sender)?.runtime.insertTwiccSessionLink(
      value as { id: string; title: string; url: string }
    ) ?? false;
  });

  ipcMain.handle("webapp:text-content", (
    event: IpcMainInvokeEvent,
    key: unknown,
    selector: unknown
  ) => {
    return getWorkspaceWindowForWebContents(event.sender)?.runtime.getWebAppTextContent(
      key,
      selector
    ) ?? null;
  });

  ipcMain.handle("webapp:navigation-history", (event: IpcMainInvokeEvent, key: unknown) => {
    return getWorkspaceWindowForWebContents(event.sender)?.runtime.getWebAppNavigationHistory(key) || { activeIndex: -1, entries: [] };
  });

  ipcMain.handle("webapp:autofill:update", (event: IpcMainInvokeEvent, key: unknown, enabled: unknown) => {
    return getWorkspaceWindowForWebContents(event.sender)?.runtime.updateWebAppAutofill(key, enabled) || false;
  });

  ipcMain.handle("webapp:autofill-consumed", (event: IpcMainInvokeEvent) => {
    const workspaceWindow = getWorkspaceWindowForWebAppContents(event.sender);
    const webApp = workspaceWindow?.runtime.getWebAppForWebContents(event.sender);
    return webApp ? workspaceWindow?.runtime.updateWebAppAutofill(webApp.key, false) : false;
  });

  ipcMain.handle("webapp:set-visible", (event: IpcMainInvokeEvent, keys: unknown) => {
    getWorkspaceWindowForWebContents(event.sender)?.runtime.setVisibleWebApps(keys);
  });

  ipcMain.handle("webapp:hide", (event: IpcMainInvokeEvent) => {
    getWorkspaceWindowForWebContents(event.sender)?.runtime.hideWebApps();
  });

  ipcMain.handle("webapp:freeze", (event: IpcMainInvokeEvent, options: UnknownRecord) => {
    return getWorkspaceWindowForWebContents(event.sender)?.runtime.freezeWebApps(options) || { token: 0, captures: [] };
  });

  ipcMain.handle("webapp:restore", (event: IpcMainInvokeEvent, token: unknown) => {
    getWorkspaceWindowForWebContents(event.sender)?.runtime.restoreWebApps(token);
  });

  ipcMain.handle("clipboard:write-text", (_event: IpcMainInvokeEvent, text: unknown) => {
    clipboard.writeText(String(text || ""));
  });

  ipcMain.handle("shell:open-external", (_event: IpcMainInvokeEvent, url: unknown) => {
    return openExternalUrl(url);
  });
}

if (isPrimaryInstance) {
  // Main-process interception also covers embedded web apps and their frames.
  app.on("web-contents-created", (_event: Event, contents: ElectronWebContents) => {
    const owner = () => getWorkspaceWindowForWebContents(contents) || getWorkspaceWindowForWebAppContents(contents);
    let selectPauseOwner: WorkspaceWindowRecord | undefined;
    const releaseSelectPause = () => {
      selectPauseOwner?.hugescreen.setInteractionPaused(contents.id, false);
      selectPauseOwner = undefined;
    };
    contents.ipc.on("hugescreen:select-open", (_event, paused: unknown) => {
      const workspace = owner();
      if (selectPauseOwner !== workspace || paused !== true) releaseSelectPause();
      if (paused === true && workspace) {
        selectPauseOwner = workspace;
        workspace.hugescreen.setInteractionPaused(contents.id, true);
      }
    });
    contents.on("did-start-navigation", (_event, _url, isInPlace, isMainFrame) => {
      if (isMainFrame && !isInPlace) releaseSelectPause();
    });
    contents.on("destroyed", releaseSelectPause);
    contents.on("before-input-event", (event, input: Input) => {
      const workspace = owner();
      if (!workspace) return;
      if (input.key === "Control" && input.type === "keyDown" && !input.isAutoRepeat) {
        workspace.refreshFrameInsets();
      }
      if (input.control && input.shift && !input.alt && !input.meta && input.key.toLowerCase() === "s") {
        event.preventDefault();
        if (input.type === "keyDown" && !input.isAutoRepeat) void remoteAccessController?.toggleShareScreen().catch(error => console.warn("Could not change Share screen visibility:", error));
      } else if (input.control && input.shift && !input.alt && !input.meta && input.key.toLowerCase() === "h") {
        event.preventDefault();
        if (input.type === "keyDown" && !input.isAutoRepeat && !workspace.restoringGeometry) workspace.hugescreen.toggle();
      } else {
        // Observe the gesture without consuming editor or embedded-page keys.
        if (!workspace.restoringGeometry) workspace.hugescreen.handleKey(input);
      }
    });
    contents.on("before-mouse-event", (_event, mouse: MouseInputEvent) => {
      owner()?.hugescreen.handleMouse(mouse);
    });
  });
  app.on("before-quit", (event: Event) => {
    isQuitting = true;
    mcpRendererBroker.close();
    void mcpServerService?.stop();
    void remoteAccessController?.stop();
    terminalShutdownCoordinator.handleBeforeQuit(event);
  });

  app.on("second-instance", (_event: Event, _commandLine: string[], _workingDirectory: string, additionalData: unknown) => {
    const descriptor = parseLaunchDescriptor(additionalData);
    if (!descriptor) {
      console.warn("Ignored an invalid secondary Boatyard launch descriptor.");
      return;
    }
    if (!launchRoutingReady) {
      pendingLaunchDescriptors.push(descriptor);
      return;
    }
    void routeLaunchRequest(descriptor).catch((error: Error) => {
      console.warn(`Could not route the secondary Boatyard launch: ${error.message}`);
    });
  });
}

if (isPrimaryInstance) app.whenReady().then(async () => {
  appThemeManager.setTheme("dark");
  const terminalRecovery = await cleanupOrphanedTerminalClientSessions({
    execFileAsync,
    sessionPrefix: terminalSessionPrefix
  });
  if (terminalRecovery.removedSessionNames.length) {
    console.log(`Removed ${terminalRecovery.removedSessionNames.length} orphaned terminal session${terminalRecovery.removedSessionNames.length === 1 ? "" : "s"} before startup.`);
  }
  if (terminalRecovery.error) {
    console.warn(`Could not recover orphaned terminal sessions: ${terminalRecovery.error}`);
  }
  for (const failure of terminalRecovery.failed) {
    console.warn(`Could not remove orphaned terminal session ${failure.sessionName}: ${failure.message}`);
  }
  migrateConfigurationRootToProfiles(initialLaunchDescriptor.configurationRoot);
  secretStore = new SecretStore(path.join(initialLaunchDescriptor.configurationRoot, "secrets.json"));
  secretStore.load();
  mcpSettingsStore = new McpSettingsStore(path.join(initialLaunchDescriptor.configurationRoot, "mcp.json"));
  mcpSettingsStore.load();
  shareChatStore = new ShareChatStore(path.join(initialLaunchDescriptor.configurationRoot, "share-chat"));
  shareChatStore.subscribe(() => {
    for (const record of workspaceWindows.values()) {
      if (!record.window.isDestroyed()) record.window.webContents.send("share:chat:changed");
    }
  });
  const remoteStores = await loadRemoteAccessSettings(initialLaunchDescriptor.configurationRoot);
  webrtcSettingsStore = new WebrtcSettingsStore(initialLaunchDescriptor.configurationRoot, process.env.BOATYARD_REMOTE_ICE_SERVERS);
  try { webrtcSettingsStore.load(); } catch { console.warn("Could not load WebRTC settings. Remote connections require a valid configuration."); }
  const getRemoteIceServers = () => webrtcSettingsStore.getIceServers();
  function publishRemoteStatus() {
    if (!remoteAccessController) return;
    const statuses = remoteAccessController.getStatuses();
    for (const record of workspaceWindows.values()) {
      if (!record.window.isDestroyed()) record.window.webContents.send("remote:status-changed", statuses);
    }
  }
  const shareAccess = new ShareAccessState(publishRemoteStatus, path.join(initialLaunchDescriptor.configurationRoot, "share-access.json"));
  const createRemoteController = (mode: RemoteAccessMode) => new RemoteAccessController(remoteStores[mode], settings => new RemoteAccessService({
    clientsChanged: () => { remoteAccessController?.clientsChanged(mode); publishRemoteStatus(); },
    joinRequested: mode === "share" ? label => {
      try {
        if (!Notification.isSupported()) return;
        const notification = new Notification({ title: "Boatyard Share", body: `${label} wants to join. Open Share to accept or decline.` });
        notification.on("click", () => {
          const record = [...workspaceWindows.values()].find(record => !record.window.isDestroyed());
          if (record) { record.window.show(); record.window.focus(); }
        });
        notification.show();
      } catch { console.warn("Could not display the Share join notification. Requests remain available in Share."); }
    } : undefined,
    windows: () => [...workspaceWindows.values()].map(record => ({
      id: `${getMcpContextId(record.configuration)}:${record.id}`, window: record.window
    })),
    screenState: mode === "share" ? id => {
      const record = [...workspaceWindows.values()].find(candidate => `${getMcpContextId(candidate.configuration)}:${candidate.id}` === id);
      if (!record || record.window.isDestroyed()) return { allowed: false, revision: "closed" };
      const navigation = shareNavigation.get(id) || { view: "", projectId: null, revision: 0 };
      const settings = remoteStores.share.get();
      return { allowed: canShareScreen(settings, getMcpContextId(record.configuration), navigation), revision: `${remoteStores.share.getRevision()}:${navigation.revision}` };
    } : undefined,
    target: (id, x, y) => {
      const record = [...workspaceWindows.values()].find(candidate => `${getMcpContextId(candidate.configuration)}:${candidate.id}` === id);
      if (!record || record.window.isDestroyed()) throw new Error("Shared window unavailable");
      return record.runtime.resolveRemoteInputTarget(x, y);
    },
    canInput: (id, contents) => {
      const record = [...workspaceWindows.values()].find(candidate => `${getMcpContextId(candidate.configuration)}:${candidate.id}` === id);
      return Boolean(record && !record.window.isDestroyed() && record.runtime.isRemoteInputTargetVisible(contents));
    },
    host: process.env.BOATYARD_REMOTE_HOST,
    port: settings.port,
    passwordHash: settings.passwordHash,
    sessionFilePath: mode === "remote" ? path.join(initialLaunchDescriptor.configurationRoot, "remote-sessions.json") : undefined,
    publicOrigin: settings.publicOrigin || undefined,
    readOnly: settings.readOnly,
    shareAccess: mode === "share" ? shareAccess : undefined,
    chat: mode === "share" ? shareChatStore : undefined,
    getIceServers: getRemoteIceServers,
    getIceTransportPolicy: () => webrtcSettingsStore.getIceTransportPolicy()
  }), publishRemoteStatus, mode === "share" ? shareAccess : undefined);
  remoteAccessController = new RemoteAccessManager({ remote: createRemoteController("remote"), share: createRemoteController("share") }, publishRemoteStatus, getRemoteStreamingHost());
  mcpAgentConnectionInstaller = new McpAgentConnectionInstaller({
    getEndpoint: () => `http://127.0.0.1:${mcpSettingsStore.get().port}/mcp`,
    getManagedToken: (targetId) => mcpSettingsStore.get().managedClientTokens[targetId],
    getOrCreateManagedToken: (targetId) => mcpSettingsStore.getOrCreateManagedClientToken(targetId),
    homeDirectory: app.getPath("home"),
    revokeManagedToken: (targetId) => mcpSettingsStore.revokeManagedClientToken(targetId)
  });
  mcpSkillInstaller = new McpSkillInstaller({
    homeDirectory: app.getPath("home"),
    sourceDirectory: path.join(__dirname, "..", "resources", "skills", "boatyard-mcp")
  });
  mcpServerService = new McpServerService({
    api: {
      createProject: (input) => createMcpProject(input, (contextId) => {
        const context = [...configurationContexts.values()].find((candidate) => getMcpContextId(candidate) === contextId);
        return context ? {
          store: context.store,
          onProjectsChanged() {
            const state = context.store.getState();
            sendToConfiguration(context, "projects:changed", {
              projects: state.projects,
              projectPluginConfig: (state.pluginConfig as { projects?: unknown } | undefined)?.projects || {},
              projectHugescreen: state.projectHugescreen
            });
          },
          twiccEnabled: context.pluginHost.hasAction("boatyard.twicc", "createProject"),
          createTwiccProject: (values) => Promise.resolve(context.pluginHost.invoke("boatyard.twicc", "createProject", {
            ...values,
            globalConfig: (context.store.getState().pluginConfig as { global?: Record<string, unknown> } | undefined)?.global?.["boatyard.twicc"] || {}
          }))
        } : undefined;
      }),
      capturePane: captureMcpPane,
      listWindows: listMcpWindows,
      listPluginTools: () => [...new Map([...configurationContexts.values()]
        .flatMap((context) => context.pluginHost.listTools())
        .map((tool) => [tool.id, tool])).values()],
      invokePluginTool: async (contextId, id, input) => {
        const context = [...configurationContexts.values()]
          .find((candidate) => getMcpContextId(candidate) === contextId);
        if (!context) {
          throw new Error(`Boatyard configuration context is unavailable: ${contextId}`);
        }
        return context.pluginHost.invokeTool(id, input);
      },
      requestPane: requestMcpPane
    },
    getSettings: () => mcpSettingsStore.get(),
    version: app.getVersion()
  });
  migrateLegacyConfigurationIntoItsProfile();
  const initialConfiguration = await createConfigurationContext(initialLaunchDescriptor.configDirectory);
  store = initialConfiguration.store;
  pluginHost = initialConfiguration.pluginHost;
  updateManager = initialConfiguration.updateManager;
  try {
    await updateManager.ensureCurrentAppImageInstalled();
    await updateManager.cleanupOldAppImages();
  } catch (error) {
    console.warn(`Could not prepare AppImage updates: ${(error as Error).message}`);
  }
  registerIpcHandlers();
  restoreConfigurationWindows(initialConfiguration);
  await mcpServerService.configure();
  await remoteAccessController.initialize();
  launchRoutingReady = true;
  for (const descriptor of pendingLaunchDescriptors.splice(0)) {
    await routeLaunchRequest(descriptor);
  }
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    isQuitting = true;
    app.quit();
  }
});

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    const initialConfiguration = configurationContexts.get(initialLaunchDescriptor.configDirectory);
    if (initialConfiguration) {
      createMainWindow({ configuration: initialConfiguration });
    }
  }
});

export {};
