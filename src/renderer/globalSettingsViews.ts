import { createImportDestinationRulesEditor } from "./importDestinationRulesEditor.js";
import { validateImportDestinationRules } from "./projectImport.js";
import { createRemoteAccessSettingsForms } from "./remoteSettings.js";
import { createGlobalWebAppOpenRulesSettings } from "./globalWebAppOpenRulesSettings.js";
import {
  bindSettingsForm,
  registerSettingsFormController
} from "./settingsFormController.js";
import {
  getGlobalPluginStatusGroup,
  matchesGlobalPluginFilter
} from "./globalPluginSettingsFilters.js";
import { createMcpSkillSettings } from "./mcpSkillSettings.js";
import type { BoatyardBridge } from "./rendererTypes.js";
import type { UnknownRecord } from "./rendererRecords.js";

  type PluginFieldApiSetOptions = {
    ifUnedited?: boolean;
    markEdited?: boolean;
  };

  type PluginSettingsOptions = {
    onSaved?: () => void;
  };

  type GlobalSettingsBoatyardBridge = BoatyardBridge & {
    selectProjectsBasePath?: (currentPath?: string, title?: string) => Promise<string>;
  };

  type GlobalSettingsFormOptions = {
    settings: UnknownRecord;
    onSubmit: (values: UnknownRecord) => void | Promise<void>;
  };

  type GlobalSettingsViewsOptions = {
    boatyard: GlobalSettingsBoatyardBridge;
    applyFormControl: (control: HTMLElement) => void;
    applyFormControls: (container: HTMLElement) => void;
    getInstalledWidgets: () => unknown[];
    getPluginGlobalSettingsSections: () => unknown[];
    getGlobalPluginConfig: (pluginId: string) => UnknownRecord;
    readPluginSettingsFieldValue: (field: PluginGlobalSettingsField, input: HTMLInputElement | HTMLSelectElement) => unknown;
    showOverlayDialog: (dialog: HTMLDialogElement, options?: UnknownRecord) => Promise<boolean>;
    renderGlobalSettingsPage: () => void;
    updatePluginEnabled: (pluginId: string, enabled: boolean) => Promise<unknown>;
    updateGlobalPluginConfig: (pluginId: string, values: UnknownRecord) => Promise<unknown>;
  };

  type PluginFieldAction = {
    hidden?: boolean;
    label?: string;
    message?: string;
    pendingLabel?: string;
    run?: (context: { globalConfig: UnknownRecord; fields: PluginFieldApi }) => unknown | Promise<unknown>;
  };

  type PluginGlobalSettingsField = PluginSettingsFieldDefinition & {
    action?: PluginFieldAction;
    description?: string;
    persist?: boolean;
    readOnly?: boolean;
  };

  type PluginFieldState = {
    action: {
      button: HTMLButtonElement;
      element: HTMLDivElement;
      message: HTMLSpanElement;
    } | null;
    syncChoices?: () => void;
    field: PluginGlobalSettingsField;
    input: HTMLInputElement | HTMLSelectElement;
  };

  type PluginFieldApi = {
    getValue(key: string): string;
    isEdited(key: string): boolean;
    setActionMessage(key: string, message: unknown): boolean;
    setActionVisible(key: string, visible: boolean): boolean;
    setDefaultValue(key: string, value: unknown): boolean;
    setValue(key: string, value: unknown, options?: PluginFieldApiSetOptions): boolean;
  };

  function asErrorMessage(error: unknown) {
    return error instanceof Error ? error.message : String(error);
  }

  function asWidgetDefinition(value: unknown): WidgetDefinition {
    return value as WidgetDefinition;
  }

  function asPluginSettingsSection(value: unknown): PluginSettingsSection {
    return value as PluginSettingsSection;
  }

const globalScope: GlobalSettingsViewsGlobal = window;

export function createGlobalSettingsViews({
    boatyard,
    applyFormControl,
    applyFormControls,
    getInstalledWidgets,
    getPluginGlobalSettingsSections,
    getGlobalPluginConfig,
    readPluginSettingsFieldValue,
    showOverlayDialog,
    renderGlobalSettingsPage,
    updatePluginEnabled,
    updateGlobalPluginConfig
  }: GlobalSettingsViewsOptions) {
    const webAppOpenRulesSettings = createGlobalWebAppOpenRulesSettings({
      applyFormControl,
      showOverlayDialog
    });

    function createGlobalProjectsSettingsForm({ settings, onSubmit }: GlobalSettingsFormOptions) {
      const shell = document.createElement("section");
      shell.className = "project-form-page";

      const form = document.createElement("form");
      form.className = "project-form";

      const heading = document.createElement("div");
      heading.className = "form-heading";

      const headingTitle = document.createElement("h3");
      headingTitle.textContent = "Projects";

      const headingCopy = document.createElement("p");
      headingCopy.textContent = "Configure defaults shared by project forms and tooling.";
      heading.append(headingTitle, headingCopy);

      const projectsBasePathLabel = document.createElement("label");
      projectsBasePathLabel.textContent = "Projects base path";

      const projectsBasePathInput = document.createElement("input");
      projectsBasePathInput.name = "projectsBasePath";
      projectsBasePathInput.type = "text";
      projectsBasePathInput.autocomplete = "off";
      projectsBasePathInput.placeholder = "/workspace/projects";
      projectsBasePathInput.value = String(settings.projectsBasePath || "");

      const projectsBasePathControl = document.createElement("div");
      projectsBasePathControl.className = "path-picker";

      const browseButton = document.createElement("button");
      browseButton.className = "secondary-button";
      browseButton.type = "button";
      browseButton.textContent = "Browse";
      browseButton.addEventListener("click", async () => {
        error.textContent = "";
        error.hidden = true;

        try {
          if (typeof boatyard.selectProjectsBasePath !== "function") {
            throw new Error("Project path picker is unavailable.");
          }
          const selectedPath = await boatyard.selectProjectsBasePath(projectsBasePathInput.value);
          if (selectedPath) {
            projectsBasePathInput.value = selectedPath;
          }
        } catch (selectError) {
          error.textContent = asErrorMessage(selectError);
          error.hidden = false;
        }
      });

      projectsBasePathControl.append(projectsBasePathInput, browseButton);
      projectsBasePathLabel.append(projectsBasePathControl);

      const error = document.createElement("p");
      error.className = "form-error";
      error.setAttribute("role", "alert");
      error.hidden = true;

      const destinations = createImportDestinationRulesEditor(settings.importDestinationRules);
      form.append(heading, projectsBasePathLabel, destinations.element, error);
      applyFormControls(form);

      bindSettingsForm({
        root: shell,
        form,
        error,
        getValues: () => ({
          projectsBasePath: projectsBasePathInput.value,
          importDestinationRules: destinations.getRules()
        }),
        validate: values => validateImportDestinationRules(values.importDestinationRules),
        onSubmit
      });

      shell.append(form);
      return shell;
    }

    function createGlobalPresentationSettingsForm({ settings, onSubmit }: GlobalSettingsFormOptions) {
      const shell = document.createElement("section");
      shell.className = "project-form-page";

      const form = document.createElement("form");
      form.className = "project-form";

      const heading = document.createElement("div");
      heading.className = "form-heading";

      const headingTitle = document.createElement("h3");
      headingTitle.textContent = "Presentation";

      const headingCopy = document.createElement("p");
      headingCopy.textContent = "Tune how Boatyard displays panes and webapp overlays.";
      heading.append(headingTitle, headingCopy);

      const compactTabsLabel = document.createElement("label");
      compactTabsLabel.className = "switch-row";

      const compactTabsCopy = document.createElement("span");
      compactTabsCopy.className = "switch-copy";
      compactTabsCopy.innerHTML = "<strong>Compact pane tabs</strong><small>Show only the pane icon in the current tab. The pane selector always keeps icons and labels.</small>";

      const compactTabsSwitch = document.createElement("input");
      compactTabsSwitch.name = "compactPaneTabs";
      compactTabsSwitch.type = "checkbox";
      compactTabsSwitch.checked = settings.compactPaneTabs === true;

      const compactTabsTrack = document.createElement("span");
      compactTabsTrack.className = "switch-track";
      compactTabsTrack.setAttribute("aria-hidden", "true");

      compactTabsLabel.append(compactTabsCopy, compactTabsSwitch, compactTabsTrack);

      const blurLabel = document.createElement("label");
      blurLabel.className = "switch-row";

      const blurCopy = document.createElement("span");
      blurCopy.className = "switch-copy";
      blurCopy.innerHTML = "<strong>Blur webapp screenshots</strong><small>Apply blur to frozen WCV screenshots while a menu or overlay is open.</small>";

      const blurSwitch = document.createElement("input");
      blurSwitch.name = "blurWebAppOverlays";
      blurSwitch.type = "checkbox";
      blurSwitch.checked = settings.blurWebAppOverlays !== false;

      const switchTrack = document.createElement("span");
      switchTrack.className = "switch-track";
      switchTrack.setAttribute("aria-hidden", "true");

      blurLabel.append(blurCopy, blurSwitch, switchTrack);

      const widgetRailLabel = document.createElement("label");
      widgetRailLabel.className = "settings-range-field";

      const widgetRailCopy = document.createElement("span");
      widgetRailCopy.className = "switch-copy";
      widgetRailCopy.innerHTML = "<strong>Widget rail width</strong><small>Default width of the widget rail beside project panes.</small>";

      const widgetRailControl = document.createElement("span");
      widgetRailControl.className = "settings-range-control";

      const widgetRailWidth = Number(settings.widgetRailWidth) || 340;
      const widgetRailInput = document.createElement("input");
      widgetRailInput.name = "widgetRailWidth";
      widgetRailInput.type = "range";
      widgetRailInput.min = "240";
      widgetRailInput.max = String(Math.max(560, widgetRailWidth));
      widgetRailInput.step = "10";
      widgetRailInput.value = String(widgetRailWidth);

      const widgetRailValue = document.createElement("output");
      widgetRailValue.value = `${widgetRailWidth} px`;
      widgetRailValue.textContent = widgetRailValue.value;
      widgetRailInput.addEventListener("input", () => {
        widgetRailValue.value = `${widgetRailInput.value} px`;
        widgetRailValue.textContent = widgetRailValue.value;
      });
      widgetRailControl.append(widgetRailInput, widgetRailValue);
      widgetRailLabel.append(widgetRailCopy, widgetRailControl);

      const error = document.createElement("p");
      error.className = "form-error";
      error.setAttribute("role", "alert");
      error.hidden = true;

      form.append(heading, compactTabsLabel, blurLabel, widgetRailLabel, error);
      applyFormControls(form);

      bindSettingsForm({
        root: shell,
        form,
        error,
        getValues: () => ({
          blurWebAppOverlays: blurSwitch.checked,
          compactPaneTabs: compactTabsSwitch.checked,
          widgetRailWidth: Number(widgetRailInput.value)
        }),
        onSubmit
      });

      shell.append(form);
      return shell;
    }

    function createGlobalTerminalSettingsForm({ settings, onSubmit }: GlobalSettingsFormOptions) {
      const shell = document.createElement("section");
      shell.className = "project-form-page";

      const form = document.createElement("form");
      form.className = "project-form";

      const heading = document.createElement("div");
      heading.className = "form-heading";

      const headingTitle = document.createElement("h3");
      headingTitle.textContent = "Terminal";

      heading.append(headingTitle);

      const terminalEnvLabel = document.createElement("label");
      terminalEnvLabel.textContent = "Environment variables";

      const terminalEnvInput = document.createElement("textarea");
      terminalEnvInput.name = "terminalEnv";
      terminalEnvInput.autocomplete = "off";
      terminalEnvInput.rows = 4;
      terminalEnvInput.placeholder = "SSH_ASKPASS=\nSSH_ASKPASS_REQUIRE=never";
      terminalEnvInput.value = String(settings.terminalEnv || "");
      terminalEnvLabel.append(terminalEnvInput);

      const error = document.createElement("p");
      error.className = "form-error";
      error.setAttribute("role", "alert");
      error.hidden = true;

      form.append(heading, terminalEnvLabel, error);
      applyFormControls(form);

      bindSettingsForm({
        root: shell,
        form,
        error,
        getValues: () => ({
          terminalEnv: terminalEnvInput.value
        }),
        onSubmit
      });

      shell.append(form);
      return shell;
    }

    function createGlobalPasswordManagerSettingsForm({ settings, onSubmit }: GlobalSettingsFormOptions) {
      const shell = document.createElement("section");
      shell.className = "project-form-page password-manager-settings";

      const form = document.createElement("form");
      form.className = "project-form";

      const heading = document.createElement("div");
      heading.className = "form-heading";

      const headingTitle = document.createElement("h3");
      headingTitle.textContent = "Password manager";

      const headingCopy = document.createElement("p");
      headingCopy.textContent = "Optional local autofill for webapp panes.";
      heading.append(headingTitle, headingCopy);

      const disclaimer = document.createElement("div");
      disclaimer.className = "password-manager-disclaimer";
      disclaimer.innerHTML = `
        <strong>Security disclaimer</strong>
        <span>Boatyard will store passwords locally, encrypted for the current OS user. This is a minimal convenience feature for trusted local use, not a hardened replacement for a dedicated password manager.</span>
      `;

      const enableLabel = document.createElement("label");
      enableLabel.className = "switch-row";

      const enableCopy = document.createElement("span");
      enableCopy.className = "switch-copy";
      enableCopy.innerHTML = "<strong>Enable local password manager</strong><small>Autofill and save credentials for webapp login forms after confirmation.</small>";

      const enableSwitch = document.createElement("input");
      enableSwitch.name = "passwordManagerEnabled";
      enableSwitch.type = "checkbox";
      enableSwitch.checked = settings.passwordManagerEnabled === true;

      const switchTrack = document.createElement("span");
      switchTrack.className = "switch-track";
      switchTrack.setAttribute("aria-hidden", "true");
      enableLabel.append(enableCopy, enableSwitch, switchTrack);

      const acceptLabel = document.createElement("label");
      acceptLabel.className = "checkbox-row";

      const acceptCheckbox = document.createElement("input");
      acceptCheckbox.name = "passwordManagerDisclaimerAccepted";
      acceptCheckbox.type = "checkbox";
      acceptCheckbox.checked = settings.passwordManagerDisclaimerAccepted === true;

      const acceptCopy = document.createElement("span");
      acceptCopy.textContent = "I understand this is a minimal local password manager and accept the risk.";
      acceptLabel.append(acceptCheckbox, acceptCopy);

      const error = document.createElement("p");
      error.className = "form-error";
      error.setAttribute("role", "alert");
      error.hidden = true;

      form.append(heading, disclaimer, enableLabel, acceptLabel, error);
      applyFormControls(form);

      bindSettingsForm({
        root: shell,
        form,
        error,
        getValues: () => ({
          passwordManagerEnabled: enableSwitch.checked,
          passwordManagerDisclaimerAccepted: acceptCheckbox.checked
        }),
        validate(values) {
          return values.passwordManagerEnabled && !values.passwordManagerDisclaimerAccepted
            ? "Accept the security disclaimer before enabling the password manager."
            : "";
        },
        onSubmit
      });

      shell.append(form);
      return shell;
    }

    function createGlobalMcpSettingsForm() {
      const shell = document.createElement("section");
      shell.className = "project-form-page mcp-settings";
      const form = document.createElement("form");
      form.className = "project-form";

      const heading = document.createElement("div");
      heading.className = "form-heading";
      const title = document.createElement("h3");
      title.textContent = "MCP server";
      const copy = document.createElement("p");
      copy.textContent = "Let authenticated local agents inspect active pane layouts and select pane entries.";
      heading.append(title, copy);

      const enableLabel = document.createElement("label");
      enableLabel.className = "switch-row";
      const enableCopy = document.createElement("span");
      enableCopy.className = "switch-copy";
      enableCopy.innerHTML = "<strong>Enable local MCP server</strong><small>Listen only on 127.0.0.1 using Streamable HTTP and bearer-token authentication.</small>";
      const enableInput = document.createElement("input");
      enableInput.type = "checkbox";
      enableInput.name = "mcpEnabled";
      const switchTrack = document.createElement("span");
      switchTrack.className = "switch-track";
      switchTrack.setAttribute("aria-hidden", "true");
      enableLabel.append(enableCopy, enableInput, switchTrack);

      const portLabel = document.createElement("label");
      portLabel.textContent = "Port";
      const portInput = document.createElement("input");
      portInput.type = "number";
      portInput.name = "mcpPort";
      portInput.min = "1024";
      portInput.max = "65535";
      portInput.required = true;
      portLabel.append(portInput);

      function createReadOnlyRow(labelText: string, input: HTMLInputElement) {
        const label = document.createElement("label");
        label.textContent = labelText;
        const control = document.createElement("div");
        control.className = "path-picker";
        input.readOnly = true;
        input.autocomplete = "off";
        const copyButton = document.createElement("button");
        copyButton.className = "secondary-button";
        copyButton.type = "button";
        copyButton.textContent = "Copy";
        copyButton.addEventListener("click", async () => {
          try {
            if (!boatyard.writeClipboardText) {
              throw new Error("Clipboard access is unavailable.");
            }
            await boatyard.writeClipboardText(input.value);
            copyButton.textContent = "Copied";
            setTimeout(() => { copyButton.textContent = "Copy"; }, 1200);
          } catch (copyError) {
            error.textContent = asErrorMessage(copyError);
            error.hidden = false;
          }
        });
        control.append(input, copyButton);
        label.append(control);
        return { label, control };
      }

      const endpointInput = document.createElement("input");
      endpointInput.type = "text";
      const endpointRow = createReadOnlyRow("Endpoint", endpointInput);
      const tokenInput = document.createElement("input");
      tokenInput.type = "password";
      const tokenRow = createReadOnlyRow("Bearer token", tokenInput);
      const revealButton = document.createElement("button");
      revealButton.className = "secondary-button";
      revealButton.type = "button";
      revealButton.textContent = "Reveal";
      revealButton.addEventListener("click", () => {
        const revealing = tokenInput.type === "password";
        tokenInput.type = revealing ? "text" : "password";
        revealButton.textContent = revealing ? "Hide" : "Reveal";
      });
      tokenRow.control.append(revealButton);

      const status = document.createElement("p");
      status.className = "form-hint";
      status.setAttribute("role", "status");
      const error = document.createElement("p");
      error.className = "form-error";
      error.setAttribute("role", "alert");
      error.hidden = true;

      const actions = document.createElement("div");
      actions.className = "form-actions";
      const rotateButton = document.createElement("button");
      rotateButton.className = "secondary-button";
      rotateButton.type = "button";
      rotateButton.textContent = "Rotate token";
      const applyButton = document.createElement("button");
      applyButton.className = "primary-button";
      applyButton.type = "submit";
      applyButton.textContent = "Apply";
      actions.append(rotateButton, applyButton);
      const skillSettings = createMcpSkillSettings({ boatyard });

      function applyStatus(value: unknown) {
        const next = value && typeof value === "object" && !Array.isArray(value)
          ? value as UnknownRecord
          : {};
        enableInput.checked = next.enabled === true;
        portInput.value = String(next.port || "");
        endpointInput.value = String(next.endpoint || "");
        tokenInput.value = String(next.token || "");
        const serviceError = String(next.error || "");
        error.textContent = serviceError;
        error.hidden = !serviceError;
        status.textContent = next.listening === true
          ? "Listening on localhost."
          : next.enabled === true ? "Enabled, but not listening." : "Disabled.";
        skillSettings.dispatchEvent(new CustomEvent("mcp-status-changed"));
      }

      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        error.hidden = true;
        applyButton.disabled = true;
        try {
          if (!boatyard.updateMcpSettings) {
            throw new Error("MCP settings are unavailable.");
          }
          applyStatus(await boatyard.updateMcpSettings({
            enabled: enableInput.checked,
            port: Number(portInput.value)
          }));
        } catch (submitError) {
          error.textContent = asErrorMessage(submitError);
          error.hidden = false;
        } finally {
          applyButton.disabled = false;
        }
      });

      rotateButton.addEventListener("click", async () => {
        if (!window.confirm("Rotate the manual MCP token? Agent connections installed by Boatyard use separate managed tokens and will keep working.")) {
          return;
        }
        error.hidden = true;
        rotateButton.disabled = true;
        try {
          if (!boatyard.rotateMcpToken) {
            throw new Error("MCP token rotation is unavailable.");
          }
          applyStatus(await boatyard.rotateMcpToken());
        } catch (rotateError) {
          error.textContent = asErrorMessage(rotateError);
          error.hidden = false;
        } finally {
          rotateButton.disabled = false;
        }
      });

      form.append(
        heading,
        enableLabel,
        portLabel,
        endpointRow.label,
        tokenRow.label,
        status,
        error,
        actions,
        skillSettings
      );
      applyFormControls(form);
      shell.append(form);
      if (boatyard.getMcpStatus) {
        void boatyard.getMcpStatus().then(applyStatus).catch((loadError: unknown) => {
          error.textContent = asErrorMessage(loadError);
          error.hidden = false;
        });
      }
      return shell;
    }

    function createGlobalWebAppOpenRulesSettingsForm({ settings, onSubmit }: GlobalSettingsFormOptions) {
      return webAppOpenRulesSettings.createGlobalWebAppOpenRulesSettingsForm({ settings, onSubmit });
    }

    function createGlobalWidgetsSettingsView() {
      const shell = document.createElement("section");
      shell.className = "project-form-page widgets-settings-page";

      const heading = document.createElement("div");
      heading.className = "form-heading";

      const headingTitle = document.createElement("h3");
      headingTitle.textContent = "Widgets";

      const headingCopy = document.createElement("p");
      headingCopy.textContent = "Installed widget plugins available to Boatyard.";
      heading.append(headingTitle, headingCopy);

      const list = document.createElement("div");
      list.className = "installed-widget-list";

      for (const widget of getInstalledWidgets().map(asWidgetDefinition)) {
        const item = document.createElement("article");
        item.className = "installed-widget-item";

        const titleRow = document.createElement("div");
        titleRow.className = "installed-widget-title";

        const title = document.createElement("h4");
        title.textContent = widget.name;

        const status = document.createElement("span");
        status.className = `widget-status ${widget.status}`;
        status.textContent = widget.status;

        titleRow.append(title, status);

        const description = document.createElement("p");
        description.textContent = widget.description || "No description provided.";

        const meta = document.createElement("div");
        meta.className = "installed-widget-meta";

        for (const value of [...widget.scopes, widget.category, widget.provider]) {
          const chip = document.createElement("span");
          chip.textContent = value;
          meta.append(chip);
        }

        item.append(titleRow, description, meta);
        list.append(item);
      }

      shell.append(heading, list);
      return shell;
    }

    function createGlobalPluginsSettingsView() {
      const shell = document.createElement("section");
      shell.className = "project-form-page plugins-settings-page";

      const heading = document.createElement("div");
      heading.className = "form-heading";

      const headingTitle = document.createElement("h3");
      headingTitle.textContent = "Plugins";

      const headingCopy = document.createElement("p");
      headingCopy.textContent = "Installed plugins and their Boatyard contributions.";
      heading.append(headingTitle, headingCopy);

      const toolbar = document.createElement("div");
      toolbar.className = "installed-plugin-toolbar";

      const searchInput = document.createElement("input");
      searchInput.type = "search";
      searchInput.autocomplete = "off";
      searchInput.placeholder = "Filter plugins...";
      searchInput.setAttribute("aria-label", "Filter plugins");
      applyFormControl(searchInput);

      const statusSelect = document.createElement("select");
      statusSelect.setAttribute("aria-label", "Filter plugins by status");
      applyFormControl(statusSelect);
      for (const [value, label] of [
        ["all", "All statuses"],
        ["ready", "Ready"],
        ["attention", "Needs attention"],
        ["error", "Unavailable"],
        ["disabled", "Disabled"]
      ]) {
        const option = document.createElement("option");
        option.value = value;
        option.textContent = label;
        statusSelect.append(option);
      }
      toolbar.append(searchInput, statusSelect);

      const list = document.createElement("div");
      list.className = "installed-plugin-list";

      const toggleEntries = new Map<string, {
        initialEnabled: boolean;
        toggle: HTMLInputElement;
      }>();
      const filterEntries: Array<{
        item: HTMLElement;
        plugin: {
          description: string;
          id: string;
          name: string;
          statusState: string;
          statusSummary: string;
        };
      }> = [];

      for (const plugin of globalScope.BoatyardPluginRegistry?.list() || []) {
        const status = globalScope.BoatyardPluginRegistry.getStatus(plugin.id);
        const statusState = status?.state || "unknown";
        const statusSummary = status?.summary || plugin.description || "No plugin status provided.";
        const globalSettingsSections = getPluginGlobalSettingsSections()
          .map(asPluginSettingsSection)
          .filter((section) => section.pluginId === plugin.id);
        const item = document.createElement("article");
        item.className = "installed-plugin-item";
        item.dataset.statusGroup = getGlobalPluginStatusGroup(statusState);

        const summary = document.createElement("div");
        summary.className = "installed-plugin-summary";

        const titleRow = document.createElement("div");
        titleRow.className = "installed-plugin-title";
        const title = document.createElement("h4");
        title.textContent = plugin.name;

        const statusBadge = document.createElement("span");
        statusBadge.className = `plugin-status ${statusState}`;
        statusBadge.textContent = statusState.replace(/([a-z])([A-Z])/g, "$1 $2");

        titleRow.append(title, statusBadge);

        const description = document.createElement("p");
        description.textContent = statusSummary;
        summary.append(titleRow, description);

        const meta = document.createElement("div");
        meta.className = "installed-plugin-meta";

        const identity = document.createElement("span");
        identity.textContent = `${plugin.id} · v${plugin.version}`;

        const contributionCounts: Array<[string, number]> = [
          ["widget", plugin.contributes?.widgets?.length || 0],
          ["pane", plugin.contributes?.panes?.length || 0],
          ["service", plugin.contributes?.services?.length || 0],
          ["tool", plugin.contributes?.tools?.length || 0]
        ];
        const contributions = document.createElement("span");
        contributions.textContent = contributionCounts
          .filter(([, count]) => count > 0)
          .map(([label, count]) => `${count} ${label}${count === 1 ? "" : "s"}`)
          .join(" · ") || "No contributions";
        meta.append(identity, contributions);

        const controls = document.createElement("label");
        controls.className = "plugin-toggle-row";

        const controlCopy = document.createElement("span");
        controlCopy.textContent = plugin.enabled ? "Enabled" : "Disabled";

        const toggle = document.createElement("input");
        toggle.type = "checkbox";
        toggle.checked = plugin.enabled !== false;

        const switchTrack = document.createElement("span");
        switchTrack.className = "switch-track";
        switchTrack.setAttribute("aria-hidden", "true");

        controls.append(controlCopy, toggle, switchTrack);
        toggleEntries.set(plugin.id, {
          initialEnabled: toggle.checked,
          toggle
        });

        const settingsButton = document.createElement("button");
        settingsButton.className = "plugin-settings-button";
        settingsButton.type = "button";
        settingsButton.title = `${plugin.name} settings`;
        settingsButton.setAttribute("aria-label", `${plugin.name} settings`);
        settingsButton.textContent = "Settings";
        settingsButton.hidden = !globalSettingsSections.length;
        settingsButton.addEventListener("click", () => {
          openGlobalPluginSettingsDialog(plugin, globalSettingsSections);
        });

        const reloadButton = document.createElement("button");
        reloadButton.className = "plugin-reload-button";
        reloadButton.type = "button";
        reloadButton.textContent = "Reload";
        reloadButton.disabled = plugin.enabled === false;
        reloadButton.addEventListener("click", () => {
          try {
            globalScope.BoatyardPluginRegistry.reload(plugin.id);
          } catch (error) {
            console.error(`Could not reload plugin ${plugin.id}:`, error);
          }
        });

        const titleActions = document.createElement("div");
        titleActions.className = "installed-plugin-actions";
        titleActions.append(settingsButton, reloadButton, controls);

        toggle.addEventListener("change", () => {
          controlCopy.textContent = toggle.checked ? "Enabled" : "Disabled";
          reloadButton.disabled = !toggle.checked;
        });

        item.append(summary, meta, titleActions);
        list.append(item);
        filterEntries.push({
          item,
          plugin: {
            id: plugin.id,
            name: plugin.name,
            description: plugin.description || "",
            statusState,
            statusSummary
          }
        });
      }

      const emptyFilter = document.createElement("p");
      emptyFilter.className = "settings-empty-state installed-plugin-filter-empty";
      emptyFilter.textContent = "No plugins match these filters.";
      emptyFilter.hidden = true;

      function filterPlugins() {
        let visibleCount = 0;
        for (const entry of filterEntries) {
          const visible = matchesGlobalPluginFilter(
            entry.plugin,
            searchInput.value,
            statusSelect.value
          );
          entry.item.hidden = !visible;
          visibleCount += visible ? 1 : 0;
        }
        emptyFilter.hidden = visibleCount > 0 || filterEntries.length === 0;
      }
      searchInput.addEventListener("input", filterPlugins);
      statusSelect.addEventListener("change", filterPlugins);

      if (!list.children.length) {
        const empty = document.createElement("p");
        empty.className = "settings-empty-state";
        empty.textContent = "No plugins installed.";
        list.append(empty);
      }

      const error = document.createElement("p");
      error.className = "form-error";
      error.setAttribute("role", "alert");
      error.hidden = true;

      registerSettingsFormController(shell, {
        getState() {
          return Object.fromEntries(
            [...toggleEntries].map(([pluginId, { toggle }]) => [pluginId, toggle.checked])
          );
        },
        async save() {
          error.textContent = "";
          error.hidden = true;
          try {
            for (const [pluginId, entry] of toggleEntries) {
              if (entry.toggle.checked !== entry.initialEnabled) {
                await updatePluginEnabled(pluginId, entry.toggle.checked);
                entry.initialEnabled = entry.toggle.checked;
              }
            }
          } catch (saveError) {
            error.textContent = asErrorMessage(saveError);
            error.hidden = false;
            throw saveError;
          }
        }
      });

      shell.append(heading, toolbar, list, emptyFilter, error);
      return shell;
    }

    function openGlobalPluginSettingsDialog(plugin: PluginListEntry, sections: PluginSettingsSection[]) {
      const dialog = document.createElement("dialog");
      dialog.className = "plugin-settings-dialog";

      const panel = document.createElement("div");
      panel.className = "plugin-settings-dialog-panel";

      const header = document.createElement("header");
      header.className = "plugin-settings-dialog-header";

      const title = document.createElement("h3");
      title.textContent = `${plugin.name} settings`;

      const closeButton = document.createElement("button");
      closeButton.className = "icon-button";
      closeButton.type = "button";
      closeButton.title = "Close";
      closeButton.setAttribute("aria-label", "Close");
      closeButton.textContent = "X";
      closeButton.addEventListener("click", () => dialog.close());

      header.append(title, closeButton);
      panel.append(header);

      for (const section of sections) {
        panel.append(createGlobalPluginSettingsForm(section, {
          onSaved() {
            dialog.close();
          }
        }));
      }

      dialog.append(panel);
      void showOverlayDialog(dialog, {
        freeze: "overlap",
        removeOnClose: true
      });
    }

    function createGlobalPluginSettingsForm(section: PluginSettingsSection, options: PluginSettingsOptions = {}) {
      const form = document.createElement("form");
      form.className = "plugin-global-settings-form";

      const pluginConfig = getGlobalPluginConfig(section.pluginId);
      const inputs = new Map<string, PluginFieldState>();

      for (const field of section.fields as PluginGlobalSettingsField[]) {
        const showChoices = field.type === "select" && (field.options?.length || 0) > 1
          && (field.options?.length || 0) < 7;
        const label = document.createElement(showChoices ? "fieldset" : "label");
        if (showChoices) {
          label.className = "plugin-settings-choices";
          const legend = document.createElement("legend");
          legend.textContent = field.label;
          label.append(legend);
        } else {
          label.textContent = field.label;
        }

        const input = field.type === "select"
          ? document.createElement("select")
          : document.createElement("input");
        input.name = field.key;
        if (input instanceof HTMLInputElement) {
          input.type = field.type || "text";
        }
        input.autocomplete = "off";
        if ("placeholder" in input) {
          input.placeholder = field.placeholder || "";
        }
        if ("readOnly" in input) {
          input.readOnly = field.readOnly === true;
        }
        const defaultValue = globalScope.BoatyardPluginSettingsFields.resolveFieldDefault(field);
        input.dataset.defaultValue = String(defaultValue || "");
        if (input instanceof HTMLSelectElement) {
          for (const optionDefinition of field.options || []) {
            const option = document.createElement("option");
            option.value = String(optionDefinition.value || "");
            option.textContent = optionDefinition.label || option.value;
            input.append(option);
          }
        }
        input.value = String(pluginConfig[field.key] || input.dataset.defaultValue);
        label.append(input);
        if (field.description) {
          const description = document.createElement("small");
          description.className = "plugin-settings-field-description";
          description.textContent = field.description;
          label.append(description);
        }
        const fieldState: PluginFieldState = { field, input, action: null };
        if (showChoices && input instanceof HTMLSelectElement) {
          // Keep the select as the value adapter used by plugin validation and field actions.
          input.hidden = true;
          const choices = document.createElement("div");
          choices.className = "plugin-settings-choice-options";
          const radios: HTMLInputElement[] = [];
          for (const option of Array.from(input.options)) {
            const choice = document.createElement("label");
            const radio = document.createElement("input");
            radio.type = "radio";
            radio.name = field.key;
            radio.value = option.value;
            radio.checked = input.value === option.value;
            radio.disabled = field.readOnly === true;
            radio.addEventListener("change", () => {
              if (!radio.checked) return;
              input.value = radio.value;
              input.dataset.edited = "true";
              input.dispatchEvent(new Event("input", { bubbles: true }));
              input.dispatchEvent(new Event("change", { bubbles: true }));
            });
            radios.push(radio);
            choice.append(radio, document.createTextNode(option.textContent || option.value));
            choices.append(choice);
          }
          fieldState.syncChoices = () => {
            for (const radio of radios) radio.checked = radio.value === input.value;
          };
          input.addEventListener("change", fieldState.syncChoices);
          input.after(choices);
        }

        if (field.action) {
          const fieldAction = field.action;
          const action = document.createElement("div");
          action.className = "field-action";
          action.hidden = fieldAction.hidden !== false;

          const actionMessage = document.createElement("span");
          actionMessage.textContent = fieldAction.message || "";

          const actionButton = document.createElement("button");
          actionButton.className = "secondary-button";
          actionButton.type = "button";
          actionButton.textContent = fieldAction.label || "Run";
          actionButton.addEventListener("click", async () => {
            if (typeof fieldAction.run !== "function") {
              return;
            }

            error.hidden = true;
            error.textContent = "";
            actionButton.disabled = true;
            const originalLabel = actionButton.textContent;
            actionButton.textContent = fieldAction.pendingLabel || "Working...";

            try {
              await fieldAction.run({
                globalConfig: pluginConfig,
                fields: createPluginFieldApi(inputs)
              });
            } catch (actionError) {
              error.textContent = asErrorMessage(actionError);
              error.hidden = false;
            } finally {
              actionButton.disabled = false;
              actionButton.textContent = originalLabel;
            }
          });

          action.append(actionMessage, actionButton);
          label.append(action);
          fieldState.action = { element: action, message: actionMessage, button: actionButton };
        }

        inputs.set(field.key, fieldState);
        form.append(label);
      }

      const error = document.createElement("p");
      error.className = "form-error";
      error.hidden = true;

      const actions = document.createElement("div");
      actions.className = "form-actions";

      const submitButton = document.createElement("button");
      submitButton.className = "primary-button";
      submitButton.type = "submit";
      submitButton.textContent = "Save";

      actions.append(submitButton);
      form.append(error, actions);
      applyFormControls(form);

      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        error.hidden = true;
        error.textContent = "";

        try {
          const values: UnknownRecord = {};
          for (const [key, { field, input }] of inputs) {
            if (field.persist === false) {
              continue;
            }

            values[key] = readPluginSettingsFieldValue(field, input);
          }

          await updateGlobalPluginConfig(section.pluginId, values);
          if (typeof options.onSaved === "function") {
            options.onSaved();
          } else {
            renderGlobalSettingsPage();
          }
        } catch (submitError) {
          error.textContent = asErrorMessage(submitError);
          error.hidden = false;
        }
      });

      return form;
    }

    function createPluginFieldApi(inputs: Map<string, PluginFieldState>): PluginFieldApi {
      return Object.freeze({
        getValue(key: string) {
          return inputs.get(key)?.input.value || "";
        },
        setValue(key: string, value: unknown, options: PluginFieldApiSetOptions = {}) {
          const input = inputs.get(key)?.input;
          if (!input) {
            return false;
          }

          if (options.ifUnedited && input.dataset.edited) {
            return false;
          }

          input.value = String(value || "");
          inputs.get(key)?.syncChoices?.();
          if (options.markEdited) {
            input.dataset.edited = "true";
          }
          return true;
        },
        isEdited(key: string) {
          return inputs.get(key)?.input.dataset.edited === "true";
        },
        setDefaultValue(key: string, value: unknown) {
          const input = inputs.get(key)?.input;
          if (!input) {
            return false;
          }

          const nextValue = String(value || "");
          input.dataset.defaultValue = nextValue;
          if ("placeholder" in input) {
            input.placeholder = nextValue || inputs.get(key)?.field.placeholder || "";
          }
          return true;
        },
        setActionVisible(key: string, visible: boolean) {
          const action = inputs.get(key)?.action;
          if (!action) {
            return false;
          }

          action.element.hidden = !visible;
          return true;
        },
        setActionMessage(key: string, message: unknown) {
          const action = inputs.get(key)?.action;
          if (!action) {
            return false;
          }

          action.message.textContent = String(message || "");
          return true;
        }
      });
    }

    return {
      createGlobalMcpSettingsForm,
      createGlobalRemoteSettingsForm: () => createRemoteAccessSettingsForms(boatyard, applyFormControls),
      createGlobalPasswordManagerSettingsForm,
      createGlobalPluginsSettingsView,
      createGlobalPresentationSettingsForm,
      createGlobalProjectsSettingsForm,
      createGlobalTerminalSettingsForm,
      createGlobalWebAppOpenRulesSettingsForm,
      createGlobalWidgetsSettingsView
    };
}
