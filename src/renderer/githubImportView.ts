import { applyFormControl } from "./rendererDomHelpers.js";
import { IMPORT_CRITERIA, type GitHubImportAnalysis, type GitHubImportBridge } from "./projectImport.js";
import type { PaneCleanupHost } from "./paneCleanup.js";

export function createGitHubImportView(bridge: GitHubImportBridge, onCloned: (analysis: GitHubImportAnalysis, sourcePath: string) => void) {
  const root = document.createElement("section") as PaneCleanupHost;
  root.className = "project-form github-import";
  root.dataset.boatyardCleanup = "true";
  let disposed = false;
  let revision = 0;
  let activeRequest = "";
  let analysis: GitHubImportAnalysis | null = null;
  const title = document.createElement("h3");
  title.textContent = "Import from GitHub";
  const repositoryLabel = document.createElement("label");
  repositoryLabel.textContent = "GitHub repository";
  const repository = document.createElement("input");
  applyFormControl(repository);
  repository.type = "text"; repository.placeholder = "https://github.com/owner/repository";
  repository.autocomplete = "off";
  repositoryLabel.append(repository);
  const analyze = document.createElement("button");
  analyze.type = "button"; analyze.className = "secondary-button"; analyze.textContent = "Analyze repository";
  const details = document.createElement("div");
  details.className = "github-import-details";
  const destinationLabel = document.createElement("label");
  destinationLabel.textContent = "Clone destination";
  const destination = document.createElement("input");
  applyFormControl(destination);
  destination.type = "text"; destination.placeholder = "Absolute directory inside Projects base path";
  destinationLabel.append(destination);
  const clone = document.createElement("button");
  clone.type = "button"; clone.className = "primary-button"; clone.textContent = "Clone repository"; clone.disabled = true;
  const cancel = document.createElement("button");
  cancel.type = "button"; cancel.className = "secondary-button"; cancel.textContent = "Cancel clone"; cancel.hidden = true;
  const status = document.createElement("p");
  status.setAttribute("role", "status"); status.setAttribute("aria-live", "polite");
  const error = document.createElement("p");
  error.className = "form-error"; error.setAttribute("role", "alert"); error.hidden = true;
  const unsubscribe = bridge.onGitHubImportProgress(progress => {
    if (!disposed && progress.requestId === activeRequest) status.textContent = progress.message;
  });
  root.boatyardCleanup = () => {
    disposed = true; revision++; unsubscribe();
    if (activeRequest) void bridge.cancelGitHubImport(activeRequest).catch(() => {});
  };
  const clearError = () => { error.textContent = ""; error.hidden = true; };
  const showError = (reason: unknown) => {
    error.textContent = reason instanceof Error ? reason.message : String(reason); error.hidden = false;
  };
  repository.addEventListener("input", () => {
    revision++; analysis = null; clone.disabled = true; details.replaceChildren(); status.textContent = "";
    destination.value = ""; analyze.disabled = false; clearError();
  });
  analyze.addEventListener("click", async () => {
    const current = ++revision;
    analysis = null; clone.disabled = true; analyze.disabled = true; details.replaceChildren(); clearError();
    status.textContent = "Analyzing repository…";
    try {
      const result = await bridge.analyzeGitHubImport(repository.value);
      if (disposed || current !== revision) return;
      analysis = result;
      const summary = document.createElement("p");
      summary.textContent = `${result.repository} · Signed in as ${result.viewer}`;
      details.append(summary);
      if (result.description) {
        const description = document.createElement("p"); description.textContent = result.description; details.append(description);
      }
      const facts = document.createElement("ul");
      for (const [key, label] of Object.entries(IMPORT_CRITERIA)) {
        const fact = result.facts[key as keyof typeof IMPORT_CRITERIA];
        const item = document.createElement("li"); item.textContent = `${label}: ${fact === null ? "Unknown" : fact ? "Yes" : "No"}`; facts.append(item);
      }
      details.append(facts);
      const explanation = document.createElement("p");
      explanation.textContent = result.matchedRule === null
        ? "No destination rule matched. Choose a destination manually, or configure rules in Global settings → Projects."
        : `Destination suggested by rule ${result.matchedRule + 1}. You can change it before cloning.`;
      details.append(explanation);
      for (const warning of result.warnings) {
        const note = document.createElement("p"); note.className = "muted"; note.textContent = warning; details.append(note);
      }
      destination.value = result.suggestedPath;
      status.textContent = "Analysis complete. Clone the repository, then review the project details and choose a layout.";
      clone.disabled = false;
    } catch (reason) {
      if (!disposed && current === revision) { showError(reason); status.textContent = ""; }
    } finally { if (!disposed && current === revision) analyze.disabled = false; }
  });
  clone.addEventListener("click", async () => {
    if (!analysis || !destination.value.trim() || activeRequest) {
      if (!destination.value.trim()) showError(new Error("Choose a clone destination first."));
      return;
    }
    const snapshot = analysis;
    activeRequest = crypto.randomUUID();
    repository.disabled = true; destination.disabled = true; analyze.disabled = true; clone.disabled = true;
    cancel.hidden = false; cancel.disabled = false; clearError(); status.textContent = "Cloning repository…";
    try {
      const sourcePath = await bridge.cloneGitHubImport({ repository: snapshot.repository, destination: destination.value.trim(), requestId: activeRequest });
      activeRequest = "";
      if (!disposed) onCloned(snapshot, sourcePath);
    } catch (reason) {
      if (!disposed) { showError(reason); status.textContent = ""; }
    } finally {
      activeRequest = "";
      if (!disposed) {
        repository.disabled = false; destination.disabled = false; analyze.disabled = false;
        clone.disabled = !analysis; cancel.hidden = true;
      }
    }
  });
  cancel.addEventListener("click", () => {
    if (activeRequest) {
      cancel.disabled = true;
      void bridge.cancelGitHubImport(activeRequest).catch(showError);
      status.textContent = "Cancelling clone…";
    }
  });
  root.append(title, repositoryLabel, analyze, details, destinationLabel, clone, cancel, status, error);
  return root;
}
