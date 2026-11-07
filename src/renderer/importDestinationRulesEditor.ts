import { applyFormControl } from "./rendererDomHelpers.js";
import {
  IMPORT_CRITERIA, normalizeImportDestinationRules, type ImportCriterion
} from "./projectImport.js";
import { notifySettingsStateChanged } from "./settingsFormController.js";

export function createImportDestinationRulesEditor(value: unknown) {
  const root = document.createElement("section");
  root.className = "import-destination-rules";
  const heading = document.createElement("h4");
  heading.textContent = "GitHub import destinations";
  const help = document.createElement("p");
  help.className = "muted";
  help.textContent = "The first matching rule wins. All checked criteria must match. Directories are relative to Projects base path. A rule without criteria is a fallback; unknown facts do not match criteria.";
  const list = document.createElement("div");
  const rules = normalizeImportDestinationRules(value);
  let dragged: number | null = null;
  function changed() { notifySettingsStateChanged(root); }
  function move(from: number, to: number) {
    rules.splice(to, 0, rules.splice(from, 1)[0]);
    render(); changed();
    list.querySelectorAll<HTMLElement>(".import-rule")[to]?.querySelector<HTMLInputElement>("input[type=text]")?.focus();
  }
  function render() {
    list.replaceChildren();
    add.disabled = rules.length >= 50;
    rules.forEach((rule, index) => {
      const row = document.createElement("fieldset");
      row.className = "import-rule";
      row.dataset.index = String(index);
      const legend = document.createElement("legend");
      legend.textContent = `Rule ${index + 1}`;
      const controls = document.createElement("div");
      controls.className = "import-rule-controls";
      const handle = document.createElement("span");
      handle.textContent = "⠿";
      handle.title = "Drag to reorder; use Move up and Move down with the keyboard";
      handle.draggable = true;
      handle.addEventListener("dragstart", event => {
        dragged = index; event.dataTransfer?.setData("text/plain", String(index));
      });
      handle.addEventListener("dragend", () => { dragged = null; });
      row.addEventListener("dragover", event => { if (dragged !== null) event.preventDefault(); });
      row.addEventListener("drop", event => {
        event.preventDefault(); if (dragged !== null) move(dragged, index); dragged = null;
      });
      const enabledLabel = document.createElement("label");
      const enabled = document.createElement("input");
      enabled.type = "checkbox"; enabled.checked = rule.enabled;
      enabled.addEventListener("change", () => { rule.enabled = enabled.checked; changed(); });
      enabledLabel.append(enabled, " Enabled");
      const directoryLabel = document.createElement("label");
      directoryLabel.textContent = "Directory";
      const directory = document.createElement("input");
      applyFormControl(directory);
      directory.type = "text"; directory.required = true; directory.value = rule.directory;
      directory.placeholder = "projects/personal";
      directory.addEventListener("input", () => { rule.directory = directory.value; changed(); });
      directoryLabel.append(directory);
      controls.append(handle, enabledLabel, directoryLabel);
      for (const [label, action, disabled] of [
        ["Move up", () => move(index, index - 1), index === 0],
        ["Move down", () => move(index, index + 1), index === rules.length - 1],
        ["Remove", () => { rules.splice(index, 1); render(); changed(); }, false]
      ] as const) {
        const button = document.createElement("button");
        button.type = "button"; button.className = "secondary-button"; button.textContent = label; button.disabled = disabled;
        button.addEventListener("click", action); controls.append(button);
      }
      const criteria = document.createElement("div");
      criteria.className = "import-rule-criteria";
      for (const [key, text] of Object.entries(IMPORT_CRITERIA)) {
        const criterion = key as ImportCriterion;
        const label = document.createElement("label");
        const check = document.createElement("input");
        check.type = "checkbox"; check.checked = rule.criteria.includes(criterion);
        check.addEventListener("change", () => {
          rule.criteria = rule.criteria.filter(item => item !== criterion);
          if (check.checked) {
            const opposite = ({ private: "public", public: "private", fork: "notFork", notFork: "fork", contributed: "noContribution", noContribution: "contributed" } as Partial<Record<ImportCriterion, ImportCriterion>>)[criterion];
            rule.criteria = rule.criteria.filter(item => item !== opposite);
            rule.criteria.push(criterion);
            if (opposite) {
              const other = criteria.querySelector<HTMLInputElement>(`[data-criterion="${opposite}"]`);
              if (other) other.checked = false;
            }
          }
          changed();
        });
        check.dataset.criterion = criterion;
        label.append(check, ` ${text}`); criteria.append(label);
      }
      row.append(legend, controls, criteria); list.append(row);
    });
  }
  const add = document.createElement("button");
  add.type = "button"; add.className = "secondary-button"; add.textContent = "Add destination rule";
  add.addEventListener("click", () => {
    if (rules.length >= 50) return;
    rules.push({ directory: "", criteria: [], enabled: true }); render(); changed();
    list.lastElementChild?.querySelector<HTMLInputElement>("input[type=text]")?.focus();
  });
  root.append(heading, help, list, add); render();
  return { element: root, getRules: () => rules.map(rule => ({ ...rule, directory: rule.directory.trim(), criteria: [...rule.criteria] })) };
}
