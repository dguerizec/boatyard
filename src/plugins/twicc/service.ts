"use strict";

import type { ExecFileAsync } from "../../shared/pluginTypes";
import { parseGitWorktrees, type GitWorktreeEntry } from "../../main/gitWorktrees.js";
import { createHash } from "node:crypto";

const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");

const DEFAULT_TWICC_BASE_URL = "http://localhost:3500";
const TWICC_SESSION_FLOW_ANNOTATION = "sessionFlowLane";
const TWICC_SESSION_FLOW_ORIGIN_ANNOTATION = "sessionFlowOrigin";
const TWICC_SESSION_FLOW_ORDER_ANNOTATION = "sessionFlowOrder";
const TWICC_SESSION_FLOW_TWICC_ORIGIN = "twicc";
const TWICC_PROJECT_CACHE_TTL_MS = 600000;
// Paginated session lists can exceed Node's default 1 MiB output limit.
const TWICC_COMMAND_MAX_BUFFER = 16 * 1024 * 1024;
const TWICC_SESSION_FLOW_LANE_RANKS: Record<TwiccSessionFlowLane, number> = {
  in_progress: 0,
  backlog: 1,
  done: 2
};

type TwiccProject = {
  directory?: string;
  git_root?: string;
  id?: string;
  name?: string;
  worktree_of?: string;
  worktrees?: string[];
};

type TwiccProcess = {
  last_state_change_at?: string;
  pid?: number;
  project_id?: string;
  provider?: string;
  session_id?: string;
  session_title?: string;
  state?: string;
};

type TwiccSession = {
  annotations?: Record<string, unknown>;
  archived?: unknown;
  hidden?: unknown;
  context_usage?: number;
  created_at?: string;
  git_branch?: string;
  id?: string;
  known?: boolean;
  last_new_content_at?: string;
  last_started_at?: string;
  last_stopped_at?: string;
  last_updated_at?: string;
  mtime?: number;
  pinned?: unknown;
  project_id?: string;
  provider?: string;
  spawned_by?: string;
  stale?: unknown;
  title?: string;
  total_cost?: number;
  user_message_count?: number;
};

type TwiccSessionFlowLane = "backlog" | "in_progress" | "done";
type TwiccSessionFlowItem = {
  branch: string;
  contextUsage: number;
  id: string;
  lane: TwiccSessionFlowLane;
  lastActivityAt: string;
  order: number | null;
  processState: string;
  processStateChangedAt: string;
  provider: string;
  stale?: boolean;
  title: string;
  totalCost: number;
  userMessageCount: number;
};
type TwiccOrderedSessionFlowItem = TwiccSessionFlowItem & {
  activityTime: number;
  creationTime: number;
  isDirectTwiccSession: boolean;
  spawnedBy: string;
};
type TwiccNormalizedProcessState = "input" | "working" | "done";
type TwiccSessionStatus = {
  id: string;
  lastStateChangeAt: string;
  projectId?: string;
  rawState: string;
  state: TwiccNormalizedProcessState;
  title: string;
};
type TwiccProjectProcessStatus = {
  count: number;
  sessions: TwiccSessionStatus[];
  state: TwiccNormalizedProcessState;
};
type TwiccProjectProcessStatuses = Record<string, TwiccProjectProcessStatus>;
type TwiccGlobalConfig = {
  twiccSessionFlowNewSessionPosition?: unknown;
  twiccApiToken?: unknown;
  twiccBaseUrl?: unknown;
};
type TwiccFetchResponse = {
  json(): Promise<unknown>;
  ok?: boolean;
  status?: number;
};
type TwiccFetch = (url: string, init?: Record<string, unknown>) => Promise<TwiccFetchResponse>;
type TwiccCommandOptions = {
  execFileAsync?: ExecFileAsync;
  fetch?: TwiccFetch;
  globalConfig?: TwiccGlobalConfig;
};
type TwiccProjectMatch = { project?: TwiccProject; matchType: "exact" | "parent" };
type TwiccProjectCacheOptions = {
  loadProjects?: (options?: TwiccCommandOptions) => Promise<TwiccProject[]>;
  now?: () => number;
  ttlMs?: number;
};
type TwiccProjectCacheGetOptions = { force?: boolean; projectIds?: string[] };
type TwiccProjectInspection = { id: string; matchType: "exact" | "parent"; url: string };
type TwiccProjectCreationInput = { name?: unknown; sourcePath?: unknown; trust?: boolean; propagateTrust?: boolean; allowCliFallback?: boolean };
type BoatyardProject = { id?: string; sourcePath?: string };
type BoatyardProjectPluginConfig = Record<string, Record<string, Record<string, unknown> | undefined> | undefined>;
type TwiccSessionNavigationTarget = {
  boatyardProjectId: string;
  sessionId: string;
  sourceBoatyardProjectId?: string;
  twiccProjectId: string;
  url: string;
};
type TwiccSessionCreationInput = {
  attachments?: unknown;
  project?: unknown;
  prompt?: unknown;
  sessionFlowLane?: unknown;
  title?: unknown;
  worktreeBranch?: unknown;
  worktreePath?: unknown;
  worktreeStartFrom?: unknown;
};
type TwiccCreatedSession = {
  projectId: string;
  provider: string;
  sessionId: string;
  status: string;
  title: string;
};

type GitSessionCreationOptions = {
  branches: Array<{ checkedOut: boolean; name: string }>;
  defaultWorktreeBase: string;
  gitRoot: string;
  worktrees: GitWorktreeEntry[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function isTwiccProject(value: unknown): value is TwiccProject {
  return isRecord(value) && typeof value.id === "string" && value.id.trim() !== "";
}

function isTwiccProcess(value: unknown): value is TwiccProcess {
  return isRecord(value);
}

function isTwiccSession(value: unknown): value is TwiccSession {
  return isRecord(value) && typeof value.id === "string" && value.id.trim() !== "";
}

function normalizePathForMatch(value: unknown): string {
  const trimmed = typeof value === "string" ? value.trim() : "";
  return trimmed ? path.resolve(trimmed) : "";
}

function getProjectPaths(project: unknown): string[] {
  if (!isTwiccProject(project)) {
    return [];
  }

  return [project.directory, project.git_root]
    .map(normalizePathForMatch)
    .filter(Boolean);
}

function findTwiccProjectForPath(projects: unknown, sourcePath: unknown): TwiccProject | null {
  return findTwiccProjectMatchForPath(projects, sourcePath)?.project || null;
}

function findTwiccProjectMatchForPath(projects: unknown, sourcePath: unknown): TwiccProjectMatch | null {
  if (!Array.isArray(projects)) {
    return null;
  }

  const projectList = projects.filter(isTwiccProject);
  const normalizedSourcePath = normalizePathForMatch(sourcePath);
  if (!normalizedSourcePath) {
    return null;
  }

  const exactMatch = projectList.find((project) => getProjectPaths(project).includes(normalizedSourcePath));
  if (exactMatch) {
    return {
      project: exactMatch,
      matchType: "exact"
    };
  }

  return projectList
    .map((project) => ({
      project,
      matchedPath: getProjectPaths(project)
        .filter((projectPath) => normalizedSourcePath.startsWith(`${projectPath}${path.sep}`))
        .sort((left, right) => right.length - left.length)[0] || ""
    }))
    .filter((match) => match.matchedPath)
    .sort((left, right) => right.matchedPath.length - left.matchedPath.length)
    .map((match) => ({
      project: match.project,
      matchType: "parent" as const
    }))[0] || null;
}

function buildTwiccProjectUrl(projectId: unknown, baseUrl = DEFAULT_TWICC_BASE_URL): string {
  const id = typeof projectId === "string" ? projectId.trim() : "";
  if (!id) {
    return "";
  }

  try {
    const parsed = new URL(baseUrl || DEFAULT_TWICC_BASE_URL);
    parsed.pathname = `/project/${encodeURIComponent(id)}`;
    parsed.search = "";
    parsed.hash = "";
    return parsed.toString();
  } catch {
    return "";
  }
}

function buildTwiccSessionUrl(
  projectId: unknown,
  sessionId: unknown,
  baseUrl = DEFAULT_TWICC_BASE_URL
): string {
  const projectUrl = buildTwiccProjectUrl(projectId, baseUrl);
  const normalizedSessionId = normalizeText(sessionId);
  if (!projectUrl || !normalizedSessionId) {
    return "";
  }

  try {
    const parsed = new URL(projectUrl);
    parsed.pathname = `${parsed.pathname.replace(/\/+$/g, "")}/session/${encodeURIComponent(normalizedSessionId)}`;
    return parsed.toString();
  } catch {
    return "";
  }
}

function getTwiccProjectIdFromUrl(value: unknown): string {
  try {
    const segments = new URL(String(value || ""), DEFAULT_TWICC_BASE_URL).pathname.split("/").filter(Boolean);
    const projectSegmentIndex = segments.indexOf("project");
    const projectId = projectSegmentIndex === -1 ? "" : segments[projectSegmentIndex + 1] || "";
    return projectId ? decodeURIComponent(projectId) : "";
  } catch {
    return "";
  }
}

function normalizeBaseUrl(value: unknown): string {
  return String(value || DEFAULT_TWICC_BASE_URL).replace(/\/+$/g, "");
}

function normalizeText(value: unknown): string {
  return String(value || "").trim();
}

function normalizeCommandError(error: unknown, fallback: string): string {
  const commandError = isRecord(error) ? error : {};
  return normalizeText(commandError.stderr)
    || normalizeText(commandError.stdout)
    || normalizeText(commandError.message)
    || fallback;
}

function getFetch(fetchOverride?: TwiccFetch): TwiccFetch | null {
  if (typeof fetchOverride === "function") {
    return fetchOverride;
  }

  const globalFetch = globalThis.fetch;
  return typeof globalFetch === "function"
    ? (globalFetch.bind(globalThis) as TwiccFetch)
    : null;
}

function shouldUseRpc({ fetch: fetchOverride, globalConfig = {} }: TwiccCommandOptions = {}): boolean {
  return typeof fetchOverride === "function" || String(globalConfig.twiccBaseUrl || "").trim() !== "";
}

async function rpcCommand(
  commandPath: string,
  body: Record<string, unknown>,
  { fetch: fetchOverride, globalConfig = {} }: TwiccCommandOptions = {}
): Promise<unknown> {
  const request = getFetch(fetchOverride);
  if (!request) {
    throw new Error("Fetch is unavailable.");
  }

  const token = String(globalConfig.twiccApiToken || "").trim();
  const headers: Record<string, string> = {
    "Content-Type": "application/json"
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await request(`${normalizeBaseUrl(globalConfig.twiccBaseUrl)}/rpc/${commandPath.replace(/^\/+/g, "")}`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30000)
  });
  if (!response?.ok) {
    // Older RPC schemas reject new options before invoking the command.
    if (response?.status === 400) {
      const detail = await response.json().catch(() => null);
      if (isRecord(detail) && typeof detail.error === "string" && detail.error.startsWith("Unknown field(s): ")) {
        throw Object.assign(new Error(detail.error), { unsupportedFields: detail.error.slice(18).split(", ") });
      }
    }
    throw new Error(`TwiCC RPC ${commandPath} failed with HTTP ${response?.status || "error"}.`);
  }

  const payload = await response.json();
  if (!isRecord(payload)) {
    throw new Error(`TwiCC RPC ${commandPath} returned an invalid response.`);
  }
  if (payload.exit_code && payload.exit_code !== 0) {
    if (commandPath === "update-session/annotations" && isRecord(payload.result)
        && ["rejected", "validation_error"].includes(String(payload.result.status))) {
      throw Object.assign(sessionUpdateError(payload.result, "TwiCC rejected the session update."), { exitCode: payload.exit_code });
    }
    throw Object.assign(new Error(String(payload.error || `TwiCC RPC ${commandPath} failed.`)), {
      exitCode: payload.exit_code,
      mutationRejected: commandPath === "update-session/annotations" && isRecord(payload.result)
        && ["rejected", "validation_error"].includes(String(payload.result.status))
    });
  }
  if (payload.error) {
    throw new Error(String(payload.error));
  }

  return payload.result;
}

async function loadTwiccProjectsFromRpc(options: TwiccCommandOptions = {}): Promise<TwiccProject[]> {
  return (await readTwiccRows("projects", { includeArchived: true }, options, true)).filter(isTwiccProject);
}

async function loadTwiccProjects(options: TwiccCommandOptions = {}): Promise<TwiccProject[]> {
  return (await readTwiccRows("projects", { includeArchived: true }, options)).filter(isTwiccProject);
}

function createTwiccProjectCache({
  loadProjects = loadTwiccProjects,
  ttlMs = TWICC_PROJECT_CACHE_TTL_MS,
  now = () => Date.now()
}: TwiccProjectCacheOptions = {}) {
  let projects: TwiccProject[] = [];
  let loadedAt = 0;
  let loaded = false;

  function invalidate(): void {
    projects = [];
    loadedAt = 0;
    loaded = false;
  }

  function hasUnknownProjectIds(projectIds: string[] = []): boolean {
    const knownIds = new Set(projects.map((project) => String(project?.id || "").trim()).filter(Boolean));
    return projectIds.some((projectId) => !knownIds.has(String(projectId || "").trim()));
  }

  async function get(options: TwiccCommandOptions = {}, { force = false, projectIds = [] }: TwiccProjectCacheGetOptions = {}): Promise<TwiccProject[]> {
    const expired = !loaded || now() - loadedAt >= ttlMs;
    if (force || expired || hasUnknownProjectIds(projectIds)) {
      projects = await loadProjects(options);
      loadedAt = now();
      loaded = true;
    }

    return projects;
  }

  return Object.freeze({
    get,
    invalidate
  });
}

async function loadTwiccProcessesFromRpc(options: TwiccCommandOptions = {}): Promise<TwiccProcess[]> {
  return readTwiccProcesses(options, true);
}

async function loadTwiccProcesses(options: TwiccCommandOptions = {}): Promise<TwiccProcess[]> {
  return readTwiccProcesses(options);
}

// Keep one internal process shape for the board, resource monitor and restart checks.
function sessionProcess(session: Record<string, unknown>): TwiccProcess | null {
  if (session.process === null) { return null; } // Subagents have no process of their own.
  if (!isRecord(session.process) || typeof session.process.state !== "string") {
    throw new Error("TwiCC returned invalid session process metadata.");
  }
  return {
    ...session.process,
    session_id: String(session.id || ""),
    session_title: String(session.title || ""),
    project_id: String(session.project_id || ""),
    provider: String(session.provider || "")
  };
}

async function readTwiccProcesses(options: TwiccCommandOptions, rpcOnly = false): Promise<TwiccProcess[]> {
  let sessions: Record<string, unknown>[];
  try {
    sessions = await readTwiccRows("sessions", {
      active: true, includeArchived: true, includeHidden: true
    }, options, rpcOnly);
  } catch (error) {
    if (!isUnsupportedTwiccOption(error, ["active", "full"])) { throw error; }
    return (await readTwiccRows("processes", { includeHidden: true }, options, rpcOnly)).filter(isTwiccProcess);
  }
  return sessions.map(sessionProcess).filter((process): process is TwiccProcess => process !== null && process.state !== "dead");
}

async function loadTwiccSessionsFromRpc(
  project: unknown,
  options: TwiccCommandOptions = {}
): Promise<TwiccSession[]> {
  const projectReference = normalizeText(project);
  if (!projectReference) { return []; }
  return (await readTwiccRows("sessions", { project: projectReference }, options, true)).filter(isTwiccSession);
}

async function loadTwiccSessions(
  project: unknown,
  options: TwiccCommandOptions = {}
): Promise<TwiccSession[]> {
  const projectReference = normalizeText(project);
  if (!projectReference) { return []; }
  return (await readTwiccRows("sessions", { project: projectReference }, options)).filter(isTwiccSession);
}

async function loadTwiccSessionFromRpc(
  sessionId: unknown,
  options: TwiccCommandOptions = {}
): Promise<TwiccSession | null> {
  const normalizedSessionId = normalizeText(sessionId);
  if (!normalizedSessionId) {
    return null;
  }

  const session = await rpcCommand("session", {
    session_id: normalizedSessionId
  }, options);
  return isTwiccSession(session) ? session : null;
}

async function loadTwiccSession(
  sessionId: unknown,
  options: TwiccCommandOptions = {}
): Promise<TwiccSession | null> {
  const normalizedSessionId = normalizeText(sessionId);
  if (!normalizedSessionId) { return null; }
  const session = await runTwiccCommand("session", { session_id: normalizedSessionId },
    ["session", normalizedSessionId], options);
  return isTwiccSession(session) ? session : null;
}

function asSessionFlowLane(value: unknown): TwiccSessionFlowLane | "" {
  return value === "backlog" || value === "in_progress" || value === "done"
    ? value
    : "";
}

function getSessionFlowAnnotation(session: TwiccSession, key: string): unknown {
  const annotations = isRecord(session.annotations) ? session.annotations : {};
  const boatyard = isRecord(annotations.boatyard) ? annotations.boatyard : {};
  return boatyard[key] ?? annotations[`boatyard.${key}`];
}

function getAnnotatedSessionFlowLane(session: TwiccSession): TwiccSessionFlowLane | "" {
  const value = getSessionFlowAnnotation(session, TWICC_SESSION_FLOW_ANNOTATION);
  // Read old data correctly even when the separate startup migration could not run.
  return value === "testing" ? "done" : asSessionFlowLane(value);
}

function getAnnotatedSessionFlowOrder(session: TwiccSession): number | null {
  const value = getSessionFlowAnnotation(session, TWICC_SESSION_FLOW_ORDER_ANNOTATION);
  if (value === null || value === undefined || value === "") {
    return null;
  }
  const order = Number(value);
  return Number.isInteger(order) && order >= 0 ? order : null;
}

function getAnnotatedSessionFlowOrigin(session: TwiccSession): string {
  return String(getSessionFlowAnnotation(session, TWICC_SESSION_FLOW_ORIGIN_ANNOTATION) || "").trim();
}

function getSessionActivityTime(session: TwiccSession): number {
  const timestamps = [session.last_new_content_at, session.last_updated_at, session.created_at]
    .map((value) => Date.parse(String(value || "")))
    .filter(Number.isFinite);
  const mtime = Number(session.mtime);
  if (Number.isFinite(mtime)) {
    timestamps.push(mtime * 1000);
  }
  return timestamps.length ? Math.max(...timestamps) : 0;
}

function getSessionCreationTime(session: TwiccSession): number {
  const creationTime = Date.parse(String(session.created_at || ""));
  return Number.isFinite(creationTime) ? creationTime : 0;
}

function getSessionPlacementRank(item: TwiccOrderedSessionFlowItem): number {
  if (Number.isInteger(item.order)) {
    return 1;
  }
  // Boatyard-created sessions enter at the top. Direct TwiCC sessions retain
  // their bottom placement after their initially inferred lane is persisted.
  return item.isDirectTwiccSession ? 2 : 0;
}

function compareSessionFlowItems(
  left: TwiccOrderedSessionFlowItem,
  right: TwiccOrderedSessionFlowItem
): number {
  const laneDifference = TWICC_SESSION_FLOW_LANE_RANKS[left.lane]
    - TWICC_SESSION_FLOW_LANE_RANKS[right.lane];
  if (laneDifference) {
    return laneDifference;
  }

  const leftPlacement = getSessionPlacementRank(left);
  const rightPlacement = getSessionPlacementRank(right);
  if (leftPlacement !== rightPlacement) {
    return leftPlacement - rightPlacement;
  }
  if (leftPlacement === 1) {
    return Number(left.order) - Number(right.order) || left.id.localeCompare(right.id);
  }
  if (leftPlacement === 0) {
    return right.creationTime - left.creationTime || right.id.localeCompare(left.id);
  }
  return left.creationTime - right.creationTime || left.id.localeCompare(right.id);
}

function placeSpawnedSessionsAfterParents(
  items: TwiccOrderedSessionFlowItem[]
): TwiccOrderedSessionFlowItem[] {
  const itemById = new Map(items.map((item) => [item.id, item]));
  const childrenByParentId = new Map<string, TwiccOrderedSessionFlowItem[]>();
  const automaticallyPlacedIds = new Set<string>();

  for (const item of items) {
    if (!item.spawnedBy || Number.isInteger(item.order)) {
      continue;
    }
    const parent = itemById.get(item.spawnedBy);
    if (!parent || parent.id === item.id || parent.lane !== item.lane) {
      continue;
    }
    const children = childrenByParentId.get(parent.id) || [];
    children.push(item);
    childrenByParentId.set(parent.id, children);
    automaticallyPlacedIds.add(item.id);
  }

  for (const children of childrenByParentId.values()) {
    children.sort((left, right) => (
      right.creationTime - left.creationTime || right.id.localeCompare(left.id)
    ));
  }

  const placedItems: TwiccOrderedSessionFlowItem[] = [];
  const placedIds = new Set<string>();
  function appendItemAndChildren(item: TwiccOrderedSessionFlowItem): void {
    if (placedIds.has(item.id)) {
      return;
    }
    placedIds.add(item.id);
    placedItems.push(item);
    for (const child of childrenByParentId.get(item.id) || []) {
      appendItemAndChildren(child);
    }
  }

  for (const item of items) {
    if (!automaticallyPlacedIds.has(item.id)) {
      appendItemAndChildren(item);
    }
  }
  // A malformed cycle must not hide sessions from the board.
  for (const item of items) {
    appendItemAndChildren(item);
  }
  return placedItems;
}

function hasOpenSessionRun(session: TwiccSession): boolean {
  const startedAt = Date.parse(String(session.last_started_at || ""));
  const stoppedAt = Date.parse(String(session.last_stopped_at || ""));
  return Number.isFinite(startedAt)
    && (!Number.isFinite(stoppedAt) || startedAt > stoppedAt);
}

function getTwiccSessionFlow(
  sessions: unknown,
  processes: unknown,
  newSessionPosition: unknown = "top"
): TwiccSessionFlowItem[] {
  const processBySessionId = new Map(
    (Array.isArray(processes) ? processes : [])
      .filter(isTwiccProcess)
      .map((process) => [String(process.session_id || "").trim(), process] as const)
      .filter(([sessionId]) => sessionId)
  );
  const activeStates = new Set(["assistant_turn", "awaiting_user_input", "starting"]);

  const orderedSessions = (Array.isArray(sessions) ? sessions : [])
    .filter(isTwiccSession)
    .filter((session) => session.archived !== true && session.hidden !== true)
    .map((session) => {
      const sessionId = String(session.id || "").trim();
      const process = processBySessionId.get(sessionId);
      const processState = String(process?.state || "").trim();
      const annotatedLane = getAnnotatedSessionFlowLane(session);
      const annotatedOrigin = getAnnotatedSessionFlowOrigin(session);
      const activityTime = getSessionActivityTime(session);
      const lane = annotatedLane
        || (activeStates.has(processState) || hasOpenSessionRun(session)
          ? "in_progress"
          : session.pinned
            ? "backlog"
            : "done");

      return {
        branch: String(session.git_branch || "").trim(),
        contextUsage: Number(session.context_usage) || 0,
        id: sessionId,
        lane,
        lastActivityAt: activityTime ? new Date(activityTime).toISOString() : "",
        order: getAnnotatedSessionFlowOrder(session),
        processState,
        processStateChangedAt: String(process?.last_state_change_at || "").trim(),
        provider: String(session.provider || "").trim(),
        ...(session.stale === true ? { stale: true } : {}),
        title: String(session.title || "Untitled session").trim() || "Untitled session",
        totalCost: Number(session.total_cost) || 0,
        userMessageCount: Number(session.user_message_count) || 0,
        activityTime,
        creationTime: getSessionCreationTime(session),
        isDirectTwiccSession: !annotatedLane || annotatedOrigin === TWICC_SESSION_FLOW_TWICC_ORIGIN,
        spawnedBy: String(session.spawned_by || "").trim()
      };
    })
    .sort((left, right) => {
      if (left.lane === "in_progress" && right.lane === "in_progress") {
        const leftOrdered = Number.isInteger(left.order);
        const rightOrdered = Number.isInteger(right.order);
        const bottom = newSessionPosition === "bottom";
        if (leftOrdered !== rightOrdered) {
          return leftOrdered ? (bottom ? -1 : 1) : (bottom ? 1 : -1);
        }
        if (!leftOrdered) {
          const comparison = left.creationTime - right.creationTime || left.id.localeCompare(right.id);
          return bottom ? comparison : -comparison;
        }
      }
      return compareSessionFlowItems(left, right);
    });

  return placeSpawnedSessionsAfterParents(orderedSessions)
    .map(({
      activityTime: _activityTime,
      creationTime: _creationTime,
      isDirectTwiccSession: _isDirectTwiccSession,
      spawnedBy: _spawnedBy,
      ...session
    }) => session);
}

// Only an explicit option rejection permits a legacy retry. Network, authorization,
// malformed responses and server failures must remain failures on the same instance.
function isUnsupportedTwiccOption(error: unknown, names: string[]): boolean {
  const detail = error as { code?: unknown; exitCode?: unknown; message?: unknown; stderr?: unknown; unsupportedFields?: string[] };
  if (detail?.unsupportedFields?.length) {
    return detail.unsupportedFields.every((field) => names.includes(field));
  }
  if (detail?.exitCode !== 2 && detail?.code !== 2) { return false; }
  const message = String(detail.stderr || detail.message || "");
  const rejected = /(?:no such option|unknown (?:option|argument|parameter)|unsupported (?:option|parameter))\s*:?\s*['"]?(?:--)?([a-z][\w-]*)/i.exec(message);
  return !!rejected && names.includes(rejected[1]);
}

// Strict paginated reads are shared by the board, MCP tools and startup migration.
// Explicit limits work before and after the API switch; accept both response shapes.
async function readTwiccRows(
  command: "sessions" | "processes" | "projects",
  filters: { project?: string; includeArchived?: boolean; includeHidden?: boolean; active?: boolean },
  options: TwiccCommandOptions,
  rpcOnly = false,
  strictSnapshot = false
): Promise<Record<string, unknown>[]> {
  const rows: Record<string, unknown>[] = [];
  const seen = new Set<string>();
  let expectedTotal: number | undefined;
  let full = command === "sessions";
  for (let offset = 0; ;) {
    const body: Record<string, unknown> = { limit: 1000 };
    const args: string[] = [command];
    if (filters.project) {
      body.project = filters.project;
      args.push("--project", filters.project);
    }
    args.push("--limit", "1000");
    if (offset) { body.offset = offset; args.push("--offset", String(offset)); }
    if (filters.includeArchived) { body.include_archived = true; args.push("--include-archived"); }
    if (filters.includeHidden) { body.include_hidden = true; args.push("--include-hidden"); }
    if (filters.active) { body.active = true; args.push("--active"); }
    if (full) { body.full = true; args.push("--full"); }
    let result: unknown;
    try {
      result = rpcOnly
        ? await rpcCommand(command, body, options)
        : await runTwiccCommand(command, body, args, options);
    } catch (error) {
      if (full && !filters.active && isUnsupportedTwiccOption(error, ["full"])) {
        full = false;
        continue;
      }
      throw error;
    }
    const page = Array.isArray(result) ? result : isRecord(result) ? result.items : null;
    if (!Array.isArray(page) || !page.every(isRecord)) {
      if (strictSnapshot) { throw snapshotError("INCOMPLETE_SNAPSHOT"); }
      throw new Error(`TwiCC returned an invalid ${command} list.`);
    }
    if (strictSnapshot) {
      for (const row of page) {
        if (typeof row.id !== "string" || !row.id.trim() || row.id !== row.id.trim() || seen.has(row.id)) {
          throw snapshotError("INCOMPLETE_SNAPSHOT");
        }
        seen.add(row.id);
      }
    }
    rows.push(...page);
    if (!Array.isArray(result)) {
      const pagination = isRecord(result) && isRecord(result.pagination) ? result.pagination : null;
      if (!pagination || typeof pagination.has_more !== "boolean" || pagination.offset !== offset
          || !Number.isInteger(pagination.limit) || Number(pagination.limit) <= 0) {
        if (strictSnapshot) { throw snapshotError("INCOMPLETE_SNAPSHOT"); }
        throw new Error(`TwiCC returned invalid ${command} pagination.`);
      }
      if (strictSnapshot) {
        if (page.length > Number(pagination.limit)) { throw snapshotError("INCOMPLETE_SNAPSHOT"); }
        if (pagination.total !== undefined) {
          if (!Number.isSafeInteger(pagination.total) || Number(pagination.total) < rows.length
              || (expectedTotal !== undefined && expectedTotal !== pagination.total)) {
            throw snapshotError("INCOMPLETE_SNAPSHOT");
          }
          expectedTotal = Number(pagination.total);
          if (pagination.has_more && rows.length >= expectedTotal) { throw snapshotError("INCOMPLETE_SNAPSHOT"); }
        }
        if (!pagination.has_more && expectedTotal !== undefined && rows.length !== expectedTotal) {
          throw snapshotError("INCOMPLETE_SNAPSHOT");
        }
      }
      if (!pagination.has_more) { return rows; }
      if (!page.length) {
        if (strictSnapshot) { throw snapshotError("INCOMPLETE_SNAPSHOT"); }
        throw new Error(`TwiCC returned an empty ${command} page with more results pending.`);
      }
    } else {
      if (strictSnapshot && page.length > 1000) { throw snapshotError("INCOMPLETE_SNAPSHOT"); }
      if (page.length < 1000) { return rows; }
    }
    offset += page.length;
  }
}

export async function resolveTwiccSession(sessionId: unknown, options: TwiccCommandOptions = {}) {
  const id = normalizeText(sessionId);
  if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,199}$/.test(id)) {
    throw Object.assign(new Error("Enter a valid TwiCC session ID (letters, digits, hyphens or underscores)."), { code: "INVALID_SESSION_ID" });
  }
  let baseUrl: URL;
  try {
    baseUrl = new URL(normalizeBaseUrl(options.globalConfig?.twiccBaseUrl));
    if (!["http:", "https:"].includes(baseUrl.protocol) || baseUrl.username || baseUrl.password) {
      throw new Error("Invalid base URL");
    }
  } catch {
    throw Object.assign(new Error("Configure an HTTP(S) TwiCC base URL without credentials."), { code: "TWICC_INVALID_CONFIGURATION" });
  }
  let session: unknown;
  try {
    session = await runTwiccCommand("session", { session_id: id }, ["session", id], options);
  } catch (error) {
    const message = normalizeCommandError(error, "TwiCC unavailable");
    const denied = /401|403|permission|forbidden|unauthorized|rejected/i.test(message);
    const missing = /404|not found|does not exist|unknown session/i.test(message);
    throw Object.assign(new Error(denied
      ? "TwiCC denied access. Check the API token and session permissions in TwiCC."
      : missing ? "TwiCC session not found. Check the ID and configured TwiCC instance."
        : "TwiCC is unavailable. Check its service and Boatyard TwiCC settings, then retry; other panes remain usable."),
    { code: denied ? "TWICC_PERMISSION_DENIED" : missing ? "TWICC_SESSION_NOT_FOUND" : "TWICC_UNAVAILABLE" });
  }
  if (session === null) {
    throw Object.assign(new Error("TwiCC session not found. Check the ID and configured instance."), { code: "TWICC_SESSION_NOT_FOUND" });
  }
  if (!isTwiccSession(session) || session.id !== id || !session.project_id) {
    throw Object.assign(new Error("TwiCC returned incomplete session metadata. Open the session manually in TwiCC."), { code: "TWICC_INVALID_RESPONSE" });
  }
  const url = buildTwiccSessionUrl(session.project_id, id, baseUrl.toString());
  let processState = "unknown";
  let warning: string | null = null;
  try {
    const process = Object.hasOwn(session, "process")
      ? sessionProcess(session as Record<string, unknown>)
      : (await readTwiccRows("processes", { includeHidden: true }, options)).find((row) => row.session_id === id);
    processState = process ? String(process.state || "unknown") : "stopped";
  } catch {
    warning = "Live process state is unavailable; check the conversation in TwiCC.";
  }
  return {
    sessionId: id, projectId: session.project_id, title: session.title || id,
    url, processState, warning,
    requiresUserAction: processState === "awaiting_user_input",
    guidance: "The TwiCC pane displays the conversation and latest messages. Complete login, permission prompts and pending user input there."
  };
}

async function runTwiccCommand(
  command: string,
  body: Record<string, unknown>,
  args: string[],
  options: TwiccCommandOptions
): Promise<unknown> {
  // Never silently target the local instance when a configured server fails.
  if (shouldUseRpc(options)) { return rpcCommand(command, body, options); }
  if (!options.execFileAsync) { throw new Error("TwiCC command runner is required."); }
  try {
    const { stdout } = await options.execFileAsync("twicc", args, {
      timeout: 30000, windowsHide: true, maxBuffer: TWICC_COMMAND_MAX_BUFFER
    });
    return JSON.parse(String(stdout || "null"));
  } catch (error) {
    if (command === "update-session/annotations") {
      const detail = error as { stdout?: unknown; code?: unknown };
      let result: unknown;
      try { result = JSON.parse(String(detail?.stdout || "null")); } catch { /* An unreadable receipt remains unknown. */ }
      if ([1, 3].includes(Number(detail?.code)) && isRecord(result)
          && ["rejected", "validation_error"].includes(String(result.status))) {
        throw sessionUpdateError(result, "TwiCC rejected the session update.");
      }
    }
    throw error;
  }
}

async function migrateTwiccSessionFlowLanes(options: TwiccCommandOptions = {}) {
  const sessions = await readTwiccRows("sessions", { includeArchived: true, includeHidden: true }, options);
  const results: Array<{ sessionId: string; status: string; error?: string }> = [];
  for (const session of sessions.filter(isTwiccSession)) {
    const annotations = isRecord(session.annotations) ? session.annotations : {};
    const nested = isRecord(annotations.boatyard) ? annotations.boatyard : {};
    const operations: string[] = [];
    if (nested.sessionFlowLane === "testing") {
      operations.push("set:boatyard.sessionFlowLane=done");
    }
    // Older Boatyard versions also accepted a literal dotted top-level key.
    if (annotations["boatyard.sessionFlowLane"] === "testing") {
      if (!asSessionFlowLane(nested.sessionFlowLane) && nested.sessionFlowLane !== "testing") {
        operations.push("set:boatyard.sessionFlowLane=done");
      }
      // The annotation command cannot address a literal dotted key. The canonical
      // nested value takes precedence; preserve the old key and unrelated metadata.
    }
    if (!operations.length) { continue; }
    const sessionId = String(session.id);
    try {
      const result = await runTwiccCommand("update-session/annotations", {
        session_id: sessionId, operations
      }, ["update-session", sessionId, "annotations", ...operations], options);
      requireTwiccUpdate(result);
      results.push({ sessionId, status: "updated" });
    } catch (error) {
      results.push({ sessionId, status: "failed", error: error instanceof Error ? error.message : String(error) });
    }
  }
  return { results, allSucceeded: results.every((result) => result.status === "updated") };
}

function sessionUpdateError(result: unknown, fallback: string): Error & { mutationRejected: boolean } {
  const receipt = isRecord(result) ? result : {};
  const details = Array.isArray(receipt.errors)
    ? receipt.errors.filter(isRecord).map((error) => [error.code, error.message].filter(Boolean).join(": ")).filter(Boolean)
    : [];
  return Object.assign(new Error(details.length ? `${fallback} ${details.join("; ")}` : fallback), {
    mutationRejected: ["rejected", "validation_error"].includes(String(receipt.status))
  });
}

function requireTwiccUpdate(result: unknown): void {
  if (!isRecord(result) || !["updated", "noop"].includes(String(result.status))) {
    throw sessionUpdateError(result, "TwiCC did not confirm the session update.");
  }
}

async function loadTwiccSessionFlow(
  project: unknown,
  options: TwiccCommandOptions = {}
): Promise<TwiccSessionFlowItem[]> {
  if (!normalizeText(project)) { throw new Error("TwiCC project reference is required."); }
  const sessions = await loadTwiccSessions(project, options);
  const processes = sessions.every((session) => Object.hasOwn(session, "process"))
    ? sessions.map((session) => sessionProcess(session as Record<string, unknown>)).filter((process) => process !== null)
    : await readTwiccRows("processes", { includeHidden: true }, options);
  return getTwiccSessionFlow(sessions, processes, options.globalConfig?.twiccSessionFlowNewSessionPosition);
}

function snapshotError(code: string): Error & { code: string } {
  return Object.assign(new Error("TwiCC could not provide a complete, stable Kanban snapshot."), { code });
}

// Sort object keys recursively; raw annotation values can themselves be JSON objects.
function canonicalSnapshotValue(value: unknown): unknown {
  if (Array.isArray(value)) { return value.map(canonicalSnapshotValue); }
  if (isRecord(value)) {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonicalSnapshotValue(value[key])]));
  }
  return value;
}

function snapshotToken(value: unknown): string {
  return `obs1:${createHash("sha256").update(JSON.stringify(canonicalSnapshotValue(value))).digest("hex")}`;
}

function rawAnnotationState(session: TwiccSession): unknown[] {
  const annotations = isRecord(session.annotations) ? session.annotations : {};
  const nested = isRecord(annotations.boatyard) ? annotations.boatyard : {};
  return [TWICC_SESSION_FLOW_ANNOTATION, TWICC_SESSION_FLOW_ORDER_ANNOTATION, TWICC_SESSION_FLOW_ORIGIN_ANNOTATION]
    .map((key) => [
      Object.hasOwn(nested, key), nested[key] ?? null,
      Object.hasOwn(annotations, `boatyard.${key}`), annotations[`boatyard.${key}`] ?? null
    ]);
}

async function collectTwiccSessionFlowSnapshot(project: string, boatyardProjectId: string, options: TwiccCommandOptions) {
  const projects = await readTwiccRows("projects", { includeArchived: true }, options, false, true);
  const matches = projects.filter((row) => row.id === project || row.id === `-${project}`
    || (path.isAbsolute(project) && typeof row.directory === "string"
      && normalizePathForMatch(row.directory) === normalizePathForMatch(project)));
  if (matches.length !== 1) { throw snapshotError("INVALID_SCOPE"); }
  const root = matches[0];
  if (Object.hasOwn(root, "worktrees") && !Array.isArray(root.worktrees)) { throw snapshotError("INCOMPLETE_SNAPSHOT"); }
  const scopeProjects = projects.filter((row) => row.id === root.id || row.worktree_of === root.id);
  // Older project responses may list worktrees on the parent instead of children.
  if (Array.isArray(root.worktrees)) {
    for (const id of root.worktrees) {
      const child = projects.find((row) => row.id === id);
      if (!child) { throw snapshotError("INCOMPLETE_SNAPSHOT"); }
      if (!scopeProjects.includes(child)) { scopeProjects.push(child); }
    }
  }
  const scopeIds = new Set(scopeProjects.map((row) => String(row.id)));
  const rows = await readTwiccRows("sessions", { project: String(root.id) }, options, false, true);
  for (const row of rows) {
    if (typeof row.project_id !== "string" || !scopeIds.has(row.project_id)) { throw snapshotError("INVALID_SCOPE"); }
    if (Object.hasOwn(row, "annotations") && !isRecord(row.annotations)) { throw snapshotError("INCOMPLETE_SNAPSHOT"); }
    if (Object.hasOwn(row, "process") && row.process !== null
        && (!isRecord(row.process) || typeof row.process.state !== "string")) { throw snapshotError("INCOMPLETE_SNAPSHOT"); }
    for (const flag of ["hidden", "archived"] as const) {
      if (Object.hasOwn(row, flag) && typeof row[flag] !== "boolean") { throw snapshotError("INCOMPLETE_SNAPSHOT"); }
    }
  }
  const sessions = rows as TwiccSession[];
  const processes = sessions.every((session) => Object.hasOwn(session, "process"))
    ? rows.map(sessionProcess).filter((process) => process !== null)
    : await readTwiccRows("processes", { includeHidden: true }, options);
  const flow = getTwiccSessionFlow(sessions, processes, options.globalConfig?.twiccSessionFlowNewSessionPosition);
  const byId = new Map(sessions.map((session) => [session.id, session]));
  const scope = [
    shouldUseRpc(options) ? "rpc" : "local_cli", normalizeBaseUrl(options.globalConfig?.twiccBaseUrl),
    boatyardProjectId, project, String(root.id),
    scopeProjects.map((row) => [row.id, row.worktree_of ?? null]).sort((a, b) => String(a[0]).localeCompare(String(b[0])))
  ];
  const projection = flow.map((item) => {
    const session = byId.get(item.id)!;
    return [item.id, session.project_id, item.lane, item.order, rawAnnotationState(session),
      session.created_at ?? null, session.spawned_by ?? null];
  });
  return {
    flow,
    boardToken: snapshotToken(["boatyard.twicc.kanban", 1, scope, "board", projection]),
    laneTokens: Object.fromEntries((Object.keys(TWICC_SESSION_FLOW_LANE_RANKS) as TwiccSessionFlowLane[])
      .map((lane) => [lane, snapshotToken(["boatyard.twicc.kanban", 1, scope, lane,
        projection.filter((row) => row[2] === lane)])])) as Record<TwiccSessionFlowLane, string>
  };
}

async function loadTwiccSessionFlowSnapshot(project: string, boatyardProjectId: string, options: TwiccCommandOptions = {}) {
  // Two complete observations detect visible collection races, including offset-page
  // drift. Neither observation locks TwiCC or proves an atomic backend snapshot.
  const first = await collectTwiccSessionFlowSnapshot(project, boatyardProjectId, options);
  const second = await collectTwiccSessionFlowSnapshot(project, boatyardProjectId, options);
  if (first.boardToken !== second.boardToken) { throw snapshotError("SNAPSHOT_CHANGED"); }
  return second;
}

async function updateTwiccSessionTitleFromRpc(
  sessionId: string,
  title: string,
  options: TwiccCommandOptions = {}
): Promise<unknown> {
  return rpcCommand("update-session/title", {
    session_id: sessionId,
    title
  }, options);
}

async function updateTwiccSessionTitle(
  sessionId: unknown,
  title: unknown,
  { execFileAsync, ...options }: TwiccCommandOptions = {}
): Promise<unknown> {
  const normalizedSessionId = normalizeText(sessionId);
  const normalizedTitle = normalizeText(title);
  if (!normalizedSessionId) {
    throw new Error("TwiCC session id is required.");
  }
  if (!normalizedTitle) {
    throw new Error("TwiCC session title is required.");
  }
  if (normalizedTitle.length > 200) {
    throw new Error("TwiCC session title must be 200 characters or fewer.");
  }

  if (shouldUseRpc(options)) {
    try {
      return await updateTwiccSessionTitleFromRpc(normalizedSessionId, normalizedTitle, options);
    } catch {
      // Setting the same title repeatedly is safe, so a local fallback is allowed.
    }
  }

  if (typeof execFileAsync !== "function") {
    throw new Error("TwiCC command runner is required.");
  }

  const { stdout } = await execFileAsync("twicc", [
    "update-session",
    normalizedSessionId,
    "title",
    normalizedTitle
  ], {
    timeout: 30000,
    windowsHide: true
  });
  return JSON.parse(String(stdout || "null"));
}

async function updateTwiccSessionFlowLaneFromRpc(
  sessionId: string,
  lane: TwiccSessionFlowLane,
  options: TwiccCommandOptions = {}
): Promise<unknown> {
  return rpcCommand("update-session/annotations", {
    session_id: sessionId,
    operations: [`set:boatyard.${TWICC_SESSION_FLOW_ANNOTATION}=${lane}`]
  }, options);
}

async function updateTwiccSessionFlowLane(
  sessionId: unknown,
  lane: unknown,
  options: TwiccCommandOptions = {}
): Promise<unknown> {
  const normalizedSessionId = normalizeText(sessionId);
  const normalizedLane = asSessionFlowLane(lane);
  if (!normalizedSessionId) { throw new Error("TwiCC session id is required."); }
  if (!normalizedLane) { throw new Error(`Invalid TwiCC session flow lane: ${String(lane)}`); }
  const operations = [`set:boatyard.${TWICC_SESSION_FLOW_ANNOTATION}=${normalizedLane}`];
  const result = await runTwiccCommand("update-session/annotations", {
    session_id: normalizedSessionId, operations
  }, ["update-session", normalizedSessionId, "annotations", ...operations], options);
  requireTwiccUpdate(result);
  return result;
}

async function updateTwiccSessionFlowPositionFromRpc(
  sessionId: string,
  lane: TwiccSessionFlowLane,
  order: number,
  options: TwiccCommandOptions = {}
): Promise<unknown> {
  return rpcCommand("update-session/annotations", {
    session_id: sessionId,
    operations: [
      `set:boatyard.${TWICC_SESSION_FLOW_ANNOTATION}=${lane}`,
      `set:boatyard.${TWICC_SESSION_FLOW_ORDER_ANNOTATION}=${order}`
    ]
  }, options);
}

async function updateTwiccSessionFlowPosition(
  sessionId: unknown,
  lane: unknown,
  order: unknown,
  options: TwiccCommandOptions = {}
): Promise<unknown> {
  const normalizedSessionId = normalizeText(sessionId);
  const normalizedLane = asSessionFlowLane(lane);
  if (!normalizedSessionId) { throw new Error("TwiCC session id is required."); }
  if (!normalizedLane) { throw new Error(`Invalid TwiCC session flow lane: ${String(lane)}`); }
  if (!Number.isSafeInteger(order) || Number(order) < 0) {
    throw new Error(`Invalid TwiCC session flow order: ${String(order)}`);
  }
  const operations = [
    `set:boatyard.${TWICC_SESSION_FLOW_ANNOTATION}=${normalizedLane}`,
    `set:boatyard.${TWICC_SESSION_FLOW_ORDER_ANNOTATION}=${order}`
  ];
  const result = await runTwiccCommand("update-session/annotations", {
    session_id: normalizedSessionId, operations
  }, ["update-session", normalizedSessionId, "annotations", ...operations], options);
  requireTwiccUpdate(result);
  return result;
}

async function reorderTwiccSessionFlow(
  sessionIds: unknown,
  lane: unknown,
  options: TwiccCommandOptions = {}
): Promise<{ lane: TwiccSessionFlowLane; sessionIds: string[] }> {
  const normalizedLane = asSessionFlowLane(lane);
  if (!normalizedLane) {
    throw new Error(`Invalid TwiCC session flow lane: ${String(lane || "")}`);
  }
  if (!Array.isArray(sessionIds)) {
    throw new Error("Ordered TwiCC session ids are required.");
  }
  const normalizedSessionIds = sessionIds.map((sessionId) => String(sessionId || "").trim());
  if (
    normalizedSessionIds.some((sessionId) => !sessionId)
    || new Set(normalizedSessionIds).size !== normalizedSessionIds.length
  ) {
    throw new Error("Ordered TwiCC session ids must be non-empty and unique.");
  }

  if (!normalizedSessionIds.length) { return { lane: normalizedLane, sessionIds: [] }; }
  // Inspect the entire plan before writing: sessions removed from the board
  // must not cause a predictable partial save; unchanged positions need no update.
  const snapshot = await runTwiccCommand("sessions/get", { session_ids: normalizedSessionIds },
    ["sessions", "get", ...normalizedSessionIds], options);
  if (!isRecord(snapshot) || !Array.isArray(snapshot.items)) {
    throw new Error("TwiCC did not return the sessions needed to check the move. No updates were sent.");
  }
  const sessionsById = new Map(snapshot.items.filter(isTwiccSession).map((session) => [session.id, session]));
  const updates: Array<{ sessionId: string; title: string; order: number }> = [];
  for (const [order, sessionId] of normalizedSessionIds.entries()) {
    const session = sessionsById.get(sessionId);
    if (!session || session.known === false || session.archived === true || session.hidden === true) {
      throw new Error(`Session ${sessionId} is no longer available on the board. No updates were sent; refresh and try again.`);
    }
    if (getAnnotatedSessionFlowLane(session) === normalizedLane && getAnnotatedSessionFlowOrder(session) === order) {
      continue;
    }
    const title = session.title || sessionId;
    updates.push({ sessionId, title, order });
  }
  for (const { sessionId, title, order } of updates) {
    try {
      await updateTwiccSessionFlowPosition(sessionId, normalizedLane, order, options);
    } catch (error) {
      throw Object.assign(new Error(`Session "${title}" (${sessionId}): ${error instanceof Error ? error.message : String(error)}`), {
        mutationRejected: isRecord(error) && error.mutationRejected === true
      });
    }
  }

  return {
    lane: normalizedLane,
    sessionIds: normalizedSessionIds
  };
}

async function archiveTwiccSessionFromRpc(
  sessionId: string,
  options: TwiccCommandOptions = {}
): Promise<unknown> {
  return rpcCommand("update-session/archive", {
    session_id: sessionId
  }, options);
}

async function archiveTwiccSession(
  sessionId: unknown,
  { execFileAsync, ...options }: TwiccCommandOptions = {}
): Promise<unknown> {
  const normalizedSessionId = String(sessionId || "").trim();
  if (!normalizedSessionId) {
    throw new Error("TwiCC session id is required.");
  }

  if (shouldUseRpc(options)) {
    try {
      return await archiveTwiccSessionFromRpc(normalizedSessionId, options);
    } catch {
      // Archiving is idempotent, so a local fallback is safe.
    }
  }

  if (typeof execFileAsync !== "function") {
    throw new Error("TwiCC command runner is required.");
  }

  const { stdout } = await execFileAsync("twicc", [
    "update-session",
    normalizedSessionId,
    "archive"
  ], {
    timeout: 30000,
    windowsHide: true
  });
  return JSON.parse(String(stdout || "null"));
}

function normalizeCreatedSession(value: unknown, title: string): TwiccCreatedSession {
  const source = isRecord(value) ? value : {};
  const sessionId = normalizeText(source.session_id || source.sessionId);
  if (!sessionId) {
    throw new Error("TwiCC did not return the created session id.");
  }

  return {
    projectId: normalizeText(source.project_id || source.projectId),
    provider: normalizeText(source.provider),
    sessionId,
    status: normalizeText(source.status) || "created",
    title: normalizeText(source.title) || title
  };
}

function deriveSessionTitle(prompt: string): string {
  return prompt.split(/\s+/).slice(0, 7).join(" ").slice(0, 200);
}

function normalizeSessionAttachments(value: unknown): string[] {
  if (value === undefined || value === null) {
    return [];
  }
  if (!Array.isArray(value)) {
    throw new Error("Session attachments must be an array.");
  }
  if (value.length > 100) {
    throw new Error("A TwiCC session can have at most 100 attachments.");
  }
  return value.map((attachment, index) => {
    if (typeof attachment !== "string" || !/^data:image\/(gif|jpeg|png|webp);base64,[a-z0-9+/]*={0,2}$/i.test(attachment)) {
      throw new Error(`Session attachment ${index + 1} must be a pasted PNG, JPEG, GIF, or WebP image.`);
    }
    return attachment;
  });
}

function getAttachmentExtension(dataUrl: string): string {
  const mimeType = dataUrl.slice(5, dataUrl.indexOf(";base64")).toLowerCase();
  return {
    "image/gif": "gif",
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp"
  }[mimeType] || "png";
}

async function materializeSessionAttachments(attachments: string[]): Promise<{ directory: string; paths: string[] }> {
  if (!attachments.length) {
    return { directory: "", paths: [] };
  }
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "boatyard-twicc-attachments-"));
  try {
    const paths = await Promise.all(attachments.map(async (attachment, index) => {
      const filePath = path.join(directory, `pasted-image-${index + 1}.${getAttachmentExtension(attachment)}`);
      const base64 = attachment.slice(attachment.indexOf(",") + 1);
      await fs.writeFile(filePath, Buffer.from(base64, "base64"));
      return filePath;
    }));
    return { directory, paths };
  } catch (error) {
    await fs.rm(directory, { force: true, recursive: true });
    throw error;
  }
}

function normalizeSessionCreationInput(input: TwiccSessionCreationInput = {}) {
  const attachments = normalizeSessionAttachments(input.attachments);
  const project = normalizeText(input.project);
  const prompt = normalizeText(input.prompt);
  const title = normalizeText(input.title) || deriveSessionTitle(prompt);
  const requestedSessionFlowLane = normalizeText(input.sessionFlowLane);
  const sessionFlowLane = asSessionFlowLane(requestedSessionFlowLane);
  const worktreeBranch = normalizeText(input.worktreeBranch);
  const worktreePath = normalizeText(input.worktreePath);
  const worktreeStartFrom = normalizeText(input.worktreeStartFrom);

  if (!project) {
    throw new Error("TwiCC project is required.");
  }
  if (!prompt) {
    throw new Error("Session prompt is required.");
  }
  if (requestedSessionFlowLane && !sessionFlowLane) {
    throw new Error(`Invalid TwiCC session flow lane: ${requestedSessionFlowLane}`);
  }
  if (worktreeBranch && !worktreePath) {
    throw new Error("Worktree path is required for a new worktree.");
  }
  if (worktreeStartFrom && !worktreeBranch) {
    throw new Error("Worktree start ref requires a new worktree branch.");
  }

  return {
    attachments,
    project,
    prompt,
    sessionFlowLane,
    title,
    worktreeBranch,
    worktreePath,
    worktreeStartFrom
  };
}

async function createTwiccSessionFromRpc(
  input: TwiccSessionCreationInput,
  options: TwiccCommandOptions = {}
): Promise<TwiccCreatedSession> {
  const normalized = normalizeSessionCreationInput(input);
  const body: Record<string, unknown> = {
    project: normalized.project,
    prompt: normalized.prompt,
    title: normalized.title
  };
  if (normalized.attachments.length) {
    body.attach = normalized.attachments;
  }
  if (normalized.sessionFlowLane) {
    body.annotation = [`boatyard.${TWICC_SESSION_FLOW_ANNOTATION}=${normalized.sessionFlowLane}`];
  }
  if (normalized.worktreeBranch) {
    body.worktree_branch = normalized.worktreeBranch;
    body.worktree_path = normalized.worktreePath;
    if (normalized.worktreeStartFrom) {
      body.worktree_start_from = normalized.worktreeStartFrom;
    }
  } else if (normalized.worktreePath) {
    body.worktree_path = normalized.worktreePath;
  }

  return normalizeCreatedSession(await rpcCommand("create-session", body, options), normalized.title);
}

async function createTwiccSession(
  input: TwiccSessionCreationInput,
  { execFileAsync, ...options }: TwiccCommandOptions = {}
): Promise<TwiccCreatedSession> {
  const normalized = normalizeSessionCreationInput(input);
  if (shouldUseRpc(options)) {
    // Session creation is not idempotent. Never retry through the CLI after an
    // ambiguous RPC failure, because that could create a duplicate session.
    return createTwiccSessionFromRpc(normalized, options);
  }
  if (typeof execFileAsync !== "function") {
    throw new Error("TwiCC command runner is required.");
  }

  const args = [
    "create-session",
    "--title",
    normalized.title,
    "--project",
    normalized.project
  ];
  if (normalized.sessionFlowLane) {
    args.push(
      "--annotation",
      `boatyard.${TWICC_SESSION_FLOW_ANNOTATION}=${normalized.sessionFlowLane}`
    );
  }
  if (normalized.worktreeBranch) {
    args.push("--worktree-branch", normalized.worktreeBranch, "--worktree-path", normalized.worktreePath);
    if (normalized.worktreeStartFrom) {
      args.push("--worktree-start-from", normalized.worktreeStartFrom);
    }
  } else if (normalized.worktreePath) {
    args.push("--worktree-path", normalized.worktreePath);
  }
  const materializedAttachments = await materializeSessionAttachments(normalized.attachments);
  try {
    for (const attachmentPath of materializedAttachments.paths) {
      args.push("--attach", attachmentPath);
    }
    args.push("--", normalized.prompt);
    const { stdout } = await execFileAsync("twicc", args, {
      timeout: 120000,
      windowsHide: true
    });
    return normalizeCreatedSession(JSON.parse(String(stdout || "null")), normalized.title);
  } catch (error) {
    throw new Error(normalizeCommandError(error, "Could not create the TwiCC session."));
  } finally {
    if (materializedAttachments.directory) {
      await fs.rm(materializedAttachments.directory, { force: true, recursive: true }).catch(() => undefined);
    }
  }
}

async function loadGitSessionCreationOptions(
  sourcePath: unknown,
  { execFileAsync }: TwiccCommandOptions = {}
): Promise<GitSessionCreationOptions> {
  const source = normalizePathForMatch(sourcePath);
  if (!source) {
    throw new Error("Project source path is required.");
  }
  if (typeof execFileAsync !== "function") {
    throw new Error("Git command runner is required.");
  }

  try {
    const { stdout: rootOutput } = await execFileAsync("git", ["rev-parse", "--show-toplevel"], {
      cwd: source,
      timeout: 10000,
      windowsHide: true
    });
    const gitRoot = normalizePathForMatch(rootOutput);
    if (!gitRoot) {
      throw new Error("Project is not a Git repository.");
    }

    const [{ stdout: branchOutput }, { stdout: worktreeOutput }] = await Promise.all([
      execFileAsync("git", ["branch", "--format=%(refname:short)"], {
        cwd: gitRoot,
        timeout: 10000,
        windowsHide: true
      }),
      execFileAsync("git", ["worktree", "list", "--porcelain"], {
        cwd: gitRoot,
        timeout: 10000,
        windowsHide: true
      })
    ]);
    const allWorktrees = parseGitWorktrees(worktreeOutput);
    const checkedOut = new Set(allWorktrees.map((entry) => entry.branch).filter(Boolean));
    const currentPath = gitRoot;
    const currentBranch = allWorktrees.find((entry) => normalizePathForMatch(entry.path) === currentPath)?.branch || "";
    const branchNames = String(branchOutput || "")
      .split(/\r?\n/)
      .map(normalizeText)
      .filter(Boolean)
      .sort((left, right) => left === currentBranch ? -1 : right === currentBranch ? 1 : left.localeCompare(right));

    return {
      branches: branchNames.map((name) => ({ checkedOut: checkedOut.has(name), name })),
      defaultWorktreeBase: path.join(gitRoot, "worktrees"),
      gitRoot,
      worktrees: allWorktrees.filter((entry) => normalizePathForMatch(entry.path) !== currentPath)
    };
  } catch (error) {
    throw new Error(normalizeCommandError(error, "Could not inspect Git worktrees."));
  }
}

function normalizeTwiccProcessState(state: unknown): TwiccNormalizedProcessState | "" {
  if (state === "assistant_turn") {
    return "working";
  }

  if (state === "awaiting_user_input") {
    return "input";
  }

  if (state === "user_turn") {
    return "done";
  }

  return "";
}

function getTwiccProjectProcessStatuses(processes: unknown): TwiccProjectProcessStatuses {
  if (!Array.isArray(processes)) {
    return {};
  }

  const processList = processes.filter(isTwiccProcess);
  const priority = {
    input: 3,
    working: 2,
    done: 1
  };

  return processList.reduce<TwiccProjectProcessStatuses>((statuses, process) => {
    const projectId = String(process?.project_id || "").trim();
    const state = normalizeTwiccProcessState(process?.state);

    if (!projectId || !state) {
      return statuses;
    }

    const current = statuses[projectId] || {
      state,
      count: 0,
      sessions: []
    };
    current.count += 1;
    current.sessions.push({
      id: process.session_id || "",
      projectId,
      title: process.session_title || "",
      state,
      rawState: process.state || "",
      lastStateChangeAt: process.last_state_change_at || ""
    });

    if (priority[state] > priority[current.state]) {
      current.state = state;
    }

    statuses[projectId] = current;
    return statuses;
  }, {});
}

function mergeTwiccProjectProcessStatuses(statuses: Array<TwiccProjectProcessStatus | null | undefined> = []): TwiccProjectProcessStatus | null {
  const priority = {
    input: 3,
    working: 2,
    done: 1
  };
  const merged: {
    count: number;
    sessions: TwiccSessionStatus[];
    state: TwiccNormalizedProcessState | "";
  } = {
    state: "",
    count: 0,
    sessions: []
  };

  for (const status of statuses) {
    if (!status?.state) {
      continue;
    }

    merged.count += Number(status.count) || 0;
    merged.sessions.push(...(Array.isArray(status.sessions) ? status.sessions : []));

    if (!merged.state || priority[status.state] > priority[merged.state]) {
      merged.state = status.state;
    }
  }

  return merged.state
    ? {
        count: merged.count,
        sessions: merged.sessions,
        state: merged.state
      }
    : null;
}

function getRelatedTwiccProjectIds(twiccProject: TwiccProject | null | undefined, twiccProjects: TwiccProject[] = []): string[] {
  if (!twiccProject?.id) {
    return [];
  }

  const relatedIds = new Set([twiccProject.id]);
  for (const project of twiccProjects) {
    if (project?.id && project.worktree_of === twiccProject.id) {
      relatedIds.add(project.id);
    }
  }

  for (const worktreeId of Array.isArray(twiccProject.worktrees) ? twiccProject.worktrees : []) {
    relatedIds.add(worktreeId);
  }

  return [...relatedIds];
}

function aliasTwiccProjectProcessStatuses(
  statuses: TwiccProjectProcessStatuses = {},
  twiccProjects: TwiccProject[] = [],
  boatyardProjects: BoatyardProject[] = []
): TwiccProjectProcessStatuses {
  const aliased = { ...statuses };
  const projectList = Array.isArray(twiccProjects) ? twiccProjects : [];

  for (const twiccProject of projectList) {
    if (!twiccProject?.id || twiccProject.worktree_of) {
      continue;
    }

    const twiccStatus = mergeTwiccProjectProcessStatuses(
      getRelatedTwiccProjectIds(twiccProject, projectList).map((projectId) => statuses[projectId])
    );
    if (twiccStatus) {
      aliased[twiccProject.id] = twiccStatus;
    }
  }

  for (const project of Array.isArray(boatyardProjects) ? boatyardProjects : []) {
    const twiccProject = findTwiccProjectForPath(projectList, project?.sourcePath);
    const twiccStatus = twiccProject?.id ? aliased[twiccProject.id] : null;
    if (project?.id && twiccStatus && !aliased[project.id]) {
      aliased[project.id] = twiccStatus;
    }
  }

  return aliased;
}

function getConfiguredTwiccProjectId(
  projectId: unknown,
  projectPluginConfig: BoatyardProjectPluginConfig = {}
): string {
  const pluginConfig = projectPluginConfig[String(projectId || "")]?.["boatyard.twicc"];
  return getTwiccProjectIdFromUrl(isRecord(pluginConfig) ? pluginConfig.twiccProjectUrl : "");
}

function findBoatyardProjectForTwiccProject(
  twiccProjectId: string,
  twiccProjects: TwiccProject[],
  boatyardProjects: BoatyardProject[],
  projectPluginConfig: BoatyardProjectPluginConfig
): BoatyardProject | null {
  const configuredMatch = boatyardProjects.find((project) => (
    project.id && getConfiguredTwiccProjectId(project.id, projectPluginConfig) === twiccProjectId
  ));
  if (configuredMatch) {
    return configuredMatch;
  }

  const exactPathMatch = boatyardProjects.find((project) => {
    const match = findTwiccProjectMatchForPath(twiccProjects, project.sourcePath);
    return match?.matchType === "exact" && match.project?.id === twiccProjectId;
  });
  if (exactPathMatch) {
    return exactPathMatch;
  }

  return boatyardProjects.find((project) => (
    findTwiccProjectForPath(twiccProjects, project.sourcePath)?.id === twiccProjectId
  )) || null;
}

function findBoatyardProjectForTwiccProjectOrParent(
  twiccProjectId: string,
  twiccProjects: TwiccProject[],
  boatyardProjects: BoatyardProject[],
  projectPluginConfig: BoatyardProjectPluginConfig
): BoatyardProject | null {
  const directProject = findBoatyardProjectForTwiccProject(
    twiccProjectId,
    twiccProjects,
    boatyardProjects,
    projectPluginConfig
  );
  if (directProject) {
    return directProject;
  }

  const twiccProject = twiccProjects.find((project) => project.id === twiccProjectId);
  return twiccProject?.worktree_of
    ? findBoatyardProjectForTwiccProject(
      twiccProject.worktree_of,
      twiccProjects,
      boatyardProjects,
      projectPluginConfig
    )
    : null;
}

function resolveTwiccSessionNavigationTarget(
  session: unknown,
  twiccProjects: unknown,
  boatyardProjects: unknown,
  projectPluginConfig: BoatyardProjectPluginConfig = {},
  baseUrl: unknown = DEFAULT_TWICC_BASE_URL,
  sourceTwiccProjectId: unknown = ""
): TwiccSessionNavigationTarget | null {
  const source = isRecord(session) ? session : {};
  const sessionId = normalizeText(source.session_id || source.id);
  const twiccProjectId = normalizeText(source.project_id);
  if (!sessionId || !twiccProjectId) {
    return null;
  }

  const twiccProjectList = Array.isArray(twiccProjects) ? twiccProjects.filter(isTwiccProject) : [];
  const boatyardProjectList = Array.isArray(boatyardProjects)
    ? boatyardProjects.filter((project): project is BoatyardProject => isRecord(project))
    : [];
  const boatyardProject = findBoatyardProjectForTwiccProjectOrParent(
    twiccProjectId,
    twiccProjectList,
    boatyardProjectList,
    projectPluginConfig
  );
  const normalizedSourceTwiccProjectId = normalizeText(sourceTwiccProjectId);
  const sourceBoatyardProject = normalizedSourceTwiccProjectId
    ? findBoatyardProjectForTwiccProjectOrParent(
      normalizedSourceTwiccProjectId,
      twiccProjectList,
      boatyardProjectList,
      projectPluginConfig
    )
    : null;
  const url = buildTwiccSessionUrl(twiccProjectId, sessionId, normalizeBaseUrl(baseUrl));
  if (!boatyardProject?.id || !url) {
    return null;
  }

  return {
    boatyardProjectId: boatyardProject.id,
    sessionId,
    ...(sourceBoatyardProject?.id ? { sourceBoatyardProjectId: sourceBoatyardProject.id } : {}),
    twiccProjectId,
    url
  };
}

async function loadTwiccProjectProcessStatuses(options: TwiccCommandOptions): Promise<TwiccProjectProcessStatuses> {
  return getTwiccProjectProcessStatuses(await loadTwiccProcesses(options));
}

async function inspectTwiccProject(sourcePath: unknown, options: TwiccCommandOptions): Promise<TwiccProjectInspection | null> {
  const projects = await loadTwiccProjects(options);
  return inspectTwiccProjectFromProjects(sourcePath, projects, options.globalConfig?.twiccBaseUrl);
}

function inspectTwiccProjectFromProjects(
  sourcePath: unknown,
  projects: unknown,
  baseUrl: unknown = DEFAULT_TWICC_BASE_URL
): TwiccProjectInspection | null {
  const match = findTwiccProjectMatchForPath(projects, sourcePath);
  return match?.project?.id
    ? {
        id: match.project.id,
        matchType: match.matchType,
        url: buildTwiccProjectUrl(match.project.id, normalizeBaseUrl(baseUrl))
      }
    : null;
}

async function createTwiccProject(
  input: TwiccProjectCreationInput,
  { execFileAsync, ...options }: TwiccCommandOptions
): Promise<TwiccProjectInspection | null> {
  const normalizedSourcePath = normalizePathForMatch(input?.sourcePath);
  if (!normalizedSourcePath) {
    throw new Error("Source path is required to create a TwiCC project.");
  }
  const name = normalizeText(input?.name);
  if (!name) {
    throw new Error("Project name is required to create a TwiCC project.");
  }

  if (shouldUseRpc(options)) {
    let createdViaRpc = false;
    try {
      await rpcCommand("create-project", {
        directory: normalizedSourcePath,
        name
      }, options);
      createdViaRpc = true;
      if (input.trust !== false) {
        await rpcCommand("update-project", {
          project_id: normalizedSourcePath,
          propagate: input.propagateTrust !== false,
          trust: true
        }, options);
      }
      const projects = await loadTwiccProjectsFromRpc(options);
      return inspectTwiccProjectFromProjects(
        normalizedSourcePath,
        projects,
        options.globalConfig?.twiccBaseUrl
      );
    } catch (error) {
      if (createdViaRpc || input.allowCliFallback === false) {
        throw error;
      }
      // Fall back for older/local setups where only the CLI is available.
    }
  }

  if (typeof execFileAsync !== "function") {
    throw new Error("TwiCC command runner is required.");
  }

  await execFileAsync("twicc", ["create-project", normalizedSourcePath, "--name", name], {
    timeout: 30000,
    windowsHide: true
  });
  if (input.trust !== false) {
    await execFileAsync("twicc", ["update-project", normalizedSourcePath, "--trust", input.propagateTrust === false ? "--no-propagate" : "--propagate"], {
      timeout: 30000,
      windowsHide: true
    });
  }

  return inspectTwiccProject(normalizedSourcePath, { execFileAsync, ...options });
}

export {
  aliasTwiccProjectProcessStatuses,
  archiveTwiccSession,
  archiveTwiccSessionFromRpc,
  buildTwiccProjectUrl,
  buildTwiccSessionUrl,
  createTwiccSession,
  createTwiccSessionFromRpc,
  createTwiccProjectCache,
  createTwiccProject,
  findTwiccProjectForPath,
  findTwiccProjectMatchForPath,
  getTwiccProjectProcessStatuses,
  getTwiccProjectIdFromUrl,
  getTwiccSessionFlow,
  inspectTwiccProjectFromProjects,
  inspectTwiccProject,
  loadTwiccProcessesFromRpc,
  loadTwiccProcesses,
  loadTwiccProjectProcessStatuses,
  loadTwiccProjectsFromRpc,
  loadTwiccProjects,
  loadGitSessionCreationOptions,
  loadTwiccSessionFromRpc,
  loadTwiccSession,
  loadTwiccSessionFlow,
  loadTwiccSessionFlowSnapshot,
  migrateTwiccSessionFlowLanes,
  loadTwiccSessionsFromRpc,
  loadTwiccSessions,
  reorderTwiccSessionFlow,
  resolveTwiccSessionNavigationTarget,
  updateTwiccSessionFlowLaneFromRpc,
  updateTwiccSessionFlowLane,
  updateTwiccSessionFlowPositionFromRpc,
  updateTwiccSessionFlowPosition,
  updateTwiccSessionTitleFromRpc,
  updateTwiccSessionTitle,
  parseGitWorktrees,
  TWICC_SESSION_FLOW_ANNOTATION,
  TWICC_SESSION_FLOW_ORDER_ANNOTATION,
  TWICC_PROJECT_CACHE_TTL_MS
};
