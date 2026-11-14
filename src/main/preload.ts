import { installHugescreenSelectGuard } from "./hugescreenSelectGuard.js";
import type { HugescreenZones } from "../renderer/hugescreenZones.js";
"use strict";

import type { IpcRendererEvent } from "electron";

const { contextBridge, ipcRenderer } = require("electron");

installHugescreenSelectGuard(document, paused => ipcRenderer.send("hugescreen:select-open", paused));

type BridgeCallback = (payload: unknown) => void;
type Unsubscribe = () => void;

contextBridge.exposeInMainWorld("boatyard", {
  getState: () => ipcRenderer.invoke("state:get"),
  toggleHugescreen: () => ipcRenderer.invoke("hugescreen:toggle"),
  getHugescreenSettings: () => ipcRenderer.invoke("hugescreen:settings"),
  resizeHugescreen: (width: number, height: number, mode?: "continuous" | "edge", zones?: HugescreenZones, projectId?: string, scope?: "current" | "all") => ipcRenderer.invoke("hugescreen:resize", width, height, mode, zones, projectId, scope),
  getHugescreen: () => ipcRenderer.invoke("hugescreen:get"),
  onHugescreenChanged: (callback: (active: boolean) => void): Unsubscribe => {
    const listener = (_event: IpcRendererEvent, active: boolean) => callback(active);
    ipcRenderer.on("hugescreen:changed", listener);
    return () => ipcRenderer.removeListener("hugescreen:changed", listener);
  },
  createWorkspaceWindow: () => ipcRenderer.invoke("workspace:create-window"),
  setTheme: (theme: unknown) => ipcRenderer.invoke("theme:set", theme),
  updateSettings: (patch: unknown) => ipcRenderer.invoke("settings:update", patch),
  updateNavigation: (navigation: unknown, options?: { notifySource?: boolean }) => ipcRenderer.invoke("navigation:update", navigation, options),
  updateOnboarding: (onboarding: unknown) => ipcRenderer.invoke("onboarding:update", onboarding),
  selectFiles: (currentPath: unknown) => ipcRenderer.invoke("files:select", currentPath),
  selectProjectsBasePath: (currentPath: unknown, title: unknown = undefined) => (
    ipcRenderer.invoke("settings:select-projects-base-path", currentPath, title)
  ),
  getUpdateInfo: () => ipcRenderer.invoke("updates:info"),
  checkForUpdates: () => ipcRenderer.invoke("updates:check"),
  prepareUpdate: () => ipcRenderer.invoke("updates:prepare"),
  restartToUpdate: (update: unknown) => ipcRenderer.invoke("updates:restart", update),
  getPendingChangelog: () => ipcRenderer.invoke("changelog:pending"),
  getChangelogHistory: () => ipcRenderer.invoke("changelog:history"),
  dismissChangelog: () => ipcRenderer.invoke("changelog:dismiss"),
  analyzeGitHubImport: (url: string) => ipcRenderer.invoke("projects:analyze-github-import", url),
  cloneGitHubImport: (input: unknown) => ipcRenderer.invoke("projects:clone-github-import", input),
  cancelGitHubImport: (requestId: string) => ipcRenderer.invoke("projects:cancel-github-import", requestId),
  onGitHubImportProgress: (callback: (progress: import("../renderer/projectImport").CloneProgress) => void): Unsubscribe => {
    const listener = (_event: IpcRendererEvent, progress: import("../renderer/projectImport").CloneProgress) => callback(progress);
    ipcRenderer.on("projects:github-import-progress", listener);
    return () => ipcRenderer.removeListener("projects:github-import-progress", listener);
  },
  inspectSourcePath: (sourcePath: string) => ipcRenderer.invoke("projects:inspect-source-path", sourcePath),
  listPlugins: () => ipcRenderer.invoke("plugins:list"),
  invokePlugin: (pluginId: string, actionName: string, payload: unknown) => ipcRenderer.invoke("plugins:invoke", pluginId, actionName, payload),
  addProject: (project: unknown) => ipcRenderer.invoke("projects:add", project),
  onProjectsChanged: (callback: BridgeCallback): Unsubscribe => {
    const listener = (_event: IpcRendererEvent, payload: unknown) => callback(payload);
    ipcRenderer.on("projects:changed", listener);
    return () => ipcRenderer.removeListener("projects:changed", listener);
  },
  listLayouts: (projectId: string | null = null) => ipcRenderer.invoke("layouts:list", projectId),
  getLayoutPreviewMetrics: () => ipcRenderer.invoke("layouts:preview-metrics"),
  applyLayout: (payload: unknown) => ipcRenderer.invoke("layouts:apply", payload),
  undoLayout: (undoToken: string) => ipcRenderer.invoke("layouts:undo", undoToken),
  saveLayout: (layout: unknown, projectId?: string) => ipcRenderer.invoke("layouts:save", layout, projectId),
  removeLayout: (layoutId: string) => ipcRenderer.invoke("layouts:remove", layoutId),
  updateProject: (id: string, patch: unknown) => ipcRenderer.invoke("projects:update", id, patch),
  updateGlobalUrls: (urls: unknown) => ipcRenderer.invoke("global-urls:update", urls),
  updateWebAppHomeTab: (projectId: string, tab: unknown) => ipcRenderer.invoke("webapp-home-tab:update", projectId, tab),
  updateWebAppHomeTabs: (projectId: string, tabs: unknown) => ipcRenderer.invoke("webapp-home-tabs:update", projectId, tabs),
  reorderProjects: (ids: unknown) => ipcRenderer.invoke("projects:reorder", ids),
  removeProject: (id: string) => ipcRenderer.invoke("projects:remove", id),
  updatePluginEnabled: (pluginId: string, enabled: boolean) => ipcRenderer.invoke("plugins:enabled:update", pluginId, enabled),
  updateGlobalPluginConfig: (pluginId: string, patch: unknown) => ipcRenderer.invoke("global-plugin-config:update", pluginId, patch),
  updateProjectPluginConfig: (projectId: string, pluginId: string, patch: unknown) => ipcRenderer.invoke("project-plugin-config:update", projectId, pluginId, patch),
  updatePaneLayout: (projectId: string | null | undefined, layout: unknown) => ipcRenderer.invoke("pane-layout:update", projectId, layout),
  // Register privacy before the renderer can reveal the next view.
  prepareShareNavigation: (navigation: unknown) => ipcRenderer.sendSync("share:navigation", navigation),
  updateShareScreen: (patch: unknown) => ipcRenderer.invoke("share:screen:update", patch),
  getShareProjects: () => ipcRenderer.invoke("share:projects"),
  createReadOnlyShareLink: (label?: string) => ipcRenderer.invoke("remote:readonly-link", label),
  controlRemoteConference: (mode: string, action: { audioMode: string } | { floor: string | null }) => ipcRenderer.invoke("remote:voice:conference", mode, action),
  setRemoteVoiceAllowed: (mode: string, id: string | null, allowed: boolean) => ipcRenderer.invoke("remote:voice:allow", mode, id, allowed),
  setHostMicrophoneDevice: (mode: string, deviceId: string) => ipcRenderer.invoke("remote:voice:host-device", mode, deviceId),
  prepareHostMicrophones: (mode: string) => ipcRenderer.invoke("remote:voice:host-devices", mode),
  setHostMicrophoneMuted: (mode: string, muted: boolean) => ipcRenderer.invoke("remote:voice:host", mode, muted),
  getShareChat: (id?: string | null) => ipcRenderer.invoke("share:chat:read", id),
  sendShareChat: (id: string, input: unknown) => ipcRenderer.invoke("share:chat:send", id, input),
  deleteShareChatMessage: (id: string, messageId: string) => ipcRenderer.invoke("share:chat:delete", id, messageId),
  getShareChatImage: (id: string, messageId: string) => ipcRenderer.invoke("share:chat:image", id, messageId),
  onShareChatChanged: (callback: () => void): Unsubscribe => {
    const listener = () => callback();
    ipcRenderer.on("share:chat:changed", listener);
    return () => ipcRenderer.removeListener("share:chat:changed", listener);
  },
  configureShareAccess: (patch: unknown) => ipcRenderer.invoke("share:access:update", patch),
  decideShareJoinRequest: (id: string, accepted: boolean) => ipcRenderer.invoke("share:request:decide", id, accepted),
  disconnectRemoteClient: (mode: "remote" | "share", id: string) => ipcRenderer.invoke("remote:client:disconnect", mode, id),
  revokeShareClient: (id: string) => ipcRenderer.invoke("remote:client:revoke", id),
  getWebrtcSettings: () => ipcRenderer.invoke("webrtc:settings"),
  updateWebrtcSettings: (settings: unknown) => ipcRenderer.invoke("webrtc:settings:update", settings),
  getWebrtcTestServers: () => ipcRenderer.invoke("webrtc:test"),
  onWebrtcSettingsChanged: (callback: BridgeCallback): Unsubscribe => {
    const listener = (_event: IpcRendererEvent, status: unknown) => callback(status);
    ipcRenderer.on("webrtc:settings-changed", listener);
    return () => ipcRenderer.removeListener("webrtc:settings-changed", listener);
  },
  getRemoteStatus: (mode: string = "remote") => ipcRenderer.invoke("remote:status", mode),
  updateRemoteSettings: (settings: unknown, mode: string = "remote") => ipcRenderer.invoke("remote:settings:update", settings, mode),
  onRemoteStatusChanged: (callback: BridgeCallback, mode: string = "remote"): Unsubscribe => {
    const listener = (_event: IpcRendererEvent, status: Record<string, unknown>) => callback(status[mode]);
    ipcRenderer.on("remote:status-changed", listener);
    return () => ipcRenderer.removeListener("remote:status-changed", listener);
  },
  getMcpStatus: () => ipcRenderer.invoke("mcp:status"),
  updateMcpSettings: (settings: unknown) => ipcRenderer.invoke("mcp:settings:update", settings),
  rotateMcpToken: () => ipcRenderer.invoke("mcp:token:rotate"),
  listMcpSkillTargets: () => ipcRenderer.invoke("mcp:skill:list"),
  installMcpSkill: (targetId: unknown) => ipcRenderer.invoke("mcp:skill:install", targetId),
  uninstallMcpSkill: (targetId: unknown, force: unknown = false) => (
    ipcRenderer.invoke("mcp:skill:uninstall", targetId, force)
  ),
  listMcpAgentConnections: () => ipcRenderer.invoke("mcp:connection:list"),
  installMcpAgentConnection: (targetId: unknown) => ipcRenderer.invoke("mcp:connection:install", targetId),
  uninstallMcpAgentConnection: (targetId: unknown, force: unknown = false) => (
    ipcRenderer.invoke("mcp:connection:uninstall", targetId, force)
  ),
  onMcpRequest: (callback: BridgeCallback): Unsubscribe => {
    const listener = (_event: IpcRendererEvent, payload: unknown) => callback(payload);
    ipcRenderer.on("mcp:request", listener);
    return () => ipcRenderer.removeListener("mcp:request", listener);
  },
  respondMcpRequest: (payload: unknown) => ipcRenderer.send("mcp:response", payload),
  updateWidgetLayout: (projectId: string | null | undefined, layout: unknown) => ipcRenderer.invoke("widget-layout:update", projectId, layout),
  updateTopbarWidgets: (topbarWidgets: unknown) => ipcRenderer.invoke("topbar-widgets:update", topbarWidgets),
  listTerminalTabs: (projectId: string) => ipcRenderer.invoke("terminal:tabs", projectId),
  createTerminalTab: (projectId: string, name: string) => ipcRenderer.invoke("terminal:create-tab", projectId, name),
  listTerminalWorktrees: (projectId: string) => ipcRenderer.invoke("terminal:worktrees", projectId),
  createTerminalWorktreeTab: (projectId: string, worktreePath: unknown) => (
    ipcRenderer.invoke("terminal:create-worktree-tab", projectId, worktreePath)
  ),
  renameTerminalTab: (projectId: string, windowId: string, name: string) => ipcRenderer.invoke("terminal:rename-tab", projectId, windowId, name),
  closeTerminalTab: (projectId: string, windowId: string) => ipcRenderer.invoke("terminal:close-tab", projectId, windowId),
  attachTerminal: (projectId: string, windowId: string, size: unknown) => ipcRenderer.invoke("terminal:attach", projectId, windowId, size),
  updateTerminalSelection: (projectId: string, surfaceKey: string, windowId: string) => (
    ipcRenderer.invoke("terminal:selection:update", projectId, surfaceKey, windowId)
  ),
  updateTerminalTabOrder: (projectId: string, windowIds: unknown) => ipcRenderer.invoke("terminal:tab-order:update", projectId, windowIds),
  writeTerminal: (terminalId: string, data: string) => ipcRenderer.invoke("terminal:write", terminalId, data),
  resizeTerminal: (terminalId: string, size: unknown) => ipcRenderer.invoke("terminal:resize", terminalId, size),
  detachTerminal: (terminalId: string) => ipcRenderer.invoke("terminal:detach", terminalId),
  writeTerminalSelection: (text: unknown) => ipcRenderer.invoke("terminal:write-selection", text),
  readTerminalSelection: () => ipcRenderer.invoke("terminal:read-selection"),
  /**
   * @param {unknown} pluginId
   * @param {unknown} eventName
   * @param {BridgeCallback} callback
   * @returns {Unsubscribe}
   */
  onPluginEvent: (pluginId: unknown, eventName: unknown, callback: BridgeCallback): Unsubscribe => {
    const channel = `plugins:event:${String(pluginId || "").trim()}:${String(eventName || "").trim()}`;
    const listener = (_event: IpcRendererEvent, payload: unknown) => callback(payload);
    ipcRenderer.on(channel, listener);
    return () => ipcRenderer.removeListener(channel, listener);
  },
  /**
   * @param {BridgeCallback} callback
   * @returns {Unsubscribe}
   */
  onTerminalData: (callback: BridgeCallback): Unsubscribe => {
    const listener = (_event: IpcRendererEvent, payload: unknown) => callback(payload);
    ipcRenderer.on("terminal:data", listener);
    return () => ipcRenderer.removeListener("terminal:data", listener);
  },
  /**
   * @param {BridgeCallback} callback
   * @returns {Unsubscribe}
   */
  onTerminalExit: (callback: BridgeCallback): Unsubscribe => {
    const listener = (_event: IpcRendererEvent, payload: unknown) => callback(payload);
    ipcRenderer.on("terminal:exit", listener);
    return () => ipcRenderer.removeListener("terminal:exit", listener);
  },
  insertTwiccSessionLink: (link: unknown) => ipcRenderer.invoke("twicc:insert-session-link", link),
  showWebApp: (webApp: unknown) => ipcRenderer.invoke("webapp:show", webApp),
  openWebAppModal: (options: unknown) => ipcRenderer.invoke("webapp:open-modal", options),
  setWebAppBounds: (bounds: unknown) => ipcRenderer.invoke("webapp:set-bounds", bounds),
  dispatchWebAppEvent: (key: unknown, eventName: unknown, detail: unknown) => (
    ipcRenderer.invoke("webapp:dispatch-event", key, eventName, detail)
  ),
  getWebAppTextContent: (key: unknown, selector: unknown) => (
    ipcRenderer.invoke("webapp:text-content", key, selector)
  ),
  navigateWebApp: (key: unknown, action: string, url: string) => ipcRenderer.invoke("webapp:navigate", key, action, url),
  getWebAppNavigationHistory: (key: unknown) => ipcRenderer.invoke("webapp:navigation-history", key),
  updateWebAppAutofill: (key: unknown, enabled: unknown) => ipcRenderer.invoke("webapp:autofill:update", key, enabled),
  setVisibleWebApps: (keys: unknown) => ipcRenderer.invoke("webapp:set-visible", keys),
  hideWebApp: () => ipcRenderer.invoke("webapp:hide"),
  freezeWebApps: (options: unknown) => ipcRenderer.invoke("webapp:freeze", options),
  restoreWebApps: (token: unknown) => ipcRenderer.invoke("webapp:restore", token),
  /**
   * @param {BridgeCallback} callback
   * @returns {Unsubscribe}
   */
  onWebAppUrlChanged: (callback: BridgeCallback): Unsubscribe => {
    const listener = (_event: IpcRendererEvent, payload: unknown) => callback(payload);
    ipcRenderer.on("webapp:url-changed", listener);
    return () => ipcRenderer.removeListener("webapp:url-changed", listener);
  },
  /**
   * @param {BridgeCallback} callback
   * @returns {Unsubscribe}
   */
  onWebAppLoaded: (callback: BridgeCallback): Unsubscribe => {
    const listener = (_event: IpcRendererEvent, payload: unknown) => callback(payload);
    ipcRenderer.on("webapp:loaded", listener);
    return () => ipcRenderer.removeListener("webapp:loaded", listener);
  },
  /**
   * @param {BridgeCallback} callback
   * @returns {Unsubscribe}
   */
  onWebAppFaviconChanged: (callback: BridgeCallback): Unsubscribe => {
    const listener = (_event: IpcRendererEvent, payload: unknown) => callback(payload);
    ipcRenderer.on("webapp:favicon-changed", listener);
    return () => ipcRenderer.removeListener("webapp:favicon-changed", listener);
  },
  /**
   * @param {BridgeCallback} callback
   * @returns {Unsubscribe}
   */
  onWebAppAutofillChanged: (callback: BridgeCallback): Unsubscribe => {
    const listener = (_event: IpcRendererEvent, payload: unknown) => callback(payload);
    ipcRenderer.on("webapp:autofill-changed", listener);
    return () => ipcRenderer.removeListener("webapp:autofill-changed", listener);
  },
  /**
   * @param {BridgeCallback} callback
   * @returns {Unsubscribe}
   */
  onWebAppOpenUrlRequested: (callback: BridgeCallback): Unsubscribe => {
    const listener = (_event: IpcRendererEvent, payload: unknown) => callback(payload);
    ipcRenderer.on("webapp:open-url-requested", listener);
    return () => ipcRenderer.removeListener("webapp:open-url-requested", listener);
  },
  onWorkspaceNavigationChanged: (callback: BridgeCallback): Unsubscribe => {
    const listener = (_event: IpcRendererEvent, payload: unknown) => callback(payload);
    ipcRenderer.on("workspace:navigation-changed", listener);
    return () => ipcRenderer.removeListener("workspace:navigation-changed", listener);
  },
  writeClipboardText: (text: unknown) => ipcRenderer.invoke("clipboard:write-text", text),
  openExternal: (url: unknown) => ipcRenderer.invoke("shell:open-external", url)
});

export {};
