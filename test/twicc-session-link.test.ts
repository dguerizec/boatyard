import test from "node:test";
import { spawnSync } from "node:child_process";
import { runBrowserTest } from "./helpers/browser";

test("embedded TwiCC session links preserve drafts and reject unavailable targets", t => {
  runBrowserTest(t, "test/fixtures/twicc-session-link.browser.js");
});

test("native session links cross into an embedded Chromium view", t => {
  if (process.platform !== "linux" || ["xdotool", "xvfb-run"].some(command => spawnSync("which", [command]).status !== 0)) { t.skip("Native drag fixture requires Linux and xdotool"); return; }
  runBrowserTest(t, "test/fixtures/twicc-session-link-native.browser.js", {
    main: "test/fixtures/twicc-session-link-native.main.cjs",
    preload: "test/fixtures/twicc-native-drop.preload.cjs"
  });
});
