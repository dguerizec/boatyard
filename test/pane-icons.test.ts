"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const {
  createPaneIcon,
  createPaneIconLabel,
  getPaneFaviconUrl,
  getPaneIconInitial,
  haveSamePaneOrigin,
  needsLightPaneFavicon,
  shouldUseIconOnlyPaneTab,
  updatePaneFaviconElements
} = require(`${process.cwd()}/build/renderer/paneIcons`);
const { createProjectWebApps } = require(`${process.cwd()}/build/renderer/projectWebApps`);
const { createRendererWebAppRuntime } = require(`${process.cwd()}/build/renderer/rendererWebAppRuntime`);

type FakeEventHandler = () => void;

class FakeClassList {
  values = new Set<string>();

  add(...names: string[]) {
    for (const name of names) {
      this.values.add(name);
    }
  }

  contains(name: string) {
    return this.values.has(name);
  }

  remove(...names: string[]) {
    for (const name of names) {
      this.values.delete(name);
    }
  }

  toggle(name: string, force?: boolean) {
    const enabled = force ?? !this.values.has(name);
    if (enabled) {
      this.values.add(name);
    } else {
      this.values.delete(name);
    }
    return enabled;
  }
}

class FakeElement {
  alt = "";
  attributes = new Map<string, string>();
  children: FakeElement[] = [];
  classList = new FakeClassList();
  className = "";
  dataset: Record<string, string> = {};
  src = "";
  tagName: string;
  textContent = "";
  private listeners = new Map<string, FakeEventHandler[]>();

  constructor(tagName: string) {
    this.tagName = tagName;
  }

  addEventListener(name: string, handler: FakeEventHandler) {
    const handlers = this.listeners.get(name) || [];
    handlers.push(handler);
    this.listeners.set(name, handlers);
  }

  append(...children: FakeElement[]) {
    this.children.push(...children);
  }

  replaceChildren(...children: FakeElement[]) {
    this.children = children;
  }

  setAttribute(name: string, value: string) {
    this.attributes.set(name, value);
  }

  trigger(name: string) {
    for (const handler of this.listeners.get(name) || []) {
      handler();
    }
  }
}

function withFakeDocument(callback: (elements: FakeElement[]) => void) {
  const originalDocument = globalThis.document;
  const elements: FakeElement[] = [];
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: {
      baseURI: "file:///workspace/example/build/renderer/index.html",
      createElement: (tagName: string) => {
        const element = new FakeElement(tagName);
        elements.push(element);
        return element;
      },
      createElementNS: (_namespace: string, tagName: string) => {
        const element = new FakeElement(tagName);
        elements.push(element);
        return element;
      },
      querySelectorAll: () => elements.filter((element) => element.className === "pane-icon")
    }
  });

  try {
    callback(elements);
  } finally {
    Object.defineProperty(globalThis, "document", {
      configurable: true,
      value: originalDocument
    });
  }
}

test("pane icon fallbacks use the content name instead of its menu prefix", () => {
  assert.equal(getPaneIconInitial("URL: PickATube"), "P");
  assert.equal(getPaneIconInitial("Pier"), "P");
  assert.equal(getPaneIconInitial("---"), "?");
});

test("compact pane tabs and plugin overrides both enable icon-only tabs", () => {
  assert.equal(shouldUseIconOnlyPaneTab(false, false), false);
  assert.equal(shouldUseIconOnlyPaneTab(true, false), true);
  assert.equal(shouldUseIconOnlyPaneTab(false, true), true);
});

test("pane favicons resolve from HTTP origins only", () => {
  assert.equal(getPaneFaviconUrl("https://pier.example.test/dashboard"), "https://pier.example.test/favicon.ico");
  assert.equal(getPaneFaviconUrl("http://localhost:4173/worktree"), "http://localhost:4173/favicon.ico");
  assert.equal(getPaneFaviconUrl("file:///workspace/example/index.html"), "");
  assert.equal(getPaneFaviconUrl("not a URL"), "");
});

test("page favicons remain valid for navigation within the same origin", () => {
  assert.equal(
    haveSamePaneOrigin(
      "https://app.example.test/dashboard",
      "https://app.example.test/settings?tab=profile"
    ),
    true
  );
  assert.equal(
    haveSamePaneOrigin("https://app.example.test", "https://admin.example.test"),
    false
  );
  assert.equal(
    haveSamePaneOrigin("http://app.example.test", "https://app.example.test"),
    false
  );
});

test("GitHub favicons use a light variant on the dark pane chrome", () => {
  assert.equal(needsLightPaneFavicon("https://github.com/dguerizec/boatyard"), true);
  assert.equal(needsLightPaneFavicon("https://api.github.com/repos/dguerizec/boatyard"), true);
  assert.equal(needsLightPaneFavicon("https://gitlab.com/dguerizec/boatyard"), false);
});

test("pane icon labels render favicon and name, then fall back to the initial", () => {
  withFakeDocument(() => {
    const content = createPaneIconLabel({
      label: "URL: PickATube",
      url: "https://picka.tube/watch"
    }, "PickATube") as FakeElement;
    const icon = content.children[0];
    const image = icon.children[0];

    assert.equal(content.className, "pane-icon-label");
    assert.equal(image.tagName, "img");
    assert.equal(image.src, "https://picka.tube/favicon.ico");
    assert.equal(content.children[1].textContent, "PickATube");

    image.trigger("error");
    assert.equal(icon.classList.contains("initial"), true);
    assert.equal(icon.children[0].textContent, "P");
  });
});

test("page-reported favicons take precedence over the conventional origin path", () => {
  withFakeDocument(() => {
    const icon = createPaneIcon({
      faviconUrl: "https://app.example.test/assets/favicon.svg",
      key: "pane-1:app",
      label: "App",
      url: "https://app.example.test/dashboard"
    }) as FakeElement;

    assert.equal(icon.children[0].src, "https://app.example.test/assets/favicon.svg");
  });
});

test("page favicon events update icons that are already visible", () => {
  withFakeDocument(() => {
    const icon = createPaneIcon({
      key: "pane-1:app",
      label: "App",
      url: "https://app.example.test/dashboard"
    }) as FakeElement;
    assert.equal(icon.children[0].src, "https://app.example.test/favicon.ico");

    assert.equal(updatePaneFaviconElements(
      "pane-1:app",
      "https://cdn.example.test/app-icon.png",
      "https://app.example.test/dashboard"
    ), 1);
    assert.equal(icon.children[0].src, "https://cdn.example.test/app-icon.png");
  });
});

test("same-origin URL updates preserve the cached page favicon", () => {
  withFakeDocument(() => {
    const project = {
      id: "project-1",
      sourcePath: "/workspace/example",
      urls: [{ id: "app", label: "App", url: "https://app.example.test/dashboard" }]
    };
    const runtime = createRendererWebAppRuntime({
      boatyard: {} as never,
      findFirstPaneNode: () => null,
      findPaneNode: () => null,
      findPaneNodeBySelectedWebApp: () => null,
      getCurrentProject: () => project,
      getCurrentView: () => "project",
      getGlobalPluginConfig: () => ({}),
      getGlobalWorkspace: () => project,
      getPaneLayout: () => ({ type: "pane", id: "pane-1" }),
      getPluginPaneDefinitions: () => [],
      getProjectPluginConfig: () => ({}),
      getProjectWidgetPanes: () => [],
      getProjects: () => [project],
      getSettings: () => ({}),
      isGlobalWorkspace: () => false,
      paneLayoutState: {
        setSelectedWebAppForPane: () => undefined,
        setSelectedWebAppForProject: () => undefined
      },
      persistPaneLayout: () => undefined,
      renderWorkspacePaneArea: () => undefined
    });
    const key = "pane-1:url:app";
    const getFavicon = () => runtime.getProjectWebApps(project, "pane-1")
      .find((webApp: { key?: string }) => webApp.key === key)?.faviconUrl;

    runtime.setCurrentWebAppFavicons(
      key,
      ["https://app.example.test/assets/favicon.svg"],
      "https://app.example.test/dashboard"
    );
    assert.equal(getFavicon(), "https://app.example.test/assets/favicon.svg");

    runtime.setCurrentWebAppUrl(key, "https://app.example.test/settings");
    assert.equal(getFavicon(), "https://app.example.test/assets/favicon.svg");

    runtime.setCurrentWebAppUrl(key, "https://other.example.test/");
    assert.equal(getFavicon(), "");
  });
});

test("fixed webapps ignore restored URLs but expose later live navigation", () => {
  withFakeDocument(() => {
    const project = {
      id: "project-1",
      sourcePath: "/workspace/example"
    };
    const runtime = createRendererWebAppRuntime({
      boatyard: {} as never,
      findFirstPaneNode: () => null,
      findPaneNode: () => null,
      findPaneNodeBySelectedWebApp: () => null,
      getCurrentProject: () => project,
      getCurrentView: () => "project",
      getGlobalPluginConfig: () => ({}),
      getGlobalWorkspace: () => project,
      getPaneLayout: () => ({ type: "pane", id: "pane-1" }),
      getPluginPaneDefinitions: () => [],
      getProjectPluginConfig: () => ({}),
      getProjectWidgetPanes: () => [],
      getProjects: () => [project],
      getSettings: () => ({}),
      isGlobalWorkspace: () => false,
      paneLayoutState: {
        setSelectedWebAppForPane: () => undefined,
        setSelectedWebAppForProject: () => undefined
      },
      persistPaneLayout: () => undefined,
      renderWorkspacePaneArea: () => undefined
    });
    const webApp = {
      id: "pier:main",
      key: "pane-1:pier:main",
      restoreUrl: false,
      url: "http://main.example.test/"
    };

    runtime.hydrateCurrentWebAppUrls({
      [webApp.key]: { url: "https://stale.example.test/" }
    });
    assert.equal(runtime.getCurrentWebAppUrl(webApp), "http://main.example.test/");

    runtime.setCurrentWebAppUrl(webApp.key, "https://google.com/");
    assert.equal(runtime.getCurrentWebAppUrl(webApp), "https://google.com/");
  });
});

test("opening an already selected webapp preserves the other pane surfaces", async () => {
  const project = {
    id: "project-1",
    sourcePath: "/workspace/example",
    urls: [{ id: "app", label: "App", url: "https://app.example.test/" }]
  };
  const paneNode = { type: "pane", id: "pane-1", selectedWebAppId: "url:app" };
  const navigations: unknown[][] = [];
  let renderCount = 0;
  const originalRequestAnimationFrame = globalThis.requestAnimationFrame;
  globalThis.requestAnimationFrame = ((callback: FrameRequestCallback) => {
    callback(0);
    return 1;
  }) as typeof requestAnimationFrame;

  try {
    const runtime = createRendererWebAppRuntime({
      boatyard: {
        navigateWebApp: async (...args: unknown[]) => {
          navigations.push(args);
        }
      } as never,
      findFirstPaneNode: () => paneNode,
      findPaneNode: () => paneNode,
      findPaneNodeBySelectedWebApp: (_layout: unknown, webAppId: string) => (
        webAppId === paneNode.selectedWebAppId ? paneNode : null
      ),
      getCurrentProject: () => project,
      getCurrentView: () => "project",
      getGlobalPluginConfig: () => ({}),
      getGlobalWorkspace: () => project,
      getPaneLayout: () => paneNode,
      getPluginPaneDefinitions: () => [],
      getProjectPluginConfig: () => ({}),
      getProjectWidgetPanes: () => [],
      getProjects: () => [project],
      getSettings: () => ({}),
      isGlobalWorkspace: () => false,
      paneLayoutState: {
        setSelectedWebAppForPane: () => undefined,
        setSelectedWebAppForProject: () => undefined
      },
      persistPaneLayout: () => undefined,
      renderWorkspacePaneArea: () => {
        renderCount += 1;
      }
    });

    assert.equal(runtime.openProjectWebApp(
      project.id,
      "url:app",
      "https://app.example.test/session/new"
    ), true);
    assert.equal(renderCount, 0);
    assert.deepEqual(navigations, [[
      "pane-1:url:app",
      "open",
      "https://app.example.test/session/new"
    ]]);

    assert.equal(runtime.openProjectWebApp(
      project.id,
      "url:app",
      "https://app.example.test/session/new"
    ), true);
    assert.equal(renderCount, 0);
    assert.equal(navigations.length, 1);

    assert.equal(runtime.openProjectWebAppInPage(
      project.id,
      "url:app",
      "https://app.example.test/session/soft"
    ), true);
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(navigations.slice(1), [
      [
        "pane-1:url:app",
        "soft-open",
        "https://app.example.test/session/soft"
      ],
      [
        "pane-1:url:app",
        "open",
        "https://app.example.test/session/soft"
      ]
    ]);
  } finally {
    globalThis.requestAnimationFrame = originalRequestAnimationFrame;
  }
});

test("activating a project webapp selects its project before opening the target URL", () => {
  const sourceProject = { id: "source-project", sourcePath: "/workspace/source" };
  const targetProject = { id: "target-project", sourcePath: "/workspace/target" };
  const unrelatedProject = { id: "unrelated-project", sourcePath: "/workspace/unrelated" };
  const sourcePane = { type: "pane", id: "source-pane", selectedWebAppId: "twicc-plugin" };
  const targetPane = { type: "pane", id: "target-pane", selectedWebAppId: "manual" };
  const unrelatedPane = { type: "pane", id: "unrelated-pane", selectedWebAppId: "manual" };
  const layouts = new Map([
    [sourceProject.id, sourcePane],
    [targetProject.id, targetPane],
    [unrelatedProject.id, unrelatedPane]
  ]);
  const navigations: unknown[][] = [];
  const steps: string[] = [];
  let currentProject = sourceProject;
  const originalRequestAnimationFrame = globalThis.requestAnimationFrame;
  globalThis.requestAnimationFrame = ((callback: FrameRequestCallback) => {
    callback(0);
    return 1;
  }) as typeof requestAnimationFrame;

  try {
    const runtime = createRendererWebAppRuntime({
      boatyard: {
        navigateWebApp: async (...args: unknown[]) => {
          steps.push("navigate");
          navigations.push(args);
        }
      } as never,
      findFirstPaneNode: (layout: unknown) => layout,
      findPaneNode: (layout: unknown) => layout,
      findPaneNodeBySelectedWebApp: (layout: { selectedWebAppId?: string }, webAppId: string) => (
        layout.selectedWebAppId === webAppId ? layout : null
      ),
      getCurrentProject: () => currentProject,
      getCurrentView: () => "project",
      getGlobalPluginConfig: () => ({}),
      getGlobalWorkspace: () => sourceProject,
      getPaneLayout: (project: { id: string }) => layouts.get(project.id),
      getPluginPaneDefinitions: (filter: { kind?: string }) => filter.kind === "wcv" ? [{
        id: "boatyard.twicc.pane",
        key: "twicc-plugin",
        kind: "wcv",
        pluginId: "boatyard.twicc",
        resolveUrl: ({ project }: { project?: { id?: string } }) => (
          project?.id === sourceProject.id
            ? "http://localhost:3500/project/source"
            : "http://localhost:3500/project/target"
        ),
        scope: "project",
        title: "Twicc",
        webAppId: "twicc-plugin"
      }] : [],
      getProjectPluginConfig: () => ({}),
      getProjectWidgetPanes: () => [],
      getProjects: () => [sourceProject, targetProject, unrelatedProject],
      getSettings: () => ({}),
      isGlobalWorkspace: () => false,
      paneLayoutState: {
        setSelectedWebAppForPane: () => undefined,
        setSelectedWebAppForProject: () => undefined
      },
      persistPaneLayout: () => undefined,
      renderWorkspacePaneArea: () => {
        steps.push("render");
      },
      selectProject: (projectId: string) => {
        steps.push("select");
        currentProject = projectId === targetProject.id ? targetProject : sourceProject;
      }
    });
    const targetUrl = "http://localhost:3500/project/target/session/session-1";
    const sourceSessionUrl = "http://localhost:3500/project/source/session/source-session";
    assert.equal(runtime.getProjectIdForWebAppKey("source-pane:twicc-plugin"), sourceProject.id);
    assert.equal(runtime.getProjectIdForWebAppKey("missing-pane:twicc-plugin"), "");
    assert.equal(runtime.setCurrentWebAppUrl("source-pane:twicc-plugin", sourceSessionUrl), "");
    assert.equal(runtime.setCurrentWebAppUrl("source-pane:twicc-plugin", targetUrl), sourceSessionUrl);
    currentProject = unrelatedProject;

    assert.equal(runtime.activateProjectWebApp(
      targetProject.id,
      "twicc-plugin",
      targetUrl,
      {
        restoreSourceWebAppUrl: sourceSessionUrl,
        sourceWebAppKey: "source-pane:twicc-plugin"
      }
    ), true);
    assert.deepEqual(steps, ["navigate", "select", "render", "navigate"]);
    assert.deepEqual(navigations, [
      [
        "source-pane:twicc-plugin",
        "home",
        sourceSessionUrl
      ],
      [
        "target-pane:twicc-plugin",
        "open",
        targetUrl
      ]
    ]);
    assert.equal(targetPane.selectedWebAppId, "twicc-plugin");
    const sourceTwiccWebApp = runtime.getProjectWebApps(sourceProject, "source-pane")
      .find((webApp: { id?: string }) => webApp.id === "twicc-plugin");
    assert.ok(sourceTwiccWebApp);
    assert.equal(
      runtime.getCurrentWebAppUrl(sourceTwiccWebApp),
      sourceSessionUrl
    );

    assert.equal(runtime.activateProjectWebApp(
      targetProject.id,
      "twicc-plugin",
      targetUrl,
      {
        restoreSourceWebAppUrl: sourceSessionUrl,
        sourceWebAppKey: "source-pane:twicc-plugin"
      }
    ), true);
    assert.deepEqual(steps, ["navigate", "select", "render", "navigate"]);
    assert.equal(runtime.activateProjectWebApp("missing-project", "twicc-plugin", targetUrl), false);
    assert.deepEqual(steps, ["navigate", "select", "render", "navigate"]);
  } finally {
    globalThis.requestAnimationFrame = originalRequestAnimationFrame;
  }
});

test("persisted same-origin favicons are restored before a webapp is selected", () => {
  withFakeDocument(() => {
    const project = {
      id: "project-1",
      sourcePath: "/workspace/example",
      urls: [{ id: "app", label: "App", url: "https://app.example.test/dashboard" }]
    };
    const runtime = createRendererWebAppRuntime({
      boatyard: {} as never,
      findFirstPaneNode: () => null,
      findPaneNode: () => null,
      findPaneNodeBySelectedWebApp: () => null,
      getCurrentProject: () => project,
      getCurrentView: () => "project",
      getGlobalPluginConfig: () => ({}),
      getGlobalWorkspace: () => project,
      getPaneLayout: () => ({ type: "pane", id: "pane-1" }),
      getPluginPaneDefinitions: () => [],
      getProjectPluginConfig: () => ({}),
      getProjectWidgetPanes: () => [],
      getProjects: () => [project],
      getSettings: () => ({}),
      isGlobalWorkspace: () => false,
      paneLayoutState: {
        setSelectedWebAppForPane: () => undefined,
        setSelectedWebAppForProject: () => undefined
      },
      persistPaneLayout: () => undefined,
      renderWorkspacePaneArea: () => undefined
    });
    const key = "pane-1:url:app";

    runtime.hydrateCurrentWebAppUrls({
      [key]: {
        faviconPageUrl: "https://app.example.test/previous-route",
        faviconUrl: "https://app.example.test/assets/favicon.svg",
        url: "https://app.example.test/dashboard"
      }
    });

    assert.equal(runtime.getWebAppFavicon(key), "https://app.example.test/assets/favicon.svg");
  });
});

test("known pane tool icons take precedence over URL favicons", () => {
  withFakeDocument(() => {
    const icon = createPaneIcon({
      icon: "terminal",
      label: "Terminal",
      url: "https://example.test"
    }) as FakeElement;

    assert.equal(icon.classList.contains("tool"), true);
    assert.equal(icon.children[0].tagName, "svg");

    const linkIcon = createPaneIcon({
      icon: "link",
      label: "URL"
    }) as FakeElement;
    assert.equal(linkIcon.classList.contains("tool"), true);
    assert.equal(linkIcon.children[0].tagName, "svg");

    const gitIcon = createPaneIcon({
      icon: "git",
      label: "Repo",
      url: "https://gitlab.com/example/project"
    }) as FakeElement;
    assert.equal(gitIcon.classList.contains("tool"), true);
    assert.equal(gitIcon.children[0].tagName, "svg");
  });
});

test("GitHub pane icons mark their favicon for dark-theme contrast", () => {
  withFakeDocument(() => {
    const icon = createPaneIcon({
      label: "Repo",
      url: "https://github.com/dguerizec/boatyard"
    }) as FakeElement;
    const image = icon.children[0];

    assert.equal(image.classList.contains("light-on-dark"), true);
  });
});

test("project webapps expose built-in icons and leave URL panes eligible for favicons", () => {
  const projectWebApps = createProjectWebApps({
    findPaneNode: () => null,
    getGlobalPluginConfig: () => ({}),
    getPaneLayout: () => ({ type: "pane", id: "pane-1" }),
    getPluginPaneDefinitions: ({ kind }: { kind?: string }) => kind === "wcv"
      ? [{
          key: "pier",
          kind: "wcv",
          pluginId: "boatyard.pier",
          resolveUrl: () => "https://pier.example.test/project",
          title: "Pier",
          webAppId: "pier"
        }, {
          key: "twicc-plugin",
          kind: "wcv",
          pluginId: "boatyard.twicc",
          resolveNavigation: () => ({
            items: [{
              id: "sessions",
              label: "Sessions",
              url: "https://twicc.example.test/project/example",
              webAppId: "twicc-plugin"
            }],
            showAddressBar: false
          }),
          renderSidePanel: () => {},
          resolveSidePanel: () => ({
            defaultOpen: true,
            position: "left",
            title: "Sessions"
          }),
          resolveUrl: () => "https://twicc.example.test/project/example",
          title: "Twicc",
          webAppId: "twicc-plugin"
        }, {
          isAvailable: ({ project }: { project: { repoUrl?: string } }) => project.repoUrl?.includes("github.com") === true,
          key: "github",
          kind: "wcv",
          pluginId: "boatyard.github",
          replacesWebAppIds: ["repo"],
          resolveUrl: ({ project }: { project: { repoUrl?: string } }) => project.repoUrl || "",
          title: "GitHub",
          webAppId: "boatyard.github.repository"
        }, {
          isAvailable: () => false,
          key: "unavailable",
          kind: "wcv",
          pluginId: "vendor.unavailable",
          resolveUrl: () => "https://unavailable.example.test",
          title: "Unavailable",
          webAppId: "unavailable"
        }]
      : kind === "dom"
        ? [{
            key: "twicc-session-flow",
            kind: "dom",
            parentLabel: "Twicc",
            parentWebAppId: "twicc-plugin",
            pluginId: "boatyard.twicc",
            render: () => {},
            showInMenu: false,
            title: "Session Flow",
            webAppId: "twicc-session-flow"
          }]
        : [],
    getProjectPluginConfig: () => ({}),
    getProjectWidgetPanes: () => [{ id: "primary", label: "Widgets" }],
    getWebAppFavicon: () => "",
    isGlobalWorkspace: () => false
  });
  const webApps = projectWebApps.getProjectWebApps({
    id: "project-1",
    repoUrl: "https://gitlab.com/example/project",
    sourcePath: "/workspace/example",
    urls: [{ id: "app", label: "App", url: "https://app.example.test/dashboard" }]
  }, "pane-1");

  assert.equal(webApps.every((webApp: { projectId?: string }) => webApp.projectId === "project-1"), true);

  assert.equal(webApps.find((webApp: { id?: string }) => webApp.id === "widgets:primary")?.icon, "grid");
  assert.equal(webApps.find((webApp: { id?: string }) => webApp.id === "terminal")?.icon, "terminal");
  assert.equal(webApps.find((webApp: { id?: string }) => webApp.id === "manual")?.icon, "info");
  assert.equal(webApps.find((webApp: { id?: string }) => webApp.id === "repo")?.icon, "git");
  assert.equal(webApps.some((webApp: { id?: string }) => webApp.id === "unavailable"), false);
  assert.equal(
    projectWebApps.getProjectWebApps({
      id: "project-2",
      repoUrl: "https://github.com/example/project",
      sourcePath: "/workspace/github-project",
      urls: []
    }, "pane-1").some((webApp: { id?: string }) => webApp.id === "repo"),
    false
  );
  assert.deepEqual(
    webApps.find((webApp: { id?: string }) => webApp.id === "twicc-plugin")?.navigation,
    {
      items: [{
        id: "sessions",
        label: "Sessions",
        url: "https://twicc.example.test/project/example",
        webAppId: "twicc-plugin"
      }],
      showAddressBar: false
    }
  );
  assert.equal(
    typeof webApps.find((webApp: { id?: string }) => webApp.id === "twicc-plugin")?.pluginPane?.renderSidePanel,
    "function"
  );
  assert.deepEqual(
    webApps.find((webApp: { id?: string }) => webApp.id === "twicc-plugin")?.sidePanel,
    {
      defaultOpen: true,
      defaultWidth: 360,
      maxWidth: 720,
      minMainWidth: 360,
      minWidth: 280,
      position: "left",
      title: "Sessions"
    }
  );
  assert.deepEqual(
    webApps
      .filter((webApp: { id?: string }) => ["twicc-plugin", "twicc-session-flow"].includes(webApp.id || ""))
      .map((webApp: { id?: string; label?: string; parentLabel?: string; parentWebAppId?: string; showInMenu?: boolean }) => ({
        id: webApp.id,
        label: webApp.label,
        parentLabel: webApp.parentLabel || "",
        parentWebAppId: webApp.parentWebAppId || "",
        showInMenu: webApp.showInMenu
      })),
    [{
      id: "twicc-session-flow",
      label: "Session Flow",
      parentLabel: "Twicc",
      parentWebAppId: "twicc-plugin",
      showInMenu: false
    }, {
      id: "twicc-plugin",
      label: "Twicc",
      parentLabel: "",
      parentWebAppId: "",
      showInMenu: true
    }]
  );
  assert.equal(
    getPaneFaviconUrl(webApps.find((webApp: { id?: string }) => webApp.id === "pier")?.url),
    "https://pier.example.test/favicon.ico"
  );
  assert.equal(
    getPaneFaviconUrl(webApps.find((webApp: { id?: string }) => webApp.id === "url:app")?.url),
    "https://app.example.test/favicon.ico"
  );
});

export {};

test("Global pane activation reuses its timeline and restores either source without reloading", async () => {
  const project = { id: "project-1", sourcePath: "/workspace/example" };
  const global = { id: "__global__", isGlobalWorkspace: true };
  const projectPane = { type: "pane", id: "project-pane", selectedWebAppId: "twicc-plugin" };
  const globalPane = { type: "pane", id: "global-pane", selectedWebAppId: "twicc-timeline" };
  const sessionUrl = "https://twicc.example.test/project/p/session/s";
  const timelineUrl = "https://twicc.example.test/projects?workspace=example";
  let view = "project";
  const navigations: unknown[][] = [];
  const selections: string[] = [];
  const original = globalThis.requestAnimationFrame;
  globalThis.requestAnimationFrame = ((fn: FrameRequestCallback) => { fn(0); return 1; }) as typeof requestAnimationFrame;
  try {
    const runtime = createRendererWebAppRuntime({
      boatyard: { navigateWebApp: async (...args: unknown[]) => { navigations.push(args); return true; } } as never,
      findFirstPaneNode: (node: unknown) => node,
      findPaneNode: (node: unknown) => node,
      findPaneNodeBySelectedWebApp: (node: { selectedWebAppId: string }, id: string) => node.selectedWebAppId === id ? node : null,
      getCurrentProject: () => project,
      getCurrentView: () => view,
      getGlobalPluginConfig: () => ({}),
      getGlobalWorkspace: () => global,
      getPaneLayout: (item: { id: string }) => item.id === global.id ? globalPane : projectPane,
      getPluginPaneDefinitions: (filter: { scope?: string; kind?: string }) => filter.kind === "wcv" ? [{
        id: filter.scope === "global" ? "timeline" : "chat",
        webAppId: filter.scope === "global" ? "twicc-timeline" : "twicc-plugin",
        key: filter.scope === "global" ? "twicc-timeline" : "twicc-plugin",
        scope: filter.scope, kind: "wcv", pluginId: "boatyard.twicc", title: "TwiCC",
        resolveUrl: () => filter.scope === "global" ? "https://twicc.example.test/projects" : "https://twicc.example.test/project/p"
      }] : [],
      getProjectPluginConfig: () => ({}), getProjectWidgetPanes: () => [], getProjects: () => [project],
      getSettings: () => ({}), isGlobalWorkspace: (item: { id: string }) => item.id === global.id,
      paneLayoutState: { setSelectedWebAppForPane: () => undefined, setSelectedWebAppForProject: () => undefined },
      persistPaneLayout: () => undefined, renderWorkspacePaneArea: () => undefined,
      selectProject: (id: string) => { selections.push(id); view = "project"; },
      selectGlobal: () => { selections.push(global.id); view = "global"; }
    });
    runtime.setCurrentWebAppUrl("global-pane:twicc-timeline", timelineUrl);
    runtime.setCurrentWebAppUrl("project-pane:twicc-plugin", "https://twicc.example.test/projects");
    assert.equal(runtime.activateProjectWebApp(global.id, "twicc-timeline", "", {
      sourceWebAppKey: "project-pane:twicc-plugin", restoreSourceWebAppUrl: sessionUrl, restoreSourceInPage: true
    }), true);
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(selections, [global.id]);
    assert.deepEqual(navigations, [["project-pane:twicc-plugin", "soft-open", sessionUrl]]);
    const timeline = runtime.getProjectWebApps(global, "global-pane").find((app: { id?: string }) => app.id === "twicc-timeline");
    assert.equal(runtime.getCurrentWebAppUrl(timeline), timelineUrl, "returning preserves the remembered timeline URL");
    assert.equal(runtime.getProjectIdForWebAppKey("global-pane:twicc-timeline"), global.id);
    runtime.setCurrentWebAppUrl("global-pane:twicc-timeline", sessionUrl);
    assert.equal(runtime.activateProjectWebApp(project.id, "twicc-plugin", sessionUrl, {
      sourceWebAppKey: "global-pane:twicc-timeline", restoreSourceWebAppUrl: timelineUrl, restoreSourceInPage: true
    }), true);
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(selections, [global.id, project.id]);
    assert.deepEqual(navigations, [
      ["project-pane:twicc-plugin", "soft-open", sessionUrl],
      ["global-pane:twicc-timeline", "soft-open", timelineUrl]
    ]);
    assert.equal(globalPane.selectedWebAppId, "twicc-timeline");
  } finally { globalThis.requestAnimationFrame = original; }
});
