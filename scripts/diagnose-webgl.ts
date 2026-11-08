import { app, BrowserWindow, Menu, webContents, type WebContents } from "electron";
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { resolve, join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { createDiagnosticScene, installGraphicsObserver, probeWebGL, playDiagnosticVideo } from "./webgl-diagnostic-page.js";

// Exercise the production view lifecycle without starting plugins, terminals or MCP.
const { WorkspaceWindowRuntime } = require(resolve("build/main/workspaceWindowRuntime.js"));
const { configureVideoDecode } = require(resolve("build/main/videoDecodePolicy.js"));

function option(name: string) {
  const index = process.argv.indexOf(`--${name}`);
  return index < 0 ? "" : process.argv[index + 1] || "";
}

function integerOption(name: string, fallback: number, maximum: number) {
  const value = option(name);
  const parsed = value ? Number(value) : fallback;
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > maximum) {
    throw new Error(`--${name} must be an integer between 1 and ${maximum}.`);
  }
  return parsed;
}

async function main() {
  if (process.argv.includes("--help")) {
    console.log(`Usage: npm run diagnose:webgl -- --output-dir <new-directory> [options]
  --video <file.mp4>  Automated local video / WebGL 2 cycles
  --cycles <1-10>    Local playback cycles (default: 3)
  --seconds <1-60>   Playback seconds per cycle (default: 5)
  --simulate-context-loss  Local observer self-check, not a GPU crash reproduction
  --unmodified-graphics   Skip Boatyard's video decoder compatibility policy
F6 records an extra checkpoint. F7 cancels the test and saves partial results.
No production profile, flags, configuration or application process is changed.`);
    app.quit();
    return;
  }
  const output = option("output-dir");
  const video = option("video");
  if (!output || !video || process.argv.includes("--url")) {
    throw new Error("Supply --output-dir and --video. Only the loopback fixture is supported. See --help.");
  }
  const cycles = integerOption("cycles", 3, 10);
  const seconds = integerOption("seconds", 5, 60);
  const media = readFileSync(resolve(video));
  const directory = resolve(output);
  mkdirSync(directory, { mode: 0o700 }); // Refuse existing directories, including active test profiles.
  const logPath = join(directory, "events.jsonl");
  const records: Array<{ time: string; kind: string; data: unknown }> = [];
  let failed = false;
  function record(kind: string, data: unknown) {
    const item = { time: new Date().toISOString(), kind, data };
    records.push(item);
    appendFileSync(logPath, `${JSON.stringify(item)}\n`, { mode: 0o600 });
    console.log(`[webgl-diagnostic] ${kind} ${JSON.stringify(data)}`);
  }
  app.setPath("userData", join(directory, "profile"));
  app.setPath("sessionData", join(directory, "profile"));
  app.commandLine.appendSwitch("enable-logging", "file");
  app.commandLine.appendSwitch("log-file", join(directory, "chromium.log"));
  if (!process.argv.includes("--unmodified-graphics")) {
    configureVideoDecode({ commandLine: app.commandLine });
  }
  // Preserve the normal graphics backend and domain blocking.
  let gpuInfoReady = false;
  app.on("gpu-info-update", () => {
    gpuInfoReady = true;
    record("gpu-info-update", app.getGPUFeatureStatus());
  });
  app.on("child-process-gone", (_event, details) => {
    if (details.type === "GPU" && details.reason !== "clean-exit") failed = true;
    record("child-process-gone", { type: details.type, reason: details.reason, exitCode: details.exitCode });
  });
  app.on("render-process-gone", (_event, _contents, details) => {
    failed = true;
    record("render-process-gone", details);
  });
  app.on("web-contents-created", (_event, contents) => {
    contents.on("did-fail-load", (_event, code, _description, _url, mainFrame) => {
      if (mainFrame) record("page-load-failed", { code });
    });
  });
  function attachObserver(contents: WebContents) {
    contents.debugger.attach("1.3");
    contents.debugger.on("message", (_event, method, params) => {
      if (method === "Media.playerPropertiesChanged") {
        const properties = params.properties.filter((item: { name: string }) => ["kVideoDecoderName", "kIsPlatformVideoDecoder", "kVideoTracks"].includes(item.name));
        if (properties.length) record("decoder-properties", properties);
      }
      if (method === "Runtime.bindingCalled" && params.name === "__boatyardGraphicsReport") {
        try {
          // Only our observer's fixed fields are written; no page text, cookies or media URLs.
          const event = JSON.parse(params.payload);
          if (["webglcontextlost", "webglcontextrestored", "webglcontextcreationerror", "play", "playing", "pause", "error", "waiting", "ended"].includes(event.type)) {
            record("page-event", { type: event.type, mediaError: event.mediaError ?? null });
          }
        } catch { /* Ignore malformed messages from the inspected page. */ }
      }
    });
  }
  await app.whenReady();
  record("environment", {
    versions: process.versions, platform: process.platform, arch: process.arch,
    boatyardVersion: JSON.parse(readFileSync(resolve("package.json"), "utf8")).version,
    sandboxDisabled: process.argv.includes("--no-sandbox"),
    graphicsSwitches: ["disable-accelerated-video-decode", "disable-gpu-memory-buffer-video-frames", "disable-gpu"].filter((name) => app.commandLine.hasSwitch(name)),
    mode: "local-video",
    simulatedContextLoss: process.argv.includes("--simulate-context-loss")
  });

  const server = createServer((request, response) => {
    if (request.url === "/video.mp4") {
      response.writeHead(200, { "Content-Type": "video/mp4", "Content-Length": media.length });
      response.end(media);
    } else {
      response.writeHead(200, { "Content-Type": "text/html" });
      response.end('<!doctype html><html><body style="background:#101820;color:white;font:20px sans-serif"><h1>Boatyard video / WebGL 2 diagnostic</h1><p>Automated test running. Results are recorded outside the application profile.</p><video muted playsinline style="width:80%;max-height:70vh"></video></body></html>');
    }
  });
  await new Promise<void>((accept, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", accept);
  });
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Could not open fixture server.");
  const url = `http://127.0.0.1:${address.port}/`;
  const window = new BrowserWindow({
    width: 1200, height: 850, title: "Boatyard graphics diagnostic — isolated profile",
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false }
  });
  record("window-created", {});
  const runtime = new WorkspaceWindowRuntime({
    id: "graphics-diagnostic", window, openExternalUrl() {},
    store: { getWorkspaceWebAppUrl: () => null, updateWorkspaceWebAppState() {} }
  });
  let finishing = false;
  async function finish() {
    if (finishing) return;
    finishing = true;
    record("finished", { failed, scope: "generic local fixture only" });
    writeFileSync(join(directory, "summary.json"), JSON.stringify({ failed, records }, null, 2), { mode: 0o600 });
    runtime.destroy();
    server.close();
    app.exit(failed ? 1 : 0);
  }
  let contents: WebContents | undefined;
  async function checkpoint(label: string) {
    if (!contents || contents.isDestroyed()) throw new Error("Diagnostic web view is unavailable.");
    const graphics = await contents.executeJavaScript(`(${probeWebGL.toString()})(${createDiagnosticScene.toString()})`);
    record("checkpoint", {
      label, graphics, gpuFeatures: gpuInfoReady ? app.getGPUFeatureStatus() : null,
      gpuProcesses: app.getAppMetrics().filter((item) => item.type === "GPU").map((item) => ({ pid: item.pid, creationTime: item.creationTime }))
    });
    if (!graphics.ok) failed = true;
    const gpuInfo = await Promise.race([
      app.getGPUInfo("complete").catch(() => ({ unavailable: true })),
      delay(5000).then(() => ({ timedOut: true }))
    ]);
    record("gpu-info", { label, gpuInfo });
  }
  Menu.setApplicationMenu(Menu.buildFromTemplate([{ label: "Diagnostic", submenu: [
    { label: "Record WebGL checkpoint", accelerator: "F6", click: () => { void checkpoint("manual").catch(() => { failed = true; record("checkpoint-error", {}); }); } },
    { label: "Cancel and save partial results", accelerator: "F7", click: () => { failed = true; record("cancelled", {}); void finish(); } }
  ] }]));
  window.on("close", (event) => { event.preventDefault(); failed = true; record("cancelled", {}); void finish(); });
  const resize = () => runtime.setWebAppBounds({ x: 0, y: 0, width: window.getContentSize()[0], height: window.getContentSize()[1] });
  window.on("resize", resize);
  // Bound the entire view setup as well as playback.
  setTimeout(() => { failed = true; record("timeout", {}); void finish(); }, (cycles * (seconds + 20) + 30) * 1000).unref();
  // An inert initial document lets the observer be registered before any target scripts run.
  runtime.showWebApp({ key: "diagnostic", url: "about:blank", bounds: { x: 0, y: 0, width: 1200, height: 800 } });
  runtime.setVisibleWebApps(["diagnostic"]);
  contents = webContents.getAllWebContents().find((item) => runtime.getWebAppForWebContents(item));
  if (!contents) throw new Error("Production runtime did not create the diagnostic view.");
  await contents.loadURL("about:blank");
  record("view-ready", {});
  attachObserver(contents);
  await contents.debugger.sendCommand("Runtime.enable");
  await contents.debugger.sendCommand("Media.enable");
  record("observer-runtime-ready", {});
  await contents.debugger.sendCommand("Runtime.addBinding", { name: "__boatyardGraphicsReport" });
  await contents.debugger.sendCommand("Page.enable");
  await contents.debugger.sendCommand("Page.addScriptToEvaluateOnNewDocument", { source: `(${installGraphicsObserver.toString()})()` });
  record("observer-ready", {});
  await contents.loadURL(url);
  resize();
  await checkpoint("baseline");
  for (let cycle = 1; cycle <= cycles; cycle += 1) {
    try {
      const playback = await contents.executeJavaScript(`(${playDiagnosticVideo.toString()})(${seconds}, ${process.argv.includes("--simulate-context-loss")}, ${createDiagnosticScene.toString()})`, true);
      record("playback", { cycle, ...playback });
      if (!playback.ok) failed = true;
    } catch {
      failed = true;
      record("playback-error", { cycle });
    }
    await checkpoint(`after-video-${cycle}`);
  }
  if (process.argv.includes("--simulate-context-loss")) {
    const count = (type: string) => records.filter((item) => item.kind === "page-event" && (item.data as { type: string }).type === type).length;
    const observed = { lost: count("webglcontextlost"), restored: count("webglcontextrestored") };
    record("observer-self-check", observed);
    if (observed.lost !== cycles || observed.restored !== cycles) failed = true;
  }
  await finish();
}

void main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  app.exit(1);
});
