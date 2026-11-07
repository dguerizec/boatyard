import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs";
import path from "node:path";
import { canonicalizeDirectory } from "./launchDescriptor.js";
import {
  IMPORT_CRITERIA, matchImportDestination, normalizeImportDestinationRules,
  type GitHubImportAnalysis, type ImportFacts
} from "../renderer/projectImport.js";

const runFile = promisify(execFile);
type Run = (args: string[]) => Promise<string>;
type ImportState = {
  settings?: { projectsBasePath?: unknown; importDestinationRules?: unknown };
  projects: { sourcePath?: unknown }[];
};

export function parseImportRepository(input: unknown): string {
  if (typeof input !== "string" || input.length > 2048) throw new Error("Enter a GitHub repository URL or owner/repository.");
  let value = input.trim();
  if (value.startsWith("https://")) {
    const url = new URL(value);
    if (url.hostname !== "github.com" || url.username || url.password || url.port || url.search || url.hash) {
      throw new Error("Use a github.com repository URL without credentials, query or fragment.");
    }
    value = url.pathname.replace(/^\//, "").replace(/\/$/, "");
  } else if (value.startsWith("git@github.com:")) {
    value = value.slice("git@github.com:".length);
  }
  value = value.replace(/\.git$/, "");
  if (!/^[a-zA-Z0-9][a-zA-Z0-9-]*\/[a-zA-Z0-9_.-]+$/.test(value) || [".", ".."].includes(value.split("/")[1])) {
    throw new Error("Use a GitHub repository URL or owner/repository, without a branch or file path.");
  }
  return value;
}

export function createGitHubImportAnalyzer(run: Run = async args => {
  try {
    const result = await runFile("gh", args, { timeout: 20000, maxBuffer: 4 * 1024 * 1024,
      windowsHide: true, env: { ...process.env, GH_PROMPT_DISABLED: "1" } });
    return result.stdout;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") throw new Error("GitHub CLI was not found in PATH. Install gh to import repositories.");
    throw new Error("GitHub request failed. Check gh authentication, repository access and network connectivity.");
  }
}) {
  const api = async (endpoint: string) => {
    const output = await run(["api", "--hostname", "github.com", endpoint]);
    try { return JSON.parse(output); }
    catch { throw new Error("GitHub returned an invalid response."); }
  };
  return async (input: unknown, state: ImportState): Promise<GitHubImportAnalysis> => {
    const requested = parseImportRepository(input);
    const [viewer, repo] = await Promise.all([api("user"), api(`repos/${requested}`)]);
    if (typeof viewer?.id !== "number" || typeof viewer.login !== "string" || !viewer.login
      || !repo || typeof repo.full_name !== "string") throw new Error("GitHub returned incomplete account or repository information.");
    const repository = parseImportRepository(repo.full_name);
    const name = repository.split("/")[1];
    const facts = Object.fromEntries(Object.keys(IMPORT_CRITERIA).map(key => [key, null])) as ImportFacts;
    facts.owned = typeof repo.owner?.id === "number" ? repo.owner.id === viewer.id : null;
    facts.private = typeof repo.private === "boolean" ? repo.private : null;
    facts.public = typeof repo.visibility === "string" ? repo.visibility === "public" : null;
    facts.fork = typeof repo.fork === "boolean" ? repo.fork : null;
    facts.notFork = typeof repo.fork === "boolean" ? !repo.fork : null;
    const warnings: string[] = [];
    const branch = typeof repo.default_branch === "string" ? repo.default_branch : "";
    const encodedBranch = encodeURIComponent(branch);
    const base = `repos/${repository}`;
    if (!branch) warnings.push("This repository has no default branch yet.");
    if (branch) {
      await Promise.all([
        (async () => {
          try {
            const commits = await api(`${base}/commits?sha=${encodedBranch}&author=${encodeURIComponent(viewer.login)}&per_page=1`);
            if (!Array.isArray(commits)) throw new Error();
            facts.contributed = commits.length > 0;
            facts.noContribution = commits.length === 0;
          } catch { warnings.push("Your contributions could not be checked."); }
        })(),
        (async () => {
          try {
            // Check that the oldest listed commit is a root; chronological order alone cannot prove origin.
            const response = await run(["api", "--hostname", "github.com", "--include", `${base}/commits?sha=${encodedBranch}&per_page=1`]);
            const boundary = /\r?\n\r?\n/.exec(response);
            if (!boundary) throw new Error();
            const headers = response.slice(0, boundary.index);
            const last = headers.match(/[?&]page=(\d+)[^>]*>;\s*rel="last"/i);
            let commits = JSON.parse(response.slice(boundary.index + boundary[0].length));
            if (last) commits = await api(`${base}/commits?sha=${encodedBranch}&per_page=1&page=${last[1]}`);
            const first = commits[0];
            if (!first || !Array.isArray(first.parents) || first.parents.length !== 0 || typeof first.author?.id !== "number") throw new Error();
            facts.initiated = first.author.id === viewer.id;
          } catch { warnings.push("The initial author could not be established from the default branch history."); }
        })(),
        (async () => {
          try {
            for (let page = 1; page <= 5; page++) {
              const people = await api(`${base}/contributors?anon=true&per_page=100&page=${page}`);
              if (!Array.isArray(people)) throw new Error();
              if (people.some(person => person.type !== "Bot" && typeof person.id === "number" && person.id !== viewer.id)) {
                facts.others = true; return;
              }
              if (people.length < 100) {
                facts.others = people.some(person => typeof person.id !== "number") ? null : false;
                if (facts.others === null) warnings.push("Some contributors could not be associated with GitHub accounts.");
                return;
              }
            }
            warnings.push("Contributor analysis reached its limit; other contributors remain unknown.");
          } catch { warnings.push("Other contributors could not be checked."); }
        })()
      ]);
    }
    const rules = normalizeImportDestinationRules(state.settings?.importDestinationRules);
    const matchedRule = matchImportDestination(rules, facts);
    const root = typeof state.settings?.projectsBasePath === "string" ? state.settings.projectsBasePath.trim() : "";
    return {
      repository, name, description: typeof repo.description === "string" ? repo.description : "", defaultBranch: branch,
      viewer: viewer.login, facts, warnings, matchedRule,
      suggestedPath: root && path.isAbsolute(root) && matchedRule !== null ? path.join(root, rules[matchedRule].directory, name) : ""
    };
  };
}

export function prepareImportDestination(destination: unknown, state: ImportState): string {
  const rootValue = state.settings?.projectsBasePath;
  if (typeof rootValue !== "string" || !path.isAbsolute(rootValue) || !fs.existsSync(rootValue) || !fs.statSync(rootValue).isDirectory()) {
    throw new Error("Configure an existing Projects base path in Global settings before cloning.");
  }
  const root = canonicalizeDirectory(rootValue);
  if (root === path.parse(root).root) throw new Error("Projects base path cannot be a filesystem root.");
  if (typeof destination !== "string" || !path.isAbsolute(destination) || destination.length > 2048 || /[\x00-\x1f\x7f]/.test(destination)) {
    throw new Error("Choose an absolute destination inside Projects base path.");
  }
  const target = canonicalizeDirectory(destination);
  const relative = path.relative(root, target);
  if (!relative || relative.startsWith(`..${path.sep}`) || relative === ".." || path.isAbsolute(relative)) {
    throw new Error("Destination must be inside Projects base path.");
  }
  const segments = relative.split(path.sep);
  if (segments.length > 16) throw new Error("Destination is too deeply nested.");
  if (state.projects.some(project => {
    if (typeof project.sourcePath !== "string" || !path.isAbsolute(project.sourcePath)) return false;
    try { return canonicalizeDirectory(project.sourcePath) === target; }
    catch { return false; }
  })) {
    throw new Error("This directory is already registered as a project. Open the existing project instead.");
  }
  let current = root;
  for (const [index, segment] of segments.entries()) {
    current = path.join(current, segment);
    if (index === segments.length - 1) {
      // Reserve our own empty destination; never pass an existing directory to clone.
      try { fs.mkdirSync(current); }
      catch { throw new Error("Destination already exists or cannot be created. Choose a new directory, or add the existing folder as a local project."); }
    } else {
      try { fs.mkdirSync(current); }
      catch (error) { if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error; }
      const canonical = canonicalizeDirectory(current);
      if (canonical !== current) throw new Error("Destination changed during directory creation. Choose a stable path without symlinks.");
    }
  }
  return target;
}

export function startGitHubClone(repositoryInput: unknown, destination: string, onProgress: (message: string) => void) {
  const repository = parseImportRepository(repositoryInput);
  const child = spawn("gh", ["repo", "clone", repository, destination, "--", "--progress"], {
    windowsHide: true, detached: process.platform !== "win32",
    env: { ...process.env, GH_HOST: "github.com", GH_PROMPT_DISABLED: "1", GIT_TERMINAL_PROMPT: "0",
      GIT_SSH_COMMAND: process.env.GIT_SSH_COMMAND || "ssh -oBatchMode=yes" },
    stdio: ["ignore", "ignore", "pipe"]
  });
  let settled = false;
  let cancelled = false;
  let timedOut = false;
  let killTimer: ReturnType<typeof setTimeout> | undefined;
  const terminate = () => {
    if (!child.pid || killTimer || settled) return;
    const kill = (signal: NodeJS.Signals) => {
      try {
        if (process.platform !== "win32") process.kill(-child.pid!, signal);
        else child.kill(signal);
      } catch { /* The process may already have exited. */ }
    };
    kill("SIGTERM"); killTimer = setTimeout(() => kill("SIGKILL"), 2000); killTimer.unref();
  };
  const timeout = setTimeout(() => { timedOut = true; terminate(); }, 10 * 60 * 1000);
  let buffer = "";
  child.stderr.on("data", (chunk: Buffer) => {
    buffer = (buffer + chunk.toString()).slice(-4096);
    const lines = buffer.split(/[\r\n]/);
    buffer = lines.pop() || "";
    for (const line of lines) {
      const match = line.match(/(Receiving objects|Resolving deltas|Updating files|Counting objects|Compressing objects):\s*(\d{1,3})%/);
      if (match) onProgress(`${match[1]}: ${match[2]}%`);
    }
  });
  const promise = new Promise<string>((resolve, reject) => {
    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout); if (killTimer) clearTimeout(killTimer);
      if (error) reject(error); else resolve(destination);
    };
    child.once("error", () => finish(new Error("Could not start GitHub CLI. Check that gh and git are installed.")));
    child.once("close", code => {
      if (cancelled || timedOut || code !== 0) finish(new Error(
        `${cancelled ? "Clone cancelled" : timedOut ? "Clone timed out" : "Clone failed; check authentication and network access"}. The destination may contain a partial clone. Inspect it before retrying; Boatyard has not removed it.`
      ));
      else finish();
    });
  });
  return { promise, cancel: () => { cancelled = true; terminate(); } };
}
