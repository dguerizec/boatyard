import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createGitHubImportAnalyzer, parseImportRepository, prepareImportDestination, startGitHubClone } from "../src/main/githubImport";
import { defaultImportDestinationRules, matchImportDestination, normalizeImportDestinationRules, validateImportDestinationRules, type ImportFacts } from "../src/renderer/projectImport";
import { normalizeSettings } from "../src/main/storeStateNormalizers";

const unknownFacts = (): ImportFacts => ({ owned: null, initiated: null, contributed: null, noContribution: null, others: null, private: null, public: null, fork: null, notFork: null });

test("destination rules use ordered AND matching, unknowns, disabled rules and configurable directories", () => {
  const rules = [
    { directory: "custom/private", criteria: ["initiated", "private"] as const, enabled: true },
    { directory: "custom/personal", criteria: ["initiated"] as const, enabled: true },
    { directory: "custom/external", criteria: [] as const, enabled: true }
  ].map(rule => ({ ...rule, criteria: [...rule.criteria] }));
  const facts = { ...unknownFacts(), initiated: true, private: true, others: true };
  assert.equal(matchImportDestination(rules, facts), 0);
  facts.private = false;
  assert.equal(matchImportDestination(rules, facts), 1);
  rules[1].enabled = false;
  assert.equal(matchImportDestination(rules, facts), 2);
  assert.equal(matchImportDestination(defaultImportDestinationRules(), unknownFacts()), null);
  assert.deepEqual(normalizeSettings({ importDestinationRules: [] }).importDestinationRules, []);
  assert.deepEqual(normalizeSettings({}).importDestinationRules, defaultImportDestinationRules());
  assert.equal(normalizeImportDestinationRules(rules)[0].directory, "custom/private");
  for (const directory of ["../escape", "/absolute", "nested//empty", "a/./b", "a\\b"]) {
    assert.ok(validateImportDestinationRules([{ directory, criteria: [] }]));
  }
  assert.ok(validateImportDestinationRules([{ directory: "ok", criteria: ["private", "public"] }]));
  assert.ok(validateImportDestinationRules([{ directory: "ok", criteria: ["unknown"] }]));
});

test("GitHub import accepts repository links and rejects untrusted or ambiguous input", () => {
  for (const url of ["https://github.com/team/project", "https://github.com/team/project.git", "git@github.com:team/project.git", "team/project"]) {
    assert.equal(parseImportRepository(url), "team/project");
  }
  for (const url of ["https://example.com/team/project", "https://token@github.com/team/project", "--help", "team/..", "https://github.com/team/project/tree/main", "team/project?secret", "file:///tmp/repo"]) {
    assert.throws(() => parseImportRepository(url));
  }
});

function analyzerRun(options: { author?: number | null; unavailable?: boolean; parents?: unknown[] } = {}) {
  return async (args: string[]) => {
    const endpoint = args.at(-1)!;
    if (endpoint === "user") return JSON.stringify({ id: 7, login: "example" });
    if (endpoint === "repos/team/project") return JSON.stringify({ full_name: "team/project", owner: { id: 9 }, default_branch: "main", private: true, visibility: "private", fork: false });
    if (options.unavailable) throw new Error("transport unavailable");
    if (endpoint.includes("author=")) return JSON.stringify([{ sha: "my-commit" }]);
    if (endpoint.includes("contributors")) return JSON.stringify([{ id: 7, type: "User" }, { id: 8, type: "User" }]);
    if (args.includes("--include")) return 'HTTP/2.0 200 OK\r\nLink: <https://api.github.com/example?per_page=1&page=42>; rel="last"\r\n\r\n[{"sha":"latest"}]';
    assert.match(endpoint, /page=42$/);
    return JSON.stringify([{ parents: options.parents || [], author: options.author === null ? null : { id: options.author ?? 7 } }]);
  };
}
const state = () => ({ settings: { projectsBasePath: "/workspace/projects", importDestinationRules: [
  { directory: "personal/private", criteria: ["initiated", "private"], enabled: true },
  ...defaultImportDestinationRules()
] }, projects: [] });

test("analysis follows commit pagination and separates ownership, origin, contributions and collaborators", async () => {
  const result = await createGitHubImportAnalyzer(analyzerRun())("team/project", state());
  assert.equal(result.facts.owned, false);
  assert.equal(result.facts.initiated, true);
  assert.equal(result.facts.contributed, true);
  assert.equal(result.facts.others, true);
  assert.equal(result.matchedRule, 0);
  assert.equal(result.suggestedPath, path.join("/workspace/projects", "personal/private/project"));
  const contributed = await createGitHubImportAnalyzer(analyzerRun({ author: 8 }))("team/project", state());
  assert.equal(contributed.matchedRule, 2);
});

test("incomplete GitHub analysis stays unknown and never claims no contribution", async () => {
  const result = await createGitHubImportAnalyzer(analyzerRun({ unavailable: true }))("team/project", state());
  assert.equal(result.facts.contributed, null);
  assert.equal(result.facts.noContribution, null);
  assert.equal(result.matchedRule, null);
  assert.equal(result.suggestedPath, "");
  assert.equal(result.warnings.length, 3);
  for (const options of [{ author: null }, { parents: [{}] }]) {
    const unknown = await createGitHubImportAnalyzer(analyzerRun(options))("team/project", state());
    assert.equal(unknown.facts.initiated, null);
  }
});

test("no contribution is a scoped successful result, while anonymous contributors remain unknown", async () => {
  const run = analyzerRun({ author: 8 });
  const result = await createGitHubImportAnalyzer(async args => {
    const endpoint = args.at(-1)!;
    if (endpoint.includes("author=")) return "[]";
    if (endpoint.includes("contributors")) return JSON.stringify([{ id: 7, type: "User" }, { name: "Unlinked author" }]);
    return run(args);
  })("team/project", state());
  assert.equal(result.facts.noContribution, true);
  assert.equal(result.facts.contributed, false);
  assert.equal(result.facts.others, null);
  assert.equal(result.matchedRule, 3);
  assert.match(result.suggestedPath, /thirdparty/);
});

test("clone destination rejects existing folders, duplicate projects and escaping symlinks", t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "boatyard-import-path-"));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const root = path.join(directory, "projects"); fs.mkdirSync(root);
  const importState = { settings: { projectsBasePath: root }, projects: [] as { sourcePath: string }[] };
  const destination = path.join(root, "nested/project");
  assert.equal(prepareImportDestination(destination, importState), destination);
  assert.throws(() => prepareImportDestination(destination, importState), /already exists/);
  importState.projects.push({ sourcePath: path.join(root, "registered") });
  assert.throws(() => prepareImportDestination(path.join(root, "registered"), importState), /registered/);
  assert.throws(() => prepareImportDestination(directory, importState), /inside/);
  if (process.platform !== "win32") {
    fs.symlinkSync(directory, path.join(root, "escape"));
    assert.throws(() => prepareImportDestination(path.join(root, "escape/repository"), importState), /inside/);
  }
});

test("managed cloning checks out a real local fixture and cancellation preserves partial files", { timeout: 10000 }, async t => {
  if (process.platform === "win32") { t.skip("Executable fixture requires POSIX"); return; }
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "boatyard-import-clone-"));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const source = path.join(directory, "source"); fs.mkdirSync(source);
  execFileSync("git", ["init", "-q", source]);
  fs.writeFileSync(path.join(source, "README.md"), "Local fixture\n");
  execFileSync("git", ["-C", source, "add", "README.md"]);
  execFileSync("git", ["-C", source, "-c", "user.name=Example", "-c", "user.email=example@example.com", "-c", "commit.gpgsign=false", "-c", "core.hooksPath=/dev/null", "commit", "-qm", "test: create fixture\n\nSeed an isolated cloning fixture."]);
  const bin = path.join(directory, "bin"); fs.mkdirSync(bin);
  const gh = path.join(bin, "gh");
  fs.writeFileSync(gh, `#!${process.execPath}\nconst {spawnSync}=require('node:child_process'); const result=spawnSync('git',['clone',process.env.BOATYARD_IMPORT_FIXTURE,process.argv[5]],{stdio:'inherit'}); process.exit(result.status ?? 1);\n`, { mode: 0o755 });
  const originalPath = process.env.PATH;
  process.env.PATH = `${bin}:${originalPath}`;
  process.env.BOATYARD_IMPORT_FIXTURE = source;
  t.after(() => { process.env.PATH = originalPath; delete process.env.BOATYARD_IMPORT_FIXTURE; });
  const target = path.join(directory, "target"); fs.mkdirSync(target);
  const job = startGitHubClone("example/repository", target, () => {});
  assert.equal(await job.promise, target);
  assert.equal(fs.readFileSync(path.join(target, "README.md"), "utf8"), "Local fixture\n");
  fs.writeFileSync(gh, `#!${process.execPath}\nrequire('node:fs').writeFileSync(require('node:path').join(process.argv[5],'partial'),'keep'); process.stderr.write('Receiving objects: 42%\\r'); setInterval(()=>{},1000);\n`, { mode: 0o755 });
  const partial = path.join(directory, "partial"); fs.mkdirSync(partial);
  let notify!: () => void;
  const progress = new Promise<void>(resolve => { notify = resolve; });
  const cancelled = startGitHubClone("example/repository", partial, message => { assert.equal(message, "Receiving objects: 42%"); notify(); });
  await progress;
  cancelled.cancel();
  await assert.rejects(cancelled.promise, /cancelled.*partial clone/);
  assert.equal(fs.readFileSync(path.join(partial, "partial"), "utf8"), "keep");
  fs.writeFileSync(gh, `#!${process.execPath}\nprocess.stderr.write('credential-must-not-leak'); process.exit(1);\n`, { mode: 0o755 });
  await assert.rejects(startGitHubClone("example/repository", partial, () => {}).promise, error => {
    assert.match(String(error), /Clone failed/);
    assert.doesNotMatch(String(error), /credential-must-not-leak/);
    return true;
  });
});
