import assert from "node:assert/strict";
import test from "node:test";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

test("real Electron IPC imports a GitHub link, clones and registers the resulting project", { timeout: 60000 }, t => {
  if (process.platform !== "linux" || spawnSync("which", ["xvfb-run"]).status !== 0) {
    t.skip("Native import integration requires Linux with xvfb-run"); return;
  }
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "boatyard-import-native-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const source = path.join(root, "source"); fs.mkdirSync(source);
  execFileSync("git", ["init", "-q", source]);
  fs.writeFileSync(path.join(source, "README.md"), "Imported repository\n");
  execFileSync("git", ["-C", source, "add", "README.md"]);
  execFileSync("git", ["-C", source, "-c", "user.name=Example", "-c", "user.email=example@example.com", "-c", "commit.gpgsign=false", "-c", "core.hooksPath=/dev/null", "commit", "-qm", "test: seed import\n\nCreate a local import fixture."]);
  const bin = path.join(root, "bin"); fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, "gh"), `#!${process.execPath}\nrequire(${JSON.stringify(path.resolve("test/fixtures/github-import-gh.cjs"))});\n`, { mode: 0o755 });
  const projects = path.join(root, "projects"); fs.mkdirSync(projects);
  const config = path.join(root, "config");
  const profile = path.join(config, "profiles/default"); fs.mkdirSync(profile, { recursive: true });
  fs.writeFileSync(path.join(profile, "projects.json"), JSON.stringify({ projects: [{ id: "existing", name: "Existing" }] }));
  fs.writeFileSync(path.join(profile, "settings.json"), JSON.stringify({
    settings: { projectsBasePath: projects, importDestinationRules: [{ directory: "custom/initiated", criteria: ["initiated", "private"], enabled: true }] },
    plugins: { enabled: { "boatyard.twicc": false, "boatyard.github": false } },
    app: { lastSeenVersion: "0.21.1", dismissedChangelogVersion: "0.21.1" },
    onboarding: { completedVersion: 1, completedAt: "2026-01-01T00:00:00Z" }
  }));
  const env: NodeJS.ProcessEnv = { ...process.env, PATH: `${bin}:${process.env.PATH}`, BOATYARD_IMPORT_FIXTURE: source,
    BOATYARD_IMPORT_PROJECTS: projects, BOATYARD_CONFIG_ROOT: config,
    BOATYARD_USER_DATA_PATH: path.join(root, "chromium"), BOATYARD_STATE_PATH: path.join(root, "unused.json"),
    BOATYARD_TERMINAL_SESSION_PREFIX: `github-import-test-${process.pid}` };
  delete env.ELECTRON_RUN_AS_NODE;
  const result = spawnSync("xvfb-run", ["-a", require("electron"), path.resolve("test/fixtures/github-import-native.cjs"), "--no-sandbox", "--ozone-platform=x11"], { env, encoding: "utf8", timeout: 55000 });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /GITHUB_IMPORT_NATIVE_PASSED/);
  assert.equal(fs.readFileSync(path.join(projects, "custom/initiated/project/README.md"), "utf8"), "Imported repository\n");
});
