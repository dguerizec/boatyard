import test from "node:test";
import { runBrowserTest } from "./helpers/browser";

test("GitHub import routing settings and project creation handle reorder, unknowns, stale analysis, cancellation and retained clones", t => {
  runBrowserTest(t, "test/fixtures/github-import.browser.js");
});
